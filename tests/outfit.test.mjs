import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import Cards from '../site/loadout.js';
import Gear from '../site/gear-bonus.js';
import Outfit from '../site/outfit.js';
import Sets from '../site/set-bonus.js';
import Model from '../site/skill-model.js';
import Projection from '../site/projection.js';
import Battle from '../site/combat.js';
import Defense from '../site/forge-defense.js';
import Lab from '../site/lab.js';
const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8');
const world=JSON.parse(read('world.json')),skills=JSON.parse(read('skills.json'));
const data=JSON.parse(read('skills.html').match(/id="encounter-data">([\s\S]*?)<\/script>/)[1]);
const catalog=data.cards,gear=Gear.create(data.gear);
const pick=(id,index=0,copies=1)=>({card:catalog.cards.find(c=>c.id===id),index,copies});
const setup=(worn,entries,ctx={},job='swordsman')=>Outfit.evaluate(gear,gear.compute(worn,job),entries,catalog.sets,ctx);
const calc=(cfg,{skill='bash',boss=false,extra={},t={learned:true}}={})=>{
  const s=skills.skills.find(s=>s.id===skill);
  const p=Outfit.apply({...Model.defaults,atk:1000,stage:1,boss,...extra},cfg);
  const result=Model.project(s,p,t);
  const item={s,c:{normal:1,raid:1,factors:{}},t,result,baseJob:'swordsman'};
  return {...Projection.singleCast(item,{boss}),p,result};
};
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7, x+' != '+y);

// Exercise mounting a fresh calculator with the actual catalogue and callbacks.
function mountOutfit(job='swordsman',source=data){
  const document={createElement(tag){
    return {
      tag,ownerDocument:document,dataset:{},children:[],value:'',open:false,scrollTop:0,
      get childElementCount(){return this.children.length},
      setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]},
      append(...items){if(tag==='select'&&!this.children.length)this.value=items[0].value;this.children.push(...items)},
      replaceChildren(...items){this.children=items},addEventListener(k,fn){this['on'+k]=fn},
      querySelectorAll(name){return walk(this).filter(x=>x.tag===name)},focus(){}
    };
  }};
  const walk=el=>[el,...(el.children||[]).flatMap(walk)];
  const Option=class{constructor(text,value){this.value=value;this.textContent=text}};
  const module=runInNewContext(read('search.js')+'\n'+read('outfit.js')+'\nHansOutfit',{
    document,Option,HansCards:Cards,HansSetBonus:Sets,HansGear:Gear
  });
  const calls=[],root=document.createElement('div');
  const editor=module.mount(root,source,()=>{
    const value=editor.read(job);
    calls.push(value);editor.show(value);
  });
  editor.sync(job);
  const find=label=>walk(root).find(x=>x['aria-label']===label);
  const choose=(label,value)=>{
    const node=find(label);
    assert.ok(node.children.some(x=>x.value===String(value)),label+' '+value);
    node.value=String(value);node.onchange();
  };
  const snapshot=()=>JSON.parse(JSON.stringify(editor.snapshot()));
  return {editor,snapshot,find,choose,calls,all:()=>walk(root)};
}

