import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createContext,runInContext,runInNewContext} from 'node:vm';
import app from '../site/app.js';
const {pageOf,asset,destination}=app;

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8').replaceAll('\r\n','\n');
const names=['atlas','boss','sets','skills','equipment','myths','updates'];
const pages=Object.fromEntries(names.map(name=>[name,read(name+'.html')]));
const source=read('app.js');
const base='https://example.invalid/Ro_Hans_Viewer/';

test('七個入口載入同一版導覽程式，靜態連結仍可直接開啟',()=>{
  const version=createHash('sha256').update(source).digest('hex').slice(0,12);
  const home='./home.js?v='+createHash('sha256').update(read('home.js')).digest('hex').slice(0,12);
  const progress='./progress.js?v='+createHash('sha256').update(read('progress.js')).digest('hex').slice(0,12);
  for(const [name,html] of Object.entries(pages)){
    assert.ok(html.includes('<script src="'+home+'"></script>')&&html.indexOf(home)<html.indexOf(progress),name);
    assert.ok(html.includes(progress)&&html.indexOf(progress)<html.indexOf('./app.js?v='),name);
    const scripts=[...html.matchAll(/<script\b[^>]*\bsrc="(\.\/app\.js[^"]*)"/g)];
    assert.deepEqual(scripts.map(m=>m[1]),['./app.js?v='+version],name);
    const nav=html.match(/<nav aria-label="主導覽">([\s\S]*?)<\/nav>/)[1];
    assert.deepEqual([...nav.matchAll(/href="\.\/(\w+)\.html"/g)].map(m=>m[1]),names.filter(x=>x!=='equipment'&&x!=='boss'),name);
  }
});

test('技能或套裝先載入時，共用程式只執行一次，七頁能在同一視窗註冊',()=>{
  for(const first of ['skills','sets']){
    const loaded=new Set(['app.js','theme.js']),registered=new Set();
    const HansApp={register(name,fn){assert.equal(typeof fn,'function');registered.add(name)}};
    const ctx=createContext({window:{HansApp},document:{}});
    for(const name of [first,...names]){
      for(const [,src] of pages[name].matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)){
        const file=asset(src,'js');
        if(loaded.has(file))continue;
        loaded.add(file);
        runInContext(read(file),ctx,{filename:file});
      }
      assert.ok(registered.has(name),name);
    }
  }
});

const root=new URL(base);
const href=p=>new URL(p,root).href;
test('僅攔截同站同目錄的七頁，外部網址、下載和其他專案交給瀏覽器',()=>{
  for(const name of names){
    for(const tail of ['', '?q=卡片&page=2', '#cards/4419?lap=6']){
      assert.equal(pageOf(new URL(name+'.html'+tail,root),root),name);
    }
  }
  for(const link of ['../atlas.html','other/boss.html','//example.org/atlas.html',
    'https://example.org/Ro_Hans_Viewer/atlas.html','https://example.invalid:1234/Ro_Hans_Viewer/atlas.html',
    'http://example.invalid/Ro_Hans_Viewer/atlas.html','https://reader@example.invalid/Ro_Hans_Viewer/atlas.html',
    'skills.html/extra','atlas.html.txt','atlas%2ehtml','index.html','cards.csv','mailto:hello@example.org']){
    assert.equal(pageOf(new URL(link,root),root),'',link);
  }
});

test('動態載入範圍涵蓋各頁本機腳本與樣式，排除非清單資源及網址替換',()=>{
  for(const [page,html] of Object.entries(pages)){
    const scripts=[...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)];
    const styles=[...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)];
    assert.ok(scripts.length&&styles.length,page);
    for(const [kind,list] of [['js',scripts],['css',styles]]){
      for(const [,src] of list)assert.equal(asset(src,kind),src.slice(2).split('?')[0],page+' '+src);
    }
  }
  for(const src of ['//example.org/skills.js?v=abcdef123456','../skills.js?v=abcdef123456',
    './other/skills.js?v=abcdef123456','./unknown.js?v=abcdef123456','./skills.js?v=abcdef123456&extra=1',
    './skills.js?v=abcdef123456#x','./skills.js?v=wrong','./skills.css?v=abcdef123456']){
    assert.throws(()=>asset(src,'js'),src);
  }
  assert.throws(()=>asset('./atlas.js?v=abcdef123456','css'));
});

test('主導覽回到使用者上次的清單或技能區，明確的分享連結、上一頁網址優先',()=>{
  for(const [page,last] of [
    ['atlas','atlas.html#cards?q=波利&lap=5&page=2'],['skills','skills.html#talents?job=archbishop'],
    ['boss','boss.html?job=魔法&lap=3'],['equipment','equipment.html#equipment?set=b1_marsh'],
    ['myths','myths.html#myths/mammoth'],['myths','myths.html#myths/gemini'],['myths','myths.html#myths/overflow'],['myths','myths.html#myths/kiel'],
    ['sets','sets.html#sets?kind=雙卡組合'],['updates','updates.html#news?page=3']
  ]){
    const entry=new URL(page+'.html',root);
    const view={url:href(last)};
    assert.equal(destination(entry,undefined,true),entry.href);
    assert.equal(destination(entry,view,true),view.url);
    assert.equal(destination(entry,view,false),entry.href);
    const details={url:href(page+'.html#detail'),returnURL:view.url};
    assert.equal(destination(entry,details,true),view.url);
    for(const tail of ['?job=遠程','#cards/4441','?lap=6#card-4640']){
      const direct=new URL(page+'.html'+tail,root);
      assert.equal(destination(direct,details,true),direct.href);
      assert.equal(destination(direct,details,false),direct.href);
    }
  }
});

