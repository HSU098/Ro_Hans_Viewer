'use strict';
// Only named page controls participate. Never serialize the DOM, an arbitrary URL
// or browser storage belonging to another project on the same Pages origin.
function createProgress(root,pages,header,browse=()=>false){
 // Equipment belongs to the atlas, but its independent forge tools are user builds.
 const transient=name=>browse(name)&&name!=='equipment';
 function toolsOnly(row){
   const {forge,affinity}=row.parts.equipment||{};
   return {route:'',list:'',top:0,inside:0,parts:{equipment:{forge,affinity}}};
 }
 const prefix='hans-progress-v1:'+root.pathname+':';
 const allowed={
   atlas:'positive proc chapter type q region categories slot tag rarity sort job lap difficulty grade view saved page raid',
   boss:'chapter type q region categories slot tag rarity sort job lap difficulty grade view saved page',
   sets:'q slot scope kind',equipment:'view q job type sort set group chapter slot source region element page simulate affinity raid difficulty quality power pool pd pt pq ps pr metric part stat tier refine stars normal10 hell4 hell5 bdTier bdLap bound trialL preview dropT dropD mainStat trialD trialQ trialR trialS',
   myths:'',updates:'series type q page job skill',skills:'v job branch lv p active stage1 stage2'
 };
 const sections={
   atlas:/^(?:stages|raids|monsters|bosses|cards)(?:\/[\w.-]+)?$/,
   boss:/^card-\d+$/,sets:/^sets(?:\/[\w.-]+)?$/,equipment:/^equipment(?:\/\d+)?$/,
   skills:/^(?:profession|calculator|gear|sockets|abilities|talents|library|job-changes|methods|skill-[\w-]+)$/,updates:/^(?:news|balance|card-log)(?:\/[\w.-]+)?$/,
   myths:/^myths(?:\/(?:burn|skill|judex|ambush|firebolt|mammoth|gemini|arch_bishop|royal_guard|warlock|sorcerer|guillotine_cross|overflow|kiel|forge|gear|build|world|frontier|blood|iron))?$/
 };
 function route(name,url,legacy=false){
   const keys=allowed[name].split(' ');
   // Accept the retired scope only when validating an existing record or backup.
   if(legacy&&name==='atlas')keys.push('scope');
   function clean(raw){
     const params=new URLSearchParams(raw),out=new URLSearchParams();
     for(const [key,value] of params){
       // An empty third-stage point list is significant in a talent permalink.
       if(!keys.includes(key)||out.has(key)||!value&&!(name==='skills'&&key==='p')||
          value.length>(name==='skills'?1050:key==='tag'?512:160))continue;
       out.set(key,value);
     }
     return out.size?'?'+out:'';
   }
   const [path,query]=url.hash.slice(1).split('?');
   const search=name==='boss'||name==='equipment'?clean(url.search):'';
   if(!sections[name].test(path))return search;
   if(name==='skills'&&path.startsWith('skill-'))keys.splice(0,keys.length,'job');
   const params=name==='myths'||name==='boss'||name==='skills'&&path!=='talents'&&!path.startsWith('skill-')?'':clean(query);
   const section=name==='atlas'&&!legacy?path.replace(/^bosses/,'monsters'):path;
   return search+'#'+section+params;
 }
 function validRoute(name,suffix){
   if(typeof suffix!=='string'||suffix.length>8000||suffix&&!/^[?#]/.test(suffix))return false;
   return route(name,new URL(name+'.html'+suffix,root),true)===suffix;
 }
 const offset=n=>Number.isFinite(n)&&n>=0&&n<1e7?n:0;
 const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
 const seen=new Map();
 let blocked=false,cleared=false,stale=false,incomplete=false,lastWrite=null,info;
 function last(){
   try{
     const name=window.localStorage.getItem(prefix+'last');
     return pages.includes(name)&&!browse(name)?name:undefined;
   }catch{blocked=true}
 }
 function read(name){
   if(cleared||transient(name))return;
   let raw;
   try{raw=window.localStorage.getItem(prefix+name)}
   catch{blocked=true;return}
   seen.set(name,raw);
   if(!raw||raw.length>256000)return;
   try{
     const data=JSON.parse(raw);
     if(!record(data)||!validRoute(name,data.route)||!validRoute(name,data.list)||!record(data.parts))return;
     if(browse(name))return toolsOnly(data);
     // A retired page must not send every later visit to the archive.
     if(name==='skills'&&data.list==='#job-changes'){
       data.list='#profession';
       if(data.route==='#job-changes')data.route=data.list;
       data.top=0;
     }
     if(name==='atlas'){
       for(const key of ['route','list'])data[key]=route(name,new URL('atlas.html'+data[key],root));
     }
     return {...data,top:offset(data.top),inside:offset(data.inside)};
   }catch{ /* Ignore a damaged entry without touching other pages. */ }
 }
 function enter(name){
   if(!browse(name)||cleared)return;
   try{
     const storage=window.localStorage;
     storage.removeItem(prefix+'last');
     if(transient(name))storage.removeItem(prefix+name);
   }catch{blocked=true}
 }
 function write(name,data,edited=false){
   if(cleared)return;
   if(transient(name))return;
   if(browse(name)&&data)data=toolsOnly(data);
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
     if(!browse(name)&&storage.getItem(prefix+'last')!==name)storage.setItem(prefix+'last',name);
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
   const note=make('p','','冒險圖鑑與卡片套裝不記住瀏覽狀態。收藏、持有標記、鍛造設定、職業配點與輸出試算仍保存在此瀏覽器。');
   const transfer=make('button','progress-backup','匯出或匯入備份');
   transfer.type='button';
   transfer.onclick=()=>{
     if(confirm||clearing||!erase.hidden||!window.HansGuide?.open)return;
     dialog.close();window.HansGuide.open('settings');
   };
   const pictures=make('div','progress-pictures');
   const heading=make('div','picture-heading');
   const ask=make('button','picture-clear','清除圖片快取');
   const counts=make('div','picture-counts');
   const groups={cards:'卡片',sprites:'怪物',icons:'技能與天賦',items:'裝備'};
   const amounts={};
   for(const [key,label] of Object.entries(groups)){
     const item=make('span','',label);
     amounts[key]=make('b','','—');
     item.append(amounts[key]);
     counts.append(item);
   }
   const hint=make('p','picture-state');
   hint.setAttribute('role','status');
   heading.append(make('strong','','圖片快取'),ask);
   pictures.append(heading,counts,hint);
   const actions=make('div','progress-actions');
   const reset=make('button','progress-clear','清除進度');
   const erase=make('button','picture-confirm','確定清除圖片');
   const close=make('button','progress-close','完成');
   ask.type=erase.type=reset.type=close.type='button';
   let confirm=false,clearing=false,request=0;
   // Query only on open. A slow answer from a previous opening cannot replace
   // a newer count, and reopening during a clear reuses the pending operation.
   async function showPictures(remove=false){
     if(clearing)return;
     const id=++request,api=window.HansPortraits;
     pictures.hidden=!api?.cacheInfo;
     if(pictures.hidden)return;
     clearing=remove;
     ask.disabled=true;
     reset.disabled=remove;
     for(const amount of Object.values(amounts))amount.textContent='—';
     hint.textContent=remove?'正在清除圖片快取…':'正在讀取本機圖片數量…';
     let data;
     try{data=await (remove?api.clearCache():api.cacheInfo())}catch{ /* Progress remains available. */ }
     if(id!==request)return;
     clearing=reset.disabled=false;
     if(!data){
       hint.textContent=remove?'無法確認清除結果，請重新開啟查看。':'目前無法讀取圖片快取，請稍後再試。';
       return;
     }
     for(const [key,amount] of Object.entries(amounts))amount.textContent=data[key]+' 張';
     ask.disabled=confirm||!api.clearCache||!Object.keys(groups).some(key=>data[key]>0);
     hint.textContent=data.limited?'空間不足，已暫停儲存新圖片。':
       remove?'已清除圖片快取，配點與進度已保留。':'看過的圖片會優先從本機載入。';
   }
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
     transfer.hidden=!window.HansGuide?.open;
     reset.hidden=false;erase.hidden=true;
     showPictures();
     flush();info();dialog.showModal();close.focus();
   };
   close.onclick=()=>dialog.close();
   ask.onclick=()=>{
     if(ask.disabled||confirm)return;
     ask.disabled=reset.hidden=true;erase.hidden=false;
     transfer.hidden=true;
     hint.textContent='確定清除圖片快取？下次查看會重新下載圖片，配點與瀏覽進度會保留。';
     close.textContent='取消';close.focus();
   };
   erase.onclick=()=>{
     if(erase.hidden||confirm||clearing)return;
     erase.hidden=true;reset.hidden=false;close.textContent='完成';close.focus();
     transfer.hidden=!window.HansGuide?.open;
     showPictures(true);
   };
   reset.onclick=()=>{
     if(reset.hidden||clearing)return;
     if(!confirm){
       transfer.hidden=true;
       ask.disabled=true;
       confirm=true;status.textContent='確定清除所有圖鑑進度與技能試算設定？清除後會回到冒險圖鑑，收藏、背景與 GS 偏好會保留。';
       reset.textContent='確定清除';close.textContent='取消';close.focus();return;
     }
     confirm=false;
     if(!clear())return;
     const atlas=new URL('atlas.html',root);
     history.replaceState(null,'',window.HansApp?.address?.(atlas)??atlas.href);
     location.reload();
   };
   actions.append(reset,erase,close);dialog.append(title,status,note,transfer,pictures,actions);header.append(dialog);
   info();
 }
 // Export only this viewer's explicit preferences and checked progress records.
 const prefs=['hans-viewer-theme','hans-card-job-v1','hans-card-lap-v1','hans-card-difficulty-v1','hans-boss-cards-v1'];
 function backup(){
   const records={};
   for(const name of pages){
     const previous=seen.get(name),had=seen.has(name),data=read(name);
     if(had)seen.set(name,previous);else seen.delete(name);
     if(data)records[name]=data;
   }
   const preferences=Object.fromEntries(prefs.map(k=>[k,window.localStorage.getItem(k)]));
   return {records,preferences,last:last()};
 }
 const validId=n=>Number.isSafeInteger(n)&&n>0;
 const list=(values,max,check)=>Array.isArray(values)&&values.length<=max&&values.every(check);
 const only=(obj,keys)=>record(obj)&&Object.keys(obj).every(k=>keys.includes(k));
 const rules={
   'hans-viewer-theme':v=>['dark','light'].includes(v),
   'hans-card-job-v1':v=>/^[\p{Script=Han}\w .-]{0,36}$/u.test(v),
   'hans-card-lap-v1':v=>/^(?:[1-6]|plus[1-5])$/.test(v),
   'hans-card-difficulty-v1':v=>/^(?:normal|nightmare|hell[1-5])?$/.test(v),
   'hans-boss-cards-v1':v=>{const ids=JSON.parse(v);return list(ids,2000,validId)&&new Set(ids).size===ids.length}
 };
 // Validate records separately from normal page reads. Never let a file choose a
 // storage key, navigate to an arbitrary page, or smuggle script object properties.
 function validTree(x,depth=0){
   if(depth>24)return false;
   if(Array.isArray(x))return list(x,5000,v=>validTree(v,depth+1));
   if(record(x))return Object.keys(x).every(k=>k.length<=300&&!['__proto__','constructor','prototype'].includes(k)&&validTree(x[k],depth+1));
   return x==null||typeof x==='boolean'||Number.isFinite(x)||typeof x==='string'&&x.length<=12000;
 }
 function validBuild(parts){
   if(!only(parts,['skills','calculator','talents','strategy']))return false;
   const t=parts.talents,c=parts.calculator;
   if(t&&(!record(t.entries)||!Object.values(t.entries).every(p=>record(p?.points)&&
     Object.values(p.points).every(n=>Number.isInteger(n)&&n>=0&&n<=170))))return false;
   if(c?.outfit){
     if(!list(c.outfit.gear,16,p=>validId(p?.id))||
        !list(c.outfit.cards?.picks,1000,p=>validId(p?.id)&&typeof p.grade==='string'&&p.grade.length<=30&&
          Number.isInteger(p.copies)&&p.copies>=0&&p.copies<=100))return false;
   }
   return Object.values(parts).every(record);
 }
 function prepareBackup(data,extra){
   if(!only(data?.records,pages)||!only(data.preferences,prefs)||(!Object.keys(data.records).length&&!extra)||
     data.last!=null&&(!pages.includes(data.last)||!Object.hasOwn(data.records,data.last)))throw Error('找不到可還原的圖鑑進度。');
   const writes=new Map();
   for(const name of pages){
     const row=data.records[name],raw=JSON.stringify(row);
     if(Object.hasOwn(data.records,name)&&(!only(row,['route','list','parts','top','inside'])||!validRoute(name,row.route)||
       !validRoute(name,row.list)||!validTree(row)||raw.length>256000||
       ['top','inside'].some(k=>row[k]!=null&&offset(row[k])!==row[k])||
       !(name==='skills'?validBuild(row.parts):only(row.parts,[name])&&Object.values(row.parts).every(record))))
       throw Error('進度格式錯誤，未匯入。');
     writes.set(prefix+name,transient(name)?null:browse(name)&&row?JSON.stringify(toolsOnly(row)):raw??null);
   }
   for(const key of prefs){
     const text=data.preferences[key];
     if(text!=null&&(typeof text!=='string'||text.length>12000||!rules[key](text)))throw Error('偏好設定格式錯誤。');
     writes.set(key,text??null);
   }
   if(extra){
     if(!validTree(extra)||!list(extra.plans,32,p=>validBuild(p.build)))throw Error('試算方案格式錯誤。');
     writes.set('hans-guide-v1:'+root.pathname,JSON.stringify(extra));
   }
   const target=data.last??Object.keys(data.records)[0];
   writes.set(prefix+'last',browse(target)?null:target);
   return writes;
 }
 function restoreBackup(data,extra){
   const writes=prepareBackup(data,extra);
   const storage=window.localStorage,old=new Map(),applied=[];
   const put=(key,value)=>value==null?storage.removeItem(key):storage.setItem(key,value);
   for(const key of writes.keys())old.set(key,storage.getItem(key));
   try{
     for(const [key,value] of writes){
       if(value===old.get(key)&&key!==prefix+'last')continue;
       put(key,value);applied.push(key);
     }
   }catch(error){
     let failed=false;
     for(const key of applied.reverse()){
       try{put(key,old.get(key))}catch{failed=true}
     }
     if(failed)throw Error('無法完整回復，請先保留備份檔並檢查可用空間。');
     throw error;
   }
   cleared=true;
 }
 return {route,read,last,enter,write,install,clear,backup,validateBackup:(data,extra)=>{prepareBackup(data,extra)},restoreBackup};
}
if(typeof module==='object'&&module.exports)module.exports=createProgress;
if(typeof window!=='undefined')window.HansProgress=createProgress;