test('大主教插卡快切七個副本卡等後，獸人英雄最大 HP 提升猛瑪 DPS，讚頌直擊和踐踏次數保持一致',()=>{
  const c=skills.jobs.find(j=>j.id==='arch_bishop'),s=skills.skills.find(x=>x.id==='adoramus');
  const a=mountOutfit(c.id),t={learned:true};
  for(const id of [4143,4462]){
    const check=a.find('勾選'+pick(id).card.name);
    check.checked=true;check.onchange();
  }
  a.choose(pick(4462).card.name+'等級',5);
  const rows=Cards.raidGrades(catalog).map(([grade])=>{
    assert.equal(a.editor.setRaidGrades([{id:4143,grade}]),true);
    const setup=a.editor.read(c.id,{boss:true});
    assert.equal(setup.plan.extras.length,0);
    const stat=Outfit.apply({...Model.defaults,matk:1000,boss:true,stage:3},setup);
    const item={s,c,t,stat,setup,baseJob:'acolyte',result:Model.project(s,stat,t)};
    const x=Projection.predict(item,{boss:true,raid:true});
    const p=Battle.inputs({item,x,long:x},data.combat,'normal',{seconds:30,...Battle.timing(s.id)});
    return Battle.simulate(p,data.combat,Model);
  });
  assert.equal(rows.length,7);
  for(const [i,x] of rows.entries()){
    assert.equal(x.sources.direct,rows[0].sources.direct);
    assert.equal(x.events.stomps,rows[0].events.stomps);
    if(i)assert.ok(x.dps>rows[i-1].dps&&x.sources.stomp>rows[i-1].sources.stomp);
  }
  const b=mountOutfit(c.id);b.editor.restore(a.snapshot());
  assert.deepEqual(b.snapshot().cards.picks,[{id:4143,grade:'地獄Ⅴ',copies:1},{id:4462,grade:'改⁵',copies:1}]);
});

test('換分頁後重新掛載裝備、強化、插卡及套裝條件，重算倍率與傷害保持一致',()=>{
  const a=mountOutfit();
  a.choose('選擇裝備名稱',1104);
  a.choose('武器 階級',9);a.choose('武器 品質',2);a.choose('武器 精煉',6);
  a.choose('武器 升星',8);a.choose('武器 取得周目',4);a.choose('武器 總孔數',5);
  a.choose('裝備部位','鞋子');a.choose('選擇裝備名稱',2491);a.choose('鞋子 總孔數',2);
  const tick=node=>{node.checked=true;node.onchange()};
  tick(a.find('勾選封印月夜貓卡片'));
  a.choose('封印月夜貓卡片等級',5);
  tick(a.find('勾選元靈武士卡片'));
  a.choose('元靈武士卡片張數',2);
  tick(a.all().find(x=>x.dataset?.condition==='pair-4490'));
  tick(a.all().find(x=>x.className==='ho-check').children[0]);
  a.choose('篩選卡片套裝','pair-4490');
  a.choose('補償卡插入部位','武器');
  a.find('搜尋裝備').value='戰靴';
  for(const el of a.all().filter(x=>x.tag==='details'))el.open=true;
  const saved=a.snapshot(),b=mountOutfit();
  assert.equal(saved.gear[1].tier,12);
  assert.equal(saved.strict,true);
  assert.deepEqual(saved.conditions,['pair-4490']);
  assert.equal(saved.cards.set,'pair-4490');
  assert.equal(saved.gear[0].stats,undefined);
  b.editor.restore(saved);
  assert.equal(b.calls.length,1);
  assert.deepEqual(b.snapshot(),saved);
  const result=b.calls[0];
  assert.equal(result.plan.extras.length,0);
  near(result.multiplier,1.225);
  near(calc(result).normalFull,calc(a.calls.at(-1)).normalFull);
  assert.equal(b.find('裝備部位').value,'鞋子');
  b.choose('裝備部位','武器');
  assert.equal(b.find('武器 總孔數').value,'5');
  assert.equal(b.find('武器 取得周目').value,'4');
  assert.equal(b.find('元靈武士卡片張數').value,'2');
  assert.equal(b.all().find(x=>x.dataset?.condition==='pair-4490').checked,true);
});

test('還原時移除失效的裝備、越界數值與無法觸發的開關，仍保留暫時無法使用的副手',()=>{
  const {editor,calls,snapshot}=mountOutfit('mage');
  const first={id:1104,slot:'武器',tier:10,lap:5,quality:2,star:1,refine:3};
  editor.restore({gear:[
    null,{}, {...first,id:992299}, {...first,quality:99}, {...first,refine:'3'}, {...first,slot:'鞋子'},
    {...first,holes:500,stats:{atk:50000}}, {...first,id:1107}, {...first,slot:'盾牌'}
  ],conditions:['bull','marshHunter','__proto__'],giftSlot:'未知',cards:{picks:[]}},false);
  assert.equal(calls.length,0);
  const value=editor.read('mage');
  editor.show(value);
  assert.equal(value.parts.entries.length,2);
  assert.ok(value.parts.entries.every(e=>!!e.reason));
  assert.equal(value.multiplier,1);
  assert.equal(value.stats.atk,undefined);
  const saved=snapshot();
  assert.deepEqual(saved.gear,[first,{...first,slot:'盾牌'}]);
  assert.equal(saved.giftSlot,'');
  assert.deepEqual(saved.conditions,[]);
  editor.sync('assassin');
  assert.ok(editor.read('assassin').parts.entries.every(e=>!e.reason));
});

