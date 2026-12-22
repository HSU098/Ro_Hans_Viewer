'use strict';
// Keep the six plain HTML entry points usable by bookmarks, new tabs and local file downloads.
(function(){
 const pages=['atlas','boss','sets','skills','equipment','updates'];
 const scripts=new Set(('theme progress app portraits gs card-ui atlas catalog sets equipment-model equipment updates attributes '+
   'loadout gear-bonus set-bonus outfit raid projection skill-model calculator talent-rules talents skills').split(' '));
 const styles='site atlas card-ui card-tools equipment sets loadout attributes talents skills calculator theme updates navigation'.split(' ');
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
 const detailHash=hash=>/^#(?:cards|monsters|bosses|stages|news|equipment|sets)\//.test(hash);
 const start=pageOf(new URL(location.href),root);
 const header=document.querySelector('body > header');
 if(!start||!header)return;
 const nav=header.querySelector('nav'),links=[...nav.querySelectorAll('a')];
 const meta=document.querySelector('meta[name="description"]');
 const resources=new Map(),loaders=new Map(),views=new Map(),initializers=new Map();
 const main=document.documentElement;
 const keyOf=link=>pageOf(new URL(link.href),root);
 const cssOrder=name=>styles.indexOf(name.split('.')[0]);
 const labels=new Map(links.map(a=>[keyOf(a),a.textContent.trim()]));
 const createView=(name,doc)=>({
   name,title:doc.title,description:doc.querySelector('meta[name="description"]')?.content||'',
   css:new Set(),fragment:document.createDocumentFragment(),handlers:new Map(),bodyClass:doc.body.className,
   url:'',returnURL:'',scroll:0,modal:null,started:false
 });
 let active=createView(start,document);
 active.url=location.href;
 active.started=true;
 views.set(start,active);
 for(const node of document.querySelectorAll('head link[rel="stylesheet"],head script[src]')){
   const style=node.tagName==='LINK',src=node.getAttribute(style?'href':'src');
   const file=asset(src,style?'css':'js');
   resources.set(file,{node,src,loaded:Promise.resolve()});
   if(style)active.css.add(file);
 }
 const announce=document.createElement('div');
 announce.className='app-status';
 announce.setAttribute('role','status');
 header.append(announce);
 const barHeight=()=>{
   const top=nav.offsetTop,lift=top>20?top-7:0,height=header.offsetHeight-lift;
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
   if(pageOf(new URL(location.href),root)!==active.name)return;
   if(!['#search','#filters'].includes(location.hash))active.url=location.href;
   schedule();
   if(!detailHash(location.hash))active.returnURL='';
 }
 // Only the visible view can save. Mount all of its modules first, then
 // restore the model before rendering the selected section or scrolling.
 const progress=window.HansProgress?.(root,pages,header);
 let timer,initialScroll;
 const detail=hash=>detailHash(hash)||/^#(?:card-\d+|skill-[\w-]+)$/.test(hash);
 const pathFor=(name,suffix)=>new URL(name+'.html'+suffix,root).href;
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
     const oldURL=location.href;
     history.replaceState(history.state,'',view.reopen);
     view.returnURL=oldURL;
     emit('hashchange',{oldURL,newURL:view.reopen,resumeList:true,restoring:view.restoring});
     const modal=document.querySelector('body > dialog[open]');
     if(modal&&view.restoring)modal.scrollTop=view.previous.inside;
     view.reopen='';
   }
   remember();view.ready=true;
   view.previous=null;
   schedule();
 }
 function save(){
   clearTimeout(timer);
   if(!progress||!active.ready)return;
   const {name,parts}=active,here=new URL(active.url);
   const modal=document.querySelector('body > dialog[open]');
   const values={};
   if(active.incomplete)return progress.write(name,null);
   for(const [key,part] of parts){
     try{values[key]=part.snapshot()}catch{return progress.write(name,null)}
   }
   const route=progress.route(name,here);
   let list=route;
   if(modal&&detail(here.hash)){
     const back=modal.querySelector('a#return')?.getAttribute('href');
     const fallback=name==='skills'?'#'+(values.skills?.section||'calculator'):here.href.split('#')[0];
     list=progress.route(name,new URL(active.returnURL||back||fallback,here));
   }
   progress.write(name,{route,list,top:window.scrollY,inside:modal?.scrollTop||0,parts:values},active.edited);
   active.edited=false;
   active.dirty=false;
 }
 function schedule(event){
   if(!progress||!active.ready)return;
   if(event?.target?.closest?.('header'))return;
   if(event&&['input','change','click'].includes(event.type))active.edited=true;
   active.dirty=true;
   clearTimeout(timer);timer=setTimeout(save,180);
 }
 window.HansApp={register,listen,remember,persist,saved};
 const initialURL=begin(active,new URL(location.href),true);
 if(initialURL!==location.href){
   history.replaceState(history.state,'',initialURL);
   active.url=initialURL;
 }
 function startPage(){
   if(views.get(start)!==active||active.ready)return;
   ready(active);
   if(active.savedTop!=null){
     initialScroll=active.savedTop;
     window.scrollTo({top:initialScroll,behavior:'instant'});
   }
 }
 document.addEventListener('DOMContentLoaded',startPage,{once:true});
 if(progress){
   progress.install(save);
   for(const event of ['input','change','click','toggle','scroll'])document.addEventListener(event,schedule,{capture:true,passive:true});
   for(const event of ['pointerdown','keydown','wheel','touchstart'])window.addEventListener(event,()=>{initialScroll=null},{passive:true});
   const flush=()=>{if(active.dirty)save()};
   window.addEventListener('pagehide',flush);
   document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()});
 }


 function resource(src,kind){
   const file=asset(src,kind),style=kind==='css';
   const prior=resources.get(file);
   if(prior){
     if(prior.src!==src)throw Error('頁面版本已更新');
     return prior.loaded;
   }
   const node=document.createElement(style?'link':'script');
   const loaded=new Promise((resolve,reject)=>{
     node.onload=()=>resolve();
     node.onerror=()=>{resources.delete(file);node.remove();reject(Error('無法讀取頁面資源'))};
   });
   resources.set(file,{src,node,loaded});
   if(style){
     // Insert once, in cascade order. Park inactive sheets without dropping them.
     node.rel='stylesheet';node.media='not all';node.href=src;
     const next=[...document.head.querySelectorAll('link[rel="stylesheet"]')].find(x=>
       cssOrder(asset(x.getAttribute('href'),'css'))>cssOrder(file));
     document.head.insertBefore(node,next||null);
   }else{
     node.async=false;node.src=src;
     document.head.append(node);
   }
   return loaded;
 }
 async function prepare(name){
   // The request path comes only from the fixed page list. Never forward query, hash or credentials.
   if(!pages.includes(name))throw Error('未知頁面');
   const url=new URL(name+'.html',root);
   const response=await fetch(url,{credentials:'omit',mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer'});
   if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))throw Error('無法讀取頁面');
   const doc=new DOMParser().parseFromString(await response.text(),'text/html');
   if(!doc.querySelector('body > main')||!doc.querySelector('head script[src^="./app.js?"]')||
      doc.querySelector('base, body script:not([type="application/json"]),body iframe,body object,body embed'))throw Error('不相容的頁面');
   const view=createView(name,doc),wait=[];
   for(const link of doc.head.querySelectorAll('link[rel="stylesheet"]')){
     const src=link.getAttribute('href');
     view.css.add(asset(src,'css'));
     wait.push(resource(src,'css'));
   }
   for(const script of doc.head.querySelectorAll('script[src]'))wait.push(resource(script.getAttribute('src'),'js'));
   await Promise.all(wait);
   if(!initializers.has(name))throw Error('沒有可用的頁面程式');
   for(const el of [...doc.body.children])if(el.tagName!=='HEADER')view.fragment.append(el);
   views.set(name,view);
   return view;
 }
 function load(name){
   if(views.has(name))return Promise.resolve(views.get(name));
   if(!loaders.has(name))loaders.set(name,prepare(name).finally(()=>loaders.delete(name)));
   return loaders.get(name);
 }
 function park(){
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
   const changed=view.url!==href,first=!view.started;
   // An inter-page detail link opens over the last list. It must not become the
   // next destination of the main navigation or replace that list's scroll offset.
   const resumeList=!first&&changed&&detailHash(new URL(href).hash);
   if(resumeList)view.returnURL ||= view.url;
   const position=first?(view.savedTop??0):(!changed||resumeList||href===view.returnURL)?view.scroll:0;
   park();
   if(!pop)history.pushState(null,'',href);
   else if(location.href!==href)history.replaceState(history.state,'',href);
   active=view;
   for(const [file,{node}] of resources)if(file.endsWith('.css')){
     const media=view.css.has(file)?'all':'not all';
     if((node.media||'all')!==media)node.media=media;
   }
   document.body.className=view.bodyClass;
   document.title=view.title;
   if(meta)meta.content=view.description;
   for(const a of links){
     if(keyOf(a)===view.name)a.setAttribute('aria-current','page');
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
     if(changed)emit('hashchange',{oldURL:view.url,newURL:href,resumeList});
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
   announce.textContent=labels.get(view.name);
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
 function failed(href){
   const retry=document.createElement('a');
   retry.href=href;retry.dataset.reload='true';
   retry.textContent='重新開啟';
   announce.classList.add('app-failed');
   announce.replaceChildren('暫時無法切換，請檢查連線或版本。',retry);
 }
 async function switchPage(url,menu,pop=false){
   const name=pageOf(url,root);
   if(!name)return;
   cancel();
   const mine=ticket;
   if(!pop)remember();
   if(name===active.name){
     if(pop&&active.url!==url.href){
       const oldURL=active.url;
       emit('hashchange',{oldURL,newURL:url.href});remember();
     }else if(menu)window.scrollTo({top:0,behavior:'instant'});
     return;
   }
   pending(name);
   const href=destination(url,views.get(name),menu);
   try{
     const view=views.get(name)||await load(name);
     if(mine!==ticket)return;
     show(view,href,pop,menu);
   }catch(error){
     if(mine!==ticket)return;
     if(pop||active.name===name){location.replace(href);return}
     failed(href);
   }finally{if(mine===ticket)pending('')}
 }
 function localLink(event){
   const a=event.target.closest?.('a[href]');
   if(!a||a.hasAttribute('download')||a.dataset.reload||a.target&&a.target!=='_self')return;
   const url=new URL(a.href,location.href);
   if(!pageOf(url,root))return;
   return {url,menu:header.contains(a)};
 }
 document.addEventListener('click',event=>{
   if(event.defaultPrevented||event.button!==0||event.metaKey||event.altKey||event.ctrlKey||event.shiftKey)return;
   const link=localLink(event);
   if(!link)return;
   const {url,menu}=link;
   if(pageOf(url,root)===active.name&&!menu){cancel();return}
   event.preventDefault();
   switchPage(url,menu);
 });
 // Predict only explicit navigation intent. A slow or metered connection waits for a click.
 let hoverTimer;
 function hint(event){
   clearTimeout(hoverTimer);
   const info=localLink(event);
   if(!info?.menu||navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType||''))return;
   const name=pageOf(info.url,root);
   if(views.has(name))return;
   const start=()=>load(name).catch(()=>{});
   if(event.type==='pointerover')hoverTimer=setTimeout(start,85);
   else start();
 }
 header.addEventListener('pointerover',hint);
 header.addEventListener('pointerleave',()=>clearTimeout(hoverTimer));
 header.addEventListener('pointerdown',hint);
 header.addEventListener('focusin',hint);
 window.addEventListener('popstate',()=>switchPage(new URL(location.href),false,true));
 window.addEventListener('hashchange',event=>{
   if(active.url===location.href||pageOf(new URL(location.href),root)!==active.name)return;
   cancel();emit('hashchange',event);remember();
 });
 window.addEventListener('resize',e=>emit('resize',e));
 window.addEventListener('pageshow',e=>{
   emit('pageshow',e);
   if(initialScroll!=null&&!e.persisted)window.scrollTo({top:initialScroll,behavior:'instant'});
   initialScroll=null;
 });
})();
