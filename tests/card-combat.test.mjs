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

test('杜尼爾第 11 擊僅預覽，伍坦無際第 10 擊另計，兩者不增加命中數或套用三倍',()=>{
  const rock=pick(4458,0),wootan=pick(27298,0),base={normal:100,armor:30,count:11,region:true,skill:'judex'};
  assert.equal(Battle.deck([wootan],rules).armor,12.213);
  assert.equal(run([rock],{...base,count:10}).rockPreview,0);
  const x=run([rock,wootan],base);
  assert.equal(x.rockPreview,390);
  assert.equal(x.sources.wootan,630);
  assert.equal(x.sources.direct,1100);
  assert.equal(x.damage,1730);
  assert.deepEqual([x.events.hits,x.events.rocks,x.events.wootan],[11,1,1]);
  assert.equal(run([rock],{...base,mode:'worldBoss',count:21}).rockPreview,390);
  assert.equal(run([wootan],{...base,region:false}).sources.wootan,0);
  assert.equal(run([wootan],{...base,mode:'worldBoss'}).sources.wootan,0);
  assert.equal(run([wootan,pick(4462)],base).sources.wootan,0);
  assert.equal(run([wootan,pick(300148)],base).sources.wootan,0);
  assert.equal(run([wootan],{...base,normal:0}).events.wootan,0);
  assert.equal(run([wootan],{...base,armor:120}).sources.wootan,run([wootan],{...base,armor:500}).sources.wootan);
  const withRod=run([rock,wootan],{...base,count:9,staff:{damage:200,first:1100,interval:1000*20}});
  assert.equal(withRod.events.wootan,1);
  assert.equal(withRod.rockPreview,Math.round((103*.97+200*.03)*3.9));
  assert.equal(withRod.sources.wootan,Math.round(103*3*(1+.3*3.662681930337736)));
});

test('白素貞抽到下擊強化只放大原命中，套裝調整間隔，獨立列出增傷而不多觸發追擊',()=>{
  const packet=pick(4995,0),base={normal:100,cycle:1,seconds:60,skill:'judex'};
  const alone=run([packet],base),pair=run([packet,pick(4994)],base);
  assert.equal(alone.events.packets,2);
  assert.equal(pair.events.packets,3);
  assert.equal(run([packet],{...base,cycle:60}).sources.packet,0);
  assert.equal(alone.sources.direct,6000);
  assert.equal(alone.events.hits,60);
  assert.ok(alone.sources.packet>0&&alone.events.packetHits>0);
  assert.ok(Math.abs(alone.damage-alone.sources.direct-alone.sources.packet)<1e-8);
  assert.ok(Math.abs(alone.bins.reduce((sum,b)=>sum+b.packet,0)-alone.sources.packet)<1e-8);
  const both=run([packet,pick(4148)],base);
  assert.equal(both.events.explosions,12);
  assert.equal(both.sources.packet,alone.sources.packet);
  const wb=run([packet],{...base,mode:'worldBoss'});
  assert.ok(Math.abs(alone.sources.packet-wb.sources.packet-106.5*wb.events.packetHits)<1e-8);
});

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

