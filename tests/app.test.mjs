import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createContext,runInContext,runInNewContext} from 'node:vm';
import app from '../site/app.js';
const {pageOf,asset,destination}=app;

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8').replaceAll('\r\n','\n');
const names=['atlas','boss','sets','skills','equipment','updates'];
const pages=Object.fromEntries(names.map(name=>[name,read(name+'.html')]));
const source=read('app.js');
const base='https://example.invalid/Ro_Hans_Viewer/';

test('六個入口載入同一版導覽程式，靜態連結仍可直接開啟',()=>{
  const version=createHash('sha256').update(source).digest('hex').slice(0,12);
  for(const [name,html] of Object.entries(pages)){
    const scripts=[...html.matchAll(/<script\b[^>]*\bsrc="(\.\/app\.js[^"]*)"/g)];
    assert.deepEqual(scripts.map(m=>m[1]),['./app.js?v='+version],name);
    const nav=html.match(/<nav aria-label="主導覽">([\s\S]*?)<\/nav>/)[1];
    assert.deepEqual([...nav.matchAll(/href="\.\/(\w+)\.html"/g)].map(m=>m[1]),names,name);
  }
});

test('技能或套裝先載入時，共用程式只執行一次，六頁能在同一視窗註冊',()=>{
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
test('僅攔截同站同目錄的六頁，外部網址、下載和其他專案交給瀏覽器',()=>{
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
function browser({start=href('atlas.html'),offline=false,saveData=false}={}){
  const location=new URL(start),requests=[],events={},starts=[];
  const on=(key,fn)=>events[key]=fn;
  const stack=[start];let index=0;
  const history={
    pushState(_,title,next){stack.splice(++index,Infinity,next);location.href=next},
    go(n){index+=n;location.href=stack[index];events.popstate()}
  };
  const header={tagName:'HEADER',dataset:{},addEventListener:on,append(){},
    querySelector:()=>({querySelectorAll:()=>[]}),contains:a=>a.menu};
  function page(name){
    const field={tagName:'MAIN',name,value:''};
    return {title:name,head:{querySelectorAll:()=>[]},
      body:{className:name,children:[header,field],append(f){this.children.push(...f.nodes.splice(0))}},
      querySelector:s=>s==='body > header'?header:s==='body > main'||s.startsWith('head script')?field:null};
  }
  const document={...page(pageOf(location,root)||'atlas'),addEventListener:on,dispatchEvent(){},querySelectorAll:()=>[],
    documentElement:{style:{setProperty(){}},classList:{add(){}}},
    createElement:()=>({dataset:{},setAttribute(){},classList:{add(){},remove(){}},replaceChildren(){}}),
    createDocumentFragment:()=>({nodes:[],append(el){
      document.body.children=document.body.children.filter(node=>node!==el);
      this.nodes.push(el);
    }})};
  const fetch=async(url,options)=>{
    requests.push({url:url.href,options});
    if(offline)throw Error('offline');
    return new Response(pageOf(url,root),{headers:{'Content-Type':'text/html'}});
  };
  const DOMParser=class{parseFromString(name){return page(name)}};
  const window={location,history,fetch,DOMParser,addEventListener:on,scrollY:0,scrollTo({top}){this.scrollY=top}};
  runInNewContext(source,{window,document,history,location,URL,fetch,DOMParser,Event,navigator:{connection:{saveData}},clearTimeout});
  for(const name of names)window.HansApp?.register(name,()=>starts.push(name));
  function fire(path,opts={},type='click'){
    const link={href:href(path),menu:true,dataset:{},hasAttribute:()=>false,...opts.link};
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
  return {fire,window,history,location,requests,starts,showCard,
    field:()=>document.body.children.find(el=>el.tagName==='MAIN')};
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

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
