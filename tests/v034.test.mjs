import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import model from '../site/skill-model.js';
import projection from '../site/projection.js';
import book from '../site/skills.js';
import {publicJobSettings} from '../tools/job-updates.mjs';

const read=name=>readFileSync(new URL('../site/'+name,import.meta.url),'utf8');
const db=JSON.parse(read('skills.json')),world=JSON.parse(read('world.json'));
const get=id=>db.skills.find(s=>s.id===id);
const boost=(job,id,options)=>model.jobBoost(db,job,id,options);
const hit=(jobId,id,args={})=>model.elementHit(db.elements,get(id),{
  jobId,chapter:true,forge:'wind',forgeLevel:10,...args
});
const region={chapter:false,region:true,defense:'fire',level:3};
const close=(n,target)=>assert.ok(Math.abs(n-target)<1e-8,String(n)+' ≠ '+target);

test('審判之光只在假設連動預覽中放大後兩發，不改變即時傷害或常駐 DPS',()=>{
  const job='arch_bishop',id='judex';
  const base={count:3,hit:120,normalHit:100,criticalHit:200,normalFull:300,criticalFull:600};
  for(const mode of ['stage','hero','bd','solo']){
    const timed=model.timedCast(job,id,mode,3);
    assert.deepEqual(projection.judexPreview({...base},timed),
      {later:2,normalLater:300,criticalLater:600,normalFull:700,criticalFull:1400});
    const t={learned:true},s=get(id),c=db.jobs.find(j=>j.id===job);
    const item={s,c,t,baseJob:'acolyte'};
    const run=active=>projection.predict({...item,result:model.project(s,{jobBoost:boost(job,id,{mode,boss:true,active})},t)});
    const on=run(true),off=run(false),copy={...on};
    close(on.dps/off.dps,1.0835401157981803);
    close(projection.judexPreview(on,timed).normalFull,on.normalHit*7);
    assert.deepEqual(on,copy);
    close(on.normalFull,on.normalHit*3);
  }
  for(const mode of ['raid','wb','excluded'])assert.equal(projection.judexPreview(base,model.timedCast(job,id,mode,3)),null);
  assert.equal(projection.judexPreview({...base,hit:0},model.timedCast(job,id,'hero',3)),null);
  assert.equal(projection.judexPreview(base,model.timedCast(job,'adoramus','stage',3)),null);
});

test('兩版公告和置頂說明分開，保留原技能表並按現職掛載 321 筆增幅',()=>{
  assert.equal(db.version,'0.36.0');
  assert.equal(world.version,db.version);
  assert.equal(db.jobs.length,40);
  assert.equal(db.skills.length,246);
  assert.deepEqual(db.jobs.filter(j=>!db.jobUpdates[j.id]).map(j=>j.name),['盜賊','刺客','十字斬首者']);
  const jobs=Object.entries(db.jobUpdates);
  assert.deepEqual([1,2,3].map(stage=>jobs.filter(([id])=>db.jobs.find(x=>x.id===id).stage===stage)
    .reduce((n,[,j])=>n+Object.keys(j.entries).length,0)),[79,101,141]);
  const rows=jobs.flatMap(([,j])=>Object.entries(j.entries));
  const ids=[...new Set(rows.map(([id])=>id))];
  assert.equal(ids.filter(get).length,177);
  assert.equal(ids.filter(id=>!get(id)).length,16);
  assert.deepEqual(['coef','hits','cd','boundless'].map(k=>rows.filter(([,x])=>x[k]).length),[17,16,6,128]);
  assert.throws(()=>publicJobSettings(''),/待確認/);
  const updates=read('updates.html');
  assert.match(updates,/置頂公告.*無際篇章/);
  assert.doesNotMatch(updates,/尚未發布的預告/);
});

