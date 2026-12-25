import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import battle from '../site/combat.js';
import model from '../site/skill-model.js';
import projection from '../site/projection.js';
import raid from '../site/raid.js';
import createPlanner from '../site/talents.js';
import forge from '../site/forge.js';
import defense from '../site/forge-defense.js';
import sets from '../site/set-bonus.js';
import strategy from '../site/strategy.js';
import {combatData} from '../tools/build.mjs';
import {snapshot} from '../tools/compare-updates.mjs';
import {check,stamp,delta} from '../tools/editions.mjs';
const site=new URL('../site/',import.meta.url);
const current=snapshot(fileURLToPath(site)),rules=combatData(current.world);
const archive=JSON.parse(readFileSync(new URL('editions.json',site)));
const db=current.skills,card=id=>({card:current.world.cards.find(r=>r.id===id),copies:1,index:0});
const close=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b);
const base={mode:'normal',area:true,skill:'test',seconds:30,cycle:60,cast:0,delay:0,interval:0,count:1,
  crit:1,castChance:0,roleCrit:1,mult:1.6,normal:5000,critical:10000,ifrit:0,sealed:0,stomp:-1,hp:0,dot:0};
const run=(p={},r=rules)=>battle.simulate({...base,...p},r,model);
const slot=(skill,opts={})=>({...base,...battle.deck([],rules),skill,cd:60,normal:100,critical:160,crit:0,roleCrit:0,...opts});
const lineup=(...skills)=>battle.lineup(skills,rules,model);
function contextual(id,params={},talents={}){
  const s=db.skills.find(row=>row.id===id),c=db.jobs.find(row=>row.id===s.job);
  const t={learned:true,...talents},stat={derive:false,crit:0,repeat:0,fieldEstimate:true,...params};
  const item={s,c,t,stat,result:model.project(s,stat,t)};
  const long=projection.predict(item),status=model.status(item);
  return {item,long,status,p:battle.inputs({item,long,x:long,status},rules,'normal')};
}
test('40 職的 196 招直擊或指定情境均可接入組合並逐時結算',()=>{
  const ids=db.skills.filter(model.direct);
  assert.equal(ids.length,196);
  assert.equal(new Set(ids.map(s=>s.job)).size,40);
  for(const s of ids){
    const {p,long}=contextual(s.id,{incoming:1});
    assert.ok(long?.dps>0,s.id);
    const result=lineup(p);
    assert.ok(result?.dps.every(n=>Number.isFinite(n)&&n>=0)&&result.dps[3]>0,s.id);
    close(result.totals[3],result.damage);
    if(!s.model&&s.id!=='signum_crucis')assert.equal(long.gain,null);
  }
});
test('聖樹只結算時間內的跳數，領域延長依現職，射程與當前 HP 條件獨立',()=>{
  const {p,long,item}=contextual('epiclesis');
  assert.equal(long.count,16);
  assert.equal(p.pattern.times[0],250);
  close(lineup(p).totals[0],9*p.normal);
  close(projection.singleCast(item,{enemyId:'osiris'}).normalHit,p.normal*2);
  for(const [job,mode,n] of [['sage','stage',24],['sage','raid',16],['sorcerer','stage',16]]){
    assert.equal(contextual('volcano',{jobBoost:model.jobBoost(db,job,'volcano',{mode})}).long.count,n);
  }
  close(contextual('dragon_breath',{hpRatio:100}).long.hit,1.3*contextual('dragon_breath',{hpRatio:0}).long.hit);
  close(contextual('charge_attack',{distance:100}).long.hit,2*contextual('charge_attack').long.hit);
  assert.equal(contextual('soul_explosion',{souls:10}).p.pattern.scale,442/133);
  assert.deepEqual(contextual('bowling_bash').p.pattern.times,[0,100]);
  assert.equal(contextual('warg_strike').long.count,2);
  assert.equal(contextual('blitz_beat',{}, {deadlyDive:true}).p.pattern.scale,4.5);
  assert.equal(contextual('claymore_trap',{}, {rearm:true,extraUnits:1}).long.count,6);
  const kick=contextual('flash_kick').long;
  close(kick.full,kick.hit*(308+3*78)/308);
});
test('反擊未指定受擊間隔時不列常駐 DPS，反擊時間對齊受擊且不額外雙重',()=>{
  assert.equal(contextual('auto_counter').long,null);
  const {long,p}=contextual('auto_counter',{incoming:2,repeat:100});
  assert.equal(long.cycle,6);assert.equal(p.castChance,0);
  close(lineup(p).totals[1],2*p.normal);
  assert.equal(contextual('counter_kick',{incoming:10}).p.castChance,0);
});
test('不同來源的標記與詛咒分別檢查，傷害在實際命中時計入',()=>{
  const marked=slot('crimson_marker',{mark:15,markTime:10000});
  const soul=slot('soul_curse',{mark:15,markTime:6000});
  const damage=(a,b)=>lineup(a,slot(b,{delay:500})).rows.find(r=>r.id===b).damage[0];
  close(damage(marked,'dragon_tail'),115/.6);
  close(damage(marked,'hammer_of_god'),115*1.5);
  close(damage(marked,'curse_explosion'),115);
  close(damage(soul,'curse_explosion'),115*1.6);
  close(damage(soul,'espa'),115*1.3);
});
test('自動念咒只吃普攻，魅影同時兩擊僅能成功一次，延遲追擊不回頭觸發卡片',()=>{
  const spell=id=>slot(id,{proc:contextual(id).status.proc,normal:0});
  const a=spell('auto_shadow_spell'),b=spell('hindsight');
  const pair=slot('sample',{count:2});
  close(lineup(a,pair).sources.spell,a.proc.raw*.36);
  close(lineup(b,pair).sources.spell,0);
  close(lineup({...b,staff:{first:450,interval:61000,damage:100}}).sources.spell,b.proc.raw*.45);
  const late=lineup(a,slot('late',{delay:4550}));
  close(late.totals[0],100);close(late.totals[1],100+.2*a.proc.raw);
  assert.equal(late.events.hits,1);
});
test('超級初學者僅依已編入的不同職系加成，不重複計算相同來源',()=>{
  const pick=(skill,origin)=>slot(skill,{origin,novice:99,kinds:1});
  const a=pick('firebolt','mage'),b=pick('coldbolt','mage'),c=pick('bash','swordsman');
  close(lineup(a,b).totals[0],200);
  close(lineup(a,b,c).totals[0],300*1.10/1.05);
  close(model.noviceFactor(1,0),.7);close(model.noviceFactor(99,0),3.14);
});
test('六招共用同一條時間軸，開場起算至各時間點前，拒絕重複、第七招與無效週期',()=>{
  const slots=Array.from({length:6},(_,i)=>slot('skill'+i,{cycle:6}));
  const x=lineup(...slots);
  assert.deepEqual(x.horizons,[5,10,30,60]);
  assert.deepEqual(x.totals,[600,1200,3000,6000]);
  assert.deepEqual(x.dps,[120,120,100,100]);
  assert.equal(x.events.hits,60);
  assert.deepEqual(lineup(slot('late',{delay:4600})).totals,[0,100,100,100]);
  assert.equal(lineup(...slots,slot('extra')),null);
  assert.equal(lineup(slots[0],slots[0]),null);
  assert.equal(lineup(slot('invalid',{cycle:0})),null);
  assert.equal(lineup(),null);
});
test('跨技能第八擊由讚頌觸發改⁵猛瑪，法老和踐踏分開入帳，沒有卡片連鎖',()=>{
  const cards=battle.deck([{...card(4462),index:5},card(4148)],rules);
  const a=slot('first',{...cards,count:7}),b=slot('adoramus',{...cards,normal:250});
  assert.equal(lineup(a).events.stomps,0);
  assert.equal(lineup(b).events.stomps,0);
  const x=lineup(b,a);
  assert.equal(x.events.stomps,1);
  assert.equal(x.events.explosions,1);
  assert.equal(x.events.hits,8);
  assert.equal(x.rows.find(r=>r.key==='stomp').id,'adoramus');
  assert.equal(x.rows.find(r=>r.key==='pharaoh').id,'first');
  assert.equal(x.sources.direct,950);
  assert.equal(x.totals[0],x.damage);
  const delayed=lineup(a,{...b,cast:5});
  assert.deepEqual(delayed.triggers.map(t=>t.stomp),[0,1,1,1]);
  assert.deepEqual(delayed.triggers.map(t=>t.pharaoh),[1,1,1,1]);
});
test('實際 HP 等加成優先於卡片與裝備估算，猛瑪機制仍在',()=>{
  const s=db.skills.find(s=>s.id==='adoramus'),t={learned:true},stat={actual:{hp:0,flee:5,armor:20,dot:10}};
  const item={s,c:db.jobs.find(c=>c.id===s.job),t,stat,result:model.project(s,stat,t),setup:{plan:{applied:[card(4462)]}}};
  const long=projection.predict(item);
  const p=battle.inputs({item,long,x:long},rules,'normal',{gearHP:20,hp:5,gearArmor:3,flee:24,dot:7});
  assert.equal(p.hp,0);assert.equal(p.flee,5);assert.equal(p.armor,20);assert.equal(p.dot,10);
  assert.ok(lineup(p).sources.stomp>0);
});
test('六招插卡依實際結算時點拆分雙伊夫、法杖、流血、中毒，總計與共用模擬一致',()=>{
  const extra={ifrit:5,sealed:5,crit:1,roleCrit:1,bleed:.3,staff:{first:1000,interval:2000,damage:200}};
  const a=slot('a',{...extra,count:2,interval:500,poison:{raw:100,bonus:0,life:3}});
  const b=slot('b',{...extra,critical:300,delay:500});
  const x=lineup(a,b);
  for(const k of ['direct','bleed','burn','ignite','pillar','staff','poison'])assert.ok(x.rows.some(r=>r.key===k&&r.damage[0]>0),k);
  assert.equal(x.rows.find(r=>r.key==='staff').id,'atk_rod');
  assert.equal(x.events.staffHits,30);
  assert.ok(x.rows.find(r=>r.key==='burn').damage[0]<x.rows.find(r=>r.key==='burn').damage[2]);
  close(x.totals[3],x.damage);
  x.horizons.forEach((t,i)=>close(x.dps[i]*t,x.rows.reduce((s,r)=>s+r.damage[i],0)));
});
test('迴旋與撕裂選入組合才連動，雙重、暴擊及額外招式維持獨立週期',()=>{
  const cutter=slot('rolling_cutter',{cd:2,cycle:2,count:3,castChance:1});
  const tear=slot('cross_ripper_slasher',{cd:4,cycle:4});
  const solo=lineup(tear),pair=lineup(cutter,tear),three=lineup(cutter,tear,slot('c',{crit:.5,cycle:3,castChance:.5}));
  assert.ok(pair.sources.direct>solo.sources.direct+lineup(cutter).sources.direct);
  assert.ok(pair.events.spent>0);
  assert.equal(pair.events.spent,three.events.spent);
  assert.equal(three.rows.length,3);
  assert.ok(three.trials>1);
  for(const row of pair.rows)close(three.rows.find(r=>r.id===row.id).damage[3],row.damage[3]);
  close(three.totals[3],three.damage);
});
test('毒區沿用逐幀結算，塗毒按物理命中施加，不增加猛瑪計數',()=>{
  const poison={zone:true,cd:7,first:0,applications:12,life:3,raw:35,bonus:.4,repeat:1};
  const zone=slot('poison_smoke',{poison,castChance:1,normal:0,critical:0,cd:7,cycle:7,stomp:5});
  const buff=slot('enchant_poison',{poison:{...poison,zone:false,buff:true,duration:12},normal:0,critical:0});
  const a=lineup(zone);
  assert.equal(a.events.hits,0);
  assert.equal(a.events.stomps,0);
  assert.equal(a.damage,battle.poisonWindow(poison,60).damage);
  const physical=slot('melee',{count:7,physical:true,stomp:5});
  const b=lineup(zone,buff,physical);
  assert.equal(b.events.stomps,0);
  assert.ok(b.sources.poison>a.damage);
  assert.equal(lineup(zone,buff,{...physical,physical:false}).sources.poison,a.damage);
});
test('修煉場最後五秒 DPS 僅取視窗內的命中，最高單下傷害按每場各取一次後平均',()=>{
  const direct={ifrit:-1,sealed:-1};
  const steady=run({...direct,cycle:2});
  assert.equal(steady.events.hits,15);
  assert.equal(steady.lastFiveDps,4000); // Only t=26 and t=28.
  assert.equal(steady.peakHit,10000);
  const once=run({...direct,crit:.5,cycle:60});
  assert.ok(once.trials>1&&once.peakHit>5000&&once.peakHit<10000);
  assert.equal(once.peakHit,once.damage);
  assert.equal(once.lastFiveDps,0);
});
test('套裝推薦限合格地獄 V 來源，不以同外觀、非 T10 或無關裝備計件',()=>{
  const set={hell:true,min:10,pieces:[[5227],[15008]]};
  for(const hellSource of [undefined,'drop','exchange'])assert.ok(strategy.qualifiesForSet(set,{id:5227,tier:10,hellSource}));
  for(const piece of [{id:5227,tier:10,hellSource:'other'},{id:5227,tier:11},{id:999,tier:10}])
    assert.equal(strategy.qualifiesForSet(set,piece),false);
  assert.equal(strategy.qualifiesForSet({min:11,pieces:[[123]]},{id:123,tier:12}),false);
});
test('副本卡 DPS 差異還原前次卡等並沿用當下配裝，單卡與整批切換不更動其他卡',()=>{
  const a={id:4601,copies:3,grade:'地獄Ⅳ'},b={id:4143,copies:1,grade:'改⁵'},other={id:4462,copies:1,grade:'改⁵'};
  const single=strategy.changeRaid([a,b],a.id,'副本');
  assert.deepEqual(single.after,[{...a,grade:'副本'}]);
  assert.equal(strategy.changeRaid([a,b],a.id,a.grade),null);
  const batch=strategy.changeRaid([a,b],0,'地獄Ⅴ');
  const current={cards:{picks:[...structuredClone(batch.after),other]},gear:[{id:1624}]};
  assert.deepEqual(strategy.priorDeck(current,batch),{cards:{picks:[a,b,other]},gear:[{id:1624}]});
  assert.equal(current.cards.picks[0].grade,'地獄Ⅴ');
  current.cards.picks[1].copies=2;
  assert.equal(strategy.priorDeck(current,batch),null);
});
test('職業選卡的實戰複核名單保留觸發卡及對應的 HP、持續傷害、閃避候選',()=>{
  const direct=Array.from({length:16},(_,i)=>({value:300-i}));
  const hp={value:2,hp:42},dot={value:3,dot:20},flee={value:4,flee:18},proc={value:1,card:{id:4462},trigger:true};
  const list=direct.concat(hp,dot,flee,proc);
  assert.deepEqual(strategy.finalists(list,null),direct.slice(0,12));
  const rows=strategy.finalists(list,{stomp:0,ifrit:5,gemini:1});
  for(const item of [hp,dot,flee,proc])assert.ok(rows.includes(item));
  assert.deepEqual(strategy.sourceDelta({direct:90,stomp:20},{direct:85,stomp:38},30),{key:'stomp',dps:.6});
  assert.equal(strategy.sourceDelta({direct:1},{direct:1},30),undefined);
});
test('法杖依魔攻轉換與職業計算，獨立套用遠征階段，排除讚頌專屬的急速、增傷與雙重',()=>{
  const c=db.jobs.find(j=>j.id==='arch_bishop'),matk=350;
  const item={stat:{matk,stage:3,bonus:134,haste:10,repeat:12,crit:30,critical:180},
    c,t:{learned:true,echo:1,cd:.18,dmg:1.34,critical:.3}};
  const s={item,opts:{boss:true,raid:true,affinity:1.6,lane:1.3},context:{stageId:'raid_r3'},phase:'base'};
  const project=t=>projection.staffAttack(s,{learned:true,...t},model,raid,db.elements);
  const a=project();
  const first=model.attackPower(matk,1),jump=model.attackPower(matk,3)/first;
  close(a.damage,12*first**.65*jump*c.raid*.15);
  close(a.critical,a.damage*1.8);
  close(a.interval,850/1.1);
  close(a.repeat,.12);close(a.crit,.30);
  assert.equal(project({infused:true}),null);
  item.stat.general=10;
  close(project().damage,a.damage*1.1);
  s.context.stageId='raid_r5';s.phase='yellow';
  close(project().damage,a.damage*1.1*.1/.15);
  s.phase='blue';close(project().damage,a.damage*1.1/.15);
  item.stat.repeat=100;close(project().repeat,1);
});
test('法杖與技能同毫秒各算一次，法杖第八擊、零傷、雙重及戰鬥結束邊界',()=>{
  const staff={first:0,interval:30000,damage:100};
  const p={staff,ifrit:-1,sealed:-1,crit:0,normal:1000,count:7,stomp:5,hp:42};
  const x=run(p);
  assert.deepEqual([x.events.hits,x.events.staffHits,x.events.stomps],[7,1,1]);
  assert.equal(x.sources.stomp,Math.round(973*3.979*(1+.42*.9948)));
  assert.equal(x.sources.direct,7000);assert.equal(x.sources.staff,100);
  assert.equal(x.bins[0].staff,100);
  assert.equal(run({...p,staff:{...staff,damage:0}}).events.stomps,0);
  assert.equal(run({...p,staff:{...staff,first:30000}}).events.staffHits,0);
  const repeat=run({...p,staff:{...staff,repeat:1,first:29800}});
  assert.equal(repeat.events.staffHits,1);
  assert.equal(run({...p,staff:{...staff,repeat:1,first:29799}}).events.staffHits,2);
  for(const invalid of [{first:-1},{damage:-1},{damage:Infinity},{crit:1},{repeat:2},{interval:0},{interval:1e-12}])
    assert.equal(run({...p,staff:{...staff,...invalid}}),null);
});
test('法杖不刷新讚頌烙印，不改技能亂數，普攻爆擊能點火但不引爆範圍火柱',()=>{
  const staff={first:1800,interval:2000,damage:500,crit:1,critical:1000,repeat:.41};
  const p={skill:'adoramus',cycle:6,count:4,mark:15,crit:.38,castChance:.5,stomp:5,hp:42};
  const plain=run(p),mixed=run({...p,staff});
  for(const k of ['hits','crits','casts','repeat','pillars'])close(mixed.events[k],plain.events[k]);
  for(const k of ['direct','pillar'])close(mixed.sources[k],plain.sources[k]);
  close(mixed.events.staffHits,mixed.events.staffCrits);
  assert.ok(mixed.sources.burn>plain.sources.burn);
  const only=run({normal:0,crit:0,critical:0,staff});
  assert.equal(only.sources.pillar,0);assert.ok(only.sources.burn>0);
  assert.equal(only.unspent,0);
  close(mixed.bins.reduce((sum,b)=>sum+b.staff,0),mixed.sources.staff);
});
test('最大 HP 平衡點依踐踏占比、卡等和既有加成變動，零傷與負加成不假設有收益',()=>{
  const p={ifrit:-1,sealed:-1,count:8,stomp:5,hp:42};
  const x=run(p),hp=battle.hpTradeoff(p,x);
  close(hp.stompPct,100*.9948*10/(100+.9948*42));
  close(hp.totalPct,hp.stompPct*x.sources.stomp/x.damage);
  close(hp.dps,run({...p,hp:52}).dps,.04);
  close(battle.hpToMatch(p,x,hp.dps),10);
  const more={...p,hp:300};
  assert.ok(battle.hpTradeoff(more,run(more)).totalPct<hp.totalPct);
  const loss={...p,hp:-15},y=run(loss);
  assert.equal(battle.hpTradeoff(loss,y,10).totalPct,0);
  close(battle.hpToMatch(loss,y,battle.hpTradeoff(loss,y,25).dps),25);
  assert.equal(battle.hpTradeoff({...p,stomp:-1},x),null);
  assert.equal(battle.hpToMatch(p,run({...p,count:7}),x.dps),null);
  assert.equal(battle.hpTradeoff(p,run({...p,critical:0})),null);
});
test('單一範圍爆擊與雙伊夫範例完全一致，單體、世界王、未爆擊各自分開',()=>{
  const x=run();
  assert.equal(x.sources.direct,10000);assert.equal(x.sources.pillar,9272);
  close(x.sources.burn,7195.5);close(x.damage,26467.5);close(x.dps,x.damage/30);
  close(run({sealed:-1}).sources.burn,2341.2);
  close(run({ifrit:-1}).sources.burn,2318);
  close(run({area:false}).sources.burn,4877.5);
  assert.equal(run({area:false}).events.pillars,0);
  assert.equal(run({crit:0}).damage,5000);
  close(run({mode:'worldBoss'}).damage,22500);
  close(run({burnCrit:true}).sources.burn,7195.5*1.6);
  close(run({dot:10}).sources.burn,7195.5*1.1);
  close(run({critical:11000}).damage-x.damage,2646.55);
});
test('戰鬥結束只認已結算跳傷，計時不把下一次循環算進來',()=>{
  const x=run({delay:29500});
  close(x.sources.burn,7195.5/20);close(x.unpaid,7195.5*19/20);
  close(run({delay:29999}).unpaid,7195.5);
  assert.equal(run({cycle:30}).events.casts,1);
  assert.equal(run({cycle:5,cast:1,count:2,interval:500}).events.hits,12);
  const y=run({count:4,interval:200});
  close(y.bins.reduce((a,b)=>a+Object.values(b).reduce((a,b)=>a+b),0),y.damage);
});
test('火柱 0.3 秒冷卻、累積失效、暴擊追加與不同模式',()=>{
  const {burn}=battle.effects(rules,model);
  const fired=burn({damage:10000,rate:100,ifrit:0,sealed:0,event:1,bank:10000});
  const x=run({count:3,interval:150});
  assert.equal(x.events.pillars,2);
  assert.equal(x.sources.pillar,9272+fired.pillar);
  close(x.sources.burn,3*4877.5+2318+fired.fire);
  assert.equal(run({count:2,interval:299}).events.pillars,1);
  assert.equal(run({count:2,interval:300}).events.pillars,2);
  assert.equal(run({count:2,interval:200,delay:29600}).unspent,10000);
  assert.equal(run({count:2,interval:200}).unspent,0);
  assert.equal(run({count:3,interval:150,mode:'worldBoss'}).sources.pillar,16000);
  for(const mode of ['pvp','battlefield'])close(run({mode}).damage,22500);
});
test('讚頌同一輪與追加輪跨八擊觸發，額外傷害不重複觸發，傷害標記續接',()=>{
  const p={skill:'adoramus',stomp:0,hp:40,count:4};
  assert.equal(run(p).events.stomps,0);
  const twice=run({...p,castChance:1});
  assert.equal(twice.events.stomps,1);assert.equal(twice.events.hits,8);
  assert.equal(twice.sources.stomp,Math.round(10000*3.266*(1+.4*.8165)));
  assert.equal(run({...p,castChance:1,mode:'worldBoss'}).sources.stomp,Math.round(5000*3.266*(1+.4*.8165)));
  assert.equal(run({...p,cycle:10,count:6,castChance:1}).events.stomps,4);
  assert.equal(run({...p,mark:15,cycle:10}).sources.direct,3*(10000+3*11500));
  assert.equal(run({...p,normal:0,crit:0,cycle:1}).events.stomps,0);
});
test('同一組參數使用相同樣本，取樣範圍與上限有效',()=>{
  const p={cycle:2.5,crit:.4,castChance:.3,count:5,seconds:180};
  const x=run(p);assert.deepEqual(x,run(p));assert.equal(x.trials,160);
  assert.ok(x.low<x.damage&&x.high>x.damage);
  assert.equal(run({count:0}),null);assert.equal(run({cycle:0}),null);
  assert.equal(run({cycle:.01,count:200}),null);assert.equal(run({seconds:120}),null);
});
test('卡片 HP 正負值、追加傷害、裝備及區域套裝條件，只有百分比換算踐踏',()=>{
  const deck=battle.deck([card(4462),card(4276),card(4169),card(4438),{...card(4430),copies:2}],rules);
  assert.equal(deck.hp,10);assert.equal(deck.dot,12);assert.equal(deck.burnCrit,true);
  assert.equal(deck.duplicates.length,1);
  const part={entries:[{item:{id:22847,slot:'頭飾（上）'}},{item:{id:2311,slot:'盔甲'}}],
    sets:[{tiers:[{effect:'最大 HP +7%',active:true},{effect:'最大 HP +5%',active:false}]}]};
  const s=current.world.sets.find(s=>s.id==='S14');
  const setup=mode=>({parts:part,set:sets.evaluate([s],s.cards.map(card),{regionName:'聖骸遺跡',mode})});
  assert.equal(battle.equipmentHP(setup('normal'),defense),25);
  assert.equal(battle.equipmentHP(setup('worldBoss'),defense),15);
});
test('插卡 HP 明細按卡等、持武、職業線與有效套裝加總，實填 0 仍優先',()=>{
  const planner=createPlanner(current.talents,db.jobs,db.version);
  const plans=planner.readPlans({swordsman:{branch:2,points:{'2:hard_skin':5}}});
  const t=planner.effects(plans,'royal_guard',{id:'bash'});
  assert.equal(t.hpPct,15);
  assert.deepEqual(t.hpNodes,[{name:'硬皮',points:5,value:15}]);
  assert.equal(planner.effects(plans,'arch_bishop',{id:'heal'}).hpPct,undefined);
  const lines=[],applied=[{...card(4462),index:5,factor:1.3},{...card(4143),index:5},card(4169)];
  const cards=battle.deck(applied,rules,'normal',lines);
  close(cards.hp,54.6+17.5-2);
  const parts={entries:[{item:{id:22847,slot:'頭飾（上）'}},{item:{id:2311,slot:'盔甲'}}],
    sets:[{tiers:[{effect:'最大 HP +7%',active:true}]},{hell:true,stats:{hpPct:3}}]};
  const region=current.world.sets.find(s=>s.id==='S14'),mad=current.world.sets.find(s=>s.id==='S8');
  const set=sets.evaluate([region,mad],[...region.cards,...mad.cards].map(card),{regionName:'聖骸遺跡'});
  const gearHP=battle.equipmentHP({parts,set},defense,null,'normal',lines);
  const subtotal=key=>lines.reduce((sum,r)=>sum+(r.source===key?r.value:0),0);
  close(subtotal('cards'),cards.hp);
  assert.equal(subtotal('gear'),8);
  assert.equal(subtotal('sets'),7+3+10-15);
  assert.equal(gearHP,13);
  const settings={gearHP,hp:2};
  const totals=battle.hpTotals({t},cards,settings);
  close(totals.estimate,100.1);
  close(totals.used,totals.estimate);
  assert.equal(battle.hpTotals({t,stat:{actual:{hp:0}}},cards,settings).used,0);
});
test('踐踏與鐵血預覽共用實戰係數，顯示負值、門檻及不同卡等的增幅',()=>{
  const picks=[{...card(4462),index:5},{...card(4700),index:5},card(4700)];
  const deck=battle.deck(picks,rules);
  const fx=hp=>battle.hpEffects(deck,hp,'normal');
  assert.equal(fx(-2).needed,12);
  assert.equal(fx(-2).stompGain,0);
  assert.equal(fx(9.999).stacks,0);
  assert.equal(fx(10).stacks,1);
  assert.equal(fx(10).needed,10);
  close(fx(87.1).hpDamage,1.72);
  close(fx(87.1).stompFactor,3.979*(1+.871*.9948));
  const next=battle.deck([...picks,{...card(4462),index:7}],rules);
  close(battle.hpEffects(next,100,'worldBoss').stompFactor,13.5286*4.3823/2);
  close(battle.hpEffects(next,100,'worldBoss').hpDamage,1.9);
  close(battle.hpEffects(next,100,'pvp').hpDamage,1.45);
  const bear=battle.deck([...picks,{...card(4074),index:5}],rules);
  close(battle.hpEffects(bear,100,'normal').stompFactor,5.2038*2.301);
  const result=run({...deck,normal:100,critical:100,crit:0,count:8,hp:87.1});
  assert.equal(result.events.stomps,1);
  close(result.sources.direct,8*172);
  close(result.sources.stomp,Math.round(172*fx(87.1).stompFactor));
});
test('逐職業遍歷直擊技能，與技能面板完全相同，排除未學習、無法建模的技能',()=>{
  let tested=0;
  for(const s of db.skills){
    const c=db.jobs.find(x=>x.id===s.job);
    const stat={crit:0,repeat:0,derive:false,haste:0};
    const t={learned:true},result=model.project(s,stat,t);
    const item={s,c,t,result,stat};
    const long=projection.predict(item,{boss:false});
    if(!long)continue;
    const plan={item,x:long,long};
    const p=battle.inputs(plan,rules,'normal',{seconds:30});
    const x=battle.simulate(p,rules,model);
    assert.ok(x&&x.damage>=0,s.id);
    // 暗黑之爪每爪刷新 6 秒，基礎冷卻 5.23 秒，只有第一爪打在未標記目標上。
    let weight=s.id==='dark_claw'?1+(x.events.hits-1)*1.2:x.events.hits;
    if(p.mark&&s.id!=='dark_claw'||p.pattern?.weights){
      weight=0;
      let last=-Infinity;
      const hits=[];
      for(let at=p.cast*1000;at<30000;at+=p.cycle*1000)
        for(const [j,delay] of (p.pattern?.times||[0]).entries())
          if(Math.round(at+delay)<30000)hits.push([Math.round(at+delay),p.pattern?.weights?.[j]??1]);
      for(const [at,k] of hits.sort((a,b)=>a[0]-b[0])){
        weight+=k*(at-last<p.markTime?1+p.mark/100:1);last=at;
      }
    }
    close(x.damage,weight*long.normalHit);
    t.learned=false;assert.equal(battle.inputs(plan,rules,'normal'),null);tested++;
  }
  assert.ok(tested>100);
});
test('實際左右線帶入段數、烙印與雙重，估計八擊次數',()=>{
  const planner=createPlanner(current.talents,db.jobs,db.version);
  const plans=planner.readPlans({arch_bishop:{branch:0,points:{'0:s1':1}}});
  const s=db.skills.find(x=>x.id==='adoramus'),c=db.jobs.find(j=>j.id===s.job);
  const alternatives=planner.alternatives(plans,s.job,s);
  const results=alternatives.map(({t})=>{
    const stat={crit:0,repeat:0,haste:0,derive:false},result=model.project(s,stat,t);
    const item={s,c,t,stat,result,setup:{plan:{applied:[card(4462)]}}},long=projection.predict(item,{boss:false});
    const p=battle.inputs({item,x:long,long},rules,'normal',{mark:t.mark});
    return [p,battle.simulate(p,rules,model)];
  });
  const [[left,x],[right,y]]=results;
  assert.equal(left.castChance,1);assert.equal(left.count,6);
  assert.equal(right.mark,15);
  for(const m of [x,y])assert.equal(m.events.stomps,Math.floor(m.events.hits/8));
  assert.ok(x.dps>y.dps);
});
test('HP 比較圖的拖曳端點、刻度、手填上限與固定增傷的平衡點',()=>{
  assert.equal(strategy.pickPoint(-.01,50),0);
  assert.equal(strategy.pickPoint(1.2,50),50);
  assert.equal(strategy.pickPoint(.473,50),23.7);
  assert.equal(strategy.pickPoint(.473,500),237);
  assert.equal(strategy.plotLimit(50,0,null),50);
  assert.equal(strategy.plotLimit(50,301,null),500);
  assert.equal(strategy.plotLimit(300,25,102),300);
  assert.equal(strategy.plotLimit(50,1,120000),100000);
  const p={ifrit:-1,sealed:-1,stomp:5,hp:54.6,count:8};
  const x=run(p),target=x.dps*1.3;
  const equal=battle.hpToMatch(p,x,target);
  const max=strategy.plotLimit(50,10,equal);
  assert.ok(max>=equal&&max>50);
  close(battle.hpTradeoff(p,x,equal).dps,target);
  assert.ok(battle.hpTradeoff(p,x,equal-1).dps<target);
  assert.ok(battle.hpTradeoff(p,x,equal+1).dps>target);
});
test('投資排序重算相乘加成，受預算、零成本及目標上限約束',()=>{
  const offers=[{id:'a',cost:4,m:1.5},{id:'b',cost:4,m:1.5},{id:'c',cost:7,m:2.1},{id:'d',cost:0,m:20}];
  const score=list=>list.reduce((a,b)=>a*b.m,100);
  const x=strategy.portfolios(offers,8,score);
  assert.equal(x.cost,8);assert.equal(x.score,225);assert.equal(x.order.length,2);
  assert.equal(strategy.portfolios(offers,0,score).score,100);
  assert.equal(strategy.needed(x=>100+x*x,109),3);
  assert.equal(strategy.needed(x=>100+x*x,99),0);
  assert.equal(strategy.needed(x=>100,109),null);
});
test('逐級成功率與費用分布，包含低預算、免費、已達標和不完整的自訂表',()=>{
  const prices=db.elements.forge.levels;
  const d=forge.distribution(0,10,prices,10000000);
  assert.equal(d.attempts.median,18);assert.equal(d.attempts.p95,29);
  close(d.kafra.chance,.28079320078);assert.equal(d.kafra.p90,20400000);
  assert.equal(d.kafra.levels.findLastIndex(n=>n>=.8),8);
  close(forge.distribution(9,10,prices,2400000).kafra.chance,1-.75**2);
  assert.equal(forge.distribution(9,10,prices,1199999).kafra.chance,0);
  assert.equal(forge.distribution(1,1,{},0).kafra.chance,1);
  assert.equal(forge.distribution(0,1,{1:{rate:20,stones:0,kafra:0}},0).kafra.chance,1);
  assert.equal(forge.distribution(0,1,{},0),null);
  assert.equal(forge.distribution(0,1,{1:{rate:.00001,stones:1,kafra:1}}).kafra,null);
});
test('版本資料與圖鑑一致，歷史係數確實影響同一條件實戰',()=>{
  assert.ok(check(archive,current));
  assert.equal(archive.versions.at(-1).version,current.world.version);
  const older=archive.versions.find(x=>x.version==='0.29.0');
  close(run({},{...rules,...older.fire}).damage,22500);
  assert.ok(archive.versions.find(x=>x.version==='0.31.1').changes.find(x=>x.id==='4487').sets.includes('焰王'));
  const alt=structuredClone(current);alt.skills.skills[0].cd++;
  assert.equal(check(archive,alt),false);
  const changes=delta(current,alt);
  assert.equal(changes.length,1);assert.ok(changes[0].jobs.includes('swordsman'));
  assert.deepEqual(changes[0].labels,['數值提升']);
});
test('變動的規則只讓相關迷思顯示待重新核對',()=>{
  const html=readFileSync(new URL('myths.html',site),'utf8');
  assert.equal(stamp(html,current,archive.review),html);
  const next=structuredClone(current);
  next.world.levels.rows[4430].effect[1][0]++;
  const result=stamp(html,next,archive.review);
  assert.match(result,/待重新核對/);
  assert.equal(result.match(/待重新核對/g)?.length,8);
  for(const id of ['burn','world','gemini','arch_bishop','royal_guard','warlock','sorcerer','guillotine_cross'])assert.match(result.split('data-myth="'+id+'"')[1].split('</section>')[0],/待重新核對/);
  const bloodStatus=page=>page.split('data-myth="blood"')[1].split('</section>')[0];
  assert.doesNotMatch(bloodStatus(result),/待重新核對/);
  const changedFlow=structuredClone(current);
  changedFlow.world.card035[4705].values[5].per+=0.001;
  assert.match(bloodStatus(stamp(html,changedFlow,archive.review)),/待重新核對/);
  const changedIron=structuredClone(current);
  changedIron.world.card035[4700].values[5].per+=0.001;
  const ironPage=stamp(html,changedIron,archive.review);
  assert.match(ironPage.split('data-myth="iron"')[1].split('</section>')[0],/待重新核對/);
  assert.doesNotMatch(bloodStatus(ironPage),/待重新核對/);
  const mageOnly=structuredClone(current);
  mageOnly.skills.skills.find(x=>x.id==='firebolt').value++;
  const page=stamp(html,mageOnly,archive.review);
  assert.match(page.split('data-myth="firebolt"')[1].split('</section>')[0],/待重新核對/);
  assert.doesNotMatch(page.split('data-myth="skill"')[1].split('</section>')[0],/待重新核對/);
  assert.ok(page.split('data-myth="forge"')[1].split('</section>')[0].includes('V'+current.world.version+' · 已核對規則'));
});