// The real router controls two mock pages. A form field stands in for each page's main subtree.
function browser({start=href('atlas.html'),offline=false,saveData=false,storage,ios=false,installed=false,
  idle=false,gate,phoneInset,release='',remote=()=>release}={}){
  const location=new URL(start),requests=[],events={},starts=[],reloads=[];
  location.reload=()=>reloads.push(location.href);
  const on=(key,fn)=>events[key]=fn;
  const stack=[start];let index=0;
  const history={
    pushState(_,title,next){stack.splice(++index,Infinity,next);location.href=next},
    replaceState(_,title,next){location.href=next;stack[index]=location.href},
    go(n){index+=n;location.href=stack[index];events.popstate()}
  };
  const menu=names.map(name=>({
    href:href(name+'.html'),textContent:name,menu:true,dataset:{},hasAttribute:()=>false,
    setAttribute(k,v){if(k==='href')this.href=new URL(v,location).href},
    getAttribute(k){return k==='href'?this.href:null},removeAttribute(){},
    click(){return fire(name+'.html',{node:this})}
  }));
  const header={tagName:'HEADER',dataset:{},addEventListener:on,append(){},
    querySelectorAll:()=>menu,querySelector:s=>s==='nav'?{offsetTop:53,querySelectorAll:()=>menu}:null,offsetHeight:150,contains:a=>a.menu};
  function page(name,revision=release){
    const field={tagName:'MAIN',name,value:''};
    return {title:name,head:{querySelectorAll:()=>[]},
      body:{className:name,children:[header,field],append(f){this.children.push(...f.nodes.splice(0))}},
      querySelector:s=>s==='meta[name="hans-release"]'?{content:revision}:
        s==='body > header'?header:s==='body > main'||s.startsWith('head script')?field:null};
  }
  const document={...page(pageOf(location,root)||'atlas'),addEventListener:on,dispatchEvent(){},querySelectorAll:()=>[],
    removeEventListener(k,fn){if(events[k]===fn)delete events[k]},
    documentElement:{style:{setProperty(k,v){this[k]=v}},classList:{add(){},remove(){}}},
    createElement:()=>({dataset:{},setAttribute(){},classList:{add(){},remove(){}},replaceChildren(){}}),
    createDocumentFragment:()=>({nodes:[],append(el){
      document.body.children=document.body.children.filter(node=>node!==el);
      this.nodes.push(el);
    }})};
  const fetch=async(url,options)=>{
    requests.push({url:url.href,options});
    if(gate)await gate(url);
    if(offline)throw Error('offline');
    const name=pageOf(url,root);
    return new Response(JSON.stringify([name,remote(name,options)]),{headers:{'Content-Type':'text/html'}});
  };
  const DOMParser=class{parseFromString(payload){return page(...JSON.parse(payload))}};
  const window={location,history,fetch,DOMParser,addEventListener:on,scrollY:0,scrollTo({top}){this.scrollY=top}};
  window.localStorage=storage;
  window.navigator={standalone:ios,connection:{saveData,addEventListener:(k,fn)=>on('connection'+k,fn)}};
  window.matchMedia=query=>({matches:installed&&query==='(display-mode: standalone)'});
  if(phoneInset!==undefined){
    const nav=header.querySelector('nav');
    header.querySelector=s=>s==='nav'?nav:null;
    header.offsetHeight+=phoneInset;
    header.getBoundingClientRect=()=>({top:-20});
    nav.getBoundingClientRect=()=>({top:nav.offsetTop+phoneInset-20});
    window.getComputedStyle=()=>({paddingTop:phoneInset+'px'});
    window.matchMedia=query=>({matches:query==='(max-width: 720px)'});
  }
  const timers=new Map(),jobs=new Map();
  let sequence=0;
  const enqueue=list=>(fn,delay)=>{list.set(++sequence,{fn,delay});return sequence};
  function run(list=timers){
    const next=[...list.entries()].sort((a,b)=>a[1].delay-b[1].delay)[0];
    if(!next)return false;
    list.delete(next[0]);next[1].fn();return true;
  }
  if(idle){
    window.requestIdleCallback=enqueue(jobs);
    window.cancelIdleCallback=id=>jobs.delete(id);
  }
  runInNewContext(read('home.js')+'\n'+(storage?read('progress.js')+'\n':'')+source,{window,document,history,location,URL,URLSearchParams,
    fetch,DOMParser,Event,navigator:window.navigator,clearTimeout:id=>timers.delete(id),setTimeout:enqueue(timers)});
  for(const name of names)window.HansApp?.register(name,()=>starts.push(name));
  function fire(path,opts={},type='click'){
    const link=opts.node||{href:href(path),menu:true,dataset:{},hasAttribute:()=>false,...opts.link};
    const event={type,button:0,target:{closest:()=>link},preventDefault(){this.defaultPrevented=true},...opts};
    events[type]?.(event);
    return !!event.defaultPrevented;
  }
  function showCard(){
    // A relative anchor's href follows the document URL, including a popstate to another page.
    const back={getAttribute:k=>k==='href'?'#cards':null,get href(){return new URL('#cards',location).href}};
    const modal={tagName:'DIALOG',open:true,scrollTop:60,addEventListener(){},
      querySelector:s=>s==='a#return'?back:null,close(){this.open=false},showModal(){this.open=true}};
    document.body.children.push(modal);
    const query=document.querySelector;
    document.querySelector=s=>s==='body > dialog[open]'&&modal.open?modal:query(s);
    return modal;
  }
  return {fire,menu,document,window,history,location,requests,starts,showCard,events,reloads,
    timer:()=>run(),idle:()=>run(jobs),
    field:()=>document.body.children.find(el=>el.tagName==='MAIN')};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('新舊圖鑑混用時只重查一次，重查成功沿用原視窗，請求不夾帶使用者篩選',async()=>{
  const release='1234abcd1234abcd';
  const b=browser({release,remote:(_,options)=>options.cache==='reload'?release:'abcdabcdabcdabcd'});
  b.fire('boss.html?q=火#card-4430',{link:{menu:false}});
  await settle();
  assert.deepEqual(b.requests.map(r=>r.url),[href('boss.html?v='+release),href('boss.html')]);
  assert.ok(b.requests.every(r=>r.options.credentials==='omit'&&r.options.referrerPolicy==='no-referrer'));
  assert.deepEqual(b.reloads,[]);
  assert.equal(b.field().name,'boss');
  assert.equal(b.location.href,href('boss.html?q=火#card-4430'));
  b.fire('atlas.html');b.fire('boss.html');
  assert.equal(b.requests.length,2);
});

test('背景讀到新版本不影響目前畫面，只有實際切換時才存檔並更新同一視窗',async()=>{
  for(const ios of [false,true]){
    const storage=memory(),b=browser({ios,storage,release:'1122334455667788',remote:()=>'ffeeddccbbaa0099'});
    savePanel(b);
    b.field().value='卡片篩選';b.window.scrollY=430;
    b.fire('myths.html',{},'pointerdown');await settle();
    assert.deepEqual(b.reloads,[]);
    assert.equal(b.field().name,'atlas');
    b.fire('myths.html#myths/burn',{link:{menu:false}});await settle();
    assert.deepEqual(b.reloads,[href(ios?'atlas.html?app=myths#myths/burn':'myths.html#myths/burn')]);
    const row=JSON.parse(storage.getItem(key('atlas')));
    assert.equal(row.parts.atlas.text,'卡片篩選');
    assert.equal(row.top,430);
    assert.deepEqual(b.starts,['atlas']);
  }
});

test('主畫面啟動時若版本仍不同，不會無限重整，重新點選可在原文件恢復',async()=>{
  let stale=true;
  const b=browser({ios:true,start:href('atlas.html?app=myths#myths/burn'),storage:memory(),
    release:'1122334455667788',remote:()=>stale?'ff00000000000000':'1122334455667788'});
  savePanel(b);await settle();
  assert.equal(b.requests.length,2);
  assert.equal(b.field().name,'atlas');
  assert.deepEqual(b.reloads,[]);
  stale=false;b.menu[5].click();await settle();
  assert.equal(b.field().name,'myths');
  assert.equal(b.location.pathname,root.pathname+'atlas.html');
  assert.deepEqual(b.reloads,[]);
});

test('離線檔案、跨站、下載、開新分頁與頁內詳情都保留原生導覽',()=>{
  const local=browser({start:'file:///preview/site/atlas.html'});
  assert.equal(local.fire('skills.html'),false);
  assert.equal(local.history.scrollRestoration,undefined);
  const b=browser();
  for(const [url,opts] of [['https://other.test/skills.html'],['boss.html',{ctrlKey:true}],
    ['boss.html',{link:{target:'_blank'}}],['boss.html',{link:{hasAttribute:k=>k==='download'}}],
    ['atlas.html#cards/4419',{link:{menu:false}}]]){
    assert.equal(b.fire(url,opts),false,url);
  }
  assert.equal(b.requests.length,0);
});

test('首次點按與預載共用請求，前進後退及重新切頁沿用輸入值與捲動位置',async()=>{
  const b=browser();
  const initial=b.field();
  initial.value='王卡';b.window.scrollY=225;
  b.fire('skills.html',{},'pointerdown');
  assert.equal(b.fire('skills.html'),true);
  await settle();
  assert.equal(b.field().name,'skills');
  const skills=b.field();
  skills.value='12345';b.window.scrollY=420;
  b.history.go(-1);
  assert.equal(b.field(),initial);
  assert.equal(b.window.scrollY,225);
  b.history.go(1);
  assert.equal(b.field(),skills);
  assert.equal(b.window.scrollY,420);
  b.fire('atlas.html');
  assert.equal(b.field().value,'王卡');
  b.fire('skills.html');
  assert.equal(b.field().value,'12345');
  assert.deepEqual(b.starts,['atlas','skills']);
  assert.equal(b.requests.length,1);
});

test('指定的迷思連結從解答開頭閱讀，主選單與上一頁可還原原本位置',async()=>{
  for(const ios of [true,false]){
    const b=browser({ios});
    b.events.DOMContentLoaded();
    const guide=()=>b.fire('myths.html#myths/skill',{link:{menu:false}});
    guide();await settle();
    b.window.scrollY=670;
    b.fire('skills.html');await settle();
    b.history.go(-1);
    assert.equal(b.window.scrollY,670);
    b.fire('skills.html');b.fire('myths.html');
    assert.equal(b.window.scrollY,670);
    b.fire('skills.html');guide();
    assert.equal(b.window.scrollY,0);
    assert.equal(b.field().name,'myths');
    assert.equal(b.location.hash,'#myths/skill');
  }
});
test('技能頁在脫離文件前儲存內部位置，重新接上後才恢復',async()=>{
  const b=browser({start:href('skills.html')});
  const calls=[];
  for(const type of ['deactivate','activate']){
    b.window.HansApp.listen(type,()=>calls.push([type,b.field().name]));
  }
  b.fire('atlas.html');
  await settle();
  b.fire('boss.html');
  await settle();
  b.fire('skills.html');
  assert.deepEqual(calls,[['deactivate','skills'],['activate','skills']]);
});

for(const prior of [true,false]){
  test('從版本頁查卡後按上一頁，再選世界圖鑑'+(prior?'還原原有篩選和捲動':'回到卡片清單'),async()=>{
    const list=href('atlas.html#cards?q=abc'),updates=href('updates.html#news');
    const b=browser({start:prior?list:updates});
    let modal;
    b.window.HansApp.register('atlas',()=>{
      const visit=()=>{if(b.location.hash==='#cards/300251')modal=b.showCard()};
      b.window.HansApp.listen('hashchange',visit);
      visit();
    });
    if(prior){
      b.window.scrollY=415;
      b.fire('updates.html#news');
      await settle();
    }
    b.window.scrollY=88;
    b.fire('atlas.html#cards/300251',{link:{menu:false}});
    await settle();
    assert.equal(b.location.href,href('atlas.html#cards/300251'));
    assert.equal(modal.open,true);
    b.history.go(-1);
    await settle();
    assert.equal(b.location.href,updates);
    assert.equal(b.field().name,'updates');
    assert.equal(modal.open,false);
    b.fire('atlas.html');
    await settle();
    assert.equal(b.field().name,'atlas');
    assert.equal(b.location.href,prior?list:href('atlas.html#cards'));
    assert.equal(b.window.scrollY,prior?415:0);
    assert.equal(modal.open,false);
  });
}

test('連續切換以最後點選為準，較慢的頁面載好後不會搶走畫面',async()=>{
  const b=browser();
  b.fire('skills.html');
  b.fire('sets.html');
  await settle();
  assert.equal(b.field().name,'sets');
  assert.equal(b.location.href,href('sets.html'));
  assert.deepEqual(b.starts,['atlas','sets']);
  b.fire('skills.html');
  assert.equal(b.field().name,'skills');
  assert.deepEqual(b.starts,['atlas','sets','skills']);
  assert.equal(b.requests.length,2);
});

test('節省流量時不預載，失敗保留原頁、輸入與網址，重試不帶查詢資料',async()=>{
  const b=browser({saveData:true,offline:true});
  b.field().value='波利';
  b.fire('skills.html',{},'pointerdown');
  assert.equal(b.requests.length,0);
  for(const n of [1,2]){
    assert.equal(b.fire('boss.html?q=波利#card-123',{link:{menu:false}}),true);
    await settle();
    assert.equal(b.requests.length,n);
    assert.equal(b.location.href,href('atlas.html'));
    assert.equal(b.field().value,'波利');
    const {url,options}=b.requests.at(-1);
    assert.equal(url,href('boss.html'));
    assert.equal(options.credentials,'omit');
    assert.equal(options.mode,'same-origin');
    assert.equal(options.redirect,'error');
    assert.equal(options.referrerPolicy,'no-referrer');
  }
});

function memory(){
  const records=new Map();
  return {
    records,getItem:k=>records.get(k)??null,
    setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)
  };
}
const key=name=>'hans-progress-v1:'+root.pathname+':'+name;
function savePanel(b,name='atlas'){
  b.window.HansApp.persist(name,()=>({text:b.field().value}),s=>{b.field().value=s.text});
  b.events.DOMContentLoaded();
}
test('頁面隱藏時立即保存，重新整理、重開首頁和指定連結的還原優先權',()=>{
  const storage=memory(),url=href('atlas.html#cards?chapter=1&page=3');
  const a=browser({storage,start:url});
  savePanel(a);
  a.field().value='第一章';a.window.scrollY=349;a.events.pagehide();
  assert.equal(storage.getItem(key('last')),'atlas');
  for(const start of [url,href('atlas.html')]){
    const b=browser({storage,start});
    savePanel(b);
    assert.equal(b.location.href,url);
    assert.equal(b.field().value,'第一章');
    assert.equal(b.window.scrollY,349);
  }
  const link=href('atlas.html#monsters?q=波利');
  const shared=browser({storage,start:link});
  savePanel(shared);
  assert.equal(shared.location.href,link);
  assert.equal(shared.window.scrollY,0);
});
test('從其他圖鑑第一次進入單卡也沿用已保存的篩選，返回後仍停在原處',async()=>{
  const storage=memory(),url=href('atlas.html#cards?chapter=1&page=3');
  const a=browser({storage,start:url});
  savePanel(a);a.window.scrollY=623;a.events.pagehide();
  const b=browser({storage,start:href('updates.html')});
  const visited=[];
  b.window.HansApp.register('atlas',()=>{
    visited.push(b.location.href);
    b.window.HansApp.listen('hashchange',e=>{
      if(e.resumeList){visited.push(e.restoring);b.showCard()}
    });
  });
  b.events.DOMContentLoaded();
  b.fire('atlas.html#cards/300251',{link:{menu:false}});
  await settle();
  assert.deepEqual(visited,[url,false]);
  assert.equal(b.location.href,href('atlas.html#cards/300251'));
  b.history.go(-1);
  b.fire('atlas.html');
  assert.equal(b.location.href,url);
  assert.equal(b.window.scrollY,623);
});
test('舊分頁關閉時不會蓋掉其他分頁已更新或已清除的進度',()=>{
  const storage=memory();
  const old=browser({storage}),fresh=browser({storage});
  savePanel(old);savePanel(fresh);
  fresh.field().value='新版';fresh.events.pagehide();
  old.field().value='舊版';old.events.pagehide();
  assert.equal(JSON.parse(storage.getItem(key('atlas'))).parts.atlas.text,'新版');
  storage.removeItem(key('atlas'));
  fresh.events.scroll();fresh.events.pagehide();
  assert.equal(storage.getItem(key('atlas')),null);
});
test('技能頁依序還原配點、面板、試算；模組未載入時不破壞先前資料',()=>{
  const storage=memory();
  const url=href('skills.html#talents?v=0.29.0&job=arch_bishop&p=&active=acolyte');
  const a=browser({storage,start:url});
  for(const name of ['calculator','skills','talents'])a.window.HansApp.persist(name,()=>({name}));
  a.events.DOMContentLoaded();a.events.pagehide();
  const backup=storage.getItem(key('skills'));
  const b=browser({storage,start:href('skills.html')});
  assert.equal(b.location.href,url);
  savePanel(b,'talents');b.events.pagehide();
  assert.equal(storage.getItem(key('skills')),backup);
  const c=browser({storage,start:href('skills.html')});
  const order=[];
  for(const name of ['calculator','skills','talents'])c.window.HansApp.persist(name,()=>({name}),data=>order.push(data.name));
  c.window.HansApp.listen('ready',()=>order.push('ready'));
  c.events.DOMContentLoaded();
  assert.deepEqual(order,['talents','skills','calculator','ready']);
});
test('還原遠征怪物的來源、難度、裝備池展開狀態與原清單位置',()=>{
  const window={localStorage:memory()};
  const create=runInNewContext(read('progress.js')+'\ncreateProgress',{window,URL,URLSearchParams});
  const progress=create(root,names);
  const route='#monsters/dullahan?raid=raid_r8&difficulty=hell3';
  const list='#monsters?type='+encodeURIComponent('遠征副本')+'&page=2';
  const parts={atlas:{detail:{raidFolds:['gear']}}};
  assert.equal(progress.route('atlas',new URL('atlas.html'+route+'&unrelated=ignored',root)),route);
  progress.write('atlas',{route,list,parts,top:415,inside:710});
  const saved=create(root,names).read('atlas');
  assert.equal(saved.route,route);
  assert.equal(saved.list,list);
  assert.equal(saved.top,415);
  assert.equal(saved.inside,710);
  assert.equal(saved.parts.atlas.detail.raidFolds[0],'gear');
});
test('裝備詳情進度保留遠征來源、難度與武器品質，清單篩選獨立還原',()=>{
  const window={localStorage:memory()};
  const create=runInNewContext(read('progress.js')+'\ncreateProgress',{window,URL,URLSearchParams});
  const progress=create(root,names);
  const list='#equipment?group=weapon&page=2';
  for(const quality of [0,4]){
    const expected='#equipment/1143?group=weapon&page=2&raid=raid_r8&difficulty=hell5&quality='+quality;
    const route=progress.route('equipment',new URL('equipment.html'+expected+'&unrelated=ignored',root));
    assert.equal(route,expected);
    progress.write('equipment',{route,list,parts:{},inside:128});
    const saved=create(root,names).read('equipment');
    assert.equal(saved.route,expected);
    assert.equal(saved.list,list);
    assert.equal(saved.inside,128);
  }
});
test('只儲存允許的圖鑑欄位，阻擋任意導向與壞資料，無儲存權限仍可切頁',async()=>{
  const storage=memory();
  const b=browser({storage,start:href('atlas.html?unrelated=ignored#cards?q=波利&other=hidden')});
  savePanel(b);b.events.pagehide();
  const raw=storage.getItem(key('atlas'));
  assert.doesNotMatch(raw,/unrelated|ignored|other|hidden/);
  for(const broken of ['{',JSON.stringify({...JSON.parse(raw),list:'//example.org/atlas.html'})]){
    storage.setItem(key('atlas'),broken);
    const c=browser({storage});savePanel(c);
    assert.equal(c.location.href,href('atlas.html'));
  }
  const denied=()=>{throw Error('blocked')};
  const fallback=browser({storage:{getItem:denied,setItem:denied}});
  savePanel(fallback);fallback.events.pagehide();
  fallback.fire('boss.html');await settle();
  assert.equal(fallback.field().name,'boss');
});
test('本機進度面板只在開啟時查詢圖片，確認清圖與清除進度互不影響',async()=>{
  const store=memory(),nodes=[];
  function element(){
    const node={children:[],classList:{toggle(){}},setAttribute(){},focus(){},showModal(){},close(){},
      append(...values){this.children.push(...values)}};
    nodes.push(node);
    return node;
  }
  const theme={parentElement:{},before(){}};
  const header={...element(),querySelector:()=>theme};
  const find=cls=>nodes.find(n=>n.className===cls);
  const document={createElement:element,createElementNS:element};
  const data={cards:24,sprites:7,icons:25,items:18,limited:false};
  const storageBefore=JSON.stringify({route:'#talents',list:'#talents',parts:{atk:6831,points:1},top:200});
  store.setItem(key('skills'),storageBefore);
  const wait=Promise.withResolvers();
  let checks=0,clears=0;
  const window={localStorage:store,HansPortraits:{
    async cacheInfo(){checks++;return data},
    async clearCache(){clears++;await wait.promise;return {cards:0,sprites:0,icons:0,items:0,limited:false}}
  }};
  const create=runInNewContext(read('progress.js')+'\ncreateProgress',{document,window,URL,URLSearchParams});
  const progress=create(root,names,header);
  progress.install(()=>{});
  const open=async()=>{find('progress-entry').onclick();await settle()};
  const numbers=()=>find('picture-counts').children.map(n=>n.children[0].textContent);
  assert.equal(checks,0);
  await open();
  assert.deepEqual(numbers(),['24 張','7 張','25 張','18 張']);
  find('picture-clear').onclick();
  assert.equal(find('progress-clear').hidden,true);
  find('progress-close').onclick();
  assert.equal(clears,0);
  await open();
  find('picture-clear').onclick();
  find('picture-confirm').onclick();
  assert.equal(find('progress-clear').disabled,true);
  await open();
  assert.equal(checks,2);
  assert.equal(clears,1);
  wait.resolve();await settle();
  assert.deepEqual(numbers(),Array(4).fill('0 張'));
  assert.equal(find('picture-clear').disabled,true);
  assert.equal(store.getItem(key('skills')),storageBefore);
  assert.equal(progress.clear(),true);
  assert.equal(clears,1);
});
test('清除範圍限本專案的進度，保留收藏與背景，離開頁面不會把進度寫回',()=>{
  const storage=memory(),window={localStorage:storage};
  const create=runInNewContext(read('progress.js')+'\ncreateProgress',{window,URL,URLSearchParams});
  const store=create(root,names);
  for(const n of [...names,'last'])storage.setItem(key(n),'old');
  for(const k of ['theme','hans-boss-cards-v1','hans-progress-v1:/else/:atlas'])storage.setItem(k,'keep');
  assert.equal(store.clear(),true);
  store.write('atlas',{route:'#stages'});
  assert.deepEqual([...storage.records.values()],['keep','keep','keep']);
});