test('所有職業的登錄逐項驗算 6 個模式、一般與頭目、關閉增幅及排除模式',()=>{
  for(const [id,j] of Object.entries(db.jobUpdates))for(const [skill,entry] of Object.entries(j.entries)){
    for(const mode of ['stage','hero','bd','solo','raid','wb','excluded'])for(const boss of [false,true]){
      const x=boost(id,skill,{mode,boss});
      assert.equal(x.applied,entry.modes.includes(mode));
      assert.ok(x.factor>=1&&x.factor<=(j.cap?.[mode]??6));
      assert.ok(Number.isSafeInteger(x.hits)&&x.hits>=0&&x.cdCut>=0&&x.cdCut<1);
      assert.equal(boost(id,skill,{mode,elite:boss}).factor,x.factor);
      const off=boost(id,skill,{mode,boss,active:false});
      assert.deepEqual([off.factor,off.hits,off.cdCut],[1,0,0]);
      if(!x.applied)assert.deepEqual(x,off);
      const s=get(skill);
      if(s?.model){
        const result=model.simulate(s,{boss,jobBoost:x});
        assert.ok(result?.weight>0&&Number.isFinite(result.weight),id+'/'+skill+'/'+mode);
      }
    }
  }
});

test('同招只取現職，無際一般怪、頭目及扣除進階增幅分開判定',()=>{
  const boss={mode:'bd',boss:true};
  assert.equal(boost('wizard','firebolt',boss).factor,1.34);
  assert.equal(boost('warlock','firebolt',boss).factor,1);
  close(boost('sage','heavens_drive',boss).factor,1.46*1.11);
  close(boost('sage','heavens_drive',{...boss,advance:1.46}).factor,1.11);
  assert.equal(boost('sage','heavens_drive',{...boss,advance:2}).factor,1);
  assert.equal(boost('sorcerer','heavens_drive',boss).factor,1);
  assert.equal(boost('sorcerer','heavens_drive',{mode:'bd'}).factor,1.2);
  assert.equal(boost('royal_guard','shield_press',{mode:'bd'}).factor,1.61);
  assert.equal(boost('royal_guard','shield_press',boss).factor,1);
  assert.equal(boost('guillotine_cross','cross_impact',boss).factor,1);
  assert.equal(boost('arch_bishop','adoramus',boss).factor,1);
});

test('盾壓段數、回力雙向、冷卻與單招 DPS 連動，動態效果不灌入常駐倍率',()=>{
  const run=(job,id,mode='stage')=>model.simulate(get(id),{boss:true,jobBoost:boost(job,id,{boss:true,mode})});
  assert.equal(run('royal_guard','shield_press','raid').count,2);
  assert.equal(run('royal_guard','shield_press','excluded').count,1);
  close(run('royal_guard','shield_press').weight/run('royal_guard','shield_press','excluded').weight,2);
  assert.equal(run('blacksmith','axe_boomerang').count,4);
  assert.equal(run('rebellion','round_trip').count,24);
  const boosted=(job,id,mode,params={})=>model.simulate(get(id),{jobBoost:boost(job,id,{mode,boss:true}),...params});
  for(const mode of ['stage','raid','wb'])assert.equal(boosted('rebellion','round_trip',mode,{magazine:1}).count,mode==='stage'?30:24);
  assert.equal(boosted('soul_linker','esma','stage',{shots:4}).count,5);
  assert.equal(boosted('ranger','warg_strike','stage').before,6);
  assert.equal(boosted('ranger','warg_strike','stage',{haste:100}).before,4.5);
  assert.equal(run('wizard','jupitel_thunder').count,1);
  close(run('wizard','jupitel_thunder').weight/run('wizard','jupitel_thunder','excluded').weight,6);
  const cd=get('grand_cross').cd;
  close(run('royal_guard','grand_cross').before,cd*(1-.3333));
  close(run('crusader','grand_cross').before,cd/2);
  close(boost('arch_bishop','judex',{boss:true}).factor,1.0835401157981803);
  assert.equal(boost('arch_bishop','judex',{mode:'raid',boss:true}).factor,1);
  assert.equal(model.timedCast('arch_bishop','judex','stage',3).extra,4);
  assert.equal(model.timedCast('arch_bishop','judex','bd',9).extra,12);
  assert.equal(model.timedCast('warlock','comet','hero',1).cast,.5);
  for(const mode of ['wb','raid','excluded']){
    assert.equal(model.timedCast('arch_bishop','judex',mode,3),null);
    assert.equal(model.timedCast('warlock','comet',mode,1),null);
  }
});

