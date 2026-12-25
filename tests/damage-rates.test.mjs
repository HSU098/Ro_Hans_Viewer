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
     const tags=html.match(/<span class="cd-tags">(.*?)<\/span>/)[1];
     assert.ok(tags.includes('>'+tag+'</b>'),c.id+' '+grade+' '+tag);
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
 close(run([[4985,12]],{enemyHp:14}).damage,260);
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
 close(run([[4456,12]],{startHp:81}).damage,142.67);
 close(run([[4700,5,2]],{hp:100}).damage,190);
});
test('先算主擊再疊層，命中、時間與套裝不重乘',()=>{
 close(run([[4601,12]],{count:7}).damage,700+20*10.67);
 close(run([[4601,12]],{count:7,targetBoss:false}).damage,700);
 close(run([[4601,12]],{count:2,interval:5000,seconds:30}).damage,200);
 close(run([4590],{count:7}).damage,747.75);
 close(run([4992],{count:7,interval:200}).damage,700+15*4.33);
 close(run([4485],{delay:1000}).damage,137.5);
 close(run([4485,4407],{delay:6200,seconds:30}).damage,152.5);
 close(run([4485,4407],{normal:152.5,delay:1200,manualRates:['pair-4485']}).damage,152.5);
 const fox=run([4490,4263],{delay:2000,dodgeGap:2});
 close(fox.sources.direct,122.5);
 close(fox.sources.fox,122.5*.75);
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
 close(x.sources.direct,246.2+500+15*10.67);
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

test('待確認倍率預設關閉，網心邊界、重疊時段與同組濺射基數各自判定',()=>{
 const opt={delay:15000,nearby:1,spacing:2,webOffset:3};
 const cards=[27328,300199],on=extra=>run(cards,{...opt,assumeCards:true,...extra});
 close(run(cards,opt).damage,100);
 const both=on();
 close(both.damage,100*1.483*1.2865);
 close(both.crowd.other.cm27328[2],72.45);
 close(on({spacing:2.01}).crowd.totals[2],0);
 close(on({webOffset:3.01}).damage,148.3);
 close(on({delay:12000}).damage,128.65);
 close(on({delay:16000}).damage,148.3);
 close(on({delay:21000}).damage,100);
 const pair=run([...cards,300272],{...opt,assumeCards:true});
 close(pair.crowd.totals[2],72.45*1.3);
 close(pair.damage,100*(1+.483*1.3)*1.2865);
 close(on({mode:'worldBoss'}).damage,100*(1+.483/2)*(1+.2865/2));
});
test('狐火首跳計主目標，套裝擴展不同目標，伏擊不回灌主目標',()=>{
 const opt={delay:2000,dodgeGap:2,nearby:10};
 const fox=run([4490],opt),set=run([4490,4263],opt);
 close(fox.crowd.other.fox[0],115*.75*4);
 close(set.crowd.other.fox[0],122.5*.75*6);
 const ambush=run([4678],{nearby:2,spacing:1.5});
 close(ambush.crowd.totals[0],246.2*.6092*2);
 close(ambush.damage,run([4678]).damage);
 close(run([4678],{nearby:2,spacing:1.51}).crowd.totals[0],0);
 close(run([4490],{...opt,count:5,interval:100}).events.fox,3);
});
test('砲台只吃普攻，座數、英雄、光環、急速及多目標分開計入',()=>{
 const o={basicDps:100,nearby:5,targetBoss:true};
 const gun=run([[4392,0]],o);
 close(run([4392]).sources.turret,0);
 close(gun.crowd.other.turret[2],gun.sources.turret*4*3);
 close(run([[4640,0]],o).sources.turret,gun.sources.turret);
 close(run([[4392,0],4708],o).sources.turret,gun.sources.turret*1.6);
 close(run([[4392,0]],{...o,turretHaste:100}).sources.turret,gun.sources.turret*1.851);
 close(run([[4392,0]],{...o,mode:'worldBoss'}).sources.turret,gun.sources.turret*.5);
 close(run([4392],{...o,hitDistance:7}).sources.turret,0);
 assert.ok(run([[4392,0],4354,4669],o).sources.turret>gun.sources.turret);
 assert.ok(run([4392],{staff:{first:0,interval:1000,damage:100}}).sources.turret>0);
});
test('狼群使用三秒衰減與血脈，犬隻依平均單擊，小惡魔不強化技能',()=>{
 const wolf=run([4677]),pair=run([4677,4082]);
 close(pair.sources.wolf,1.2*wolf.sources.wolf);
 close(run([4677,[4708,5,2]]).sources.wolf,2.2*wolf.sources.wolf);
 close(run([4677,4708]).sources.direct,100);
 close(run([4689]).sources.hound,(13+6)*100*.6092);
 const result=Battle.lineup([{...base,...deck([4689,4677,4708])}],rules,Model,1);
 const row=result.rows.find(r=>r.key==='wolf');
 assert.ok(row.damage[2]>0);
 close(row.damage[1],0);
 close(result.totals[3],result.damage);
});
test('受擊和閃避共用孵化計數，單王每輪只鎖一隻，最大 HP 與套裝生效',()=>{
 const plain=run([4682],{hurtGap:1,hp:0}),mixed=run([4682],{hurtGap:2,dodgeGap:2,hp:0});
 close(plain.events.egg,2);
 close(mixed.sources.egg,plain.sources.egg);
 close(run([4682],{hurtGap:1,hp:100}).sources.egg,plain.sources.egg*1.9954);
 close(run([4682,4013],{hurtGap:1,hp:0}).sources.egg,plain.sources.egg*1.2);
 close(run([4682],{hurtGap:1,nearby:3}).events.egg,4);
 close(run([4682]).sources.egg,0);
});
test('蟻之帝國門檻與擊殺觸發，兵蟻隊長及木乃伊需有擊殺',()=>{
 const group=rules.procSets.S5.filter(id=>id!==4146);
 assert.equal(deck(group).hitCards.sets.ants,4);
 assert.equal(deck([...group,4146]).hitCards.sets.ants,7);
 const army=run(group);
 close(army.sources.army,14*50);
 close(army.sources.soldier,0);
 const r=run([4681,4685,[4146,7]],{killGap:.2,nearby:3});
 assert.ok(r.sources.soldier>0&&r.sources.mummy>0&&r.sources.queen>0);
 close(r.crowd.other.queen[2],3*r.sources.queen);
});
test('亡魂輪流分配，只有指定印記死亡才追加，亡魂共鳴不吃小惡魔',()=>{
 const opt={killGap:1,markedKills:true,nearby:1};
 const orb=run([4488],opt),solo=run([4488]);
 close(orb.sources.orb+orb.crowd.other.orb[2],solo.sources.orb);
 const pair=run([4488,4399],opt);
 close(run([4488,4399,4708],opt).sources.soulChain,pair.sources.soulChain);
 close(run([4488,4399],{...opt,markedKills:false}).sources.soulChain,0);
 assert.ok(pair.sources.orb>orb.sources.orb);
});

test('長夜寒冬只擴大踐踏範圍，巨獸餘震再加 2 公尺',()=>{
 const cfg={count:40,interval:100,hp:0,nearby:2,spacing:4};
 const cards=[4462,4352,4679,4242];
 const alone=run(cards,cfg),pair=run([...cards,4996],cfg);
 close(alone.damage,pair.damage);
 assert.equal(alone.crowd.other.stomp,undefined);
 close(pair.crowd.other.stomp[2],pair.sources.stomp*2);
 close(alone.crowd.other.aftershock[2],alone.sources.aftershock*2);
 close(run(cards,{...cfg,spacing:5.01}).crowd.totals[2],0);
});
test('群怪分帳不回灌觸發，火柱只把直傷分到周圍',()=>{
 const cfg={count:12,interval:160,area:true,crit:1};
 const single=run([4487,4430,4462],cfg);
 const more=run([4487,4430,4462],{...cfg,nearby:3,spacing:2});
 close(single.damage,more.damage);
 assert.equal(single.events.stomps,more.events.stomps);
 assert.ok(more.sources.pillar>0);
 close(more.crowd.other.pillar[2],more.sources.pillar*3);
});
test('同組預算限制濺射，十二擊審判只消耗一份主命中計數',()=>{
 const over={delay:15000,count:12,nearby:30,assumeCards:true,spacing:1};
 const paired=run([27328,300272],over);
 assert.ok(paired.crowd.other.cm27328[2]>0);
 assert.ok(paired.crowd.other.cm27328[2]<12*30*72.45*1.3);
 assert.equal(paired.events.hits,12);
 assert.equal(paired.events.cm300272,1);
 assert.ok(paired.crowd.other.cm300272[2]>0);
});
test('多技能主表和群怪時間窗分開，亡魂與套裝不重複灌入主目標',()=>{
 const all=Array.from({length:6},(_,i)=>({...base,...deck([4678,4689,4462,4488,4708]),count:4,cycle:4,skill:'s'+i,nearby:2}));
 const result=Battle.lineup(all,rules,Model,1);
 assert.ok(result.crowd.other.ambush[0]>0&&result.crowd.other.stomp[1]>0);
 for(let i=0;i<4;i++){
   close(result.crowd.totals[i],Object.values(result.crowd.other).reduce((v,line)=>v+line[i],0));
   close(result.totals[i],result.rows.reduce((v,row)=>v+row.damage[i],0));
 }
 close(result.totals[3],result.damage);
});
