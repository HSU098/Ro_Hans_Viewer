import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Gear from '../site/gear-bonus.js';
import Lab from '../site/lab.js';
import Cards from '../site/loadout.js';
import Battle from '../site/combat.js';
import Outfit from '../site/outfit.js';
import Model from '../site/skill-model.js';
import Projection from '../site/projection.js';
import Planner from '../site/talents.js';
import {combatData} from '../tools/build.mjs';
import {compareHellSets, compareJobGuides, jobGuideDependencies, rankJobGuide, renderJobGuides, renderJobComparison} from '../tools/job-guides.mjs';

const json=file=>JSON.parse(readFileSync(new URL('../site/'+file+'.json',import.meta.url),'utf8'));
const world=json('world'),skills=json('skills'),talents=json('talents');
const data={world,skills,talents,equipment:json('equipment'),combat:combatData(world)},planner=Planner(talents,skills.jobs,skills.version);
const gear=Gear.create(data.equipment),guides=renderJobGuides(data),all=compareJobGuides(data),deps=jobGuideDependencies();
const catalog={stages:world.stages,cards:Cards.extract(world,{all:true})};
test('同一張比較表列出十套方案的四組 DPS，章節直擊和遠征含卡片特效分開',()=>{
  const html=renderJobComparison(data,all);
  assert.equal(html.match(/<tr data-job-row=/g).length,10);
  assert.equal(html.match(/<td data-stat=/g).length,50);
  assert.ok(readFileSync(new URL('../site/myths.html',import.meta.url),'utf8').includes(html));
  for(const [job,rows] of Object.entries(all)){
    for(const [i,stage] of ['raid_r5','c5_rift'].entries()){
      const {best}=rankJobGuide(rows,job,stage);
      const [main,mix,dragon]=compareHellSets(best,data);
      const tr=html.split('data-job-row="'+job+'"')[i+1].split('</tr>')[0];
      const values=[...tr.matchAll(/data-stat="[^"]+">([^<]+)/g)].map(x=>x[1]);
      assert.ok(tr.includes(best.s.name)&&tr.includes(main.name));
      assert.deepEqual(values,[...[main.base,mix.dps,dragon.dps,main.dps].map(n=>(n/1e8).toFixed(2)),'+'+main.gain.toFixed(1)+'%']);
      assert.ok(main.dps>mix.dps&&main.dps>dragon.dps);
    }
  }
});
const scenarios={
  arch_bishop:['adoramus','judex'],royal_guard:['shield_press','genesis_ray'],
  warlock:['jack_frost','comet'],sorcerer:['diamond_dust','psychic_wave'],
  guillotine_cross:['cross_impact','rolling_cutter']
};
test('五職業十份 170 點配法可還原，每套主攻技、分支、卡等、目標與單手盾實際卡槽吻合',()=>{
  assert.deepEqual(Object.keys(guides),Object.keys(scenarios));
  for(const [id,expect] of Object.entries(scenarios)){
    const links=[...guides[id].matchAll(/<a href="\.\/skills\.html(#talents\?[^"]+)" data-apply-plan ([^>]+)>/g)];
    assert.equal(links.length,2);
    assert.match(guides[id],/玩家使用率待確認/);
    assert.doesNotMatch(guides[id],/NaN|undefined|Infinity/);
    for(const [i,[,hash,raw]] of links.entries()){
      const attrs=Object.fromEntries([...raw.matchAll(/data-(\w+)="([^"]*)"/g)].map(([,k,v])=>[k,v]));
      const {plans,job}=planner.restore(hash.replaceAll('&amp;','&'));
      assert.equal(job,id);assert.equal(attrs.job,id);assert.equal(attrs.skill,expect[i]);
      assert.deepEqual([...plans.keys()].sort(),[...deps[id].jobs].sort());
      for(const [j,q] of plans){
        assert.equal(planner.rules.validate(j,q.points),'');
        assert.equal(planner.rules.total(q.points),planner.rules.cap(j));
      }
      assert.equal(planner.effects(plans,id,skills.skills.find(s=>s.id===expect[i])).learned,true);
      assert.equal(attrs.stage,i?'c5_rift':'raid_r5');
      const stage=world.stages.find(s=>s.id===attrs.stage);
      assert.ok(stage.bosses.includes(attrs.enemy));
      if(i){assert.equal(stage.gates[5],16600);assert.equal(attrs.phase,'')}
      else assert.equal(attrs.phase,['royal_guard','guillotine_cross'].includes(id)?'red':'blue');
      const {best}=rankJobGuide(all[id],id,attrs.stage);
      const {entries}=best.deck;
      assert.equal(entries.length,7);
      assert.equal(attrs.cards,entries.map(({card,grade})=>card.id+':'+grade).join(','));
      const equip=Outfit.evaluate(gear,gear.compute([],id),entries,world.sets,{maxSockets:true,hand:'single',job:id,boss:true});
      assert.deepEqual(equip.plan.extras,[]);
      assert.deepEqual(equip.stats,best.deck.setup.stats);
      const prior={calculator:{projection:{target:{}},outfit:{gear:[],cards:{picks:[{id:4354,grade:'原卡',copies:1}]}}}};
      const imported=Lab.guideBuild(prior,{...attrs,hash:hash.replaceAll('&amp;','&')},catalog,
        planner.restore,(jobId,sid)=>skills.skills.some(s=>s.id===sid&&s.job===jobId));
      assert.deepEqual(imported.calculator.outfit.cards.picks,entries.map(e=>({id:e.card.id,grade:e.grade,copies:1})));
      const target=imported.calculator.projection.target;
      assert.equal(target.stage,attrs.stage);
      assert.equal(target.mode,i?'一般':'遠征副本');
      assert.equal(target.enemy,i?'morocc_incarnation_true':'faceworm_queen');
      assert.equal(target.phase,attrs.phase);
      assert.equal(target.boostActive,'on');
      assert.throws(()=>Lab.guideBuild(prior,{...attrs,enemy:'unknown',hash:hash.replaceAll('&amp;','&')},catalog,
        planner.restore,()=>true),/關卡目標待確認/);
      assert.equal(imported.calculator.projection.byJob[id],expect[i]);
      assert.equal(prior.calculator.outfit.cards.picks.length,1);
      for(const {card,grade} of entries){
        const source=world.cards.find(c=>c.id===card.id);
        assert.ok(deps[id].cards.includes(card.id));assert.ok(!source.sources.includes('英雄'));
        assert.equal(grade,source.raidStage?'地獄Ⅳ':'改⁵');
        assert.ok(source.raidStage||source.chapters.some(c=>c>=1&&c<=5));
      }
    }
  }
});
test('大主教七卡方案的副本快切與改⁵巨鱷試用按同一基底重算，單手倍率和雙重各套用一次',()=>{
  const {best}=rankJobGuide(all.arch_bishop,'arch_bishop','raid_r5');
  const {s,c,opts,plans}=best,t=planner.effects(plans,c.id,s);
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b);
  function trial(grade,croc=false){
    const entries=best.deck.entries.map(e=>e.difficulty?{...e,index:catalog.cards.tiers[e.card.tier].indexOf(grade)}:e);
    if(croc)entries.push({card:catalog.cards.cards.find(x=>x.id===4592),copies:1,index:5});
    const setup=Outfit.evaluate(gear,gear.compute([],c.id),entries,world.sets,{job:c.id,maxSockets:true,hand:'single',boss:true});
    assert.equal(setup.plan.extras.length,0);
    const stat=Outfit.apply({...Model.defaults,stage:3,boss:true},setup);
    const item={s,c,t,baseJob:'acolyte',stat,result:Model.project(s,stat,t),setup};
    const x=Projection.predict(item,opts);
    const p=Battle.inputs({item,x,long:x},data.combat,'normal',{seconds:60,...Battle.timing(s.id),mark:t.mark});
    return {p,stat,sample:Battle.simulate(p,data.combat,Model)};
  }
  const normal=trial('副本'),iv=trial('地獄Ⅳ'),v=trial('地獄Ⅴ'),added=trial('地獄Ⅴ',true);
  for(const [i,row] of [normal,iv,v].entries()){
    close(row.stat.general,[304.92,587.16,667.8][i]);
    close(row.stat.undead,[56.28,187.6,225.12][i]);
    close(row.p.roleCrit,[1.11338,1.7886,1.98152][i]);
    assert.equal(row.p.burnCrit,true);
    assert.equal(row.sample.events.hits,v.sample.events.hits);
  }
  close(added.stat.general-v.stat.general,104.328*1.3);
  close(added.stat.elite-v.stat.elite,173.88*1.3);
  close(added.stat.repeat-v.stat.repeat,69.552*1.3);
  close(added.p.critical/v.p.critical,(7.818+1.356264)/7.818*(1.15+2.26044)/1.15);
  close(v.p.castChance,.175);close(added.p.castChance,1);
  assert.equal(added.sample.events.hits,112);
  // Isolate the old, unbranded projection from the burning-target bonus.
  const unbranded=row=>Battle.simulate({...row.p,hitCards:null,burningBonus:0},data.combat,Model).dps;
  close(unbranded(added)/unbranded(v),6.01481797946);
  close(v.p.burningBonus,.15);
  // 闇答萊屍在主擊後刻印。巨鱷改變雙重率，疊滿 5 層的時間也會改變。
  const withoutCurse=row=>Battle.simulate({...row.p,hitCards:null},data.combat,Model).dps;
  close(withoutCurse(added)/withoutCurse(v),6.02011607152);
  close(v.p.hitCards.rates[4601].per,.1067);
  assert.ok(v.sample.dps>withoutCurse(v)&&v.sample.dps<withoutCurse(v)*1.5335);
  assert.ok(added.sample.sources.deathRoll>0);
  close((added.sample.damage-added.sample.sources.deathRoll)/v.sample.damage,6.06270186030);
  close(added.sample.dps/v.sample.dps,6.26407346343);
});
test('職業推薦依相同目標排定同職路線，區分燃燒、法老、猛瑪、殘影與純直擊',()=>{
  for(const [id,rows] of Object.entries(all)){
    const n=deps[id].skills.length;
    assert.equal(rows.length,n*2*(6+9));
    for(const stage of deps[id].stages){
      const {best,score,rival,options}=rankJobGuide(rows,id,stage);
      assert.ok(options.every(x=>score(x)<=score(best)));
      assert.notEqual(best.path,rival.path);
      assert.equal(best.sample.trials,1);
      assert.equal(best.sample.seconds,30);
      if(stage==='raid_r5'){
        const {sources,events}=best.sample;
        assert.ok(sources.burn>0&&sources.pharaoh>0&&sources.direct>0);
        assert.equal(sources.pillar>0,best.s.area);
        assert.equal(events.explosions,Math.floor(events.hits/5));
        const alt=rows.find(r=>r.stage===stage&&r.path===best.path&&r.input.stomp===5&&r.input.sealed===5&&r.input.burnCrit);
        assert.ok(alt.sample.events.stomps&&alt.sample.damage<best.sample.damage);
      }else{
        assert.ok(best.input.ifrit<0&&best.input.pharaoh<0&&best.input.stomp<0);
        assert.equal(best.sample.events.copies>0,id==='sorcerer');
      }
    }
  }
});
test('職業主攻技按公開命中初動與段距排程，未核實投射物不套預設',()=>{
  assert.deepEqual(Battle.timing('psychic_wave'),{delay:300,interval:500});
  assert.deepEqual(Battle.timing('comet'),{delay:900,interval:200});
  assert.deepEqual(Battle.timing('judex'),{delay:0,interval:180});
  assert.equal(Battle.timing('constructor'),null);
  assert.equal(Battle.timing('cannon_spear'),null);
  for(const row of Object.values(all).flat()){
    const profile=Battle.timing(row.s.id);
    if(profile)assert.deepEqual({delay:row.input.delay,interval:row.input.interval},profile);
    else assert.equal(row.s.id,'cannon_spear');
  }
});
test('五職業依現職和模式重算增幅，職業連動與七孔盾牌的條件另列',()=>{
  for(const [job,rows] of Object.entries(all)){
    const html=guides[job];
    assert.ok(html.includes('修煉場木樁維持滿血'));
    assert.ok(html.includes('實戰排名待確認'));
    assert.ok(html.includes('配盾'));
    assert.equal(html.match(/class="job-upgrade"/g).length,2);
    for(const row of rows){
      const expected=Model.jobBoost(skills,job,row.s.id,{mode:row.stage==='raid_r5'?'raid':'stage',boss:true});
      assert.deepEqual(row.boost,expected);
      const item={c:row.c,s:row.s,t:row.t,baseJob:deps[job].jobs[0],
        result:Model.simulate(row.s,{...row.deck.inputs,jobBoost:expected},row.t)};
      assert.equal(row.long.dps,Projection.predict(item,row.opts).dps);
    }
  }
  assert.match(guides.arch_bishop,/讚美詩.*審判之光.*1\.2 秒.*遠征與世界王/);
  assert.match(guides.royal_guard,/加農矛.*盾壓.*大地衝擊/);
  assert.match(guides.warlock,/元素法球.*彗星術.*詠唱減半/);
  assert.match(guides.sorcerer,/19 筆小怪.*崩裂術/);
  assert.match(guides.guillotine_cross,/雙刀或拳刃會失去盾卡/);
});
test('三種地獄部件組合只比較套裝本身，10 個範例各自重跑直擊或 30 秒含特效 DPS',()=>{
  for(const [job,rows] of Object.entries(all)){
    for(const stage of deps[job].stages){
      const {best}=rankJobGuide(rows,job,stage);
      const [attack,mixed,black]=compareHellSets(best,data);
      assert.equal(attack.name,best.s.stat==='魔法'?'墮天深淵六件':'赤焰煉獄六件');
      assert.deepEqual([attack,mixed,black].map(m=>[m.stats.hpPct,m.stats.general,m.stats.elite]),[[6,18,30],[10,9,14],[10,18,30]]);
      for(const m of [attack,mixed,black]){
        assert.equal(new Set(m.ids).size,6);
        const outfit=gear.compute(m.ids.map(id=>({id,tier:10,hellSource:'drop'})),job,{boss:true});
        assert.deepEqual(outfit.entries.filter(r=>r.reason),[]);
        assert.equal(outfit.sets.filter(r=>r.hell).reduce((n,r)=>n+r.count,0),6);
        assert.equal(m.base,stage==='raid_r5'?best.sample.dps:best.long.dps);
        assert.ok(m.gain>0&&m.dps>m.base);
        assert.ok(guides[job].includes(m.name));
      }
      assert.ok(attack.gain>mixed.gain&&attack.gain>black.gain);
      assert.deepEqual(compareHellSets(best,data)[0],attack);
    }
  }
});

test('450 組單王配卡統一開場與 30 秒排序，切換輸出時間不換裝',async()=>{
 const {timedJobComparison}=await import('../tools/job-guides.mjs');
 let total=0;
 for(const stage of ['raid_r5','c5_rift']){
   const results=timedJobComparison(all,data.combat,stage);
   assert.equal(results.length,5);
   for(const [i,r] of results.entries()){
     total+=r.tried;
     assert.ok(!i||r.run.dps[2]<=results[i-1].run.dps[2]);
     assert.ok(r.run.dps[2]>=r.other.run.dps[2]&&r.share>=0&&r.share<=100);
     assert.deepEqual(r.run.horizons,[5,10,30,60]);
     assert.deepEqual(r.run.dps,Battle.lineup([r.row.input],data.combat,Model).dps);
   }
 }
 assert.equal(total,450);
});

test('五職六招按四段時間分帳，遠征四種起手與無選牌對照共用裝備',async()=>{
 const {compareSix}=await import('../tools/job-guides.mjs');
 const book=compareSix(data,all);
 for(const [stage,list] of Object.entries(book)){
   assert.equal(list.length,5);
   for(const {row,run,group,alt,parts,unpicked,setup,cluster,gradeV} of list){
     assert.equal(group.length,6);
     assert.ok(gradeV.dps.every(Number.isFinite)&&cluster.splash.every(x=>x>=0));
     assert.equal(new Set(group.map(x=>x.s.id)).size,6);
     assert.ok(group.every(x=>planner.effects(row.plans,row.c.id,x.s).learned));
     assert.equal(parts.entries.length,8);
     assert.equal(setup.plan.applied.length,7);
     assert.notEqual(alt.parts,parts);
     assert.ok(alt.run.dps[2]<=run.dps[2]);
     assert.deepEqual(run.horizons,[5,10,30,60]);
     assert.equal(run.phases,stage==='raid_r5'?4:1);
     assert.equal(!!unpicked,stage==='raid_r5');
     assert.equal(group.filter(x=>x.upgrade).length,stage==='raid_r5'?1:0);
     for(let i=0;i<4;i++){
       assert.ok(run.dps[i]>0);
       assert.ok(Math.abs(run.breakdown.reduce((a,x)=>a+x.share[i],0)-100)<1e-7);
       assert.ok(Math.abs(run.effects.reduce((a,x)=>a+x.share[i],0)-run.cards[i])<1e-7);
     }
   }
 }
});