test('猛瑪、讚頌與光耀之堂異動會提示雙子星複製及對應技能範例重核',()=>{
  const html=readFileSync(new URL('myths.html',site),'utf8');
  for(const id of ['4462','adoramus','sanctuary']){
    const next=structuredClone(current);
    if(id==='4462')next.world.levels.rows[4462].effect[1][5]++;
    else next.skills.skills.find(s=>s.id===id).value++;
    const page=stamp(html,next,archive.review);
    const pending=topic=>page.split('data-myth="'+topic+'"')[1].split('</section>')[0].includes('待重新核對');
    assert.ok(pending('mammoth'),id);
    assert.ok(pending('gemini'),id);
    assert.equal(pending('skill'),id!=='sanctuary',id);
    assert.equal(pending('firebolt'),false,id);
  }
});

test('收藏只提示該卡和所屬套裝的未讀版本，已讀後不重複提示',async()=>{
  const {default:guide}=await import('../site/guide.js');
  const first=archive.versions.find(x=>x.version==='0.29.0').hash;
  const rows=guide.alerts(archive,[4487],first);
  assert.ok(rows.some(x=>x.row.id==='4487'&&x.version==='V0.31.1'));
  assert.ok(rows.every(x=>x.row.id==='4487'||x.row.cards?.includes(4487)));
  assert.equal(guide.alerts(archive,[4487],archive.versions.at(-1).hash).length,0);
});