test('離線試算的 468 張卡、32 組卡片套裝與 918 件裝備和原圖鑑一致',()=>{
  assert.deepEqual(data.gear,JSON.parse(read('equipment.json')));
  assert.equal(data.gear.items.length,918);
  assert.deepEqual(catalog,Cards.extract(world,{all:true}));
  assert.equal(catalog.cards.length,468);
  assert.equal(catalog.sets.length,32);
  assert.equal(catalog.cards.reduce((n,c)=>n+catalog.tiers[c.tier].length,0),4428);
  assert.ok(catalog.sets.every(s=>s.cards.every(id=>pick(id).card)));
  assert.equal(new Set(catalog.cards.map(c=>c.id)).size,468);
  assert.equal(catalog.cards.filter(c=>c.general||c.elite||c.undead).length,210);
  assert.deepEqual(Cards.bonuses(pick(4403).card,0),{general:19.5,haste:32.5,castHaste:26});
  assert.equal(Cards.bonuses(pick(4441).card,0).haste,-4);
  for(const c of catalog.cards)for(const i of catalog.tiers[c.tier].keys()){
    const stat=Cards.bonuses(c,i);
    assert.ok(Object.values(stat).every(Number.isFinite));
    assert.ok(Object.values(setup([],[pick(c.id,i)]).stats).every(Number.isFinite));
  }
});
test('裝備攻擊、同池增傷、對王兩池及爆傷只各帶入一次，四個顯示值一致',()=>{
  const o=setup([{id:1104}],[pick(4441),pick(4157)]);
  const regular=calc(o),boss=calc(o,{boss:true});
  near(regular.result.power,Model.attackPower(1032,1));
  near(regular.result.basePerHit,regular.result.power*(1+o.stats.general/100));
  // Goblin Archer on the one-handed sword contributes 4% × 1.3 and 12% × 1.3.
  near(boss.normalHit/regular.normalHit,1.19*1.052);
  near(boss.criticalHit/boss.normalHit,1.756);
  const multi=calc(o,{skill:'double_strafe',t:{learned:true,dmg:.3}});
  near(multi.normalFull,multi.normalHit*2);
  near(multi.criticalFull,multi.criticalHit*2);
  const panel={...Model.defaults,atk:1000};
  const first=Outfit.apply(panel,o),second=Outfit.apply(panel,o);
  assert.deepEqual(first,second);assert.equal(panel.atk,1000);
  assert.equal(Outfit.apply(panel,setup([],[])),panel);
});
test('V0.31.1 夢魘標記和晝長上限逐級套用，擴散與冰暴的爆擊及冷卻累積另計',()=>{
  const fresh=Cards.extract(world,{all:true});
  const card=id=>fresh.cards.find(c=>c.id===id);
  for(const id of [4367,4490])assert.deepEqual(card(id).setValues,world.levels.rows[id].effect.at(-1));
  for(const [id,partner,column,original] of [[4485,4407,4,35],[4993,4992,5,42.6]]){
    const effect=world.levels.rows[id].effect;
    assert.equal(effect[column][0],original);
    assert.notEqual(effect.at(-1)[0],original);
    assert.deepEqual(card(id).setValues,effect[column]);
    assert.equal(effect[column].length,11);
    for(const [index,bonus] of effect[column].entries()){
      const entries=[{card:card(id),index,copies:1},{card:card(partner),index:0,copies:1}];
      const run=active=>{
        const ctx={boss:true,toggles:{['pair-'+id]:active}};
        const cfg=Outfit.evaluate(gear,gear.compute([],'swordsman'),entries,fresh.sets,ctx);
        return calc(cfg,{boss:true,skill:'double_strafe'});
      };
      const start=run(false),boosted=run(true);
      for(const key of ['normalHit','criticalHit','normalFull','criticalFull']){
        near(boosted[key]/start[key],1+bonus/100);
      }
    }
  }
});
test('九尾配對主卡等級改變增傷，重複卡只增加面板，移除或孔位不足取消效果',()=>{
  const both=[pick(4490,5),pick(4263,0,2)];
  const weapon={id:1104,quality:1};
  const free=setup([weapon],both),on={'pair-4490':true};
  const triggered=setup([weapon],both,{toggles:on});
  assert.equal(triggered.stats.general,31.2);
  assert.equal(triggered.set.rows.find(x=>x.id==='pair-4490').count,2);
  near(calc(triggered).normalFull/calc(free).normalFull,1.225);
  near(calc(triggered).criticalFull/calc(free).criticalFull,1.225);
  const strict=setup([weapon],both,{strict:true,toggles:on});
  assert.equal(strict.stats.general,15.6);assert.equal(strict.plan.applied[0].copies,1);
  assert.equal(strict.multiplier,1);
  assert.equal(strict.plan.extras.length,2);
  assert.equal(setup([],both.slice(0,1),{toggles:on}).multiplier,1);
  const shoe=gear.options('鞋子','swordsman').find(x=>!x.starter);
  const complete=setup([{...weapon,holes:2},{id:shoe.id,holes:1}],both,{strict:true,toggles:on});
  assert.equal(complete.plan.extras.length,0);near(complete.multiplier,1.225);
  assert.equal(setup([weapon],[pick(4490),pick(4263)],{toggles:on}).multiplier,1.15);
});
test('單手常駐加成先套用再四捨五入，雙手與雙刀例外',()=>{
  const one={id:1104,quality:4};
  assert.equal(setup([one],[pick(4202,1)]).stats.luk,6);
  assert.equal(setup([one],[pick(4680,6)]).stats.str,32);
  assert.equal(setup([one],[pick(4680,8)]).stats.str,51);
  assert.equal(setup([one],[pick(4202,1)],{enhance:false}).stats.luk,5);
  const two=gear.options('武器','swordsman').find(x=>gear.isTwoHanded(x)&&!x.starter);
  assert.equal(setup([{id:two.id}],[pick(4263)]).plan.stats.general,12);
  const dual=setup([one,{...one,slot:'盾牌'}],[pick(4263)],{},'assassin');
  assert.equal(dual.plan.stats.general,12);
  assert.equal(dual.plan.capacity['武器'],8);
  assert.equal(dual.plan.capacity['盾'],undefined);
});
test('裝備與卡片的六圍全額加入，不因原配點超過 99 而再折半',()=>{
  const o=setup([],[pick(4028),pick(4052),pick(4034),pick(4027),pick(4369),pick(4001)]);
  const a={str:101,int:101,dex:101,vit:1,luk:1,agi:1};
  const without=calc(o),withStats=calc(o,{extra:{attributes:a,derive:true,dex:101,luk:1,agi:1}});
  near(without.result.power,Model.attackPower(1000+6,1));
  near(withStats.result.power,Model.attackPower(1000+306,1));
  near(withStats.p.dex,103);
  near(withStats.result.odds.rate-without.result.odds.rate,.003);
  near(withStats.result.odds.repeat-without.result.odds.repeat,.1015);
  near(withStats.result.haste-without.result.haste,(1/.6-1)/99);
  assert.equal(a.str,101);
});
test('裝備套裝達標與拆件重新計算，技能目標的兩個傷害池保持獨立',()=>{
  const gearSet=[15051,2590,2491,2910,5263].map(id=>({id,tier:12}));
  const o=setup(gearSet,[]),remove=setup(gearSet.slice(0,2),[]);
  const south=o.parts.sets.find(x=>x.id==='south_sea');
  assert.equal(south.count,5);
  assert.equal(south.stats.general,24);
  assert.equal(south.stats.elite,33);
  assert.equal(south.stats.critical,12);
  assert.equal(remove.parts.sets[0].tiers.filter(t=>t.active).length,1);
  assert.deepEqual(remove.parts.sets[0].stats,{}); // two pieces give only HP and defense
  assert.equal(o.stats.undead,35.64);
  near(calc(o,{boss:true}).normalHit/calc(o).normalHit,1.33*1.3564);
});
test('齊爾只計面板急速，卡片代價與幽冥區域冷卻在對應情境生效',()=>{
  const o=setup([],[pick(4403)]);
  near(calc(o).result.before,5/1.325);
  const curse=setup([],[pick(4686)]);
  near(calc(curse).result.before,5*1.08/(1+(curse.stats.haste||0)/100));
  const members=[4626,4627,4629].map(id=>pick(id));
  const shield=[{id:2116,holes:1}];
  const outside=calc(setup(shield,members)),inside=calc(setup(shield,members,{region:true,regionName:'幽冥幻境',stageId:'bd1_phant_b'}));
  near(inside.result.haste-outside.result.haste,.04/.96);
  near(inside.normalHit,outside.normalHit);
  assert.ok(inside.result.before<outside.result.before);
});

