import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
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
 assert.deepEqual(Object.keys(data).sort(),['cards','groups','source','verified','version']);
 assert.equal(cards.length,199);
 assert.deepEqual(['MVP','隱藏王','小王'].map(rarity=>find({rarity}).length),[60,10,129]);
 assert.deepEqual(cards.filter(c=>!c.sprite).map(c=>c.id).sort(),[4667,4668]);
 assert.deepEqual(cards.filter(c=>!c.stageId).map(c=>c.id).sort(),[4463,4998]);
 assert.equal(new Set(cards.map(c=>c.id)).size,cards.length);
 for(const c of cards){
   const fields='name chapter slot skill effect boss stage dropRate rarity category'.split(' ');
   assert.deepEqual(Object.keys(c).sort(),[...fields,'gs','id','sprite','image','monsterId','stageId','stageIds','chapters','stats','tags','note'].sort());
   assert.ok(Number.isInteger(c.id)&&c.id>0);
   assert.deepEqual(c.image,[300,400]);
   assert.ok(c.chapters.includes(c.chapter));
   assert.equal(c.stageIds[0]??null,c.stageId);
   if(c.sprite)assert.ok(c.sprite.id&&c.sprite.rect.length===4&&c.sprite.size.length===2&&c.monsterId);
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
 assert.deepEqual(find({q:'闇十字刺客艾勒梅斯',slot:'披風'}),[4359,4968]);
 assert.ok(find({q:'闇十字刺客艾勒梅斯'}).includes(4359));
 assert.deepEqual(find({q:'４１９７'}),[4197]);
 assert.deepEqual(find({q:'冷卻 90秒'}),[4197]);
 assert.ok(find({q:'血',slot:'盾'}).includes(4462));
 assert.deepEqual(find({q:'水晶龍',chapter:'第二章',slot:'盔甲',rarity:'MVP'}),[4419]);
 assert.deepEqual(find({q:'水晶龍',chapter:'第二章',slot:'盔甲',rarity:'小王'}),[]);
 assert.equal(find({chapter:'遠征副本'}).length,15);
 assert.ok(find({chapter:'遠征副本'}).includes(4143));
 assert.ok(find({chapter:'第一章'}).includes(4143));
 assert.deepEqual(find({q:'<script>'}),[]);
});
test('收藏與排序不更動原資料',()=>{
 const initial=JSON.stringify(cards);
 assert.deepEqual(find({saved:new Set([4197,4128]),sort:'id'}),[4128,4197]);
 assert.deepEqual(find({saved:new Set()}),[]);
 assert.equal(JSON.stringify(cards),initial);
});
test('王卡圖鑑橫幅下方直接顯示搜尋，說明與下載併入頁尾',()=>{
 const html=read('boss.html');
 assert.match(html,/<div class="wrap page">\s*<form id="filters"/);
 assert.doesNotMatch(html,/boss-tools|完整卡冊|id="about"/);
 const footer=html.match(/<footer>([\s\S]*?)<\/footer>/)[1];
 assert.match(footer,/id="catalog-help"/);
 for(const ext of ['csv','json'])assert.ok(footer.includes('href="./cards.'+ext+'" download'));
});
test('王卡來源採用遊戲標記，分類列內取聯集，與章節、部位、效果取交集',()=>{
 const categories=['一般 BOSS 卡','英雄卡','副本卡','小王卡','世界王卡','隱藏王卡','節慶卡'];
 assert.deepEqual(categories.map(category=>find({categories:category}).length),[32,41,15,91,3,7,10]);
 assert.equal(find({categories:'英雄卡,副本卡'}).length,56);
 const options={chapter:'第一章,第二章',slot:'盔甲,武器',categories:'一般 BOSS 卡,小王卡',tag:'生存,傷害'};
 const selected=cards.filter(c=>c.chapters.some(x=>['第一章','第二章'].includes(x))&&
   ['盔甲','武器'].includes(c.slot)&&['一般 BOSS 卡','小王卡'].includes(c.category)&&
   c.tags.some(x=>['生存','傷害'].includes(x))).map(c=>c.id);
 assert.ok(selected.length>0);
 assert.deepEqual(find(options),selected);
 assert.deepEqual(find({categories:'英雄卡',chapter:'第一章'}),[]);
});
test('王卡圖鑑可勾選多個章節、分類、部位及效果，重設和分頁後一律顯示原卡圖',()=>{
 const html=read('boss.html'),elements={},frames=[];
 for(const [,id] of html.matchAll(/\bid="([\w-]+)"/g)){
   elements[id]={value:'',options:[],classList:{toggle(){}},add(o){this.options.push(o)},
    addEventListener(type,fn){this[type]=fn},setAttribute(){},focus(){},scrollIntoView(){},querySelector:()=>({focus(){}}),
    querySelectorAll(){
      return [...this.innerHTML.matchAll(/data-photo="(\d+)"/g)].map(([,photo])=>({
       dataset:{photo},clientHeight:80,clientWidth:80,append:f=>frames.push(f)
      }));
    }};
 }
 for(const id of ['chapter','card-groups','rarity','slot','tag']){
   const group=elements[id];
   group.clear={setAttribute(k,v){this[k]=v}};
   group.querySelector=()=>group.clear;
   group.querySelectorAll=()=>group.boxes=[...group.innerHTML.matchAll(/type="checkbox" value="([^"]+)"/g)].map(([,value])=>({value,checked:false}));
 }
 elements.sort.value=html.match(/<select id="sort"[^>]*><option value="([^"]+)"/)[1];
 assert.equal(elements.sort.value,'gs-desc');
 elements['boss-levels'].textContent=html.match(/id="boss-levels">([\s\S]*?)<\/script>/)[1];
 elements.catalog.textContent=html.match(/id="catalog">([\s\S]*?)<\/script>/)[1];
 const stored=new Map([['hans-card-job-v1','劍士'],['hans-boss-art-v1','sprite']]);
 const location=new URL('https://example.invalid/boss.html?job=弓箭手');
 const ctx={URL,URLSearchParams,location,history:{replaceState(_state,_title,url){location.href=url}},
   localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)},
   document:{getElementById:id=>elements[id],querySelectorAll:()=>[],createElement:()=>({credentialless:false,setAttribute(k,v){this[k]=v}})},
   window:{isSecureContext:true,addEventListener(){}},Option:class{constructor(label,value){this.value=value}}
 };
 runInNewContext(read('gs.js')+'\n'+read('portraits.js')+'\n'+read('catalog.js'),ctx);
 assert.equal(elements.total.textContent,199);
 assert.equal(elements['gs-job'].value,'遠程');
 const visibleIDs=()=>[...elements.results.innerHTML.matchAll(/data-card="(\d+)"/g)].map(m=>Number(m[1]));
 const topRanged=[...cards].sort((a,b)=>b.gs[1]-a.gs[1]||a.id-b.id).slice(0,18).map(c=>c.id);
 assert.deepEqual(visibleIDs(),topRanged);
 assert.equal(stored.get('hans-card-job-v1'),'劍士');
 assert.equal(frames.length,18);
 assert.ok(frames.every(f=>f.credentialless&&f.sandbox===''&&f.referrerPolicy==='no-referrer'));
 elements.pager.onclick({target:{closest:()=>({dataset:{step:'1'}})}});
 assert.match(elements.status.textContent,/19–36/);
 const check=(id,v)=>{
   const box=elements[id].boxes.find(o=>o.value===v);
   assert.ok(box,v);box.checked=true;elements[id].onchange();
 };
 check('card-groups','英雄卡');check('card-groups','副本卡');
 assert.equal(elements.total.textContent,56);
 assert.equal(location.searchParams.get('categories'),'英雄卡,副本卡');
 assert.equal(location.searchParams.get('page'),null);
 elements['card-groups'].clear.onclick();
 assert.equal(elements.total.textContent,199);
 assert.equal(location.searchParams.get('categories'),null);
 for(const [id,v] of Object.entries({chapter:'第二章',rarity:'MVP',slot:'盔甲'}))check(id,v);
 elements.q.value='水晶龍';elements.q.input();
 assert.equal(elements.total.textContent,1);
 assert.match(frames.at(-1).srcdoc,/cards\/4419\.png/);
 assert.equal(elements.images,undefined);
 assert.ok(frames.every(f=>f.srcdoc.includes('/cards/')&&!f.srcdoc.includes('/sprites/')));
 elements.sort.value='chapter';elements.sort.onchange();
 assert.equal(location.searchParams.get('sort'),'chapter');
 elements.filters.onreset({preventDefault(){}});
 assert.equal(elements.sort.value,'gs-desc');
 assert.equal(location.searchParams.has('sort'),false);
 assert.deepEqual(visibleIDs(),topRanged);
 assert.equal(elements.total.textContent,199);
 for(const id of ['chapter','card-groups','rarity','slot','tag'])assert.ok(elements[id].boxes.every(b=>!b.checked));
 for(const id of ['detail-job','gs-power','copy','atlas-card'])elements[id]={};
 elements.panel.showModal=()=>{elements.panel.open=true};
 assert.equal(elements['catalog-help'].hidden,false);
 elements['catalog-help'].onclick();
 assert.equal(elements.panel.open,true);
 assert.match(elements.body.innerHTML,/資料說明/);
 elements.panel.open=false;
 elements.results.click({target:{closest:()=>({dataset:{card:'4640'}})}});
 assert.match(frames.at(-1).srcdoc,/cards\/4640\.png/);
 assert.equal(elements['detail-job'].value,'遠程');
 assert.match(elements.body.innerHTML,/單卡 GS 115/);
 elements['detail-job'].value='魔法';elements['detail-job'].onchange();
 assert.match(elements['gs-power'].innerHTML,/單卡 GS 107/);
 assert.equal(elements['gs-job'].value,'魔法');
 assert.equal(location.searchParams.get('job'),'魔法');
 assert.equal(location.hash,'#card-4640');
 assert.equal(new URLSearchParams(elements['atlas-card'].href.split('?')[1]).get('job'),'魔法');
 assert.equal(stored.get('hans-card-job-v1'),'魔法');
});
test('本機頁面和 CSV 由同一份 JSON 產生',()=>{
 const {html,csv,catalog}=compile();
 assert.deepEqual(catalog,data);
 assert.equal(html,read('boss.html').replaceAll('\r\n','\n'));
 assert.equal(csv,read('cards.csv').replaceAll('\r\n','\n').replaceAll('\n','\r\n'));
 assert.equal(csv.trimEnd().split('\n').length,cards.length+1);
 const match=html.match(/<script type="application\/json" id="catalog">([\s\S]*?)<\/script>/);
 assert.deepEqual(JSON.parse(match[1]),data);
});
test('只發布指定檔案，不含外部腳本、遊戲原始檔或私密資料',()=>{
 const files=readdirSync(url(''),{recursive:true,encoding:'utf8'}).map(s=>s.replaceAll('\\','/'));
 assert.deepEqual(files.sort(),['art','art/relics.png','art/valley.png','atlas.css','atlas.html','atlas.js','attributes.css','attributes.js','boss.html','calculator.css','calculator.js','cards.csv','cards.json','catalog.js','favicon.svg','gs.js','image-cache.js','index.html','loadout.css','loadout.js','navigation.css','portraits.js','projection.js','raid.js','site.css','skill-icons.json','skill-model.js','skills.css','skills.html','skills.js','skills.json','talent-rules.js','talents.css','talents.js','talents.json','theme.css','theme.js','touch-icon.png','updates.css','updates.html','updates.js','world.json']);
 for(const f of files){
   const stat=lstatSync(url(f));assert.ok(!stat.isSymbolicLink());
   if(f==='art')continue;
   assert.ok(stat.size>0);
   if(f.endsWith('.png')){assert.ok(stat.size<3000000);continue}
   assert.ok(stat.size<(f==='skills.html'?780000:512000));
   const text=read(f);
   const checked=f==='image-cache.js'?text.replace('fetch(remote+path,{','approvedImageRead({'):text;
   assert.doesNotMatch(checked,/document\.cookie|sessionStorage|XMLHttpRequest|WebSocket|fetch\s*\(|\/api\/|authorization:|bearer\s|https?:\/\/(?!ro\.hans-webgametw\.com\/|www\.w3\.org\/)/i);
 }
});
