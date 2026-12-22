import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {compile} from '../tools/build.mjs';
import createAtlas from '../site/atlas.js';
import model from '../site/equipment-model.js';

const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8').replaceAll('\r\n','\n');
const html=read('equipment.html');
const world=JSON.parse(read('world.json'));
const gear=JSON.parse(read('equipment.json'));
const embedded=html.match(/<script type="application\/json" id="equipment-data">([\s\S]*?)<\/script>/)[1];
const data=JSON.parse(embedded);

test('建置裝備頁、圖片清單與編號對應一致，屬性缺值與零分開',()=>{
 const {equipment,worker}=compile();
 assert.equal(html,equipment);
 assert.equal(read('image-cache.js'),worker);
 assert.deepEqual(data,model.buildEquipment(world,gear.items,gear.frontier));
 assert.equal(gear.source,world.source);
 assert.equal(gear.version,world.version);
 assert.equal(gear.verified,world.verified);
 assert.equal(data.items.length,900);
 assert.equal(data.items.filter(x=>x.icon).length,887);
 assert.equal(data.items.filter(x=>x.art).length,875);
 assert.equal(data.items.filter(x=>x.base).length,770);
 assert.equal(data.items.filter(x=>x.region||x.worldBoss).filter(x=>x.icon).length,41);
 assert.equal(new Set(data.items.map(x=>x.slot)).size,9);
 const paths=new Set();
 for(const x of data.items){
   if(x.icon){assert.match(x.icon,/^items\/[1-9]\d*\.png$/);paths.add(x.icon)}
   else assert.ok(x.region&&!x.art);
   if(x.art){assert.match(x.art,/^items\/[1-9]\d*_art\.png$/);paths.add(x.art)}
   if(x.base)for(const stat of ['atk','matk','def'])assert.ok(Number.isFinite(x.base[stat]));
 }
 const list=worker.match(/const itemPaths=`([\s\S]*?)`/)[1];
 assert.deepEqual(list.trim().split(/\s+/),[...paths].sort());
});

test('世界圖鑑的裝備候選連向裝備詳情，寵物蛋不混入裝備',()=>{
 const app=createAtlas(world);
 const target=new Set(data.items.map(x=>x.id));
 const seen=new Set();
 const limited=new Set();
 for(const [kind,rows] of [['monsters',world.monsters],['stages',world.stages]]){
   for(const row of rows){
     const detail=app.detail(kind,row);
     for(const [,id] of detail.matchAll(/href="\.\/equipment\.html#equipment\/(\d+)"/g)){
       assert.ok(target.has(Number(id)));
       if(row.id==='wb_lost_dragon'){
         assert.equal(data.items.find(x=>x.id===Number(id)).worldBoss,row.name);
         assert.ok(!row.gear.includes(Number(id)));
         limited.add(Number(id));
         continue;
       }
       assert.ok(row.gear.includes(Number(id)));
       seen.add(Number(id));
     }
   }
 }
 assert.equal(seen.size,799);
 assert.deepEqual([...limited],[19295]);
 for(const m of world.monsters)if(m.egg)assert.ok(!seen.has(Number(m.egg)));
});

