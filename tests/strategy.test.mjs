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
    assert.ok(x&&x.damage>=0,s.id);close(x.damage,x.events.hits*long.normalHit);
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
