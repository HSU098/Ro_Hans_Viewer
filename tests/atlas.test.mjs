import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import createAtlas from '../site/atlas.js';
import {compile} from '../tools/build.mjs';

const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8').replaceAll('\r\n','\n');
const html=read('atlas.html'), world=JSON.parse(html.match(/id="atlas-data">([\s\S]*?)<\/script>/)[1]);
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

test('世界圖鑑以舊職業連結開啟卡片，切換 GS 類型後返回保留查詢及分數',()=>{
 const elements={},events={};
 for(const id of [...html.matchAll(/\bid="([\w-]+)"/g)].map(m=>m[1]).concat(['detail-job','power'])){
   elements[id]={value:'',focus(){},querySelector:()=>null,querySelectorAll:()=>[],replaceChildren(){}};
 }
 elements['atlas-data'].textContent=JSON.stringify(world);
 elements.panel.showModal=()=>{elements.panel.open=true};
 elements.panel.close=()=>{elements.panel.open=false};
 const location={hash:'#cards/4640?q=4640&sort=gs-desc&job=魔法師',replace(hash){this.hash=hash;events.hashchange()}};
 const ctx={URLSearchParams,location,history:{replaceState(_state,_title,hash){location.hash=hash}},
   document:{getElementById:id=>elements[id]},window:{addEventListener(key,fn){events[key]=fn}},
   HansPortraits:{supported:()=>false}};
 runInNewContext(read('gs.js')+'\n'+read('atlas.js'),ctx);
 assert.equal(elements['gs-job'].value,'魔法');
 assert.equal(elements['detail-job'].value,'魔法');
 assert.match(elements.detail.innerHTML,/單卡 GS 107/);
 elements['detail-job'].value='遠程';elements['detail-job'].onchange();
 assert.match(elements.power.innerHTML,/單卡 GS 115/);
 assert.equal(new URLSearchParams(location.hash.split('?')[1]).get('job'),'遠程');
 elements.close.onclick();
 assert.equal(elements.panel.open,false);
 assert.equal(elements['gs-job'].value,'遠程');
 assert.match(elements.results.innerHTML,/GS 115/);
 assert.equal(elements.q.value,'4640');
 assert.equal(elements.sort.value,'gs-desc');
 elements['gs-job'].value='';elements['gs-job'].onchange();
 assert.match(elements.results.innerHTML,/GS 92–115/);
 assert.equal(new URLSearchParams(location.hash.split('?')[1]).get('job'),'all');
});

