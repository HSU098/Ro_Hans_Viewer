import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import portraits from '../site/portraits.js';

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const source=read('image-cache.js');
const world=JSON.parse(read('world.json'));
const icons=JSON.parse(read('skill-icons.json'));
const equipment=JSON.parse(read('equipment.json'));
const itemPaths=[...new Set(equipment.items.flatMap(x=>[x.icon,x.art]).filter(Boolean))];
const iconKeys=new Set([
  ...Object.values(icons.skills),
  ...Object.values(icons.trees).flat().flatMap(branch=>[branch.icon,...Object.values(branch.nodes)])
]);
const iconPaths=[...iconKeys].map(key=>'icons/'+key+'.png');
const paths=[
  ...world.cards.filter(c=>c.image).map(c=>'cards/'+c.id+'.png'),
  ...Object.keys(world.sprites).map(id=>'sprites/'+id+'.png')
];
const base='https://example.invalid/Ro_Hans_Viewer/';
const remote='https://ro.hans-webgametw.com/assets/';
const sample='cards/4419.png';
function worker({scope=base,blocked=false,quota=false,reject=false,free,slowWrite}={}){
  const events={},stored=new Map(),calls=[],removed=[];
  const root=scope+'_art/'+world.version+'/';
  const prefix='hans-pictures:'+scope+':';
  let claimed=false,waiting=true,scans=0,puts=0;
  const cache={
    keys:async()=>{scans++;return [...stored.keys()].map(url=>({url}))},
    put:async(k,v)=>{
      puts++;
      if(quota)throw new DOMException('storage full','QuotaExceededError');
      if(slowWrite)await slowWrite();
      stored.set(k,v);
    },
    match:async k=>stored.get(k),
    delete:async k=>stored.delete(k)
  };
  const host={
    self:{
      navigator:free==null?{}:{storage:{estimate:async()=>({quota:free+1234,usage:1234})}},
      registration:{scope},
      addEventListener:(key,handle)=>events[key]=handle,
      skipWaiting:async()=>{waiting=false},
      clients:{claim:async()=>{claimed=true}}
    },
    caches:{
      open:async name=>{if(blocked)throw Error('storage disabled');return cache},
      keys:async()=>[prefix+'old',prefix+world.version,'unrelated','hans-pictures:other:old'],
      delete:async name=>removed.push(name)
    },
    fetch:async(url,opts)=>{
      calls.push({url,opts});
      if(reject)throw Error('network unavailable');
      return {type:'opaque',ok:false,url,clone(){return {...this}}};
    },
    URL,Response
  };
  const allowlist=runInNewContext(source+'\nArray.from(allowed);',host);
  function dispatch(type,details={}){
    let response;
    const tasks=[];
    events[type]({...details,respondWith(p){response=p},waitUntil(p){tasks.push(p)}});
    return {response,done:Promise.all(tasks)};
  }
  const image=(path=sample,extra={})=>dispatch('fetch',{request:{url:root+path,method:'GET',destination:'image',mode:'no-cors',...extra}});
  async function readImage(...args){
    const {response,done}=image(...args);
    await done;
    return response;
  }
  return {allowlist,removed,prefix,stored,calls,root,dispatch,image,readImage,state:()=>({claimed,waiting}),writes:()=>({puts,scans})};
}
test('白名單只含同版卡圖、待機圖集、技能與天賦圖示、裝備圖，啟用只移除本站舊快取',async()=>{
  const w=worker();
  assert.equal(icons.version,world.version);
  assert.equal(equipment.version,world.version);
  assert.equal(paths.length,930);
  assert.equal(iconPaths.length,1459);
  for(const x of equipment.items){
    if(x.icon)assert.match(x.icon,/^items\/[1-9]\d*\.png$/);
    if(x.art)assert.match(x.art,/^items\/[1-9]\d*_art\.png$/);
  }
  assert.deepEqual([...w.allowlist].sort(),[...paths,...iconPaths,...itemPaths].sort());
  await w.dispatch('install').done;
  await w.dispatch('activate').done;
  assert.deepEqual(w.state(),{waiting:false,claimed:true});
  assert.deepEqual(w.removed,[w.prefix+'old']);
  assert.equal(w.calls.length,0);
});
test('裝備圖示與大圖按完整路徑各自去重，未列名與有參數的裝備圖均不下載',async()=>{
  const w=worker(),x=equipment.items.find(x=>x.icon&&x.art);
  for(const path of [x.icon,x.art]){
    const [a,b]=await Promise.all([w.readImage(path),w.readImage(path)]);
    assert.equal(a.url,remote+path);
    assert.equal(b.url,remote+path);
    assert.equal((await w.readImage(path)).url,remote+path);
    assert.ok(w.stored.has(w.root+path));
  }
  for(const path of ['items/999999999.png','items/999999999_art.png',x.icon+'?v=1','items/../icons/sm_bash.png']){
    assert.equal(await w.readImage(path),undefined);
  }
  assert.equal(w.calls.length,2);
  for(const {opts} of w.calls){
    assert.deepEqual({...opts},{method:'GET',credentials:'omit',mode:'no-cors',redirect:'follow',referrerPolicy:'no-referrer'});
  }
});
test('裝備圖不依賴尺寸或裁切資訊，備援文件完整置中並拒絕錯誤路徑',()=>{
  for(const path of itemPaths){
    const info={item:true,path};
    assert.equal(portraits.mediaURL(info),remote+path);
    const html=portraits.frameHTML(info,72,54);
    assert.ok(html.includes('src="'+remote+path+'"'));
    assert.match(html,/object-fit:contain;object-position:center/);
    assert.match(html,/referrerpolicy="no-referrer"/);
    assert.doesNotMatch(html,/NaN|undefined|<script|javascript:/i);
  }
  for(const path of ['items/../cards/4419.png','items/x.png','items/1.svg','items/1_art_art.png','items/1.png#x',
    'items/0.png','items/2_icon.png','icons/sm_bash.png','items/1.png" onload="x','https://example.invalid/items/1104.png']){
    assert.throws(()=>portraits.mediaURL({path,item:true}));
  }
  assert.throws(()=>portraits.mediaURL({path:'items/1104.png'}));
  assert.equal(portraits.mediaURL({path:'icons/sm_bash.png',icon:true}),remote+'icons/sm_bash.png');
});
test('舊版圖片服務升至 v6，裝備使用本機快取網址及匿名備援，縮圖延遲載入',async()=>{
  const registrations=[],messages=[];
  const createElement=tag=>({tag,style:{},isConnected:true,children:[],credentialless:false,
    setAttribute(k,v){this[k]=v},append(child){this.children.push(child)},classList:new Set()});
  const service={
    controller:{scriptURL:base+'image-cache.js?v=5',postMessage:m=>messages.push(m)},
    async register(url,{scope}){registrations.push([url,scope]);this.controller.scriptURL=url}
  };
  const load=sw=>runInNewContext(read('portraits.js')+'\nHansPortraits;',{
    navigator:{serviceWorker:sw},window:{isSecureContext:true},document:{createElement},
    location:new URL('equipment.html',base),URL,queueMicrotask
  });
  const x=equipment.items.find(x=>x.icon&&x.art);
  const info={path:x.icon,alt:x.name,item:true};
  const holder=createElement('span');
  holder.classList.remove=holder.classList.delete;
  assert.ok(load(service).mount(holder,info,44,44,true));
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(registrations,[[base+'image-cache.js?v=6',base]]);
  const box=holder.children[0],img=box.children[0];
  assert.equal(box.style.width,'100%');assert.equal(box.style.height,'100%');
  assert.equal(img.src,base+'_art/'+world.version+'/'+x.icon);
  assert.equal(img.loading,'lazy');assert.equal(img.alt,x.name);
  assert.equal(img.referrerPolicy,'no-referrer');
  assert.match(img.style.cssText,/object-fit:contain;object-position:center/);
  img.onerror();
  assert.deepEqual({...messages[0]},{type:'forget-image',path:x.icon});
  const other=createElement('span');
  other.classList.remove=other.classList.delete;
  assert.ok(load(null).mount(other,{...info,path:x.art},160,180,false));
  const frame=other.children[0];
  assert.equal(frame.credentialless,true);
  assert.equal(frame.sandbox,'');
  assert.equal(frame.loading,'eager');
  assert.equal(frame.referrerPolicy,'no-referrer');
  assert.ok(frame.srcdoc.includes(remote+x.art));
});
test('技能、分支、被動圖示僅用匿名 GET，並行與再次讀取皆共用快取',async()=>{
  const w=worker();
  const samples=['icons/sm_bash.png','icons/sl_supernovice.png','icons/sm_sword.png'];
  for(const path of samples){
    const [first,second]=await Promise.all([w.readImage(path),w.readImage(path)]);
    assert.notEqual(first,second);
    assert.equal(first.url,remote+path);
    assert.equal(second.url,remote+path);
    assert.equal((await w.readImage(path)).url,remote+path);
    assert.ok(w.stored.has(w.root+path));
  }
  assert.deepEqual(w.calls.map(call=>call.url),samples.map(path=>remote+path));
  for(const {opts} of w.calls){
    assert.deepEqual({...opts},{method:'GET',credentials:'omit',mode:'no-cors',redirect:'follow',referrerPolicy:'no-referrer'});
  }
});
test('未列名圖示、額外參數、非 GET 與非圖片請求不觸發下載或快取',async()=>{
  const w=worker();
  const path='icons/sm_bash.png';
  for(const invalid of ['icons/unknown_icon.png','icons/sm_bash.svg','icons/SM_BASH.png',path+'?v=1','icons/sub/sm_bash.png']){
    assert.equal(await w.readImage(invalid),undefined);
  }
  for(const extra of [{method:'HEAD'},{method:'POST'},{mode:'cors'},{destination:'script'},{url:remote+path},{url:base+path}]){
    assert.equal(await w.readImage(path,extra),undefined);
  }
  assert.equal(w.calls.length,0);
  assert.equal(w.stored.size,0);
});
test('只攔截指定位置的圖像 GET，不處理其他頁面、網址、參數或任意檔名',()=>{
  const w=worker();
  for(const path of ['cards/4419.png?v=1','sprites/not-a-sprite.png','../index.html','cards/94441.png','cards/one.png','']){
    assert.equal(w.image(path).response,undefined);
  }
  for(const extra of [{method:'POST'},{destination:'script'},{mode:'cors'},{url:base+'cards/4419.png'},{url:remote+sample}]){
    assert.equal(w.image(sample,extra).response,undefined);
  }
  assert.equal(w.calls.length,0);
});
test('同圖並行讀取只連線一次，跨頁重用快取，解碼失敗可移除重試',async()=>{
  for(const scope of [base,'http://127.0.0.1:8090/']){
    const w=worker({scope});
    const [a,b]=await Promise.all([w.readImage(),w.readImage()]);
    assert.notEqual(a,b);
    assert.equal(a.type,'opaque');
    assert.equal((await w.readImage()).url,remote+sample);
    assert.equal(w.calls.length,1);
    assert.deepEqual({...w.calls[0].opts},{method:'GET',credentials:'omit',mode:'no-cors',redirect:'follow',referrerPolicy:'no-referrer'});
    assert.equal(w.stored.size,1);
    await w.dispatch('message',{data:{type:'forget-image',path:'invalid'}}).done;
    assert.equal(w.stored.size,1);
    await w.dispatch('message',{data:{type:'forget-image',path:sample}}).done;
    assert.equal(w.stored.size,0);
    await w.readImage();
    assert.equal(w.calls.length,2);
    await w.readImage('sprites/ktullanux.png');
    assert.equal(w.calls.at(-1).url,remote+'sprites/ktullanux.png');
  }
});
test('容量估算不可用時，並行載入多圖最多保留 48 份',async()=>{
  const w=worker();
  await Promise.all(paths.slice(0,60).map(path=>w.readImage(path)));
  assert.equal(w.stored.size,48);
  assert.ok(!w.stored.has(w.root+paths[0]));
  assert.ok(w.stored.has(w.root+paths[59]));
  assert.deepEqual(w.writes(),{puts:60,scans:1});
});
test('依可用空間調整圖片快取，優先保留最近使用的圖，只掃描一次快取清單',async()=>{
  const w=worker({free:12*1024**3});
  await Promise.all(paths.slice(0,128).map(path=>w.readImage(path)));
  await w.readImage(paths[0]);
  await w.readImage(paths[128]);
  assert.equal(w.stored.size,128);
  assert.ok(w.stored.has(w.root+paths[0]));
  assert.ok(!w.stored.has(w.root+paths[1]));
  assert.deepEqual(w.writes(),{puts:129,scans:1});
  const low=worker({free:256*1024**2});
  await Promise.all(paths.slice(0,10).map(path=>low.readImage(path)));
  assert.equal(low.stored.size,4);
  const full=worker({free:0});
  assert.equal((await full.readImage()).type,'opaque');
  assert.equal(full.writes().puts,0);
});
test('其他圖片寫入慢時，快取命中仍立即回傳，不等待磁碟寫入',async()=>{
  const {promise,resolve}=Promise.withResolvers();
  const started=Promise.withResolvers();
  const w=worker({slowWrite(){started.resolve();return promise}});
  w.stored.set(w.root+paths[1],{clone:()=>({type:'cached'})});
  const first=w.image(paths[0]);
  await started.promise;
  const second=w.image(paths[1]);
  assert.equal((await second.response).type,'cached');
  resolve();
  await Promise.all([first.done,second.done]);
  assert.equal(w.calls.length,1);
});
test('快速切換時已移到背景的縮圖只掛載一次，讀到快取不閃載入提示',async()=>{
  const timers=[],createElement=tag=>({tag,style:{},isConnected:false,children:[],
    setAttribute(k,v){this[k]=v},append(child){this.children.push(child);this.firstElementChild=child},
    classList:{add(){throw Error('不應顯示轉圈')},remove(){}}
  });
  const service={async register(scriptURL){this.controller={scriptURL}}};
  const art=runInNewContext(read('portraits.js')+'\nHansPortraits;',{
    navigator:{serviceWorker:service},window:{isSecureContext:true},document:{createElement},
    location:new URL('atlas.html',base),URL,queueMicrotask,setTimeout:f=>timers.push(f)
  });
  const holder=createElement('span'),info={card:true,path:sample,size:[300,400],alt:'卡片'};
  art.mount(holder,info,64,82,true);
  art.mount(holder,info,64,82,true);
  await new Promise(resolve=>setImmediate(resolve));
  const img=holder.firstElementChild.firstElementChild;
  assert.equal(img.src,base+'_art/'+world.version+'/'+sample);
  img.onload();
  holder.isConnected=true;
  art.mount(holder,info,64,82,true);
  await new Promise(resolve=>setImmediate(resolve));
  timers.forEach(f=>f());
  assert.equal(holder.children.length,1);
});
test('停用快取或額度已滿仍可匿名讀取，網路錯誤不快取',async()=>{
  for(const mode of [{blocked:true},{quota:true},{reject:true}]){
    const w=worker(mode);
    for(let n=0;n<2;n++)assert.equal((await w.readImage()).type,mode.reject?'error':'opaque');
    assert.equal(w.stored.size,0);
    assert.equal(w.calls.length,2);
    if(mode.quota)assert.equal(w.writes().puts,1);
  }
});
