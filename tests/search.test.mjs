import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import rules from '../site/search.js';
import createAtlas from '../site/atlas.js';
import {findCards} from '../site/catalog.js';
import createSets from '../site/sets.js';
import {setCatalog} from '../tools/build.mjs';

const read=file=>JSON.parse(readFileSync(new URL('../site/'+file,import.meta.url),'utf8'));
const world=read('world.json'),catalog=read('cards.json'),atlas=createAtlas(world),sets=createSets(setCatalog(world));
test('兩本卡冊及套裝共用卡號、全形與多詞查詢，井號精確比對',()=>{
  for(const q of ['4430','#4430','＃４４３０','# 4430','伊夫，＃４４３０','伊夫 #4430']){
    assert.deepEqual(atlas.find('cards',{q}).map(x=>x.id),[4430]);
    assert.deepEqual(findCards(catalog.cards,{q}).map(x=>x.id),[4430]);
    assert.ok(sets.find({q}).some(x=>x.cards.includes(4430)));
  }
  for(const q of ['#443','#430','#999999']){
    assert.equal(atlas.find('cards',{q}).length,0);
    assert.equal(findCards(catalog.cards,{q}).length,0);
    assert.equal(sets.find({q}).length,0);
  }
});
test('俗稱只供搜尋，卡片仍顯示原始名稱',()=>{
  for(const q of ['猛馬','猛瑪','硬石猛馬']){
    for(const rows of [atlas.find('cards',{q}),findCards(catalog.cards,{q})]){
      assert.equal(rows.find(c=>c.id===4462)?.name,'硬石猛瑪卡片');
    }
  }
  assert.deepEqual(rules.terms('暴擊率，暴擊'),rules.terms('爆率 爆擊'));
  assert.deepEqual(rules.terms('齊爾－Ｄ－０１'),rules.terms('齊爾d01'));
});