test('圖鑑資源載入不全不會將空畫面存回本機',()=>{
  const storage=memory(),a=browser({storage});
  savePanel(a);
  a.field().value='保留的條件';a.events.pagehide();
  const before=storage.getItem(key('atlas'));
  const b=browser({storage});
  b.events.DOMContentLoaded();b.events.pagehide();
  assert.equal(storage.getItem(key('atlas')),before);
});

test('手機主畫面僅收起品牌列，捲動時保留狀態列安全區和完整選單',()=>{
  for(const phoneInset of [0,47,59]){
    const b=browser({ios:true,phoneInset});
    b.events.DOMContentLoaded();
    const css=b.document.documentElement.style;
    assert.equal(css['--app-lift'],'46px');
    assert.equal(css['--app-height'],(104+phoneInset)+'px');
  }
});
test('主畫面與標準獨立模式在同一文件內切換所有圖鑑，寬螢幕保留完整頁首',async()=>{
  for(const options of [{ios:true},{installed:true},{start:href('atlas.html?launch=home')}]){
    const b=browser(options);
    b.events.DOMContentLoaded();
    assert.ok(b.window.HansApp.standalone);
    const css=b.document.documentElement.style;
    assert.equal(css['--app-lift'],'0px');
    assert.equal(css['--app-height'],'150px');
    for(const [i,a] of b.menu.entries()){
      assert.equal(new URL(a.href).hash,'#hans-'+names[i]);
      assert.equal(new URL(a.href).pathname,root.pathname+'atlas.html');
      assert.equal(a.click(),true);
      await settle();
      assert.equal(b.field().name,names[i]);
      assert.equal(b.location.href,href('atlas.html?app='+names[i]));
      b.field().value='已保存'+i;b.window.scrollY=i*101;
    }
    for(let i=names.length-2;i>=0;i--){
      b.history.go(-1);
      assert.equal(b.field().value,'已保存'+i);
      assert.equal(b.window.scrollY,i*101);
    }
    assert.equal(b.requests.length,names.length-1);
    assert.deepEqual(b.starts,names);
  }
  const normal=browser();
  assert.equal(normal.window.HansApp.standalone,false);
  assert.equal(normal.document.documentElement.style['--app-lift'],'46px');
});
test('主畫面將舊王卡進度和分享網址移入冒險圖鑑，保留原記錄與捲動位置',async()=>{
  const storage=memory(),original=JSON.stringify({route:'?chapter=2&page=3',list:'?chapter=2&page=3',top:489,parts:{boss:{folded:true}}});
  storage.setItem(key('boss'),original);
  for(const start of [href('atlas.html?launch=home'),href('atlas.html?app=boss&chapter=2&page=3'),href('atlas.html')]){
    storage.setItem(key('last'),'boss');
    const b=browser({storage,start,ios:true});
    savePanel(b);
    await settle();
    assert.equal(b.location.href,href('atlas.html?app=atlas#cards?chapter=2&page=3'));
    assert.equal(b.field().name,'atlas');
    assert.equal(b.window.scrollY,489);
    assert.equal(b.requests.length,0);
    b.events.pagehide();
    assert.equal(storage.getItem(key('last')),'atlas');
    assert.equal(storage.getItem(key('boss')),original);
  }
  const link=browser({storage,start:href('atlas.html#cards?q=波利'),ios:true});
  savePanel(link);
  assert.equal(link.field().name,'atlas');
  assert.equal(decodeURI(link.location.hash),'#cards?q=波利');
  assert.equal(link.requests.length,0);
});
test('舊王卡分享連結帶入指定單卡等級，進入清單則忽略等級',async()=>{
  for(const target of ['#card-4996','']){
    const params=new URLSearchParams({app:'boss',lap:'6',grade:'改⁵+1'});
    const b=browser({start:href('atlas.html?'+params+target),ios:true});
    savePanel(b);
    await settle();
    const [route,query]=b.location.hash.split('?');
    assert.equal(route,target?'#cards/4996':'#cards');
    assert.equal(new URLSearchParams(query).get('grade'),target?'改⁵+1':null);
  }
});
test('冒險圖鑑的舊版範圍不會留在進度中，原有條件和位置仍可復原',()=>{
  for(const [old,canonical] of [
    ['#bosses?chapter=2&scope=boss&page=2','#monsters?chapter=2&page=2'],
    ['#cards?scope=boss&lap=6&saved=1','#cards?lap=6&saved=1']
  ]){
    const storage=memory();
    storage.setItem(key('atlas'),JSON.stringify({route:old,list:old,top:548,parts:{atlas:{text:'保留'}}}));
    const b=browser({storage,start:href('atlas.html')});
    savePanel(b);
    assert.equal(b.location.hash,canonical);
    assert.equal(b.window.scrollY,548);
    assert.equal(b.field().value,'保留');
    b.events.pagehide();
    const record=JSON.parse(storage.getItem(key('atlas')));
    assert.equal(record.route,canonical);
    assert.equal(record.list,canonical);
  }
});
test('App 中的站內詳情與新分頁連結留在啟動頁，外部和下載連結不攔截',async()=>{
  const b=browser({ios:true,start:href('skills.html#calculator')});
  b.events.DOMContentLoaded();
  assert.equal(b.fire('atlas.html#cards/300251',{link:{menu:false,target:'_blank'}}),true);
  await settle();
  assert.equal(b.location.href,href('skills.html?app=atlas#cards/300251'));
  assert.equal(b.fire('sets.html#sets/S9',{link:{menu:false}}),true);
  await settle();
  assert.equal(b.location.href,href('skills.html?app=sets#sets/S9'));
  assert.equal(b.fire('https://example.com/sets.html',{link:{menu:false,target:'_blank'}}),false);
  assert.equal(b.fire('boss.html',{link:{hasAttribute:()=>true}}),false);
  assert.throws(()=>b.window.HansApp.address(href('../other/atlas.html')));
  b.history.go(-1);
  assert.equal(b.field().name,'atlas');
  b.history.go(-1);
  assert.equal(b.location.href,href('skills.html?app=skills#calculator'));
});
test('App 離線時保留原頁，可再重試，未載入的進度不會被清空',async()=>{
  const storage=memory();
  storage.setItem(key('last'),'skills');
  const b=browser({ios:true,storage,offline:true});
  savePanel(b);
  await settle();
  assert.equal(b.location.href,href('atlas.html?app=atlas'));
  assert.equal(b.field().name,'atlas');
  b.events.pagehide();
  assert.equal(storage.getItem(key('last')),'skills');
  assert.equal(b.menu[1].click(),true);
  await settle();
  assert.equal(b.requests.length,2);
  assert.equal(b.location.href,href('atlas.html?app=atlas'));
});
test('主畫面程式尚未下載完時先攔截主選單，完成後只重播最後一個選擇',()=>{
  const events={};
  const document={documentElement:{classList:{add(){}}},addEventListener:(k,fn)=>events[k]=fn,
    removeEventListener:(k,fn)=>{if(events[k]===fn)delete events[k]}};
  const location=new URL('atlas.html?launch=home',root);
  const window={navigator:{standalone:true}};
  runInNewContext(read('home.js'),{window,document,location,URL});
  const home=window.HansHome(root,names,pageOf);
  const links=[{},{}];
  for(const link of links){
    const event={button:0,target:{closest:()=>link},preventDefault(){this.defaultPrevented=true}};
    events.click(event);
    assert.equal(event.defaultPrevented,true);
  }
  assert.equal(home.release(),links.at(-1));
  assert.equal(events.click,undefined);
});

