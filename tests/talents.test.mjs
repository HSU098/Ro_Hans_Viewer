import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import createPlanner from '../site/talents.js';
const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8');
const {jobs,skills,version}=JSON.parse(read('skills.json'));
const trees=JSON.parse(read('talents.json'));
const p=createPlanner(trees,jobs,version);
test('技能頁內嵌 40 職業的 118 棵樹及 3013 個節點，技能、座標與名稱能對應',()=>{
 const html=read('skills.html');
 assert.deepEqual(JSON.parse(html.match(/id="talent-data">([\s\S]*?)<\/script>/)[1]),trees);
 assert.deepEqual(Object.keys(trees).sort(),jobs.map(j=>j.id).sort());
 const branches=Object.values(trees).flat(),nodes=branches.flatMap(b=>b.nodes);
 assert.equal(branches.length,118);
 assert.equal(nodes.length,3013);
 assert.equal(nodes.filter(n=>n.learn).length,182);
 for(const {nodes} of branches){
   assert.equal(new Set(nodes.map(n=>n.row+'-'+n.col)).size,nodes.length);
   for(const n of nodes){
     assert.ok(n.name&&Number.isInteger(n.row)&&Number.isInteger(n.col));
     if(n.skill)assert.ok(skills.some(s=>s.id===n.skill));
     for(const id of n.req)assert.ok(nodes.some(x=>x.id===id));
   }
 }
});
test('配點可退點、點滿及還原含多棵樹的分享連結，不改動原方案',()=>{
 const empty=p.empty('swordsman');
 const bash=trees.swordsman[0].nodes.find(x=>x.id==='bash_dmg');
 const filled=p.change(empty,bash,5).plan;
 assert.deepEqual(empty.points,{});
 assert.equal(p.rules.total(filled.points),5);
 assert.equal(bash.dmg,0.06);
 assert.ok(p.change(filled,bash,1).error);
 assert.equal(p.rules.total(p.change(filled,bash,-1).plan.points),4);
 const n=trees.swordsman[1].nodes.find(x=>x.row===0);
 const other=p.change({...filled,branch:1},n,1).plan;
 assert.deepEqual(p.parse(p.link(other)).plan,other);
 for(const {id} of jobs)assert.deepEqual(p.parse(p.link(p.empty(id))).plan,p.empty(id));
});
test('無效連結、舊版、超額或不符前置時不載入',()=>{
 for(const suffix of ['job=toString','job=knight&branch=-1','job=knight&lv=71','job=mage&v=old&p=0.0.1',
   'job=swordsman&v='+version+'&p=0.0.999','job=swordsman&v='+version+'&p=0.0.1-0.0.1','job=swordsman&v='+version+'&p=0.1.1']){
  assert.ok(p.parse('#talents?'+suffix).error,suffix);
 }
});
