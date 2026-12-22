import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {crc32,deflateSync} from 'node:zlib';
import {checkCardArt,checkManifest} from '../tools/check-source.mjs';

// Only use local catalog data and synthetic public records. CI never contacts HANS.
const world=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url),'utf8'));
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