test('遠征強化依實際天賦計算每輪段數、同池傷害、急速及跨時段觸發',()=>{
 const expedition={job:'arch_bishop',amount:10,damage:40,haste:12};
 const t={hits:2,echo:1,dmg:.2};
 const original=contextual('adoramus',{},t),picked=contextual('adoramus',{expedition,repeat:100},t);
 assert.equal(original.long.count,6);
 assert.equal(picked.long.count,16);
 close(picked.long.hit/original.long.hit,1.6/1.2);
 close(picked.long.cycle,9/1.12);
 close(picked.long.dps,picked.long.hit*32/picked.long.cycle);
 const cards=battle.deck([{...card(4462),index:5},card(4148)],rules);
 const r=lineup({...picked.p,...cards});
 assert.equal(r.triggers[0].direct,32);
 assert.equal(r.triggers[0].stomp,4);
 assert.equal(r.triggers[0].pharaoh,6);
 assert.equal(r.events.hits,r.triggers.at(-1).direct);
 for(const [i,c] of r.triggers.entries()){
   assert.equal(c.stomp,Math.floor(c.direct/8));
   close(r.dps[i],r.totals[i]/r.horizons[i]);
 }
 assert.ok(r.triggers[1].direct<64);
 assert.ok(r.rows.find(x=>x.key==='stomp').damage[0]>0);
});
test('遠征數量牌區分脈衝、發數、單位與目標，僅計一次雙重施放',()=>{
 const q=(id,t={},job,amount=10)=>contextual(id,{expedition:{job,amount},repeat:100},t);
 const cut=q('rolling_cutter',{hits:2,echo:1});
 assert.equal(cut.long.count,13);
 close(cut.long.cast,26*cut.long.hit);
 assert.equal(q('cross_ripper_slasher').long.count,1);
 assert.equal(q('judex').long.count,3);
 assert.equal(q('sonic_blow').long.count,8);
 assert.equal(q('round_trip').long.count,44);
 assert.equal(q('arrow_repel').long.count,4);
 assert.equal(q('sword_dance',{},'super_novice').long.count,3);
 assert.equal(q('claymore_trap',{bigTrap:true}).long.count,1);
 assert.equal(q('claymore_trap',{rearm:true}).long.count,24);
 assert.equal(q('shield_bash').long.count,11);
 const r=lineup(cut.p,q('cross_ripper_slasher').p);
 assert.ok(r.events.spent>0);
 assert.ok(r.triggers[0].direct>=26);
});
test('雙子啟動、複製、伊夫點燃及火柱依事件計次，不拿燃燒跳數代替',()=>{
 const r=lineup(slot('adoramus',{count:16,crit:1,ifrit:0,sealed:0,gemini:0}));
 const c=r.triggers[0];
 assert.equal(c.direct,16);
 assert.equal(c.ignitions,16);
 assert.equal(c.pillar,8);
 assert.equal(c.shadows,1);
 assert.equal(c.gemini,7);
 assert.deepEqual(r.triggers[3],c);
});

