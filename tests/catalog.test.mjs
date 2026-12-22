import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {compile} from '../tools/build.mjs';
import search from '../site/catalog.js';
const url=path=>new URL('../site/'+path,import.meta.url);
const read=file=>readFileSync(url(file),'utf8');
const data=JSON.parse(read('cards.json'));
const {cards}=data;
const find=opts=>search.findCards(cards,opts).map(c=>c.id);
test('公開資料結構與 ID',()=>{
 assert.equal(data.source,'https://ro.hans-webgametw.com/');
 assert.match(data.version,/^\d+\.\d+\.\d+$/);
 assert.match(data.verified,/^\d{4}-\d{2}-\d{2}$/);
 assert.deepEqual(Object.keys(data).sort(),['cards','source','verified','version']);
 assert.ok(cards.length>=10);
 assert.equal(new Set(cards.map(c=>c.id)).size,cards.length);
 for(const c of cards){
   const fields='name chapter slot skill effect boss stage dropRate monsterId stageId'.split(' ');
   assert.deepEqual(Object.keys(c).sort(),[...fields,'id','art','stats','tags','note'].sort());
   assert.ok(Number.isInteger(c.id)&&c.id>0);
   assert.ok(Number.isInteger(c.art)&&c.art>=0&&c.art<10);
   for(const k of fields) assert.ok(typeof c[k]==='string'&&c[k].trim(),k);
   for(const k of ['tags','stats']) assert.ok(Array.isArray(c[k])&&c[k].length&&c[k].every(x=>typeof x==='string'&&x.trim()));
   assert.doesNotMatch(JSON.stringify(c),/[<>\r\n]|https?:|cookie|password|token|authorization/i);
 }
});
test('核對卡片及一般遠征來源',()=>{
 const routes={4197:'prontera',4128:'sewer',4143:'orcs',4147:'maze',4134:'c2_gef',4419:'c2_abyss',4168:'c2_glast',4430:'c3_thor',4374:'c4_juperos',4359:'c4_biolab'};
 for(const [k,v] of Object.entries(routes)){
   const c=cards.find(c=>c.id===Number(k));
   assert.equal(c.stageId,v);
   assert.equal(c.dropRate,'待確認');
 }
 assert.match(cards.find(c=>c.id===4419).note,/闖入/);
 for(const [id,stat] of [[4374,'對頭目與菁英傷害 +58.5%'],[4359,'暴擊率 +16.25%']]){
   const c=cards.find(c=>c.id===id);
   assert.ok(c.stats.includes(stat));
   assert.ok(c.effect.includes('49.7%'));
 }
});
test('關鍵字、全形數字、卡名分隔符、章節與部位可組合',()=>{
 assert.deepEqual(find({q:'水晶 深淵',chapter:'第二章',slot:'盔甲',tag:'控制'}),[4419]);
 assert.deepEqual(find({q:'闇十字刺客艾勒梅斯'}),[4359]);
 assert.deepEqual(find({q:'４１９７'}),[4197]);
 assert.deepEqual(find({q:'冷卻 90秒'}),[4197]);
 assert.deepEqual(find({q:'血',slot:'盾'}),[]);
 assert.deepEqual(find({q:'<script>'}),[]);
});
test('收藏與排序不更動原資料',()=>{
 const initial=JSON.stringify(cards);
 assert.deepEqual(find({saved:new Set([4197,4128]),sort:'id'}),[4128,4197]);
 assert.deepEqual(find({saved:new Set()}),[]);
 assert.equal(JSON.stringify(cards),initial);
});
test('本機頁面和 CSV 由同一份 JSON 產生',()=>{
 const {html,csv}=compile();
 assert.equal(html,read('index.html').replaceAll('\r\n','\n'));
 assert.equal(csv,read('cards.csv').replaceAll('\r\n','\n').replaceAll('\n','\r\n'));
 assert.equal(csv.trimEnd().split('\n').length,cards.length+1);
 const match=html.match(/<script type="application\/json" id="catalog">([\s\S]*?)<\/script>/);
 assert.deepEqual(JSON.parse(match[1]),data);
});
test('只發布指定檔案，不含外部腳本、遊戲原始檔或私密資料',()=>{
 const files=readdirSync(url(''),{recursive:true,encoding:'utf8'}).map(s=>s.replaceAll('\\','/'));
 assert.deepEqual(files.sort(),['art','art/relics.png','art/valley.png','atlas.css','atlas.html','atlas.js','calculator.css','calculator.js','cards.csv','cards.json','catalog.js','index.html','site.css','skills.css','skills.html','skills.js','skills.json','world.json']);
 for(const f of files){
   const stat=lstatSync(url(f));assert.ok(!stat.isSymbolicLink());
   if(f==='art')continue;
   assert.ok(stat.size>0);
   if(f.endsWith('.png')){assert.ok(stat.size<3000000);continue}
   assert.ok(stat.size<512000);
   assert.doesNotMatch(read(f),/document\.cookie|sessionStorage|XMLHttpRequest|WebSocket|fetch\s*\(|\/api\/|authorization:|bearer\s|https?:\/\/(?!ro\.hans-webgametw\.com\/|www\.w3\.org\/)/i);
 }
});
