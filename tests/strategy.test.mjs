import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import battle from '../site/combat.js';
import model from '../site/skill-model.js';
import projection from '../site/projection.js';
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
  assert.equal(result.match(/待重新核對/g)?.length,2);
  for(const id of ['burn','world'])assert.match(result.split('data-myth="'+id+'"')[1].split('</section>')[0],/待重新核對/);
  const mageOnly=structuredClone(current);
  mageOnly.skills.skills.find(x=>x.id==='firebolt').value++;
  const page=stamp(html,mageOnly,archive.review);
  assert.match(page.split('data-myth="firebolt"')[1].split('</section>')[0],/待重新核對/);
  assert.doesNotMatch(page.split('data-myth="skill"')[1].split('</section>')[0],/待重新核對/);
  assert.match(page.split('data-myth="forge"')[1].split('</section>')[0],/V0\.33\.1.*已核對規則/);
});

test('猛瑪卡和讚頌異動要重核兩篇，光耀之堂異動只影響混合命中範例',()=>{
  const html=readFileSync(new URL('myths.html',site),'utf8');
  for(const id of ['4462','adoramus','sanctuary']){
    const next=structuredClone(current);
    if(id==='4462')next.world.levels.rows[4462].effect[1][5]++;
    else next.skills.skills.find(s=>s.id===id).value++;
    const page=stamp(html,next,archive.review);
    const pending=topic=>page.split('data-myth="'+topic+'"')[1].split('</section>')[0].includes('待重新核對');
    assert.ok(pending('mammoth'),id);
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
