import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import createPlanner from '../site/talents.js';
import quick from '../site/quick-talents.js';
const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8');
const {jobs,skills,version}=JSON.parse(read('skills.json'));
const trees=JSON.parse(read('talents.json'));
const p=createPlanner(trees,jobs,version),q=quick.create(p,trees,jobs);
const bishop='arch_bishop',gx='guillotine_cross';
const start=new Map(),left={stage:bishop,target:'0:s1',path:'adoramus.a'};
test('快速配點逐一補前置，所有可行節點與支線通過原天賦規則',()=>{
 let nodes=0,paths=0,missing=0,locked=0;
 for(const {id} of jobs){
   const job=p.endpoint(id);
   for(const r of q.nodes(id)){
     nodes++;
     const x=q.propose(start,job,{stage:id,target:r.k,onlyNode:true});
     if(x.error){
       assert.equal(id,'super_novice');assert.match(x.error,/還差/);missing++;continue;
     }
     const plan=x.plans.get(id);
     assert.equal(p.rules.validate(id,plan.points),'');
     assert.equal(plan.points[r.k],1);
   }
   for(const [i,b] of trees[id].entries())for(const path of Object.keys(b.paths||{})){
     paths++;
     const r=q.nodes(id).find(row=>row.i===i&&row.n.learn&&row.n.skill===path.split('.')[0]);
     const x=q.propose(start,job,{stage:id,target:r.k,path});
     if(x.error){
       assert.equal(id,'super_novice');assert.match(x.error,/還差/);locked++;continue;
     }
     const {points}=x.plans.get(id);
     assert.equal(p.rules.validate(id,points),'');
     for(const n of b.nodes.filter(n=>n.path===path))assert.equal(points[p.key(i,n)],n.max);
   }
 }
 assert.deepEqual([nodes,paths,missing,locked],[3013,364,5,4]);
 assert.equal(start.size,0);
});
test('一鍵配滿依各轉獨立預算，重複套用不加點，支援各職業線',()=>{
 for(const {id} of [...p.finals,{id:'super_novice'}]){
   const req={stage:id,full:true};
   const x=q.propose(start,id,req);assert.ok(!x.error,x.error);
   for(const change of x.changes)assert.equal(change.spent,p.rules.cap(change.id));
   const y=q.propose(x.plans,id,req);
   assert.equal(y.changed,false);assert.equal(y.refund,false);
   assert.equal(p.restore(p.share(x.plans,id)).error,undefined);
 }
});
test('換線保留原快照並列退點，讚頌左線增加兩段及必定連放',()=>{
 const x=q.propose(start,bishop,{...left,full:true});
 const before=p.share(x.plans,bishop);
 const y=q.propose(x.plans,bishop,{...left,path:'adoramus.b'});
 assert.equal(y.refund,true);assert.ok(y.changes.at(-1).removed>0);
 assert.deepEqual(x.changes.map(c=>c.spent),[50,50,70]);
 assert.equal(p.share(x.plans,bishop),before);
 const skill=skills.find(s=>s.id==='adoramus');
 const t=p.effects(x.plans,bishop,skill),u=p.effects(y.plans,bishop,skill);
 assert.equal(t.hits,2);assert.equal(t.echo,1);assert.ok(!u.echo);
 assert.equal(p.share(p.restore(before).plans,bishop),before);
 assert.match(q.propose(start,bishop,{...left,pin:'1:s1'}).error,/專精/);
 assert.match(q.propose(start,bishop,{...left,stage:gx}).error,/職業/);
});
test('迴旋支線可只保留十字撕裂斬解鎖，衝突時不套用',()=>{
 for(const path of ['rolling_cutter.a','rolling_cutter.b']){
   const req={stage:gx,target:'0:s1',pin:'0:s2',onlyUnlock:true,path};
   const x=q.propose(start,gx,req);
   const points=x.plans.get(gx).points;
   assert.equal(points['0:s2'],1);
   assert.equal(Object.keys(points).filter(k=>k.startsWith('0:s2')).length,1);
   assert.ok(q.propose(start,gx,{...req,target:'0:s2',path:'cross_ripper_slasher.a'}).error);
 }
});
test('五職十套推薦保留可還原的全轉天賦和六招，缺漏時整組拒絕',()=>{
 const presets=JSON.parse(read('skills.html').match(/id="quick-presets">([^<]+)<\/script>/)[1]);
 assert.equal(presets.length,10);
 assert.equal(new Set(presets.map(x=>x.job+'/'+x.stage)).size,10);
 for(const {job,hash,slots} of presets){
   const restored=p.restore(hash);
   assert.equal(restored.job,job);
   const x=q.propose(start,job,{stage:job,preset:restored.plans});
   assert.ok(!x.error,x.error);
   assert.equal(new Set(slots).size,6);
   for(const id of slots){
     const skill=skills.find(s=>s.id===id);
     assert.ok(p.family(job).some(j=>j.id===skill.job));
     assert.equal(p.effects(x.plans,job,skill).learned,true);
   }
   restored.plans.delete(job);
   assert.match(q.propose(start,job,{stage:job,preset:restored.plans}).error,/版本/);
 }
});
