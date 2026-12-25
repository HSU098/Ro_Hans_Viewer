import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import createAtlas from '../site/atlas.js';
import cardUI from '../site/card-ui.js';
import {compile} from '../tools/build.mjs';

const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8').replaceAll('\r\n','\n');
const html=read('atlas.html'), rawAtlas=html.match(/id="atlas-data">([\s\S]*?)<\/script>/)[1];
const world=createAtlas.unpack(JSON.parse(rawAtlas));
test('離線圖鑑可還原全部公開資料，重用同一頁資料且不重複解析',()=>{
 const node={textContent:rawAtlas};
 assert.deepEqual(createAtlas.fromElement(node),JSON.parse(read('world.json')));
 assert.equal(createAtlas.fromElement(node),createAtlas.fromElement(node));
 assert.ok(Buffer.byteLength(rawAtlas)<Buffer.byteLength(read('world.json'))*.85);
});
const a=createAtlas(world);
const {cards,stages,monsters,sets,gear,sprites}=world;
const ids=items=>items.map(x=>x.id);
const chapterModes=['一般','劇情','特殊','英雄'];
const main=stages.filter(s=>chapterModes.includes(s.mode));
const stage=id=>stages.find(x=>x.id===id);
const card=id=>cards.find(x=>x.id===id);
const byId=list=>new Set(ids(list));
const monsterIds=byId(monsters);
const appearances=s=>new Set([...s.monsters,...s.bosses,...s.intruders,...s.summons]);

test('無際怪物屬性包含馬來亞區與五隻隱藏王，同名世界王不沿用隱藏王數值',()=>{
 const residents=new Set(stages.filter(s=>s.chapter===6).flatMap(s=>[...appearances(s)]));
 const frontier=monsters.filter(x=>residents.has(x.id));
 assert.equal(frontier.length,89);
 assert.ok(frontier.every(x=>x.element&&Number.isInteger(x.elementLv)&&x.elementLv>=1&&x.elementLv<=4));
 assert.equal(monsters.filter(x=>x.element&&x.elementLv).length,182);
 for(const [id,ele,lv] of [['tikbalang','風',3],['bakonawa','水',4],['leak','暗',2],
   ['lost_dragon','暗',3],['lady_tanee','風',3],['skogul_b1','暗',3],['torturous_redeemer','地',3]]){
   const x=frontier.find(m=>m.id===id),label=ele+'屬性 Lv.'+lv;
   assert.ok(a.tile('monsters',x).includes(label));
   assert.ok(a.detail('monsters',x).includes(label));
   assert.ok(a.find('monsters',{q:label}).includes(x));
 }
 assert.equal(monsters.find(x=>x.id==='wb_lost_dragon').element,undefined);
});

test('無際 13 關分別列出攻擊建議，保留區域材料與待確認項目',()=>{
 const entries=stages.filter(s=>s.chapter===6);
 assert.equal(entries.length,13);
 assert.equal(entries.flatMap(s=>s.recommendations).length,25);
 for(const s of entries){
   const detail=a.detail('stages',s),z=world.frontier.zones[s.region];
   assert.equal(z.drops.length,2);
   for(const drop of z.drops){
     assert.ok(detail.includes(drop));
     assert.ok(a.find('stages',{q:drop}).includes(s));
   }
   for(const {against,attack} of s.recommendations){
     assert.ok(detail.includes(attack.join('／')+'攻 → '+against+'屬性怪'));
     assert.ok([...appearances(s)].some(id=>monsters.find(m=>m.id===id).element===against));
   }
   assert.equal(detail.includes('本區也掉落屬性石，種類待確認'),['聖骸遺跡','幽冥幻境'].includes(s.region));
 }
 assert.match(a.detail('stages',stage('bd1_ma_lake')),/馬來亞怪物的攻擊.*冰之心.*暗水.*讓特.*暗屬性 Lv\.2.*巴科納瓦.*水屬性 Lv\.4/s);
 assert.match(a.tile('stages',stage('bd1_ma_hosp')),/建議攻擊屬性.*聖/);
 assert.deepEqual(ids(a.find('stages',{q:'念攻'})),['bd1_phant_f1','bd1_phant_b']);
 assert.match(a.detail('stages',stage('bd1_relic_f1')),/火／聖攻 → 不死屬性怪/);
 assert.doesNotMatch(a.detail('stages',stage('bd1_relic_b')),/火／聖攻/);
});

test('卡片回收員新增 74 張區域卡，世界王卡另計',()=>{
 const pool=a.find('cards',{q:'回收員'});
 assert.equal(pool.length,74);
 for(const c of pool){
   assert.ok(c.region);
   assert.match(a.detail('cards',c),/卡片回收員的一至六周目.*MVP 總機率不變.*待確認/);
 }
 assert.doesNotMatch(a.detail('cards',card(300251)),/回收員/);
});

