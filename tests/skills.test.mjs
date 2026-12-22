import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compile} from '../tools/build.mjs';
import book from '../site/skills.js';
import calc from '../site/calculator.js';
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
test('本機版查表與 JSON 一致，所有必要資源都能離線使用',()=>{
 const html=read('skills.html').replaceAll('\r\n','\n');
 assert.equal(compile().skills,html);
 assert.deepEqual(JSON.parse(html.match(/id="skill-data">([\s\S]*?)<\/script>/)[1]),db);
 assert.match(read('index.html'),/href="\.\/skills\.html"/);
 for(const file of ['skills.js','skills.css','calculator.js','calculator.css'])assert(html.includes('./'+file)&&read(file).length>0);
 assert.doesNotMatch(read('skills.js'),/\.innerHTML|\beval\(|localStorage|window\.open/);
});
