'use strict';
// Only named page controls participate. Never serialize the DOM, an arbitrary URL
// or browser storage belonging to another project on the same Pages origin.
function createProgress(root,pages,header){
 const prefix='hans-progress-v1:'+root.pathname+':';
 const allowed={
   atlas:'chapter type q region categories slot tag rarity sort job lap difficulty view saved page',
   boss:'chapter type q region categories slot tag rarity sort job lap difficulty view saved page',
   sets:'q slot scope kind',equipment:'q type sort set group chapter slot source region element page',
   updates:'series type q page',skills:'v job branch lv p active stage1 stage2'
 };
 const sections={
   atlas:/^(?:stages|monsters|bosses|cards)(?:\/[\w.-]+)?$/,
   boss:/^card-\d+$/,sets:/^sets(?:\/[\w.-]+)?$/,equipment:/^equipment(?:\/\d+)?$/,
   skills:/^(?:calculator|talents|library|methods|skill-[\w-]+)$/,updates:/^news(?:\/[\w.-]+)?$/
 };
 function route(name,url){
   const keys=allowed[name].split(' ');
   function clean(raw){
     const params=new URLSearchParams(raw),out=new URLSearchParams();
     for(const [key,value] of params){
       // An empty third-stage point list is significant in a talent permalink.
       if(!keys.includes(key)||out.has(key)||!value&&!(name==='skills'&&key==='p')||
          value.length>(name==='skills'?1050:160))continue;
       out.set(key,value);
     }
     return out.size?'?'+out:'';
   }
   const [path,query]=url.hash.slice(1).split('?');
   const search=name==='boss'||name==='equipment'?clean(url.search):'';
   if(!sections[name].test(path))return search;
   const params=name==='boss'||name==='skills'&&path!=='talents'?'':clean(query);
   return search+'#'+path+params;
 }
 function validRoute(name,suffix){
   if(typeof suffix!=='string'||suffix.length>8000||suffix&&!/^[?#]/.test(suffix))return false;
   return route(name,new URL(name+'.html'+suffix,root))===suffix;
 }
 const offset=n=>Number.isFinite(n)&&n>=0&&n<1e7?n:0;
 const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const seen=new Map();
 let blocked=false,cleared=false,stale=false,incomplete=false,lastWrite=null,info;
 function last(){
   try{
     const name=window.localStorage.getItem(prefix+'last');
     return pages.includes(name)?name:undefined;
   }catch{blocked=true}
 }
 function read(name){
   if(cleared)return;
   let raw;
   try{raw=window.localStorage.getItem(prefix+name)}
   catch{blocked=true;return}
   seen.set(name,raw);
   if(!raw||raw.length>256000)return;
   try{
     const data=JSON.parse(raw);
     if(!record(data)||!validRoute(name,data.route)||!validRoute(name,data.list)||!record(data.parts))return;
     return {...data,top:offset(data.top),inside:offset(data.inside)};
   }catch{ /* Ignore a damaged entry without touching other pages. */ }
 }
 function write(name,data,edited=false){
   if(cleared)return;
   if(!data){incomplete=true;info?.();return}
   incomplete=false;
   try{
     const text=JSON.stringify(data);
     if(text.length>256000)throw Error('進度超過儲存上限');
     const storage=window.localStorage;
     const previous=storage.getItem(prefix+name);
     // A background tab closing must not undo newer changes (including a clear)
     // in another tab. Only a new edit may replace the newer copy.
     stale=!edited&&seen.has(name)&&seen.get(name)!==previous;
     if(stale){info?.();return}
     if(previous!==text)storage.setItem(prefix+name,text);
     seen.set(name,text);
     if(storage.getItem(prefix+'last')!==name)storage.setItem(prefix+'last',name);
     lastWrite=new Date();blocked=false;
   }catch{blocked=true}
   info?.();
 }
 function clear(){
   try{
     for(const key of [...pages,'last'])window.localStorage.removeItem(prefix+key);
     cleared=true;
     return true;
   }catch{blocked=true;info?.();return false}
 }
 function install(flush){
   const theme=header.querySelector('#theme-toggle');
   if(!theme?.parentElement)return;
   const make=(tag,cls,text)=>{
     const node=document.createElement(tag);
     node.className=cls;
     if(text)node.textContent=text;
     return node;
   };
   const tools=make('div','app-tools');
   const entry=make('button','progress-entry');
   entry.type='button';entry.title='本機進度';
   entry.setAttribute('aria-label','本機進度');entry.setAttribute('aria-haspopup','dialog');
   const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
   icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');
   const path=document.createElementNS('http://www.w3.org/2000/svg','path');
   path.setAttribute('d','M3 4v5h5 M3.6 8.8a9 9 0 1 1-.2 6 M12 7v5l3 2');
   icon.append(path);
   entry.append(icon,make('span','','進度'));
   theme.before(tools);tools.append(entry,theme);
   const dialog=make('dialog','progress-dialog');
   dialog.setAttribute('aria-labelledby','progress-title');
   const title=make('h2','','本機進度');title.id='progress-title';
   const status=make('p','progress-state');
   status.setAttribute('role','status');
   const note=make('p','','重新開啟首頁時會回到上次瀏覽的頁面。篩選、捲動位置、配點與試算設定只存於這個瀏覽器，不會同步到其他裝置。');
   const actions=make('div','progress-actions');
   const reset=make('button','progress-clear','清除進度');
   const close=make('button','progress-close','完成');
   reset.type=close.type='button';
   let confirm=false;
   info=()=>{
     entry.classList.toggle('unsaved',blocked||incomplete);
     entry.title=blocked||incomplete?'無法儲存本機進度':'本機進度';
     if(!confirm)status.textContent=incomplete?'頁面資料不完整，已保留先前進度。請重新整理後再試。':
       blocked?'無法儲存，請檢查瀏覽器的網站資料權限與可用空間。':
       stale?'其他分頁已更新進度。重新整理可讀取新版，繼續編輯則會儲存目前設定。':
       lastWrite?'已自動儲存 · '+lastWrite.toLocaleTimeString('zh-TW'):'已啟用自動儲存';
   };
   entry.onclick=()=>{
     confirm=false;reset.textContent='清除進度';close.textContent='完成';
     flush();info();dialog.showModal();close.focus();
   };
   close.onclick=()=>dialog.close();
   reset.onclick=()=>{
     if(!confirm){
       confirm=true;status.textContent='確定清除所有圖鑑進度與技能試算設定？清除後會回到世界圖鑑，收藏、背景與 GS 偏好會保留。';
       reset.textContent='確定清除';close.textContent='取消';close.focus();return;
     }
     confirm=false;
     if(!clear())return;
     const atlas=new URL('atlas.html',root);
     history.replaceState(null,'',window.HansApp?.address?.(atlas)??atlas.href);
     location.reload();
   };
   actions.append(reset,close);dialog.append(title,status,note,actions);header.append(dialog);
   info();
 }
 return {route,read,last,write,install,clear};
}
if(typeof module==='object'&&module.exports)module.exports=createProgress;
if(typeof window!=='undefined')window.HansProgress=createProgress;