test('App 切換天賦後立即關閉，無須等計時器或 pagehide 即可接續配點',async()=>{
  const storage=memory(),b=browser({storage,ios:true});
  const mountSkills=screen=>screen.window.HansApp.register('skills',()=>{
    const app=screen.window.HansApp;
    for(const name of ['talents','skills','calculator']){
      app.persist(name,()=>({value:screen.field().value}),data=>{screen.field().value=data.value});
    }
  });
  mountSkills(b);
  savePanel(b);
  b.menu[names.indexOf('skills')].click();
  await settle();
  assert.equal(storage.getItem(key('last')),'skills');
  b.field().value='ATK 6078';
  b.location.hash='#talents';
  b.window.scrollY=114;
  b.events.popstate();
  assert.equal(JSON.parse(storage.getItem(key('skills'))).list,'#talents');
  const fresh=browser({storage,start:href('atlas.html?launch=home')});
  mountSkills(fresh);savePanel(fresh);await settle();
  assert.equal(fresh.location.href,href('atlas.html?app=skills#talents'));
  assert.equal(fresh.field().value,'ATK 6078');
  assert.equal(fresh.window.scrollY,114);
  fresh.location.hash='#library';
  fresh.events.hashchange({});
  assert.equal(JSON.parse(storage.getItem(key('skills'))).list,'#library');
});
test('主畫面舊公告書籤與不可信的 app 參數不觸發外部導向',async()=>{
  const legacy=browser({ios:true,start:href('atlas.html#news/0.17.0')});
  legacy.events.DOMContentLoaded();await settle();
  assert.equal(legacy.location.href,href('atlas.html?app=updates#news/0.17.0'));
  assert.equal(legacy.requests[0].url,href('updates.html'));
  for(const app of ['../other','https://other.example','__proto__']){
    const b=browser({ios:true,start:href('atlas.html?app='+encodeURIComponent(app))});
    b.events.DOMContentLoaded();
    assert.equal(b.location.href,href('atlas.html?app=atlas'));
    assert.equal(b.requests.length,0);
  }
});

