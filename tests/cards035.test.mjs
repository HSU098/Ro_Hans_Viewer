import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Battle from '../site/combat.js';
import Model from '../site/skill-model.js';
import {combatData} from '../tools/build.mjs';

const w=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url))),rules=combatData(w);
function deck(...ids){return Battle.deck(ids.map(([id,index=5,copies=1])=>({card:w.cards.find(c=>c.id===id),index,copies})),rules)}
const run=(d,over={})=>Battle.lineup([{...d,skill:'test',normal:100,critical:100,cast:0,cycle:2,cd:2,delay:150,interval:100,count:1,castChance:0,crit:0,roleCrit:0,mult:1.5,mode:'normal',...over}],rules,Model,4);

test('V0.35.0 保留變異晶片，異●和既有卡各十五張、九級',()=>{
 const ids=Object.keys(w.card035).map(Number);
 assert.equal(w.cards.length,483);
 assert.equal(ids.filter(i=>i>=4693).length,15);
 assert.equal(ids.filter(i=>i<4693).length,15);
 assert.ok(!ids.includes(4698)&&w.cards.some(c=>c.id===4698));
 for(const id of ids)assert.equal(w.card035[id].values.length,9);
});
test('同卡混等級取最高、套裝不重算、踐踏共用命中',()=>{
 const a=deck([4074,0],[4074]),b=deck([4074,5,2]);
 assert.deepEqual(a.quakeParams,b.quakeParams);
 assert.equal(a.pairs,0);
 const c=deck([4074],[4462]);
 assert.ok(Math.abs(c.quakeParams[0]-5.2038)<1e-8);
 assert.ok(Math.abs(c.quakeParams[1]-1.301)<1e-8);
 assert.equal(run(c).events.hits,30);
 assert.equal(run(c).events.stomps,3);
});
test('血祭縮短施放週期、血流增傷，鬼牌限定暴擊',()=>{
 const base=run(deck()),blood=run(deck([4706])),flow=run(deck([4706],[4705]));
 assert.ok(blood.events.casts>base.events.casts);
 assert.equal(flow.events.casts,blood.events.casts);
 assert.ok(flow.damage>blood.damage);
 const joker=deck([4699,5,2]);
 assert.equal(run(joker).events.casts,base.events.casts);
 assert.ok(run(joker,{crit:1}).events.casts>base.events.casts);
 assert.equal(deck([4706,5,2]).blood.scale,.63);
});
test('鐵血每滿十個百分點才加成，單招保持數字 DPS',()=>{
 const a=deck([4700]);
 assert.equal(run(a,{hp:9.99}).damage,3000);
 assert.equal(run(a,{hp:10}).damage,3135);
 const solo=Battle.simulate({...deck([4706]),seconds:30,skill:'test',count:1,cycle:2,normal:100,critical:100,crit:0,castChance:0,delay:150,interval:100},rules,Model,2);
 assert.ok(Number.isFinite(solo.dps)&&solo.dps>50);
});

test('套裝件數依成員去重，五層引爆不因合插多算，次數牌仍受上限約束',()=>{
 const four=[[4392],[4354],[4669],[4242]];
 assert.equal(deck(...four,[4354],[4229]).overclock,false);
 assert.equal(deck(...four,[4342]).overclock,true);
 const a=run(deck([4148])),b=run(deck([4148],[4124]));
 assert.equal(a.events.explosions,6);
 assert.equal(b.events.explosions,6);
 assert.ok(b.sources.pharaoh>a.sources.pharaoh);
 const skill=JSON.parse(readFileSync(new URL('../site/skills.json',import.meta.url))).skills.find(s=>s.id==='adoramus');
 const dealt=Model.dealExpedition([skill],'arch_bishop',{level:100,seed:196});
 const cap=Model.expedition(skill,'arch_bishop',dealt.rows[0].amount);
 assert.ok(cap.qty>0&&cap.qty<=cap.cap);
 const upgraded=run(deck([4074]),{count:4+cap.qty});
 assert.equal(upgraded.events.stomps,Math.floor(upgraded.events.hits/8));
});
test('法杖連擊保底不灌入踐踏次數，血祭不提早光柱',()=>{
 const staff={damage:100,first:100,interval:1000};
 const a=run(deck([4074]),{staff}),b=run(deck([4074],[4707,5,5]),{staff});
 assert.equal(a.events.stomps,b.events.stomps);
 assert.equal(b.sources.combo,6000);
 const c=run(deck([4106])),d=run(deck([4106],[4706]));
 assert.ok(c.sources.sun>0);
 assert.equal(c.sources.sun,d.sources.sun);
});

