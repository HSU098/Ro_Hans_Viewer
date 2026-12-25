import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compile} from '../tools/build.mjs';
import createUpdates from '../site/updates.js';

const read=name=>readFileSync(new URL('../site/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n');
const {updates,news}=compile();
const app=createUpdates(news);

test('版本記錄獨立成頁，保留全部公告及同版號的不同類型',()=>{
  assert.equal(read('updates.html'),updates);
  const data=JSON.parse(updates.match(/id="updates-data">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(data.news,news);
  assert.equal(data.version,JSON.parse(read('world.json')).version);
  assert.equal(news.length,125);
  assert.equal(news.filter(x=>x.type!=='同版修正').length,123);
  assert.equal(new Set(news.map(x=>x.id)).size,news.length);
  assert.equal(new Set(news.map(x=>x.version)).size,122);
  assert.equal(news[0].version,'V'+data.version);
  assert.equal(news.at(-1).version,'V0.5.0');
  assert.deepEqual(app.find({q:'０.２８.３６'}).map(x=>x.type),['預告','更新']);
  assert.deepEqual(app.find({q:'第六章 四轉',type:'預告',series:'V0.28'}).map(x=>x.id),['0.28.36-preview']);
  assert.deepEqual(app.find({q:'第六章',type:'預告',series:'V0.27'}),[]);
});
test('V0.30 至 V0.34 歷史十二則公告分開保留並連回試算',()=>{
  assert.deepEqual(news.slice(2,14).map(x=>x.id),['0.34.0','0.34.0-revision-1224','0.33.2','0.33.1','0.33.0','0.32.0','0.31.3','0.31.2','0.31.1','0.31.0','0.30.1','0.30.0']);
  for(const [i,term] of ['鍛造後倍率上限 ×1.75','組隊擲骰','魔法另比較技能屬性','盾牌卡','試煉洞窟','伺服器','轉換器券','鍛造表','背包','74 張','戰力','伊夫利特'].entries())assert.ok(news[i+2].summary.includes(term));
  assert.deepEqual(app.find({series:'V0.34'}).map(x=>x.type),['更新','同版修正']);
  assert.deepEqual(app.find({type:'同版修正',q:'風靈之劍 組隊擲骰'}),[news[3]]);
  assert.equal(app.parse('#news/0.34.0-revision-1224').item,news[3]);
  assert.ok(updates.includes('./myths.html#myths/burn')&&updates.includes('./skills.html#calculator'));
});
test('V0.29.0 同版修正可搜尋、篩選和分享，原公告連結不變',()=>{
  const entry=app.parse('#news/0.29.0-revision-1222').item;
  assert.equal(entry.type,'同版修正');
  assert.equal(app.parse('#news/0.29.0').item.type,'更新');
  assert.deepEqual(app.find({type:'同版修正',q:'飛拉加里安 300251'}),[entry]);
  assert.deepEqual(app.find({q:'V0.29.0'}).map(x=>x.type),['同版修正','更新']);
  assert.match(entry.summary,/四件套特殊機制.*額外加成減半.*套裝能力值完整/);
});
test('舊網址、公告連結與篩選值可還原，分享舊版時直接定位該頁',()=>{
  const old=app.parse('#news/0.28.36-preview?q=第六章&type=預告');
  assert.equal(old.item.type,'預告');
  assert.deepEqual(app.list(old).rows,[old.item]);
  for(const item of news){
    const state=app.parse(app.link({},item.id));
    assert.equal(state.item,item);
    assert.ok(app.list(state).rows.includes(item));
    assert.ok(app.entry(item,{}).includes('href="#news/'+item.id+'"'));
  }
  const search={q:'卡片 & 技能',type:'更新',series:'V0.28',page:2};
  assert.deepEqual(app.parse(app.link(search)),{...search,item:undefined});
  assert.equal(app.list(app.parse('#news?page=2')).rows[0],news[18]);
  assert.equal(app.list(app.parse('#news?page=9999')).rows.at(-1),news.at(-1));
});
test('不合法的分類與版號不套用，網址參數及公告文字不插入網頁程式碼',()=>{
  const state=app.parse('#news/unknown?type=unknown&series=404&page=-2');
  assert.deepEqual(state,{q:'',type:'',series:'',page:1,item:undefined});
  const markup=app.entry({...news[0],name:'<script>',summary:'<img>'},{q:'"><script>'});
  assert.doesNotMatch(markup,/<script|<img|onerror=/i);
});

test('公告原文、歷史摘要與核對明細分開，預告及同版修正不借用別版原文',()=>{
 const {details}=JSON.parse(updates.match(/id="updates-data">([\s\S]*?)<\/script>/)[1]);
 assert.equal(Object.keys(details).length,news.length);
 assert.equal(Object.values(details).filter(d=>d.official).length,116);
 assert.equal(details['0.31.2'].official,null);
 assert.equal(details['0.34.0-revision-1224'].official,null);
 assert.ok(details['0.34.0'].notes.some(x=>x.name==='職業'&&x.changes.length===37));
 assert.ok(details['0.29.0-revision-1222'].notes.some(x=>x.name==='裝備套裝'));
 assert.notEqual(details['0.28.36-preview'].official.title,details['0.28.36'].official.title);
 assert.doesNotMatch(JSON.stringify(details),/<script|undefined|\[object Object\]/i);
 const indexed=createUpdates(news,details);
 for(const [id,r] of Object.entries(details))if(r.official){
   assert.ok(indexed.find({q:r.official.title.slice(0,16)}).some(x=>x.id===id),id);
 }
});

test('同版的職業平衡分頁可搜尋，依現職切開合併公告',()=>{
 const {details}=JSON.parse(updates.match(/id="updates-data">([\s\S]*?)<\/script>/)[1]);
 const book=JSON.parse(readFileSync(new URL('../site/skills.html',import.meta.url),'utf8').match(/id="balance-data">([\s\S]*?)<\/script>/)[1]);
 assert.equal(Object.keys(book).length,40);
 assert.ok(Object.values(book).every(list=>list.length&&list.every(line=>line&&!line.includes('－'))));
 assert.match(book.arch_bishop[0],/3 → 7 道/);
 assert.doesNotMatch(book.arch_bishop[0],/猛龍/);
 assert.equal(book.crusader.length,2);
 assert.match(book.assassin[0],/不變/);
 assert.ok(createUpdates(news,details).find({q:'職業平衡 座狼突襲'}).some(x=>x.id==='0.34.0'));
});

test('三種時間軸可依版號、類型、關鍵字篩選並分享，各自返回同一份清單',()=>{
 const data=JSON.parse(updates.match(/id="updates-data">([\s\S]*?)<\/script>/)[1]);
 const history=JSON.parse(updates.match(/id="card-history">([\s\S]*?)<\/script>/)[1]);
 const books=createUpdates.recordBooks(data,history);
 assert.deepEqual(books['card-log'].map(r=>r.id),history.events.map(r=>r.id));
 assert.deepEqual(history,JSON.parse(read('atlas.html').match(/id="card-history">([\s\S]*?)<\/script>/)[1]));
 for(const row of books.balance){
   assert.ok(row.lines.length,row.id);
   assert.ok(row.lines.every(line=>data.details[row.id].official.lines.includes(line)));
 }
 assert.equal(data.jobs.jobs.length,40);
 assert.equal(data.jobs.skills.find(s=>s.id==='judex').hit.title,'基礎 3 段');
 for(const [section,rows] of Object.entries(books)){
   const index=createUpdates(rows,{},section);
   for(const item of rows){
     const state={q:item.version,type:item.type,series:item.version.slice(0,item.version.lastIndexOf('.')),page:1};
     const route=index.link(state,item.id);
     assert.ok(route.startsWith('#'+section+'/'));
     assert.deepEqual(index.parse(route),{...state,item});
     assert.ok(index.list(state).rows.includes(item));
   }
 }
 const cards=createUpdates(books['card-log'],{},'card-log');
 assert.equal(cards.find({q:'#4145 別西卜'}).at(0).id,'0.36.0');
 assert.equal(cards.find({q:'#414'}).length,0);
 assert.equal(cards.list({page:2}).page,2);
 assert.equal(cards.find({type:'同版修正'})[0].id,'0.29.0-revision-1222');
 assert.equal(createUpdates(books.balance,{},'balance').find({q:'審判之光 大主教'})[0].id,'0.34.0');
 assert.match(read('skills.html'),/輸出試算\(停更\)/);
 assert.match(read('calculator.js'),/預估DPS[\s\S]*暫停更新/);
});
