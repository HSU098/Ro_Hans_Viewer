import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Defense from '../site/forge-defense.js';
import Gear from '../site/gear-bonus.js';

const data=JSON.parse(readFileSync(new URL('../site/equipment.json',import.meta.url),'utf8'));
const items=new Map(data.items.map(item=>[item.id,item]));
const run=(id,row={},mode='normal')=>Defense.stats(items.get(id),row,data.frontier,mode);
const value=(id,row,mode)=>run(id,row,mode).stats;
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' != '+expected);

test('戰鬥 DEF 採部位基值，與圖鑑原始 DEF、品質、護甲、減傷分開',()=>{
  assert.equal(items.get(2302).base.def,1);
  assert.deepEqual(value(2302),{def:4,hp:5});
  assert.deepEqual(value(2102),{def:3,armor:.4});
  assert.deepEqual(value(2115),{def:3,armor:2,dr:4});
  assert.deepEqual(value(2206),{def:2,dr:1});
  assert.deepEqual(value(2501),{def:2});
  assert.deepEqual(value(2401),{def:2});
  assert.deepEqual(value(2201),{flee:1});
  assert.deepEqual(value(2262),{});
  assert.deepEqual(value(22847),{hpPct:8,armor:3,dr:5});
  for(const quality of [0,1,2,3,4])assert.deepEqual(value(2302,{quality}),value(2302));
});

test('每階星號能力從零星生效，升星複利、精煉逐段加總，僅 DEF 先取至一位小數',()=>{
  const refineFactors=[1,1.04,1.08,1.12,1.16,1.22,1.28,1.34,1.46,1.58,1.7];
  for(const [refine,factor] of refineFactors.entries()){
    for(const star of [0,1,5,10]){
      const scale=factor*1.05**star;
      const shield=value(2102,{tier:7,refine,star});
      near(shield.armor,7*.4*scale);
      assert.equal(shield.def,Math.round(3*7*scale*10)/10);
      near(value(2302,{tier:7,refine,star}).hp,7*5*scale);
      near(value(2107,{tier:7,refine,star}).dr,7*scale);
      near(value(2353,{tier:7,refine,star}).regen,.6*scale);
      near(value(2311,{tier:7,refine,star}).hp,60*scale);
    }
  }
  assert.deepEqual(value(2335),{def:4,flee:4,move:3});
  assert.deepEqual(value(2251),{def:2,regen:.5,potion:20});
  assert.deepEqual(value(1304),{}); // Original HP line cleared by the game item table.
});

test('特殊防具受階級上限限制，兩種強化 T10 使用有效 11 階與 1.08 倍',()=>{
  for(const [i,grade] of [2,3,3,5,6,7,8,8,10,10].entries()){
    assert.equal(value(2357,{tier:i+1}).def,4*grade);
    assert.equal(value(2410,{tier:i+1}).def,2*grade);
  }
  for(const tier of [11,12]){
    assert.deepEqual(value(2302,{tier}),{def:47.5,hp:59.4});
    assert.equal(value(2357,{tier}).def,47.5);
  }
  assert.deepEqual(value(2101,{tier:10,star:10,refine:10}),{});
  assert.deepEqual(value(2301),{});
  assert.deepEqual(value(2614,{tier:10,refine:10}),{hp:40});
  assert.match(run(2201,{refine:7}).notes.join(''),/不可精煉/);
});

test('無際周目僅套用 T9、T10 和無際加強版，限制模式只減半周目額外增幅',()=>{
  for(const tier of [9,10,12])for(const [index,rate] of data.frontier.gradeFactors.entries()){
    const row={tier,lap:index+1,refine:10,star:7};
    for(const mode of ['normal','pvp','worldBoss','battlefield']){
      const scale=1.05**7*1.7*(tier===12?1.08:1)*(mode==='normal'?rate:1+(rate-1)/2);
      const effective=tier===12?11:tier;
      const {stats,notes}=run(2302,row,mode);
      near(stats.hp,5*effective*scale);
      assert.equal(stats.def,Math.round(4*effective*scale*10)/10);
      assert.match(notes.join(''),/待確認/);
    }
  }
  for(const tier of [1,8,11])assert.deepEqual(value(2302,{tier,lap:6}),value(2302,{tier}));
  assert.match(Defense.stats(items.get(2302),{tier:10,lap:4}).notes.join(''),/待確認/);
  assert.deepEqual(value(2302,{tier:10,lap:6},'unknown'),value(2302,{tier:10}));
});

test('輸入異常時保留提示，全目錄與 HansGear 無重複能力欄位',()=>{
  for(const row of [{tier:0},{tier:13},{quality:5},{star:-1},{refine:11},{lap:7},{lap:.5}]){
    assert.deepEqual(value(2302,row),{});
    assert.ok(run(2302,row).notes.length);
  }
  assert.match(run(-1).notes.join(''),/待確認/);
  const gear=Gear.create(data);
  for(const item of data.items){
    const row={id:item.id,tier:10,quality:4,star:10,refine:gear.canRefine(item)?10:0};
    const attack=gear.compute([row]).stats;
    const defense=value(item.id,row);
    for(const [key,n] of Object.entries(defense)){
      assert.ok(Number.isFinite(n));
      assert.equal(Object.hasOwn(attack,key),false,item.id+' '+key);
    }
  }
});
