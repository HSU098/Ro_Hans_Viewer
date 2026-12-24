import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Battle from '../site/combat.js';
import Model from '../site/skill-model.js';
import Cards from '../site/loadout.js';
import Sets from '../site/set-bonus.js';
import UI from '../site/card-ui.js';
import createAtlas from '../site/atlas.js';
import {combatData} from '../tools/build.mjs';

const w=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url))),rules=combatData(w);
const book=Cards.extract(w,{all:true});
const pick=(id,index=5,copies=1)=>({card:book.cards.find(c=>c.id===id),index,copies});
const deck=(spec,mode='normal')=>Battle.deck(spec.map(x=>Array.isArray(x)?pick(...x):pick(x)),rules,mode);
const base={normal:100,critical:200,crit:0,roleCrit:0,mult:2,cycle:100,cast:0,castChance:0,count:1,delay:0,interval:0,seconds:30,skill:'test',mode:'normal'};
const run=(ids,over={})=>Battle.simulate({...base,...deck(ids,over.mode),...over},rules,Model,4);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b);

test('全卡分類與卡面效果篩選交集，啟用待確認分開列',()=>{
 const atlas=createAtlas(w);
 const hits=atlas.find('cards',{damage:'獨立倍率'});
 assert.equal(hits.length,32);
 assert.deepEqual(atlas.find('cards',{damage:'倍率待確認'}).map(c=>c.id).sort(),[27328,300199]);
 assert.ok(atlas.find('cards',{damage:'獨立倍率',slot:'武器',tag:'傷害',positive:'1'}).some(c=>c.id===4276));
 assert.ok(!hits.some(c=>[4462,4148,4354,4430,4708].includes(c.id)));
 assert.ok(atlas.find('cards',{damage:'追加傷害'}).some(c=>c.id===4462));
 for(const c of hits){
   const p=deck([[c.id,0]]);
   assert.ok(p.hitCards?.names[c.id],c.name);
 }
});
test('全卡逐級檢查圖鑑篩選分類與詳情，改⁵倍率隨卡等更新',()=>{
 const {gs}=createAtlas(w);
 let checked=0;
 for(const c of w.cards)for(const grade of gs.preview(c).labels){
   const html=UI.profile(c,gs,gs.preview(c,grade),'',[],'');
   assert.doesNotMatch(html,/NaN|undefined|Infinity/);
   for(const tag of UI.damageTypes(c)){
     const title=tag==='倍率待確認'?'獨立倍率':tag;
     assert.ok(html.includes('<b>'+title+'</b>'),c.id+' '+grade+' '+tag);
   }
   if(c.id===4276&&grade==='改⁵')assert.match(html,/×1\.15 · 只放大/);
   checked++;
 }
 assert.equal(checked,4563);
});
test('483 張逐級冒煙檢查，單一技能與全部套裝均不出現無效值',()=>{
 assert.equal(book.cards.length,483);
 let checks=0;
 for(const card of book.cards)for(const [index] of book.tiers[card.tier].entries()){
   const d=deck([[card.id,index]]);
   const x=Battle.simulate({...base,...d,area:true,crit:1,roleCrit:1,interval:75,count:12,seconds:30},rules,Model,1);
   assert.ok(Number.isFinite(x?.damage)&&x.damage>=0,card.name+' '+index);
   if(rules.hitRates[card.id])for(const a of Object.values(rules.hitRates[card.id]))assert.ok(Number.isFinite(a[index]));
   checks++;
 }
 assert.equal(checks,4563);
 assert.equal(w.sets.length,32);
 for(const s of w.sets){
   const entries=s.cards.map(id=>pick(id,0));
   const row=Sets.evaluate(w.sets,entries,{boss:true}).rows.find(x=>x.id===s.id);
   assert.ok(row?.active,s.name);assert.ok(Number.isFinite(row.multiplier));
   const x=run(s.cards.map(id=>[id,0]),{count:10,interval:60});
   assert.ok(Number.isFinite(x?.damage),s.name);
 }
});
test('收割、魔王之血、低血共用、鐵血與重複卡的邊界',()=>{
 close(run([[4985,12]],{enemyHp:15}).damage,100);
 close(run([[4985,12]],{enemyHp:14}).damage,200);
 close(run([[4985,12]],{enemyHp:14,targetBoss:false}).damage,633.33);
 close(run([[4985,0],[4438,5,2]],{enemyHp:14}).damage,152.5);
 close(run([4979,4989,4122],{startHp:29}).damage,175.32);
 close(run([4979,4989],{startHp:30}).damage,100);
 close(run([4441],{startHp:40}).damage,100);
 close(run([94441],{startHp:39}).damage,116);
 close(run([4441,94441],{startHp:39}).damage,130);
 close(run([4441,94441],{startHp:100,berserk:true}).damage,130);
 close(run([4441],{startHp:39}).damage,130);
 close(run([4263,4700],{hp:100,startHp:80}).damage,100*1.09*1.45);
 close(run([[4456,12]],{startHp:80}).damage,100);
 close(run([[4456,12]],{startHp:81}).damage,135);
 close(run([[4700,5,2]],{hp:100}).damage,190);
});
test('先算主擊再疊層，命中、時間與套裝不重乘',()=>{
 close(run([[4601,12]],{count:7}).damage,860);
 close(run([[4601,12]],{count:7,targetBoss:false}).damage,700);
 close(run([[4601,12]],{count:2,interval:5000,seconds:30}).damage,200);
 close(run([4590],{count:7}).damage,747.75);
 close(run([4992],{count:7,interval:200}).damage,700+15*4.33);
 close(run([4485],{delay:1000}).damage,137.5);
 close(run([4485,4407],{delay:6200,seconds:30}).damage,152.5);
 close(run([4485,4407],{normal:152.5,delay:1200,manualRates:['pair-4485']}).damage,152.5);
 close(run([4490,4263],{delay:2000,dodgeGap:2}).damage,122.5);
 close(run([4367],{hitDistance:12}).damage,131.5);
 close(run([4367,4365],{hitDistance:12}).damage,147.25*1.0346);
 close(run([4993,4992],{elapsedMinutes:10}).damage,152.5);
 close(run([4705],{delay:1100,hurtGap:1,absoluteHp:1000,incomingHit:100}).damage,118);
});
test('主命中不等於每次施放，伏擊與踐踏、詛咒只吃一次增幅',()=>{
 close(run([4123],{movement:'run',count:4,interval:100,delay:2000}).damage,550);
 close(run([4678],{count:4,interval:1000}).damage,692.4);
 close(run([4678,4088],{count:2,interval:2500,hurtGap:2}).damage,395.44);
 const x=run([4678,4462,4148],{count:8,interval:100});
 close(x.sources.direct,946.2);
 close(x.sources.stomp,Math.round((100+146.2*.97**7)*3.979*(1+xhp()*0.9948)));
 function xhp(){return deck([4678,4462,4148]).hp/100}
 close(x.sources.pharaoh,497);
 const fixed=run([4678,4700],{hp:100,staff:{first:10,interval:100000,damage:77,fixed:true}});
 close(fixed.sources.staff,77);
});
test('六技能共用一次倍率、目標刻印及追加傷害歸屬',()=>{
 const all=Array.from({length:6},(_,i)=>({...base,...deck([[4601,12],4678]),skill:'s'+i}));
 const x=Battle.lineup(all,rules,Model,1);
 close(x.sources.direct,246.2+500+120);
 for(const n of x.totals)close(n,x.damage);
});

