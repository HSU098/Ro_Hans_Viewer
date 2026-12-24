import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import raid from '../site/raid.js';

const read=file=>JSON.parse(readFileSync(new URL('../site/'+file,import.meta.url),'utf8'));
const {skills}=read('skills.json');
const stages=read('world.json').stages.filter(s=>s.mode==='遠征副本');
import {default as model} from '../site/skill-model.js';
const supported=model.direct;
const models=skills.filter(supported);
const hit=(number,phase,id,options)=>raid.factor('raid_r'+number,phase,id,skills.find(s=>s.id===id)?.job,options);
const near=(actual,expected)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-10,actual+' ≠ '+expected);

test('八個遠征首領共十五種狀態，196 招全部可計算，其他技能與無效輸入不猜值',()=>{
  assert.equal(stages.length,8);
  assert.equal(models.length,196);
  let checks=0;
  for(const stage of stages){
    const phases=raid.phases(stage.id);
    assert.ok(phases.length>0);
    assert.equal(new Set(phases.map(p=>p.id)).size,phases.length);
    for(const p of phases){
      assert.match(p.name,/\p{Script=Han}/u);
      for(const skill of skills){
        const value=raid.factor(stage.id,p.id,skill.id,skill.job);
        if(['auto_shadow_spell','hindsight'].includes(skill.id)){assert.ok(Number.isFinite(value));continue}
        if(!supported(skill)){assert.equal(value,null);continue}
        assert.ok(Number.isFinite(value)&&value>0&&value<=3,stage.id+' '+p.id+' '+skill.id);
        checks++;
      }
    }
  }
  assert.equal(checks,2940);
  assert.deepEqual(raid.phases('solo_dg'),[]);
  assert.equal(raid.factor('solo_dg','base','bash','swordsman'),null);
  assert.equal(hit(5,'','bash'),null);
  assert.equal(hit(3,'missing','bash'),null);
  assert.equal(hit(1,'base','unknown'),null);
  assert.equal(raid.factor('raid_r7','normal','comet','unknown'),null);
});

test('單體、範圍、遠程和近戰分別判定，含同招符合多項及無標記的情況',()=>{
  near(hit(1,'base','firebolt'),.2);
  near(hit(1,'base','fire_arrow'),1);
  near(hit(2,'base','throw_stone'),.3);
  near(hit(2,'base','arrow_rain'),1);
  near(hit(2,'base','firebolt'),1.5);
  near(hit(3,'base','firebolt'),1);
  near(hit(3,'base','bash'),.15);
  near(hit(3,'base','magnum'),1.3);
  const count=(n,x)=>models.filter(s=>Math.abs(hit(n,'base',s.id)-x)<1e-9).length;
  near(hit(3,'base','cross_ripper_slasher'),.15);
  assert.deepEqual([count(1,.2),count(2,.3),count(3,.15),count(3,1.3)],[55,13,116,60]);
});

test('天使之光每跳是聖屬性範圍魔法，首領的近戰、遠程及魔法特性可同時作用',()=>{
  const id='signum_crucis';
  const expected=[
    {base:.2},{base:.2*1.5},{base:1.3},{base:1.6},
    {red:.1,yellow:.1,blue:1,green:.5},{base:1.5},
    {normal:.5*.5*1.3,ethereal:.5*.5*1.3},
    {physical:1,magic:.05,physical_half:1.3,magic_half:.05*1.3}
  ];
  for(const [i,phases] of expected.entries()){
    for(const [phase,value] of Object.entries(phases))near(hit(i+1,phase,id),value);
  }
  near(raid.factor('raid_r7','ethereal',id,'monk'),.325);
  near(hit(4,'base',id,{element:'holy',cap:1.2}),1.2);
  near(hit(6,'base',id,{element:'neutral'}),1);
  near(hit(6,'base',id,{element:'shadow'}),0);
  near(hit(2,'base','aqua_benedicta'),.3);
});

test('三轉按當前職業判定，繼承的一二轉技能仍沿用技能分類',()=>{
  near(hit(3,'base','comet'),.15);
  near(hit(1,'base','genesis_ray'),1);
  near(hit(2,'base','genesis_ray'),.2);
  near(raid.factor('raid_r3','base','storm_gust','warlock'),1.3);
  near(raid.factor('raid_r2','base','beast_strafing','ranger'),1.5);
  near(hit(4,'base','adoramus'),1);
  near(hit(4,'base','adoramus',{element:'holy'}),1.6);
});

test('暗屬性免疫為零，聖屬性弱點可和物理減傷疊乘，元素上限先作用',()=>{
  near(hit(4,'base','holy_light'),1.6);
  near(hit(4,'base','holy_cross'),.8);
  near(hit(6,'base','holy_light'),1.5);
  near(hit(6,'base','holy_cross'),.15);
  near(hit(6,'base','holy_cross',{element:'holy',cap:1.2}),.12);
  near(hit(4,'base','holy_cross',{element:'neutral'}),.5);
  near(hit(6,'base','bash',{element:'shadow'}),0);
  assert.equal(hit(6,'base','bash',{element:'?'}),null);
});

test('皇后每 40 秒換色，魔法優先於近戰，近戰優先於遠程',()=>{
  const colors=id=>raid.phases('raid_r5').map(p=>hit(5,p.id,id));
  assert.deepEqual(colors('frost_nova'),[.1,.1,1,.5]);
  assert.deepEqual(colors('throw_stone'),[1,.1,.1,.5]);
  assert.deepEqual(colors('arrow_rain'),[.1,1,.1,.5]);
});

test('安庫每 30 秒虛化 8 秒，額外物理減傷與原有特性相乘',()=>{
  near(hit(7,'normal','firebolt'),.25);
  near(hit(7,'ethereal','firebolt'),.25);
  near(hit(7,'normal','throw_stone'),.65);
  near(hit(7,'ethereal','throw_stone'),.0325);
  near(hit(7,'ethereal','bash'),.065);
});

test('別西卜每 35 秒輪換減傷，半血時兩種狀態的遠程都另乘 1.3',()=>{
  const forms=id=>raid.phases('raid_r8').map(p=>hit(8,p.id,id));
  assert.deepEqual(forms('bash'),[.05,1,.05,1]);
  assert.deepEqual(forms('double_strafe'),[.05,1,.065,1.3]);
  assert.deepEqual(forms('firebolt'),[1,.05,1.3,.065]);
  assert.deepEqual(forms('frost_nova'),[1,.05,1,.05]);
});