test('33 個指定魔法組合不限鍛造元素，+8 增傷 70%、+9 與 +10 封頂 75%',()=>{
  const pairs=Object.entries(db.elements.forge.spells).flatMap(([job,list])=>list.map(id=>[job,id]));
  assert.equal(pairs.length,33);
  assert.equal(new Set(pairs.map(([,id])=>id)).size,12);
  for(const [job,id] of pairs){
    for(const forge of Object.keys(db.elements.forge.recipes)){
      for(const [forgeLevel,expected] of [[0,0],[1,5.25],[8,70],[9,75],[10,75]]){
        const x=hit(job,id,{forgeLevel,forge});
        assert.equal(x.forgeBonus,expected);
        close(x.multiplier,1+expected/100);
      }
    }
    assert.equal(hit(job,id,{blocked:'不符合資格'}).forgeBonus,0);
    assert.equal(hit(job,id,{chapter:false,affinityOff:true}).forgeBonus,0);
    assert.equal(hit(job,id,{forge:''}).forgeBonus,0);
  }
  for(const [job,id] of [['sage','earth_spike'],['arch_bishop','adoramus'],['arch_bishop','judex'],
    ['warlock','tetra_vortex'],['warlock','comet'],['super_novice','firebolt']]){
    assert.equal(model.spellForge(db.elements,job,id),false);
    assert.equal(hit(job,id).forgeBonus,0);
  }
  assert.equal(hit('warlock','comet').pending,true);
  const rod={id:'atk_rod',stat:'魔法',element:'neutral'};
  assert.equal(model.elementHit(db.elements,rod,{chapter:true,forge:'water',forgeLevel:10}).forgeBonus,105);
  for(const [q,id] of [['天地崩裂','heavens_drive'],['熔岩','volcano'],['洪水','deluge']]){
    assert.ok(book.find(db,{q}).includes(get(id)));
  }
  assert.equal(book.find(db,{q:'魔法鍛造'}).length,12);
});

test('無際隨武器按傷害擇優，指定魔法先比相剋，切換目標、解除及移除鍛造不殘留',()=>{
  const arm=args=>hit('swordsman','bash',{...region,weapon:'earth',forge:'water',converter:'fire',...args});
  assert.equal(arm().source,'鍛造');
  assert.equal(arm().forgeBonus,105);
  assert.equal(arm({defense:'earth'}).source,'鍛造'); // 2.05 > 2
  assert.equal(arm({defense:'wind'}).source,'轉換器');
  assert.equal(arm({defense:'wind'}).forgeBonus,0);
  assert.equal(arm({converter:'neutral'}).attack,'water');
  assert.equal(arm({converter:'neutral',forge:''}).attack,'earth');
  assert.equal(arm({converter:'neutral',defense:'water'}).multiplier,0);
  assert.equal(arm({previous:true}).multiplier,0);
  const spell=args=>hit('warlock','firebolt',{...region,forge:'wind',converter:'water',...args});
  assert.equal(spell().source,'轉換器');
  assert.equal(spell().forgeBonus,75);
  assert.equal(spell({defense:'earth'}).source,'技能');
  assert.equal(spell({defense:'water'}).source,'鍛造');
  assert.equal(spell({defense:'neutral'}).source,'技能');
  assert.equal(spell({chapter:true,region:false}).attack,'fire');
  assert.equal(spell({chapter:true,region:false}).multiplier,1.75);
  assert.equal(spell({converter:'missing'}),null);
});
