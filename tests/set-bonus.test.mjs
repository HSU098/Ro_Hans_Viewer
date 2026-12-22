import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import sets from '../site/set-bonus.js';
import loadout from '../site/loadout.js';
const world=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url),'utf8'));
const data=loadout.extract(world,{all:true});
const cards=new Map(data.cards.map(card=>[card.id,card]));
const group=id=>world.sets.find(s=>s.id===id).cards;
const row=(result,id)=>result.rows.find(r=>r.id===id);
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,actual+' ≠ '+expected);
function calculate(ids,toggles={},context={}){
  const entries=ids.map(item=>{
    const [id,index=0]=Array.isArray(item)?item:[item];
    return {card:cards.get(id),index};
  });
  return sets.evaluate(data.sets,entries,{...context,toggles});
}

test('32 組套裝都使用圖鑑門檻；未確認觸發時不預加限時傷害',()=>{
  assert.deepEqual(calculate([]),{rows:[],stats:{},multiplier:1,cooldownMultiplier:1});
  for(const s of world.sets){
    const first=row(calculate([s.cards[0]]),s.id);
    assert.equal(first.active,false,s.name);
    const full=calculate(s.cards);
    const hit=row(full,s.id);
    assert.equal(hit.active,true,s.name);
    assert.ok(hit.tiers.every(t=>t.active&&t.effect&&t.status==='已湊齊'));
    assert.equal(full.multiplier,1,s.name);
    assert.ok(hit.controls.every(c=>!c.checked));
  }
  assert.equal(row(calculate([4346,4346,4352,4351,4675]),'S1').count,2);
  assert.equal(row(calculate([4346,4346,4352,4351,4675]),'S1').active,false);
  assert.equal(row(calculate([4400,4401,4402,4672]),'S4').count,1);
  assert.equal(row(calculate(group('S5').filter(id=>id!==4146)),'S5').tiers.at(-1).active,false);
  assert.equal(row(calculate([4457,4509]),'S17').active,false);
  assert.equal(row(calculate([4457,27298]),'S17').active,true);
  assert.equal(row(calculate([4367,4975]),'pair-4367').active,false);
});

test('實驗技碎甲與六件增傷分開計算，沙暴、魔王形態與各獨立狀態相乘',()=>{
  const three=[4346,4347,4348];
  near(calculate(three,{S1:true}).multiplier,1);
  near(calculate(three,{'S1-break':true}).multiplier,1.1);
  const ids=[...group('S1'),...group('S6'),...group('S3').slice(0,5)];
  const toggles={S1:true,'S1-break':true,S3:true,S6:true};
  near(calculate(ids,toggles).multiplier,1.1*1.2*1.15*1.25);
  near(calculate(ids,toggles,{pvp:true}).multiplier,1.05*1.1*1.075*1.125);
  near(calculate([],toggles).multiplier,1);
});

test('瘋狂共鳴減半與取消代價，取消後仍分開處理變身、狂暴、虛弱',()=>{
  const one=calculate([4686]);
  assert.equal(one.cooldownMultiplier,1.08);
  assert.equal(row(one,'S8').active,false);
  const three=[4686,4687,[4684,5]];
  const cost=calculate(three,{standing:true,'bull-end':true});
  near(cost.multiplier,0.925*0.9);
  assert.equal(cost.cooldownMultiplier,1.04);
  const noCost=calculate([...three,4685,4688],{standing:true,'bull-end':true});
  assert.equal(noCost.multiplier,1);
  assert.equal(noCost.cooldownMultiplier,1);
  assert.equal(row(noCost,'S8').controls.length,1);
  const full=calculate([...group('S8'),[4684,5]],{bull:true,'bull-end':true,rage:true,'rage-end':true});
  near(full.multiplier,1.3655*1.5);
  assert.equal(row(full,'S8').controls.filter(c=>c.checked).length,2);
  near(calculate(group('S8'),{'rage-end':true}).multiplier,0.7);
  near(calculate(group('S8'),{rage:true},{pvp:true}).multiplier,1.25);
});

test('齊爾卡並非工廠成員；五件超頻不修改職業技能冷卻',()=>{
  const four=group('S2').slice(0,4);
  const partial=row(calculate([...four,4403,4973]),'S2');
  assert.equal(partial.count,4);
  assert.match(partial.note,/卡片內部冷卻不變/);
  const five=calculate(group('S2').slice(0,5),{S2:true});
  assert.equal(five.cooldownMultiplier,1);
  assert.deepEqual(five.stats,{});
  assert.match(row(five,'S2').note,/2\.5 秒/);
});

test('幽冥幻境 3 張透過急速加成降低冷卻；其他區域和對戰不適用',()=>{
  const ids=group('S15').slice(0,3);
  const haste=calculate(ids,{},{stageId:'bd1_phant_b'}).stats.haste;
  near(1/(1+haste/100),0.96);
  near(calculate(ids,{},{regionName:'幽冥幻境'}).stats.haste,haste);
  for(const context of [{region:true},{stageId:'bd1_lava_f1'},{stageId:'bd1_phant_b',pvp:true}]){
    const result=calculate(ids,{},context);
    assert.deepEqual(result.stats,{});
    assert.match(row(result,'S15').note,/未套用/);
  }
});

test('馬來亞夢魘共用層數，噩夢死神取代夜話的增傷，對戰類再減半',()=>{
  const ids=group('S10').slice(0,4);
  near(calculate(ids,{S10:true}).multiplier,1.10);
  near(calculate([...ids,4590],{S10:true}).multiplier,1.3919);
  near(calculate([...ids,[4590,5]],{S10:true},{pvp:true}).multiplier,1+0.4775/2);
});

test('雙卡主卡最高等級決定效果，同卡不重算；目標或配對改變時舊勾選失效',()=>{
  const nine=calculate([[4490,5],[4490,3],[4263,10]],{'pair-4490':true});
  near(nine.multiplier,1.225);
  const hit=row(nine,'pair-4490');
  assert.equal(hit.count,2);
  assert.match(hit.hint,/改⁵/);
  assert.match(hit.tiers[0].effect,/22.5%/);
  assert.equal(hit.controls[0].checked,true);
  near(calculate([4490],{'pair-4490':true}).multiplier,1);
  near(calculate([4485,4407],{'pair-4485':true}).multiplier,1);
  near(calculate([4485,4407],{'pair-4485':true},{boss:true}).multiplier,1.35);
  near(calculate([[4367,5],4365],{'pair-4367':true}).multiplier,1.4725);
  near(calculate([4992,4993],{'pair-4993':true},{pvp:true}).multiplier,1.213);
  near(calculate([4997,4376],{'pair-4997-2':true}).multiplier,1+0.098*2*2);
  near(calculate([4997,[4376,6]],{'pair-4997-3':true},{pvp:true}).multiplier,1.6);
  near(calculate([27328,300272],{'pair-27328':true}).multiplier,1+0.3919*1.3);
});

test('缺少已核實加成值時，保留套裝門檻但不推算傷害',()=>{
  const entries=[4490,4263].map(id=>({card:{id},index:0}));
  const result=sets.evaluate(world.sets,entries,{toggles:{'pair-4490':true}});
  assert.equal(result.multiplier,1);
  const s=row(result,'pair-4490');
  assert.equal(s.active,true);
  assert.match(s.note,/待確認/);
});