test('鬼牌可跨輪重置，同時命中的多次成功不可儲存，雙重追加獨立判定',()=>{
 const forced={...deck([4699]),joker:1};
 const main={cycle:20,cd:20,delay:1000,crit:1};
 const one=run(forced,main).events;
 const same=run(forced,{...main,count:2,interval:0}).events;
 assert.equal(one.casts,60);
 assert.equal(same.casts,one.casts);
 assert.equal(same.jokerRolls,2*one.jokerRolls);
 assert.equal(same.jokerCuts,one.jokerCuts);
 const delayed=run(forced,{...main,count:2,interval:400}).events;
 assert.ok(delayed.casts>same.casts);
 const twice=run(forced,{...main,castChance:1}).events;
 assert.ok(twice.jokerEcho>0&&twice.casts>one.casts);
 const staff=run(forced,{...main,crit:0,staff:{first:50,interval:100,crit:1,damage:100,critical:100}});
 assert.equal(staff.events.jokerRolls,0);
 assert.equal(staff.events.casts,3);
});
test('血流和鐵血使用最高卡等乘張數，混插順序無關，兩個獨立倍率相乘',()=>{
 for(const id of [4700,4705])for(let i=0;i<9;i++){
   const high=[id,i],low=[id,0],effect=deck(high,low).effects035[id];
   assert.deepEqual(effect,deck(low,high).effects035[id]);
   assert.deepEqual(effect,deck([id,i,2]).effects035[id]);
   assert.equal(effect.per,w.card035[id].values[i].per);
   assert.equal(effect.nCards,2);
 }
 const mixed=deck([4700,0],[4700,5],[4705,5],[4705,0],[4706]);
 const x=run(mixed,{hp:50,cycle:100,cd:100,absoluteHp:10000,delay:150,normal:10000});
 assert.equal(x.events.bloodCosts,1);
 assert.ok(Math.abs(x.events.peakFlow-7.2)<1e-8);
 assert.equal(x.sources.direct,Math.round(10000*1.45*1.072));
});
test('血流採用近五秒實扣 HP，雙重追加不二次扣血，血祭至少留一點',()=>{
 const d=deck([4706],[4705]),s={cycle:100,cd:100,absoluteHp:10000,delay:150};
 const x=run(d,{...s,castChance:1});
 assert.equal(x.events.hpLeft,98);
 assert.equal(x.events.bloodCosts,1);
 assert.equal(x.events.repeat,1);
 assert.ok(Math.abs(x.events.peakFlow-3.6)<1e-8);
 assert.equal(run(d,{...s,delay:5000}).events.peakFlow,0);
 assert.equal(run(d,{...s,delay:0}).events.peakFlow,0);
 const fast=run(d,{cycle:1/.7,absoluteHp:10000});
 assert.ok(Math.abs(fast.events.peakFlow-180*(1-.98**5))<1e-8);
 const low=run(d,{cycle:.1,absoluteHp:10});
 assert.equal(low.events.hpLeft,10);
});
test('六招同時施放，以共用生命池計血流，跨職業技能不共用鬼牌冷卻',()=>{
 const s={...deck([4706],[4705]),normal:100,critical:100,absoluteHp:10000,cycle:100,cd:100,delay:150,interval:100,count:1,crit:0,roleCrit:0,mult:1.5,castChance:1,cast:0,mode:'normal'};
 const all=Battle.lineup(Array.from({length:6},(_,i)=>({...s,skill:'spell'+i})),rules,Model,1);
 assert.equal(all.events.bloodCosts,6);
 assert.ok(Math.abs(all.events.hpLeft-100*.98**6)<1e-8);
 const pair=Battle.lineup([{...s,skill:'a',joker:1,crit:1},{...s,skill:'b',joker:1}],rules,Model,1);
 assert.equal(pair.rows.find(x=>x.id==='b'&&x.key==='direct').counts[3],2);
});