test('切換職業停用無法使用的主手，副手與武器屬性隨之更新',()=>{
  const worn=[{id:1167,quality:4},{id:2101}];
  const fighter=setup(worn,[pick(4263)],{strict:true});
  const mage=setup(worn,[pick(4263)],{strict:true},'mage');
  assert.equal(fighter.parts.element,'wind');
  assert.ok(fighter.parts.entries[1].reason);
  assert.equal(fighter.plan.applied.length,1);
  assert.equal(mage.parts.element,'');
  assert.equal(mage.plan.applied.length,0);
  assert.equal(mage.parts.entries[1].reason,'');
});

test('無際周目倍率可手動啟用，對戰只套用一半額外值',()=>{
  const selected=[{id:1104,tier:9,lap:6}];
  const base=32*1.1**8;
  assert.equal(gear.compute(selected,'swordsman').stats.atk,Math.round(base*2));
  assert.equal(gear.compute(selected,'swordsman',{pvp:true}).stats.atk,Math.round(base*1.5));
  assert.equal(gear.compute([{...selected[0],lap:0}],'swordsman').stats.atk,Math.round(base));
});

test('四種戰鬥模式分開核對頭目、對人溢出、卡組限制與六個周目',()=>{
  const {frontier}=JSON.parse(read('equipment.json'));
  const skill=skills.skills.find(s=>s.id==='bash');
  assert.deepEqual(Gear.modes.map(x=>x.name),['一般','主戰場','世界王','PvP']);
  for(const mode of ['normal','battlefield','worldBoss','pvp']){
    const limited=mode!=='normal',player=mode==='battlefield'||mode==='pvp';
    const combat=Gear.battle({mode});
    assert.equal(combat.pvp,player);
    assert.equal(combat.boss,mode==='worldBoss');
    assert.equal(Gear.battle({mode,boss:true}).boss,!player);
    const chance=Model.chance(skill,{pvp:combat.pvp,crit:110,ov:true,repeat:120});
    near(chance.critOver,player?.25:.5);
    near(chance.extra,player?.5:1);
    const pair=setup([],[pick(4485),pick(4407)],{mode,toggles:{'pair-4485':true}});
    near(pair.multiplier,mode==='worldBoss'?1.35:1);
    near(setup([],[pick(4992),pick(4993)],{mode,toggles:{'pair-4993':true}}).multiplier,limited?1.213:1.426);
    for(const [i,factor] of frontier.gradeFactors.entries()){
      const row={id:1104,tier:9,lap:i+1};
      assert.equal(gear.compute([row],'swordsman',{mode}).stats.atk,Math.round(32*1.1**8*(limited?1+(factor-1)/2:factor)));
    }
  }
});