test('世界圖鑑卡片可勾選來源並搭配部位，其他圖鑑不受影響',()=>{
 assert.equal(a.find('cards',{categories:'一般卡'}).length,228);
 assert.equal(a.find('cards',{categories:'副本卡,英雄卡'}).length,56);
 assert.deepEqual(ids(a.find('cards',{categories:'副本卡',slot:'武器'})),ids(a.find('cards',{type:'副本',slot:'武器'})));
 assert.equal(a.find('stages',{categories:'副本卡'}).length,stages.length);
});
test('世界卡片的四列可複選，效果與王卡標籤一致',()=>{
 const album=JSON.parse(read('cards.json')).cards;
 const expected=album.filter(c=>c.chapters.some(n=>['第一章','第二章'].includes(n))&&
   ['盔甲','武器'].includes(c.slot)&&['一般 BOSS 卡','小王卡'].includes(c.category)&&
   c.stats.some(t=>/^(閃避|傷害) /.test(t)));
 assert.ok(expected.length>0);
 assert.deepEqual(byId(a.find('cards',{chapter:'1,2',slot:'盔甲,武器',categories:'一般 BOSS 卡,小王卡',tag:'閃避,傷害'})),byId(expected));
 assert.deepEqual(ids(a.find('cards',{chapter:'0',categories:'補償卡'})),[94441]);
});
test('遠征副本章節只列 15 張副本卡，卡片清單以中文顯示來源怪物',()=>{
 const raids=a.find('cards',{chapter:'raid'});
 assert.equal(raids.length,15);
 assert.deepEqual(raids,a.find('cards',{categories:'副本卡'}));
 const html=a.tile('cards',card(4143),false,'',{list:true});
 assert.match(html,/獸人英雄<\/span>/);
 assert.doesNotMatch(html,/orc_hero/);
});
const dropBlock=(id,app=a)=>app.detail('cards',card(id)).match(/<section class="drop-areas">([\s\S]*?)<\/section>/)[1];
test('483 張卡片的掉落區域逐一核對章節、地點、對應怪物和 623 個關卡連結',()=>{
 const offline=JSON.parse(read('boss.html').match(/id="boss-levels">([\s\S]*?)<\/script>/)[1]).drops;
 let count=0;
 for(const c of cards){
   const html=dropBlock(c.id),routes=a.sources.get(c.id),drops=a.cardDrops(c);
   const linked=Array.from(html.matchAll(/href="#stages\/([^"]+)"/g),m=>m[1]);
   assert.deepEqual(linked.sort(),ids(routes).sort(),c.name);
   count+=linked.length;
   assert.equal(html.includes('<h3>掉落區域</h3>'),!!routes.length,c.name);
   assert.doesNotMatch(html,/第零章|第0章|第六章|undefined|#stages\/(?:dboss_|endless|solo_)/);
   if(c.monsterId)assert.ok(html.includes('href="#monsters/'+c.monsterId+'"'),c.name);
   else assert.doesNotMatch(html,/#monsters\//);
   for(const row of drops.rows)for(const link of row.stages){
     const s=stage(link.id);
     assert.equal(row.chapter,s.mode==='遠征副本'?s.mode:s.chapter===6?'無際篇章':'第'+'一二三四五'[s.chapter-1]+'章');
     assert.equal(row.area,s.region==='馬來亞區'?'馬來亞':s.region||s.place||'');
     if(s.hero)assert.equal(link.difficulty,['英雄','英雄改+1','英雄改+2'][s.hero-1]);
     if(['一般','特殊'].includes(s.mode))assert.equal(link.difficulty,s.mode);
     assert.ok(html.includes(link.title)&&html.includes(row.chapter)&&html.includes(row.area),c.name);
   }
   if(['MVP','小王','隱藏王'].includes(c.rarity))assert.deepEqual(offline[c.id],drops,c.name);
 }
 assert.equal(count,623);
});
test('同一怪物的一般與英雄卡分開，英雄精英依各關卡條件取得',()=>{
 assert.match(dropBlock(4354),/第四章.*朱諾遺跡.*雙子星-S58.*#stages\/c4_juperos.*過載核心 · 一般/);
 assert.doesNotMatch(dropBlock(4354),/英雄|每日王/);
 assert.match(dropBlock(4641),/第四章.*朱諾遺跡.*雙子星-S58.*#stages\/c4h1_juperos.*英雄.*>英雄改\+1<.*>英雄改\+2<.*開場後 4:30/);
 assert.doesNotMatch(dropBlock(4641),/#stages\/c4_juperos/);
 for(const id of [4667,4668]){
   const html=dropBlock(id);
   assert.equal((html.match(/<li>/g)||[]).length,4);
   assert.equal((html.match(/#stages\//g)||[]).length,12);
   assert.match(html,/至少 5 隻帶英雄詞綴的精英.*勝利結算/);
 }
});
test('獸人英雄分列獸人村與遠征副本，副本難度依預覽標記，強化不當難度',()=>{
 const app=createAtlas(world);
 app.gs.setDifficulty('hell4');
 const html=dropBlock(4143,app);
 assert.match(html,/遠征副本.*副本卡 #6004143.*獸人的記憶.*第一章 · 原卡來源.*吉芬原野.*獸人英雄.*獸人村 · 一般/);
 assert.match(html,/副本難度.*aria-current="true">地獄 IV<.*王房.*王卡團隊掉率 20～35%/);
 assert.match(dropBlock(4143),/第一章.*遠征副本.*副本難度.*普通、惡夢、地獄 I～V/);
 assert.doesNotMatch(html,/副本\+[1-5]|改⁵/);
 assert.doesNotMatch(dropBlock(4145),/第一章|跨章|英雄改/);
});
test('宿主、闖入、召喚及沒有關卡的特殊來源保留各自取得條件',()=>{
 assert.match(dropBlock(4457),/無際篇章.*馬來亞.*小妖精.*巨鱷洞窟.*巴科納瓦之湖.*擊敗宿主.*關卡周目 1～6/);
 assert.equal((dropBlock(4457).match(/<li>/g)||[]).length,1);
 assert.match(dropBlock(4419),/第二章.*龍族巢穴.*水晶龍.*深淵之湖.*可能闖入.*8:00/);
 assert.match(dropBlock(4220),/召喚出現，掉落待確認/);
 assert.match(dropBlock(4992),/冬至 · 特殊.*節慶關卡.*節慶 NPC 抽獎/);
 assert.match(dropBlock(4988),/第四章.*隱藏王.*可能闖入/);
 for(const id of [4463,4998])assert.match(dropBlock(id),/僅限節慶 NPC 抽獎/);
 assert.match(dropBlock(300251),/巨大失落之龍.*週四、週日.*待確認/);
 assert.match(dropBlock(94441),/信件補償/);
});
test('世界圖鑑的 483 張卡片僅顯示已確認的卡圖',()=>{
 for(const c of cards)for(const content of [a.tile('cards',c,true),a.detail('cards',c)]){
   const images=[...content.matchAll(/data-image="([^"]+)"/g)].map(m=>m[1]);
   if(!c.image&&c.id!==94441){assert.deepEqual(images,[]);assert.match(content,/原卡圖待確認/);continue}
   assert.deepEqual(images,['c-'+c.id]);
   assert.doesNotMatch(content,/原卡圖待確認/);
 }
});
test('漢斯先生的禮物只與墮落大神官共用插畫，保留補償卡的卡號、數值及取得方式',()=>{
 const gift=card(94441),base=card(4441),picture=a.media(gift,true);
 assert.equal(picture.path,'cards/4441.png');
 assert.equal(a.mediaURL(picture),a.mediaURL(a.media(base,true)));
 assert.deepEqual(picture.size,base.image);
 assert.equal(picture.alt,base.name);
 const body=a.detail('cards',gift);
 assert.match(body,/#94441.*大神官卡片・漢斯先生的禮物.*與「墮落大神官 悉潘卡片」共用卡圖/s);
 assert.match(body.replace(/<[^>]+>/g,''),/近戰 GS 38.*傷害 \+8\.80%.*信件補償/s);
 assert.doesNotMatch(a.tile('cards',gift,false),/data-image=/);
});
function launchAtlas(hash,stored=new Map(),prior,mobile=false){
 const elements={},events={};
 for(const id of [...html.matchAll(/\bid="([\w-]+)"/g)].map(m=>m[1]).concat(['prev','next'])){
   elements[id]={value:'',focus(){},scrollIntoView(){},setAttribute(k,v){this[k]=v},classList:{toggle(){}},
     querySelector:()=>null,querySelectorAll:()=>[],replaceChildren(){}};
 }
 for(const id of ['card-chapters','card-regions','card-groups','card-slots','card-damage','card-build','card-effects']){
   const group=elements[id];
   group.clear={setAttribute(k,v){this[k]=v}};
   group.querySelector=()=>group.clear;
   group.querySelectorAll=()=>group.boxes=Array.from(group.innerHTML.matchAll(/type="checkbox" value="([^"]+)"/g),
     ([,value])=>({value,checked:false}));
 }
 Object.defineProperty(elements.difficulty,'innerHTML',{set(markup){
   this.options=Array.from(markup.matchAll(/<option value="([^"]*)"/g),([,value])=>({value}));
 }});
 elements['card-descriptions'].textContent=html.match(/id="card-descriptions">([\s\S]*?)<\/script>/)[1];
 elements['card-history'].textContent=html.match(/id="card-history">([\s\S]*?)<\/script>/)[1];
 elements['atlas-data'].textContent=rawAtlas;
 elements.panel.showModal=()=>{elements.panel.open=true};
 elements.panel.close=()=>{elements.panel.open=false};
 // Model the card grade buttons moved from the detail into the sticky toolbar.
 const bar=elements['stage-switch'];
 bar.replaceChildren=(...nodes)=>{bar.buttons=nodes};
 elements.detail.querySelector=selector=>{
   if(selector!=='.cd-raid-picker')return null;
   const row=elements.detail.innerHTML.match(/<div class="cd-raid-picker"[^>]*>(.*?)<\/div>/);
   if(!row)return null;
   const children=Array.from(row[1].matchAll(/data-card-grade="([^"]+)" aria-pressed="([^"]+)"/g),
     ([,cardGrade,pressed])=>({dataset:{cardGrade},'aria-pressed':pressed,setAttribute(k,v){this[k]=v}}));
   return {children,remove(){elements.detail.innerHTML=elements.detail.innerHTML.replace(row[0],'')}};
 };
 elements.panel.querySelectorAll=s=>s==='[data-card-grade]'?bar.buttons||[]:[];
 const links=Object.entries({...a.tabs,raids:"副本"}).map(([key])=>({
   hash:'#'+key,set href(hash){this.hash=hash},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]}
 }));
 elements.tabs.querySelectorAll=s=>s==='a'?links:[];
 const results=elements.results;
 results.writes=0;
 results.replaceChildren=(...nodes)=>{results.childNodes=nodes};
 Object.defineProperty(results,'innerHTML',{
   set(markup){this.writes++;this.childNodes=[{markup}]},
   get(){return this.childNodes[0].markup}
 });
 const location={hash,replace(hash){this.hash=hash;events.hashchange()}};
 const ctx={URLSearchParams,location,history:{replaceState(_state,_title,hash){location.hash=hash}},
   localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)},
   document:{getElementById:id=>elements[id]},window:{scrollY:0,scrollTo({top}){this.scrollY=top},addEventListener(key,fn){events[key]=fn}},
   HansPortraits:{supported:()=>false}};
 ctx.window.matchMedia=()=>({matches:mobile});
 if(prior!==undefined)ctx.window.HansApp={
   register(key,init){assert.equal(key,'atlas');init()},remember(){},
   saved(key){assert.equal(key,'atlas');return prior},
   persist(key,snapshot){assert.equal(key,'atlas');events.snapshot=()=>JSON.parse(JSON.stringify(snapshot()))}
 };
 runInNewContext(['search.js','gs.js','card-ui.js','atlas.js'].map(read).join('\n'),ctx);
 return {elements,location,stored,events,window:ctx.window,links};
}
test('怪物和卡片各一張清單，舊網址不會套用隱藏的王卡或 BOSS 條件',()=>{
 const expected=JSON.parse(read('cards.json')).cards;
 const royal=a.find('cards',{rarity:'MVP,小王,隱藏王'});
 assert.deepEqual(byId(royal),byId(expected));
 assert.equal(royal.length,254);
 assert.deepEqual(byId(a.find('monsters',{scope:'boss'})),monsterIds);
 assert.deepEqual(byId(a.find('cards',{scope:'boss'})),byId(cards));
 assert.doesNotMatch(html,/atlas-scope|scope-boss|scope-all|scope=boss/);
 const {elements:e,location}=launchAtlas('#bosses?chapter=2');
 assert.equal(location.hash,'#monsters?chapter=2');
 assert.equal(e['book-view']['aria-pressed'],'false');
 assert.match(e.count.textContent,/57 \/ 500/);
 e['book-view'].onclick();assert.match(location.hash,/view=grid/);
 location.replace('#monsters?scope=boss');
 assert.equal(location.hash,'#monsters');
 assert.match(e.count.textContent,/500 \/ 500/);
 location.replace('#cards?scope=boss');
 assert.equal(location.hash,'#cards');
 assert.equal(e.list['aria-pressed'],'true');
 assert.equal(e.total.textContent,483);
 assert.equal(e.rarity,undefined);
 assert.equal(e['filter-chips'].hidden,true);
 assert.ok(e['card-groups'].boxes.some(x=>x.value==='一般卡'));
 location.replace('#cards?scope=boss&rarity=一般');
 assert.equal(e.total.textContent,228);
 assert.equal(e['filter-chips'].hidden,false);
 assert.match(e['filter-chips'].innerHTML,/舊篩選 · 一般/);
 e['filter-chips'].onclick({target:{closest:()=>({dataset:{filter:'rarity'},value:'一般'})}});
 assert.equal(e.total.textContent,483);
 assert.equal(e['filter-chips'].hidden,true);
 assert.doesNotMatch(location.hash,/rarity/);
 location.replace('#cards?categories=補償卡');
 assert.equal(e.total.textContent,1);
 assert.ok(e['card-groups'].boxes.find(x=>x.value==='補償卡').checked);
});
test('卡片輸入和中文組字同步更新清單和快速結果，確認才改網址，清除後保留原篩選',()=>{
 const {elements:e,location}=launchAtlas('#cards?lap=6&chapter=3&page=2');
 const q=e['card-q'],matches=e['card-matches'],hits=e['card-match-list'];
 const total=e.total.textContent;
 assert.ok(total>18);
 assert.equal(matches.hidden,true);
 let focused=false;
 q.focus=q.blur=()=>{focused=true};
 q.value='伊夫';
 q.oninput({isComposing:true});
 assert.equal(location.hash,'#cards?lap=6&chapter=3&page=2');
 assert.equal(matches.hidden,false);
 assert.match(e.results.innerHTML,/伊夫利特卡片/);
 assert.match(hits.innerHTML,/data-card-hit="4430"/);
 assert.equal(e.total.textContent,a.find('cards',{chapter:'3',q:q.value}).length);
 const writes=e.results.writes;
 q.oncompositionend();q.oninput({isComposing:false});
 assert.equal(e.results.writes,writes);
 assert.equal(focused,false);
 const params=new URLSearchParams(location.hash.split('?')[1]);
 assert.equal(params.get('q'),'伊夫');
 assert.equal(params.has('page'),false);
 q.value='不存在的搜尋文字';q.oninput();
 assert.equal(e.total.textContent,0);
 assert.match(e['card-match-count'].textContent,/沒有符合/);
 assert.equal(hits.innerHTML,'');
 q.value='';q.onsearch();
 assert.equal(matches.hidden,true);
 assert.equal(e.total.textContent,total);
 assert.equal(e.lap.value,'6');
 assert.match(location.hash,/chapter=3/);
 assert.doesNotMatch(location.hash,/q=/);
});
test('卡片即時結果優先列出卡名，最多四張，依收藏與篩選更新，重開仍可選取',()=>{
 const stored=new Map([['hans-boss-cards-v1','[4354]']]);
 const {elements:e,events,location}=launchAtlas('#cards',stored,{},true);
 const q=e['card-q'],hits=e['card-match-list'];
 q.value='波利';q.oninput();
 assert.ok(e.total.textContent>4);
 assert.equal(hits.innerHTML.match(/data-card-hit=/g).length,4);
 assert.equal(hits.innerHTML.match(/波利/g).length,4);
 q.value='雙子星';q.oninput();
 assert.equal(e.total.textContent,2);
 assert.match(hits.innerHTML,/英雄・雙子星/);
 e.starred.onclick();
 assert.match(hits.innerHTML,/data-card-hit="4354"/);
 assert.doesNotMatch(hits.innerHTML,/英雄・雙子星/);
 assert.match(e['card-match-count'].textContent,/收藏中 1 張/);
 const saved=events.snapshot();
 const fresh=launchAtlas('#stages',stored,saved,true);
 fresh.location.replace(fresh.links[2].hash);
 assert.equal(fresh.elements['card-q'].value,'雙子星');
 assert.equal(fresh.elements['card-match-list'].innerHTML,hits.innerHTML);
 e.all.onclick();q.value='#4430';q.onchange();
 assert.equal(e.total.textContent,1);
 assert.match(hits.innerHTML,/伊夫利特卡片/);
 e.filters.onreset({preventDefault(){}});
 assert.equal(q.value,'');
 assert.equal(e['card-matches'].hidden,true);
 assert.equal(hits.innerHTML,'');
 assert.doesNotMatch(location.hash,/q=/);
});
test('卡片快速結果支援鍵盤導覽、從詳情返回及維持查詢和周目',()=>{
 const {elements:e,events,location}=launchAtlas('#cards?q=雙子星&lap=6');
 const q=e['card-q'],hits=e['card-match-list'];
 let active=q;
 q.focus=()=>{active=q};
 const buttons=[4641,4354].map(id=>({dataset:{cardHit:String(id)},focus(){active=this},closest(){return this}}));
 hits.querySelectorAll=()=>buttons;
 hits.querySelector=s=>buttons.find(x=>s.includes(x.dataset.cardHit));
 const key=(key,isComposing=false)=>hits.onkeydown({key,isComposing,target:active,preventDefault(){}});
 key('ArrowDown',true);assert.equal(active,q);
 key('ArrowDown');assert.equal(active,buttons[0]);
 key('ArrowDown');assert.equal(active,buttons[1]);
 key('Escape');assert.equal(active,q);
 key('ArrowUp');assert.equal(active,buttons[1]);
 hits.onclick({target:active});
 assert.match(location.hash,/^#cards\/4354\?/);
 events.hashchange();
 assert.equal(e.panel.open,true);
 assert.match(e.detail.innerHTML,/雙子星/);
 active=null;
 e.close.onclick();
 assert.equal(active,buttons[1]);
 assert.equal(e.lap.value,'6');
 assert.equal(q.value,'雙子星');
 assert.equal(e.total.textContent,2);
});
test('舊怪物詳情、卡片收藏和暫存分頁保留篩選與檢視，只移除舊範圍',()=>{
 const prior={tabs:{
   bosses:{query:'?scope=boss&chapter=2&view=grid',top:424},
   cards:{query:'?scope=boss&saved=1&lap=6&sort=gs-asc'}
 }};
 const gift=94441;
 const stored=new Map([['hans-boss-cards-v1',JSON.stringify([gift,4430])]]);
 const {elements:e,location,links,events}=launchAtlas('#stages',stored,prior);
 assert.equal(links[1].hash,'#monsters?chapter=2&view=grid');
 assert.equal(links[2].hash,'#cards?saved=1&lap=6&sort=gs-asc');
 assert.equal(events.snapshot().tabs.monsters.top,424);
 location.replace(links[2].hash);
 assert.equal(e.starred['aria-pressed'],'true');
 assert.equal(e.total.textContent,483);
 assert.equal(e.saved.textContent,2);
 assert.equal(e.lap.value,'6');
 assert.equal(e.sort.value,'gs-asc');
 assert.match(e.results.innerHTML,/漢斯先生的禮物/);
 location.replace('#bosses/ktullanux?scope=boss&chapter=2');
 assert.equal(location.hash,'#monsters/ktullanux?chapter=2');
 assert.match(e.detail.innerHTML,/水晶龍/);
 e.close.onclick();
 assert.equal(location.hash,'#monsters?chapter=2');
 assert.match(e.count.textContent,/57 \/ 500/);
 assert.doesNotMatch(JSON.stringify(events.snapshot()),/scope|bosses/);
});
test('卡面 33 個屬性逐級匹配，傷害、暴擊率和特效原文不混用',()=>{
 const labels=new Set();
 let levels=0;
 for(const c of cards){
   const expected=a.gs.effectTags(c);
   for(const [i] of a.level(c).labels.entries()){
     const stats=cardUI.splitStats(a.level(c,i).stats);
     for(const stat of stats)assert.ok(expected.some(t=>stat.startsWith(t+' ')),c.name+' '+stat);
     assert.deepEqual(new Set(a.gs.effectTags({stats})),new Set(expected),c.name);
     levels++;
   }
   for(const t of expected)labels.add(t);
 }
 assert.equal(levels,4563);
 assert.equal(labels.size,33);
 const {elements:e}=launchAtlas('#cards');
 assert.deepEqual(new Set(e['card-effects'].boxes.map(v=>v.value)),labels);
 for(const tag of labels){
   const expected=cards.filter(c=>c.stats.some(stat=>stat.startsWith(tag+' ')));
   assert.deepEqual(byId(a.find('cards',{tag})),byId(expected),tag);
 }
 assert.equal(a.find('cards',{tag:'詠唱速度'}).length,23);
 assert.equal(a.find('cards',{tag:'詠唱速度',positive:'1'}).length,22);
 assert.equal(a.find('cards',{tag:'最大 HP',positive:'1'}).length,96);
 assert.ok(a.find('cards',{proc:'暴擊'}).includes(card(4276)));
 assert.ok(!a.find('cards',{tag:'暴擊率'}).includes(card(4276)));
});
test('效果預設顯示傷害及各類增傷，武器卡可分別比對傷害與暴擊傷害',()=>{
 const {elements:e}=launchAtlas('#cards');
 const labels=Array.from(e['card-effects'].innerHTML.matchAll(/<label><input type="checkbox" value="([^"]+)"/g),m=>m[1]);
 assert.equal(labels[0],'傷害');
 const catalog=createAtlas(world);
 catalog.gs.setLap(6);catalog.gs.setDifficulty('nightmare');catalog.gs.setJob('魔法');
 const filters={categories:'一般 BOSS 卡,副本卡,隱藏王卡',slot:'武器',positive:'1'};
 assert.equal(catalog.find('cards',filters).length,19);
 for(const [tag,n] of [['傷害',19],['暴擊傷害',1],['對頭目與菁英傷害',3],['對頭目與不死系傷害',1],['中毒、燃燒與流血傷害',1]]){
   assert.ok(labels.includes(tag),tag);
   assert.equal(catalog.find('cards',{...filters,tag}).length,n,tag);
 }
});
test('收合後可查看和移除特效與正值條件，跨分頁清除捲動位置',()=>{
 const {elements:e,events,location,links,window}=launchAtlas('#cards?tag=詠唱速度&positive=1&proc=暴擊',new Map(),{},true);
 assert.match(e['filter-chips'].innerHTML,/特效「暴擊」/);
 assert.match(e['filter-chips'].innerHTML,/只看加成/);
 const remove=filter=>e['filter-chips'].onclick({target:{closest:()=>({dataset:{filter}})}});
 remove('proc-text');assert.equal(e.total.textContent,22);
 remove('positive');assert.equal(e.total.textContent,23);
 window.scrollY=850;location.replace('#monsters?scope=boss');
 window.scrollY=410;location.hash=links[2].hash;
 let restored;
 events.hashchange({parkedTop:720,restoreTop:value=>{restored=value}});
 assert.equal(restored,0);
 assert.equal(events.snapshot().tabs.monsters,undefined);
});
test('卡片快切只列出本卡所有已知等級，固定等級卡不顯示按鈕',()=>{
 for(const c of cards){
   const {labels,i}=a.gs.preview(c);
   const buttons=[...a.detail('cards',c).matchAll(/data-card-grade="([^"]+)" aria-pressed="(true|false)"/g)];
   const levels=[...(c.raidStage?raidGrades:[]),...labels.filter(g=>g.startsWith('改⁵')),
     ...labels.filter(g=>!g.startsWith('改⁵')&&!raidGrades.includes(g))];
   assert.deepEqual(buttons.map(m=>m[1]),labels.length>1?levels:[],c.name);
   assert.deepEqual(buttons.map(m=>m[1]).sort(),labels.length>1?[...labels].sort():[],c.name);
   assert.deepEqual(buttons.filter(m=>m[2]==='true').map(m=>m[1]),labels.length>1?[labels[i]]:[],c.name);
 }
});
test('關卡難度只連到同一關的實際資料，研究所和最深處分開，每日王與副本不混入',()=>{
 const groups=new Set(),labels=['一般','英雄','英雄改+1','英雄改+2'];
 for(const s of stages){
   const options=a.stageVariants(s);
   if(options.length<2){
     assert.ok(!s.hero);
     assert.ok(!options.length||options[0].id===s.id);
     continue;
   }
   const [base]=options;
   groups.add(base.id);
   assert.equal(options[s.hero||0].id,s.id);
   assert.deepEqual(options.map(x=>x.label),labels);
   for(const {id} of options){
     const x=stage(id);
     assert.equal(x.chapter,s.chapter);
     assert.equal(x.name.replace(/・(?:第五章)?英雄(?:改\+\d+)?$/u,''),stage(base.id).name);
   }
   const detail=a.detail('stages',s);
   const drops=Array.from(detail.matchAll(/href="#cards\/(\d+)"/g),m=>Number(m[1]));
   assert.deepEqual(drops,ids(a.available.get(s.id)));
   if(s.hero){
     assert.deepEqual(drops,s.cards);
     assert.match(detail,/V0\.26\.0 公告掉率.*現行個人掉率待確認/);
     for(const id of drops){
       const c=card(id),rate=c.dropRate.split('分別為 ')[1].split('／')[s.hero-1];
       assert.ok(detail.includes('href="#cards/'+id+'">'+c.name+'<b>'+c.slot+' · '+rate+'</b>'));
     }
   }
 }
 assert.deepEqual([...groups],['c4_juperos','c4_kiel','c4_biolab','c4_biolab3','c5_sograt','c5_anthell','c5_sphinx','c5_rift']);
});
test('關卡快切同步更新出場、撤離、掉落與進度，返回時保留原清單與捲動位置',()=>{
 const query='?q='+encodeURIComponent('朱諾')+'&chapter=4&type='+encodeURIComponent('一般')+'&view=grid';
 const {elements:e,location,window,events}=launchAtlas('#stages'+query,new Map(),{},true);
 const picker=e['stage-switch'],original=e.results.childNodes[0],recent=[];
 const choose=stageDifficulty=>picker.onclick({target:{closest:()=>({dataset:{stageDifficulty}})}});
 window.HansGuide={recent:(kind,row)=>recent.push([kind,row.id])};
 window.scrollY=421;
 location.replace('#stages/c4_juperos'+query);
 assert.equal(picker.hidden,false);
 assert.match(picker.innerHTML,/>一般<.*>英雄<.*>英雄改\+1<.*>英雄改\+2</);
 assert.match(e.detail.innerHTML,/#cards\/4354/);
 assert.match(e.detail.innerHTML,/基礎裝備.*T9、T10.*一般波次與機關.*個別出現時間待確認/);
 choose('c4h1_kiel');
 choose('c4_juperos');
 assert.equal(recent.length,1);
 for(const [i,gs] of [[1,'14,950'],[2,'16,500'],[3,'17,950']]){
   const id='c4h'+i+'_juperos';
   choose(id);
   assert.equal(location.hash,'#stages/'+id+query);
   assert.deepEqual(recent.at(-1),['stage',id]);
   assert.equal(e.detail.innerHTML,a.detail('stages',stage(id)));
   assert.ok(e.detail.innerHTML.includes(gs));
   assert.match(e.detail.innerHTML,/2:00.*監視者.*3:15.*監視者.*9:10.*壓力 3 以上.*10:00.*前哨 MVP，12:20 撤離.*#cards\/4641/);
   assert.doesNotMatch(e.detail.innerHTML,/#cards\/4354|周目 ・ 戰力與裝備|T9、T10/);
   assert.equal((picker.innerHTML.match(/aria-pressed="true"/g)||[]).length,1);
   assert.equal(e.return.href,'#stages'+query);
   assert.equal(events.snapshot().tabs.stages.query,query);
 }
 assert.equal(launchAtlas(location.hash).elements.detail.innerHTML,e.detail.innerHTML);
 choose('c4_juperos');
 assert.doesNotMatch(e.detail.innerHTML,/前哨 MVP|英雄中王|#cards\/4641/);
 e.close.onclick();
 assert.equal(e.panel.open,false);
 assert.equal(location.hash,'#stages'+query);
 assert.equal(e.results.childNodes[0],original);
 assert.equal(window.scrollY,421);
 assert.equal(e.type.value,'一般');
 assert.equal(picker.onclick,null);
});
test('從卡片開啟第五章關卡並切換雙王難度，可返回原清單，切到其他詳情會收起控制列',()=>{
 const {elements:e,location}=launchAtlas('#cards?q=4971');
 const picker=e['stage-switch'];
 location.replace('#cards/4971?q=4971');
 const back=e.return.href;
 location.replace('#stages/c5h3_rift');
 picker.onclick({target:{closest:()=>({dataset:{stageDifficulty:'c5_rift'}})}});
 assert.equal(location.hash,'#stages/c5_rift');
 assert.equal(e.return.href,back);
 assert.match(e.detail.innerHTML,/8:00.*闖入.*14:00.*雙王.*14:00.*雙王/);
 assert.doesNotMatch(e.detail.innerHTML,/#cards\/4971|英雄壓力/);
 for(const hash of ['#monsters/vesper','#stages/dboss_c4_juperos','#cards/4971']){
   location.replace(hash);
   assert.equal(picker.hidden,true);
   assert.equal(picker.onclick,null);
 }
 e.close.onclick();
 assert.equal(location.hash,back);
});
const raidKeys=['normal','nightmare','hell1','hell2','hell3','hell4','hell5'];
const raidGrades=['副本','惡夢','地獄','地獄Ⅱ','地獄Ⅲ','地獄Ⅳ','地獄Ⅴ'];
const raidMarkup=(s,key)=>a.detail('stages',s,undefined,key);
test('普通副本清單與原卡分開，詳情只對照前一難度及實際卡面上限',()=>{
 const app=createAtlas(world),c=card(4143),gs=app.gs;
 gs.setLap(6);gs.setDifficulty('normal');
 assert.equal(gs.preview(c).tag,'副本 · 普通');
 assert.equal(gs.preview(card(4001)).tag,'改⁵');
 assert.equal(gs.preview(c).scores[0],252);
 const grades=gs.raidProgress(c);
 assert.deepEqual(grades.map(d=>d.grade),raidGrades);
 assert.equal(grades[0].cap,'地獄 IV');
 assert.equal(gs.raidProgress(card(4145))[0].cap,'地獄 IV');
 assert.equal(gs.raidProgress(card(4986))[0].cap,'');
 assert.deepEqual(gs.raidProgress(card(4001)),[]);
 const read=grade=>app.detail('cards',c,gs,gs.preview(c,grade)).replace(/<[^>]+>/g,'');
 assert.match(read('副本'),/較原卡 \+215.*護甲 \+9.6/);
 assert.match(read('惡夢'),/較普通 \+126.*較普通護甲 \+6.3最大 HP \+84最大 HP \+15.75 個百分點/);
 assert.match(read('地獄Ⅴ'),/較地獄 IV \+168.*地獄 IV、V 特效相同/);
 assert.doesNotMatch(read('副本+5'),/較地獄|已達卡面上限/);
 const {elements:e,location,stored}=launchAtlas('#cards?categories=副本卡&difficulty=normal');
 assert.equal(e.difficulty.value,'normal');
 assert.match(e.results.innerHTML,/GS 252/);
 location.replace('#cards/4143?categories=副本卡&difficulty=normal');
 chooseGrade(e['stage-switch'],'地獄Ⅴ');
 e.close.onclick();
 assert.equal(e.difficulty.value,'normal');
 e.difficulty.value='normal';e.difficulty.onchange();
 assert.equal(stored.get('hans-card-difficulty-v1'),undefined);
});
test('八座遠征攻略依隊伍人數與難度提供門檻、機制、掉落區及連結',()=>{
 for(const [i,key] of raidKeys.entries()){
   const {html,hint}=a.routePlan(new Set(),false,key,8);
   assert.equal((html.match(/class="plan-stop"/g)||[]).length,8);
   assert.equal((html.match(/class="plan-loot"/g)||[]).length,15);
   for(const c of cards.filter(c=>c.raidStage)){
     assert.ok(html.includes('#cards/'+c.id+'?grade='+encodeURIComponent(raidGrades[i])));
     assert.ok(html.includes('#monsters/'+c.monsterId+'?raid='+c.raidStage+'&amp;difficulty='+key));
     assert.ok(html.includes('#stages/'+c.raidStage+'?difficulty='+key));
   }
   assert.equal(html.includes('T11 地獄 V'),key==='hell5');
   assert.match(html,/北方墓地 · 無顱武士長/);
   assert.match(html,/8 人隊伍預估 BOSS 掉落 5 件/);
   if(i)assert.ok(hint.includes('全隊倒地上限 '+Math.ceil(a.raidLevels[i].downs*8)));
 }
 assert.match(a.routePlan(new Set(),false,'hell5',2).hint,/需要 6～30 人/);
});
test('收藏路線只使用已核對的卡池，合併同一關卡，無直接來源的卡獨立列出',()=>{
 const plan=a.farmPlan(new Set(ids(cards)));
 const all=[...plan.raids,...plan.stops];
 const seen=all.flatMap(r=>r.targets).concat(plan.other);
 assert.equal(seen.length,cards.length);
 assert.deepEqual(byId(seen),byId(cards));
 for(const {s,targets} of all)for(const c of targets)assert.ok(a.available.get(s.id).includes(c));
 assert.ok(plan.other.includes(card(94441)));
 const stars=new Set([4143,4145,4987,94441,999999]);
 const limited=a.farmPlan(stars);
 assert.equal(limited.count,4);
 assert.deepEqual(limited.raids.map(r=>r.s.id),['raid_r1','raid_r8']);
 assert.equal(limited.raids[1].targets.length,2);
 assert.deepEqual(ids(limited.other),[94441]);
 const {html}=a.routePlan(stars,true,'hell4',8);
 assert.match(html,/#cards\/94441/);
 assert.doesNotMatch(html,/#stages\/orcs|#cards\/4986|999999/);
 const {elements:e,events}=launchAtlas('#cards',new Map([['hans-boss-cards-v1',JSON.stringify([...stars])]]),{},true);
 e['route-plan'].open=true;e['route-saved'].onclick();
 e['route-grade'].value='hell4';e['route-team'].value='8';e['route-grade'].onchange();
 const reopened=launchAtlas('#cards',new Map([['hans-boss-cards-v1',JSON.stringify([...stars])]]),events.snapshot(),true);
 assert.equal(reopened.elements['route-results'].innerHTML,html);
});
test('八座遠征的七種難度都列出對應區域、怪物、實際卡等與副本裝備池',()=>{
 const rows=stages.filter(s=>s.mode==='遠征副本');
 const extras=['死神標記','死神標記','王護盾','冥界之鐘','共用復活有限','王房瘴氣','王護盾','世界樹的詛咒'];
 assert.equal(rows.length,8);
 let visits=0;
 for(const [i,s] of rows.entries())for(const [j,key] of raidKeys.entries()){
   const html=raidMarkup(s,key);
   const label=j?a.gs.gradeName(raidGrades[j]):'普通';
   assert.ok(html.includes('副本卡池 · '+label)&&html.includes('裝備掉落 · '+label));
   const monsterLinks=Array.from(html.matchAll(/href="#monsters\/([^"]+)"/g),m=>m[1]);
   assert.deepEqual(new Set(monsterLinks),new Set([...appearances(s)].map(id=>id+'?raid='+s.id+'&amp;difficulty='+key)));
   assert.equal((html.match(/0:00 起/g)||[]).length,s.zones.length);
   assert.ok(html.includes(i<2?'1:00 起':'0:40 起'));
   assert.ok(html.includes('第 '+s.zones.length+' 區'));
   assert.match(html,/BOSS 出現條件.*確切秒數待確認/);
   assert.ok(html.includes('不適用同屬鍛造增傷'));
   assert.ok(html.includes('副本裝備池 · T'+s.tier+' · '+label+' · '+s.gear.length+' 件'));
   const minutes=j?[15,15,15,20,20,25,25,25][i]:s.runLength/60;
   assert.ok(html.includes('通關時限</dt><dd>'+minutes+' 分鐘'));
   const gearLinks=Array.from(html.matchAll(/href="\.\/equipment\.html#equipment\/([^"]+)"/g),m=>m[1]);
   const setLinks=key==='hell5'?['5227','5138','18691']:[];
   assert.deepEqual(gearLinks,setLinks.concat(s.gear.map(id=>id+'?raid='+s.id+'&amp;difficulty='+key)));
   const links=Array.from(html.matchAll(/href="#cards\/(\d+)\?grade=([^"]+)"/g));
   assert.deepEqual(links.map(m=>6000000+Number(m[1])),s.cards);
   for(const [,id,grade] of links){
     assert.equal(decodeURIComponent(grade),raidGrades[j]);
     assert.ok(a.level(card(+id)).labels.includes(raidGrades[j]));
     visits++;
   }
   if(j===6){
     assert.ok(html.includes('地獄 V 建議戰力 15,000+ · 首領強化後數值待確認。追加機制 · '+extras[i]));
     assert.match(html,/BOSS HP.*依伺服器設定，待確認.*擲骰裝備.*地獄 V.*舊地獄 IV／V 難度裝追溯為地獄 V.*T11・地獄 V 或 T10 地獄套裝.*現行機率依伺服器設定，待確認/);
     assert.match(html,/地獄套裝 · 18 件.*地獄 V 首領掉落或指定兌換.*3 換 1，品質取最低.*赤焰煉獄.*墮天深淵.*黑龍冥騎/);
   }else assert.doesNotMatch(html,/T11・地獄 V|追加機制 · |地獄套裝 · 18 件/);
   assert.equal(html.includes('新掉落的地獄 IV 裝備保留原難度，不掉地獄套裝'),key==='hell4');
   if(j)assert.doesNotMatch(html,/普通難度。BOSS|通關素材（遊戲標示值）|傳說品質 T\d+・副本裝備/);
   else assert.ok(html.includes(s.first)&&s.ores.every(t=>html.includes(t)));
 }
 assert.equal(visits,105);
});
test('難度表同步血量、卡片素質、GS、擲骰和裝備品質，王房時間不以時限代替',()=>{
 const s=stage('raid_r1');
 for(const [i,key] of raidKeys.entries()){
   const txt=raidMarkup(s,key).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
   assert.ok(txt.includes('GS '+[252,378,504,630,756,840,1008][i]));
   assert.ok(txt.includes('小怪與精英 HP ×'+[1,2.5,3.5,4.5,5.5,6.5,7.5][i]));
   assert.ok(txt.includes('怪物傷害 ×'+[1,1.75,2.25,2.75,3.25,3.75,4.25][i]));
   assert.ok(txt.includes('整件數值 '+['×1','×1.05','×1.07','×1.09','×1.11','×1.13','待確認'][i]+' 隨機難度詞綴'));
   if(i>0&&i<6)assert.ok(txt.includes('BOSS HP '+[null,'16,000','24,000','29,000','32,000','35,000'][i]+' 億'));
 }
 assert.match(raidMarkup(s,'hell5'),/小怪 HP 412,500 · 傷害 807\.5.*\+50\.4.*\+672.*傳說.*1 條 ×2\.3/);
 assert.match(raidMarkup(stage('raid_r8'),'hell5'),/GS 近戰 706 · 魔法 750 · 遠程 706.*每 10 人約掉落 7\.5 件/);
 assert.equal(raidMarkup(s,'bad'),raidMarkup(s,'normal'));
});
test('副本快切與卡片清單難度互不影響，分享、重整與返回原列表皆保留正確狀態',()=>{
 const query='?type='+encodeURIComponent('遠征副本');
 const stored=new Map([['hans-card-difficulty-v1','hell2']]);
 const {elements:e,window,location,events}=launchAtlas('#stages'+query,stored,{},true);
 const picker=e['stage-switch'],original=e.results.childNodes[0];
 const choose=stageDifficulty=>picker.onclick({target:{closest:()=>({dataset:{stageDifficulty}})}});
 window.scrollY=407;
 location.replace('#stages/raid_r1'+query);
 assert.equal(picker.className,'raid-switch');
 assert.equal((picker.innerHTML.match(/data-stage-difficulty=/g)||[]).length,7);
 assert.match(e.detail.innerHTML,/GS 252/);
 choose('c4h1_juperos');
 assert.equal(location.hash,'#stages/raid_r1'+query);
 for(const key of raidKeys.slice(1)){
   choose(key);
   assert.equal(location.hash,'#stages/raid_r1'+query+'&difficulty='+key);
   assert.equal(e.detail.innerHTML,raidMarkup(stage('raid_r1'),key));
   assert.equal(e.return.href,'#raids'+query);
   assert.equal(events.snapshot().tabs.raids.query,query);
 }
 assert.equal(launchAtlas(location.hash).elements.detail.innerHTML,e.detail.innerHTML);
 const saved=location.hash;
 location.replace(e.detail.innerHTML.match(/href="(#cards\/4143\?grade=[^"]+)"/)[1]);
 assert.match(e.detail.innerHTML,/地獄 V.*近戰 GS <b>1008/);
 assert.equal(picker.hidden,false);
 assert.equal(picker['aria-label'],'切換副本卡難度');
 assert.equal(picker.buttons.find(b=>b['aria-pressed']==='true').dataset.cardGrade,'地獄Ⅴ');
 location.replace(saved);
 choose('normal');
 assert.equal(location.hash,'#stages/raid_r1'+query);
 e.close.onclick();
 assert.equal(stored.get('hans-card-difficulty-v1'),'hell2');
 assert.equal(e.results.childNodes[0],original);
 assert.equal(window.scrollY,407);
 assert.equal(e.type.value,'遠征副本');
 assert.equal(e.detail.onclick,null);
});
test('遠征怪物快切保留清單、來源與難度，點進副本卡再回怪物也能帶回難度',()=>{
 const stored=new Map([['hans-card-difficulty-v1','hell2']]);
 const {elements:e,location,window,events}=launchAtlas('#monsters?q=無顱武士',stored,{},true);
 const picker=e['stage-switch'],original=e.results.childNodes[0],back=events.snapshot().tabs.monsters.query;
 const choose=stageDifficulty=>picker.onclick({target:{closest:()=>({dataset:{stageDifficulty}})}});
 const source=raidSource=>e.detail.onclick({target:{closest:()=>({dataset:{raidSource}})}});
 const params=()=>new URLSearchParams(location.hash.split('?')[1]);
 window.scrollY=305;
 location.replace('#monsters/dullahan'+back);
 assert.equal(picker.hidden,false);
 assert.match(e.detail.innerHTML,/無顱武士長.*北方墓地/);
 for(const key of raidKeys.slice(1)){
   choose(key);
   assert.equal(params().get('raid'),'raid_r7');
   assert.equal(params().get('difficulty'),key);
   assert.equal(e.detail.innerHTML,a.detail('monsters',monsters.find(m=>m.id==='dullahan'),undefined,key,'raid_r7'));
   assert.equal(e.return.href,'#monsters'+back);
 }
 source('raid_r8');
 assert.match(e.detail.innerHTML,/墓穴入口.*0:40 起.*45,000,000/);
 assert.equal(params().get('raid'),'raid_r8');
 assert.equal(params().get('difficulty'),'hell5');
 const last=location.hash;
 source('raid_r2');choose('invalid');
 assert.equal(location.hash,last);
 assert.equal(launchAtlas(last).elements.detail.innerHTML,e.detail.innerHTML);
 choose('normal');
 assert.equal(params().get('difficulty'),null);
 assert.equal(params().get('raid'),'raid_r8');
 source('raid_r7');choose('hell4');
 location.replace(e.detail.innerHTML.match(/href="(#cards\/4986\?grade=[^"]+)"/)[1]);
 assert.equal(picker.hidden,false);
 assert.equal(picker['aria-label'],'切換副本卡難度');
 assert.match(e.detail.innerHTML,/無顱武士長 · 精英／中王.*北方墓地/);
 const link=e.detail.innerHTML.match(/href="(#monsters\/dullahan\?raid=raid_r7&amp;difficulty=hell4)"/)[1];
 assert.match(e.detail.innerHTML,/#stages\/raid_r7\?difficulty=hell4/);
 location.replace(link.replace('&amp;','&'));
 assert.match(e.detail.innerHTML,/無顱武士長卡片 · 地獄 IV/);
 e.close.onclick();
 assert.equal(e.results.childNodes[0],original);
 assert.equal(location.hash,'#monsters'+back);
 assert.equal(window.scrollY,305);
 assert.equal(e.q.value,'無顱武士');
 assert.equal(stored.get('hans-card-difficulty-v1'),'hell2');
 location.replace('#monsters/poring?raid=raid_r1&difficulty=hell5');
 assert.equal(picker.hidden,true);
});
// Compare displayed percentages after decimal rounding, independently of the UI formatter.
function gradeStat(stat){
 return stat.replace(/傷害 ([+−-]?)(\d+)(?:\.(\d+))?%$/,(_,sign,whole,digits='')=>{
   const hundredths=Math.round(Number(whole+digits.padEnd(3,'0').slice(0,3))/10);
   return '傷害 '+sign+(hundredths/100).toFixed(2)+'%';
 });
}
const chooseGrade=(detail,cardGrade)=>detail.onclick({target:{closest:()=>({dataset:{cardGrade},getAttribute:()=>'false'})}});
test('15 張遠征卡的七種難度逐一對照卡面、三類 GS、特殊能力、區域和擲骰條件',()=>{
 const pool=cards.filter(c=>c.raidStage);
 assert.equal(pool.length,15);
 for(const c of pool){
   const s=stage(c.raidStage),boss=s.bosses.includes(c.monsterId);
   assert.ok(s.cards.includes(6000000+c.id));
   for(const [i,grade] of raidGrades.entries()){
     const label=i?a.gs.gradeName(grade):'普通',key=raidKeys[i];
     const v=a.gs.preview(c,grade),html=a.detail('cards',c,a.gs,v);
     const text=html.replace(/<[^>]+>/g,'');
     assert.equal(v.labels[v.i],grade);
     assert.ok(html.includes('<strong>副本 · '+label+'</strong> #'+c.id));
     const active=html.match(/class="cd-step active">([\s\S]*?)<\/div>/)[1].replace(/<[^>]+>/g,'');
     for(const stat of cardUI.splitStats(v.stats))assert.ok(active.includes(gradeStat(stat)),c.name+' '+grade+' '+stat);
     for(const [j,group] of world.gs.groups.entries()){
       assert.ok(html.includes(group.name+' GS <b>'+world.gs.rows[c.id][v.i][j]+'</b>'));
     }
     const record=cardUI.cardText(c,v);
     if(record.text)assert.ok(text.includes(record.text),c.name+grade);
     else assert.match(text,/特殊能力無/);
     assert.ok(html.includes('#stages/'+s.id+'?difficulty='+key+'"'));
     assert.ok(html.includes('#monsters/'+c.monsterId+'?raid='+s.id+'&amp;difficulty='+key+'"'));
     assert.ok(html.includes('aria-current="true">'+label+'</span>'));
     assert.ok(html.includes('「'+label+'」的卡片基礎素質為原卡 ×'+[4.2,6.3,8.4,10.5,12.6,14,16.8][i]+'。'));
     assert.ok(html.includes(boss?'王卡團隊掉率 20～35%':'精英專屬卡的團隊掉率為每隻 8%'));
     assert.equal(html.includes('此難度須通關後才擲骰'),!boss&&i>0);
     assert.match(html,/個人取得率待確認/);
     assert.doesNotMatch(html,/此處列原卡數值|undefined/);
   }
 }
});
test('副本卡固定列切換不影響卡片清單，原卡與強化不誤選難度，移至一般卡解除綁定',()=>{
 const stored=new Map([['hans-card-difficulty-v1','hell2']]);
 const {elements:e,location,events}=launchAtlas('#cards?q=獸人英雄&difficulty=hell2',stored,{},true);
 const bar=e['stage-switch'],before=events.snapshot().tabs.cards.query,original=e.results.childNodes[0];
 const pressed=()=>bar.buttons.filter(b=>b['aria-pressed']==='true').map(b=>b.dataset.cardGrade);
 location.replace('#cards/4143'+before);
 assert.equal(bar.hidden,false);
 assert.deepEqual(bar.buttons.map(b=>b.dataset.cardGrade),raidGrades);
 assert.deepEqual(pressed(),['地獄Ⅱ']);
 assert.doesNotMatch(e.detail.innerHTML,/cd-raid-picker/);
 for(const grade of raidGrades){
   chooseGrade(bar,grade);
   assert.deepEqual(pressed(),[grade]);
   assert.equal(new URLSearchParams(location.hash.split('?')[1]).get('grade'),grade);
   assert.equal(e.return.href,'#cards'+before);
   assert.equal(events.snapshot().tabs.cards.query,before);
   assert.equal(stored.get('hans-card-difficulty-v1'),'hell2');
   assert.equal(e.results.childNodes[0],original);
 }
 assert.match(e.detail.innerHTML,/近戰 GS <b>1008.*每秒回復 <b>9\.06%/);
 const reload=launchAtlas(location.hash).elements;
 assert.equal(reload['stage-switch'].buttons[6]['aria-pressed'],'true');
 for(const grade of ['副本+3','改⁵','原卡']){
   chooseGrade(e.detail,grade);
   assert.deepEqual(pressed(),[]);
 }
 chooseGrade(bar,'副本');
 assert.match(e.detail.innerHTML,/副本 · 普通.*近戰 GS <b>252.*每秒回復 <b>4\.8%/);
 location.replace('#cards/4001');
 assert.equal(bar.hidden,true);
 assert.equal(bar.onclick,null);
 e.close.onclick();
 assert.equal(location.hash,'#cards'+before);
 assert.equal(launchAtlas('#cards/4145?difficulty=normal').elements['stage-switch'].buttons[0]['aria-pressed'],'true');
});
test('不死的柯謝伊快切同步 GS、素質、特殊能力和套裝，還原單卡時保留清單周目',()=>{
 const {elements:e,location,stored}=launchAtlas('#cards?q=4996&lap=6&job=魔法');
 const original=e.results.childNodes[0],before=Array.from(stored);
 location.replace('#cards/4996?q=4996&lap=6&job=魔法');
 const text=()=>e.detail.innerHTML.replace(/<[^>]+>/g,'');
 assert.match(text(),/改⁵ #4996.*魔法 GS 232.*8\.05 倍/s);
 e.panel.scrollTop=12;
 chooseGrade(e.detail,'改⁵+1');
 assert.match(location.hash,/%2B1/);
 assert.equal(e.panel.scrollTop,12);
 assert.equal(e.detail.innerHTML,launchAtlas(location.hash).elements.detail.innerHTML);
 assert.match(text(),/改⁵\+1 #4996.*魔法 GS 464.*\+84\.00%.*16\.1 倍.*預覽 改⁵\+1.*8\.05 倍/s);
 const preview=e.detail.innerHTML;
 chooseGrade(e.detail,'不存在');
 assert.equal(e.detail.innerHTML,preview);
 chooseGrade(e.detail,'原卡');
 assert.match(e.detail.innerHTML,/<strong>原卡<\/strong> #4996/);
 assert.equal(e.lap.value,'6');
 assert.deepEqual(Array.from(stored),before);
 e.close.onclick();
 assert.equal(e.results.childNodes[0],original);
 assert.doesNotMatch(location.hash,/grade=/);
 assert.equal(e['card-q'].value,'4996');
});
test('單卡快切可跨原卡、副本強化和難度，副本掉落提示與單卡同步，返回清單不改難度',()=>{
 const {elements:e,location}=launchAtlas('#cards?categories=副本卡&difficulty=hell4');
 location.replace('#cards/4143?categories=副本卡&difficulty=hell4');
 for(const value of ['副本+3','地獄Ⅴ','改⁵+2']){
   chooseGrade(e.detail,value);
   const preview=a.gs.preview(card(4143),value);
   assert.ok(e.detail.innerHTML.includes('近戰 GS <b>'+preview.scores[0]));
   assert.equal(new URLSearchParams(location.hash.split('?')[1]).get('grade'),value);
   const drop=e.detail.innerHTML.split('class="cd-raid-grades"')[1].split('</div>')[0];
   if(value==='副本+3')assert.match(drop,/aria-current="true">普通/);
   else if(value==='地獄Ⅴ')assert.match(drop,/aria-current="true">地獄 V/);
   else assert.doesNotMatch(drop,/aria-current/);
 }
 e.close.onclick();
 assert.equal(e.difficulty.value,'hell4');
 assert.doesNotMatch(location.hash,/grade=/);
});
test('分享單卡的改⁵強化階級不改動清單周目',()=>{
 const {elements:e,location}=launchAtlas('#cards?lap=1');
 const labels=a.level(card(4430)).labels;
 location.replace('#cards/4430?scope=boss&lap=1&grade='+encodeURIComponent(labels.at(-1)));
 assert.doesNotMatch(location.hash,/scope/);
 assert.doesNotMatch(e['return'].href,/scope/);
 assert.ok(e.detail.innerHTML.includes('<strong>'+labels.at(-1)+'</strong>'));
 assert.doesNotMatch(e.detail.innerHTML,/<select/);
 assert.match(e.detail.innerHTML,/魔法 GS <b>1384/);
 assert.equal(e.lap.value,'1');
 assert.doesNotMatch(e.detail.innerHTML,/複製卡片連結|cd-tools/);
});
test('詳情內切換套裝成員時更新主卡預覽，回清單保留先前卡等',()=>{
 const {elements:e,location}=launchAtlas('#cards?lap=6&job=all');
 location.replace('#cards/4591?lap=6&job=all');
 assert.equal(e.panel.open,true);
 location.replace('#cards/4430?lap=plus5&grade='+encodeURIComponent('改⁵+1'));
 const text=e.detail.innerHTML.replace(/<[^>]*>/g,'');
 assert.match(text,/改⁵\+1 #4430.*主卡 · 封印伊夫利特卡片 · 預覽 改⁵\+5.*基礎燃燒 298\.5%/s);
 const link=e.detail.innerHTML.match(/href="\.\/atlas\.html(#cards\/4487\?[^"]+)"/)[1];
 assert.match(link,/lap=plus5/);
 assert.doesNotMatch(link,/grade=/);
 location.replace(link.replaceAll('&amp;','&'));
 assert.match(e.detail.innerHTML,/<strong>改⁵\+5<\/strong> #4487/);
 e.close.onclick();
 assert.equal(e.lap.value,'6');
});
test('冒險圖鑑的卡片手機預設收合、保留章節名稱，進入結果與上下頁不跳回篩選',()=>{
 const {elements:e}=launchAtlas('#cards?chapter=1',new Map(),{},true);
 assert.equal(e['fold-filters']['aria-expanded'],'false');
 assert.match(e['filter-chips'].innerHTML,/移除第一章/);
 let calls=0;
 e.results.scrollIntoView=()=>calls++;
 e.filters.scrollIntoView=()=>assert.fail('不應回到篩選');
 e['view-matches'].onclick();e.next.onclick();e.prev.onclick();
 assert.equal(calls,3);
});
test('切離冒險圖鑑再回到清單不保留篩選與分頁',()=>{
 const {elements:e,links,location,events}=launchAtlas('#cards?chapter=1&view=grid&lap=6&sort=gs-asc&page=2',new Map(),{});
 assert.equal(e.sort.value,'gs-asc');
 events.resetBrowse();location.replace('#stages');location.replace(links[2].hash);
 assert.equal(e.sort.value,'gs-desc');assert.equal(e.list['aria-pressed'],'true');
 assert.equal(e.chapter.value,'');assert.equal(e.lap.value,'6');
 assert.match(e.pager.innerHTML,/1 \/ /);
});
test('世界圖鑑不把損毀的暫存或外部連結當成分頁目標',()=>{
 const prior={folded:'false',tabs:{
   stages:{query:'?chapter=5'},monsters:{query:'?redirect=other&q=%3Cscript%3E#abc',top:-999},
   bosses:{query:'javascript:bad'},cards:{query:{},top:100}
 }};
 const {elements:e,location,links,window}=launchAtlas('#stages?chapter=2',new Map(),prior);
 assert.equal(e.chapter.value,'2');
 assert.equal(e['fold-filters']['aria-expanded'],'false');
 assert.equal(links[1].hash,'#monsters?q=%3Cscript%3E%23abc');
 assert.equal(links[2].hash,'#cards');
 location.replace(links[1].hash);
 assert.equal(e.q.value,'<script>#abc');
 assert.doesNotMatch(e.results.innerHTML,/<script>/);
 assert.equal(window.scrollY,0);
});
test('皮里恩的關卡與時間常駐，歷史公告至 GS 備註整合為單一預設收合區',()=>{
 const {elements:e}=launchAtlas('#cards/4976');
 const blocks=e.detail.innerHTML.split('<details class="cd-fold cd-supplement"><summary>掉落說明與改版紀錄</summary>');
 assert.equal(blocks.length,2);
 assert.match(blocks[0],/第五章.*索格拉特沙漠.*皮里恩.*英雄改\+2.*12:30/);
 assert.doesNotMatch(blocks[0],/歷史公告|共通規則|改版紀錄|GS 依遊戲/);
 assert.match(blocks[1],/歷史公告.*V0\.26\.0.*掉落規則與效果補充.*改版紀錄.*適用的共通規則.*GS 依遊戲.*<\/details>$/);
 assert.doesNotMatch(blocks[1],/<summary>掉落規則與效果補充/);
});
test('卡片詳情恢復套裝及改版紀錄展開狀態，仍能讀取舊版單卡等級',()=>{
 const open=(prior,restoring)=>{
   const {elements:e,location,events}=launchAtlas('#cards?chapter=1',new Map(),prior);
   const sections=[{open:true},{open:false}],folds=[{open:false}];
   e.panel.querySelectorAll=selector=>selector==='.cd-fold'?folds:sections;
   location.hash='#cards/4640';
   events.hashchange({resumeList:true,restoring});
   return {e,sections,folds,snapshot:events.snapshot};
 };
 const first=open({},false);
 first.sections[0].open=false;first.sections[1].open=true;first.folds[0].open=true;
 const saved=first.snapshot(),restored=open(saved,true);
 assert.equal(restored.e.detail.innerHTML,first.e.detail.innerHTML);
 assert.deepEqual(restored.sections,[{open:false},{open:true}]);
 assert.equal(restored.folds[0].open,true);
 assert.equal(restored.e['return'].href.startsWith('#cards?chapter=1'),true);
 const fresh=open(saved,false);
 assert.deepEqual(fresh.sections,[{open:true},{open:false}]);
 assert.equal(fresh.folds[0].open,false);
 assert.match(open({detail:{grade:5}},true).e.detail.innerHTML,/<strong>改⁵<\/strong>/);
 assert.match(open({detail:{grade:80,expanded:'bad'}},true).e.detail.innerHTML,/<strong>原卡<\/strong>/);
});
test('世界圖鑑各分頁重設篩選與頁數，保留外部查詢',()=>{
 const {elements:e,location,links,window}=launchAtlas('#stages?chapter=4');
 e.next.onclick();
 const pageTwo=e.results.childNodes[0];
 assert.equal(links[0].hash,'#stages');assert.match(location.hash,/chapter=4&page=2/);
 window.scrollY=418;
 location.replace(links[1].hash);
 e.q.value='波利';e.search.oninput();
 const poring=e.results.childNodes[0];
 window.scrollY=112;
 location.replace(links[2].hash);
 assert.equal(e['card-q'].value,'');
 assert.equal(e.chapter.value,'');
 const writes=e.results.writes;
 location.replace(links[0].hash);
 assert.notEqual(e.results.childNodes[0],pageTwo);
 assert.equal(e.chapter.value,'');
 location.replace(links[1].hash);
 assert.equal(e.q.value,'');
 assert.notEqual(e.results.childNodes[0],poring);
 assert.ok(e.results.writes>writes);
 location.replace('#monsters?q=水晶龍');
 assert.equal(e.q.value,'水晶龍');
 assert.notEqual(e.results.childNodes[0],poring);
 e.search.onreset();
 assert.equal(links[1].hash,'#monsters');
});
test('卡片詳情返回保留原列表，切換頁籤重設，收藏仍有效',()=>{
 const {elements:e,location,links,events,stored}=launchAtlas('#cards?q=4640&view=list&sort=gs-asc');
 const node=e.results.childNodes[0];
 location.replace(location.hash.replace('#cards?','#cards/4640?'));
 assert.ok(e.panel.open);
 assert.equal(node,e.results.childNodes[0]);
 e.close.onclick();
 assert.equal(node,e.results.childNodes[0]);
 location.replace(links[1].hash);
 location.replace(links[2].hash);
 assert.equal(e.sort.value,'gs-desc');
 assert.equal(e['card-q'].value,'');
 assert.notEqual(node,e.results.childNodes[0]);
 const clean=e.results.childNodes[0];
 events.activate();assert.equal(clean,e.results.childNodes[0]);
 stored.set('hans-boss-cards-v1','[4640]');
 events.activate();
 assert.equal(e.saved.textContent,1);
 assert.notEqual(clean,e.results.childNodes[0]);
});
test('無際五區的卡號逐一反查，宿主、闖入與世界王不可混計',()=>{
 const active=a.find('cards',{chapter:'6'});
 assert.equal(active.length,74);
 assert.equal(new Set(active.map(c=>c.id)).size,74);
 const counts=['一般卡','小王卡','一般 BOSS 卡','特殊機制卡','隱藏王卡'].map(categories=>a.find('cards',{chapter:'6',categories}).length);
 assert.deepEqual(counts,[35,11,13,10,5]);
 assert.equal(counts[0]+counts[1]+counts[2],world.frontier.announced);
 assert.deepEqual(world.frontier.regions.map(region=>a.find('cards',{region}).length),[22,13,13,13,13]);
 assert.deepEqual(world.frontier.regions.map(type=>a.find('stages',{type}).length),[5,2,2,2,2]);
 assert.deepEqual(world.frontier.regions.map(type=>a.find('monsters',{type}).length).reduce((sum,n)=>sum+n,0),89);
 for(const c of active){
   const routes=a.sources.get(c.id);
   assert.ok(routes.length&&routes.every(s=>s.region===c.region));
   if(c.sources.includes('特殊機制'))assert.ok(routes.every(s=>s.hosts.includes(c.monsterId)));
   if(c.rarity==='隱藏王'){
     assert.ok(routes.every(s=>s.intruders.includes(c.monsterId)));
     assert.match(a.detail('cards',c),/10%.*60 次.*保底/);
   }
 }
 for(const c of active)assert.deepEqual(c.image,[300,400]);
 for(const id of [4220,4246,4305,4311,4331,4582,4583,4584,4585,4586,4587,4588,4589,4590,4591,4592]){
   assert.equal(card(id).region,'馬來亞區');
   assert.equal(a.media(card(id),true).path,'cards/'+id+'.png');
   assert.doesNotMatch(a.detail('cards',card(id)),/原卡圖待確認/);
 }
 assert.equal(active.filter(c=>c.mechanismPending).length,24);
 assert.equal(a.find('cards',{tag:'屬性'}).length,0);
 assert.equal(card(300019).monsterId,'lost_dragon');
 assert.equal(card(300251).monsterId,'wb_lost_dragon');
 assert.equal(card(300251).name,'飛拉加里安卡片');
 for(const q of ['飛拉加里安','巨大失落之龍'])assert.deepEqual(a.find('cards',{q}).map(c=>c.id),[300251]);
 assert.deepEqual(card(300251).sources,['世界王']);
 assert.equal(a.sources.get(300251).length,0);
 assert.equal(stages.filter(s=>s.heroMids).length,24);
 assert.equal(a.find('stages',{type:'區域王'}).length,5);
 assert.equal(a.find('stages',{type:'副王'}).length,8);
 for(const s of a.find('stages',{chapter:6})){
   assert.deepEqual(s.gates,[17000,17700,18400,19100,19900,20700]);
   assert.deepEqual(s.tiers,[10,10,10,10,10,10]);
   const z=world.frontier.zones[s.region];
   assert.equal(world.frontier.zones[z.helps].inKey,z.key);
   for(const id of [...z.armor,...z.resist])assert.ok(card(id).elementRule);
   assert.match(a.detail('stages',s),/6 周目　20,700 \/ 80%/);
 }
 assert.match(a.detail('stages',stage('c4h1_juperos')),/壓力 3 以上.*前哨 MVP/);
 assert.match(a.detail('stages',stage('c4h1_juperos')),/三倍速/);
 assert.match(a.detail('monsters',monsters.find(m=>m.id==='kiel_d01')),/前哨 MVP.*不列為卡片來源/);
 assert.doesNotMatch(a.detail('stages',stage('bd1_ma_lake')),/三倍速/);
});
test('世界卡片依無際分區還原篩選，切換章節會清掉先前的區域',()=>{
 const {elements:e}=launchAtlas('#cards?chapter=6&region=馬來亞區&categories=特殊機制卡');
 assert.equal(e.total.textContent,2);
 assert.equal(e['card-regions'].hidden,false);
 assert.equal(e['difficulty-field'].hidden,true);
 e['card-chapters'].clear.onclick();
 assert.equal(e['card-regions'].hidden,true);
 assert.equal(e.total.textContent,10);
});
test('舊職業連結開啟卡片直接列出三類 GS，返回不改動原本清單',()=>{
 const {elements,location}=launchAtlas('#cards/4640?q=4640&sort=gs-desc&job=魔法師');
 assert.equal(elements['gs-job'].value,'魔法');
 assert.doesNotMatch(elements.detail.innerHTML,/<select|id="detail-job"|id="grade"/);
 assert.match(elements.detail.innerHTML,/近戰 GS <b>174.*aria-pressed="true">魔法 GS <b>202.*遠程 GS <b>216/);
 assert.match(elements.detail.innerHTML,/改版紀錄/);
 assert.match(elements.detail.innerHTML,/GS ↑ 提升/);
 elements.close.onclick();
 assert.equal(elements.panel.open,false);
 assert.equal(elements['gs-job'].value,'魔法');
 assert.match(elements.results.innerHTML,/GS 202/);
 assert.equal(elements['card-q'].value,'4640');
 assert.equal(elements.sort.value,'gs-desc');
 elements['gs-job'].value='';elements['gs-job'].onchange();
 assert.match(elements.results.innerHTML,/GS 174–216/);
 assert.equal(new URLSearchParams(location.hash.split('?')[1]).get('job'),'all');
});
test('世界圖鑑從王卡收藏切換副本難度、排序與檢視，保留分享連結且不影響關卡',()=>{
 const key='hans-boss-cards-v1',stored=new Map([[key,'[4143]']]);
 const {elements:e,location}=launchAtlas('#cards?categories=副本卡',stored);
 assert.equal(e.search.hidden,true);
 assert.equal(e.filters.hidden,false);
 assert.equal(e['card-bar'].hidden,false);
 assert.equal(e['lap-field'].hidden,true);
 assert.equal(e['difficulty-field'].hidden,false);
 assert.equal(e.difficulty.value,'nightmare');
 assert.equal(e.sort.value,'gs-desc');
 assert.equal(e.total.textContent,15);
 assert.equal(e.saved.textContent,1);
 const scores=()=>Array.from(e.results.innerHTML.matchAll(/data-score="(\d+)"/g),m=>Number(m[1]));
 const order=scores();
 e.sort.value='gs-asc';e.sort.onchange();
 assert.notDeepEqual(scores(),order);
 e.difficulty.value='hell5';e.difficulty.onchange();
 e.list.onclick();e.starred.onclick();
 assert.deepEqual(scores(),[4143]);
 assert.match(e.results.innerHTML,/GS 1008.*地獄 V.*護甲.*\+50\.4.*每秒回復 9\.06%.*class="location"/s);
 const params=new URLSearchParams(location.hash.split('?')[1]);
 for(const [k,v] of Object.entries({categories:'副本卡',difficulty:'hell5',sort:'gs-asc',view:'list',saved:'1'}))assert.equal(params.get(k),v);
 assert.equal(launchAtlas(location.hash,stored).elements.results.innerHTML,e.results.innerHTML);
 e.results.onclick({target:{closest:()=>({dataset:{star:'4143'}})}});
 assert.equal(stored.get(key),'[]');
 assert.equal(e.saved.textContent,0);
 assert.deepEqual(scores(),[]);
 e.filters.onreset({preventDefault(){}});
 assert.equal(e.total.textContent,cards.length);
 assert.equal(e.sort.value,'gs-desc');
 assert.equal(e.starred['aria-pressed'],'false');
 assert.equal(e['lap-field'].hidden,false);
 location.replace('#stages');
 assert.equal(e.search.hidden,false);
 assert.equal(e.filters.hidden,true);
 assert.equal(e['card-bar'].hidden,true);
 assert.equal(e.book.className,'');
 assert.doesNotMatch(e.results.innerHTML,/data-star=|class="card-values"/);
});

test('世界圖鑑的資料、編譯產物與版本紀錄一致',()=>{
 assert.equal(html,compile().atlas);
 assert.deepEqual(world,JSON.parse(read('world.json')));
 assert.equal(world.source,'https://ro.hans-webgametw.com/');
 assert.equal(world.version,JSON.parse(read('skills.json')).version);
 assert.ok(!('news' in world)&&!('news' in a.tabs));
 assert.deepEqual(Object.keys(a.tabs),['stages','monsters','cards']);
 assert.ok(html.includes('<a href="./equipment.html">裝備<small>918</small></a>'));
 assert.doesNotMatch(html,/id="images"|載入本頁圖像/);
 for(const f of ['boss.html','skills.html','updates.html'])assert.ok(read(f).includes('./atlas.html'));
 // The public monster ID "cookie" is 綠餅人. Reject credential fields and browser access.
 assert.equal(monsters.find(x=>x.id==='cookie').name,'綠餅人');
 const {cookie:portrait,...others}=sprites;
 assert.deepEqual(Object.keys(portrait).sort(),['rect','size']);
 assert.doesNotMatch(JSON.stringify({...world,sprites:others}),/<script|password|(?:document\.|set-)cookie|"cookies?"\s*:|cookie[=:]|token|authorization|bearer |localStorage|sessionStorage|\/build\/|\.js\b|\.html\b/i);
});
test('五章、英雄與副本的成員、雙王、闖入、召喚、時間和反查',()=>{
 assert.equal(stages.length,109);
 assert.equal(main.length,58);
 assert.deepEqual([1,2,3,4,5].map(i=>main.filter(s=>s.chapter===i).length),[13,5,4,18,18]);
 assert.deepEqual([...chapterModes,'遠征副本','個人副本','每日王','無限之塔'].map(t=>a.find('stages',{type:t}).length),[26,2,6,24,8,3,26,1]);
 assert.equal(monsters.length,500);
 assert.equal(a.roster.monsters.filter(x=>['MINI','MVP','副本首領','副本小王'].includes(x.type)).length,215);
 assert.equal(monsters.filter(x=>x.name==='待確認').length,2);
 assert.equal(monsters.filter(x=>x.race&&x.element&&x.size).length,93);
 for(const s of stages){
   assert.equal(s.bosses.length,s.bossTimes.length);
   assert.ok(s.duo.every(id=>s.bosses.includes(id)));
   assert.ok(s.bossTimes.every(t=>t===null||Number.isFinite(t)&&t>=0));
   for(const id of appearances(s)){
     assert.ok(monsterIds.has(id),id);
     assert.ok(a.where.get(id).includes(s));
   }
 }
 assert.deepEqual(monsters.filter(m=>!a.where.get(m.id).length).map(m=>m.id),['wb_lost_dragon']);
 assert.ok(a.where.get('kraken_leg').some(s=>s.summons.includes('kraken_leg')));
 assert.deepEqual(stage('c2_abyss').intruders,['ktullanux']);
 assert.match(a.detail('stages',stage('c2_abyss')),/>8:00<.*水晶龍.*闖入/);
 assert.ok(a.find('monsters',{type:'雙王',chapter:4}).some(m=>m.id==='assassin_cross_eremes'));
 assert.deepEqual(ids(a.find('monsters',{type:'闖入',q:'水晶龍',chapter:2})),['ktullanux']);
 assert.ok(a.find('monsters',{type:'一般'}).every(m=>m.type==='一般'));
});
test('卡池依模式分開，限制節慶抽獎、英雄及副本，保留特殊補償卡',()=>{
 assert.equal(cards.length,483);
 assert.deepEqual(['一般','小王','MVP','隱藏王','補償卡'].map(t=>cards.filter(c=>c.rarity===t).length),[228,165,74,15,1]);
 assert.equal(cards.filter(c=>c.monsterId).length,480);
 assert.equal(cards.filter(c=>c.raidStage).length,15);
 assert.equal(a.find('cards',{type:'英雄'}).length,41);
 assert.deepEqual(ids(a.find('cards',{q:'深淵 水晶',chapter:2,slot:'盔甲'})),[4419]);
 assert.deepEqual(ids(a.find('cards',{q:'４４１９'})),[4419]);
 assert.deepEqual(ids(a.sources.get(4143)).sort(),['orcs','raid_r1']);
 assert.deepEqual(ids(a.sources.get(4988)),['c4_biolab3']);
 assert.deepEqual(ids(cards.filter(c=>!a.sources.get(c.id).length)).sort(),[300251,4463,4998,94441]);
 for(const c of cards){
   if(c.monsterId)assert.ok(monsterIds.has(c.monsterId));
   if(c.raidStage)assert.ok(stage(c.raidStage).cards.includes(6000000+c.id));
   if(c.sources.includes('英雄')){
     assert.ok(a.sources.get(c.id).every(s=>s.mode==='英雄'&&s.cards.includes(c.id)));
     assert.match(c.dropRate,/V0\.26\.0/);
   }
 }
 for(const s of stages.filter(s=>['劇情','無限之塔','每日王','個人副本'].includes(s.mode)))assert.equal(a.available.get(s.id).length,0);
 const catalog=JSON.parse(read('cards.json')).cards;
 assert.deepEqual(byId(catalog),byId(cards.filter(c=>['MVP','隱藏王','小王'].includes(c.rarity))));
 for(const b of catalog){
   const c=card(b.id);
   assert.equal(c.name,b.name);assert.equal(c.monsterId??null,b.monsterId);
   assert.deepEqual(ids(a.sources.get(c.id)),b.stageIds);
   assert.equal(c.rarity,b.rarity);
   if(b.monsterId)assert.equal(monsters.find(m=>m.id===b.monsterId).sprite,b.sprite?.id??null);
 }
 assert.ok(card(4168).stats.includes('急速 +2'));
 assert.deepEqual(a.find('cards',{q:'<script>'}),[]);
});
test('原卡、改造、難度效果數列和套裝成員完整',()=>{
 let count=0;
 for(const c of cards.filter(c=>c.id!==94441)){
   const {labels,stats,effect}=a.level(c);
   assert.equal(stats,c.stats.join('、'));
   assert.equal(effect,c.effect);
   for(let i=0;i<labels.length;i++){
     const v=a.level(c,i);
     assert.ok(v.stats.length);
     assert.doesNotMatch(v.stats+v.effect,/undefined|\bNaN\b|Infinity|#|\{[0-9]+\}/);
     count++;
   }
 }
 assert.equal(count,4562);
 assert.match(a.level(card(4143),a.level(card(4143)).labels.indexOf('地獄Ⅴ')).stats,/護甲 \+50\.4/);
 assert.equal(sets.length,32);
 for(const s of sets)for(const id of s.cards)assert.ok(card(id).sets.includes(s.name),id+' '+s.name);
});
test('裝備、蛋、成就、卡片的對應與反查',()=>{
 assert.equal(Object.keys(gear).length,970);
 const equipment=JSON.parse(read('equipment.json')).items;
 assert.equal(equipment.length,918);
 assert.equal(equipment.filter(x=>x.hellSet).length,18);
 for(const item of equipment)assert.equal(gear[item.id],item.name);
 assert.equal(monsters.flatMap(x=>x.gear).length,2576);
 assert.equal(monsters.filter(x=>x.egg).length,52);
 assert.equal(monsters.filter(x=>x.achievement).length,35);
 for(const m of monsters){
   if(m.card)assert.equal(card(m.card).monsterId,m.id);
   if(m.egg)assert.ok(gear[m.egg]);
 }
 for(const row of [...monsters,...stages])for(const id of row.gear||[])assert.ok(gear[id]);
 assert.ok(a.find('monsters',{q:gear[9001]}).some(x=>x.id==='poring'));
});
test('PNG 座標均有效。圖像僅指向同站素材，無未隔離的跨站載入',()=>{
 assert.equal(cards.filter(c=>c.image).length,482);
 assert.equal(Object.keys(sprites).length,464);
 for(const x of [...monsters,...cards.filter(c=>c.image)]){
   const info=a.media(x,!!x.image);
   assert.ok(info,x.id);
   const [W,H]=info.size;
   assert.ok(W>0&&H>0);
   if(!x.image){
     const [l,t,w,h]=info.rect;
     assert.ok(l>=0&&t>=0&&w>0&&h>0&&l+w<=W&&t+h<=H,x.id);
   }
   const f=a.frameHTML(info,180,240);
   assert.match(f,/referrerpolicy="no-referrer"/);
   assert.match(f,/src="https:\/\/ro\.hans-webgametw\.com\/assets\/(cards|sprites)\/[\w-]+\.png"/);
   assert.doesNotMatch(f,/<script|onload|javascript:|NaN/);
 }
 assert.throws(()=>a.mediaURL({path:'../out.png'}));
 assert.match(read('portraits.js'),/frame\.credentialless=true/);
 assert.match(read('portraits.js'),/frame\.setAttribute\('sandbox',''\)/);
 assert.match(read('portraits.js'),/background:transparent/);
 assert.doesNotMatch(html,/<img\b|<iframe\b|<script[^>]*src="https:/i);
});
test('所有頁籤、圖鑑項目和明細的連結均能解析',()=>{
 const targets=Object.fromEntries(Object.entries(a.roster).map(([key,rows])=>[key,new Set(ids(rows).map(String))]));
 for(const [kind,rows] of Object.entries(a.roster)){
   assert.equal(rows.length,targets[kind].size);
   for(const row of rows){
     const body=a.tile(kind,row,true)+a.detail(kind,row);
     assert.match(body,/id="title"/);
     assert.doesNotMatch(body,/undefined|\bNaN\b|\[object Object\]|<script|onerror=|圖檔(位置|網址)|\/assets\/|\.png|<input[^>]+readonly/i);
     for(const [,k,id,grade] of body.matchAll(/href="#(\w+)\/([^"?]+)(?:\?grade=([^"]+))?"/g)){
       assert.ok(targets[k].has(id),k+'/'+id);
       if(grade)assert.ok(k==='cards'&&a.level(card(+id)).labels.includes(decodeURIComponent(grade)));
     }
   }
 }
});


test('卡片清單不記住強化上限，詳情保留實際卡等並傳遞正確卡號',()=>{
 const saved=new Map(),{elements:e,location,window}=launchAtlas('#cards?q=波利&sort=id',saved);
 e.lap.value='plus5';e.lap.onchange();
 assert.equal(saved.get('hans-card-lap-v1'),undefined);
 assert.match(location.hash,/lap=plus5/);
 assert.match(e.results.innerHTML,/波利卡片.*?GS 172.*?改⁵\+3.*?波利之王卡片.*?GS 871.*?改⁵\+5/s);
 assert.equal(launchAtlas('#cards',saved).elements.lap.value,'6');
 const reads=[];
 window.HansGuide={recent:(type,row)=>reads.push([type,row.id])};
 location.replace(location.hash.replace('#cards?','#cards/4001?'));
 assert.doesNotMatch(e.detail.innerHTML,/<select|補償卡不分周目/);
 assert.match(e.detail.innerHTML,/改⁵\+3.*?閃避.*?\+33\.6%/s);
 e.close.onclick();assert.equal(e.lap.value,'plus5');
 location.replace(location.hash.replace('#cards?','#cards/4197?')+'&grade=bogus');
 assert.match(e.detail.innerHTML,/改⁵\+5.*?近戰 GS <b>871/s);
 assert.deepEqual(reads,[['card',4001],['card',4197]]);
});

test('卡片詳情列三類 GS 與三個小標題，依門檻直接顯示套裝效果',()=>{
 const app=createAtlas(world);
 app.gs.setLap(6);
 const detail=id=>app.detail('cards',card(id));
 const text=id=>detail(id).replace(/<[^>]+>/g,'');
 for(const c of cards){
   const markup=detail(c.id),v=app.gs.preview(c);
   assert.doesNotMatch(markup,/<select|id="grade"|id="detail-job"|cd-tools|copy-card|加入比較|比較清單|我有這張卡|帶入試算|放大原卡/);
   assert.match(markup,/<h3>卡片素質<\/h3>.*<h3>特殊能力<\/h3>.*<h3>套裝效果<\/h3>/s);
   assert.equal((markup.match(/class="cd-set"/g)||[]).length,c.sets.length,c.name);
   assert.doesNotMatch(markup,/cd-factors|cd-glossary|這些素質有什麼用|未收錄套裝/);
   assert.ok(markup.indexOf('class="cd-tags"')<markup.indexOf('<h2 id="title">'));
   const setPart=markup.split('class="cd-sets"')[1].split('class="drop-areas"')[0];
   if(!c.sets.length)assert.match(setPart,/套裝效果<\/h3><\/div><span>無<\/span>/);
   else assert.match(setPart,/套裝條件.*白話補充/s);
   const official=cardUI.cardText(c,v).setText;
   if(official)assert.ok(setPart.replace(/<[^>]+>/g,'').includes(official),c.name);
   assert.equal(markup.includes('class="cd-ability"'),!!cardUI.cardText(c,v).text,c.name);
   assert.equal(markup.includes('class="cd-pending">啟用待確認'),!!(v.effect&&c.mechanismPending),c.name);
   for(const [i,label] of ['近戰','遠程','魔法'].entries())assert.ok(markup.includes(label+' GS <b>'+v.scores[i]+'</b>'),c.name);
 }
 assert.match(detail(4976),/cd-tags.*面板增傷.*追加傷害.*<h2.*特殊能力.*cd-ability.*HANS 詳情.*鑽地突刺.*白話補充/s);
 assert.match(text(4472),/鈽鐳震擊.*每命中 10 次，對 2\.5 公尺.*7\.16 倍.*非頭目.*0\.8 秒/s);
 assert.match(text(27209),/女王之針.*命中.*最多 5 層.*5 秒.*每層每秒造成平均單次傷害 0\.36 倍.*套裝效果.*五界巡禮.*3 張.*鑰匙效果 ×1\.2.*5 張.*稱號.*取得方式/s);
 assert.match(detail(27209),/<section class="cd-set">.*<h4>五界巡禮<\/h4>.*<strong>白話補充<\/strong>/s);
 app.gs.setLap('plus5');
 assert.match(text(27209),/每層每秒造成平均單次傷害 2\.85 倍/);
 assert.match(text(4472),/57\.01 倍/);
});

test('483 張卡的每一個卡等都保留原數字、顯示完整說明並正確切換特效',()=>{
 const app=createAtlas(world);
 let total=0;
 for(const c of cards){
   const labels=app.gs.level(c).labels;
   for(const grade of labels){
     const v=app.gs.preview(c,grade);
     const raw=v.effect.replace(/^【[^】]+】/u,'');
     const plain=cardUI.readable(c.id,raw);
     const markup=cardUI.profile(c,app.gs,v,'',[c.slot]);
     assert.doesNotMatch(markup,/NaN|undefined|\{\w+\}|Infinity/,c.name+' '+grade);
     const record=cardUI.cardText(c,v),rendered=markup.replace(/<[^>]+>/g,'');
     assert.equal(markup.includes('class="cd-ability"'),!!record.text);
     if(record.source==='stats')assert.match(rendered,/特殊能力無/);
     else assert.ok(cardUI.plainNote(c,record,v).trim()&&markup.includes('白話補充'));
     for(const line of [record.text,...record.more])assert.ok(rendered.includes(line),c.name+' '+grade+' '+line);
     const numbers=text=>text.match(/\d+(?:\.\d+)?/gu)||[];
     const left=numbers(plain);
     for(const value of numbers(raw)){
       assert.ok(left.includes(value),c.name+' '+grade+' 遺漏 '+value);
       left.splice(left.indexOf(value),1);
     }
     total++;
   }
 }
 assert.equal(total,4563);
});
test('卡片說明區分攻擊來源、觸發門檻與兩種岩甲重擊',()=>{
 const app=createAtlas(world);
 const detail=id=>app.detail('cards',cards.find(c=>c.id===id)).replace(/<[^>]*>/g,'');
 assert.match(detail(4081),/受到的地屬性傷害減少/);
 assert.match(detail(4458),/第 11 下才觸發/);
 assert.match(detail(27298),/第 10 下就追加/);
 assert.match(detail(4305),/每 0.8 秒最多一次.*2.5 公尺內/);
 assert.match(detail(4592),/間隔 0.2 秒.*每下造成.*每 1 秒最多一次/);
 assert.match(detail(300195),/4 次.*對 2 公尺內.*平均單次/);
 assert.match(detail(27308),/改良型天使套裝/);
 assert.ok(app.find('cards',{q:'共用冷卻 雙子同步'}).some(c=>c.id===4354));
});

test('公開說明隨頁離線提供，血祭保留 HANS 詳文與傭兵限制，補充另列',()=>{
 const reference=JSON.parse(readFileSync(new URL('../docs/card-descriptions.json',import.meta.url),'utf8'));
 for(const filename of ['atlas.html','boss.html']){
   const data=JSON.parse(read(filename).match(/id="card-descriptions">([\s\S]*?)<\/script>/)[1]);
   assert.equal(data.version,world.version);
   assert.ok(Object.keys(data.rows).length>190);
   if(filename==='atlas.html')assert.deepEqual(data,reference);
   for(const [id,row] of Object.entries(data.rows))assert.deepEqual(row,reference.rows[id]);
 }
 const a=createAtlas(world),maid=card(4706);
 const full='【血祭】所有技能冷卻 ×0.7，每多插 1 張再 ×0.9（沒有下限）；每次施放扣目前 HP 2%（每多插 1 張 +0.5%；不會致死）';
 for(const grade of a.gs.level(maid).labels){
   const record=cardUI.cardText(maid,a.gs.preview(maid,grade));
   assert.equal(record.text,full);
   assert.ok(record.more.includes('不適用傭兵'));
 }
 assert.ok(a.find('cards',{q:'不會致死'}).some(c=>c.id===4706));
 const text=c=>a.detail('cards',card(c)).replace(/<[^>]*>/g,'');
 assert.match(text(4706),/沒有下限.*不適用傭兵.*白話補充.*63%.*2\.5%/);
 assert.match(text(4169),/原卡急速 \+6詠唱速度 \+12最大 HP −2%.*特殊能力無/);
 assert.match(text(27298),/HANS 原卡詳情.*護甲每 \+10 點，傷害再 \+36\.6%/);
 a.gs.setLap(6);
 assert.match(text(27298),/HANS 短文.*完整敘述待確認/);
});

test('異●卡浩與異●幽靈劍士的混插範例隨卡等變動，事實與推估分開',()=>{
 const a=createAtlas(world,null,6);
 for(const id of [4705,4700]){
   const c=card(id),labels=a.gs.level(c).labels;
   assert.equal(labels.length,9);
   labels.forEach((grade,i)=>{
     const v=a.gs.preview(c,grade),record=cardUI.cardText(c,v);
     const text=cardUI.profile(c,a.gs,v,'',[c.slot]).replace(/<[^>]+>/g,'');
     assert.ok(text.includes(record.text));
     assert.match(text,/白話補充.*事實 · HANS V0\.36\.0.*最高卡等.*有效張數.*推估 · 一般模式/s);
     const example=text.split('推估 · 一般模式')[1],per=world.card035[id].values[i].per;
     assert.ok(example.includes(i?grade+'＋原卡':'兩張原卡'));
     for(const n of [2,id===4705?20:10])assert.ok(example.includes('+'+Number((100*n*per).toFixed(4))+'%'),grade);
     assert.doesNotMatch(text,/異●裘卡|鬼牌|重置冷卻|78\.43%/);
     if(id===4705)assert.match(text,/回滿血.*每筆損血滿 5 秒.*剩 1 HP.*歸零.*雙重追加也只扣一次/s);
     else assert.doesNotMatch(text,/血祭|鬼牌/);
   });
 }
 for(const id of [4065,4133])assert.doesNotMatch(a.detail('cards',card(id)),/cd-stack/);
});

test('狂暴木乃伊的三種卡號分別標示，只有瘋●版有亡者軍團',()=>{
 const a=createAtlas(world,null,6);
 for(const [id,version] of [[4248,'一般版'],[4661,'英雄版'],[4685,'瘋●版']]){
   const c=card(id);
   for(const grade of a.gs.level(c).labels){
     const text=cardUI.profile(c,a.gs,a.gs.preview(c,grade),'',[c.slot]);
     assert.ok(text.includes(version));
     if(id===4685)assert.match(text,/亡者軍團.*召喚.*扣血/s);
     else {
       assert.match(text,/不會召喚或扣血/);
       assert.doesNotMatch(text,/亡者軍團/);
     }
   }
 }
});

test('讚頌多段暴擊與鬼牌重置範例只放在異●裘卡，原版裘卡不顯示',()=>{
 const a=createAtlas(world,null,6),c=card(4699);
 for(const [i,grade] of a.gs.level(c).labels.entries()){
   const v=a.gs.preview(c,grade);
   const text=cardUI.profile(c,a.gs,v,'',[c.slot]).replace(/<[^>]+>/g,'');
   assert.ok(text.includes(cardUI.cardText(c,v).text));
   assert.match(text,/事實 · HANS V0\.36\.0.*每次暴擊.*雙重追加也算.*重置冷卻不扣血.*攻城不生效.*推估 · 一般模式.*12 段全中且全暴擊.*獨立判定 12%/s);
   const chance=world.card035[4699].values[i].chance;
   assert.ok(text.includes(((1-(1-chance)**12)*100).toFixed(2)+'%'));
 }
 assert.doesNotMatch(a.detail('cards',card(4139)),/cd-stack|鬼牌|78\.43%/);
});

test('六周目清單與單卡比較依序列出所有改⁵以上等級，保留低階、限定卡和掉落原文',()=>{
 const {elements:e}=launchAtlas('#cards?q=4706');
 assert.equal(e.lap.value,'6');
 assert.match(e.results.innerHTML,/12\.25%/);
 assert.equal(launchAtlas('#cards?lap=1').elements.lap.value,'1');
 const app=createAtlas(world,null,6);
 app.gs.setJob('魔法');
 for(const c of cards){
   const v=app.gs.preview(c),html=cardUI.profile(c,app.gs,v,'',[]);
   assert.deepEqual([...html.matchAll(/data-series="([^"]+)" data-column="(\d)" aria-pressed="(true|false)"/g)].map(m=>m.slice(1)),[['近戰','0','false'],['魔法','2','true'],['遠程','1','false']]);
   const labels=v.labels.filter(s=>s.startsWith('改⁵'));
   const rows=[...html.matchAll(/data-card-grade="(改⁵[^"]*)" aria-pressed="(true|false)" class="cd-step[^"]*">(.*?)<\/button>/g)];
   assert.deepEqual(rows.map(m=>m[1]),labels,c.name);
   if(labels.length)assert.ok(html.includes('<details class="cd-range cd-low">'));
   for(const [,label,active,body] of rows){
     const x=app.gs.preview(c,label);
     assert.equal(active,String(label==='改⁵'));
     assert.ok(body.includes('data-scores="'+x.scores.join(',')+'">'+x.scores[2]+'</b>'),c.name+label);
     for(const stat of cardUI.splitStats(x.stats))assert.ok(body.replace(/<[^>]*>/g,'').includes(gradeStat(stat)),c.name+label+stat);
   }
 }
 assert.match(app.detail('cards',card(4472)).replace(/<[^>]+>/g,''),/關卡掉落表 · 原卡（PVP 類傷害減半、控場不生效）/);
 assert.equal(cards.filter(c=>cardUI.cardText(c,app.gs.preview(c)).more.some(s=>s.includes('關卡掉落表 · 原卡'))).length,23);
});

test('血祭比較表的傷害固定兩位小數，HP 與資料原值保持不變',()=>{
 const app=createAtlas(world,null,6),c=card(4706);
 const html=app.detail('cards',c);
 const rows=html.split('<details class="cd-range cd-low"')[0];
 assert.deepEqual([...rows.matchAll(/class="damage">傷害 <b>([^<]+)<\/b>/g)].map(m=>m[1]),['+12.25%','+24.50%','+36.75%','+49.00%']);
 assert.match(rows,/每秒回復 HP <b>\+5\.6<\/b>/);
 assert.match(app.gs.preview(c,'改⁵+1').stats,/傷害 \+24\.5%/);
});

test('圖鑑預設卡片，副本分為遠征與個人，關卡不重列副本',()=>{
 const {elements:e,location}=launchAtlas('');
 assert.match(e.count.textContent,/卡片.*483 \/ 483/);
 assert.equal(e['route-plan'].hidden,true);
 assert.ok(html.includes('<summary>副本攻略 '));
 assert.ok(!html.includes('無際篇章導覽'));
 location.replace('#raids');
 assert.equal(e['route-plan'].hidden,false);
 assert.match(e.count.textContent,/副本.*11 \/ 11/);
 assert.equal(e.chapter.hidden,true);
 assert.match(e.results.innerHTML,/#stages\/raid_r1/);
 location.replace('#raids?type='+encodeURIComponent('個人副本'));
 assert.match(e.count.textContent,/副本.*3 \/ 11/);
 assert.doesNotMatch(e.results.innerHTML,/#stages\/raid_r/);
 location.replace('#stages');
 assert.equal(e['route-plan'].hidden,true);
 assert.match(e.count.textContent,/關卡.*98 \/ 98/);
 assert.equal(e.chapter.hidden,false);
 assert.doesNotMatch(e.type.innerHTML,/遠征副本|個人副本/);
 location.replace('#stages/raid_r1');
 assert.equal(e.return.href,'#raids');
});

test('卡片別名、名稱優先及流派交集，HP% 只列百分比 HP',()=>{
 const app=createAtlas(world,null,6);
 const find=(q,opts={})=>app.find('cards',{q,sort:'gs-desc',...opts});
 for(const [q,id] of [['異幽劍',4700],['封火',4487],['火王',4430],['卡浩',4065]])assert.equal(find(q)[0].id,id);
 assert.deepEqual(byId(find('幽劍')),new Set([4133,4700]));
 assert.deepEqual(byId(find('HP%')),byId(cards.filter(c=>/最大 HP [−+-]?[\d.]+%/.test(app.gs.preview(c).stats))));
 assert.deepEqual(byId(find('',{build:'猛瑪流'})),new Set([4462,4700,300272,27025,300019]));
 assert.deepEqual(ids(find('',{build:'卡浩流',slot:'武器'})),[4705]);
 assert.deepEqual(byId(find('',{build:'燃燒流'})),new Set([4430,4487,4276]));
});
test('等級逐列、能力分欄，副本卡保留固定值和百分比並依難度比較',()=>{
 const app=createAtlas(world,null,6);
 const hero=app.detail('cards',card(4976));
 assert.match(hero,/cd-columns.*?傷害<.*?穿透機率<.*?暴擊率<.*?尋寶率</);
 assert.match(hero,/傷害 <b>\+86.48 個百分點/);
 assert.match(hero,/突刺 9.95 倍 → /);
 assert.match(hero,/data-pair="1" aria-pressed="false">暴擊率 \/ 尋寶率/);
 const c=card(4143),raid=app.detail('cards',c,app.gs,app.gs.preview(c,'地獄Ⅳ'));
 assert.match(raid,/最大 HP<.*?最大 HP %</);
 assert.match(raid,/地獄 IV → 地獄 V/);
 assert.match(raid,/特效不變/);
 assert.equal((raid.match(/data-raid-row=/g)||[]).length,6);
});
