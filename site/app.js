'use strict';
// Keep all HTML entry points usable by bookmarks, new tabs and local file downloads.
(function(){
 const pages=['atlas','boss','sets','skills','equipment','myths','updates'];
 const scripts=new Set(('guide lab combat strategy home theme progress app search portraits gs card-ui atlas catalog sets equipment-model equipment forge-defense forge myths updates attributes '+
   'loadout gear-bonus set-bonus outfit raid projection skill-model calculator talent-rules quick-talents talents job-changes skills').split(' '));
 const styles='site atlas card-ui card-tools equipment sets loadout attributes talents skills calculator theme myths updates guide navigation'.split(' ');
 function pageOf(url,root){
   if(!/^https?:$/.test(url.protocol)||url.origin!==root.origin||url.username||url.password)return '';
   return pages.find(name=>url.pathname===root.pathname+name+'.html')||'';
 }
 function asset(src,kind){
   const m=/^\.\/([a-z-]+)\.(css|js)\?v=[a-f0-9]{12}$/.exec(src);
   if(!m||m[2]!==kind||!(kind==='js'?scripts.has(m[1]):styles.includes(m[1])))throw Error('未知的頁面資源');
   return m[1]+'.'+kind;
 }
 function destination(url,view,menu){
   const saved=menu&&!url.search&&!url.hash&&(view?.returnURL||view?.url);
   if(!saved)return url.href;
   const prior=new URL(saved,url);
   return prior.origin===url.origin&&prior.pathname===url.pathname?prior.href:url.href;
 }
 if(typeof module==='object'&&module.exports)module.exports={pageOf,asset,destination};
 if(typeof window==='undefined'||!/^https?:$/.test(location.protocol)||!window.fetch||!window.DOMParser||!history.pushState)return;

 const root=new URL('./',location.href);
 const detailHash=hash=>/^#(?:cards|monsters|bosses|stages|raids|news|balance|card-log|equipment|sets)\//.test(hash);
 const start=pageOf(new URL(location.href),root);
 const header=document.querySelector('body > header');
 if(!start||!header)return;
 const home=window.HansHome?.(root,pages,pageOf);
 const current=home?.current||(()=>new URL(location.href));
 const address=home?.address||(url=>url.href||url);
 const nav=header.querySelector('nav'),links=[...nav.querySelectorAll('a')];
 const meta=document.querySelector('meta[name="description"]');
 const releaseOf=doc=>doc.querySelector('meta[name="hans-release"]')?.content||'';
 const release=releaseOf(document);
 class ReleaseMismatch extends Error {}
 const resources=new Map(),loaders=new Map(),views=new Map(),initializers=new Map();
 // A dormant view only holds markup and registered modules. Its progress,
 // controls and images belong to the first real visit, never to this queue.
 const warmQueue=new Set(['atlas','skills','equipment',...pages]);
 warmQueue.delete('boss'); // compatibility entry only
 warmQueue.delete(start);
 let warmTimer=null,idleJob=null,suspended=false;
 const main=document.documentElement;
 const targets=new Map();
 if(home){
   // The actual links in a Home Screen app only point inside this document.
   // Keep the original destinations for prefetch and same-document navigation.
   for(const link of header.querySelectorAll('#site-menu a[href]')){
     const url=new URL(link.href),name=pageOf(url,root);
     if(!name)continue;
     targets.set(link,url);
     link.setAttribute('href','#hans-'+name);
   }
 }
 const keyOf=link=>pageOf(targets.get(link)||new URL(link.href),root);
 const cssOrder=name=>styles.indexOf(name.split('.')[0]);
 const labels=new Map(links.map(a=>[keyOf(a),a.textContent.trim()]));
 labels.set('sets','冒險圖鑑 · 卡片套裝');
 labels.set('equipment','冒險圖鑑 · 裝備');
 const createView=(name,doc)=>({
   name,title:doc.title,description:doc.querySelector('meta[name="description"]')?.content||'',
   css:new Set(),fragment:document.createDocumentFragment(),handlers:new Map(),bodyClass:doc.body.className,
   url:'',returnURL:'',scroll:0,modal:null,started:false
 });
 let active=createView(start,document);

 active.url=current().href;
 active.started=true;
 views.set(start,active);
 for(const node of document.querySelectorAll('head link[rel="stylesheet"],head script[src]')){
   const style=node.tagName==='LINK',src=node.getAttribute(style?'href':'src');
   // Only the relative, versioned dependencies owned by this app belong in the route cache.
   if(!src?.startsWith('./'))continue;
   const file=asset(src,style?'css':'js');
   resources.set(file,{node,src,loaded:Promise.resolve()});
   if(style)active.css.add(file);
 }
 const announce=document.createElement('div');
 announce.className='app-status';
 announce.setAttribute('role','status');
 header.append(announce);
 const barHeight=()=>{
   // Scroll the logo row away, but keep the installed app's safe area and both menu rows.
   const compact=!home||window.matchMedia?.('(max-width: 720px)').matches;
   const inset=home&&compact?parseFloat(window.getComputedStyle(header).paddingTop)||0:0;
   const top=home&&compact?nav.getBoundingClientRect().top-header.getBoundingClientRect().top-inset:nav.offsetTop;
   const lift=compact&&top>20?top-7:0,height=header.offsetHeight-lift;
   main.style.setProperty('--app-lift',lift+'px');
   main.style.setProperty('--app-height',height+'px');
 };
 main.classList.add('app-ready');
 if(window.ResizeObserver)new ResizeObserver(barHeight).observe(header);
 else window.addEventListener('resize',barHeight);
 barHeight();
 history.scrollRestoration='manual';

 // A module may be shared (sets.js) or there may be several per view (skills).
 function register(name,init){
   if(!initializers.has(name))initializers.set(name,[]);
   initializers.get(name).push(init);
   if(name===active.name&&active.started)init();
 }
 function listen(type,handler){
   if(!active.handlers.has(type))active.handlers.set(type,[]);
   active.handlers.get(type).push(handler);
 }
 function emit(type,event={}){
   for(const handler of active.handlers.get(type)||[])handler(event);
 }
 function remember(){
   const url=current();
   if(pageOf(url,root)!==active.name)return;
   if(!['#search','#filters'].includes(url.hash))active.url=url.href;
   schedule();
   if(!detailHash(location.hash))active.returnURL='';
 }
 // Only the visible view can save. Mount all of its modules first, then
 // restore the model before rendering the selected section or scrolling.
 const browse=name=>['atlas','boss','sets','equipment'].includes(name);
 const progress=window.HansProgress?.(root,pages,header,browse);
 let timer,initialScroll;
 const detail=hash=>detailHash(hash)||/^#(?:card-\d+|skill-[\w-]+(?:\?job=[\w-]+)?)$/.test(hash);
 const pathFor=(name,suffix)=>new URL(name+'.html'+suffix,root).href;
 const entry=current();
 // A newly opened share link is explicit. A reload should discard the
 // filter hash written by the current list, including Home Screen routes.
 if(browse(pageOf(entry,root))&&window.performance?.getEntriesByType?.('navigation')?.[0]?.type==='reload'){
   entry.hash='';entry.search='';
 }
 // Resolve legacy news bookmarks before the atlas can request another document.
 if(home&&pageOf(entry,root)==='atlas'&&/^#news(?:[/?]|$)/.test(entry.hash)){
   entry.pathname=root.pathname+'updates.html';
 }
 if(home?.resume&&!entry.search&&!entry.hash){
   const preference=window.HansGuide?.state?.home;
   const last=pages.includes(preference)?preference:progress?.last();
   if(last)entry.pathname=root.pathname+last+'.html';
 }
 // Translate explicit legacy links without resuming a saved album.
 if(pageOf(entry,root)==='boss'){
   const src=entry;
   const card=/^#card-(\d+)$/.exec(src.hash);
   const params=new URLSearchParams();
   const chapters=['其他','第一章','第二章','第三章','第四章','第五章','無際篇章'];
   for(const [key,value] of src.searchParams){
     if(key==='grade'&&card){params.set(key,value);continue}
     if(!['q','slot','chapter','region','categories','rarity','tag','job','difficulty','lap','sort','saved','view','page'].includes(key))continue;
     params.set(key,key==='chapter'?value.split(',').map(c=>chapters.includes(c)?chapters.indexOf(c):c==='遠征副本'?'raid':c).join(','):value);
   }
   entry.pathname=root.pathname+'atlas.html';entry.search='';
   entry.hash='#cards'+(card?'/'+card[1]:'')+(params.size?'?'+params:'');
 }
 let opening=pageOf(entry,root)!==start;
 if(opening)main.classList.add('app-opening');
 function begin(view,url,resume,fromView=false){
   view.parts=new Map();
   if(!progress)return url.href;
   const previous=view.previous=progress.read(view.name);
   const route=progress.route(view.name,url);
   view.explicit=!!(url.search||url.hash)&&route!==previous?.route&&route!==previous?.list;
   const bare=resume&&!url.search&&!url.hash;
   const href=previous&&bare?pathFor(view.name,previous.list):url.href;
   if(previous&&(bare||route===previous.route||route===previous.list||fromView&&detailHash(url.hash))){
     view.savedTop=previous.top;
     if(!bare&&detail(url.hash)&&route!==previous.list){
       view.reopen=href;
       view.restoring=route===previous.route;
       return pathFor(view.name,previous.list);
     }
   }
   return href;
 }
 function saved(key){return active.previous?.parts[key]}
 function persist(key,snapshot,restore){
   active.parts.set(key,{snapshot,restore});
 }
 function ready(view){
   const order=['talents','skills','calculator'];
   // Updates keeps all filters in the URL. Its route listener signals a successful mount.
   const required=view.name==='skills'?order:[view.name];
   view.incomplete=view.name==='updates'?!view.handlers.has('hashchange'):required.some(key=>!view.parts.has(key));
   const keys=[...new Set([...order,...view.parts.keys()])];
   for(const key of keys){
     const data=saved(key),part=view.parts.get(key);
     if(part?.restore&&data&&typeof data==='object'&&!Array.isArray(data)){
       try{part.restore(data,{explicit:view.explicit})}
       catch{view.incomplete=true}
     }
   }
   emit('ready',{explicit:view.explicit});
   if(view.reopen){
     const oldURL=current().href;
     history.replaceState(history.state,'',address(view.reopen));
     view.returnURL=oldURL;
     emit('hashchange',{oldURL,newURL:view.reopen,resumeList:true,restoring:view.restoring});
     const modal=document.querySelector('body > dialog[open]');
     if(modal&&view.restoring)modal.scrollTop=view.previous.inside;
     view.reopen='';
   }
   remember();view.ready=true;
   if(!opening)progress?.enter?.(view.name);
   view.previous=null;
   schedule();
 }
 function save(){
   clearTimeout(timer);
   if(!progress||!active.ready||opening)return;
   const {name,parts}=active,here=new URL(active.url);
   const modal=document.querySelector('body > dialog[open]');
   const values={};
   if(browse(name)&&name!=='equipment'){
     active.edited=active.dirty=false;
     return;
   }
   if(active.incomplete)return progress.write(name,null);
   for(const [key,part] of parts){
     try{values[key]=part.snapshot()}catch{return progress.write(name,null)}
   }
   const route=progress.route(name,here);
   let list=route;
   if(modal&&detail(here.hash)){
     const back=modal.querySelector('a#return')?.getAttribute('href');
     const fallback=name==='skills'?'#'+(values.skills?.section||'library'):here.href.split('#')[0];
     list=progress.route(name,new URL(active.returnURL||back||fallback,here));
   }
   progress.write(name,{route,list,top:window.scrollY,inside:modal?.scrollTop||0,parts:values},active.edited);
   active.edited=false;
   active.dirty=false;
 }
 function schedule(event){
   if(!progress||!active.ready||opening)return;
   if(event?.target?.closest?.('header'))return;
   if(event&&['input','change','click'].includes(event.type))active.edited=true;
   active.dirty=true;
   clearTimeout(timer);timer=setTimeout(save,180);
 }
 // A Home Screen app may be suspended before a delayed write runs. Commit
 // navigation once the view, hash and scroll position agree. Keep typing and
 // continuous scrolling debounced.
 function saveNavigation(){
   if(home&&active.dirty)save();
 }
 function capture(){
   if(active.name!=='skills')return;
   const result={};
   for(const key of ['talents','skills','calculator'])result[key]=active.parts.get(key).snapshot();
   return JSON.parse(JSON.stringify(result));
 }
 function applyBuild(data){
   if(active.name!=='skills')return;
   const previous=capture();
   function apply(state){
     for(const key of ['talents','skills','calculator']){
       if(state[key])active.parts.get(key).restore({...previous[key],...state[key]});
     }
   }
   try{apply(data)}catch(error){apply(previous);throw error}
   remember();
 }
 window.HansApp={register,listen,remember,persist,saved,standalone:!!home,address,capture,applyBuild};
 // Mount the launch document with its own URL, never another view's filters.
 // While resuming another view it must not overwrite that view's last visit.
 const initialURL=begin(active,opening?new URL(start+'.html',root):entry,true);
 if(address(initialURL)!==location.href){
   history.replaceState(history.state,'',address(initialURL));
 }
 active.url=initialURL;
 function finishOpening(parked=false){
   if(!opening)return;
   opening=false;
   main.classList.remove('app-opening');
   if(!parked)emit('activate',{changed:false});
 }
 function startPage(){
   if(views.get(start)!==active||active.ready)return;
   window.HansGuide?.install({root,header,pages,current,progress,save,readData,navigate:async path=>{
     const url=new URL(path,root);
     if(!pageOf(url,root))return false;
     if(pageOf(url,root)===active.name){
       const oldURL=active.url;
       if(oldURL!==url.href)history.pushState(null,'',address(url));
       emit('hashchange',{oldURL,newURL:url.href});remember();
     }else await switchPage(url,false);
     return active.name===pageOf(url,root);
   }});
   ready(active);
   if(active.savedTop!=null){
     initialScroll=active.savedTop;
     window.scrollTo({top:initialScroll,behavior:'instant'});
   }
   const tap=home?.release();
   if(tap){
     finishOpening();
     tap.click();
   }else if(opening)switchPage(entry,true,true);
   else saveNavigation();
   scheduleWarmup();
 }
 document.addEventListener('DOMContentLoaded',startPage,{once:true});
 if(progress){
   progress.install(save);
   for(const event of ['input','change','click','toggle','scroll'])document.addEventListener(event,schedule,{capture:true,passive:true});
   for(const event of ['pointerdown','keydown','wheel','touchstart'])window.addEventListener(event,()=>{initialScroll=null},{passive:true});
 }


 function resource(src,kind,background){
   const file=asset(src,kind),style=kind==='css';
   const prior=resources.get(file);
   if(prior){
     if(prior.src!==src)throw new ReleaseMismatch();
     return prior.loaded;
   }
   const node=document.createElement(style?'link':'script');
   if(background)node.fetchPriority='low';
   const loaded=new Promise((resolve,reject)=>{
     node.onload=()=>resolve();
     node.onerror=()=>{resources.delete(file);node.remove();reject(Error('無法讀取頁面資源'))};
   });
   resources.set(file,{src,node,loaded});
   if(style){
     // Insert once, in cascade order. Park inactive sheets without dropping them.
     node.rel='stylesheet';node.media='not all';node.href=src;
     // An extension can add unrelated stylesheets before or after startup.
     // Only order the sheets we own, or an exception could strand a pending loader.
     const next=[...resources].filter(([key,r])=>key.endsWith('.css')&&
       cssOrder(key)>cssOrder(file)&&r.node.parentNode===document.head)
       .sort(([a],[b])=>cssOrder(a)-cssOrder(b))[0];
     document.head.insertBefore(node,next?.[1].node||null);
   }else{
     node.async=false;node.src=src;
     document.head.append(node);
   }
   return loaded;
 }
 // During idle, cache the skill catalogue and data. Start dependent scripts in document order on intent.
 const libraryAssets=new Set(['skills.css','talents.css','skill-model.js','skills.js','talents.js','talent-rules.js']);
 async function activateAssets(view){
   if(!view.deferred)return;
   await Promise.all(view.deferred.map(({src,kind})=>resource(src,kind,false)));
   if(!initializers.has('skills'))throw Error('沒有可用的頁面程式');
   delete view.deferred;
 }
 function hintAssets(name,background){
   // Overlap the HTML round trip with downloads only. The validated response
   // still determines which styles and ordered scripts will actually be used.
   if(name!=='equipment'&&name!=='skills')return;
   const list=document.querySelector('meta[name="hans-assets-'+name+'"]')?.content;
   if(!list)return;
   for(const src of list.split(' ')){
     const kind=src.includes('.js?')?'js':'css';
     let file;
     try{file=asset(src,kind)}catch{continue}
     if(resources.has(file)||background&&name==='skills'&&list.includes('./calculator.js?')&&!libraryAssets.has(file))continue;
     const node=document.createElement('link');
     node.rel='preload';
     node.as=kind==='js'?'script':'style';
     if(background)node.fetchPriority='low';
     node.href=src;
     node.onload=node.onerror=()=>node.remove();
     document.head.append(node);
   }
 }
 async function prepare(name,background,refresh=false){
   // The request path comes only from the fixed page list. Never forward query, hash or credentials.
   if(!pages.includes(name))throw Error('未知頁面');
   const url=new URL(name+'.html',root);
   // Keep HTML caches separate across releases. A retry revalidates the
   // canonical URL, which also remains available in the offline package.
   if(!refresh&&/^[a-f0-9]{16}$/.test(release))url.searchParams.set('v',release);
   const request=fetch(url,{credentials:'omit',mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer',
     priority:background?'low':'auto',cache:refresh?'reload':'default'});
   if(!refresh)hintAssets(name,background);
   const response=await request;
   if(!refresh&&response.status>=500)return prepare(name,background,true);
   if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw Error('無法讀取頁面');
   const doc=new DOMParser().parseFromString(await response.text(),'text/html');
   if(!doc.querySelector('body > main')||!doc.querySelector('head script[src^="./app.js?"]')||
      doc.querySelector('base, body script:not([type="application/json"]),body iframe,body object,body embed'))throw Error('不相容的頁面');
   // Check the complete dependency list before inserting any resource. A
   // rejected warm-up must never register part of another release.
   const deps=[];
   for(const [selector,attr,kind] of [['link[rel="stylesheet"]','href','css'],['script[src]','src','js']]){
     for(const tag of doc.head.querySelectorAll(selector)){
       const src=tag.getAttribute(attr);
       if(src?.startsWith('./'))deps.push({src,kind,file:asset(src,kind)});
     }
   }
   if(releaseOf(doc)!==release||deps.some(({src,file})=>resources.has(file)&&resources.get(file).src!==src)){
     if(!refresh)return prepare(name,background,true);
     throw new ReleaseMismatch();
   }
   const view=createView(name,doc);
   for(const {kind,file} of deps)if(kind==='css')view.css.add(file);
   if(background&&name==='skills'&&deps.some(d=>d.file==='calculator.js'))view.deferred=deps;
   else{
     await Promise.all(deps.map(({src,kind})=>resource(src,kind,background)));
     if(!initializers.has(name))throw Error('沒有可用的頁面程式');
   }
   for(const el of [...doc.body.children])if(el.tagName!=='HEADER')view.fragment.append(el);
   views.set(name,view);
   return view;
 }
 function load(name,background=false){
   warmQueue.delete(name);
   if(views.has(name))return Promise.resolve(views.get(name));
   if(!loaders.has(name))loaders.set(name,prepare(name,background).finally(()=>{
     loaders.delete(name);
     scheduleWarmup();
   }));
   return loaders.get(name);
 }
 async function readData(name,id){
   const view=await load(name,true);
   const host=view===active?document:view.fragment;
   const data=host.querySelector('script[type="application/json"]#'+id);
   if(!data)throw Error('本機資料未就緒，請重新整理。');
   if(name==='atlas'&&id==='atlas-data')return createAtlas.fromElement(data);
   return JSON.parse(data.textContent);
 }
 function canLoadAhead(){
   const connection=navigator.connection;
   return !suspended&&document.visibilityState!=='hidden'&&navigator.onLine!==false&&
     !connection?.saveData&&!/2g/.test(connection?.effectiveType||'');
 }
 function canWarm(){
   return warmQueue.size&&canLoadAhead()&&active.ready&&!opening&&!header.dataset.loading&&!loaders.size;
 }
 function cancelWarmup(){
   if(warmTimer!==null)clearTimeout(warmTimer);
   if(idleJob!==null)window.cancelIdleCallback?.(idleJob);
   warmTimer=idleJob=null;
 }
 function warmNext(){
   idleJob=null;
   if(!canWarm())return;
   // One attempt per page. A failed prefetch stays invisible and can be
   // retried normally when the user actually chooses that page.
   const name=warmQueue.values().next().value;
   load(name,true).catch(()=>{});
 }
 function scheduleWarmup(){
   if(!canWarm()||warmTimer!==null||idleJob!==null)return;
   // Yield to first paint and to explicit navigation. Older WebKit versions
   // can use the timer even without an idle callback implementation.
   const priority=warmQueue.has('atlas')||warmQueue.has('skills')||warmQueue.has('equipment');
   warmTimer=setTimeout(()=>{
     warmTimer=null;
     if(!canWarm())return;
     if(window.requestIdleCallback)idleJob=window.requestIdleCallback(warmNext,{timeout:1000});
     else warmNext();
   },priority?100:1800);
 }
 function updateWarmup(){
   if(canLoadAhead())scheduleWarmup();
   else cancelWarmup();
 }
 function park(){
   window.HansGuide?.closeSheet();
   initialScroll=null;
   save();
   const view=active,modal=document.querySelector('body > dialog[open]');
   emit('deactivate');
   view.bodyClass=document.body.className;
   view.scroll=window.scrollY;
   view.modal=null;
   if(modal){
     view.modal={node:modal,scroll:modal.scrollTop};
     // During popstate the document URL already belongs to the next page.
     const back=modal.querySelector('a#return')?.getAttribute('href');
     view.returnURL ||= back?new URL(back,view.url).href:view.url.split('#')[0];
     // Removing an open dialog invalidates the top layer. Do not run user-close handlers.
     modal.addEventListener('close',event=>event.stopImmediatePropagation(),{capture:true,once:true});
     modal.close();
   }else view.returnURL='';
   for(const el of [...document.body.children])if(el!==header)view.fragment.append(el);
 }
 function show(view,href,pop,menu){
   if(!view.started)href=begin(view,new URL(href),menu,true);
   const fresh=browse(view.name)&&!pop;
   if(fresh){view.returnURL='';view.modal=null;view.scroll=0}
   const changed=fresh||view.url!==href,first=!view.started;
   // An inter-page detail link opens over the last list. It must not become the
   // next destination of the main navigation or replace that list's scroll offset.
   const resumeList=!fresh&&!first&&changed&&detailHash(new URL(href).hash);
   if(resumeList)view.returnURL ||= view.url;
   // An explicit question link from a card or skill starts at the explanation.
   // The menu, browser history and Home Screen resume keep the reading position.
   const question=view.name==='myths'&&!menu&&!pop&&href.includes('#myths/');
   let position=question?0:first?(view.savedTop??0):(!changed||resumeList||href===view.returnURL)?view.scroll:0;
   park();
   finishOpening(true);
   const next=address(href);
   if(!pop)history.pushState(null,'',next);
   else if(location.href!==next)history.replaceState(history.state,'',next);
   active=view;

   for(const [file,{node}] of resources)if(file.endsWith('.css')){
     const media=view.css.has(file)?'all':'not all';
     if((node.media||'all')!==media)node.media=media;
   }
   document.body.className=view.bodyClass;
   document.title=view.title;
   if(meta)meta.content=view.description;
   for(const a of links){
     if(keyOf(a)===(['sets','equipment'].includes(view.name)?'atlas':view.name))a.setAttribute('aria-current','page');
     else a.removeAttribute('aria-current');
   }
   document.body.append(view.fragment);
   // Keep skip links before the navigation even after restoring a parked screen.
   const skip=document.querySelector('body > .skip');
   if(skip)header.before(skip);
   if(first){
     view.started=true;
     view.url=href;
     for(const fn of initializers.get(view.name))fn();
     ready(view);
   }else{
     if(fresh)emit('resetBrowse');
     progress?.enter?.(view.name);
     if(changed)emit('hashchange',{oldURL:view.url,newURL:href,resumeList,
       parkedTop:view.scroll,restoreTop:top=>{position=top}});
     else if(view.modal){
       view.modal.node.showModal();
       view.modal.node.scrollTop=view.modal.scroll;
     }
     emit('activate',{changed});
   }
   view.modal=null;
   remember();
   if(!window.ResizeObserver)barHeight();
   window.scrollTo({top:position,behavior:'instant'});
   saveNavigation();
   announce.textContent=labels.get(view.name);
   window.HansGuide?.navigation();
 }
 let ticket=0;
 function pending(name){
   if(name)header.dataset.loading=name;else delete header.dataset.loading;
   for(const link of links){
     if(name&&keyOf(link)===name)link.setAttribute('aria-busy','true');
     else link.removeAttribute('aria-busy');
   }
 }
 function cancel(){
   ticket++;
   pending('');
   announce.classList.remove('app-failed');
   announce.replaceChildren();
 }
 function failed(href,changed){
   const retry=document.createElement(home?'button':'a');
   if(home){
     retry.type='button';
     retry.onclick=()=>switchPage(new URL(href),true);
   }else{
     retry.href=href;retry.dataset.reload='true';
   }
   retry.textContent=home?'重試':'重新開啟';
   announce.classList.add('app-failed');
   announce.replaceChildren(changed?'圖鑑版本不同，請連網後重試。':'暫時無法載入圖鑑，請稍後重試。',retry);
 }
 async function switchPage(url,menu,pop=false){
   const name=pageOf(url,root);
   if(!name)return;
   cancel();
   const mine=ticket;
   if(!pop)remember();
   if(name===active.name){
     finishOpening();
     if(menu&&browse(name)){
       history.replaceState(null,'',address(url));
       active.returnURL='';emit('resetBrowse');emit('hashchange',{oldURL:active.url,newURL:url.href});
       remember();window.scrollTo({top:0,behavior:'instant'});
     }else if(pop&&active.url!==url.href){
       const oldURL=active.url;
       emit('hashchange',{oldURL,newURL:url.href});remember();
     }else if(menu)window.scrollTo({top:0,behavior:'instant'});
     saveNavigation();
     return;
   }
   pending(name);
   const href=destination(url,views.get(name),menu&&!browse(name));
   try{
     const view=views.get(name)||await load(name);
     if(view.deferred)await activateAssets(view);
     if(mine!==ticket)return;
     show(view,href,pop,menu);
   }catch(error){
     if(mine!==ticket)return;
     const changed=error instanceof ReleaseMismatch;
     // Only a committed navigation can refresh an outdated shell. A cold
     // Home Screen resume is itself a navigation, so never reload it in a loop.
     if(changed&&!opening&&navigator.onLine!==false){
       save();
       const next=address(href);
       if(!pop)history.pushState(null,'',next);
       else if(location.href!==next)history.replaceState(history.state,'',next);
       location.reload();
       return;
     }
     finishOpening();
     if(!home&&(pop||active.name===name)){location.replace(href);return}
     if(home&&pop)history.replaceState(history.state,'',address(active.url));
     failed(href,changed);
   }finally{
     if(mine===ticket)pending('');
     scheduleWarmup();
   }
 }
 function localLink(event){
   const a=event.target.closest?.('a[href]');
   if(!a||a.hasAttribute('download')||a.dataset.reload||a.dataset.guideLink||!home&&a.target&&a.target!=='_self')return;
   const url=targets.get(a)||new URL(a.getAttribute?.('href')||a.href,current());
   const name=pageOf(url,root);
   if(!name)return;
   // Sets and equipment share the atlas navigation while loading their own data.
   const tab=a.closest?.('#tabs');
   return {url,menu:header.contains(a)||!!tab&&['equipment','sets'].includes(name),fragment:a.getAttribute?.('href')?.startsWith('#')};
 }
 document.addEventListener('click',event=>{
   if(event.defaultPrevented||event.button!==0||!home&&(event.metaKey||event.altKey||event.ctrlKey||event.shiftKey))return;
   const link=localLink(event);
   if(!link)return;
   const {url,menu}=link;
   if(pageOf(url,root)===active.name&&!menu){
     cancel();
     if(home&&!link.fragment){
       event.preventDefault();
       const next=address(url);
       if(next!==location.href){
         history.pushState(null,'',next);
         switchPage(url,false,true);
       }
     }
     return;
   }
   event.preventDefault();
   switchPage(url,menu);
 },!!home);
 // A direct navigation hint can jump the background queue.
 let hoverTimer;
 function hint(event){
   clearTimeout(hoverTimer);
   const info=localLink(event);
   if(!info?.menu||!canLoadAhead())return;
   const name=pageOf(info.url,root);
   if(views.has(name)&&!views.get(name).deferred)return;
   const start=()=>{if(canLoadAhead())load(name).then(activateAssets).catch(()=>{})};
   if(event.type==='pointerover')hoverTimer=setTimeout(start,85);
   else start();
 }
 header.addEventListener('pointerover',hint);
 header.addEventListener('pointerleave',()=>clearTimeout(hoverTimer));
 header.addEventListener('pointerdown',hint);
 header.addEventListener('focusin',hint);
 window.addEventListener('popstate',()=>switchPage(current(),false,true));
 window.addEventListener('hashchange',event=>{
   const url=current();
   if(active.url===url.href||pageOf(url,root)!==active.name)return;
   cancel();emit('hashchange',event);remember();saveNavigation();
 });
 window.addEventListener('resize',e=>emit('resize',e));
 document.addEventListener('visibilitychange',()=>{
   if(document.visibilityState==='hidden'&&active.dirty)save();
   updateWarmup();
 });
 navigator.connection?.addEventListener?.('change',updateWarmup);
 window.addEventListener('online',updateWarmup);
 window.addEventListener('offline',updateWarmup);
 window.addEventListener('pagehide',()=>{
   suspended=true;
   cancelWarmup();
   if(active.dirty)save();
 });
 window.addEventListener('pageshow',e=>{
   suspended=false;
   emit('pageshow',e);
   if(initialScroll!=null&&!e.persisted)window.scrollTo({top:initialScroll,behavior:'instant'});
   initialScroll=null;
   scheduleWarmup();
 });
})();