test('疾風獵人只在風暴沼澤四件並勾選條件時增加 10%，切換模式、關卡或卸裝立即失效',()=>{
  const g=Gear.create(JSON.parse(read('equipment.json')));
  const gearRows=[15390,20945,22206,18941].map(id=>({id,tier:12}));
  function encounter(mode,stageId,marshHunter=true,n=4){
    const ctx={mode,stageId,toggles:{marshHunter},boss:true};
    const x=Outfit.evaluate(g,g.compute(gearRows.slice(0,n),'swordsman',ctx),[],catalog.sets,ctx);
    if(n===4)assert.deepEqual(x.parts.sets[0].stats,{general:16,elite:32,crit:3});
    return x;
  }
  for(const stageId of ['bd1_marsh_f1','bd1_marsh_b']){
    const active=encounter('normal',stageId),inactive=encounter('normal',stageId,false);
    assert.equal(active.mechanisms.b1_marsh.control.checked,true);
    assert.equal(inactive.mechanisms.b1_marsh.control.checked,false);
    near(inactive.multiplier,1);
    near(calc(active,{boss:true}).normalHit/calc(inactive,{boss:true}).normalHit,1.1);
    near(calc(active,{boss:true}).criticalHit/calc(inactive,{boss:true}).criticalHit,1.1);
    for(const o of [encounter('normal',stageId,true,3),encounter('normal','bd1_lava_b'),encounter('normal',null),
      ...['battlefield','worldBoss','pvp'].map(mode=>encounter(mode,stageId))]){
      assert.equal(o.multiplier,1);
      assert.equal(o.mechanisms.b1_marsh?.control,undefined);
    }
  }
});

