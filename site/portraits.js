'use strict';
const HansPortraits=(()=>{
 function mediaURL(info){
   if(!/^(cards\/\d+|sprites\/[a-zA-Z0-9_-]+)\.png$/.test(info.path))throw Error('圖片路徑無效');
   return 'https://ro.hans-webgametw.com/assets/'+info.path;
 }
 // No credentials, scripts or navigation in the isolated image document.
 function frameHTML(info,width,height){
   const [x,y,w,h]=info.rect||[0,0,...info.size];
   const scale=Math.min(width/w,height/h,info.card?1:3);
   const style='position:absolute;left:'+(-x*scale)+'px;top:'+(-y*scale)+'px;width:'+info.size[0]*scale+'px;height:'+info.size[1]*scale+'px;'+(info.card?'':'image-rendering:pixelated');
   return '<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="light dark"><meta name="referrer" content="no-referrer">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src https://ro.hans-webgametw.com/assets/; style-src \'unsafe-inline\'">'+
    '<body style="background:transparent;margin:0;overflow:hidden;display:grid;height:100vh;place-items:center;color:#adb9d9">'+
    '<div style="position:relative;overflow:hidden;width:'+w*scale+'px;height:'+h*scale+'px">'+
    '<img referrerpolicy="no-referrer" alt="圖片待確認" style="'+style+'" src="'+mediaURL(info)+'"></div></body>';
 }

 const supported=()=>typeof window!=='undefined'&&window.isSecureContext&&'credentialless' in document.createElement('iframe');
 function mount(holder,info,w,h,mini){
   if(!info||!supported())return false;
   if(!(w>0&&h>0))return false;
   const frame=document.createElement('iframe');
   frame.credentialless=true;
   frame.setAttribute('sandbox','');
   frame.referrerPolicy='no-referrer';
   frame.title=info.alt;
   frame.width=w;frame.height=h;
   frame.tabIndex=-1;
   frame.loading=mini?'lazy':'eager';
   frame.srcdoc=frameHTML(info,w,h);
   holder.append(frame);
   return true;
 }
 return {mediaURL,frameHTML,supported,mount};
})();
if(typeof module==='object'&&module.exports)module.exports=HansPortraits;
