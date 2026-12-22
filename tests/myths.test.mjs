import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import createMyths from '../site/myths.js';
import model from '../site/skill-model.js';
import ui from '../site/card-ui.js';
import {compile} from '../tools/build.mjs';

const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8').replaceAll('\r\n','\n');
const {myths}=compile();
const data=JSON.parse(myths.match(/id="myth-data">([\s\S]*?)<\/script>/)[1]);
const subject=createMyths(data,model);
const world=JSON.parse(read('world.json'));
const icons=JSON.parse(read('skill-icons.json'));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);

test('迷思專區對應當版遊戲資料，三個主題可直接開啟，未支援的主題回到燃燒',()=>{
  assert.equal(read('myths.html'),myths);
  assert.ok(myths.includes('HANS V'+world.version));
  assert.equal(data.firebolt,59.265);
  const mage=JSON.parse(read('talents.json')).mage;
  assert.match(JSON.stringify(mage),/"id":"combustion"[^}]*"max":3/);
  assert.equal(icons.skills.firebolt,'mg_firebolt');
  assert.equal(icons.trees.mage[0].nodes.combustion,'mg_fireball');
  assert.deepEqual(world.cards.find(c=>c.id===4462).image,[300,400]);
  for(const name of ['burn','skill','mammoth']){
    assert.equal(subject.topic('#myths/'+name),name);
    assert.ok(myths.includes('data-myth="'+name+'"'));
    assert.ok(myths.includes('href="./myths.html#myths/'+name+'"'));
  }
  for(const raw of ['','#myths','#myths/unknown','#myths/skill/x','#myths/constructor','#other/mammoth']){
    assert.equal(subject.topic(raw),'burn');
  }
});
test('魔法師燃燒以直擊結算後數值起算，重複點燃只保留未結算的餘額',()=>{
  const base={hit:10000,points:3,dot:20,left:0};
  assert.deepEqual(subject.burn(base),{added:3600,carry:0,total:3600,second:360,tick:180});
  assert.deepEqual(subject.burn({...base,left:6}),{added:3600,carry:2160,total:5760,second:576,tick:288});
  assert.equal(subject.burn({...base,points:0}).total,0);
  assert.equal(subject.burn({...base,dot:0}).tick,150);
  near(subject.burn({...base,hit:37,points:1,dot:0}).tick,.185);
});
test('一轉火箭術每發計算一次基值，同一目標發數與暴擊分開處理',()=>{
  const base={matk:0,bonus:0,global:0,shots:5,crit:160,element:1.75};
  const result=subject.skill(base);
  near(result.hit,103.71375);
  near(result.critical,165.942);
  near(result.all,518.56875);
  near(result.allCritical,829.71);
  const full=subject.skill({...base,matk:150,bonus:20,global:10,element:1});
  near(full.power,model.attackPower(150,1));
  near(full.hit,59.265*(1+.045*(150/15.46)**2)*1.32);
  near(full.critical,full.hit*1.6);
});
test('猛瑪第八擊先更新平均，加成本卡 HP 只計一次，減半先於取整',()=>{
  const base={avg:10000,last:20000,hp:28,tier:0};
  const card=subject.mammoth(base);
  assert.equal(card.card,12);
  assert.equal(card.average,10300);
  near(card.hpFactor,1.3266);
  assert.equal(card.normal,44627);
  assert.equal(card.reduced,22313);
  assert.equal(subject.mammoth({...base,last:10000}).normal,43327);
  assert.equal(subject.mammoth({...base,tier:10}).normal,9685983);
});
test('猛瑪 11 個等級使用精確係數，排除副本欄，與卡片圖鑑顯示值逐級相符',()=>{
  const row=world.levels.rows[4462];
  assert.deepEqual(data.cardHP,row.stats[2]);
  assert.equal(data.tiers.length,11);
  assert.equal(data.tiers[6],'改⁵+1');
  assert.equal(subject.factors.length,data.tiers.length);
  subject.factors.forEach(([multiple,scaling],i)=>{
    near(Math.round(multiple*100)/100,row.effect[1][i]);
    near(Math.round(scaling*100)/100,row.effect[2][i]);
  });
});
test('關聯卡片、技能與套裝可交叉查詢，無關的卡片不顯示連結',()=>{
  assert.match(ui.mythLink(4462),/myths\.html#myths\/mammoth/);
  for(const id of [4276,4430])assert.match(ui.mythLink(id),/myths\.html#myths\/burn/);
  assert.equal(ui.mythLink(4001),'');
  assert.ok(read('skills.js').includes('./myths.html#myths/skill'));
  for(const s of world.sets.filter(s=>s.cards.includes(4462)))assert.ok(myths.includes('./sets.html#sets/'+s.id));
  assert.match(myths,/伊夫利特卡片.*待確認/);
});