test('V0.34.0 全部 41 張盾牌卡須有有效盾孔，空副手、雙刀、雙手及錯插均不生效',()=>{
  const shields=catalog.cards.filter(x=>x.slot==='盾');
  assert.equal(shields.length,41);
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

test('死之烙印按最高卡等計算，僅已點燃且未到期的後續直擊受益',()=>{
  for(const [i,pct] of world.levels.rows[4276].effect[1].entries()){
    const rows=[pick(4276,i),pick(4276,0)],fire=[pick(4430),...rows];
    const hit={count:2,crit:1,roleCrit:1};
    const boosted=direct.critical*(2+pct/100);
    assert.equal(run(rows,hit).sources.direct,32000);
    assert.equal(run(fire,{...hit,count:1}).sources.direct,16000);
    assert.ok(Math.abs(run(fire,hit).sources.direct-boosted)<1e-6);
    assert.equal(run(fire,{...hit,interval:10000}).sources.direct,32000);
    const profiles=['a','b'].map(skill=>({...direct,...Battle.deck(fire,rules),skill,crit:1,roleCrit:1,cd:60}));
    assert.ok(Math.abs(Battle.lineup(profiles,rules,Model,1).sources.direct-boosted)<1e-6);
  }
});

const giants=[4462,4352,4679,4242].map(id=>pick(id,0));
const factory=[4354,4352,4242,4672,4392].map(id=>pick(id,0));
test('巨獸之血第十一震才觸發，以該次震擊計算，三件不追加，滿層仍受八秒冷卻',()=>{
  const sim=(count,items=giants,extra={})=>run(items,{count,interval:100,normal:100,hp:0,...extra});
  assert.equal(sim(32).events.aftershock,0);
  assert.equal(sim(40,giants.slice(0,3)).events.aftershock,0);
  const first=sim(40);
  assert.equal(first.events.stomps,5);assert.equal(first.events.mutant,4);assert.equal(first.events.colossus,4);
  assert.equal(first.sources.aftershock,75);
  assert.equal(first.shockBy.mutant,75);
  const profile={...Battle.deck(giants,rules),hp:0};
  const baseline=sim(40,giants,{normal:10000}),higher=sim(40,giants,{normal:10000,hp:100});
  assert.ok(Math.abs(Battle.hpTradeoff(profile,baseline,100).dps-higher.dps)<.15);
  assert.ok(Math.abs(Battle.hpToMatch(profile,baseline,higher.dps)-100)<.2);
  assert.equal(sim(119).events.aftershock,1);
  assert.equal(sim(120).events.aftershock,2);
  assert.equal(sim(40,giants,{mode:'worldBoss'}).sources.aftershock,19);
  assert.equal(sim(40,giants,{hp:100}).sources.aftershock,150);
  assert.equal(sim(40,giants,{interval:1000,seconds:60}).events.aftershock,0);
  assert.equal(sim(40,[...giants,pick(4101,0)]).sources.colossus,4*216);
  const aliases=[pick(4462),pick(4679),pick(4651),pick(4643),pick(4352)];
  assert.equal(Battle.deck(aliases,rules).beast,4);
  assert.equal(sim(40,aliases).events.mutant,4);
});
test('雙子星閃避共用冷卻，保留命中次數，閃避屬性不憑空產生事件',()=>{
  const gem=[pick(4354,0)];
  assert.equal(run(gem,{count:9,flee:100}).events.shadows,0);
  const x=run(gem,{count:10,interval:1000,dodgeGap:4});
  assert.equal(x.events.dodgeShadows,3);
  assert.equal(x.events.shadows,4);
  assert.equal(x.events.copies,4);
  assert.equal(x.events.hits,10);
  assert.equal(run(gem,{dodgeGap:5,count:1,delay:8000}).events.copies,0);
});
test('齊爾五件超頻從第 60 秒起十秒，不回溯既有冷卻，不縮短猛瑪觸發門檻',()=>{
  const config={normal:100,count:5,interval:100,seconds:180,cycle:180};
  const sim=(delay,extra={})=>run(factory,{...config,delay,...extra});
  assert.equal(sim(0).events.shadows,0);
  for(const ms of [60000,69500,120000])assert.equal(sim(ms).events.shadows,1);
  assert.equal(sim(70000).events.shadows,0);
  assert.equal(sim(60000,{mode:'worldBoss'}).events.shadows,0);
  assert.equal(sim(60000,{dodgeGap:59}).events.copies,5);
  assert.equal(sim(60000,{dodgeGap:59}).events.shadows,3);
  assert.equal(run([...factory,pick(4462,0)],{...config,clockStart:60}).events.stomps,0);
  assert.equal(run([...factory.slice(0,4),pick(4641),pick(4403)],{...config,clockStart:60}).events.shadows,0);
  assert.equal(run(factory,{...config,clockStart:60,count:10,interval:500}).events.shadows,2);
});
test('受擊反震與原型殘影獨立結算，六技能傷害分帳合計正確',()=>{
  const cards=[...factory,...giants],p={...direct,...Battle.deck(cards,rules),cycle:1,cd:1,normal:100,armor:10,hp:0,hurtGap:1,dodgeGap:5};
  const r=Battle.lineup([p,{...p,skill:'second'}],rules,Model,1);
  assert.equal(r.events.recoil,5);
  assert.equal(r.sources.recoil,5*360);
  assert.equal(r.events.blast,11);
  assert.ok(r.sources.proto>0&&r.sources.aftershock>0);
  assert.ok(r.rows.some(row=>row.id==='received'&&row.key==='recoil'));
  assert.deepEqual(r.triggers.map(t=>t.recoil),[0,0,2,5]);
  assert.equal(r.totals.at(-1),r.damage);
  assert.equal(r.triggers.at(-1).dodgeShadows,r.events.dodgeShadows);
});

test('憤怒化身按受擊門檻、卡等及超頻判定，固定法杖實傷不再增幅',()=>{
  const sim=(i,delay,clockStart=0)=>run([...factory,pick(4690,i)],{delay,clockStart,hurtGap:1,normal:1000,
    staff:{first:delay,interval:60000,crit:0,damage:100,repeat:0,fixed:true}});
  assert.equal(sim(5,14999).sources.direct,1000);
  assert.equal(sim(5,15000).sources.direct,1243.7);
  assert.equal(sim(5,21000).sources.direct,1000);
  assert.equal(sim(7,7000,60).sources.direct,1400);
  assert.equal(sim(7,7000,60).sources.staff,100);
});

const hypothetical={assumeCards:true,cycle:1,count:2,castChance:1,dodgeGap:.5,hurtGap:.5,
  absoluteHp:100000,incomingHit:50000,killGap:1};
test('24 張機制的每個開放卡等都有資料，預設不計，保命卡不產生輸出',()=>{
  const list=world.cards.filter(c=>c.mechanismPending).map(c=>c.id);
  assert.equal(list.length,24);
  assert.deepEqual(Object.keys(rules.conditional).map(Number),list.sort((a,b)=>a-b));
  for(const id of list){
    const tiers=world.levels.tiers[world.levels.rows[id].levels];
    tiers.forEach((_,index)=>{
      const c=Battle.deck([pick(id,index)],rules).conditional[id];
      assert.equal(c.index,index);
      if(c.rates)assert.equal(c.rates.length,c.pair?4:2);
    });
    const off=run([pick(id)],{...hypothetical,assumeCards:false});
    assert.equal(off.damage,off.sources.direct,id+' default');
    const on=run([pick(id)],hypothetical);
    if(id===27308)assert.equal(on.damage,off.damage);
    else assert.ok(on.sources['cm'+id]>0,id+' enabled');
  }
});
test('同卡採最高級、共用命中，雙卡依主卡倍率，杜尼爾延後一擊',()=>{
  const cfg={count:10,normal:100,assumeCards:true,armor:30};
  const a=run([pick(4526,0),pick(4526,5,2),pick(4458,0)],cfg);
  assert.equal(a.events.cm4526,1);
  assert.equal(a.sources.cm4526,724.5);
  assert.equal(a.sources.cm4458,0);
  const b=run([pick(4526,5),pick(4591),pick(4458,0)],{...cfg,count:11});
  assert.equal(b.sources.cm4458,390);
  assert.equal(b.sources.cm4526,724.5*1.3);
  for(const [id,partner] of [[4516,27209],[4526,4591],[27328,300272],[27360,27225],[300019,300195]]){
    const key='cm'+id;
    const x=run([pick(id)],hypothetical),y=run([pick(id),pick(partner)],hypothetical);
    assert.ok(Math.abs(y.sources[key]/x.sources[key]-1.3)<.001,id+' pair');
  }
});
test('事件輸入為零時不觸發，先扣盾再補盾，閃避蓄力不疊次數',()=>{
  const cards=[4510,4516,4607,27025,27125,27224].map(id=>pick(id,0));
  const cfg={assumeCards:true,cycle:5,normal:100};
  assert.equal(run(cards,cfg).damage,600);
  const x=run(cards,{...cfg,hurtGap:1,absoluteHp:10000,incomingHit:500,dodgeGap:.1});
  assert.equal(x.events.cm4510,5);
  assert.equal(x.events.cm27224,5);
  assert.equal(x.events.cm4607+x.events.cm27025,0);
});
test('完整秒窗、火蛇首擊與蜂衛到期、英靈手動增傷不重複',()=>{
  const cfg={assumeCards:true,cycle:1,normal:100};
  const x=run([27306,300145,300195,4508].map(id=>pick(id,0)),cfg);
  // Four pulses each round. At one hit per second the boss budget only pays two.
  assert.equal(x.events.cm300195,4);
  assert.equal(run([pick(300195,0)],{...cfg,count:10}).events.cm300195,8);
  assert.equal(x.events.cm4508,19);
  assert.equal(x.sources.cm27306,288);
  assert.equal(x.sources.cm300145,720);
  const y=run([pick(27328)],{...cfg,manualAngel:true});
  assert.equal(y.sources.cm27328,0);
});
test('六招共用一組機制，各時窗歸屬與總額一致',()=>{
  const profiles=Array.from({length:6},(_,i)=>({...direct,...hypothetical,
    ...Battle.deck([4472,300199,4526,300145,4638,27328,27025].map(id=>pick(id)),rules),skill:'test'+i}));
  const x=Battle.lineup(profiles,rules,Model,5);
  assert.equal(x.events.cm4472,Math.floor(x.events.hits/10));
  assert.ok(Math.abs(x.totals[3]-x.damage)<.001);
  for(const [i,t] of x.horizons.entries()){
    assert.ok(x.rows.some(r=>r.key==='cm4472'));
    assert.equal(x.triggers[i].cm4472,Math.floor(x.triggers[i].direct/10),String(t));
  }
});
