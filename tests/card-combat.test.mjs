import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Battle from '../site/combat.js';
import Gear from '../site/gear-bonus.js';
import Cards from '../site/loadout.js';
import Outfit from '../site/outfit.js';
import Model from '../site/skill-model.js';
import {combatData} from '../tools/build.mjs';

const read=name=>JSON.parse(readFileSync(new URL('../site/'+name+'.json',import.meta.url)));
const world=read('world'),gear=Gear.create(read('equipment')),catalog=Cards.extract(world,{all:true});
const rules=combatData(world);
const pick=(id,index=5,copies=1)=>({card:catalog.cards.find(c=>c.id===id),index,copies});
const setup=(job,hand,cards=[],items=[])=>Outfit.evaluate(gear,gear.compute(items,job),
  cards,catalog.sets,{job,hand,maxSockets:true});
const direct={mode:'normal',seconds:30,skill:'test',area:true,cycle:60,cast:0,interval:100,delay:0,
  crit:0,roleCrit:0,mult:1.6,normal:10000,critical:16000,castChance:0,count:1};
const run=(cards,values={})=>Battle.simulate({...direct,...Battle.deck(cards,rules,values.mode),...values},rules,Model);

test('最大插槽模式依職業與有效武器決定，頭飾三件、飾品兩件、同部位合併',()=>{
  const regular=setup('arch_bishop','two').plan;
  assert.equal(regular.hand,'single');
  assert.deepEqual(regular.allowedHands,['single','bare']);
  assert.ok(regular.assumedShield);
  assert.deepEqual(regular.capacity,{'武器':6,'盾':5,'頭飾':12,'盔甲':4,'披風':4,'鞋':4,'飾品':8});
  for(const [job,hand,amount] of [['royal_guard','single',43],['royal_guard','two',40],
    ['guillotine_cross','dual',44],['rebellion','two',40]]){
    const plan=setup(job,hand).plan;
    assert.equal(plan.hand,hand);
    assert.equal(Object.values(plan.capacity).reduce((a,b)=>a+b),amount);
  }
  const one=setup('royal_guard','two',[],[{id:1104}]).plan;
  assert.equal(one.hand,'bare');
  const two=setup('royal_guard','single',[pick(4462)],[{id:1117},{id:2101}]).plan;
  assert.equal(two.hand,'two');
  assert.equal(two.capacity['盾'],0);
  assert.equal(two.applied.length,0);
  const dual=setup('guillotine_cross','single',[],[{id:1104},{id:1105,slot:'盾牌'}]).plan;
  assert.equal(dual.capacity['武器'],12);
  assert.equal(dual.capacity['盾'],0);
  assert.equal(dual.hand,'dual');
  const staff=gear.options('武器','warlock').find(i=>i.type==='雙手杖');
  assert.equal(setup('warlock','two',[],[{id:staff.id}]).plan.hand,'bare');
  const starter=setup('royal_guard','single',[],[{id:1101},{id:2101},{id:2301}]).plan;
  assert.deepEqual(['武器','盾','盔甲'].map(k=>starter.capacity[k]),[0,0,0]);
});

test('V0.34.0 全部 39 張盾牌卡須有有效盾孔，空副手、雙刀、雙手及錯插均不生效',()=>{
  const shields=catalog.cards.filter(x=>x.slot==='盾');
  assert.equal(shields.length,39);
  const items=[{id:1104,quality:2}],worn=gear.compute(items,'royal_guard');
  for(const c of shields){
    const picks=[pick(c.id,0)];
    for(const plan of [setup('royal_guard','auto',picks,items).plan,setup('royal_guard','bare',picks).plan,
      setup('royal_guard','two',picks).plan,setup('guillotine_cross','dual',picks).plan,
      Outfit.socketPlan(gear,worn,picks,{strict:false})]){
      assert.equal(plan.applied.length,0,c.name);
      assert.deepEqual(plan.stats,{});
    }
    assert.equal(setup('royal_guard','single',picks,items).plan.applied.length,1);
  }
  const stomp=[pick(4462)];
  assert.equal(Battle.deck(setup('arch_bishop','auto',stomp,[{id:1602}]).plan.applied,rules).stomp,-1);
  const active=setup('arch_bishop','auto',stomp,[{id:1602},{id:2116}]);
  assert.equal(active.plan.assumedShield,false);
  assert.equal(Battle.deck(active.plan.applied,rules).stomp,5);
});

test('最大插槽先放固定部位再放補償卡，超過上限的張數不影響屬性、特效與套裝',()=>{
  const group=[pick(94441,0),pick(4430,5,9),pick(4487,5,8),pick(4462,5,6),pick(4148,5,12),pick(4354)];
  const full=setup('royal_guard','single',group).plan;
  assert.equal(full.strict,true);
  assert.equal(full.applied.find(x=>x.card.id===4430).copies,8);
  assert.equal(full.applied.find(x=>x.card.id===4487).copies,6);
  assert.equal(full.applied.find(x=>x.card.id===4462).copies,5);
  assert.equal(full.applied.find(x=>x.card.id===4462).factor,1.3);
  assert.equal(full.applied.find(x=>x.card.id===94441).slot,'盔甲');
  assert.equal(full.extras.length,4);
  const deck=Battle.deck(full.applied,rules);
  assert.equal(deck.gemini,-1);
  assert.equal(deck.pharaoh,5);
  assert.equal(deck.hp,42*5*1.3);
  const dual=setup('guillotine_cross','dual',group).plan;
  assert.equal(Battle.deck(dual.applied,rules).stomp,-1);
  assert.equal(dual.applied.find(x=>x.card.id===4487).factor,1);
});

