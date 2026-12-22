import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import createAtlas from '../site/atlas.js';
import createCardGS from '../site/gs.js';
const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const world=JSON.parse(read('world.json'));
const {groups,rows}=world.gs;
const atlas=createAtlas({...world,news:[]});
const card=id=>world.cards.find(c=>c.id===id);

test('單卡分數對齊 40 職業、393 張卡及 3,725 種等級組合',()=>{
  assert.deepEqual(groups.map(g=>g.name),['近戰','遠程','魔法']);
  assert.deepEqual(groups.flatMap(g=>g.jobs).sort(),JSON.parse(read('skills.json')).jobs.map(j=>j.name).sort());
  assert.deepEqual(Object.keys(rows).map(Number).sort(),world.cards.map(c=>c.id).sort());
  assert.equal(Object.values(rows).flat().length,3725);
  assert.equal(Object.values(rows).filter(r=>new Set(r[0]).size>1).length,53);
  for(const c of world.cards){
    const levels=rows[c.id];
    assert.equal(levels.length,atlas.level(c).labels.length);
    for(const scores of levels){
      assert.equal(scores.length,groups.length);
      assert.ok(scores.every(v=>Number.isInteger(v)&&v>=0));
    }
    assert.ok(atlas.tile('cards',c).includes(atlas.gs.label(levels[0])));
  }
});
test('選擇職業可看單一分數，空缺與 0 分不混用',()=>{
  const gs=createCardGS(groups);
  assert.equal(gs.label(rows[4640][0]),'GS 92–115');
  for(const [name,value] of [['劍士','92'],['弓箭手','115'],['魔法師','107']]){
    gs.choose(name);
    assert.equal(gs.format(rows[4640][0]),value);
    assert.equal(gs.format(rows[4204][0]),'0');
    assert.equal(gs.format(null),'待確認');
  }
  gs.choose('未列出的職業');
  assert.equal(gs.job,'');
  assert.equal(gs.format([0,null,0]),'待確認');
  assert.equal(gs.label(rows[94441][0]),'GS 38');
});
test('原卡、改造卡、副本卡依實際等級更新，各職業各自與原卡比較',()=>{
  const app=createAtlas({...world,news:[]});
  app.gs.choose('弓箭手');
  assert.match(app.detail('cards',card(4121)),/單卡 GS 263/);
  assert.match(app.levelText(card(4121),1),/單卡 GS 313.*遠程<b>313<\/b><small>\+50/s);
  assert.match(app.levelText(card(4419),3),/單卡 GS 111/);
  const c=card(4143);
  assert.match(app.levelText(c,app.level(c).labels.indexOf('副本')),/單卡 GS 252.*\+215/s);
  assert.match(app.detail('cards',card(94441)),/單卡 GS 38/);
  assert.match(app.detail('cards',card(4204)),/單卡 GS 0/);
});
test('王卡 JSON 與 CSV 同時列出原卡的三組分數',()=>{
  const boss=JSON.parse(read('cards.json')),csv=read('cards.csv').trim().split(/\r?\n/);
  assert.deepEqual(boss.groups,groups);
  assert.ok(csv[0].endsWith(groups.map(g=>'"'+g.name+'原卡 GS（推算）"').join(',')));
  boss.cards.forEach((c,i)=>{
    assert.deepEqual(c.gs,rows[c.id][0]);
    assert.ok(csv[i+1].endsWith(c.gs.map(v=>'"'+v+'"').join(',')));
  });
});
