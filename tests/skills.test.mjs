import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compile} from '../tools/build.mjs';
import book from '../site/skills.js';
import calc from '../site/calculator.js';
import model from '../site/skill-model.js';
import projection from '../site/projection.js';
import createPlanner from '../site/talents.js';
const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8');
const db=JSON.parse(read('skills.json'));
const {skills,jobs}=db;
const get=id=>skills.find(s=>s.id===id);
const find=o=>book.find(db,o);
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' ≠ '+b);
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
 assert.equal(skills.filter(s=>s.model).length,129);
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
 assert.equal(find({job:'super_novice',model:true}).length,0);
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
test('本機版查表與 JSON 一致，所有必要資源都能離線使用',()=>{
 const html=read('skills.html').replaceAll('\r\n','\n');
 assert.equal(compile().skills,html);
 assert.deepEqual(JSON.parse(html.match(/id="skill-data">([\s\S]*?)<\/script>/)[1]),db);
 assert.match(read('boss.html'),/href="\.\/skills\.html"/);
 for(const file of ['skills.js','skills.css','calculator.js','calculator.css'])assert(html.includes('./'+file)&&read(file).length>0);
 assert.doesNotMatch(read('skills.js'),/\.innerHTML|\beval\(|localStorage|window\.open/);
});
