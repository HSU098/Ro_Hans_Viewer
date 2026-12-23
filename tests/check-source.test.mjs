import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {crc32,deflateSync} from 'node:zlib';
import {checkCardArt,checkManifest,checkRelease,checkCoreCards,checkElements} from '../tools/check-source.mjs';

// Only use local catalog data and synthetic public records. CI never contacts HANS.
const world=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url),'utf8'));
test('指定版本可獨立核對，正常更新檢查仍須通報新版、缺筆與內容異動',()=>{
  const news=['盾牌卡 短劍、單手劍 轉換器不生效 手別倍率 手機','火、水、風、地、聖、暗、念 試煉洞窟 雙手 1.75 +105% 盾牌 雙刀 +120% 世界王 無盡之塔 不受屬性轉換器與屬性相剋影響',
   '伺服器 等級與加成都不變','世界王 轉換器券 回收員 左右滑動','最新動態 鍛造 +1～+10 成功率 費用 卡片套裝','材料 屬性石 主手','74 張 轉換器 傷害較高','鍛造 戰力 副手','+10 60% 暴擊系 6 張 馬來亞']
    .map((text,i)=>({ver:['V0.33.1','V0.33.0','V0.32.0','V0.31.3','V0.31.2','V0.31.1','V0.31.0','V0.30.1','V0.30.0'][i],date:'2026-12-23',highlights:[text]}));
  checkRelease({news});
  const newer=[{ver:'V0.31.4'},...news];
  assert.throws(()=>checkRelease(newer),/最新為 V0.31.4/);
  const teaser={ver:'即將更新',date:'2026-12-23'};
  checkRelease([teaser,...news]);
  assert.throws(()=>checkRelease([teaser,{ver:'V0.34.0'},...news]),/最新為 V0.34.0，另有 1 筆預告/);
  assert.throws(()=>checkRelease([teaser]),/正式版待確認/);
  assert.throws(()=>checkRelease([{ver:'未辨識'},...news]),/最新為 未辨識/);
  checkRelease(newer,{baseline:true});
  assert.throws(()=>checkRelease(news.slice(1),{baseline:true}),/已無/);
  news[1].highlights=['74 張'];
  assert.throws(()=>checkRelease(news),/公告內容/);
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
  assert.throws(verify,/467 張原卡/);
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