test('無際套裝的常駐數值在四個模式一致，防禦及時間超越不擅自折算為增傷或固定冷卻',()=>{
  const data=JSON.parse(read('equipment.json')),g=Gear.create(data);
  for(const s of data.frontier.sets){
    const rows=s.pieces.map(([id])=>({id,tier:12}));
    const ordinary=g.compute(rows,'swordsman');
    for(const mode of ['normal','battlefield','worldBoss','pvp']){
      const options={mode,stageId:s.stages[0]};
      const pieces=g.compute(rows,'swordsman',options);
      const o=Outfit.evaluate(g,pieces,[],catalog.sets,options);
      assert.deepEqual(pieces.stats,ordinary.stats);
      assert.equal(o.multiplier,1);
      assert.equal(o.cooldownMultiplier,1);
      const effect=o.mechanisms[s.id];
      if(s.id==='south_sea')assert.equal(effect,undefined);
      else if(mode==='normal')assert.ok(effect?.note);
      else assert.match(effect.note,/不觸發四件區域機制/);
      if(s.id==='b1_phantom')assert.match(pieces.sets[0].tiers.at(-1).cooldownNote,/30 秒/);
    }
  }
});

test('插卡預設滿孔，雙刀切回單手排除超量卡，恢復時保留張數及所選持武',()=>{
  const a=mountOutfit('guillotine_cross');
  a.editor.show(a.editor.read('guillotine_cross'));
  assert.equal(a.snapshot().maxSockets,true);
  a.choose('插卡持武方式','dual');
  const tick=a.find('勾選封印伊夫利特卡片');
  tick.checked=true;tick.onchange();
  a.choose('封印伊夫利特卡片張數',12);
  assert.equal(a.calls.at(-1).plan.used['武器'],12);
  assert.equal(a.find('勾選元靈武士卡片').disabled,true);
  a.choose('插卡持武方式','single');
  assert.equal(a.calls.at(-1).plan.used['武器'],6);
  assert.match(a.calls.at(-1).plan.extras[0],/缺 6 孔/);
  const b=mountOutfit('guillotine_cross');
  b.editor.restore(a.snapshot());
  assert.equal(b.snapshot().hand,'single');
  assert.equal(b.snapshot().cards.picks[0].copies,12);
  assert.equal(b.calls.at(-1).plan.applied[0].copies,6);
  b.choose('插卡持武方式','dual');
  assert.equal(b.calls.at(-1).plan.applied[0].copies,12);
});

