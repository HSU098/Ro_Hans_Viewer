import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import battle from '../site/combat.js';
import model from '../site/skill-model.js';
import projection from '../site/projection.js';
import createPlanner from '../site/talents.js';
import {combatData} from '../tools/build.mjs';

const data=name=>JSON.parse(readFileSync(new URL('../site/'+name+'.json',import.meta.url)));
const db=data('skills'),rules=combatData(data('world'));
const planner=createPlanner(data('talents'),db.jobs,db.version);
const skill=id=>db.skills.find(s=>s.id===id);
const cutter={cd:4,count:1,crit:0,repeat:1,normal:100,critical:200};
const ripper={...cutter,cd:7};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);
function item(id,tal={},stats={}){
  const s=skill(id),t={learned:true,...tal},stat={crit:0,repeat:0,derive:false,...stats};
  return {s,t,stat,c:db.jobs.find(x=>x.id==='guillotine_cross'),result:model.project(s,stat,t)};
}
test('同時就緒先出刀再轉圈，追加刀獨立扣層，冷卻不因雙重重置',()=>{
  const plan=battle.bladePlan(cutter,ripper);
  const {hits,events:e}=battle.bladeTimeline(plan,30);
  const slashes=hits.filter(h=>h.id);
  assert.deepEqual(slashes.slice(0,4).map(h=>[h.echo,h.stacks]),[[false,0],[true,1],[false,3],[true,0]]);
  assert.equal(slashes[0].cast,25);
  assert.equal(slashes[0].frame-slashes[0].cast,11);
  assert.equal(slashes[1].cast-slashes[0].cast,13);
  assert.deepEqual([e.cutterCasts,e.cutterEcho,e.ripperCasts,e.ripperEcho],[8,8,5,5]);
  const second=battle.bladeTimeline(battle.bladePlan({...cutter,count:2},ripper),1);
  assert.equal(second.events.echoSpent,2);
  assert.equal(second.events.remaining,2);
  const late=battle.bladeTimeline(plan,.7);
  assert.equal(late.events.ripperHits,1);
  assert.equal(late.events.spent,1);
});
test('滿層溢出、單招、急速、隨機雙重與印記均在同一時間軸結算',()=>{
  for(const c of [null,cutter,{...cutter,cd:2,count:3,repeat:.37,mark:15}]){
    for(const r of [null,ripper,{...ripper,cd:3.5,repeat:.45}]){
      const plan=battle.bladePlan(c,r);
      if(!c&&!r){assert.equal(plan,null);continue}
      const row=battle.bladeTimeline(plan,60,17),e=row.events;
      assert.deepEqual(battle.bladeTimeline(plan,60,17),row);
      assert.equal(e.generated,e.spent+e.wasted+e.remaining);
      assert.ok(row.hits.every(h=>h.stacks>=0&&h.stacks<=5));
      if(!r)assert.equal(e.remaining,5);
      if(!c)assert.equal(e.spent,0);
      if(c?.cd===2){assert.equal(e.cutterCasts,30);assert.ok(e.wasted>0)}
      if(r?.cd===3.5)assert.equal(e.ripperCasts,17);
    }
  }
  const {hits}=battle.bladeTimeline(battle.bladePlan({...cutter,mark:15},ripper),1);
  close(hits[0].factor,1);close(hits[1].factor,1.15);
  close(hits.at(-1).factor,1.12*1.15);
  assert.equal(battle.bladePlan(cutter,{...ripper,cd:0}),null);
  assert.equal(battle.bladePlan(null,{...ripper,count:2}),null);
});
test('兩招切換共用一個自動試算，手動層數只改單次預覽，八擊卡按合計命中計數',()=>{
  const a=item('rolling_cutter',{echo:1,hits:1,cd:.2},{repeat:100});
  const b=item('cross_ripper_slasher',{extraTargets:2});
  const pair=(a,b,spin)=>projection.forecast(a,{boss:false,spin},b,{calculate:other=>other},{});
  const long=pair(b,a,5);
  assert.equal(long.dps,pair(b,a,0).dps);
  assert.equal(long.dps,pair(a,b,0).dps);
  assert.equal(long.blades.skills[0].repeat,1);
  assert.equal(long.blades.skills[1].repeat,0);
  assert.equal(long.blades.skills[1].count,1);
  close(long.blades.skills[0].cd,4/1.2);
  const p=battle.inputs({item:b,long,x:long},rules,'normal',{seconds:180});
  const row=battle.simulate({...p,stomp:5},rules,model);
  close(row.sources.direct,long.dps*180);
  close(row.events.cutDamage+row.events.slashDamage,row.sources.direct);
  assert.equal(row.events.stomps,Math.floor(row.events.hits/8));
  assert.ok(row.sources.stomp>0&&row.events.fullSpends>0);
  const rand=battle.bladePlan({...cutter,repeat:.5},ripper);
  const mean=battle.bladeAverage(rand);
  assert.equal(mean.trials,80);
  close(mean.dps,battle.simulate({...p,blades:rand},rules,model,80).dps);
});
test('盜賊、刺客、十字斬首者 20 招有直擊、中毒或增益模型，增加目標與增加段數分開',()=>{
  const line=db.skills.filter(s=>['thief','assassin','guillotine_cross'].includes(s.job));
  assert.equal(line.length,20);
  const count={direct:0,poison:0,buff:0};
  for(const s of line){
    const it=item(s.id),status=model.status(it),hit=projection.singleCast(it);
    assert.ok((hit?.normalFull>0||status?.duration>0)&&it.result.before>0,s.id);
    if(hit)count.direct++;else count[status.kind]++;
    assert.equal(model.status(item(s.id,{learned:false})),null);
  }
  assert.deepEqual(count,{direct:13,poison:3,buff:4});
  for(const [id,n] of Object.entries({sonic_blow:8,cross_impact:7,dark_claw:3,caltrops:9,poison_bomb:1,fan_of_knives:2})){
    const x=projection.singleCast(item(id,{extraTargets:2}));
    assert.equal(x.count,n,id);
    if(id==='dark_claw')close(x.normalFull,x.normalHit*3.4);
  }
  close(model.status(item('cloaking',{duration:.6})).duration,6.4);
});
test('同源中毒最多三層，毒霧和病毒散撥首跳有別，塗毒只計有效物理命中',()=>{
  const smoke=model.status(item('poison_smoke')),dust=model.status(item('venom_dust'));
  assert.equal(smoke.first,0);assert.equal(dust.first,.5);
  for(const status of [smoke,dust]){
    assert.equal(status.applications,12);
    const row=battle.poisonWindow(status,30);
    assert.equal(row.peak,3);assert.ok(row.damage>0);
    const twice=battle.poisonWindow({...status,repeat:1},30);
    // A final echo can fall beyond the 30-second boundary.
    assert.equal(twice.applications,row.applications*2-1);
    assert.ok(twice.damage<2*row.damage);
  }
  const venom=model.status(item('enchant_poison'));
  assert.equal(venom.repeat,0);
  const p=battle.poisonWindow(venom,60,0,1),q=battle.poisonWindow(venom,60,0,5);
  assert.equal(p.applications,36);assert.equal(q.applications,180);
  assert.ok(q.damage>p.damage&&q.damage<5*p.damage);
  const a=item('envenom'),long=projection.predict(a);
  const plan=battle.inputs({item:a,x:long,long,status:model.status(a)},rules,'normal',{seconds:30});
  const withPoison=battle.simulate({...plan,stomp:5},rules,model);
  const direct=battle.simulate({...plan,stomp:5,poison:null},rules,model);
  assert.ok(withPoison.sources.poison>0);
  close(withPoison.damage-direct.damage,withPoison.sources.poison);
  assert.equal(withPoison.events.stomps,direct.events.stomps);
});
test('五個流血天賦依技能分開，迴旋流血不會由十字撕裂斬或卡片重複觸發',()=>{
  for(const [id,index,rate] of [['rolling_cutter',0,.45],['cross_impact',0,.45],['dark_claw',1,.45],['sonic_blow',0,.45],['grimtooth',0,.6]]){
    const routes=planner.alternatives(new Map(),'guillotine_cross',skill(id));
    close(routes[index].t.bleed,rate);
    assert.equal(routes[1-index].t.bleed,undefined);
  }
  const single=item('cross_ripper_slasher'),long=projection.predict(single);
  const p=battle.inputs({item:single,x:long,long},rules,'normal',{seconds:30});
  const run=(r,stomp=-1)=>battle.simulate({...p,stomp,blades:battle.bladePlan({...cutter,bleed:.45},r)},rules,model);
  const a=run(null),b=run(ripper,5);
  assert.ok(b.sources.bleed>0&&b.sources.stomp>0);
  assert.equal(b.sources.bleed,a.sources.bleed);
  assert.equal(b.events.stomps,Math.floor(b.events.hits/8));
  close(b.bins.reduce((sum,bin)=>sum+bin.bleed,0),b.sources.bleed);
  const changed=battle.bladeAverage(battle.bladePlan({...cutter,normal:200},ripper));
  const base=battle.bladeAverage(battle.bladePlan(cutter,ripper));
  close(changed.cut,2*base.cut);close(changed.slash,base.slash);
});
