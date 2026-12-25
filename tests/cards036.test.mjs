import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Battle from '../site/combat.js';
import Model from '../site/skill-model.js';
import Outfit from '../site/outfit.js';
import Cards from '../site/loadout.js';
import GS from '../site/gs.js';
import {combatData} from '../tools/build.mjs';

const w=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url)));
const rules=combatData(w),gs=GS(w.gs.groups,w),catalog=Cards.extract(w,{all:true});
const card=id=>catalog.cards.find(x=>x.id===id);
const deck=(id,index=12)=>Battle.deck([{card:card(id),index,copies:1}],rules);
const skill=(d,x={})=>({...d,skill:'test',normal:100,critical:100,crit:0,roleCrit:0,mult:1,cycle:2,cd:2,cast:0,delay:0,interval:0,count:1,castChance:0,mode:'normal',...x});
const run=(d,x)=>Battle.lineup([skill(d,x)],rules,Model,24);

test('十五張副本卡七個難度，GS、卡面與上限分開',()=>{
 const raid=w.cards.filter(c=>c.raidStage);
 assert.equal(raid.length,15);
 let count=0;
 for(const c of raid){
   const rows=gs.raidProgress(c);
   assert.equal(rows.length,7);
   for(const [i,r] of rows.entries()){
     assert.ok(!r.stats.includes('#')&&!r.stats.includes('待確認'));
     assert.ok(r.scores.length===3&&r.scores.every(Number.isInteger));
     if(i)assert.notEqual(r.stats,rows[i-1].stats);
   }
   if(rows[6].effect){
     count++;
     assert.equal(rows[5].effect,rows[6].effect);
     assert.notEqual(rows[4].effect,rows[5].effect);
   }
 }
 assert.equal(count,8);
 assert.match(gs.capNote(4145,1),/50%/);
 assert.match(gs.capNote(4145,12),/58\.38%/);
 assert.equal(gs.capNote(4601,12),'');
 assert.deepEqual(w.gs.rows[4145][12],[706,706,750]);
 assert.equal(w.levels.rows[4143].stats[3][5],17.5);
 assert.equal(w.levels.rows[4143].stats[3][11],31.5);
 assert.equal(deck(4143,22).hp,126);
 assert.equal(deck(4601).hp,60.48);
 assert.equal(deck(4982).hp,11.76);
});
test('蠅王之觸只減冷卻，雙重不多花一次，全隊共用八秒',()=>{
 const a=deck(4145);
 const result=Battle.lineup([skill(a,{castChance:1}),skill(a,{skill:'other'})],rules,Model,1);
 assert.equal(result.events.flyCuts,8);
 assert.equal(result.rows.find(x=>x.id==='other').counts[0],3);
 assert.ok(result.events.casts>60);
 // A shortened 8 s cast is ready at 4 s, before the shared timer. Cuts at 0,12,24,36,48 s.
 assert.equal(run(deck(4145,1),{cycle:8}).events.flyCuts,5);
 assert.equal(a.hitCards.rates[4145].cut,.5838);
});
test('觸手需要受擊和距離，操線人偶需要普攻。追加不遞迴',()=>{
 const c=deck(4534),p=deck(4980);
 assert.equal(run(c,{}).sources.tentacle,0);
 assert.equal(run(c,{hurtGap:.2,hitDistance:3}).sources.tentacle,0);
 const a=run(c,{hurtGap:.2,hitDistance:2.5,nearby:2,spacing:1});
 assert.ok(a.events.tentacle>0&&a.events.tentacle<=60);
 assert.ok(Math.abs(a.sources.tentacle-a.events.tentacle*1066.67)<.001);
 assert.ok(Math.abs(a.crowd.totals[3]-2*a.sources.tentacle)<.001);
 assert.equal(run(p,{}).events.puppet,0);
 const staff={first:500,interval:100,damage:50};
 const b=run(p,{staff,count:2});
 assert.ok(b.events.puppet>0&&b.events.puppet<=60);
 assert.equal(b.events.staffHits,595);
 assert.ok(Math.abs(b.sources.puppet-b.events.puppet*266.24)<.001);
 assert.equal(b.rows.find(x=>x.key==='puppet').starts[3],b.events.puppet);
 assert.equal(run(p,{staff,orbit:true}).events.puppet,0);
});
test('異●換裝後同孔不重算，越界孔保留等級，換回後恢復',()=>{
 const picks=[{id:4705,copies:2,holes:[6,9],grade:'改',grades:['改','改⁵']},{id:4694,copies:1,holes:[6],grade:'改²'}];
 const entries=Cards.entriesFor(picks,card,catalog.tiers);
 assert.deepEqual(entries.map(x=>x.holes),[[6],[9],[1]]);
 const plan=hand=>Outfit.socketPlan({isTwoHanded:()=>false,options:()=>[{slot:'武器'}]},{entries:[]},entries,{job:'guillotine_cross',maxSockets:true,hand});
 assert.equal(plan('dual').applied.length,3);
 assert.equal(plan('single').applied.length,2);
 assert.equal(plan('dual').applied[1].index,5);
 assert.deepEqual(picks[0].holes,[6,9]);
});