test('法老王第 5 下以當次直擊實傷引爆，間隔滿 6 秒重置，未命中與卡片額外段不疊層',()=>{
  const cards=[pick(4148)];
  assert.equal(run(cards,{count:4}).events.explosions,0);
  assert.equal(run(cards,{count:5}).sources.pharaoh,49738);
  assert.equal(run(cards,{count:5,crit:1}).sources.pharaoh,Math.round(16000*4.9738));
  assert.equal(run(cards,{count:5,interval:5999}).events.explosions,1);
  assert.equal(run(cards,{count:5,interval:6000}).events.explosions,0);
  assert.equal(run(cards,{count:10,normal:0}).events.explosions,0);
  const all=run([...cards,pick(4354),pick(4462),pick(4430),pick(4487)],{count:12,crit:1,roleCrit:1});
  assert.deepEqual([all.events.explosions,all.events.stomps,all.events.copies,all.events.pillars],[2,1,3,4]);
  for(const source of ['direct','pharaoh','gemini','burn','pillar','stomp']){
    assert.ok(all.sources[source]>0);
    assert.ok(Math.abs(all.bins.reduce((sum,b)=>sum+b[source],0)-all.sources[source])<1e-6);
  }
});

test('雙子星第 10 下當下複製，3 秒到期、5 秒重啟，與迷思專區 60 秒情境相符',()=>{
  const twin=[pick(4354)];
  assert.equal(run(twin,{count:9}).sources.gemini,0);
  assert.equal(run(twin,{count:12}).sources.gemini,10965);
  assert.equal(run(twin,{count:16,interval:500}).events.copies,6);
  const result=run([...twin,pick(4148)],{seconds:60,cycle:.1});
  assert.deepEqual([result.events.shadows,result.events.copies,result.sources.gemini],[12,360,1315800]);
  assert.deepEqual([result.events.explosions,result.sources.pharaoh],[120,5968560]);
  assert.equal(result.damage,6000000+1315800+5968560);
});

test('插卡與額外詞綴的閃避分開計入，單手插槽加成不放大雙子同步閃避係數',()=>{
  const twin=pick(4354),flee={...pick(4006,0,2),factor:1.3};
  const item={s:{id:'test',area:true},t:{learned:true},setup:{plan:{applied:[twin,flee]}},
    result:{before:60,cast:0,odds:{twice:0,rate:0,mult:1.6}}};
  const s={item,long:{cycle:60},x:{count:10,normalHit:10000,criticalHit:16000}};
  const p=Battle.inputs(s,rules,'normal',{flee:21});
  assert.equal(p.flee,25);
  assert.equal(Battle.simulate(p,rules,Model).sources.gemini,4386);
  assert.equal(run([twin],{count:10,flee:80}).sources.gemini,5117);
  assert.equal(run([pick(4354,6)],{count:10,flee:80}).sources.gemini,6000);
});

test('同名機制、英雄與一般同時裝備只結算一次，原卡與英雄分數相等優先原卡',()=>{
  for(const pair of [[pick(4148),pick(4978)],[pick(4978),pick(4148)]]){
    assert.equal(Battle.deck(pair,rules).pharaohHero,true);
    assert.equal(run(pair,{count:5}).sources.pharaoh,99475);
    assert.equal(run(pair,{mode:'worldBoss',count:5}).sources.pharaoh,49738);
    assert.equal(run(pair,{count:5}).events.explosions,1);
  }
  const tie=[pick(4148,6),pick(4978,5)];
  assert.equal(Battle.deck(tie,rules).pharaohHero,false);
  assert.equal(run(tie,{count:5}).sources.pharaoh,99476);
  assert.equal(run([pick(4354,0),pick(4641,5,3)],{count:10}).sources.gemini,3655);
  const unknown=pick(4001);
  assert.deepEqual(Battle.deck([pick(4148),pick(4354),unknown],rules).pending,[unknown.card.name]);
});
test('法老王與雙子星的原卡、改⁵及後續合成等級均與本版卡面相符',()=>{
  for(const id of [4148,4978,4354,4641]){
    const pharaoh=id===4148||id===4978;
    const values=world.levels.rows[id].effect[1];
    for(const [tier,display] of values.entries()){
      const x=run([pick(id,tier)],{count:pharaoh?5:10});
      const factor=pharaoh?x.sources.pharaoh/10000:x.sources.gemini/100;
      assert.equal(Number(factor.toFixed(2)),display,id+' '+tier);
    }
  }
});
