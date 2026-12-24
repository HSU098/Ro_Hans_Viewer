import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {compile} from '../tools/build.mjs';
import book from '../site/skills.js';
import calc from '../site/calculator.js';
import model from '../site/skill-model.js';
import outfit from '../site/outfit.js';
import projection from '../site/projection.js';
import createPlanner from '../site/talents.js';
const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8');
const db=JSON.parse(read('skills.json'));
const {skills,jobs}=db;
const get=id=>skills.find(s=>s.id===id);
const find=o=>book.find(db,o);
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' ≠ '+b);
test('能力值估算套用配點、裝備及卡片，實際值只覆蓋指定欄，保留技能專屬增幅',()=>{
 const attributes={str:50,agi:20,dex:30,int:109,vit:10,luk:10};
 const input=outfit.apply({...model.defaults,attributes,derive:true,stat2:true,agi:20,dex:30,luk:10},
   {enabled:true,stats:{atk:60,matk:80,luk:10,dex:10,int:12,crit:12,general:30,repeat:5,haste:10},multiplier:1.2,cooldownMultiplier:.95});
 const shared={crit:.1,repeat:.05,general:.2,cd:.12};
 const initial=model.panelValues(input,shared);
 assert.equal(initial.atk,210);assert.equal(initial.matk,428);assert.equal(initial.rangedAtk,230);
 near(initial.crit,31);near(initial.critical,163);near(initial.repeat,15);
 const actual={crit:0,repeat:100,matk:320,haste:25,general:0,luk:40};
 const applied=model.applyPanel(input,actual,shared);
 const panel=model.panelValues(applied,shared);
 for(const [k,n] of Object.entries(actual))near(panel[k],n);
 assert.equal(panel.critical,166);assert.equal(panel.atk,initial.atk);
 const v=model.simulate(get('adoramus'),applied,{...shared,crit:shared.crit+.15});
 near(v.odds.rate,.15);near(v.odds.twice,1);near(v.haste,.25);
 near(v.power,model.attackPower(320,1));
 assert.equal(applied.loadoutFactor,1.2);assert.equal(applied.loadoutCooldown,.95);
 assert.deepEqual(model.panelValues(input,shared),initial);
});
test('沒有套用六圍時，實際六圍仍能取代裝備提供的部分，不重加裝備 INT 或 DEX',()=>{
 const input=outfit.apply({...model.defaults},{enabled:true,stats:{int:12,matk:20,dex:5,luk:2}});
 const updated=model.applyPanel(input,{int:40,dex:60,luk:10});
 const v=model.panelValues(updated);
 assert.equal(v.matk,140);assert.equal(v.rangedAtk,180);
 near(v.repeat,6.5);near(v.crit,6);
 assert.equal(model.panelValues(model.applyPanel(input,{matk:0})).matk,0);
});
test('十字撕裂斬單王一擊，迴旋僅增幅本次直擊，追加刀刃只增加不同目標',()=>{
 const s=get('cross_ripper_slasher'),c=jobs.find(j=>j.id===s.job);
 const planner=createPlanner(JSON.parse(read('talents.json')),jobs,db.version);
 const {plan}=planner.parse('#talents?v=0.34.0&job=guillotine_cross&branch=0&lv=70&p=0.0.1-0.1.1-0.2.5-0.3.5-0.4.5-0.16.3-0.21.2');
 const talent=planner.effects(new Map([[c.id,plan]]),c.id,s);
 assert.equal(talent.extraTargets,2);
 assert.equal(talent.learned,true);
 const t={...talent,dmg:.24,critical:.3};
 const item={s,c,t,baseJob:'thief',result:model.project(s,{bonus:20,repeat:100},t)};
 assert.equal(s.value,71);
 assert.equal(s.cd,7);
 for(const raid of [false,true]){
   const hit=spin=>projection.singleCast(item,{raid,spin});
   const base=hit(0);
   assert.equal(base.count,1);
   for(let n=0;n<=5;n++){
     const row=hit(n);
     for(const key of ['normalHit','criticalHit','normalFull','criticalFull','hit','full'])near(row[key],base[key]*(1+.12*n));
     near(row.normalHit,row.normalFull);
     near(projection.predict(item,{raid,spin:n}).cast,base.full*2);
   }
   for(const invalid of [-1,.5,6,NaN])assert.equal(hit(invalid),null);
 }
 const cutter=get('rolling_cutter');
 const other={...item,s:cutter,result:model.project(cutter,{},t)};
 assert.deepEqual(projection.singleCast(other,{spin:5}),projection.singleCast(other));
 assert.equal(projection.singleCast({...item,t:{learned:false}},{spin:5}),null);
});
test('同版資料只保留白名單欄位，40 職業、246 招，天賦分支可回查',()=>{
 assert.equal(db.source,'https://ro.hans-webgametw.com/');
 assert.equal(db.version,JSON.parse(read('cards.json')).version);
 assert.equal(new Set(jobs.map(j=>j.id)).size,40);
 assert.equal(new Set(skills.map(s=>s.id)).size,246);
 assert.equal(skills.length,246);
 assert.deepEqual([1,2,3].map(n=>jobs.filter(j=>j.stage===n).length),[10,14,16]);
 assert.deepEqual([1,2,3].map(n=>skills.filter(s=>jobs.find(j=>j.id===s.job).stage===n).length),[66,84,96]);
 assert.equal(skills.filter(s=>s.cast>0).length,42);
 assert.equal(skills.filter(s=>s.value>0).length,201);
 assert.equal(skills.filter(s=>s.support).length,44);
 assert.equal(skills.filter(s=>s.model).length,133);
 assert.deepEqual(skills.filter(s=>s.value===null&&!s.support).map(s=>s.id),['abracadabra']);
 for(const j of jobs){
  assert.deepEqual(Object.keys(j).sort(),'aliases factors id name normal parent raid stage'.split(' '));
  assert(j.normal>0&&j.raid>0&&j.name&&skills.some(s=>s.job===j.id));
  if(j.parent)assert(jobs.some(p=>p.id===j.parent&&p.stage<j.stage));
  for(const [k,v] of Object.entries(j.factors))assert(get(k)&&v.length===3&&v.every(n=>Number.isFinite(n)&&n>0));
 }
 for(const s of skills){
  assert.deepEqual(Object.keys(s).sort(),'area base cast castKind cd element id job model name note rankStep scale stat support type unit value'.split(' ').sort());
  assert.match(s.id,/^[a-z_0-9]+$/);
  assert(s.name&&s.note&&s.cd>0&&s.cast>=0);
  assert.equal(Boolean(s.castKind),s.cast>0);
  assert(s.value===null||Number.isFinite(s.value)&&s.value>=0);
  if(s.model)assert(!s.support&&s.value>0&&s.base>0);
  if(s.base!==null)assert(Math.abs(s.base*s.scale-s.value)<.001);
  assert.doesNotMatch(JSON.stringify(s),/https?:|[<>{}]{2}|document\.|=>|\bfunction\b|autho[r]ization|cookie|password|token/i);
 }
});
test('依職業、前置、職業別名、類型、冷卻排序與同名技能查詢',()=>{
 assert.equal(find({job:'wizard'}).length,6);
 assert.equal(find({job:'wizard',lineage:true}).length,15);
 assert.equal(find({job:'warlock',lineage:true}).length,21);
 assert.equal(find({job:'super_novice'}).length,50);
 assert.equal(find({job:'super_novice',model:true}).length,40);
 assert.equal(find({q:'舞孃'}).length,6);
 assert.deepEqual(find({q:'魔法師　火箭術',casting:true,job:'mage'}).map(s=>s.id),['firebolt']);
 assert.deepEqual(find({q:'盾擊',job:'crusader',lineage:true}).filter(s=>s.name==='盾擊').map(s=>s.id),['shield_bash','shield_charge']);
 const a=find({sort:'cd',type:'aoe'});assert(a.every((s,i)=>i===0||s.cd>=a[i-1].cd));
 assert.deepEqual(find({q:'<script>'}),[]);
});
test('首批三招及補償、詠唱、急速、連發與同池增傷',()=>{
 for(const [id,value,cd,cast] of [['bash',300,5,0],['double_strafe',56,3,0],['firebolt',59.265,6,1.9]]){
  const s=get(id);assert.deepEqual([s.value,s.cd,s.cast],[value,cd,cast]);assert.equal(s.scale,1.5);
 }
 const calcSkill=(id,p)=>book.simulate(get(id),p);
 near(calcSkill('bash',{bonus:50}).gain,100*.20/1.5);
 near(calcSkill('double_strafe',{aspect:1,rarity:2}).gain,9);
 const bolt=calcSkill('firebolt',{dex:50,haste:20,aspect:1,shots:5});
 near(bolt.cast,.95);near(bolt.before,5);near(bolt.after,6/1.26);
 near(bolt.gain,100*(1.2*5.95/(6/1.26+.95)-1));
 near(calcSkill('firebolt',{}).gain,140);
 near(calcSkill('firebolt',{shots:5}).gain,44);
 near(calcSkill('soul_strike',{shots:3}).gain,60);
 near(calcSkill('comet',{dex:150}).cast,0);
 near(calcSkill('comet',{dex:75,castHaste:100}).cast,get('comet').cast/4);
 assert.deepEqual(skills.filter(s=>s.rankStep).map(s=>s.id).sort(),['coldbolt','earth_spike','esma','firebolt','lightning','soul_strike']);
});
test('所有適用技能檢查 8 個一般強化組合，特殊技能不回填推測增幅',()=>{
 for(const s of skills)for(const aspect of [0,1])for(const rarity of [0,1,2,3]){
  const a=book.simulate(s,{aspect,rarity,shots:s.id==='soul_strike'?3:1});
  if(s.model)assert(Number.isFinite(a.gain)&&a.gain>0);
  else assert.equal(a.gain,null);
 }
 for(const p of [{shots:0},{shots:1.2},{bonus:-100},{haste:NaN},{rarity:4},{dex:-1}])assert.equal(book.simulate(get('bash'),p),null);
});
test('火箭術五發升六發的 44% 代入 30% 原占比，整體提升 13.2%',()=>{
 const {gain}=book.simulate(get('firebolt'),{shots:5});
 const r=calc.compute({mode:'percent',amounts:[30,20],gains:[gain.toFixed(6),20],costs:[1,1]});
 assert.equal(calc.plain(r.options[0].overall),'13.2');
 assert.equal(calc.fmt(r.options[0].afterShares[0]),'38.16');
 assert.equal(r.options[0].newDps,null);
});
test('單一敵人全中時，環射逐發計算，折返投射物去回各算一段',()=>{
 const base={huuma:2,spear_boomerang:2,shield_boomerang:2,axe_boomerang:2,kunai_splash:16,round_trip:24};
 for(const [id,count] of Object.entries(base)){
   const s=get(id),r=model.simulate(s);
   assert.equal(r.count,count,id);
   near(r.weight,model.simulate(s,{shots:1}).weight*count);
 }
});
test('17 個天賦按投入點數增加全中段數，保留盾牌條件及終階增傷',()=>{
 const trees=JSON.parse(read('talents.json'));
 const cases=[
   ['spear_boomerang',2,2],['shield_boomerang',2,2],['axe_boomerang',2,2],['round_trip',24,8],['kunai_splash',16,4],
   ['jupitel_thunder'],['venom_knife'],['acid_terror'],['acid_terror',1,1,.35],['full_moon_kick',1,1,.30],
   ['rolling_cutter'],['aimed_bolt'],['cannon_spear'],['ignition_break'],['wind_cutter'],['knuckle_arrow'],['comet']
 ];
 for(const [id,base=1,extra=1,dmg] of cases){
   const s=get(id);
   const n=trees[s.job].flatMap(b=>b.nodes).find(n=>n.skill===id&&n.hits&&n.dmg===dmg);
   assert.equal(n?.hits,extra,id);
   assert.match(n.desc,/全中同一敵人/);
   if(id==='shield_boomerang')assert.match(n.desc,/需裝備盾牌/);
   for(let i=1;i<=n.max;i++){
     const r=model.project(s,{}, {hits:i*n.hits,dmg:i*(n.dmg??0)});
     assert.equal(r.raw.count,base,id);
     assert.equal(r.count,base+extra*i,id);
     near(r.factor,r.count/base*(1+(dmg??0)*i));
   }
 }
});
test('往返射擊加裝子彈點滿，20 發全中同一敵人共 40 段',()=>{
 const planner=createPlanner(JSON.parse(read('talents.json')),jobs,db.version);
 const s=get('round_trip'),plan=planner.empty(s.job);
 plan.points={'0:s1':1,'0:p0':5,'0:p1':5,'0:p2':5,'0:s1a1':3,'0:s2':1,'0:s2a1':2};
 assert.equal(planner.rules.validate(s.job,plan.points),'');
 const tal=planner.effects(new Map([[s.job,plan]]),s.job,s);
 assert.equal(tal.hits,16);
 assert.equal(model.simulate(s,{},tal).count,40);
});
function strike(id,params,tal={},settings={boss:false}){
 const s=get(id),c=jobs.find(j=>j.id===s.job);
 const result=model.project(s,{...params,boss:settings.boss,stage:c.stage},tal);
 const item={s,c,result,t:{learned:true,...tal}};
 const x=projection.singleCast(item,settings);
 near(projection.predict(item,settings).cast,x.full*(1+Math.min(1,(params.repeat||0)/100)));
 return x;
}
function checkDamage(x,normal,critical,count,rate){
 assert.equal(x.count,count);
 near(x.normalHit,normal);near(x.criticalHit,critical);
 near(x.normalFull,normal*count);near(x.criticalFull,critical*count);
 near(x.hit,x.normalHit*(1-rate)+x.criticalHit*rate);
 near(x.full,x.normalFull*(1-rate)+x.criticalFull*rate);
}
test('爆擊率從 0% 到 100% 只改變期望，雙重施放不增加單次一般或爆擊傷害',()=>{
 for(const crit of [0,35,100])for(const repeat of [0,100]){
   const x=strike('firebolt',{shots:5,crit,critical:160,repeat});
   checkDamage(x,59.265,59.265*1.6,5,crit/100);
 }
});
test('爆率溢出只加在爆擊，雙重與穿透溢出同時加在一般及爆擊',()=>{
 const x=strike('round_trip',{crit:110,critical:160,repeat:110,pierce:90,ov:true});
 const base=57*1.25*1.26;
 // 爆率溢出 +0.5，雙重和穿透合計溢出 +1.25。
 checkDamage(x,base*2.25,base*3.35,24,1);
});
test('對王和遠征修正同時套用兩種傷害，天賦增發以未取整單段值計算全中合計',()=>{
 const settings={boss:true,raid:true,lane:.3,correction:.85};
 const params={crit:25,critical:160,elite:20};
 const base=57*1.2*1.4*6.71*.3*.85;
 checkDamage(strike('round_trip',params,{},settings),base,base*1.6,24,.25);
 const x=strike('round_trip',params,{hits:16,crit:.1,critical:.2},settings);
 checkDamage(x,base,base*1.8,40,.35);
});
test('天使之光的每跳與法陣全中分列，滿點增傷、不死修正及完整秒數各計一次',()=>{
 const x=strike('signum_crucis',{fieldEstimate:true,crit:50,critical:200},
   {dmg:.3,fieldDuration:.45},{boss:true,enemyId:'ancient_mummy'});
 const base=9*1.3*1.21*3;
 checkDamage(x,base,base*2,8,.5);
});
test('十種攻防屬性、四級相剋表共 400 筆，可估技能皆有攻擊來源',()=>{
 const {elements}=db;
 assert.deepEqual(Object.values(elements.names),['無','水','地','火','風','毒','聖','暗','念','不死']);
 assert.deepEqual(elements.raids,['raid_r4','raid_r6']);
 assert.equal(elements.cap,3);
 assert.equal(Object.keys(elements.skills).length,131);
 for(const id of Object.keys(elements.skills))assert.ok(get(id));
 const all=Object.keys(elements.names);
 for(const s of skills.filter(model.direct)){
   assert.ok([...all,'weapon'].includes(model.elementType(elements,s)),s.id);
 }
 const rows=[];
 for(const weapon of all)for(const defense of all)for(const level of [1,2,3,4]){
   const x=model.elementHit(elements,get('bash'),{weapon,defense,level});
   assert.equal(x.attack,weapon);
   assert.equal(x.multiplier,elements.chart[weapon][defense][level-1]);
   rows.push(x.multiplier);
 }
 assert.equal(rows.length,400);
 assert.deepEqual([0,.25,.5,.75,1,1.25,1.5,1.75,2].map(k=>rows.filter(v=>v===k).length),[65,35,31,38,179,15,11,12,14]);
 assert.deepEqual(elements.chart.water.fire,[1.5,1.75,2,2]);
 assert.deepEqual(elements.chart.neutral.ghost,[.25,.25,0,0]);
});
test('V0.33.1 技能固定屬性、轉換器、鍛造與原有武器依命中來源判定，防禦等級錯誤不猜測',()=>{
 const scenario={previous:true,weapon:'wind',forge:'fire',converter:'water',defense:'fire',level:3};
 const hit=(id,overrides)=>model.elementHit(db.elements,get(id),{...scenario,...overrides});
 assert.equal(hit('firebolt').attack,'fire');
 assert.equal(hit('firebolt').multiplier,0);
 assert.equal(hit('envenom').attack,'poison');
 assert.equal(hit('bash').source,'轉換器');
 assert.equal(hit('bash').multiplier,2);
 assert.equal(hit('bash',{converter:''}).source,'鍛造');
 assert.equal(hit('bash',{converter:''}).multiplier,0);
 assert.equal(hit('bash',{converter:'',forge:''}).attack,'wind');
 assert.equal(hit('ignition_break').attack,'water');
 assert.equal(hit('arcane_shot').attack,'ghost');
 assert.ok(find({q:'毒屬性'}).includes(get('envenom')));
 assert.ok(find({q:'隨武器屬性'}).includes(get('bash')));
 for(const invalid of [{level:0},{level:1.5},{level:5},{level:null},{defense:'待確認'},{weapon:'other',forge:'',converter:''},
   {floor:-1},{floor:1.01},{cap:.5},{cap:4},{cap:NaN},{floorScope:'extra'}])assert.equal(hit('bash',invalid),null);
});
test('無際鍛造的單持增幅，0 點還原武器，先乘鍛造再取保底及上限',()=>{
 const hit=(overrides={})=>model.elementHit(db.elements,get('bash'),{
   region:true,weapon:'wind',forge:'water',forgeLevel:10,defense:'fire',level:3,...overrides});
 assert.equal(hit().forgeBonus,105);
 assert.equal(hit().multiplier,3); // 2 × 2.05 exceeds cap
 assert.equal(hit({converter:'water',level:1}).multiplier,3);
 assert.equal(hit({converter:'neutral'}).attack,'water');
 assert.equal(hit({converter:'neutral',forge:''}).attack,'wind');
 assert.equal(hit({converter:'fire'}).forgeBonus,105);
 assert.equal(hit({converter:'fire'}).multiplier,3);
 assert.equal(hit({forgeSlot:'offhand'}).attack,'wind');
 assert.equal(hit({forgeSlot:'offhand',converter:'water'}).multiplier,2);
 assert.equal(hit({region:false}).attack,'wind');
 assert.equal(hit({forgeLevel:0,forgeBonus:49}).multiplier,2);
 assert.equal(hit({defense:'water',boss:true,floor:.35,floorScope:'all'}).multiplier,.35);
 assert.equal(hit({defense:'water'}).multiplier,0);
 for(let forgeLevel=1;forgeLevel<10;forgeLevel++){
   const expected=[0,3,6,10,14,19,25,32,40,49][forgeLevel]*1.75;
   assert.equal(hit({forgeLevel}).forgeBonus,expected);
   assert.equal(hit({forgeLevel,converter:'fire'}).multiplier,Math.min(3,2*(1+expected/100)));
   assert.equal(hit({forgeLevel,forgeBonus:13.5}).multiplier,Math.min(3,2*(1+expected/100)));
 }
 for(const forgeLevel of [1.1,-1,NaN,11])assert.equal(hit({forgeLevel}),null);
 for(const forge of ['poison','undead','constructor'])assert.equal(hit({forge}),null);
});
test('V0.33.1 無際固定技能只比較相剋倍率，平手保留原屬性，不享鍛造也不套用於召喚物',()=>{
 const hit=(overrides={},s=get('firebolt'))=>model.elementHit(db.elements,s,{
   previous:true,region:true,converter:'water',forge:'water',forgeLevel:10,defense:'fire',level:3,...overrides});
 assert.equal(hit().attack,'water');
 assert.equal(hit().multiplier,2);
 assert.equal(hit().forgeBonus,0);
 assert.equal(hit().comparison.own.multiplier,0);
 assert.equal(hit({defense:'earth'}).attack,'fire');
 assert.equal(hit({defense:'earth',forge:'fire'}).multiplier,2);
 assert.equal(hit({defense:'fire',level:1,boss:true,floor:1,floorScope:'all',cap:1}).attack,'fire');
 assert.equal(hit({defense:'neutral'}).source,'技能');
 assert.equal(hit({converter:'neutral'}).attack,'fire');
 assert.equal(hit({region:false}).attack,'fire');
 assert.equal(hit({}, {id:'pet_test'}).attack,'neutral');
 assert.equal(hit({converter:'missing'}),null);
});
test('免疫、攻擊類型保底及倍率上限同時套用單段、全中及平均值，不累乘雙重',()=>{
 const matchup=overrides=>model.elementHit(db.elements,get('bash'),{defense:'ghost',level:3,floor:.35,...overrides});
 assert.equal(matchup({}).multiplier,0);
 assert.equal(matchup({boss:true}).multiplier,.35);
 assert.equal(matchup({weapon:'fire',defense:'fire',boss:true}).multiplier,0);
 assert.equal(matchup({weapon:'fire',defense:'fire',boss:true,floorScope:'all'}).multiplier,.35);
 assert.equal(matchup({weapon:'fire',defense:'earth',cap:1.5}).multiplier,1.5);
 for(const level of [1,2,3,4])for(const defense of ['fire','earth']){
   const {multiplier}=model.elementHit(db.elements,get('firebolt'),{defense,level});
   const normal=59.265*multiplier;
   checkDamage(strike('firebolt',{shots:5,crit:25,critical:180,repeat:100},{},{boss:false,affinity:multiplier}),normal,normal*1.8,5,.25);
 }
 const s=get('firebolt'),c=jobs.find(j=>j.id===s.job);
 for(const affinity of [NaN,-1,null])assert.equal(projection.singleCast({s,c,result:model.simulate(s),t:{learned:true}},{affinity}),null);
});
test('試算從一般單體切到無際篇章及遠征，依目標帶入屬性，切回舊章不殘留',()=>{
 const stages=[{id:'raid_r4',name:'尼德霍格之巢',mode:'遠征副本',bosses:['nidhoggrs_shadow']},
   {id:'new',name:'範例',mode:'無際篇章',region:'馬來亞',bosses:['fixture']},
   {id:'old',name:'範例',mode:'一般',bosses:['fixture']}];
 const bosses=[{id:'fixture',name:'指定敵人',element:'火',elementLv:3},{id:'nidhoggrs_shadow',name:'尼德霍格之影'}];
 const controls=new Map();
 function make(tag){
   return {tag,children:[],value:'',validity:{valid:true},classList:{add(){}},
     get selectedOptions(){return this.children.filter(x=>x.value===this.value)},
     get valueAsNumber(){return this.value===''?NaN:Number(this.value)},
     setAttribute(k,v){this[k]=v;if(k==='aria-label')controls.set(v,this)},
     append(n){if(!this.children.length&&tag==='select')this.value=n.value;this.children.push(n);n.parentElement=this},
     replaceChildren(){this.children=[];this.value=''},
     querySelector(tag){return this.children.find(c=>c.tag===tag)}};
 }
 const root=make('section');
 const ctx={root,build:make('div'),api:{jobs,elements:db.elements},window:{HansTalents:{skillIcon:()=>make('img')}},
   Option:class{constructor(name,value){this.value=value}},
   document:{createElement:make,getElementById:()=>({textContent:JSON.stringify({stages,bosses})})}};
 const s=get('bash'),c=jobs.find(j=>j.id===s.job);
 const item={s,c,stat:{jobBoost:{factor:1}},enabled:true,result:model.project(s,{crit:0,critical:200},{}),t:{learned:true,applied:[],omitted:[]}};
 ctx.api.canLink=(id,skill)=>id===c.id&&skill===s.id;
 ctx.api.calculate=()=>item;
 const ui=runInNewContext(['skill-model.js','raid.js','projection.js'].map(read).join('\n')+'\nHansProjection.mount(root,api,build)',ctx);
 ui.refresh(c,[item]);
 const el=label=>controls.get(label);
 const choose=(label,value)=>{el(label).value=value;el(label).onchange()};
 const values=table=>table.children[1].children.flatMap(row=>row.children.slice(1).map(td=>Number(td.textContent.replaceAll(',',''))));
 const numbers=()=>{
   const details=values(el('單次施放的單段與全中總傷害'));
   assert.deepEqual(values(el('即時單段與全中總傷害')),details);
   return details;
 };
 const initial=numbers();
 assert.deepEqual(initial,[492,984,492,984]);
 const output=el('即時傷害').children[1];
 assert.equal(output.hidden,false);
 el('收合即時傷害').onclick();
 const collapsed=JSON.parse(JSON.stringify(ui.snapshot()));
 assert.equal(collapsed.liveCollapsed,true);
 el('展開即時傷害').onclick();
 ui.restore(collapsed);ui.refresh(c,[item]);
 assert.equal(output.hidden,true);
 ui.restore({});ui.refresh(c,[item]);
 assert.equal(output.hidden,false);
 ctx.api.calculate=()=>({...item,t:{...item.t,learned:false}});
 ui.refresh(c,[item]);
 assert.equal(output.querySelector('table'),undefined);
 assert.match(output.children[0].textContent,/尚未學習/);
 ctx.api.calculate=()=>({...item,setup:{parts:{entries:[]},plan:{extras:['測試缺孔'],strict:false}}});
 ui.refresh(c,[item]);
 assert.match(output.children[1].textContent,/缺孔卡片仍計入/);
 ctx.api.calculate=()=>item;
 choose('輸出目標','boss');choose('關卡模式','無際篇章');
 assert.equal(el('敵人防禦屬性').value,'fire');
 assert.equal(el('防禦屬性等級').value,'3');
 choose('有效轉換器','water');
 assert.deepEqual(numbers(),initial.map(x=>x*2));
 choose('鍛造屬性','water');choose('主手鍛造等級','10');
 assert.deepEqual(numbers(),initial.map(x=>x*3));
 choose('持武方式','dual');
 assert.deepEqual(numbers(),initial.map(x=>x*2));
 choose('持武方式','single');choose('有效轉換器','neutral');
 assert.deepEqual(numbers(),initial.map(x=>x*3));
 choose('主手鍛造等級','4');
 const expectedHit=factor=>initial.map(x=>Number((x*factor).toFixed(3)));
 assert.deepEqual(numbers(),expectedHit(2.49));
 assert.equal(el('主手鍛造增傷 %'),undefined);
 assert.deepEqual(el('鍛造屬性').children.map(o=>o.value),['','water','earth','fire','wind','holy','shadow','ghost']);
 choose('主手鍛造等級','5');
 assert.deepEqual(numbers(),expectedHit(2.665));
 choose('主手鍛造等級','4');
 const forged=JSON.parse(JSON.stringify(ui.snapshot()));
 const oldOffhand=JSON.parse(JSON.stringify(forged));
 delete oldOffhand.target.offForge;delete oldOffhand.target.offLevel;delete oldOffhand.target.grip;
 oldOffhand.target.forgeSlot='offhand';
 ui.restore(oldOffhand);ui.refresh(c,[item]);
 assert.equal(el('持武方式').value,'dual');
 assert.equal(el('鍛造屬性').value,'');
 assert.equal(el('主手鍛造等級').value,'0');
 assert.equal(el('副手鍛造屬性').value,forged.target.forge);
 assert.equal(el('副手鍛造等級').value,'4');
 choose('主手鍛造等級','0');choose('鍛造屬性','');
 ui.restore(forged);ui.refresh(c,[item]);
 assert.equal(el('主手鍛造等級').value,'4');
 assert.deepEqual(numbers(),expectedHit(2.49));
 const legacy=JSON.parse(JSON.stringify(forged));
 delete legacy.target.forgeLevel;delete legacy.target.forgeSlot;delete legacy.forgeRates;
 legacy.target.defense='';legacy.target.level='';legacy.target.converter='';
 ui.restore(legacy);ui.refresh(c,[item]);
 assert.equal(el('敵人防禦屬性').value,'fire');
 assert.equal(el('主手鍛造等級').value,'0');
 assert.deepEqual(numbers(),initial.map(x=>x*2));
 ui.restore({...forged,forgeRates:{'4':'100'}});ui.refresh(c,[item]);
 assert.deepEqual(numbers(),expectedHit(2.49));
 assert.equal(ui.snapshot().forgeRates,undefined);
 ui.restore(forged);ui.refresh(c,[item]);
 const fixed=get('firebolt'),mage=jobs.find(j=>j.id===fixed.job);
 const magic={...item,s:fixed,c:mage,result:model.project(fixed,{crit:0,critical:200,shots:1},{})};
 ctx.api.calculate=()=>magic;
 ui.refresh(mage,[magic]);
 assert.equal(el('有效轉換器').parentElement.hidden,false);
 assert.equal(el('主手鍛造等級').parentElement.hidden,false);
 const spellByWeapon=numbers();
 assert.ok(spellByWeapon.every(n=>n>0));
 choose('有效轉換器','water');
 assert.deepEqual(numbers(),spellByWeapon);
 assert.ok(numbers().every(n=>n>0));
 assert.match(root.children.at(-1).children[1].textContent,/技能（火）×0.*轉換器（水）×2.49.*採用轉換器/);
 ctx.api.calculate=()=>item;
 ui.refresh(c,[item]);
 choose('有效轉換器','fire');
 assert.deepEqual(numbers(),expectedHit(2.49));
 choose('主手鍛造等級','0');choose('鍛造屬性','');
 choose('關卡模式','一般');
 assert.deepEqual(numbers(),initial);
 choose('關卡模式','遠征副本');
 assert.equal(el('屬性相剋').value,'off');
 choose('屬性相剋','on');
 assert.equal(el('敵人防禦屬性').value,'');
 assert.match(root.children.at(-1).children.at(-1).textContent,/屬性倍率待確認/);
 choose('敵人防禦屬性','neutral');choose('防禦屬性等級','1');
 assert.equal(el('有效轉換器').parentElement.hidden,true);
 choose('有效轉換器','shadow');
 choose('武器原有屬性','shadow');
 assert.deepEqual(numbers(),[0,0,0,0]);
 choose('有效轉換器','holy');
 choose('武器原有屬性','holy');
 assert.deepEqual(numbers(),[324,648,324,648]);
 const readDeal=()=>JSON.stringify(ui.current().link.params.expedition);
 const beforeDraw=readDeal();
 choose('遠征等級','100');
 assert.equal(readDeal(),beforeDraw);
 el('隨機選強化').onclick();
 const firstDraw=readDeal();
 assert.notEqual(firstDraw,beforeDraw);
 choose('遠征等級','80');
 const ban=el('放逐'+s.name);
 ban.checked=true;ban.onchange();
 assert.equal(readDeal(),firstDraw);
 const pendingDraw=JSON.parse(JSON.stringify(ui.snapshot()));
 ui.restore(pendingDraw);ui.refresh(c,[item]);
 assert.equal(readDeal(),firstDraw);
 assert.equal(el('遠征等級').value,'80');
 assert.equal(el('放逐'+s.name).checked,true);
 el('隨機選強化').onclick();
 assert.equal(readDeal(),beforeDraw);
 choose('選牌方式','manual');
 const bonus=el('同技增傷 %（不含天賦）');
 bonus.value='13.25';bonus.oninput();
 const saved=JSON.parse(JSON.stringify(ui.snapshot()));
 choose('輸出目標','normal');
 assert.deepEqual(numbers(),initial);
 choose('關卡模式','一般');
 bonus.value='0';bonus.oninput();
 ui.restore(saved);ui.refresh(c,[item]);
 assert.equal(el('輸出目標').value,'boss');
 assert.equal(el('關卡或副本').value,'raid_r4');
 assert.equal(el('目標頭目').value,'nidhoggrs_shadow');
 assert.equal(el('有效轉換器').value,'holy');
 assert.equal(bonus.value,'13.25');
 assert.deepEqual(numbers(),[324,648,324,648]);
 saved.target.converter='unknown';
 saved.target.correction='-1';
 saved.bySkill[c.id+'/'+s.id].bonus='1000001';
 saved.byJob[c.id]='missing';
 ui.restore(saved);ui.refresh(c,[item]);
 assert.equal(bonus.value,'0');
 assert.equal(el('要試算的技能').value,s.id);
 assert.equal(Number(el('額外傷害倍率').value),1);
 assert.deepEqual(numbers(),[324,648,324,648]);
});
test('本機版查表與 JSON 一致，所有必要資源都能離線使用',()=>{
 const html=read('skills.html').replaceAll('\r\n','\n');
 assert.equal(compile().skills,html);
 assert.deepEqual(JSON.parse(html.match(/id="skill-data">([\s\S]*?)<\/script>/)[1]),db);
 assert.match(read('boss.html'),/href="\.\/skills\.html"/);
 for(const file of ['skills.js','skills.css','calculator.js','calculator.css'])assert(html.includes('./'+file)&&read(file).length>0);
 assert.doesNotMatch(read('skills.js'),/\.innerHTML|\beval\(|localStorage|window\.open/);
});

test('還原試算只採用面板允許的欄位、數值範圍與布林設定',()=>{
 const base={atk:1234,matk:500,kd:0,haste:0,kp:0,bow:false,castHaste:3};
 const input={atk:7723,matk:-10,kd:11,haste:-25,kp:'3',bow:true,extra:0};
 assert.deepEqual(book.restoreStats(input,base),{...base,atk:7723,haste:-25,bow:true});
 assert.deepEqual(book.restoreStats({atk:Infinity,bow:'false'},base),base);
 assert.deepEqual(book.restoreStats(null,base),base);
});

test('遠征 100 等，取得六招後共 94 次強化，放逐保留 1 等，保底及種子可重現',()=>{
 const six=['adoramus','judex','heal','holy_light','soul_strike','rolling_cutter'].map(get);
 assert.ok(six.every(Boolean));
 const plan={level:100,seed:196,banned:['judex'],minimum:{adoramus:25,judex:80}};
 const run=seed=>model.dealExpedition(six,'arch_bishop',{...plan,seed});
 const a=run(plan.seed);
 assert.deepEqual([a.reserved,a.random,a.left],[24,70,0]);
 assert.equal(a.rows.reduce((n,r)=>n+r.rank-1,0),94);
 assert.ok(a.rows[0].rank>=25);
 const r=a.rows[1];
 assert.deepEqual([r.rank,r.damage,r.haste,r.amount],[1,0,0,0]);
 assert.deepEqual(a,run(plan.seed));
 assert.notDeepEqual(a,run(255));
 assert.ok(a.rows.every(r=>r.amount<=r.rule.cap));
});
test('遠征等級初始、全放逐、缺少技能、點數不足與超級初學者',()=>{
 const s=get('adoramus'),deal=plan=>model.dealExpedition([s,s],'arch_bishop',plan);
 assert.equal(deal().rows[0].rank,1);
 assert.equal(deal({level:100,banned:[s.id]}).left,99);
 assert.equal(model.dealExpedition([],'mage',{level:100}).left,99);
 const a=deal({level:10,minimum:{adoramus:70}});
 assert.deepEqual([a.rows.length,a.rows[0].rank,a.reserved,a.random],[1,10,9,0]);
 const r=model.dealExpedition([get('firebolt')],'super_novice',{level:10}).rows[0];
 assert.deepEqual([r.rank,r.damage,r.haste,r.amount],[10,225,0,0]);
});

test('遠征數量牌逐招封頂，史詩只補缺額，傳說第二條不超抽',()=>{
 const cut=model.expedition(get('rolling_cutter'));
 const impact=model.expedition(get('adoramus'));
 const repel=model.expedition(get('arrow_repel'));
 assert.equal(model.quantityGain(cut,8,3),2);
 assert.equal(model.quantityGain(cut,9,3,true),1);
 assert.equal(model.quantityGain(cut,10,2,true),0);
 assert.equal(model.quantityGain(impact,10),0);
 assert.equal(model.quantityGain(impact,9),1);
 assert.equal(model.quantityGain(repel,1,3,true),0);
 assert.equal(model.quantityGain(repel,1,3),1);
 assert.equal(model.quantityGain(repel,3),0);
 assert.equal(model.quantityGain(model.expedition(get('judex')),0),0);
});
test('脈衝選滿後再升級只出傷害與急速，不浪費升級點數',()=>{
 const draw=level=>model.dealExpedition([get('rolling_cutter')],'guillotine_cross',{level,seed:236}).rows[0];
 const a=draw(100);
 assert.equal(a.amount,10);
 for(let level=101;level<=160;level++){
   const next=draw(level);
   assert.equal(next.amount,10);
   assert.equal(next.rank,level);
   const prev=draw(level-1);
   assert.ok(next.haste>prev.haste||next.damage>prev.damage);
 }
});

test('六格試算排除未學與失效技能，零點基礎技能只允許手動選取',()=>{
 const choices=[
   {s:get('heal'),t:{learned:true,specific:0}},
   {s:get('adoramus'),t:{learned:false,specific:3}},
   {s:get('holy_light'),t:{learned:true,specific:1}}
 ];
 const ids=['heal','adoramus','','holy_light','unknown'];
 for(const active of [true,false]){
   assert.deepEqual(model.expeditionRoster(choices,ids,active,true).ids,['','','','holy_light','']);
   assert.deepEqual(model.expeditionRoster(choices,ids,active).ids,['heal','','','holy_light','']);
 }
 choices[2].t.learned=false;
 assert.ok(!model.expeditionRoster(choices,ids,true,true).ids.some(Boolean));
 choices[0].t.openingTalent='泉源';
 assert.deepEqual(model.expeditionRoster(choices,ids,true,true).ids,['heal']);
});

test('神聖審判固定天使之光，六等無強化，七等只抽一次，逐級保留舊牌',()=>{
 const ids=['heal','holy_light','adoramus','ruwach','aqua_benedicta','signum_crucis'];
 const choices=ids.map(id=>({s:get(id),t:{learned:true,openingTalent:id==='signum_crucis'?'神聖審判':undefined}}));
 const roster=model.expeditionRoster(choices,ids,true);
 assert.deepEqual(roster.ids,['signum_crucis',...ids.slice(0,5)]);
 assert.deepEqual(roster.fixed,['signum_crucis']);
 assert.deepEqual(model.expeditionRoster(choices,ids,false).ids,ids);
 const draw=level=>model.dealExpedition(roster.ids.map(get),'arch_bishop',{level,seed:28,banned:['signum_crucis','heal']});
 const initial=draw(1);
 assert.equal(initial.level,6);
 assert.equal(initial.budget,0);
 assert.deepEqual(initial.rows.map(r=>r.rank),[1,1,1,1,1,1]);
 let prev=initial;
 for(let level=7;level<=100;level++){
   const cur=draw(level);
   assert.equal(cur.budget,level-6);
   assert.equal(cur.rows[0].rank+cur.rows[1].rank,2);
   cur.rows.forEach((r,i)=>{
     assert.equal(r.rank-prev.rows[i].rank,Number(r.id===cur.last));
     for(const k of ['amount','damage','haste'])assert.ok(r[k]>=prev.rows[i][k]);
   });
   prev=cur;
 }
});
