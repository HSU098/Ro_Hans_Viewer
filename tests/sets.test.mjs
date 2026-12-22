import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import createSets from '../site/sets.js';
import createAtlas from '../site/atlas.js';
import {compile,setCatalog} from '../tools/build.mjs';

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8').replaceAll('\r\n','\n');
const world=JSON.parse(read('world.json')),html=read('sets.html');
const catalog=JSON.parse(html.match(/id="set-data">([\s\S]*?)<\/script>/)[1]);
const app=createSets(catalog);
const verify=(id,ids)=>app.check(app.byId.get(id),new Set(ids));
test('獨立卡片套裝頁和兩個圖鑑的所有組合、圖片及成員連結一致',()=>{
  assert.equal(html,compile().sets);
  assert.deepEqual(catalog,JSON.parse(JSON.stringify(setCatalog(world))));
  assert.equal(catalog.version,'0.29.0');
  assert.equal(catalog.cards.length,129);
  assert.equal(catalog.sets.length,32);
  assert.equal(catalog.sets.flatMap(s=>s.tiers).length,49);
  const atlas=createAtlas(world);
  for(const c of catalog.cards){
    const original=world.cards.find(x=>x.id===c.id);
    assert.deepEqual(c.image,original.image);
    assert.ok(c.source.length>0);
    const detail=atlas.detail('cards',original);
    for(const s of catalog.sets.filter(x=>x.cards.includes(c.id)))assert.ok(detail.includes('href="./sets.html#sets/'+s.id+'"'));
  }
  for(const boss of JSON.parse(read('cards.json')).cards){
    assert.deepEqual(boss.combos,catalog.sets.filter(s=>s.cards.includes(boss.id)).map(({id,name})=>({id,name})));
  }
});
test('新舊組合、部位及精確卡號篩選，支援同一張卡加入多組',()=>{
  assert.equal(app.find({kind:'卡片套裝'}).length,17);
  assert.equal(app.find({kind:'雙卡組合'}).length,15);
  assert.equal(app.find({scope:'new'}).length,14);
  assert.equal(app.find({scope:'prior'}).length,18);
  assert.equal(app.find({scope:'new',kind:'雙卡組合'}).length,5);
  assert.equal(app.find({q:'＃３０００１９ 龍息',slot:'飾品'})[0].id,'pair-300019');
  assert.equal(app.find({q:'#300251'}).length,0);
  assert.ok(app.find({q:'蟻后'}).some(s=>s.id==='S5'));
  assert.ok(app.find({q:'#4352'}).length>1);
  assert.equal(app.find({q:'<script>'}).length,0);
});
test('套裝試配核對替代卡、原卡配對、必要卡及額外聯動',()=>{
  assert.equal(verify('S1',[4346,4352,4349,4676,4351,4675]).count,3);
  assert.equal(verify('S4',[4401,4402,4400,4351,4349]).count,0);
  const blood=app.byId.get('S4');
  assert.equal(verify('S4',blood.cards.slice(0,6)).count,3);
  assert.deepEqual(verify('S4',blood.cards.slice(0,6)).tiers.map(t=>t.active),[true,true,false]);
  const ant=app.byId.get('S5');
  assert.equal(verify('S5',ant.cards.filter(id=>id!==4146)).tiers.at(-1).active,false);
  assert.equal(verify('S5',ant.cards.slice(1)).tiers.at(-1).active,true);
  assert.equal(verify('S6',[4991]).count,0);
  for(const s of catalog.sets){
    assert.ok(verify(s.id,[]).tiers.every(t=>!t.active));
    assert.ok(verify(s.id,s.cards).tiers.every(t=>t.active));
  }
});
test('元素調和檢查指定跨區組合，任選兩張不生效',()=>{
  assert.equal(verify('S17',[4457,300148]).tiers[0].active,false);
  assert.equal(verify('S17',[4457,4509]).tiers[0].active,false);
  assert.match(verify('S17',[4457,27298]).hint,/火、水/);
  assert.match(verify('S17',[27310,27304]).hint,/聖、念/);
  assert.equal(verify('S17',[4457,27298,4509]).matched.length,2);
});
test('15 組雙卡依主卡逐級取值，隱藏王限定配對只增強指定機制',()=>{
  const pairs=app.find({kind:'雙卡組合'});
  for(const s of pairs){
    assert.equal(s.id,'pair-'+s.cards[0]);
    assert.equal(s.cards.length,2);
    assert.equal(s.tiers[0].effect,s.levels[0].effect);
    assert.deepEqual(s.levels.map(l=>l.level),world.levels.tiers[world.levels.rows[s.cards[0]].levels]);
  }
  const magic=app.byId.get('pair-4367');
  assert.match(magic.levels[0].effect,/38\.34%/);
  assert.match(magic.levels[5].effect,/47\.25%/);
  for(const [id,partner] of [[4516,27209],[4526,4591],[27328,300272],[27360,27225],[300019,300195]]){
    const s=app.byId.get('pair-'+id);
    assert.deepEqual(s.cards,[id,partner]);
    assert.ok(s.levels.every(l=>l.effect.includes('×1.3')));
  }
});