function launch(hash,prior){
 const nodes={},events={};
 for(const match of html.matchAll(/\bid="([\w-]+)"/g)){
   nodes[match[1]]={value:'',focus(){},scrollIntoView(){},querySelectorAll:()=>[]};
 }
 for(const id of ['prev','next','clear','star-tier','star-values','guide-mode','gear-grades','gear-set-mode','gear-perks'])nodes[id]={};
 for(const id of ['chapter','slot','source','region','element']){
   const row=nodes[id];
   row.querySelector=()=>({setAttribute(){}});
   row.querySelectorAll=()=>row.boxes=Array.from(row.innerHTML.matchAll(/type="checkbox" value="([^"]+)"/g),
     ([,value])=>({value,checked:false}));
 }
 nodes['equipment-data'].textContent=embedded;
 nodes.panel.showModal=()=>{nodes.panel.open=true};
 nodes.panel.close=()=>{nodes.panel.open=false};
 nodes.pictures.checked=true;
 const location={hash,replace(next){this.hash=next;events.hashchange()}};
 const ctx={URLSearchParams,location,history:{replaceState(_state,_title,next){location.hash=next}},
   document:{getElementById:id=>nodes[id]},window:{addEventListener(key,fn){events[key]=fn}}};
 if(prior!==undefined)ctx.window.HansApp={
   register(key,init){assert.equal(key,'equipment');init()},remember(){},
   saved(key){assert.equal(key,'equipment');return prior},
   persist(key,snapshot){assert.equal(key,'equipment');events.snapshot=()=>JSON.parse(JSON.stringify(snapshot()))}
 };
 runInNewContext(['gs.js','equipment-model.js','equipment.js'].map(read).join('\n'),ctx);
 return {nodes,location,events};
}
test('裝備圖鑑重開後保留圖片、模式及固有加成等級，捨棄超界資料',()=>{
 const {nodes:e,location,events}=launch('#equipment/1729',{});
 e['star-tier'].value='10';e['star-tier'].onchange();
 e.close.onclick();
 e.pictures.checked=false;e.pictures.onchange();
 e['guide-mode'].onchange({target:{value:'worldBoss'}});
 const restarted=launch(location.hash,events.snapshot());
 assert.equal(restarted.nodes.pictures.checked,false);
 assert.doesNotMatch(restarted.nodes.results.innerHTML,/data-gear/);
 assert.match(restarted.nodes.guide.innerHTML,/value="worldBoss" selected/);
 restarted.location.replace('#equipment/1729');
 assert.equal(restarted.nodes['star-tier'].value,'10');
 assert.match(restarted.nodes['star-values'].textContent,/30%.*INT \+10/);
 const bad=launch('#equipment/1729',{mode:'bad',pictures:'false',tier:{id:1729,value:13}});
 assert.equal(bad.nodes.pictures.checked,true);
 assert.match(bad.nodes.guide.innerHTML,/value="normal" selected/);
 assert.equal(bad.events.snapshot().tier,undefined);
});
test('裝備頁依來源換頁與搜尋，關閉詳情後保留條件，重設恢復全部裝備',()=>{
 const {nodes:e,location}=launch('#equipment?source=遠征副本');
 assert.match(e.count.textContent,/1–24 件，共 299 件/);
 e.next.onclick();
 assert.match(e.count.textContent,/25–48 件/);
 assert.match(location.hash,/page=2/);
 e.q.value='#1104';e.q.oninput();
 assert.match(e.count.textContent,/共 1 件/);
 assert.doesNotMatch(location.hash,/page=/);
 const back=location.hash;
 location.replace(e.results.innerHTML.match(/href="([^"]+)"/)[1]);
 assert.ok(e.panel.open);
 assert.match(e.detail.innerHTML,/圓月刀.*ATK <b>39.*MATK <b>0.*#stages\/raid_r2.*#monsters\/pirate_skel/s);
 assert.match(e.detail.innerHTML,/不掉落裝備/);
 e.close.onclick();
 assert.equal(e.panel.open,false);
 assert.equal(location.hash,back);
 e.pictures.checked=false;e.pictures.onchange();
 assert.doesNotMatch(e.results.innerHTML,/data-gear/);
 e.q.value='找不到的裝備';e.q.oninput();
 assert.match(e.results.innerHTML,/清除篩選/);
 e.clear.onclick();
 assert.match(e.count.textContent,/共 900 件/);
 assert.match(e.results.innerHTML,/基礎能力待確認/);
});

test('無際武器篩選、圖示缺值與固有加成詳情',()=>{
 const {nodes:e,location}=launch('#equipment?group=weapon&region=馬來亞');
 assert.match(e.count.textContent,/共 9 件/);
 assert.match(e.guide.innerHTML,/預設關閉.*待確認.*鍛造.*T10・無際/s);
 location.replace('#equipment/1534?group=weapon&element=無');
 assert.match(e.count.textContent,/共 1 件/);
 assert.match(e.detail.innerHTML,/船錨扳手.*預設無屬性/s);
 location.replace('#equipment/1729');
 e['star-tier'].value='10';e['star-tier'].onchange();
 assert.match(e['star-values'].textContent,/30%.*INT \+10/);
 location.replace('#equipment/15051?set=south_sea');
 assert.match(e.count.textContent,/共 8 件/);
 assert.match(e.detail.innerHTML,/圖示<br>待確認.*南海秘境套裝.*5 個部位.*T10・無際.*5 件.*25%/s);
 assert.doesNotMatch(e.detail.innerHTML,/data-gear="15051"|undefined/);
 location.replace('#equipment/15378?set=b1_lava');
 assert.match(e.detail.innerHTML,/熔岩護體.*每場最多掉落 1 件.*#stages\/bd1_lava/s);
 e.close.onclick();
 assert.equal(location.hash,'#equipment?set=b1_lava');
});

test('圖鑑與套裝詳情共用模式，額外周目數值、區域觸發和四件能力值分開判定',()=>{
 const {nodes:e,location}=launch('#equipment/15390?set=b1_marsh');
 assert.match(e.guide.innerHTML,/主戰場、世界王與 PvP.*額外加成減半.*套裝能力值不減半/);
 assert.match(e.detail.innerHTML,/疾風獵人.*2 秒傷害 \+10%/);
 for(const [key,label] of [['battlefield','主戰場'],['worldBoss','世界王'],['pvp','PvP']]){
   e['gear-set-mode'].onchange({target:{value:key}});
   assert.equal(e['guide-mode'].value,key);
   assert.match(e['gear-grades'].innerHTML,/×1\.075.*×1\.50/);
   assert.ok(e['gear-perks'].innerHTML.includes('【疾風獵人】在'+label+'不觸發'));
   assert.match(e['gear-perks'].innerHTML,/傷害 \+16%.*\+32%.*暴擊率 \+3%/);
   assert.doesNotMatch(e['gear-perks'].innerHTML,/2 秒傷害 \+10%/);
 }
 location.replace('#equipment/15383?set=b1_phantom');
 assert.match(e.detail.innerHTML,/【時間超越】在PvP不觸發.*每 30 秒.*獨立判定/);
 e['gear-set-mode'].onchange({target:{value:'normal'}});
 assert.match(e['gear-perks'].innerHTML,/【時間超越】在時間停滯區內仍正常冷卻/);
 assert.match(e['gear-grades'].innerHTML,/×1\.15.*×2\.00/);
 e.close.onclick();
 e['guide-mode'].onchange({target:{value:'worldBoss'}});
 location.replace('#equipment/15051?set=south_sea');
 assert.match(e.detail.innerHTML,/value="worldBoss" selected.*傷害 \+13%.*16\.5%.*5 件.*傷害 \+11%/);
 assert.doesNotMatch(e.detail.innerHTML,/gear-trigger/);
});
