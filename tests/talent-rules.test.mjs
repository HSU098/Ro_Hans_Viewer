import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import createTalentRules from '../site/talent-rules.js';

const {jobs}=JSON.parse(readFileSync(new URL('../site/skills.json',import.meta.url),'utf8'));
const node=(id,row,max,req=[],path)=>({id,row,max,req,path,name:id});
// A small tree isolates row gates, dual prerequisites and independent choices.
const branch={nodes:[
  node('start',0,2),
  node('left',1,3,['start'],'a.left'),
  node('right',1,4,['start'],'a.right'),
  node('bridge',1,4),
  node('other',2,4,[],'b.right'),
  node('join',2,2,['left','bridge']),
  node('end',3,1,['join'])
]};
const trees=Object.fromEntries(jobs.map(j=>[j.id,[branch,branch,branch]]));
const rules=createTalentRules(trees,jobs);
const unlocked={'0:start':2,'0:left':3,'0:bridge':4};

test('所有職業每轉獨立配點，一轉與二轉各 50 點，三轉 70 點',()=>{
  assert.equal(jobs.length,40);
  for(const job of jobs){
    const limit=job.stage===3?70:50;
    assert.equal(rules.cap(job.id),limit,job.id);
    assert.equal(rules.validate(job.id,{},limit),'');
    assert.ok(rules.validate(job.id,{},limit+1));
  }
  assert.equal(rules.total(unlocked),9);
  assert.equal(rules.validate('mage',unlocked,9),'');
  assert.ok(rules.check('mage',1,'start',unlocked,9));
  assert.equal(rules.check('mage',1,'start',unlocked,10),'');
  assert.ok(rules.validate('mage',{},51));
  assert.ok(rules.validate('unknown',{}));
});
test('只有同一棵樹的較早列可解鎖下一排，互斥路線取最大容量',()=>{
  assert.equal(rules.gate('knight',0,0),0);
  assert.equal(rules.gate('knight',0,1),2);
  assert.equal(rules.gate('knight',0,2),10);
  assert.equal(rules.gate('knight',0,3),15);
  assert.equal(rules.spentBefore('mage',0,2,{...unlocked,'0:other':4,'1:start':2}),9);
  assert.match(rules.check('mage',0,'join',unlocked),/前排/);
  assert.match(rules.check('mage',1,'bridge',unlocked),/前排/);
  assert.equal(rules.check('mage',0,'other',{'0:start':2,'0:right':4,'0:bridge':4}),'');
  assert.match(rules.check('mage',0,'right',unlocked),/擇一/);
  assert.equal(rules.validate('mage',{'0:start':2,'0:left':1,'1:start':2,'1:right':1}),'');
});
test('一轉可跨樹，二三轉專精互斥，不同職業的點數不共用',()=>{
  const plan={'0:start':1,'1:start':1};
  for(const {id,stage} of jobs)assert.equal(!rules.validate(id,plan),stage===1);
  assert.match(rules.check('knight',1,'start',{'0:start':1}),/專精/);
  assert.equal(rules.check('knight',1,'start',{'0:start':0}),'');
  assert.equal(rules.check('rune_knight',2,'start',{}),'');
});
test('雙前置須同時點滿，退點後逐一重新檢查門檻和前置，不修改原分配',()=>{
  const extra={nodes:[...branch.nodes,node('helper',1,5)]};
  const r=createTalentRules({mage:[extra]},jobs);
  const plan=Object.freeze({...unlocked,'0:helper':2,'0:join':1});
  assert.equal(r.check('mage',0,'join',plan),'');
  assert.equal(r.validate('mage',plan),'');
  assert.match(r.validate('mage',{...plan,'0:left':2}),/點滿「left」/);
  assert.match(r.validate('mage',{...plan,'0:bridge':3}),/點滿「bridge」/);
  assert.match(r.validate('mage',{...plan,'0:helper':0}),/前排/);
  assert.match(r.check('mage',0,'left',plan),/最多/);
  for(const n of [-1,1.1,NaN,Infinity,'1'])assert.ok(r.validate('mage',{'0:start':n}));
  assert.ok(r.validate('mage',{'0:missing':1}));
  assert.ok(r.check('mage',1,'start',{}));
  assert.equal(plan['0:join'],1);
});

const live=JSON.parse(readFileSync(new URL('../site/talents.json',import.meta.url),'utf8'));
const actual=createTalentRules(live,jobs);

test('遊戲公開天賦表可對應 40 個職業及騎士、十字軍的特殊門檻',()=>{
  assert.deepEqual(Object.keys(live).sort(),jobs.map(j=>j.id).sort());
  for(const job of jobs)assert.equal(live[job.id].length,job.id==='super_novice'?1:3);
  for(const id of ['knight','crusader']){
    assert.equal(actual.gate(id,0,1),2);
    assert.equal(actual.gate(id,0,4),19);
    assert.equal(actual.gate(id,1,1),5);
    assert.equal(actual.gate(id,1,4),20);
  }
});

// Construct a separate legal allocation for each node. Prefer required ancestors
// and their paths, then spend on earlier rows to reach the next gate.
function canMax(job,i,nodes,target){
  const required=new Set([target]);
  for(const n of required)for(const req of n.req??[]){
    const parent=nodes.find(o=>o.id===req);
    assert.ok(parent,job+' '+n.id+' 缺少前置 '+req);
    required.add(parent);
  }
  const routes=new Map();
  const priority=new Set([...required,...nodes.slice().sort((a,b)=>a.row-b.row)]);
  const queue=[...priority].filter(n=>{
    if(!n.path)return true;
    const family=n.path.slice(0,n.path.lastIndexOf('.'));
    if(!routes.has(family))routes.set(family,n.path);
    return routes.get(family)===n.path;
  });
  const points={};
  for(let step=0;step<actual.cap(job);step++){
    const next=queue.find(n=>{
      if((points[i+':'+n.id]??0)>=n.max)return false;
      if(n.req?.some(req=>points[i+':'+req]!==nodes.find(o=>o.id===req)?.max))return false;
      return actual.spentBefore(job,i,n.row,points)>=actual.gate(job,i,n.row);
    });
    if(!next)return false;
    const id=i+':'+next.id;
    if(next===target)return actual.validate(job,{...points,[id]:target.max})==='';
    points[id]=(points[id]??0)+1;
  }
  return false;
}

test('固定點數後，只有超級初學者最後兩排的 5 個天賦受前排門檻限制',()=>{
  const locked=[];
  for(const [job,branches] of Object.entries(live))for(const [i,{nodes}] of branches.entries()){
    assert.equal(new Set(nodes.map(n=>n.id)).size,nodes.length);
    for(const n of nodes){
      assert.ok(Number.isInteger(n.max)&&n.max>0);
      const need=actual.gate(job,i,n.row);
      if(need>=actual.cap(job))locked.push([job,n.id,need]);
      assert.equal(canMax(job,i,nodes,n),need<actual.cap(job),job+' 第 '+(i+1)+' 樹的 '+n.id);
    }
  }
  assert.deepEqual(locked,[
    ['super_novice','p8',50],
    ['super_novice','s1af',55],['super_novice','s1bf',55],
    ['super_novice','s2af',55],['super_novice','s2bf',55]
  ]);
});
