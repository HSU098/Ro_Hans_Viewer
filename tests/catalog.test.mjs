import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {compile} from '../tools/build.mjs';
import search from '../site/catalog.js';
import cardUI from '../site/card-ui.js';
const url=path=>new URL('../site/'+path,import.meta.url);
const read=file=>readFileSync(url(file),'utf8');
const data=JSON.parse(read('cards.json'));
const {cards}=data;
const find=opts=>search.findCards(cards,opts).map(c=>c.id);
test('重繪篩選和排序時保留已解碼縮圖，依新資料更新卡片順序及連結',()=>{
 const photo=(id,ready=true)=>({dataset:{photo:id},querySelector:()=>ready});
 const a=photo('4430'),b=photo('4487'),failed=photo('4462',false);
 const original=[a,b,failed];
 const next={childNodes:[],querySelectorAll(){return this.childNodes}};
 for(const [index,id] of ['4487','4430','4462','4430'].entries()){
   next.childNodes.push({...photo(id),replaceWith(node){next.childNodes[index]=node}});
 }
 const root={firstElementChild:a,querySelectorAll:()=>original,ownerDocument:{createElement:()=>next},
   replaceChildren(...items){this.items=items}};
 cardUI.replaceRows(root,'更新的連結');
 assert.equal(next.innerHTML,'更新的連結');
 assert.equal(root.items[0],b);assert.equal(root.items[1],a);
 assert.notEqual(root.items[2],failed);assert.notEqual(root.items[3],a);
});
test('公開資料結構與 ID',()=>{
 assert.equal(data.source,'https://ro.hans-webgametw.com/');
 assert.match(data.version,/^\d+\.\d+\.\d+$/);
 assert.match(data.verified,/^\d{4}-\d{2}-\d{2}$/);
 assert.deepEqual(Object.keys(data).sort(),['cards','groups','source','verified','version']);
 assert.equal(cards.length,254);
 assert.deepEqual(['MVP','隱藏王','小王'].map(rarity=>find({rarity}).length),[74,15,165]);
 assert.deepEqual(cards.filter(c=>!c.sprite).map(c=>c.id).sort(),[4667,4668]);
 assert.deepEqual(cards.filter(c=>!c.stageId).map(c=>c.id).sort(),[300251,4463,4998]);
 assert.equal(new Set(cards.map(c=>c.id)).size,cards.length);
 for(const c of cards){
   const fields='name chapter slot skill effect boss stage dropRate rarity category'.split(' ');
   assert.deepEqual(Object.keys(c).sort(),[...fields,'combos',...(c.region?['region']:[]),...(c.mechanismPending?['mechanismPending']:[]),'gs','id','sprite','image','monsterId','stageId','stageIds','chapters','stats','tags','note'].sort());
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
 assert.deepEqual(find({q:'水晶 深淵',chapter:'第二章',slot:'盔甲',tag:'命中暈眩機率'}),[4419]);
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
test('王卡圖鑑橫幅下方直接顯示搜尋，頁尾保留說明並移除圖鑑資料下載入口',()=>{
 const html=read('boss.html');
 assert.match(html,/<div class="wrap page card-catalog">\s*<form id="filters"/);
 assert.doesNotMatch(html,/boss-tools|完整卡冊|id="about"/);
 const footer=html.match(/<footer>([\s\S]*?)<\/footer>/)[1];
 assert.match(footer,/id="catalog-help"/);
 for(const file of ['index.html','atlas.html','boss.html','equipment.html']){
   const page=read(file);
   assert.doesNotMatch(page,/<a\b[^>]*\bhref="\.\/(?:cards\.csv|(?:cards|world|equipment)\.json)"/);
   assert.doesNotMatch(page.match(/<noscript>[\s\S]*?<\/noscript>/)?.[0]||'',/下載/);
 }
});
test('王卡來源採用遊戲標記，分類列內取聯集，與章節、部位、效果取交集',()=>{
 const categories=['一般 BOSS 卡','英雄卡','副本卡','小王卡','特殊機制卡','世界王卡','隱藏王卡','節慶卡'];
 assert.deepEqual(categories.map(category=>find({categories:category}).length),[45,41,15,117,10,4,12,10]);
 assert.equal(find({categories:'英雄卡,副本卡'}).length,56);
 const options={chapter:'第一章,第二章',slot:'盔甲,武器',categories:'一般 BOSS 卡,小王卡',tag:'閃避,傷害'};
 const selected=cards.filter(c=>c.chapters.some(x=>['第一章','第二章'].includes(x))&&
   ['盔甲','武器'].includes(c.slot)&&['一般 BOSS 卡','小王卡'].includes(c.category)&&
   c.stats.some(x=>/^(閃避|傷害) /.test(x))).map(c=>c.id);
 assert.ok(selected.length>0);
 assert.deepEqual(find(options),selected);
 assert.deepEqual(find({categories:'英雄卡',chapter:'第一章'}),[]);
});
function launchCatalog(query='',prior,mobile=false){
 const html=read('boss.html'),elements={},frames=[],events={};
 for(const [,id] of html.matchAll(/\bid="([\w-]+)"/g)){
   const classList=new Set();
   classList.toggle=(key,on=!classList.has(key))=>{if(on)classList.add(key);else classList.delete(key);return on};
   elements[id]={value:'',classList,
    addEventListener(type,fn){this[type]=fn},setAttribute(k,v){this[k]=v},focus(){},scrollIntoView(){},querySelector:()=>({focus(){}}),
    querySelectorAll(){
      return [...this.innerHTML.matchAll(/data-photo="(\d+)"/g)].map(([,photo])=>({
       dataset:{photo},clientHeight:80,clientWidth:80,append:f=>frames.push(f)
      }));
    }};
 }
 for(const id of ['chapter','card-regions','card-groups','rarity','slot','tag']){
   const group=elements[id];
   group.clear={setAttribute(k,v){this[k]=v}};
   group.querySelector=()=>group.clear;
   group.querySelectorAll=()=>group.boxes=[...group.innerHTML.matchAll(/type="checkbox" value="([^"]+)"/g)].map(([,value])=>({value,checked:false}));
 }
 for(const id of ['lap','difficulty','gs-job','sort']){
   Object.defineProperty(elements[id],'innerHTML',{set(markup){
     this.options=Array.from(markup.matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g),([,value,label])=>({value,label}));
     this.value=this.options[0].value;
   }});
 }
 elements['card-descriptions'].textContent=html.match(/id="card-descriptions">([\s\S]*?)<\/script>/)[1];
 elements['card-history'].textContent=html.match(/id="card-history">([\s\S]*?)<\/script>/)[1];
 elements['boss-levels'].textContent=html.match(/id="boss-levels">([\s\S]*?)<\/script>/)[1];
 elements.catalog.textContent=html.match(/id="catalog">([\s\S]*?)<\/script>/)[1];
 const stored=new Map([['hans-card-job-v1','劍士'],['hans-boss-art-v1','sprite']]);
 const location=new URL('https://example.invalid/boss.html'+query);
 const ctx={URL,URLSearchParams,location,history:{replaceState(_state,_title,url){location.href=url}},
   localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)},
   document:{getElementById:id=>elements[id],querySelectorAll:()=>[],createElement:()=>({credentialless:false,setAttribute(k,v){this[k]=v}})},
   window:{isSecureContext:true,addEventListener(type,fn){events[type]=fn}},clearTimeout(){},setTimeout(){}
 };
 ctx.window.matchMedia=()=>({matches:mobile});
 if(prior!==undefined)ctx.window.HansApp={
   register(key,init){assert.equal(key,'boss');init()},remember(){},
   saved(key){assert.equal(key,'boss');return prior},
   persist(key,snapshot){assert.equal(key,'boss');events.snapshot=()=>JSON.parse(JSON.stringify(snapshot()))}
 };
 runInNewContext(['search.js','gs.js','portraits.js','card-ui.js','catalog.js'].map(read).join('\n'),ctx);
 const check=(id,v,on=true)=>{
   if(elements[id].options){
     const choice=elements[id].options.find(o=>o.value===v);
     assert.ok(choice&&!choice.hidden&&!choice.disabled,id+' '+v);
     elements[id].value=v;elements[id].onchange();return;
   }
   const box=elements[id].boxes.find(o=>o.value===v);
   assert.ok(box,id+' '+v);box.checked=on;elements[id].onchange();
 };
 const selected=id=>elements[id].value;
 return {elements,frames,location,stored,check,selected,events};
}
test('離線舊版王卡詳情快切保留清單與原卡號，轉至冒險圖鑑沿用預覽等級',()=>{
 const {elements:e,location}=launchCatalog('?lap=6&q=4996');
 e.panel.showModal=()=>{e.panel.open=true};
 e.panel.querySelectorAll=()=>[];
 e.results.click({target:{closest:()=>({dataset:{card:'4996'}})}});
 const list=e.results.innerHTML;
 e.body.onclick({target:{closest:()=>({dataset:{cardGrade:'改⁵+1'},getAttribute:()=>'false'})}});
 assert.match(e.body.innerHTML,/改⁵\+1<\/strong> #4996.*魔法 GS <b>464.*id="atlas-card".*grade=[^"]*%2B1/s);
 assert.equal(location.hash,'#card-4996');
 assert.equal(location.searchParams.get('grade'),'改⁵+1');
 assert.equal(location.searchParams.get('lap'),'6');
 assert.equal(e.results.innerHTML,list);
});
test('離線王卡詳情保留七段難度列與傭兵限制，不會顯示過期的原卡提示',()=>{
 const {elements:e,location}=launchCatalog('?difficulty=hell2');
 e.panel.showModal=()=>{e.panel.open=true};
 e.panel.querySelectorAll=()=>[];
 e.results.click({target:{closest:()=>({dataset:{card:'4145'}})}});
 const choose=cardGrade=>e.body.onclick({target:{closest:()=>({dataset:{cardGrade},getAttribute:()=>'false'})}});
 const row=e.body.innerHTML.match(/class="cd-raid-picker"[^>]*>(.*?)<\/div>/)[1];
 assert.deepEqual(Array.from(row.matchAll(/data-card-grade="([^"]+)"/g),m=>m[1]),['副本','惡夢','地獄','地獄Ⅱ','地獄Ⅲ','地獄Ⅳ','地獄Ⅴ']);
 choose('副本');
 assert.match(e.body.innerHTML,/副本 · 普通.*魔法 GS <b>191.*raid_r8\?difficulty=normal/);
 choose('地獄Ⅴ');
 assert.match(e.body.innerHTML,/副本 · 地獄 V.*魔法 GS <b>750.*蠅王之觸.*raid_r8\?difficulty=hell5.*不適用傭兵/);
 assert.doesNotMatch(e.body.innerHTML,/此處列原卡數值/);
 assert.equal(location.searchParams.get('grade'),'地獄Ⅴ');
 assert.equal(location.searchParams.get('difficulty'),'hell2');
});
test('手機王卡初次收合，顯示已選條件、支援個別移除與記住手動展開，換頁回到卡片',()=>{
 const {elements:e,events,check}=launchCatalog('',{},true);
 assert.equal(e['fold-filters']['aria-expanded'],'false');
 check('chapter','第一章');
 assert.equal(e['filter-chips'].hidden,false);
 assert.match(e['filter-chips'].innerHTML,/移除第一章/);
 e['filter-chips'].onclick({target:{closest:()=>({dataset:{filter:'chapter'},value:'第一章'})}});
 assert.equal(e['filter-chips'].hidden,true);
 e['fold-filters'].onclick();
 const next=launchCatalog('',events.snapshot(),true);
 assert.equal(next.elements['fold-filters']['aria-expanded'],'true');
 let at=0;
 e.results.scrollIntoView=()=>at++;
 e.filters.scrollIntoView=()=>assert.fail('不應回到篩選');
 e.pager.onclick({target:{closest:()=>({dataset:{step:'1'}})}});
 assert.equal(at,1);
 assert.match(e.status.textContent,/19–36/);
});
test('王卡重新開啟時回到原本的收藏清單和收合狀態，指定查詢仍優先',()=>{
 const {elements:e,events,location}=launchCatalog('?q=水晶龍',{});
 e.starred.onclick();e.list.onclick();e['fold-filters'].onclick();
 assert.equal(location.searchParams.get('saved'),'1');
 assert.equal(location.searchParams.get('view'),'list');
 const prior=events.snapshot();
 const next=launchCatalog(location.search,prior);
 assert.equal(next.elements.q.value,'水晶龍');
 assert.equal(next.elements.starred['aria-pressed'],'true');
 assert.ok(next.elements.results.classList.has('compact'));
 assert.equal(next.elements['fold-filters']['aria-expanded'],'false');
 const shared=launchCatalog('?q=巴風特',prior);
 assert.equal(shared.elements.q.value,'巴風特');
 assert.equal(shared.elements.starred['aria-pressed'],'false');
 assert.ok(shared.elements.results.classList.has('compact'));
 next.elements.all.onclick();next.elements.grid.onclick();
 assert.equal(next.location.searchParams.has('saved'),false);
 assert.equal(next.location.searchParams.get('view'),'grid');
});
test('王卡下方工具列依分類切換周目與難度選項，GS 與排序同步更新',()=>{
 const {elements:e,location,stored,check,selected}=launchCatalog('?job=all');
 const search=q=>{e.q.value=q;e.q.input()};
 const shown=()=>e.results.innerHTML.replace(/<[^>]+>/g,' ');
 const values=()=>[...e.results.innerHTML.matchAll(/<li class="[^"]+"><span>([^<]+)<\/span> <b>([^<]+)<\/b><\/li>/g)].map(m=>m[1]+' '+m[2]);
 const branch=(lap,raid)=>assert.deepEqual([!e['lap-field'].hidden,!e['difficulty-field'].hidden],[lap,raid]);
 const options=id=>e[id].options.map(o=>o.label);
 assert.deepEqual(options('lap'),['一周目（原卡）','二周目（改）','三周目（改²）','四周目（改³）','五周目（改⁴）','六周目（改⁵）',
   '改⁵+1 以下','改⁵+2 以下','改⁵+3 以下','改⁵+4 以下','改⁵+5 以下']);
 assert.deepEqual(options('difficulty'),['未指定','普通','惡夢','地獄 I','地獄 II','地獄 III','地獄 IV','地獄 V']);
 assert.deepEqual(options('gs-job'),['全部','近戰','魔法','遠程']);
 assert.deepEqual(options('sort'),['GS 高到低','GS 低到高','依章節','依編號','依卡名','依部位']);
 branch(true,true);
 check('card-groups','一般 BOSS 卡');branch(true,false);
 assert.equal(e.total.textContent,45);
 assert.equal(selected('lap'),'6');
 check('lap','1');
 search('水晶龍');
 e.list.onclick();
 assert.match(shown(),/GS 49.*每 12 秒得到 8%/s);
 assert.equal(values()[0],'傷害 +8%');
 check('lap','6');
 assert.match(shown(),/GS 153.*改⁵.*每 12 秒得到 12%/s);
 assert.equal(values()[0],'傷害 +28%');
 e.grid.onclick();
 assert.equal(values()[0],'傷害 +28%');
 check('card-groups','副本卡');branch(true,true);
 assert.ok(e.difficulty.options[0].disabled&&e.difficulty.options[0].hidden);
 assert.equal(selected('difficulty'),'nightmare');
 assert.equal(stored.has('hans-card-difficulty-v1'),false);
 assert.match(e.results.innerHTML,/GS 153/);
 search('獸人英雄');
 assert.match(shown(),/GS 378.*惡夢/s);
 assert.ok(values().includes('護甲 +18.9'));
 check('difficulty','hell5');
 assert.match(shown(),/GS 1008.*地獄 V/s);
 assert.ok(values().includes('護甲 +50.4'));
 search('水晶龍');
 assert.match(e.results.innerHTML,/GS 153/);
 search('');check('card-groups','一般 BOSS 卡',false);branch(false,true);
 assert.equal(e.total.textContent,15);
 assert.doesNotMatch(e.status.textContent,/周目/);
 check('gs-job','魔法');check('sort','gs-asc');
 assert.equal(location.searchParams.get('difficulty'),'hell5');
 const reload=launchCatalog(location.search);
 assert.deepEqual(['lap','difficulty','gs-job','sort'].map(reload.selected),['6','hell5','魔法','gs-asc']);
 assert.equal(reload.elements.results.innerHTML,e.results.innerHTML);
 assert.equal(reload.elements['lap-field'].hidden,true);
 e['card-groups'].clear.onclick();branch(true,true);
 assert.equal(e.difficulty.options[0].disabled,false);
 assert.equal(e.difficulty.options[0].hidden,false);
 check('difficulty','');search('獸人英雄');
 assert.match(shown(),/GS 118.*改⁵/s);
});
test('收合王卡篩選時仍可調整周目、檢視收藏及切換清單，展開後保留原本條件',()=>{
 const {elements:e,check,stored}=launchCatalog('?q=水晶龍');
 check('card-groups','一般 BOSS 卡');
 const fold=e['fold-filters'];
 fold.onclick();
 assert.ok(e.filters.classList.has('folded'));
 assert.equal(fold['aria-expanded'],'false');
 check('lap','6');
 assert.match(e.results.innerHTML,/GS 153/);
 const star=()=>e.results.click({target:{closest:()=>({dataset:{star:'4419'}})}});
 star();
 assert.equal(stored.get('hans-boss-cards-v1'),'[4419]');
 assert.equal(e.saved.textContent,1);
 e.starred.onclick();e.list.onclick();
 assert.equal(e.starred['aria-pressed'],'true');
 assert.ok(e.results.classList.has('compact'));
 assert.match(e.results.innerHTML,/data-star="4419" aria-pressed="true"/);
 star();
 assert.equal(e.saved.textContent,0);
 assert.doesNotMatch(e.results.innerHTML,/<article>/);
 e.all.onclick();fold.onclick();
 assert.equal(fold['aria-expanded'],'true');
 assert.ok(!e.filters.classList.has('folded'));
 assert.equal(e['card-groups'].clear['aria-pressed'],'false');
 assert.equal(e.q.value,'水晶龍');
 assert.match(e.results.innerHTML,/GS 153/);
});
test('從世界圖鑑回到瀏覽器快取中的王卡頁會重新套用共用的收藏、周目、難度及 GS 類型',()=>{
 const {elements:e,stored,events,selected}=launchCatalog('?q=獸人英雄');
 stored.set('hans-boss-cards-v1','[4143]');
 stored.set('hans-card-job-v1','近戰');
 stored.set('hans-card-lap-v1','6');
 stored.set('hans-card-difficulty-v1','hell5');
 events.pageshow({persisted:true});
 assert.deepEqual(['lap','difficulty','gs-job'].map(selected),['6','hell5','近戰']);
 assert.equal(e.saved.textContent,1);
 assert.match(e.results.innerHTML,/GS 1008.*data-star="4143" aria-pressed="true"/s);
});
test('王卡比較列凸顯完整的傷害種類與百分比，負值另標，特殊技能保留在清單',()=>{
 const {elements:e}=launchCatalog('?lap=6&q=4276');
 const html=()=>e.results.innerHTML;
 const bonuses=()=>[...html().matchAll(/<li class="(damage|gain|penalty)"><span>([^<]+)<\/span> <b>([^<]+)<\/b>/g)].map(x=>x.slice(1));
 assert.equal(bonuses().length,4);
 assert.deepEqual(bonuses().slice(0,2),[['damage','傷害','+28%'],['damage','中毒、燃燒與流血傷害','+42%']]);
 e.q.value='4974';e.q.input();
 assert.deepEqual(bonuses().filter(([type])=>type==='penalty'),[['penalty','最大 HP','−28.98%']]);
 assert.deepEqual(bonuses().filter(([type])=>type==='damage').map(x=>x[1]),['傷害','暴擊傷害','對頭目與菁英傷害']);
 const values=bonuses();
 e.list.onclick();
 assert.deepEqual(bonuses(),values);
 assert.match(html(),/class="ability".*<p>.*class="location"/s);
});
test('無際王卡可複選區域、重設與切回其他章節',()=>{
 const {elements:e,check,location}=launchCatalog('?chapter=無際篇章');
 assert.equal(e.total.textContent,39);
 assert.equal(e['region-tip'].hidden,false);
 check('card-regions','馬來亞區');
 assert.equal(e.total.textContent,11);
 assert.doesNotMatch(e.results.innerHTML,/原卡圖待確認/);
 for(const id of [4582,4592,4305,4590,4591])assert.ok(e.results.innerHTML.includes('data-photo="'+id+'"'));
 check('card-regions','熔岩谷');
 assert.equal(e.total.textContent,18);
 check('card-groups','特殊機制卡');
 assert.equal(e.total.textContent,4);
 e.chapter.clear.onclick();
 assert.equal(e.total.textContent,10);
 assert.equal(e['card-regions'].hidden,true);
 assert.equal(location.searchParams.get('region'),null);
});
test('王卡圖鑑可勾選多個章節、分類、部位及效果，重設和分頁後一律顯示原卡圖',()=>{
 const {elements,frames,location,stored,check,selected}=launchCatalog('?job=弓箭手&lap=1');
 assert.equal(elements.total.textContent,254);
 assert.equal(selected('gs-job'),'遠程');
 assert.equal(selected('sort'),'gs-desc');
 const visibleIDs=()=>[...elements.results.innerHTML.matchAll(/data-card="(\d+)"/g)].map(m=>Number(m[1]));
 const topRanged=[...cards].sort((a,b)=>b.gs[1]-a.gs[1]||a.id-b.id).slice(0,18).map(c=>c.id);
 assert.deepEqual(visibleIDs(),topRanged);
 assert.equal(stored.get('hans-card-job-v1'),'劍士');
 assert.equal(frames.length,topRanged.filter(id=>cards.find(c=>c.id===id).image).length);
 assert.ok(frames.every(f=>f.credentialless&&f.sandbox===''&&f.referrerPolicy==='no-referrer'));
 elements.pager.onclick({target:{closest:()=>({dataset:{step:'1'}})}});
 assert.match(elements.status.textContent,/19–36/);
 check('card-groups','英雄卡');check('card-groups','副本卡');
 assert.equal(elements.total.textContent,56);
 assert.equal(location.searchParams.get('categories'),'英雄卡,副本卡');
 assert.equal(location.searchParams.get('page'),null);
 elements['card-groups'].clear.onclick();
 assert.equal(elements.total.textContent,254);
 assert.equal(location.searchParams.get('categories'),null);
 for(const [id,v] of Object.entries({chapter:'第二章',rarity:'MVP',slot:'盔甲'}))check(id,v);
 elements.q.value='水晶龍';elements.q.input();
 assert.equal(elements.total.textContent,1);
 assert.match(frames.at(-1).srcdoc,/cards\/4419\.png/);
 assert.equal(elements.images,undefined);
 assert.ok(frames.every(f=>f.srcdoc.includes('/cards/')&&!f.srcdoc.includes('/sprites/')));
 check('sort','chapter');
 assert.equal(location.searchParams.get('sort'),'chapter');
 elements.filters.onreset({preventDefault(){}});
 assert.equal(selected('sort'),'gs-desc');
 assert.equal(location.searchParams.has('sort'),false);
 assert.deepEqual(visibleIDs(),topRanged);
 assert.equal(elements.total.textContent,254);
 for(const id of ['chapter','card-regions','card-groups','rarity','slot','tag'])assert.ok(elements[id].boxes.every(b=>!b.checked));
 elements.panel.showModal=()=>{elements.panel.open=true};
 assert.equal(elements['catalog-help'].hidden,false);
 elements['catalog-help'].onclick();
 assert.equal(elements.panel.open,true);
 assert.match(elements.body.innerHTML,/資料說明/);
 elements.panel.open=false;
 elements.results.click({target:{closest:()=>({dataset:{card:'4640'}})}});
 assert.match(frames.at(-1).srcdoc,/cards\/4640\.png/);
 assert.doesNotMatch(elements.body.innerHTML,/<select|id="detail-job"|id="copy"|cd-tools|加入比較|複製連結|放大原卡/);
 assert.match(elements.body.innerHTML,/卡片素質.*特殊能力.*套裝效果/);
 assert.match(elements.body.innerHTML,/掉落區域.*第四章.*朱諾遺跡.*\.\/atlas\.html#monsters\/dame_of_sentinel.*\.\/atlas\.html#stages\/c4h1_juperos.*英雄改\+1.*英雄改\+2/);
 assert.match(elements.body.innerHTML,/近戰 GS <b>93.*魔法 GS <b>108.*aria-pressed="true">遠程 GS <b>116/);
 assert.match(elements.body.innerHTML,/<details class="cd-fold cd-supplement"><summary>掉落說明與改版紀錄<\/summary>.*改版紀錄.*GS 依遊戲/);
 assert.match(elements.body.innerHTML,/GS ↑ 提升/);
 assert.equal(selected('gs-job'),'遠程');
 assert.equal(location.searchParams.get('job'),'遠程');
 assert.equal(location.hash,'#card-4640');
 assert.match(elements.body.innerHTML,/id="atlas-card" href="[^"]*job=/);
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
 assert.deepEqual(files.sort(),[
   'app.js','art','art/relics.png','art/valley-1152.webp','art/valley-1920.webp','art/valley.png','atlas.css','atlas.html','atlas.js','attributes.css','attributes.js',
   'boss.html','calculator.css','calculator.js','card-tools.css','card-ui.css','card-ui.js','cards.csv','cards.json','catalog.js','combat.js','editions.json',
   'equipment-model.js','equipment.css','equipment.html','equipment.js','equipment.json','favicon.svg','forge-defense.js','forge.js','gear-bonus.js','gs.js','guide.css','guide.js','home.js','image-cache.js',
   'index.html','job-changes.js','lab.js','loadout.css','loadout.js','manifest.webmanifest','myths.css','myths.html','myths.js','navigation.css','offline.json','outfit.js','portraits.js','progress.js','projection.js','quick-talents.js','raid.js','search.js','set-bonus.js','sets.css','sets.html','sets.js','site.css',
   'skill-icons.json','skill-model.js','skills.css','skills.html','skills.js','skills.json','strategy.js','talent-rules.js','talents.css',
   'talents.js','talents.json','theme.css','theme.js','touch-icon.png','updates.css','updates.html','updates.js','world.json'
 ]);
 for(const f of files){
   const stat=lstatSync(url(f));assert.ok(!stat.isSymbolicLink());
   if(f==='art')continue;
   assert.ok(stat.size>0);
   if(f.endsWith('.png')){assert.ok(stat.size<3000000);continue}
   if(f.endsWith('.webp')){
     const image=readFileSync(url(f));
     assert.equal(image.toString('ascii',0,4),'RIFF');
     assert.equal(image.toString('ascii',8,12),'WEBP');
     assert.ok(stat.size<(f.includes('1152')?120000:230000));
     continue;
   }
   const text=read(f);
   const history=['atlas.html','boss.html','updates.html'].includes(f)?text.match(/id="card-history">([\s\S]*?)<\/script>/)?.[1]:'';
   const historyBytes=Buffer.byteLength(history||'');
   if(['atlas.html','boss.html','updates.html'].includes(f))assert.ok(historyBytes>0&&historyBytes<180000);
   const descriptions=['atlas.html','boss.html'].includes(f)?text.match(/id="card-descriptions">([\s\S]*?)<\/script>/)?.[1]:'';
   const descriptionBytes=Buffer.byteLength(descriptions||'');
   if(['atlas.html','boss.html'].includes(f))assert.ok(descriptionBytes>0&&descriptionBytes<70000);
   assert.ok(stat.size-historyBytes-descriptionBytes<(f==='skills.html'?1150000:f==='editions.json'?600000:['atlas.html','world.json'].includes(f)?720000:512000),f);
   const checked=f==='image-cache.js'?text.replace('fetch(remote+path,{','approvedImageRead({').replace('return await fetch(request)','return await forwardStaticPage(request)'):
     f==='guide.js'?text.replace("fetch(url,{credentials:'omit',mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'})","readStaticPackage()"):
     f==='app.js'?text.replace("fetch(url,{credentials:'omit',mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer',\n     priority:background?'low':'auto',cache:refresh?'reload':'default'})","readPublicView()"):text;
   assert.doesNotMatch(checked,/document\.cookie|sessionStorage|XMLHttpRequest|WebSocket|fetch\s*\(|\/api\/|authorization:|bearer\s|https?:\/\/(?!ro\.hans-webgametw\.com\/|www\.w3\.org\/)/i);
 }
});
