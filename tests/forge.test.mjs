import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import forge from '../site/forge.js';
import combat from '../site/skill-model.js';

const read=name=>readFileSync(new URL('../site/'+name,import.meta.url),'utf8');
const html=read('equipment.html');
const block=id=>JSON.parse(html.match(new RegExp('id="'+id+'">([^<]*)</script>'))[1]);
const data={...block('equipment-data'),elements:block('forge-data')};
const sim=forge.create(data);
const item=id=>data.items.find(x=>x.id===id);
const blade=item(1104);
const water={forge:'water',forgeLevel:10};
const target={defense:'fire',level:3};

test('裝備頁共用職業技能相剋表，全部裝備均可比較，限制新手裝備與非武器',()=>{
  assert.equal(data.items.length,900);
  assert.deepEqual(data.elements.chart,JSON.parse(read('skills.json')).elements.chart);
  for(const x of data.items){
    const {before,after,rows}=sim.compare(x,{},water,target);
    assert.equal(after.reason,'',x.id+' '+x.name);
    assert.ok(rows.every(row=>Number.isFinite(row.before)&&Number.isFinite(row.delta)&&Number.isFinite(row.after)));
    assert.deepEqual(after.stats,before.stats);
    if(x.starter||x.slot!=='武器')assert.equal(after.hit,null);
    else assert.equal(after.hit?.multiplier,3,x.id+' '+x.name);
  }
});
test('盔甲合併防禦與 HP，不將防禦、固定護甲或 HP 百分比混同',()=>{
  const armor=sim.compare(item(2311),{tier:1},{tier:10,refine:10});
  assert.equal(armor.before.stats.def,4);
  assert.equal(armor.after.stats.def,68);
  assert.equal(armor.before.stats.hp,60);
  assert.equal(armor.after.stats.hp,102);
  assert.equal(armor.rows.find(x=>x.key==='dr').unit,'%');
  assert.equal(armor.rows.find(x=>x.key==='hp').unit,'');
  const special=sim.compare(item(22847));
  assert.equal(special.rows.find(x=>x.key==='armor').unit,'');
  assert.equal(special.rows.find(x=>x.key==='hpPct').unit,'%');
});
test('強化與卡槽只作用一次，戰鬥攻擊不重複疊加圖鑑 ATK',()=>{
  const b={tier:8,quality:4,star:7,refine:5};
  const view=sim.compare(blade,{},b);
  assert.equal(view.before.stats.atk,32);
  assert.equal(view.after.stats.atk,Math.round(32*1.1**7*1.2*1.05**7*1.22));
  assert.equal(view.rows.find(r=>r.key==='sockets').delta,4);
  assert.equal(view.rows.find(r=>r.key==='atk').delta,view.after.stats.atk-32);
  assert.ok(sim.compare(blade,{}, {tier:13}).after.reason);
});
test('先比相剋，再加鍛造，套倍率上限，與職業技能一致',()=>{
  const {before,after,gain}=sim.compare(blade,{},water,target);
  assert.equal(before.hit.attack,'neutral');
  assert.equal(after.hit.chart,2);assert.equal(after.hit.multiplier,3);
  assert.equal(gain,200);
  for(const defense of Object.keys(sim.names))for(const level of [1,2,3,4]){
    for(const converter of ['','neutral','water','fire']){
      const settings={defense,level,converter};
      const {after}=sim.compare(blade,{},water,settings);
      assert.deepEqual(after.hit,combat.elementHit(data.elements,{id:'test',element:'neutral'},
        {...water,...settings,region:true}));
    }
  }
  assert.equal(sim.compare(blade,{},water,{defense:'ghost',level:4}).gain,null);
  for(const mode of ['pvp','battlefield','worldBoss'])assert.equal(sim.compare(blade,{},water,{mode}).after.hit,null);
  assert.equal(sim.compare(blade,{},water,{forgeSlot:'offhand'}).after.hit,null);
});
test('未知級數留空，不把未知當作零或自動線性內插',()=>{
  const w={forge:'water',forgeLevel:7};
  const view=sim.compare(blade,{},w,target);
  assert.equal(view.after.hit,null);
  assert.match(view.after.notes.join(''),/待確認/);
  assert.equal(sim.compare(blade,{}, {...w,forgeBonus:23},target).after.hit.multiplier,2.46);
  assert.equal(sim.compare(blade,{},w,{...target,converter:'fire'}).after.hit.forgeBonus,0);
  for(const forgeBonus of [61,-1,NaN,''])assert.equal(sim.compare(blade,{}, {...w,forgeBonus},target).after.hit,null);
  assert.equal(sim.compare(blade,{}, {...w,forgeLevel:0},target).after.hit.attack,'neutral');
});
test('逐級期望成本使用獨立輸入，缺資料的總額保留待確認',()=>{
  const prices={9:{rate:50,stones:3,kafra:100},10:{rate:25,stones:6,kafra:500}};
  assert.deepEqual(sim.cost(8,10,prices),{attempts:6,stones:30,kafra:2200,missing:[]});
  assert.deepEqual(sim.cost(7,10,prices),{attempts:null,stones:null,kafra:null,missing:[8]});
  assert.deepEqual(sim.cost(8,8,prices),{attempts:0,stones:0,kafra:0,missing:[]});
  assert.equal(sim.cost(10,9,prices).attempts,null);
  delete prices[9].kafra;
  assert.deepEqual(sim.cost(8,10,prices),{attempts:6,stones:30,kafra:null,missing:[9]});
});
test('試敲成功升一級，失敗只耗材料與點數，滿級及成功率未知不擲骰',()=>{
  const price={rate:25,stones:2,kafra:80};
  assert.deepEqual(sim.tryForge(9,price,()=>.2499),{success:true,level:10,stones:2,kafra:80});
  assert.deepEqual(sim.tryForge(9,price,()=>.25),{success:false,level:9,stones:2,kafra:80});
  assert.equal(sim.tryForge(10,price),null);
  for(const rate of [0,-1,undefined,null,101])assert.equal(sim.tryForge(4,{rate}),null);
  assert.equal(sim.tryForge(0,{rate:100}).level,1);
});
