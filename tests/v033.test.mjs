import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import model from '../site/skill-model.js';
import forge from '../site/forge.js';
import gear from '../site/gear-bonus.js';
import combat from '../site/combat.js';
import sets from '../site/set-bonus.js';
import {combatData} from '../tools/build.mjs';

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const world=JSON.parse(read('world.json'));
const {skills,elements}=JSON.parse(read('skills.json'));
const equipment=JSON.parse(read('equipment.json'));
const gearModel=gear.create(equipment),sim=forge.create({...equipment,elements});
const hit=(options={},id='bash')=>model.elementHit(elements,skills.find(s=>s.id===id),
  {previous:true,chapter:true,forge:'fire',forgeLevel:10,...options});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);

test('109 關的鍛造適用範圍涵蓋三座試煉洞窟，劇情及季節活動待確認',()=>{
  const count={};
  for(const stage of world.stages){
    const area=model.forgeArea(stage,elements.forge.combat);
    assert.equal(world.forgeAreas[stage.id],area,stage.id);
    count[area]=(count[area]||0)+1;
  }
  assert.deepEqual(count,{chapter:79,region:13,excluded:9,pending:8});
  for(const id of ['solo_dg','solo_dg4','solo_dg5'])assert.equal(world.forgeAreas[id],'chapter');
  for(const id of ['sunken_story','prt_castle','xmas','louyang','c4f_dongzhi','c4f_newyear','c5f_frost','c5f_lunar'])
    assert.equal(world.forgeAreas[id],'pending');
  for(const mode of ['遠征副本','世界王','主戰場','公會戰','PvP','無盡之塔'])
    assert.equal(model.forgeArea({mode,chapter:1},elements.forge.combat),'excluded');
  assert.equal(hit({chapter:false,affinityOff:true}).forgeBonus,0);
});

test('七屬性十級的單持、配盾、雙手和同屬雙刀，增幅隨逐級表且不放大 GS',()=>{
  const base=[0,3,6,10,14,19,25,32,40,49,60];
  for(const attr of ['fire','water','wind','earth','holy','shadow','ghost']){
    for(let i=1;i<=10;i++){
      const main={forge:attr,forgeLevel:i};
      for(const grip of ['single','shield','two']){
        const x=hit({...main,grip,offForge:attr,offLevel:10,converter:'water',defense:'fire',level:3});
        assert.equal(x.attack,attr);
        assert.equal(x.chart,1);
        assert.equal(x.forgeBonus,1.75*base[i]);
        near(x.multiplier,1+base[i]*.0175);
      }
      for(let j=1;j<=10;j++){
        const x=hit({...main,grip:'dual',offForge:attr,offLevel:j});
        assert.equal(x.forgeBonus,base[i]+base[j]);
        assert.equal(x.canUpgrade,i<10);
        assert.equal(x.canUpgradeOff,j<10);
      }
      assert.equal(elements.forge.levels[i].gs,base[i]);
    }
  }
  for(const options of [{},{offForge:'water',offLevel:10},{forge:'',offForge:'fire',offLevel:10}]){
    const x=hit({grip:'dual',...options});
    assert.equal(x.pending,true);
    assert.equal(x.forgeBonus,0);
    assert.equal(x.canUpgradeOff,false);
  }
  assert.equal(hit({forgeLevel:11}),null);
  assert.equal(hit({grip:'dual',offForge:'fire',offLevel:-1}),null);
});

test('V0.33.1 無際的異屬轉換器取消鍛造，固定屬性需另選假設，歷史版保留原倍率',()=>{
  const boundless={chapter:false,region:true,defense:'earth',level:3};
  assert.equal(hit({...boundless,converter:'fire'}).forgeBonus,105);
  assert.equal(hit({...boundless,converter:'water'}).forgeBonus,0);
  assert.equal(hit({...boundless,legacy:true}).forgeBonus,60);
  for(const [skill,attr] of [['firebolt','fire'],['adoramus','holy']]){
    const x=hit({forge:attr},skill);
    assert.equal(x.conditional,true);
    assert.equal(x.forgeBonus,0);
    assert.equal(hit({forge:attr,fixedForge:true},skill).forgeBonus,105);
    assert.equal(hit({forge:attr,fixedForge:true,legacy:true},skill).forgeBonus,0);
  }
  const fixed=hit({...boundless,converter:'water',fixedForge:true},'firebolt');
  assert.equal(fixed.attack,'fire');
  assert.equal(fixed.forgeBonus,0);
  assert.equal(fixed.multiplier,2);
});

test('配裝判定使用實際可用的主副手，覆蓋 499 件武器與 27 面盾牌',()=>{
  const weapons=equipment.items.filter(o=>o.slot==='武器'),shields=equipment.items.filter(o=>o.slot==='盾牌');
  assert.equal(weapons.length,499);
  assert.equal(shields.length,27);
  for(const item of weapons){
    const hands=model.withHands({manualGrip:'dual'},gearModel.compute([{id:item.id}]));
    assert.equal(hands.grip,gearModel.isTwoHanded(item)?'two':'single',item.name);
    assert.equal(hit(hands).forgeBonus,item.starter?0:105);
  }
  for(const {id} of shields){
    assert.equal(gearModel.compute([{id:1104},{id}]).hands.grip,'shield');
    assert.equal(gearModel.compute([{id:1167},{id}]).hands.grip,'two');
    assert.ok(gearModel.compute([{id}]).hands.blocked);
  }
  const blades=gearModel.compute([{id:1104},{id:1105,slot:'盾牌'}],'guillotine_cross');
  assert.equal(blades.hands.grip,'dual');
  for(const id of [1250,1253,1261,1265]){
    const item=weapons.find(x=>x.id===id);
    assert.equal(item.type,'拳刃');
    assert.equal(gearModel.weaponType(item),'短劍');
  }
});

