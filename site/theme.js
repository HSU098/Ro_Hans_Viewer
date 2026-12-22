'use strict';
(()=>{
 const key='hans-viewer-theme';
 const valid=v=>v==='light'||v==='dark';
 const preference=window.matchMedia('(prefers-color-scheme: light)');
 const root=document.documentElement;
 const bar=document.querySelector('meta[name="theme-color"]');
 let chosen=null,button;
 function restore(){
   try{
     const value=localStorage.getItem(key);
     chosen=valid(value)?value:null;
   }catch{}
 }
 restore();
 function apply(){
   const mode=chosen||(preference.matches?'light':'dark');
   root.dataset.theme=mode;
   root.style.colorScheme=mode;
   bar.content=mode==='dark'?'#101528':'#f5f7fc';
   if(!button)return;
   const next=mode==='dark'?'淺色':'深色';
   button.title='切換至'+next+'背景';
   button.setAttribute('aria-label',button.title);
   button.querySelector('span').textContent=next;
   const svg=button.querySelector('svg');
   svg.innerHTML=mode==='dark'?
     '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>':
     '<path d="M20.7 14.2A9 9 0 0 1 9.8 3.3 9 9 0 1 0 20.7 14.2Z"/>';
 }
 apply();
 document.addEventListener('DOMContentLoaded',()=>{
   button=document.getElementById('theme-toggle');
   if(!button)return;
   apply();
   button.addEventListener('click',()=>{
     chosen=root.dataset.theme==='light'?'dark':'light';
     apply();
     try{localStorage.setItem(key,chosen)}catch{}
   });
 });
 preference.addEventListener?.('change',()=>{if(!chosen)apply()});
 window.addEventListener('pageshow',e=>{if(e.persisted){restore();apply()}});
 window.addEventListener('storage',e=>{
   if(e.key!==key&&e.key!==null)return;
   chosen=valid(e.newValue)?e.newValue:null;
   apply();
 });
})();
