import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {crc32,deflateSync} from 'node:zlib';
import {checkCardArt,checkManifest,checkRelease,checkCoreCards,checkElements} from '../tools/check-source.mjs';

// Only use local catalog data and synthetic public records. CI never contacts HANS.
const world=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url),'utf8'));
test('指定版本可獨立核對，正常更新檢查仍須通報新版、缺筆與內容異動',()=>{
  const news=['V0.36.0','V0.33.2'].map((ver,i)=>({ver,title:'標題'+i,date:'2026-12-2'+(5-i),highlights:['測試'+i]}));
  const rules=news.map(x=>[x.ver,x.date,1,createHash('sha256').update(JSON.stringify([x.title,x.highlights])).digest('hex').slice(0,16)]);
  const verify=(data,baseline=false)=>checkRelease(data,{rules,baseline});
  verify({news});
  const newer=[{ver:'V0.36.1'},...news];
  assert.throws(()=>verify(newer),/最新為 V0.36.1/);
  const teaser={ver:'即將更新'},notice={ver:'公告'};
  verify([teaser,notice,...news]);
  assert.throws(()=>verify([teaser,notice,...newer]),/最新為 V0.36.1/);
  assert.throws(()=>verify([teaser]),/正式版待確認/);
  assert.throws(()=>verify([news[0]]),/預期 V0.33.2/);
  verify(newer,true);
  assert.throws(()=>verify(news.slice(1),true),/已無/);
  assert.throws(()=>checkRelease(news),/公告內容/);
  news[1].highlights=['更動'];
  assert.throws(()=>verify(news),/公告內容/);
});
test('逐級核對六張爆擊卡，排除非玩家階級，拒絕混用欄位與缺少卡號',()=>{
  const keys={4147:'pct xK',4430:'pct xK',4485:'dmg bounce pct setDmg xK ov',
    4487:'pct burn setPct setSoul xK ov',4993:'per max pct setPer setMax xK ov',4997:'bounce mult xK ov'};
  const table={};
  for(const [id,list] of Object.entries(keys)){
    const effect=world.levels.rows[id].effect;
    table[id]=Array.from({length:22},(_,j)=>j===6||j>11?{skip:1}:
      Object.fromEntries(list.split(' ').map((key,k)=>[key,effect[k+1][j>6?j-1:j]/(['mult','bounce'].includes(key)?1:100)])));
  }
  const verify=()=>checkCoreCards(JSON.stringify(table),world);
  verify();
  table[4487][11].ov=.45;
  assert.throws(verify,/4487.*ov/);
  delete table[4430];
  assert.throws(verify,/4430/);
});
test('無際怪物與關卡屬性資料缺漏即提示重新核對',()=>{
  assert.throws(()=>checkElements('','',world),/89 筆/);
  const sample='be({id:"torturous_redeemer",name:"Sample",ele:["earth",4]});';
  assert.throws(()=>checkElements('',sample,world),/torturous_redeemer/);
});
function fixture(){
  const registered=new Set(world.cards.filter(c=>c.id!==94441).map(c=>c.id));
  const regionalIds=new Set(world.cards.filter(c=>c.region).map(c=>c.id));
  const local=new Map(world.cards.map(c=>[c.id,c]));
  const cards={},names={};
  for(const id of registered){
    const name=id===300251?'Plagarion Card':'Sample '+id+' Card';
    cards[id]={name,image:'cards/'+id+'.png'};
    if(regionalIds.has(id)||id===300251)names[name]=local.get(id).name;
  }
  const verify=()=>checkManifest({cards},JSON.stringify(names),registered,regionalIds,local);
  return {verify,cards,names};
}
test('檢查工具比對全部素材與 75 個繁中名稱，世界王獨立計算',()=>{
  const {verify,names}=fixture();
  const added=verify();
  assert.equal(added.size,75);
  assert.ok(added.has(300251)&&added.has(300019)&&!added.has(94441));
  names['Plagarion Card']='卡名待確認';
  assert.throws(verify,/譯名不符，卡號 300251/);
});
test('檢查工具拒絕缺漏或錯用的卡圖路徑',()=>{
  const {cards,verify}=fixture();
  cards[4220].image='cards/4246.png';
  assert.throws(verify,/原卡圖路徑不符，卡號 4220/);
  delete cards[4220];
  assert.throws(verify,/482 張原卡/);
});
function chunk(name,bytes){
  const block=Buffer.alloc(12+bytes.length);
  block.writeUInt32BE(bytes.length,0);
  block.write(name,4);
  bytes.copy(block,8);
  block.writeUInt32BE(crc32(block.subarray(4,-4)),block.length-4);
  return block;
}
function png(width,height){
  const size=Buffer.alloc(13);
  size.writeUInt32BE(width,0);
  size.writeUInt32BE(height,4);
  size[8]=8;
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',size),
    chunk('IDAT',deflateSync(Buffer.alloc((width+1)*height))),chunk('IEND',Buffer.alloc(0))
  ]);
}
test('原卡圖需有 PNG 檔頭、正確尺寸、完整資料與結尾',()=>{
  const valid=png(300,400);
  checkCardArt(valid,4220);
  const corrupt=Buffer.from(valid);
  corrupt[42]^=1;
  for(const bad of [Buffer.from('Not found'),png(400,300),valid.subarray(0,-1),corrupt]){
    assert.throws(()=>checkCardArt(bad,4220),/300 × 400 PNG，卡號 4220/);
  }
});

test('監看器區分離線及同版更新，七日輪查涵蓋全部圖片，拒絕未登錄路徑',async()=>{
 const {batch,artwork,comparePublic,compareImages}=await import('../tools/monitor.mjs');
 const paths=Array.from({length:7},(_,i)=>batch(i)).flat();
 assert.equal(paths.length,4141);
 assert.deepEqual(paths.sort(),Object.keys(artwork).sort());
 const report=comparePublic(path=>{
   if(path==='hans-news.json')return Buffer.from('[{"ver":"V0.34.0","highlights":[]} ]');
   if(path.startsWith('assets/'))throw Error('offline');
   return Buffer.from('');
 });
 assert.equal(report.unavailable.length,1);assert.equal(report.changes.length,5);
 await assert.rejects(compareImages(['../login'],()=>assert.fail()),/未登錄/);
 const r=await compareImages(paths.slice(0,2),async(url,opts)=>{
   assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
   return url.endsWith(paths[0])?new Response(Buffer.from('89504e470000','hex')):new Response('',{status:404});
 });
 assert.deepEqual(r.changes,[paths[0]]);assert.deepEqual(r.unavailable,[paths[1]]);
});
