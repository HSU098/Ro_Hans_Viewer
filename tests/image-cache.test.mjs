import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const source=read('image-cache.js');
const world=JSON.parse(read('world.json'));
const icons=JSON.parse(read('skill-icons.json'));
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
function worker({scope=base,blocked=false,quota=false,reject=false}={}){
  const events={},stored=new Map(),calls=[],removed=[];
  const root=scope+'_art/'+world.version+'/';
  const prefix='hans-pictures:'+scope+':';
  let claimed=false,waiting=true;
  const cache={
    keys:async()=>[...stored.keys()],
    put:async(k,v)=>{if(quota)throw Error('storage full');stored.set(k,v)},
    match:async k=>stored.get(k),
    delete:async k=>stored.delete(k)
  };
  const host={
    self:{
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
  return {allowlist,removed,prefix,stored,calls,root,dispatch,image,readImage,state:()=>({claimed,waiting})};
}
test('白名單精確涵蓋同版 780 張卡圖與待機圖集、1459 張技能與天賦圖示，啟用只移除本站舊快取',async()=>{
  const w=worker();
  assert.equal(icons.version,world.version);
  assert.equal(paths.length,780);
  assert.equal(iconPaths.length,1459);
  assert.deepEqual([...w.allowlist].sort(),[...paths,...iconPaths].sort());
  await w.dispatch('install').done;
  await w.dispatch('activate').done;
  assert.deepEqual(w.state(),{waiting:false,claimed:true});
  assert.deepEqual(w.removed,[w.prefix+'old']);
  assert.equal(w.calls.length,0);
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
test('並行載入多圖最多保留最近寫入的 48 份',async()=>{
  const w=worker();
  await Promise.all(paths.slice(0,60).map(path=>w.readImage(path)));
  assert.equal(w.stored.size,48);
  assert.ok(!w.stored.has(w.root+paths[0]));
  assert.ok(w.stored.has(w.root+paths[59]));
});
test('停用快取或額度已滿仍可匿名讀取，網路錯誤不快取',async()=>{
  for(const mode of [{blocked:true},{quota:true},{reject:true}]){
    const w=worker(mode);
    for(let n=0;n<2;n++)assert.equal((await w.readImage()).type,mode.reject?'error':'opaque');
    assert.equal(w.stored.size,0);
    assert.equal(w.calls.length,2);
  }
});