test('首頁先顯示，閒置時依序準備技能和裝備，預載不掛載畫面或覆寫本機進度',async()=>{
  const storage=memory(),b=browser({ios:true,storage,idle:true});
  assert.equal(b.timer(),false);
  savePanel(b);
  const before=[...storage.records],first=b.field();
  first.value='既有篩選';b.window.scrollY=270;
  const order=['skills','equipment','sets','myths','updates'];
  for(const name of order){
    const count=b.requests.length;
    assert.equal(b.timer(),true);
    assert.equal(b.requests.length,count);
    assert.equal(b.idle(),true);
    const {url,options}=b.requests.at(-1);
    assert.equal(url,href(name+'.html'));
    assert.equal(options.priority,'low');
    assert.equal(options.credentials,'omit');
    assert.equal(options.mode,'same-origin');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.redirect,'error');
    assert.equal(b.timer(),false);
    await settle();
  }
  assert.equal(b.timer(),false);
  assert.deepEqual(b.starts,['atlas']);
  assert.deepEqual([...storage.records],before);
  assert.equal(b.field(),first);
  assert.equal(b.location.href,href('atlas.html?app=atlas'));
  assert.equal(b.window.scrollY,270);
  b.menu[3].click();
  assert.equal(b.field().name,'skills');
  b.menu[0].click();
  assert.equal(b.field().value,'既有篩選');
  assert.equal(b.window.scrollY,270);
  assert.equal(b.requests.length,names.length-2);
});
test('缺少 idle callback 時使用計時器，使用者先點選仍只下載一次，慢速預載不搶走畫面',async()=>{
  const held=Promise.withResolvers();
  const b=browser({ios:true,gate:url=>url.pathname.endsWith('/skills.html')?held.promise:null});
  b.events.DOMContentLoaded();b.timer();
  assert.equal(b.requests[0].url,href('skills.html'));
  assert.equal(b.timer(),false);
  b.menu[3].click();
  b.menu[4].click();
  await settle();
  assert.equal(b.field().name,'equipment');
  assert.equal(b.requests.length,2);
  assert.equal(b.requests[1].options.priority,'auto');
  assert.equal(b.timer(),false);
  held.resolve();await settle();
  assert.equal(b.field().name,'equipment');
  b.menu[3].click();
  assert.equal(b.field().name,'skills');
  assert.equal(b.requests.length,2);
  b.timer();
  assert.equal(b.requests[2].url,href('sets.html'));
});
test('省流量、2G、背景、離線和頁面凍結期間暫停，恢復後延續原佇列',async()=>{
  const b=browser({idle:true,saveData:true});
  const network=b.window.navigator;
  b.events.DOMContentLoaded();
  assert.equal(b.timer(),false);
  network.connection.saveData=false;
  network.connection.effectiveType='slow-2g';
  b.events.connectionchange();
  assert.equal(b.timer(),false);
  network.connection.effectiveType='4g';
  b.events.connectionchange();
  assert.equal(b.timer(),true);
  b.document.visibilityState='hidden';b.events.visibilitychange();
  assert.equal(b.idle(),false);
  b.document.visibilityState='visible';b.events.visibilitychange();
  network.onLine=false;b.events.offline();
  assert.equal(b.timer(),false);
  network.onLine=true;b.events.online();
  b.timer();b.idle();await settle();
  b.events.pagehide();
  assert.equal(b.timer(),false);
  b.events.pageshow({persisted:true});
  b.timer();b.idle();await settle();
  assert.deepEqual(b.requests.map(r=>r.url),[href('skills.html'),href('equipment.html')]);
});
test('預載失敗不自動重試，其他圖鑑仍能預載，手動點選會重新讀取',async()=>{
  let fail=true;
  const b=browser({gate:()=>{if(fail)throw Error('temporary')}});
  b.events.DOMContentLoaded();
  b.timer();await settle();
  assert.equal(b.field().name,'atlas');
  fail=false;
  b.timer();await settle();
  assert.equal(b.field().name,'atlas');
  b.menu[3].click();await settle();
  assert.equal(b.field().name,'skills');
  assert.deepEqual(b.requests.map(r=>r.url),['skills','equipment','skills'].map(name=>href(name+'.html')));
});
test('主畫面先還原上次所在的裝備頁，之後才預載技能，清單與捲動不受影響',async()=>{
  const storage=memory();
  const setup=browser({storage,start:href('equipment.html#equipment?page=3')});
  savePanel(setup,'equipment');
  setup.field().value='長劍';setup.window.scrollY=380;setup.events.pagehide();
  const b=browser({storage,ios:true});
  b.window.HansApp.register('equipment',()=>{
    b.window.HansApp.persist('equipment',()=>({text:b.field().value}),data=>{b.field().value=data.text});
  });
  savePanel(b);
  assert.equal(b.timer(),false);
  assert.equal(b.requests[0].url,href('equipment.html'));
  assert.equal(b.requests[0].options.priority,'auto');
  await settle();
  assert.equal(b.field().name,'equipment');
  b.timer();await settle();
  assert.equal(b.requests[1].url,href('skills.html'));
  assert.equal(storage.getItem(key('last')),'equipment');
  assert.equal(b.field().value,'長劍');
  assert.equal(b.window.scrollY,380);
  assert.equal(b.location.hash,'#equipment?page=3');
});