test('輸出表使用各時段原值排序，占比含卡片、法杖與持續傷害，保留同分順序',()=>{
 const time=[5,10,30,60];
 const a={damage:[9,0,0,50]},b={damage:[100,0,1,20]},c={damage:[9,0,5,80]};
 const rows=[a,b,c];
 assert.deepEqual(strategy.orderedSources(rows,time,5),[b,a,c]);
 assert.deepEqual(strategy.orderedSources(rows,time,-60),[b,a,c]);
 assert.deepEqual(strategy.orderedSources(rows,time,60),[c,a,b]);
 assert.deepEqual(strategy.orderedSources(rows,time,0),[a,b,c]);
 assert.deepEqual(rows,[a,b,c]);
 const pct=strategy.outputShare;
 assert.deepEqual([pct(0,0),pct(0,50),pct(30,50),pct(50,50),pct(1,1e6),pct(999999,1e6)],['—','0%','60%','100%','<0.01%','>99.99%']);
 const r=lineup(slot('adoramus',{...battle.deck([card(4462),card(4148)],rules),count:16,cycle:9,bleed:.45}));
 r.totals.forEach((total,i)=>{
   const shares=r.rows.map(row=>Number.parseFloat(pct(row.damage[i],total)));
   close(shares.reduce((a,b)=>a+b),100,.03);
 });
});

