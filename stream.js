const clientsBySession=new Map();
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{
 const p=e.data;
 if(!e.source?.url?.startsWith(self.registration.scope)||p?.kind!=='video'||!(p.key instanceof CryptoKey))return;
 clientsBySession.set(p.id,{...p,owner:e.source.id});
 e.ports[0]?.postMessage('ready');
});
async function config(event,id){
 const known=clientsBySession.get(id);
 if(known&&(!event.clientId||event.clientId===known.owner))return known;
 const page=event.clientId&&await self.clients.get(event.clientId);
 if(!page?.url?.startsWith(self.registration.scope))return null;
 const ch=new MessageChannel();
 return new Promise(resolve=>{
  const timer=setTimeout(()=>resolve(null),2200);
  ch.port1.onmessage=({data})=>{clearTimeout(timer);resolve(data?.id===id?data:null)};
  page.postMessage({kind:'request',id},[ch.port2]);
 });
}
const cache=new Map();
async function piece(spec,n){
 const token=spec.id+'-'+n,part=spec.file.parts[n];
 if(cache.has(token))return cache.get(token);
 const task=(async()=>{
  let lastError;
  for(let i=0;i<3;i++)try{
   const res=await fetch(new URL('data/'+part+'.bin',self.registration.scope),{credentials:'omit',referrerPolicy:'no-referrer'});
   if(!res.ok)throw Error('Unavailable');
   const enc=new Uint8Array(await res.arrayBuffer());
   return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:enc.subarray(0,12),additionalData:new TextEncoder().encode(String(part))},spec.key,enc.subarray(12)));
  }catch(e){lastError=e}
  throw lastError
 })();
 cache.set(token,task);
 if(cache.size>5)cache.delete(cache.keys().next().value);
 try{return await task}catch(e){cache.delete(token);throw e}
}
async function play(event,id){
 const spec=await config(event,id);if(!spec)return new Response(null,{status:403});
 const {file}=spec,size=file.size,range=event.request.headers.get('Range');
 let a=0,b=size-1;
 if(range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!m||(!m[1]&&!m[2]))return new Response(null,{status:416});
  a=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
  if(m[1]&&m[2])b=Math.min(b,Number(m[2]));
  if(a>b)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
 }
 const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Content-Length':String(b-a+1),'Cache-Control':'no-store'};
 if(range)headers['Content-Range']='bytes '+a+'-'+b+'/'+size;
 let pos=a,canceled=false;
 const body=new ReadableStream({async pull(controller){
  const i=Math.floor(pos/file.block),bytes=await piece(spec,i);
  if(canceled)return;
  const start=pos-i*file.block,n=Math.min(bytes.length-start,b+1-pos);
  if(n<=0)throw Error('Invalid range');
  controller.enqueue(bytes.slice(start,start+n));pos+=n;if(pos>b)controller.close();
 },cancel(){canceled=true}});
 return new Response(body,{status:range?206:200,headers})
}
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(url.origin+url.pathname!==self.registration.scope+'watch.mp4')return;
 event.respondWith(play(event,url.searchParams.get('id')));
});