test('裝備頁重開後保留鍛造模擬分頁與原搜尋條件',async()=>{
  const storage=memory();
  const start=href('equipment.html#equipment?q=1104&simulate=1');
  const setup=browser({storage,start});
  savePanel(setup,'equipment');
  setup.events.pagehide();
  const b=browser({storage,ios:true});
  b.window.HansApp.register('equipment',()=>{});
  savePanel(b);
  await settle();
  assert.equal(b.location.hash,'#equipment?q=1104&simulate=1');
});
test('每個入口只列出裝備與技能缺少的帶版本資源，清單本身不觸發下載',()=>{
  const files=html=>[...html.matchAll(/(?:src|href)="(\.\/[a-z-]+\.(?:js|css)\?v=[a-f0-9]{12})"/g)].map(m=>m[1]);
  for(const [name,html] of Object.entries(pages)){
    const local=new Set(files(html));
    const metas=new Map([...html.matchAll(/<meta name="hans-assets-([a-z]+)" content="([^"]+)">/g)].map(m=>[m[1],m[2].split(' ')]));
    for(const dest of ['equipment','skills']){
      const expected=files(pages[dest]).filter(src=>!local.has(src));
      assert.deepEqual(metas.get(dest)??[],expected,name+' → '+dest);
      metas.delete(dest);
    }
    assert.equal(metas.size,0);
    assert.doesNotMatch(html,/<link rel="preload"/);
  }
});
test('優先頁面的程式和樣式在 HTML 回應前開始預載，外部網址和未知檔案一律忽略',async()=>{
  const held=Promise.withResolvers(),b=browser({ios:true,gate:()=>held.promise});
  const hints=[],query=b.document.querySelector;
  const css='./site.css?v=0123456789ab',script='./catalog.js?v=0123456789ab';
  b.document.querySelector=s=>s==='meta[name="hans-assets-skills"]'?{
    content:[css,script,'./unknown.js?v=0123456789ab','https://other.test/site.css?v=0123456789ab','./cards.csv'].join(' ')
  }:query(s);
  b.document.head.append=node=>hints.push(node);
  b.events.DOMContentLoaded();
  assert.equal(hints.length,0);
  b.timer();
  assert.deepEqual(hints.map(h=>[h.rel,h.as,h.href,h.fetchPriority]),[
    ['preload','style',css,'low'],['preload','script',script,'low']
  ]);
  b.menu[3].click();
  assert.equal(hints.length,2);
  assert.deepEqual(b.starts,['atlas']);
  held.resolve();await settle();
  assert.deepEqual(b.starts,['atlas','skills']);
});