test('死亡翻滾末口與套裝追加分開結算，副傷害不回灌計數',()=>{
 const x=run([4592],{count:6});
 close(x.sources.deathRoll,4*215);assert.equal(x.events.hits,6);
 close(run([4592],{count:6,delay:29700}).sources.deathRoll,430);
 close(run([4591]).sources.moon,2*1194);
 close(run([4591],{hitDistance:5.01}).sources.moon,0);
 close(run([4582],{count:8}).sources.laugh,477);
 const group=Battle.lineup([{...base,...deck([4592,4590,4591,4305]),count:6,seconds:60}],rules,Model,100);
 assert.ok(group.sources.seaEcho>0&&group.sources.explosion>0);
 close(group.triggers[0].deathRoll,4);
 close(group.triggers[0].moon,0);
 close(group.triggers.at(-1).moon,5);
 close(group.events.hits,6);
 close(group.totals.at(-1),group.damage);
});
test('套裝自動生效時間、件數與手動覆寫',()=>{
 const lab=[4346,4347,4348,4349,4350,4351];
 close(run(lab,{delay:22000}).sources.direct,132);
 close(run(lab,{delay:22000,normal:120,manualRates:['S1']}).sources.direct,132);
 close(run([4346,4352,4347],{delay:22000}).sources.direct,100);
 const sand=[4248,4205,4198,4138,4203],at={seconds:60,delay:45000};
 close(run(sand,at).sources.direct,115);
 close(run(sand.slice(1),at).sources.direct,100);
 close(run(sand,{...at,normal:115,manualRates:['S3']}).sources.direct,115);
 close(run(sand,{...at,delay:53000}).sources.direct,100);
 close(run([4990,4690,4691,4692],{seconds:180,cycle:200,delay:90000}).sources.direct,125);
 const night=[4586,4587,4589,4583];
 close(run(night,{delay:6100,killGap:1,nearKills:true}).sources.direct,110);
 close(run([...night,4590],{delay:6100,killGap:1,nearKills:true}).sources.direct,147.75);
});
