(async function(){
 const fragment=location.hash.slice(1);
 function stop(title,note,retry=false){
  document.getElementById('title').textContent=title;
  document.getElementById('note').textContent=note;
  document.querySelector('button').hidden=!retry;
 }
 if(!/^[A-Za-z0-9_-]{43}$/.test(fragment))return stop('This link is incomplete.','Open the complete link from your invitation, including everything after the #.');
 if(!window.crypto?.subtle)return stop('Please open this link in your browser.','The player requires a secure browser with JavaScript enabled.');
 try{
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(fragment.replace(/-/g,'+').replace(/_/g,'/')+'='),v=>v.charCodeAt(0)),'AES-GCM',false,['decrypt']);
  const response=await fetch('data/0.bin',{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('network');
  const buf=new Uint8Array(await response.arrayBuffer());
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12),additionalData:new TextEncoder().encode('0')},key,buf.slice(12));
  const content=new TextDecoder().decode(plain);
  document.open();document.write(content);document.close();
 }catch(e){stop('Unable to open this video.','Check that you have the complete link and a working internet connection, then try again.',true)}
})();

window.addEventListener("hashchange",()=>location.reload());