test('鍛造模擬選主手或副手皆可對照同屬雙刀，缺一把的結果不推算增幅',()=>{
  const item=equipment.items.find(x=>x.id===1104);
  const after={forge:'fire',forgeLevel:10};
  for(const forgeSlot of ['dual','offhand']){
    const settings={mode:'chapter',forgeSlot,otherForge:'fire',otherLevel:10};
    const x=sim.compare(item,{forge:'fire',forgeLevel:4},after,settings);
    assert.equal(x.before.hit.forgeBonus,74);
    assert.equal(x.after.hit.forgeBonus,120);
    near(x.gain,(2.2/1.74-1)*100);
    assert.equal(sim.compare(item,{},after,settings).gain,null);
    assert.equal(sim.compare(item,{},after,{...settings,otherForge:'water'}).gain,null);
  }
});

const data=combatData(world),{burn}=combat.effects(data,model);
const pair=(i,j)=>burn({ifrit:i,sealed:j,rate:100,damage:10000,event:1});
test('焰王全部 121 種卡等搭配均可啟動，火決定爆率係數，封火決定兩種比例和火柱',()=>{
  const fire=world.levels.rows[4430],seal=world.levels.rows[4487];
  const cards=[4430,4487].map(id=>world.cards.find(c=>c.id===id));
  const rule=world.sets.filter(x=>x.id==='pair-4487');
  assert.equal(rule.length,1);
  assert.equal(data.tiers.length,11);
  assert.deepEqual(data.tiers,world.levels.tiers[fire.levels]);
  assert.deepEqual(data.tiers,world.levels.tiers[seal.levels]);
  for(let i=0;i<11;i++)for(let j=0;j<11;j++){
    const applied=sets.evaluate(rule,[{card:cards[0],index:i},{card:cards[1],index:j}]);
    assert.equal(applied.rows[0].active,true);
    const x=pair(i,j);
    assert.equal(x.pair,true);
    const base=10000*(1+seal.effect[5][j]/100);
    near(x.soul,100*seal.effect[4][j]*(1+fire.effect[2][i]/100));
    near(x.fire,base*(seal.effect[2][j]/100));
    assert.equal(x.pillar,Math.round(base*(seal.effect[3][j]/100)));
  }
});

test('雙改⁵基準、兩組玩家配法和反向配法與頁面一致，成本分界只比較升級增量',()=>{
  const html=read('myths.html');
  const amount=(a,b)=>{const x=pair(a,b);return x.added+x.pillar};
  assert.deepEqual(data.tiers.slice(5,8),['改⁵','改⁵+1','改⁵+2']);
  for(const [i,start,fire,seal,lead,ratio] of [[5,27676.875,33026.25,62508.75,'89.27','6.51'],
    [6,73207.5,88185.75,141481.93,'60.44','4.56']]){
    near(amount(i,i),start);
    near(amount(i+1,i),fire);
    near(amount(i,i+1),seal);
    assert.equal(((seal/fire-1)*100).toFixed(2),lead);
    assert.equal(((seal-start)/(fire-start)).toFixed(2),ratio);
    for(const value of [start,fire,seal])assert.ok(html.includes(value.toLocaleString('zh-TW',{maximumFractionDigits:2})));
    assert.ok(html.includes(lead+'%')&&html.includes(ratio+' 倍'));
  }
  assert.match(html,/6 張火、2 張封火/);
  const current=amount(6,5);
  near(amount(6,6)-current,40181.25);
  near(amount(7,5)-current,7489.125);
  assert.match(html,/data-example="raiseSeal">40,181\.25/);
  assert.match(html,/data-example="raiseFire">7,489\.13/);
  assert.match(html,/現行費率與每日合成上限待確認/);
});

test('焰王從改⁵到改⁵+5 的 36 種配卡可雙向查閱，逐階差額與增幅以原值比較',()=>{
  const html=read('myths.html');
  const tables=[...html.matchAll(/<table data-rank="(fire|seal)-(\d)"( hidden)?>([\s\S]*?)<\/table>/g)];
  assert.equal(tables.length,12);
  assert.equal(tables.filter(m=>!m[3]).length,1);
  const seen=new Map();
  const format=n=>Number(n.toFixed(7)).toLocaleString('zh-TW',{maximumFractionDigits:2});
  for(const [,side,level,hidden,body] of tables){
    assert.equal(!hidden,side==='fire'&&level==='0');
    const rows=[...body.matchAll(/<tr><th scope="row">([^<]+)<\/th>(.*?)<\/tr>/g)];
    assert.equal(rows.length,6);
    let prior=0;
    for(const [k,[,label,row]] of rows.entries()){
      const i=5+(side==='fire'?Number(level):k),j=5+(side==='fire'?k:Number(level));
      const key=i+','+j;
      seen.set(key,(seen.get(key)||0)+1);
      const r=pair(i,j),sum=r.added+r.pillar;
      assert.equal(label,data.tiers[5+k]);
      const cells=[...row.matchAll(/<td>(.*?)<\/td>/g)].map(m=>m[1].replace(/<[^>]+>/g,''));
      const gain=prior?'+'+format(sum-prior)+'+'+format((sum/prior-1)*100)+'%':'基準';
      assert.deepEqual(cells,[format(r.added),format(r.pillar),format(sum),gain],key);
      prior=sum;
    }
  }
  assert.equal(seen.size,36);
  for(const n of seen.values())assert.equal(n,2);
});