test('世界圖鑑的資料、編譯產物與版本紀錄一致',()=>{
 assert.equal(html,compile().atlas);
 assert.deepEqual(world,JSON.parse(read('world.json')));
 assert.equal(world.source,'https://ro.hans-webgametw.com/');
 assert.equal(world.version,JSON.parse(read('skills.json')).version);
 assert.ok(!('news' in world)&&!('news' in a.tabs));
 assert.deepEqual(Object.keys(a.tabs),['stages','monsters','bosses','cards']);
 assert.match(html,/id="images" checked/);
 for(const f of ['boss.html','skills.html','updates.html'])assert.ok(read(f).includes('./atlas.html'));
 // The public monster ID "cookie" is 綠餅人. Reject credential fields and browser access.
 assert.equal(monsters.find(x=>x.id==='cookie').name,'綠餅人');
 const {cookie:portrait,...others}=sprites;
 assert.deepEqual(Object.keys(portrait).sort(),['rect','size']);
 assert.doesNotMatch(JSON.stringify({...world,sprites:others}),/<script|password|(?:document\.|set-)cookie|"cookies?"\s*:|cookie[=:]|token|authorization|bearer |localStorage|sessionStorage|\/build\/|\.js\b|\.html\b/i);
});
test('五章、英雄與副本的成員、雙王、闖入、召喚、時間和反查',()=>{
 assert.equal(stages.length,96);
 assert.equal(main.length,58);
 assert.deepEqual([1,2,3,4,5].map(i=>main.filter(s=>s.chapter===i).length),[13,5,4,18,18]);
 assert.deepEqual([...chapterModes,'遠征副本','個人副本','每日王','無限之塔'].map(t=>a.find('stages',{type:t}).length),[26,2,6,24,8,3,26,1]);
 assert.equal(monsters.length,410);
 assert.equal(a.roster.bosses.length,178);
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
 for(const m of monsters)assert.ok(a.where.get(m.id).length>0,m.id);
 assert.ok(a.where.get('kraken_leg').some(s=>s.summons.includes('kraken_leg')));
 assert.deepEqual(stage('c2_abyss').intruders,['ktullanux']);
 assert.match(a.detail('stages',stage('c2_abyss')),/>8:00<.*水晶龍.*闖入/);
 assert.ok(a.find('bosses',{type:'雙王',chapter:4}).some(m=>m.id==='assassin_cross_eremes'));
 assert.deepEqual(ids(a.find('bosses',{type:'闖入',q:'水晶龍',chapter:2})),['ktullanux']);
 assert.ok(a.find('monsters',{type:'一般'}).every(m=>m.type==='一般'));
});
test('卡池依模式分開，限制節慶抽獎、英雄及副本，保留特殊補償卡',()=>{
 assert.equal(cards.length,393);
 assert.deepEqual(['一般','小王','MVP','隱藏王','補償卡'].map(t=>cards.filter(c=>c.rarity===t).length),[193,129,60,10,1]);
 assert.equal(cards.filter(c=>c.monsterId).length,390);
 assert.equal(cards.filter(c=>c.raidStage).length,15);
 assert.equal(a.find('cards',{type:'英雄'}).length,41);
 assert.deepEqual(ids(a.find('cards',{q:'深淵 水晶',chapter:2,slot:'盔甲'})),[4419]);
 assert.deepEqual(ids(a.find('cards',{q:'４４１９'})),[4419]);
 assert.deepEqual(ids(a.sources.get(4143)).sort(),['orcs','raid_r1']);
 assert.deepEqual(ids(a.sources.get(4988)),['c4_biolab3']);
 assert.deepEqual(ids(cards.filter(c=>!a.sources.get(c.id).length)).sort(),[4463,4998,94441]);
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
   if(b.monsterId)assert.equal(monsters.find(m=>m.id===b.monsterId).sprite,b.sprite.id);
 }
 assert.ok(card(4168).stats.includes('急速 +2'));
 assert.deepEqual(a.find('cards',{q:'<script>'}),[]);
});
test('原卡、改造、難度效果數列和套裝成員完整',()=>{
 let count=0;
 for(const c of cards.filter(c=>c.image)){
   const {labels,stats,effect}=a.level(c);
   assert.equal(stats,c.stats.join('、'));
   assert.equal(effect,c.effect);
   for(let i=0;i<labels.length;i++){
     const v=a.level(c,i);
     assert.ok(v.stats.length);
     assert.doesNotMatch(v.stats+v.effect,/undefined|NaN|Infinity|#|\{[0-9]+\}/);
     count++;
   }
 }
 assert.equal(count,3724);
 assert.match(a.level(card(4143),a.level(card(4143)).labels.indexOf('地獄Ⅴ')).stats,/護甲 \+50\.4/);
 assert.equal(sets.length,18);
 for(const s of sets)for(const id of s.cards)assert.ok(card(id).sets.includes(s.name),id+' '+s.name);
});
test('裝備、蛋、成就、卡片的對應與反查',()=>{
 assert.equal(Object.keys(gear).length,822);
 assert.equal(monsters.flatMap(x=>x.gear).length,1579);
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
 assert.equal(cards.filter(c=>c.image).length,392);
 assert.equal(Object.keys(sprites).length,388);
 for(const x of [...monsters,...cards.filter(c=>c.image)]){
   const info=a.media(x,!!x.image);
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
     assert.doesNotMatch(body,/undefined|NaN|\[object Object\]|<script|onerror=|圖檔(位置|網址)|\/assets\/|\.png|<input[^>]+readonly/i);
     for(const [,k,id] of body.matchAll(/href="#(\w+)\/([^"]+)"/g))assert.ok(targets[k].has(id),k+'/'+id);
   }
 }
});
