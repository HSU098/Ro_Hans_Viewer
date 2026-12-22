'use strict';
const HansPortraits=(()=>{
 const itemImage='display:block;width:100%;height:100%;object-fit:contain;object-position:center;';
 const itemPath=/^items\/[1-9]\d*(?:_art)?\.png$/;
 const portraitPath=/^(cards\/\d+|sprites\/[a-zA-Z0-9_-]+|icons\/[a-z0-9_-]+)\.png$/;
 function mediaURL(info){
   const rule=info.item===true?itemPath:portraitPath;
   if(typeof info.path!=='string'||!rule.test(info.path))throw Error('圖片路徑無效');
   return 'https://ro.hans-webgametw.com/assets/'+info.path;
 }
 // No credentials, scripts or navigation in the isolated image document.
 function frameHTML(info,width,height){
   const src=mediaURL(info);
   let box='width:100%;height:100%',style=itemImage;
   if(!info.item){
     const [x,y,w,h]=info.rect||[0,0,...info.size];
     const scale=Math.min(width/w,height/h,info.card?1:3);
     box='position:absolute;top:'+((height-h*scale)/2)+'px;left:'+((width-w*scale)/2)+'px;overflow:hidden;width:'+w*scale+'px;height:'+h*scale+'px';
     style='position:absolute;left:'+(-x*scale)+'px;top:'+(-y*scale)+'px;width:'+info.size[0]*scale+'px;height:'+info.size[1]*scale+'px;'+(info.card?'':'image-rendering:pixelated');
   }
   return '<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light dark"><meta name="referrer" content="no-referrer">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https://ro.hans-webgametw.com/assets/; style-src \'unsafe-inline\'">'+
    '<body style="background:transparent;margin:0;overflow:hidden;height:100vh;color:#adb9d9">'+
    '<div style="'+box+'">'+
    '<img referrerpolicy="no-referrer" alt="圖片待確認" style="'+style+'" src="'+src+'"></div></body>';
 }

 const fallbackAvailable=()=>typeof window!=='undefined'&&window.isSecureContext&&'credentialless' in document.createElement('iframe');
 const service=typeof navigator!=='undefined'&&typeof location!=='undefined'&&/^https?:$/.test(location.protocol)&&window.isSecureContext?navigator.serviceWorker:null;
 const supported=()=>!!service||fallbackAvailable();
 const root=service?new URL('./',location.href):null;
 // Keep local image URLs aligned with the current asset allowlist.
 const workerURL=service?new URL('image-cache.js?v=6',root).href:'';
 const ownController=()=>!!service?.controller&&service.controller.scriptURL===workerURL;
 const mounts=new WeakMap();
 let pending;
 async function connect(){
   try{
     await service.register(workerURL,{scope:root.href});
     if(ownController())return true;
     return await new Promise(resolve=>{
       let timeout;
       function done(){
         clearTimeout(timeout);
         service.removeEventListener('controllerchange',done);
         resolve(ownController());
       }
       service.addEventListener('controllerchange',done);
       timeout=setTimeout(done,4000);
       if(ownController())done();
     });
   }catch{return false}
 }
 function fallback(holder,info,w,h,mini){
   holder.classList?.remove('portrait-loading');
   if(!fallbackAvailable()){holder.textContent=info.icon?'?':'無法顯示圖片';return}
   const frame=document.createElement('iframe');
   frame.credentialless=true;
   frame.setAttribute('sandbox','');
   frame.referrerPolicy='no-referrer';
   frame.title=info.alt;
   frame.width=w;frame.height=h;
   if(info.item)frame.style.cssText='display:block;width:100%;height:100%;border:0;pointer-events:none';
   frame.tabIndex=-1;
   frame.loading=mini?'lazy':'eager';
   frame.srcdoc=frameHTML(info,w,h);
   holder.append(frame);
 }
 function cached(holder,info,mini,request){
   const box=document.createElement('span'),image=document.createElement('img');
   box.className='portrait-window';
   if(info.item){
     box.style.width='100%';box.style.height='100%';
     image.style.cssText=itemImage+'left:0;top:0';
   }else{
     const [x,y,w,h]=info.rect||[0,0,...info.size];
     const [W,H]=info.size,limit=info.card?1:3;
     box.style.width='min(100cqw,'+(100*w/h)+'cqh,'+w*limit+'px)';
     box.style.height='min(100cqh,'+(100*h/w)+'cqw,'+h*limit+'px)';
     image.style.cssText='width:'+100*W/w+'%;height:'+100*H/h+'%;left:'+(-100*x/w)+'%;top:'+(-100*y/h)+'%;'+(info.card?'':'image-rendering:pixelated');
   }
   image.referrerPolicy='no-referrer';
   image.alt=info.alt;
   image.loading=mini?'lazy':'eager';
   image.decoding='async';
   image.onload=()=>{
     if(mounts.get(holder)!==request)return;
     request.loading=false;
     holder.classList.remove('portrait-loading');
   };
   image.onerror=()=>{
     if(mounts.get(holder)!==request)return;
     mounts.delete(holder);
     if(ownController())service.controller.postMessage({type:'forget-image',path:info.path});
     holder.classList.remove('portrait-loading');
     holder.textContent=info.icon?'?':'圖片暫無法顯示';
     if(info.icon)holder.title='圖示待確認';
   };
   box.append(image);
   holder.append(box);
   image.src=new URL('_art/0.29.0/'+info.path,root).href;
 }
 function mount(holder,info,w,h,mini){
   if(!info||!supported()||!(w>0&&h>0))return false;
   mediaURL(info);
   const previous=mounts.get(holder);
   if(previous?.path===info.path&&(previous.waiting||holder.firstElementChild))return true;
   if(previous||holder.textContent)holder.textContent='';
   const request={path:info.path,waiting:true,loading:true};
   mounts.set(holder,request);
   function draw(){
     // A tab can be parked in a fragment while registration completes.
     // Mount there too, but never overwrite a holder reused for another item.
     if(mounts.get(holder)!==request)return;
     request.waiting=false;
     if(ownController())cached(holder,info,mini,request);
     else{
       request.loading=false;
       fallback(holder,info,w,h,mini);
     }
   }
   if(!service){draw();return true}
   // Do not flash a spinner while decoding an image already in the cache.
   if(typeof setTimeout==='function')setTimeout(()=>{
     if(request.loading&&mounts.get(holder)===request)holder.classList.add('portrait-loading');
   },130);
   if(ownController())queueMicrotask(draw);
   else (pending??=connect()).then(draw);
   return true;
 }
 return {mediaURL,frameHTML,supported,mount};
})();
if(typeof module==='object'&&module.exports)module.exports=HansPortraits;
