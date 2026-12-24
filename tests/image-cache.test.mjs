import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import portraits from '../site/portraits.js';

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const source=read('image-cache.js');
const world=JSON.parse(read('world.json'));
// V0.31.1 still uses the V0.29.0 manifest. Reuse existing local pictures.
const artVersion='0.29.0';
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
function worker({scope=base,blocked=false,quota=false,reject=false,free,slowWrite,download,disk={stored:new Map()}}={}){
  const events={},stored=disk.stored,calls=[],removed=[];
  const root=scope+'_art/'+artVersion+'/';
  const prefix='hans-pictures:'+scope+':';
  let claimed=false,waiting=true,scans=0,puts=0;
  const cache={
    keys:async()=>{scans++;return [...stored.keys(),...(disk.order?[root+'.recent']:[])].map(url=>({url}))},
    put:async(k,v)=>{
      if(k===root+'.recent'){
        disk.order=await v.json();
        disk.flushes=(disk.flushes||0)+1;
        return;
      }
      puts++;
      if(quota)throw new DOMException('storage full','QuotaExceededError');
      if(slowWrite)await slowWrite();
      stored.set(k,v);
    },
    match:async k=>k===root+'.recent'&&disk.order?Response.json(disk.order):stored.get(k),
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
      open:async name=>{assert.equal(name,prefix+artVersion);if(blocked)throw Error('storage disabled');return cache},
      keys:async()=>[prefix+'old',prefix+artVersion,'unrelated','hans-pictures:other:old'],
      delete:async name=>{
        removed.push(name);
        if(name===prefix+artVersion){stored.clear();delete disk.order}
      }
    },
    fetch:async(url,opts)=>{
      calls.push({url,opts});
      if(download)await download();
      if(reject)throw Error('network unavailable');
      return {type:'opaque',ok:false,url,clone(){return {...this}}};
    },
    URL,Response,setTimeout:fn=>setImmediate(fn)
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
  async function message(type,url=scope+'atlas.html',extra={}){
    let reply;
    await dispatch('message',{data:{...extra,type},source:{url},ports:[{postMessage(data){reply=data&&{...data}}}]}).done;
    return reply;
  }
  return {allowlist,removed,prefix,stored,calls,root,dispatch,image,readImage,message,disk,state:()=>({claimed,waiting}),writes:()=>({puts,scans})};
}
test('圖片手動上限、跨啟動修剪、批次接續及已快取跳過',async()=>{
  const w=worker();
  const ask=(type,options)=>w.message(type,undefined,options);
  assert.equal(await ask('picture-batch',{kind:'../other',offset:0}),undefined);
  assert.equal(await ask('picture-batch',{kind:'icons',offset:-1}),undefined);
  assert.equal((await ask('picture-plan',{cap:1})).cap,0);
  assert.equal(w.calls.length,0);
  for(let i=0;i<4;i++){
    const report=await ask('picture-batch',{kind:'cards',offset:i*20});
    assert.equal(report.saved,(i+1)*20);
  }
  assert.equal(w.calls.length,80);
  assert.equal((await ask('picture-batch',{kind:'cards',offset:0})).failed,0);
  assert.equal(w.calls.length,80);
  assert.deepEqual(await ask('picture-plan',{cap:64}),{limit:64,cap:64,size:64});
  const busy=await ask('picture-batch',{kind:'items',offset:0});
  assert.ok(busy.stopped);assert.equal(w.calls.length,80);
  const after=worker({disk:w.disk});
  assert.deepEqual(await after.message('picture-plan'),{limit:64,cap:64,size:64});
  for(const {url,opts} of w.calls){assert.ok(url.startsWith(remote+'cards/'));assert.equal(opts.credentials,'omit')}
});
test('白名單只含同版卡圖、待機圖集、技能與天賦圖示、裝備圖，啟用只移除本站舊快取',async()=>{
  const w=worker();
  assert.equal(icons.version,world.version);
  assert.equal(equipment.version,world.version);
  assert.equal(paths.length,946);
  assert.ok(paths.includes('sprites/skogul.png'));
  assert.equal(iconPaths.length,1459);
  for(const x of equipment.items){
    if(x.icon)assert.match(x.icon,/^items\/[1-9]\d*(?:_v2)?\.png$/);
    if(x.art)assert.match(x.art,/^items\/[1-9]\d*(?:_v2)?_art\.png$/);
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
test('舊版圖片服務升至 v7，裝備使用本機快取網址及匿名備援，縮圖延遲載入',async()=>{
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
  assert.deepEqual(registrations,[[base+'image-cache.js?v=10',base]]);
  const box=holder.children[0],img=box.children[0];
  assert.equal(box.style.width,'100%');assert.equal(box.style.height,'100%');
  assert.equal(img.src,base+'_art/'+artVersion+'/'+x.icon);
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
test('無額度估算時最多保留 128 張，批次更新使用順序',async()=>{
  const w=worker();
  await Promise.all(paths.slice(0,144).map(path=>w.readImage(path)));
  assert.equal(w.stored.size,128);
  assert.ok(!w.stored.has(w.root+paths[0]));
  assert.ok(w.stored.has(w.root+paths[143]));
  assert.deepEqual(w.writes(),{puts:144,scans:1});
  assert.equal(w.disk.flushes,1);
});
test('依可用空間調整圖片快取，優先保留最近使用的圖，只掃描一次快取清單',async()=>{
  const w=worker({free:12*1024**3});
  await Promise.all(paths.slice(0,384).map(path=>w.readImage(path)));
  await w.readImage(paths[0]);
  await w.readImage(paths[384]);
  assert.equal(w.stored.size,384);
  assert.ok(w.stored.has(w.root+paths[0]));
  assert.ok(!w.stored.has(w.root+paths[1]));
  assert.deepEqual(w.writes(),{puts:385,scans:1});
  const low=worker({free:128*1024**2});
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
  assert.equal(img.src,base+'_art/'+artVersion+'/'+sample);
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

test('重開或升級後離線讀卡片、怪物、技能與裝備，沒有圖檔重抓或圖片重寫',async()=>{
  const first=worker();
  const viewed=[sample,'sprites/poring.png','icons/sm_bash.png',itemPaths[0]];
  await Promise.all(viewed.map(path=>first.readImage(path)));
  for(const legacy of [false,true]){
    if(legacy)delete first.disk.order;
    const next=worker({disk:first.disk,reject:true});
    await next.dispatch('activate').done;
    for(const path of viewed)assert.equal((await next.readImage(path)).url,remote+path);
    assert.deepEqual(await next.message('image-counts'),{cards:1,sprites:1,icons:1,items:1,limited:false});
    assert.equal(next.calls.length,0);
    assert.deepEqual(next.writes(),{puts:0,scans:1});
  }
});
test('大量天賦圖示可借用空位，仍保留其他分類，重開後沿用最近使用順序',async()=>{
  const free=8*32*1024**2;
  const a=worker({free});
  const keep=[paths[0],paths[2],'sprites/poring.png',itemPaths[0]];
  for(const path of [...paths.slice(0,3),...keep.slice(2),...iconPaths.slice(0,3)])await a.readImage(path);
  await a.readImage(paths[0]);
  const b=worker({free,disk:a.disk});
  await Promise.all(iconPaths.slice(3,97).map(path=>b.readImage(path)));
  assert.deepEqual(await b.message('image-counts'),{cards:2,sprites:1,icons:4,items:1,limited:false});
  for(const path of keep)assert.ok(b.stored.has(b.root+path));
  assert.equal(b.stored.has(b.root+paths[1]),false);
  const file=iconPaths[96],hash=JSON.parse(readFileSync(new URL('../tools/art-digests.json',import.meta.url)));
  assert.ok([...b.stored.keys()].some(key=>hash[key.slice(b.root.length)]===hash[file]));
  const visits=b.calls.length;
  await b.readImage(file);
  assert.equal(b.calls.length,visits);
});
test('額度不足或順序毀損不會因新圖寫入失敗而移除舊圖',async()=>{
  const a=worker();
  await a.readImage(sample);
  a.disk.order={broken:true};
  const b=worker({free:32*1024**2,quota:true,disk:a.disk});
  await b.readImage(iconPaths[0]);
  assert.equal((await b.readImage(sample)).url,remote+sample);
  assert.equal(b.calls.length,1);
  assert.deepEqual(await b.message('image-counts'),{cards:1,sprites:0,icons:0,items:0,limited:true});
  assert.equal(await worker({blocked:true}).message('image-counts'),null);
});
test('僅本站可清除指定版本的圖片，清除時在途的舊回應不會重新寫回',async()=>{
  const wait=Promise.withResolvers(),start=Promise.withResolvers();
  let pause=false;
  const w=worker({download(){if(pause){start.resolve();return wait.promise}}});
  await w.readImage();
  await w.message('clear-images','https://example.invalid/elsewhere/');
  await w.message('clear-images','https://other.invalid/Ro_Hans_Viewer/');
  assert.equal(w.stored.size,1);
  assert.deepEqual(w.removed,[]);
  pause=true;
  const late=w.image(iconPaths[0]);
  await start.promise;
  assert.deepEqual(await w.message('clear-images'),{cards:0,sprites:0,icons:0,items:0,limited:false});
  assert.deepEqual(w.removed,[w.prefix+artVersion]);
  assert.equal(w.disk.order,undefined);
  wait.resolve();
  assert.equal((await late.response).type,'opaque');
  await late.done;
  assert.equal(w.stored.size,0);
  assert.equal((await w.readImage()).url,remote+sample);
  assert.equal(w.calls.length,3);
});
test('v6 控制器更新失敗仍可顯示本機圖，稍後新請求可重試並經訊息通道查詢',async()=>{
  const window={isSecureContext:true};
  const createElement=tag=>({tag,style:{},classList:{remove(){}},append(child){this.child=child}});
  let attempts=0,now=0;
  const requests=[];
  const service={controller:{scriptURL:base+'image-cache.js?v=6',
    postMessage({type},[port]){requests.push(type);port.postMessage({cards:1});port.close()}},
    async register(scriptURL){
      if(++attempts===1)throw Error('offline');
      this.controller.scriptURL=scriptURL;
    }};
  const art=runInNewContext(read('portraits.js')+'\nHansPortraits;',{
    navigator:{serviceWorker:service},window,document:{createElement},MessageChannel,
    location:new URL('atlas.html',base),URL,queueMicrotask,Date:{now:()=>now},
    setTimeout:(fn,ms)=>ms>500?setTimeout(fn,ms):0,clearTimeout
  });
  for(let n=0;n<2;n++){
    const holder=createElement('span');
    art.mount(holder,{card:true,path:sample,size:[300,400]},64,82,true);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(holder.child.child.src,base+'_art/'+artVersion+'/'+sample);
  }
  assert.equal(await art.cacheInfo(),null);
  assert.equal(attempts,1);
  now=11000;
  assert.equal((await window.HansPortraits.cacheInfo()).cards,1);
  await art.clearCache();
  assert.equal(attempts,2);
  assert.deepEqual(requests,['image-counts','clear-images']);
});

test('天賦縮放時備用圖示適應視窗，兩面盾牌只登錄新版路徑',()=>{
 const html=portraits.frameHTML({icon:true,path:'icons/sm_bash.png',size:[24,24]},24,24);
 assert.match(html,/width:100%;height:100%;object-fit:contain/);
 assert.doesNotMatch(html,/width:24px/);
 for(const id of [2193,28907])for(const suffix of ['','_art']){
   assert.ok(itemPaths.includes('items/'+id+'_v2'+suffix+'.png'));
   assert.ok(!itemPaths.includes('items/'+id+suffix+'.png'));
 }
 assert.ok(itemPaths.includes('items/1167_art.png'));
});

test('已核對相同的技能圖示共用一次下載，清除別名後可重載',async()=>{
 const w=worker();
 const ids=['icons/ms_bash.png','icons/sm_bash.png'];
 await Promise.all(ids.map(id=>w.readImage(id)));
 assert.equal(w.calls.length,1);
 assert.equal(w.calls[0].url,remote+ids[1]);
 assert.equal((await w.message('image-counts')).icons,1);
 await w.dispatch('message',{data:{type:'forget-image',path:ids[0]}}).done;
 await w.readImage(ids[1]);assert.equal(w.calls.length,2);
 const digest=JSON.parse(readFileSync(new URL('../tools/art-digests.json',import.meta.url)));
 assert.equal(Object.keys(digest).length,w.allowlist.length);
 const groups=JSON.parse(source.match(/const equivalent=(\[.*\]);/)[1]);
 assert.equal(groups.length,277);
 assert.equal(groups.reduce((n,g)=>n+g.length-1,0),327);
 for(const group of groups)for(const id of group){
   assert.ok(w.allowlist.includes(id));
   assert.equal(digest[id],digest[group[0]]);
   assert.equal(id.split('/')[0],group[0].split('/')[0]);
 }
});