test('空副手不會自動套用猛瑪，明確選擇模擬配盾才計算，還原後可切回無盾',()=>{
  const a=mountOutfit('arch_bishop');
  a.choose('選擇裝備名稱',1602);
  const tick=a.find('勾選硬石猛瑪卡片');
  assert.equal(tick.disabled,true);
  assert.equal(a.editor.hands().grip,'single');
  a.choose('插卡持武方式','single');
  assert.equal(a.editor.hands().grip,'shield');
  assert.ok(a.all().some(x=>x.textContent?.includes('假設配戴滿孔盾牌')));
  assert.equal(tick.disabled,false);
  tick.checked=true;tick.onchange();
  assert.equal(a.calls.at(-1).plan.applied.length,1);
  a.choose('插卡持武方式','bare');
  assert.equal(a.calls.at(-1).plan.applied.length,0);
  const b=mountOutfit('arch_bishop');b.editor.restore(a.snapshot());
  assert.equal(b.snapshot().hand,'bare');
  assert.equal(b.snapshot().cards.picks[0].id,4462);
  assert.equal(b.calls.at(-1).plan.applied.length,0);
  b.choose('裝備部位','盾牌');
  b.choose('選擇裝備名稱',2116);
  assert.equal(b.calls.at(-1).plan.applied[0].card.id,4462);
  assert.equal(b.calls.at(-1).plan.assumedShield,false);
});

test('地獄 V 套裝快選可混搭、回復、同步等級和來源。還原與分享沿用同一組試算結果',()=>{
  const source={...data,gear:JSON.parse(read('equipment.json'))};
  const a=mountOutfit('arch_bishop',source);
  a.choose('選擇裝備名稱',1602);
  const click=name=>a.all().find(x=>x.tag==='button'&&x.textContent===name).onclick();
  const current=()=>a.calls.at(-1);
  click('墮天深淵 6 件');
  assert.equal(current().stats.matk,31);
  assert.equal(current().stats.int,5);
  assert.equal(current().stats.general,18);
  assert.equal(current().stats.elite,30);
  assert.equal(current().stats.hpPct,6);
  a.choose('裝備部位','鞋子');
  assert.equal(a.find('鞋子 階級'),undefined);
  assert.equal(a.find('鞋子 取得周目'),undefined);
  assert.equal(a.find('鞋子 地獄套裝來源').value,'drop');
  const panel=Outfit.apply({...Model.defaults,matk:1000},current());
  assert.equal(panel.extraAttributes.int,5);
  assert.equal(panel.general,18);
  assert.equal(panel.elite,30);
  near(calc(current(),{boss:true}).normalHit/calc(current()).normalHit,1.30);
  a.choose('地獄套裝 兩件飾品','hell_dragon');
  click('套用選取部位');
  assert.equal(current().stats.general,9);
  assert.equal(current().stats.hpPct,10);
  click('復原上次快選');
  assert.equal(current().stats.general,18);
  a.choose('鞋子 地獄套裝來源','other');
  assert.equal(current().parts.sets[0].count,5);
  a.choose('鞋子 地獄套裝來源','exchange');
  a.all().find(x=>x.className==='ho-hell').open=true;
  a.choose('地獄套裝 頭飾與盔甲','hell_dragon');
  const saved=a.snapshot();
  const b=mountOutfit('arch_bishop',source);b.editor.restore(saved);
  assert.deepEqual(b.snapshot().gear,saved.gear);
  assert.deepEqual(b.snapshot().quick,{open:true,groups:['hell_dragon','','']});
  assert.equal(b.calls.at(-1).stats.general,18);
  const mixed=b.editor.preview('arch_bishop',{mode:'worldBoss'},saved);
  assert.equal(mixed.stats.hpPct,3);
  assert.equal(mixed.stats.elite,15);
  assert.equal(mixed.stats.int,5);
  assert.equal(Battle.equipmentHP(mixed,Defense,source.gear.frontier,'worldBoss'),3);
  const item=source.gear.items.find(i=>i.id===5227),o={gear:[]};
  Lab.equip(o,b.editor.gear,'arch_bishop',item);
  assert.equal(o.gear[0].tier,10);
  assert.equal(o.gear[0].hellSource,'drop');
});