test('雷鳴術補傷納入全中與組合 DPS，實際直擊次數不乘六',()=>{
 const make=mode=>contextual('jupitel_thunder',{jobBoost:model.jobBoost(db,'wizard','jupitel_thunder',{mode,boss:true})});
 const ref=make('excluded'),live=make('stage'),raid=make('raid');
 close(live.long.full/live.long.hit,6);
 close(raid.long.full/raid.long.hit,4.65);
 const base=lineup(ref.p),x=lineup(live.p);
 close(x.dps[3]/base.dps[3],6);
 assert.equal(x.events.hits,base.events.hits);
 assert.ok(base.events.hits>0);
});

test('座狼以同次施放的第二口為基準，延後補傷不增加卡片觸發，世界王排除',()=>{
 const make=mode=>contextual('warg_strike',{jobBoost:model.jobBoost(db,'ranger','warg_strike',{boss:true,mode})});
 const {p,long}=make('stage');
 close(long.full,long.hit*3);
 const r=lineup({...p,cycle:60,crit:0,castChance:0,pharaoh:0,stomp:0});
 assert.equal(r.triggers[0].direct,2);
 close(r.sources.bonus,p.normal);
 close(r.sources.direct,2*p.normal);
 const two=lineup(slot('warg_strike',{biteScale:1,count:2,delay:4000,interval:200}),slot('aimed_bolt',{biteScale:1,delay:5000}));
 assert.equal(two.rows.find(x=>x.key==='bonus'&&x.id==='warg_strike').damage[0],0);
 assert.equal(two.sources.bonus,200);
 assert.equal(make('wb').p.biteScale,0);
 assert.equal(lineup(slot('warg_strike',{biteScale:1,count:1,cycle:2})).sources.bonus,0);
 assert.equal(lineup(slot('warg_strike',{biteScale:1,count:2}),slot('aimed_bolt',{biteScale:1,delay:2000})).sources.bonus,100);
});
test('加農矛的冷卻重置與 0.55 秒落地三震按時間結算，補傷不引爆法老',()=>{
 const spear=slot('cannon_spear',{rotation:true,cycle:6,delay:0});
 const press=slot('shield_press',{rotation:true,cycle:7});
 const quake=slot('earth_drive',{rotation:true,cycle:60,normal:200});
 const r=lineup(spear,press,quake);
 assert.equal(r.events.resetsUsed,9);
 assert.equal(r.triggers[0].direct,3);
 assert.equal(r.triggers[2].direct,11);
 assert.equal(r.rows.find(x=>x.key==='bonus').counts[0],3);
 close(r.sources.bonus,2100);
 assert.equal(lineup(spear,{...press,cycle:6}).events.resetsUsed,0);
 assert.equal(lineup({...spear,rotation:false},quake).sources.bonus,0);
 assert.equal(model.jobBoost(db,'royal_guard','cannon_spear',{mode:'raid'}).rotation,undefined);
});
test('雷鳴術補傷和共享計數分離，各技能卡片次數與總次數相符',()=>{
 const a=slot('jupitel_thunder',{followUp:5,count:1,cycle:3,pharaoh:0,stomp:0,crit:1,ifrit:0,gemini:0});
 const b=slot('firebolt',{count:3,cycle:3,crit:1});
 const r=lineup(a,b);
 assert.equal(r.triggers[0].direct,8);
 assert.equal(r.triggers[0].stomp,1);
 assert.equal(r.triggers[0].pharaoh,1);
 close(r.sources.bonus,160*5*20);
 for(let i=0;i<4;i++){
   for(const key of ['direct','pharaoh','stomp','gemini'])
     close(r.rows.filter(x=>x.key===key).reduce((n,x)=>n+x.counts[i],0),r.triggers[i][key]);
   close(r.rows.filter(x=>x.key==='burn').reduce((n,x)=>n+x.starts[i],0),r.triggers[i].ignitions);
   close(r.rows.filter(x=>x.key==='gemini').reduce((n,x)=>n+x.starts[i],0),r.triggers[i].shadows);
 }
});

test('四重漩渦從首擊計 1.3 秒，補差額不算第五次卡片命中，進階與場次不重疊',()=>{
 const v=(advance,mode='stage')=>model.jobBoost(db,'warlock','tetra_vortex',{mode,advance,boss:true}).vortex;
 const make=cast=>lineup(slot('tetra_vortex',{vortex:v(1),count:4,cast,pharaoh:0}));
 close(v(1),.25);close(v(1.1),1.25/1.1-1);
 assert.equal(v(1.25),0);
 assert.equal(v(1,'raid'),undefined);
 const r=make(3.1),b=r.rows.find(x=>x.key==='bonus');
 assert.deepEqual(b.damage,[0,100,100,100]);
 assert.equal(r.triggers[1].direct,4);
 assert.equal(r.triggers[1].pharaoh,0);
 assert.equal(make(3).totals[0],500);
});

test('未進階皇家遠征只扣剩餘冷卻，換色從第 40 秒命中開始計算',()=>{
 const raidReset=model.jobBoost(db,'royal_guard','cannon_spear',{mode:'raid',boss:true}).shieldReset;
 close(raidReset,.886);
 const press=slot('shield_press',{cycle:10,shieldReset:raidReset});
 const spear=slot('cannon_spear',{cycle:7,shieldReset:raidReset});
 const caster=slot('firebolt',{cycle:10,after40:.1});
 const result=lineup(press,spear);
 assert.ok(result.events.resetsUsed>0);
 assert.equal(result.sources.bonus||0,0);
 assert.deepEqual(lineup(caster).totals,[100,100,300,420]);
});
