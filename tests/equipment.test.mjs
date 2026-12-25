import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {compile} from '../tools/build.mjs';
import createAtlas from '../site/atlas.js';
import model from '../site/equipment-model.js';
import HansGear from '../site/gear-bonus.js';
import HansDefense from '../site/forge-defense.js';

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
 assert.deepEqual(data,model.buildEquipment(world,gear.items,gear.frontier,JSON.parse(read('skills.json')).jobs,createAtlas(world).raidGearGuide));
 assert.equal(gear.source,world.source);
 assert.equal(gear.version,world.version);
 assert.equal(gear.verified,world.verified);
 assert.equal(data.items.length,918);
 assert.equal(data.items.filter(x=>x.icon).length,918);
 assert.equal(data.items.filter(x=>x.art).length,907);
 assert.equal(data.items.filter(x=>x.base).length,788);
 assert.equal(data.items.filter(x=>x.region||x.worldBoss).filter(x=>x.icon).length,54);
 assert.equal(new Set(data.items.map(x=>x.slot)).size,9);
 const paths=new Set();
 for(const x of data.items){
   if(x.icon){assert.match(x.icon,/^items\/[1-9]\d*(?:_v2)?\.png$/);paths.add(x.icon)}
   else assert.ok(x.region&&!x.art);
   if(x.art){assert.match(x.art,/^items\/[1-9]\d*(?:_v2)?_art\.png$/);paths.add(x.art)}
   if(x.base)for(const stat of ['atk','matk','def'])assert.ok(Number.isFinite(x.base[stat]));
 }
 const list=worker.match(/const itemPaths=`([\s\S]*?)`/)[1];
 assert.deepEqual(list.trim().split(/\s+/),[...paths].sort());
});

test('V0.31.3 世界王頭飾與外觀分開，兩個名稱均可反查，外觀不加入可鍛造裝備',()=>{
 const hat=data.items.find(x=>x.id===19295);
 assert.equal(world.gear[19295],'寶貝紅龍帽');
 assert.equal(hat.name,world.gear[19295]);
 assert.deepEqual(hat.appearance,{id:19104,name:'黃龍天翼'});
 assert.equal(data.items.find(x=>x.id===19104),undefined);
 const a=createAtlas(world);
 const boss=world.monsters.find(x=>x.id==='wb_lost_dragon');
 assert.match(a.detail('monsters',boss),/寶貝紅龍帽.*外觀「黃龍天翼」/);
 for(const q of ['寶貝紅龍帽','黃龍天翼']){
   assert.ok(a.find('monsters',{q}).some(m=>m.id===boss.id));
   assert.equal(model.createEquipmentIndex(data).find({q})[0].id,19295);
 }
 assert.match(launch('#equipment/19295').nodes.detail.innerHTML,/黃龍天翼.*19104.*寶貝紅龍帽/);
});

test('世界圖鑑的裝備候選連向裝備詳情，寵物蛋不混入裝備',()=>{
 const app=createAtlas(world);
 const target=new Set(data.items.map(x=>x.id));
 const raids=world.stages.filter(s=>s.mode==='遠征副本');
 const seen=new Set();
 const limited=new Set();
 const raidEquipment=new Set();
 for(const [kind,rows] of [['monsters',world.monsters],['stages',world.stages]]){
   for(const row of rows){
     const detail=app.detail(kind,row);
     // A shared monster initially previews the first raid in the stage list.
     const raid=raids.find(s=>kind==='stages'?s.id===row.id:
       [...s.monsters,...s.bosses,...s.intruders,...s.summons].includes(row.id));
     const ordinary=[],pool=[];
     for(const [,path] of detail.matchAll(/href="\.\/equipment\.html#equipment\/([^"]*)"/g)){
       const id=Number(path.split('?')[0]);
       assert.ok(target.has(id),row.id+' · '+path);
       if(path.includes('?')){
         assert.ok(raid,row.id+' · '+path);
         assert.equal(path,id+'?raid='+raid.id+'&amp;difficulty=normal',row.id);
         pool.push(id);
         raidEquipment.add(id);
         seen.add(id);
         continue;
       }
       assert.equal(path,String(id),row.id);
       if(row.id==='wb_lost_dragon'){
         assert.equal(data.items.find(x=>x.id===id).worldBoss,row.name);
         assert.ok(!row.gear.includes(id));
         limited.add(id);
         continue;
       }
       ordinary.push(id);
       seen.add(id);
     }
     assert.deepEqual(ordinary,kind==='monsters'?row.gear:[],row.id+' 一般裝備');
     assert.deepEqual(pool,raid?.gear||[],row.id+' 副本裝備池');
   }
 }
 assert.equal(seen.size,799);
 assert.equal(raidEquipment.size,299);
 assert.deepEqual([...limited],[19295]);
 for(const m of world.monsters)if(m.egg)assert.ok(!seen.has(Number(m.egg)));
});

function launch(hash,prior){
 const nodes={},events={};
 for(const match of html.matchAll(/\bid="([\w-]+)"/g)){
   nodes[match[1]]={value:'',focus(){},scrollIntoView(){},querySelectorAll:()=>[],setAttribute(k,v){this[k]=v}};
 }
 for(const id of ['prev','next','clear','star-tier','star-values','guide-mode','gear-grades','gear-set-mode','gear-perks'])nodes[id]={};
 for(const id of ['gear-raid-source','gear-raid-quality','gear-raid-preview','gear-raid-pools','gear-h5-rate','gear-h5-quick'])nodes[id]={};
 for(const id of ['chapter','slot','source','region','element']){
   const row=nodes[id];
   row.querySelector=()=>({setAttribute(){}});
   row.querySelectorAll=()=>row.boxes=Array.from(row.innerHTML.matchAll(/type="checkbox" value="([^"]+)"/g),
     ([,value])=>({value,checked:false}));
 }
 nodes['equipment-data'].textContent=embedded;
 // Replacing the caption's textContent in a browser would detach both
 // live spans. Model that behavior so the list cannot silently go blank.
 Object.defineProperty(nodes.tip,'textContent',{set(){
   delete nodes['gear-preview-note'];delete nodes['gear-count-note'];
 }});
 nodes['gear-filters'].hidden=/<div id="gear-filters" hidden>/.test(html);
 nodes['forge-data'].textContent=html.match(/id="forge-data">([\s\S]*?)<\/script>/)[1];
 for(let level=1;level<=10;level++)for(const key of ['rate','stones','kafra'])nodes['forge-'+level+'-'+key]={};
 nodes.panel.showModal=()=>{nodes.panel.open=true};
 nodes.panel.close=()=>{nodes.panel.open=false};
 const location={hash,replace(next){this.hash=next;events.hashchange()}};
 const ctx={URLSearchParams,location,history:{replaceState(_state,_title,next){location.hash=next}},
   document:{getElementById:id=>nodes[id]},window:{addEventListener(key,fn){events[key]=fn}}};
 if(prior!==undefined)ctx.window.HansApp={
   register(key,init){assert.equal(key,'equipment');init()},remember(){},
   saved(key){assert.equal(key,'equipment');return prior},
   persist(key,snapshot){assert.equal(key,'equipment');events.snapshot=()=>JSON.parse(JSON.stringify(snapshot()))}
 };
 runInNewContext(['search.js','gs.js','skill-model.js','gear-bonus.js','forge-defense.js','forge.js','equipment-model.js','equipment.js'].map(read).join('\n'),ctx);
 return {nodes,location,events};
}
test('遠征擲骰裝備依副本 T 與難度換算，每件普通基準符合現有試算',()=>{
 const {item,stage}=model.createEquipmentIndex(data);
 const raids=world.stages.filter(s=>s.mode==='遠征副本'),ids=new Set();
 const sim=HansGear.create({...gear,raidLevels:data.raidLevels,raidTiers:Object.fromEntries(data.items.map(x=>[x.id,raids.filter(s=>s.gear.includes(x.id)).map(s=>s.tier)]))});
 assert.deepEqual(data.raidLevels.map(d=>[d.id,d.gear,d.affix,d.first]),[
   ['normal',1,0,''],['nightmare',1.05,0.7,''],['hell1',1.07,1.1,'史詩'],['hell2',1.09,1.5,'史詩'],
   ['hell3',1.11,1.9,'史詩'],['hell4',1.13,2.3,'傳說'],['hell5',null,2.3,'傳說']
 ]);
 for(const s of raids){
   const pool=stage.get(s.id);
   assert.equal(pool.tier,s.tier);
   assert.equal(pool.boss,s.bosses[0]);
   assert.equal(pool.perTen,s.id==='raid_r8'?7.5:6);
   for(const id of s.gear){
     ids.add(id);
     const x=item.get(id);
     for(const quality of x.slot==='武器'?[0,1,2,3,4]:[0]){
       const row={id,tier:s.tier,quality,difficulty:'normal',raid:true};
       const base={...sim.compute([row]).entries[0].stats,...HansDefense.stats(x,row).stats};
       const previews=data.raidLevels.map(d=>model.raidEquipmentPreview(x,pool,d,quality));
       const lines=previews[0].stats;
       for(const key of ['atk','matk','def','str','agi','int','vit','dex','luk']){
         assert.equal(lines.find(a=>a.name===key.toUpperCase())?.value,base[key],id+' '+key);
       }
       assert.equal(previews[0].affix,null);
       for(const [i,p] of previews.entries()){
         if(i)assert.ok(p.affix.main>0&&p.affix.percent>0&&p.affix.hp>0);
         for(const [k,line] of p.stats.entries()){
           assert.equal(line.base,lines[k].value);
           if(i===6){assert.equal(line.value,null);continue}
           assert.ok(Number.isFinite(line.value)&&line.value>=(previews[i-1]?.stats[k].value??0));
         }
       }
       assert.deepEqual(previews[6].affix,previews[5].affix);
     }
   }
 }
 assert.equal(ids.size,299);
 const preview=(id,raid,i)=>model.raidEquipmentPreview(item.get(id),stage.get('raid_r'+raid),data.raidLevels[i]);
 assert.equal(preview(1401,1,1).stats[0].value,56); // T5 副本品級按第六階計，再乘惡夢倍率。
 assert.equal(preview(2501,1,4).stats[0].value,13.3);
 assert.deepEqual(preview(1104,2,5).stats[1],{name:'範圍',value:7.91,unit:'%',base:7});
 assert.deepEqual(preview(1401,1,1).affix,{main:4,percent:4.2,hp:21});
 assert.deepEqual(preview(2604,1,2).stats,[]);
 assert.equal(preview(2604,8,2),null);
 assert.equal(preview(1624,1,6),null);
});
test('裝備詳情切換七種難度與來源，連結、首件、詞綴、品質與返回清單同步',()=>{
 const {nodes:e,location,events}=launch('#equipment/1143?q=%231143&raid=raid_r8&difficulty=hell5&quality=0',{});
 const bar=e['stage-switch'],body=()=>e['gear-raid-preview'].innerHTML;
 const choose=id=>bar.onclick({target:{closest:()=>({dataset:{stageDifficulty:id}})}});
 assert.equal(bar.hidden,false);
 assert.equal(bar.innerHTML.match(/data-stage-difficulty=/g).length,7);
 assert.match(bar.innerHTML,/hell5"[^>]*aria-pressed="true"/);
 assert.match(e.detail.innerHTML,/封印神殿 · T10.*地獄 V.*整件倍率待確認.*別西卜.*首件保底傳說.*7\.5 件.*T11・地獄 V.*整件倍率待確認.*×2\.7/);
 assert.equal(events.snapshot().raidQuality,0);
 const viaStage=launch('#equipment/1143?raid=raid_r8&difficulty=hell3',events.snapshot());
 assert.match(viaStage.nodes.detail.innerHTML,/83 → .*92/);
 for(const d of data.raidLevels){
   choose(d.id);
   assert.ok(body().includes(d.id==='hell5'?'整件倍率待確認':'整件 ×'+d.gear));
   assert.doesNotMatch(body(),/NaN|null|undefined|×1\.25|地獄 V 掉 地獄 IV/);
   assert.ok(body().includes('首件保底'+(d.first||'待確認')));
   assert.equal(body().includes('T11・地獄 V'),d.id==='hell5');
   if(d.affix)assert.ok(body().includes('隨機 1 條 ×'+d.affix));
   else assert.match(body(),/難度詞綴 · 無/);
   assert.equal((e['gear-raid-pools'].innerHTML.match(new RegExp('difficulty='+d.id,'g'))||[]).length,5);
   assert.equal(location.hash,'#equipment/1143?q=%231143&raid=raid_r8&difficulty='+d.id+'&quality=0');
 }
 e['gear-raid-source'].onchange({target:{value:'raid_r4'}});
 assert.match(body(),/T8.*基礎 ×1.*>69<.*尼德霍格之巢 · 地獄 V.*尼德霍格之影.*6 件/);
 assert.match(e['gear-raid-pools'].innerHTML,/aria-current="true" href="\.\/atlas\.html#stages\/raid_r4\?difficulty=hell5"/);
 e['gear-raid-quality'].onchange({target:{value:'4'}});
 assert.match(body(),/基礎 ×1.*>82</);
 const saved=location.hash;
 choose('invalid');
 e['gear-raid-source'].onchange({target:{value:'raid_r3'}});
 e['gear-raid-quality'].onchange({target:{value:'20'}});
 assert.equal(location.hash,saved);
 assert.equal(e.return.href,'#equipment?q=%231143');
 const reopened=launch(saved,events.snapshot());
 assert.ok(reopened.nodes.detail.innerHTML.includes(body()));
 e.close.onclick();
 assert.equal(location.hash,e.return.href);
 location.replace('#equipment/1624?raid=raid_r8&difficulty=hell5');
 assert.ok(bar.hidden);
 assert.doesNotMatch(e.detail.innerHTML,/gear-raid|難度詞綴/);
 location.replace('#equipment/2604?raid=raid_r8&difficulty=bad');
 assert.match(e.detail.innerHTML,/獸人的記憶 · T5.*基礎數值待確認.*難度詞綴 · 無/);
 assert.doesNotMatch(e.detail.innerHTML,/gear-raid-source/);
 // Accessory quality now changes the GS grade term even without base DEF.
 assert.match(e.detail.innerHTML,/gear-raid-quality/);
 e['gear-raid-quality'].onchange({target:{value:'4'}});
 assert.match(body(),/單件 GS 推估 · 普通 · T5 · 傳說.*近戰 GS<\/span><strong>36</);
});
test('七階效益以相鄰的實際數值相減，百分比用百分點，地獄 V 特殊轉換不混入常規掉落',()=>{
 const {item,stage}=model.createEquipmentIndex(data);
 const gains=(id,raid,q=0)=>model.raidEquipmentProgression(item.get(id),stage.get(raid),data.raidLevels,q);
 const rows=gains(1104,'raid_r2');
 assert.deepEqual(rows.map(r=>r.increase),[0,5,7,9,11,13,null]);
 assert.deepEqual(rows.map(r=>r.stats[0].value),[57,60,61,62,63,64,null]);
 assert.deepEqual(rows.map(r=>r.stats[0].change),[null,3,1,1,1,1,null]);
 assert.deepEqual(rows.map(r=>r.stats[1].change),[null,.35,.14,.14,.14,.14,null]);
 assert.deepEqual(rows.map(r=>r.affix?.percent),[undefined,4.9,7.7,10.5,13.3,16.1,16.1]);
 assert.deepEqual(gains(2604,'raid_r1').map(r=>r.stats.length),Array(7).fill(0));
 assert.deepEqual(gains(2604,'raid_r8'),Array(7).fill(null));
 assert.equal(gains(1143,'raid_r8')[6].stats[0].value,null);
 assert.equal(gains(1143,'raid_r4',4)[6].stats[0].change,null);
 const {nodes:e}=launch('#equipment/1104?raid=raid_r2&difficulty=hell5&quality=0',{});
 const chart=html=>html.match(/<details class="gear-raid-gains">([\s\S]*?)<\/details>/)[1];
 const table=chart(e.detail.innerHTML);
 assert.equal((table.match(/<th scope="row">/g)||[]).length,7);
 assert.match(table,/整件增幅待確認.*7\.49%.*\+0\.14 點/);
 assert.match(table,/aria-current="true"><th scope="row">地獄 V.*特殊 T11.*×2\.7.*整件倍率與取得率待確認/);
 assert.match(e.detail.innerHTML,/地獄套裝 T10/);
 assert.doesNotMatch(e.detail.innerHTML,/NaN|null|undefined|×1\.25|地獄 V 掉 地獄 IV|較地獄 IV · ATK 持平/);
 e['stage-switch'].onclick({target:{closest:()=>({dataset:{stageDifficulty:'nightmare'}})}});
 assert.match(chart(e['gear-raid-preview'].innerHTML),/較普通 · ATK \+3.*aria-current="true"><th scope="row">惡夢/);
});
test('地獄 V 套裝能依來源與套別查找，顯示累計效果、混搭、限制與出處',()=>{
 const {nodes:e,location}=launch('#equipment?source=地獄套裝',{});
 assert.match(e.count.textContent,/共 18 件/);
 assert.match(e.results.innerHTML,/T10 固有.*地獄 V 首領掉落或 3 換 1/);
 assert.match(e.set.innerHTML,/赤焰煉獄.*墮天深淵.*黑龍冥騎/);
 location.replace('#equipment?set=hell_crimson');
 assert.match(e.count.textContent,/共 6 件/);
 location.replace('#equipment/5227?set=hell_crimson');
 const html=e.detail.innerHTML;
 assert.match(html,/業火小惡魔帽.*T10 固有.*減傷 \+10%.*最大 HP \+50/);
 assert.match(html,/2 件.*4 件.*6 件.*傷害 <b>\+18%.*對王與菁英傷害 <b>\+30%/);
 assert.match(html,/赤焰煉獄 4 件 ＋ 黑龍冥騎 2 件.*最大 HP <b>\+10%.*減傷 <b>\+5%/);
 assert.match(html,/3 換 1.*品質取三件最低.*打孔.*未插卡/);
 assert.match(html,/monsters\/orc_hero\?raid=raid_r1&amp;difficulty=hell5/);
 assert.equal((html.match(/atlas\.html#stages\/raid_r\d\?difficulty=hell5/g)||[]).length,8);
 assert.match(html,/#equipment\/15008\?set=hell_crimson/);
 assert.doesNotMatch(html,/來源待確認|擲骰裝備|無際套裝|NaN|null|undefined/);
 assert.equal(e['stage-switch'].hidden,true);
 e['gear-set-mode'].onchange({target:{value:'worldBoss'}});
 assert.match(e['gear-perks'].innerHTML,/6 件.*傷害 <b>\+9%.*對王與菁英傷害 <b>\+15%.*STR <b>\+5/);
 assert.equal(e.return.href,'#equipment?set=hell_crimson');
 e['forge-import'].onclick();
 for(const side of ['a','b']){
   assert.equal(e['forge-'+side+'-tier'].value,'10');
   assert.equal(e['forge-'+side+'-tier'].disabled,true);
   assert.equal(e['forge-'+side+'-lap'].disabled,true);
 }
 assert.match(e['forge-rule'].textContent,/地獄套裝限 T10/);
});
test('裝備圖鑑重開後保留檢視、模式及固有加成等級，捨棄超界資料',()=>{
 const {nodes:e,location,events}=launch('#equipment/1729',{});
 e['star-tier'].value='10';e['star-tier'].onchange();
 e.close.onclick();
 assert.equal(e['gear-view']['aria-pressed'],'false');e['gear-view'].onclick();
 e['guide-mode'].onchange({target:{value:'worldBoss'}});
 const restarted=launch(location.hash,events.snapshot());
 assert.equal(restarted.nodes['gear-view']['aria-pressed'],'true');
 assert.match(restarted.nodes.results.innerHTML,/data-gear/);
 assert.match(restarted.nodes.guide.innerHTML,/value="worldBoss" selected/);
 restarted.location.replace('#equipment/1729');
 assert.equal(restarted.nodes['star-tier'].value,'10');
 assert.match(restarted.nodes['star-values'].textContent,/30%.*INT \+10/);
 const bad=launch('#equipment/1729',{mode:'bad',pictures:'false',tier:{id:1729,value:13}});
 assert.equal(bad.nodes.pictures,undefined);
 assert.match(bad.nodes.guide.innerHTML,/value="normal" selected/);
 assert.equal(bad.events.snapshot().tier,undefined);
});
test('裝備清單和格狀在同頁切換版本，詳情沿用基準，回到清單保留搜尋和頁碼',()=>{
 const {nodes:e,location,events}=launch('#equipment?q=%231119',{});
 const select=e['gear-preview'];
 assert.equal(select.value,'10');
 assert.match(e.results.innerHTML,/日本刀.*T10.*★ STR \+10.*★ 最大 HP \+50/);
 e['ranking-tab'].onclick();
 assert.match(e['gear-count-note'].textContent,/可排名/);
 e['gear-list-tab'].onclick();
 assert.match(e['gear-preview-note'].textContent,/未精煉/);
 select.value='8';select.onchange();
 assert.equal(location.hash,'#equipment?q=%231119&preview=8');
 assert.match(e.results.innerHTML,/日本刀.*T8.*★ STR \+8.*★ 最大 HP \+40/);
 assert.match(e.results.innerHTML,/圖鑑基礎 ATK 130/);
 e['gear-view'].onclick();
 assert.match(e.results.innerHTML,/★ STR \+8.*★ 最大 HP \+40/);
 const back=location.hash;
 location.replace(e.results.innerHTML.match(/href="([^"]+)"/)[1]);
 assert.equal(e['star-tier'].value,'8');
 assert.equal(e['star-values'].textContent,'STR +8、最大 HP +40');
 assert.match(e.detail.innerHTML,/普通裝試算 · T8/);
 e['star-tier'].value='7';e['star-tier'].onchange();
 e.close.onclick();
 assert.equal(location.hash,back);
 const reopened=launch(back,events.snapshot());
 assert.equal(reopened.nodes['gear-preview'].value,'8');
 assert.match(reopened.nodes.results.innerHTML,/★ STR \+8/);
 select.value='10';select.onchange();
 location.replace(e.results.innerHTML.match(/href="([^"]+)"/)[1]);
 assert.equal(e['star-tier'].value,'10');
 location.replace('#equipment?page=2&preview=9');
 select.value='6';select.onchange();
 assert.match(e.count.textContent,/25–48 件/);
 assert.match(location.hash,/preview=6&page=2/);
 e.search.onreset({preventDefault(){}});
 assert.equal(select.value,'10');
 assert.equal(location.hash,'#equipment');
});
test('實際掉落依裝備 ID 逐件核對來源，保留跳號，排除無掉落關卡與錯誤副本聯集',()=>{
 const {drops,item}=model.createEquipmentIndex(data);
 const all=data.items.map(x=>drops(x));
 assert.equal(all.filter(r=>r.tiers.length).length,841);
 assert.equal(all.filter(r=>r.routes.some(p=>p.mob||p.raid)).length,799);
 assert.equal(all.filter(r=>r.raidTop).length,299);
 for(const [i,r] of all.entries()){
   const x=data.items[i];
   for(const p of r.routes){
     if(p.raid){
       assert.ok(x.direct.includes(p.stage.id));
       assert.equal(p.tier,p.stage.tier);
     }else if(p.mob){
       assert.ok(x.monsters.includes(p.mob.id));
       assert.ok(p.mob.stages.includes(p.stage.id));
       assert.ok(p.stage.tiers.includes(p.tier));
     }else assert.ok(x.set||x.hellSet);
   }
   if(r.best)assert.ok(Number.isFinite(r.best.scale));
   const v=drops(x,{dropD:'hell5'});
   assert.equal(v.best,null);
   assert.equal(v.unknown,!!x.hellSet||!!r.raidTop);
 }
 const blade=item.get(1105);
 assert.equal(model.equipmentTierText(drops(blade).tiers),'T1、T4～T8');
 for(const f of [{dropT:'2'},{chapter:'0'},{dropD:'normal'},{source:'遠征副本'}])
   assert.deepEqual(drops(blade,f).routes,[]);
 assert.equal(drops(item.get(1104)).best.tier,8);
 assert.equal(drops(item.get(1104),{source:'遠征副本'}).best.tier,6);
 assert.deepEqual(drops(item.get(19295)).tiers,[]);
});
test('清單預設實際掉落，切換階級與副本難度時，詳情採符合該條件的裝備池',()=>{
 const {nodes:e,location}=launch('#equipment?q=%231143');
 assert.equal(e['gear-drops']['aria-pressed'],'true');
 assert.equal(e['gear-version'].hidden,true);
 assert.match(e.results.innerHTML,/T6～T10.*已知最高 · T10 地獄 IV.*STR \+12.*地獄 V 整件倍率待確認.*擲骰 · 死者之國/);
 location.replace('#equipment/1143?q=%231143');
 assert.match(e.detail.innerHTML,/擲骰裝備 · T10 · 地獄 IV/);
 e.close.onclick();
 const change=(id,value)=>{e[id].value=value;e[id].onchange()};
 change('gear-tier','8');change('gear-diff','hell4');
 assert.match(e.results.innerHTML,/T8～T10.*所選階級 · T8 地獄 IV.*STR \+10.*尼德霍格之巢 等 2 個副本/);
 location.replace(e.results.innerHTML.match(/href="([^"]+)"/)[1]);
 assert.match(e.detail.innerHTML,/擲骰裝備 · T8 · 地獄 IV/);
 e.close.onclick();
 change('gear-diff','hell5');
 assert.match(e.results.innerHTML,/T8 地獄 V.*地獄 V 整件倍率待確認/);
 assert.match(e.results.innerHTML,/基礎 ×1.*★ STR \+9/);
 e['gear-free'].onclick();
 change('gear-preview','6');change('gear-refine','5');change('gear-stars','2');
 assert.equal(location.hash,'#equipment?q=%231143&preview=6&trialR=5&trialS=2');
 assert.match(e.results.innerHTML,/T6 試算.*STR \+8.*試算 ATK 69/);
 const reopened=launch(location.hash).nodes;
 assert.equal(reopened.results.innerHTML,e.results.innerHTML);
 change('gear-sim-level','hell5');
 assert.match(e.results.innerHTML,/★ STR \+9.*基礎 ×1.*試算 ATK 76/);
 e['gear-drops'].onclick();
 assert.equal(location.hash,'#equipment?q=%231143&dropT=8&dropD=hell5');
 location.replace('#equipment?dropT=unknown');
 assert.match(e.count.textContent,/共 77 件/);
 assert.doesNotMatch(e.results.innerHTML,/已知最高/);
});
test('同名裝備依能力分列，跨裝備連結不誤套另一件的階級',()=>{
 const {nodes:e,location}=launch('#equipment?q=虎爪拳套');
 assert.match(e.results.innerHTML,/#1801.*暴擊率 \+8%.*#1802.*急速 \+10%/);
 e['gear-stat'].value='急速';e['gear-stat'].onchange();
 assert.doesNotMatch(e.results.innerHTML,/#1801/);
 assert.match(e.results.innerHTML,/#1802/);
 location.replace('#equipment/1801?dropT=10');
 assert.match(e.detail.innerHTML,/T3～T8.*暴擊率 \+8%/);
});
test('特殊 T10 採鍛造的假設，普通版、遠征來源與地獄 V 裝備分開處理',()=>{
 const {nodes:e,location}=launch('#equipment?q=%231136&preview=99');
 assert.equal(e['gear-preview'].value,'10');
 assert.match(e.results.innerHTML,/烈陽之劍.*★ 中毒、燃燒與流血傷害 \+30%.*★ STR \+10/);
 for(const [version,label] of [[11,'第五章'],[12,'無際']]){
   location.replace('#equipment/1136?q=%231136&preview='+version);
   assert.ok(e.results.innerHTML.includes('T10・'+label+' 試算'));
   assert.match(e.results.innerHTML,/傷害 \+35\.64%.*★ STR \+12/);
   assert.equal(e['star-values'].textContent,'中毒、燃燒與流血傷害 +35.64%、STR +12');
   assert.match(e['gear-preview-note'].textContent,/階級 11.*×1\.08/);
 }
 location.replace('#equipment?q=%231110&preview=8');
 assert.match(e.results.innerHTML,/固有加成待確認/);
 assert.doesNotMatch(e.results.innerHTML,/STR \+/);
 location.replace('#equipment?group=hell&preview=8');
 assert.equal((e.results.innerHTML.match(/T10 固有基準/g)||[]).length,18);
 assert.match(e.results.innerHTML,/業火小惡魔帽.*減傷 \+10%.*最大 HP \+50.*地獄 V 整件倍率待確認/);
 location.replace('#equipment/1143?preview=9');
 assert.match(e.detail.innerHTML,/擲骰裝備 · T9/);
 location.replace('#equipment/1143?preview=9&raid=raid_r4&difficulty=hell5');
 assert.match(e.detail.innerHTML,/擲骰裝備 · T8.*整件倍率待確認/);
 e.close.onclick();
 assert.equal(location.hash,'#equipment?preview=9');
 e['ranking-tab'].onclick();
 assert.equal(e['gear-version'].hidden,true);
 e['gear-list-tab'].onclick();
 assert.equal(e['gear-version'].hidden,false);
 assert.equal(e['gear-preview'].value,'9');
});
test('裝備職業篩選與配裝試算在全部職業及 918 件裝備上一致',()=>{
 const ix=model.createEquipmentIndex(data),fitting=HansGear.create(gear);
 assert.equal(data.jobs.length,40);
 const matching=new Map(data.items.map(x=>[x.id,new Set()]));
 for(const {id} of data.jobs){
   const expected=new Set(fitting.slots.flatMap(slot=>fitting.options(slot,id).map(x=>x.id)));
   const actual=ix.find({job:id});
   assert.deepEqual(new Set(actual.map(x=>x.id)),expected,id);
   for(const x of actual)matching.get(x.id).add(id);
 }
 assert.deepEqual([...matching.get(1624)],['mage','acolyte','super_novice','wizard','sage','priest','monk',
   'soul_linker','arch_bishop','sorcerer','soul_reaper','sura','warlock']);
 assert.equal(matching.get(1616).has('arch_bishop'),false);
 assert.equal(matching.get(1616).has('warlock'),true);
 assert.equal(matching.get(2277).has('ranger'),false);
 assert.equal(ix.find({job:'unknown'}).length,918);
});

test('裝備詳情簡列遊戲登錄職業，沒有職業限制時顯示全職業',()=>{
 const ix=model.createEquipmentIndex(data);
 const names=id=>ix.listedJobsFor(ix.item.get(id));
 assert.deepEqual(names(1624),['魔法師','服事']);
 assert.deepEqual(names(1602),['服事','魔法師']);
 assert.deepEqual(names(1616),['魔法師']);
 assert.deepEqual(names(1550),['賢者','祭司']);
 assert.deepEqual(names(2406),['劍士','弓箭手','盜賊','商人','跆拳少年','神槍手']);
 assert.deepEqual(names(2101),['全職業']);
 assert.deepEqual(names(2109),['全職業']);
 const all=data.items.filter(x=>names(x.id)[0]==='全職業');
 assert.equal(all.length,412);
 assert.ok(all.every(x=>data.jobs.every(j=>HansGear.canEquip(x,j.id))));
 const {nodes:e,location}=launch('#equipment/1624');
 assert.match(e.detail.innerHTML,/class="gear-heading".*里奇的骷髏魔杖.*class="gear-jobs"[^>]*>魔法師, 服事<\/span><\/div><\/div>.*固有加成/s);
 assert.doesNotMatch(e.detail.innerHTML,/13 職|超級初學者|大主教|咒術士|一轉|二轉|三轉/);
 location.replace('#equipment/2101');
 assert.match(e.detail.innerHTML,/class="gear-jobs"[^>]*>全職業<\/span>/);
});

test('裝備篩選可收合、保留轉職繼承且不改變裝備職業標示，重設清除舊條件',()=>{
 const {nodes:e,location}=launch('#equipment?page=2');
 const toggle=e['gear-filter-toggle'];
 assert.equal((e.job.innerHTML.match(/<option /g)||[]).length,41);
 toggle.onclick();
 assert.equal(toggle['aria-expanded'],'true');
 e.slot.boxes.find(b=>b.value==='武器').checked=true;e.slot.onchange();
 assert.match(e['gear-show-results'].textContent,/499 件/);
 assert.match(e['gear-applied'].innerHTML,/data-gear-filter="slot" data-value="武器"/);
 e.job.value='arch_bishop';e.job.onchange();
 e.q.value='#1624';e.q.oninput();
 assert.match(e['gear-show-results'].textContent,/（1 件）/);
 e['gear-show-results'].onclick();
 assert.equal(toggle['aria-expanded'],'false');
 assert.match(location.hash,/job=arch_bishop/);
 assert.doesNotMatch(location.hash,/page=2/);
 const back=location.hash;
 location.replace(e.results.innerHTML.match(/href="([^"]+)"/)[1]);
 assert.match(e.detail.innerHTML,/里奇的骷髏魔杖.*class="gear-jobs"[^>]*>魔法師, 服事<\/span>/s);
 assert.doesNotMatch(e.detail.innerHTML,/大主教/);
 e.close.onclick();
 assert.equal(location.hash,back);
 e.job.value='swordsman';e.job.onchange();
 assert.match(e.count.textContent,/找不到/);
 e.clear.onclick();
 assert.equal(e.job.value,'');
 assert.ok(e['gear-applied'].hidden);
 assert.match(e.count.textContent,/共 918 件/);
});

test('裝備頁依來源換頁與搜尋，關閉詳情後保留條件，重設恢復全部裝備',()=>{
 const {nodes:e,location}=launch('#equipment?source=遠征副本');
 assert.match(e.count.textContent,/1–24 件，共 317 件/);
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
 assert.match(e.results.innerHTML,/data-gear/);
 e.q.value='找不到的裝備';e.q.oninput();
 assert.match(e.results.innerHTML,/清除篩選/);
 e.clear.onclick();
 assert.match(e.count.textContent,/共 918 件/);
 assert.match(e.results.innerHTML,/基礎能力待確認/);
});

test('裝備詳情列出章節、區域與對應關卡，區分副本裝備池、怪物出沒和不掉落地點',()=>{
 const {nodes:e,location}=launch('#equipment/1624');
 const detail=()=>e.detail.innerHTML;
 assert.match(detail(),/掉落區域.*第三章.*吉芬尼亞.*封印幽暗夢魘.*#stages\/c3_gefenia.*達納托斯之塔.*塔納托斯的苦惱/s);
 assert.match(detail(),/第四章.*齊爾的工廠.*康斯坦特.*#stages\/c4h3_kiel.*>英雄改\+2<.*每日王 · 輪替候選/s);
 assert.match(detail(),/第五章.*螞蟻地獄.*蟻卵.*無際篇章.*馬來亞.*巨鱷.*#stages\/bd1_ma_buwaya/s);
 assert.equal((detail().match(/#stages\//g)||[]).length,13);
 location.replace('#equipment/2604');
 assert.match(detail(),/遠征副本裝備池.*#stages\/raid_r1.*第一章.*副本怪物出沒地點.*#stages\/raid_r8.*個人副本/s);
 assert.doesNotMatch(detail().split('副本怪物出沒地點')[0],/raid_r8|封印神殿/);
 location.replace('#equipment/1104');
 assert.match(detail(),/第一章.*艾爾貝塔海岸.*邪骸海盜.*不掉落裝備的關卡.*失事輪（劇情）.*無限之塔/s);
 assert.doesNotMatch(detail(),/第零章|第0章|undefined/);
 location.replace('#equipment/15390');
 assert.match(detail(),/掉落區域.*無際篇章.*風暴沼澤.*部位隨機.*#stages\/bd1_marsh_f1/s);
 location.replace('#equipment/1107');
 assert.match(detail(),/取得來源.*來源待確認/s);
 assert.doesNotMatch(detail(),/drop-routes|#stages\//);
});

test('清單來源只摘要勾選的怪物與直接副本，詳情保留全部候選',()=>{
 const {nodes:e,location}=launch('#equipment?q=%231111&source=一般怪物');
 const source=()=>e.results.innerHTML.match(/<div class="gear-source">([^<]*)<\/div>/)?.[1];
 assert.equal(source(),'食屍鬼 等 5 種怪物');
 location.replace('#equipment?q=%231158&source=BOSS');
 assert.equal(source(),'貝思波 等 7 種怪物');
 location.replace(e.results.innerHTML.match(/href="([^"]+)"/)[1]);
 assert.match(e.detail.innerHTML,/驚駭森靈之巢.*幽靈劍士.*貝思波/s);
 assert.doesNotMatch(e.detail.innerHTML,/同名裝備/);
 e.close.onclick();
 assert.equal(source(),'貝思波 等 7 種怪物');
 location.replace('#equipment?q=%231158&source=BOSS,遠征副本');
 assert.equal(source(),'貝思波 等 7 種怪物 · 驚駭森靈之巢 等 2 個副本');
 location.replace('#equipment?q=%231104&source=遠征副本');
 assert.equal(source(),'章魚洞穴');
 location.replace('#equipment?q=%231104');
 assert.equal(source(),'邪骸海盜 · 章魚洞穴');
});

test('裝備 ID 與篩選後的跨頁序位分開，同名裝備可從詳情互相切換並保留查詢',()=>{
 const {nodes:e,location}=launch('#equipment');
 const positions=()=>[...e.results.innerHTML.matchAll(/class="gear-index" aria-label="第 (\d+) 件">(\d+)<\/span>/g)]
   .map(([,label,n])=>{assert.equal(label,n);return +n});
 assert.deepEqual(positions(),Array.from({length:24},(_,i)=>i+1));
 e.next.onclick();
 assert.deepEqual(positions(),Array.from({length:24},(_,i)=>i+25));
 e.q.value='#1104';e.q.oninput();
 assert.deepEqual(positions(),[1]);
 assert.match(e.results.innerHTML,/裝備 ID #1104.*圓月刀 <span class="gear-same">同名<\/span>/);
 assert.doesNotMatch(e.results.innerHTML,/裝備 ID #1105/);
 const back=location.hash;
 location.replace(e.results.innerHTML.match(/href="([^"]+)"/)[1]);
 assert.match(e.detail.innerHTML,/裝備 ID #1104.*同名裝備.*裝備 ID #1105/);
 const other=e.detail.innerHTML.match(/href="(#equipment\/1105[^"]*)"/)[1];
 assert.equal(other,'#equipment/1105?q=%231104');
 location.replace(other);
 assert.match(e.detail.innerHTML,/裝備 ID #1105.*同名裝備.*裝備 ID #1104/);
 e.close.onclick();
 assert.equal(location.hash,back);
 assert.deepEqual(positions(),[1]);
});

test('無際裝備說明區分鍛造等級、主副手與轉換器',()=>{
 const {nodes:e}=launch('#equipment/1534');
 const {maxLevel,maxBonus,exchange}=data.frontier.forge;
 assert.deepEqual([maxLevel,maxBonus,exchange],[10,60,3]);
 for(const content of [e.guide.innerHTML,e.detail.innerHTML]){
   assert.match(content,/主手鍛造 \+10.*基礎增傷 \+60%.*105%.*同屬雙刀.*120%.*異屬雙刀待確認.*指定法術.*1\.75/);
   assert.match(content,/失敗只消耗材料.*不降級.*不損壞.*移除鍛造屬性.*材料不退/);
   assert.doesNotMatch(content,/成功率 100%|每次消耗 1 顆/);
 }
 assert.match(e.guide.innerHTML,/無屬性.*0 點.*聖、暗、念.*兩種屬性石.*聖用水與風.*暗用火與地.*念用風與地.*\+1～\+10/);
 assert.match(e.guide.innerHTML,/3 顆可換 1 顆.*不能含目標屬性.*六種屬性材料目前沒有消耗用途/);
});

test('四種屬性石與六種屬性材料可反查來源，未計入 918 件裝備',()=>{
 const {nodes:e}=launch('#equipment');
 const {findMaterials}=model.createEquipmentIndex(data);
 const entries=data.frontier.forge.materials;
 assert.equal(entries.length,10);
 assert.equal(new Set(entries.map(x=>x.id)).size,10);
 assert.equal(entries.filter(x=>x.type.startsWith('屬性石')).length,4);
 for(const x of entries){
   assert.ok(world.frontier.zones[x.region].drops.includes(x.name));
   assert.ok(e.guide.innerHTML.includes(x.name));
   assert.deepEqual(findMaterials('#'+x.id),[x]);
   assert.ok(!data.items.some(item=>item.id===x.id));
 }
 e.q.value='火焰之心';e.q.oninput();
 assert.match(e.results.innerHTML,/符合關鍵字的背包材料.*#stages\?chapter=6&amp;type=.*熔岩谷.*火焰之心.*#994.*屬性石（火屬性）/);
 e.q.value='#7306';e.q.oninput();
 assert.match(e.results.innerHTML,/幽冥幻境.*靈魂的碎片.*屬性材料（念屬性）/);
 e.clear.onclick();
 assert.match(e.count.textContent,/共 918 件/);
});

const edit=(e,key,value)=>{
 const n=e['forge-'+key];n.value=String(value);(n.oninput||n.onchange)();
};
test('鍛造模擬分開切換兩側難度，支援複製、存檔、換裝還原及取消不相容的副本階級',()=>{
 const {nodes:e,events}=launch('#equipment?simulate=1',{forge:{id:2109,before:{tier:6},after:{tier:10}}});
 assert.equal(e['forge-a-difficulty'].hidden,false);
 assert.match(e['forge-b-difficulty'].innerHTML,/非副本.*普通.*惡夢.*地獄 I.*地獄 IV.*地獄 V/);
 edit(e,'a-difficulty','hell1');edit(e,'b-difficulty','hell4');
 assert.equal(e['forge-a-tier'].value,'8');
 assert.match(e['forge-output'].innerHTML,/地獄 I.*地獄 IV.*×1.07.*×1.13.*×1.1.*×2.3/);
 e['forge-copy'].onclick();
 assert.equal(e['forge-b-difficulty'].value,'hell1');
 edit(e,'b-difficulty','hell5');
 assert.match(e['forge-output'].innerHTML,/基礎 ×1.*INT.*rate-estimate">9<.*目標欄追平目前/);
 edit(e,'item',1104);
 const restored=launch('#equipment?simulate=1',events.snapshot()).nodes;
 edit(restored,'item',2109);
 assert.equal(restored['forge-a-difficulty'].value,'hell1');
 assert.equal(restored['forge-b-difficulty'].value,'hell5');
 edit(restored,'b-tier',7);
 assert.equal(restored['forge-b-difficulty'].value,'');
 assert.equal(restored['forge-a-difficulty'].value,'hell1');
});

test('副本裝備詳情帶入鍛造目標包含難度與品質，保留目前欄',()=>{
 const {nodes:e,events}=launch('#equipment/2109?raid=raid_r8&difficulty=hell4&quality=3',{});
 e['forge-import'].onclick();
 const {before,after}=events.snapshot().forge;
 assert.equal(before.difficulty,undefined);
 assert.equal(after.difficulty,'hell4');
 assert.equal(after.tier,10);
 assert.equal(after.quality,3);
 assert.equal(after.lap,0);
});

test('裝備詳情的地獄 V 手填倍率送到鍛造並還原，目標可直接切無際',()=>{
 const {nodes:e,events}=launch('#equipment/2109?raid=raid_r8&difficulty=hell5&quality=4',{});
 e['gear-h5-rate'].value='1.6';e['gear-h5-rate'].onchange();
 assert.match(e['gear-raid-preview'].innerHTML,/手填試算.*整件 ×1.6.*INT.*18.*難度詞綴.*×2.3/);
 e['forge-import'].onclick();
 assert.equal(events.snapshot().forge.after.hellMultiplier,1.6);
 const restored=launch('#equipment?simulate=1',events.snapshot()).nodes;
 assert.match(restored['forge-output'].innerHTML,/手填 ×1.6.*INT.*18/);
 restored['forge-bound'].onclick();
 assert.equal(restored['forge-b-tier'].value,'12');
 assert.equal(restored['forge-b-difficulty'].value,'');
 assert.equal(restored['forge-b-hellMultiplier'].value,'');
 assert.equal(restored['forge-b-lap'].value,'1');
 edit(restored,'b-refine',0);edit(restored,'b-star',0);edit(restored,'b-lap',6);
 assert.match(restored['forge-output'].innerHTML,/假設值.*INT.*24/);
});

test('無際三個版本各六階對照職業裝備，表格可填實值，與副本互斥',()=>{
 const gear=HansGear.create(data);
 const {nodes:e,location}=launch('#equipment?power=1&part=盾牌&stat=INT&bdTier=12&bdLap=6',{});
 assert.match(e['compare-rows'].innerHTML,/T10・無際 第6階.*參考/);
 assert.match(e['compare-note'].textContent,/查無相符無際裝/);
 e['compare-bound'].value='78';e['compare-bound'].oninput();
 assert.match(e['compare-winner'].textContent,/無際.*78/);
 assert.match(location.hash,/bound=78/);
 for(const bdTier of [9,10,12])for(let bdLap=1;bdLap<=6;bdLap++){
   const before={id:2109,tier:bdTier,refine:8,star:10,lap:bdLap};
   const cfg={bdTier,bdLap,refine:8,stars:10,part:'盾牌',stat:'INT'};
   const row=model.equipmentCompare.compare(data,cfg).rows.at(-1);
   const expected=gear.compute([before]).stats.int;
   assert.equal(row.estimate,expected);
   const view=model.gearTrial(data.items.find(x=>x.id===2109),{version:bdTier,lap:bdLap,stars:10,refine:8,frontier:data.frontier});
   assert.ok(view.lines.includes('INT +'+expected));
 }
 const free=launch('#equipment?q=%232109&preview=9&trialL=6').nodes;
 assert.match(free.results.innerHTML,/無際第 6 階.*INT \+18/);
 free['gear-sim-level'].value='hell4';free['gear-sim-level'].onchange();
 assert.equal(free['gear-trial-lap'].value,'0');
 assert.equal(free['gear-trial-lap'].disabled,true);
});

test('謊言紀錄本 #2109 的副本 T10 不帶無際階級或周目，舊存檔保留精煉與升星',()=>{
 const {nodes:e,events}=launch('#equipment?simulate=1',{forge:{id:2109,before:{tier:1},after:{tier:12,quality:4,refine:10,star:10,lap:6}}});
 const output=()=>e['forge-output'].innerHTML;
 assert.match(e['forge-provenance'].textContent,/無際來源待確認.*T6～T10/);
 assert.match(e['forge-rule'].textContent,/死者之國、封印神殿/);
 assert.equal(e['forge-a-tier'].value,'6');
 assert.equal(e['forge-b-tier'].value,'10');
 for(const side of ['a','b']){
   assert.doesNotMatch(e['forge-'+side+'-tier'].innerHTML,/無際|第五章/);
   assert.equal(e['forge-'+side+'-lap'].disabled,true);
 }
 assert.equal(events.snapshot().forge.after.lap,0);
 assert.match(output(),/INT.*<td>28<\/td>.*防禦 DEF.*<td>83\.1<\/td>/);
 assert.doesNotMatch(output(),/第 6 周目/);
 e['forge-free'].checked=true;e['forge-free'].onchange();
 edit(e,'b-tier',12);edit(e,'b-lap',6);
 assert.match(output(),/假設值.*<td class="rate-estimate">66<\/td>.*<td class="rate-estimate">197\.4<\/td>/);
 edit(e,'item',2129);
 assert.equal(e['forge-free'].checked,false);
 assert.match(e['forge-b-tier'].innerHTML,/T10・無際（候選）/);
 edit(e,'b-tier',9);
 assert.equal(e['forge-b-lap'].disabled,true);
 edit(e,'b-tier',12);edit(e,'b-lap',6);
 assert.equal(e['forge-b-lap'].disabled,false);
 assert.match(output(),/強化版待確認/);
 edit(e,'item',15051);
 assert.match(e['forge-provenance'].textContent,/無際套裝/);
 assert.match(e['forge-b-tier'].innerHTML,/T10・無際<\/option>/);
 edit(e,'item',2109);
 assert.equal(e['forge-free'].checked,true);
 assert.match(output(),/假設值/);
 e['forge-free'].checked=false;e['forge-free'].onchange();
 assert.equal(e['forge-b-tier'].value,'10');
 assert.equal(e['forge-b-lap'].disabled,true);
 assert.doesNotMatch(output(),/假設值|第 6 周目/);
 const restored=launch('#equipment?simulate=1',events.snapshot()).nodes;
 assert.equal(restored['forge-b-tier'].value,'10');
 assert.equal(restored['forge-b-lap'].value,'0');
});

test('無際候選依每件裝備的完整來源，與副本難度或清單篩選無關',()=>{
 const index=model.createEquipmentIndex(data);
 let sets=0,candidates=0;
 for(const x of data.items){
   const a=index.availability(x);
   assert.deepEqual(a.tiers,index.drops(x).tiers);
   const hasRoute=index.drops(x,{chapter:'6',dropT:'10'}).routes.length>0;
   assert.equal(a.special,hasRoute,x.name);
   assert.equal(a.choices.some(([tier])=>tier===12),hasRoute,x.name);
   if(a.registered)sets++;else if(a.special)candidates++;
 }
 assert.deepEqual([sets,candidates],[24,252]);
 const {nodes:e}=launch('#equipment/2109?preview=12');
 assert.match(e.detail.innerHTML,/無際來源待確認/);
 assert.match(e.detail.innerHTML,/假設值，未查到無際掉落/);
});
test('918 件裝備都能帶入模擬，武器、其他裝備、初始裝備依適用條件顯示',()=>{
 const {nodes:e}=launch('#equipment?simulate=1',{});
 const ids=Array.from(e['forge-item'].innerHTML.matchAll(/<option value="(\d+)"/g),m=>Number(m[1]));
 assert.deepEqual(ids,data.items.map(x=>x.id));
 for(const x of data.items){
   edit(e,'item',x.id);
   assert.ok(e['forge-preview'].innerHTML.includes('#'+x.id+' · '));
   assert.doesNotMatch(e['forge-output'].innerHTML,/NaN|undefined|Infinity/);
   const weapon=x.slot==='武器'&&!x.starter;
   assert.equal(e['forge-weapon'].hidden,!weapon);
   assert.equal(e['forge-costs'].hidden,!weapon);
   assert.equal(e['forge-output'].innerHTML.includes('跟隨武器的攻擊'),weapon);
 }
});

test('裝備詳情帶入鍛造模擬，支援全部裝備、主副手與轉換器，返回保留原清單',()=>{
 const {nodes:e,location}=launch('#equipment/1104?q=圓月刀');
 e['forge-import'].onclick();
 assert.equal(e.panel.open,false);
 assert.ok(location.hash.includes('simulate=1'));
 assert.equal(e['gear-list'].hidden,true);
 assert.equal(e['forge-found'].textContent,'（918 件）');
 assert.equal(e['forge-item'].value,'1104');
 assert.match(e['forge-preview'].innerHTML,/圓月刀.*單手劍/);
 const output=()=>e['forge-output'].innerHTML;
 assert.match(output(),/物理攻擊.*32.*×3.*增傷 105%.*已達倍率上限.*\+200%/);
 edit(e,'b-forgeLevel',6);
 assert.equal(e['forge-b-gs'].textContent,'+25%');
 assert.match(output(),/×2\.1563.*增傷 43\.75%/);
 edit(e,'converter','wind');
 assert.match(output(),/目標 · 火屬性.*增傷 43\.75%.*鍛造 ×2\.1563、轉換器 ×0\.5.*採用鍛造/);
 edit(e,'defense','water');
 assert.match(output(),/目標 · 風屬性.*增傷 0%.*採用轉換器/);
 assert.match(output(),/轉換後攻擊與鍛造屬性不同/);
 edit(e,'hand','offhand');
 assert.match(output(),/僅單邊鍛造.*待確認/);
 assert.equal(e['forge-pair'].hidden,false);
 edit(e,'mode','chapter');edit(e,'other','fire');edit(e,'other-level',10);
 assert.equal(e['forge-target'].hidden,true);
 assert.match(output(),/增傷 85%/);
 edit(e,'mode','worldBoss');
 assert.match(output(),/此模式不套用本次鍛造增傷/);
 e['gear-list-tab'].onclick();
 assert.equal(e['gear-list'].hidden,false);
 assert.equal(e.q.value,'圓月刀');
 assert.ok(!location.hash.includes('simulate=1'));
 e['forge-tab'].onclick();
 assert.equal(e['forge-b-forgeBonus'].textContent,'+25%');
});

test('模擬武器與護甲的強化前後差異，非武器不套鍛造，新手裝備不顯示虛構加成',()=>{
 const {nodes:e}=launch('#equipment?simulate=1');
 const output=()=>e['forge-output'].innerHTML;
 edit(e,'slot','盔甲');
 edit(e,'q','毛皮大衣');
 assert.equal(e['forge-item'].value,'2311');
 assert.equal(e['forge-weapon'].hidden,true);
 assert.equal(e['forge-costs'].hidden,true);
 assert.match(output(),/防禦 DEF.*4\.4.*最大 HP.*65\.52.*屬性鍛造僅適用武器/);
 assert.match(e['forge-provenance'].textContent,/階級待確認/);
 e['forge-free'].checked=true;e['forge-free'].onchange();
 edit(e,'b-tier',12);
 edit(e,'b-quality',4);
 edit(e,'b-lap',6);
 assert.match(output(),/卡槽上限.*\+2.*第 6 周目/);
 assert.match(output(),/假設值/);
 e['forge-copy'].onclick();
 assert.equal(e['forge-b-tier'].value,'1');
 assert.equal(e['forge-b-lap'].disabled,true);
 edit(e,'slot','');
 edit(e,'q','#2614');
 assert.equal(e['forge-a-refine'].disabled,true);
 assert.match(output(),/暴擊率.*最大 HP/);
 edit(e,'q','#1729');
 assert.equal(e['forge-hand'].disabled,true);
 assert.match(e['forge-rule'].textContent,/固定屬性武器.*待確認/);
 edit(e,'q','#1101');
 assert.equal(e['forge-weapon'].hidden,true);
 assert.equal(e['forge-b-quality'].disabled,true);
 assert.match(output(),/新手裝備.*待確認/);
 assert.doesNotMatch(output(),/卡槽上限/);
});

test('鍛造按編號保留試敲，換同名武器、查無結果與重開網頁都不覆蓋',()=>{
 const {nodes:e,events}=launch('#equipment?simulate=1',{});
 edit(e,'b-forgeLevel',6);
 edit(e,'hand','offhand');
 e['forge-roll'].onclick();
 edit(e,'q','＃１１０５');
 assert.equal(e['forge-item'].value,'1105');
 assert.match(e['forge-log'].textContent,/累計 0 次/);
 edit(e,'b-forgeLevel',8);
 edit(e,'q','#999999');
 assert.equal(e['forge-roll'].disabled,true);
 assert.equal(e['forge-layout'].hidden,true);
 e['forge-roll'].onclick();
 assert.match(e['forge-log'].textContent,/累計 0 次/);
 const second=launch('#equipment?simulate=1',events.snapshot()),f=second.nodes;
 assert.equal(f['forge-preview'].hidden,true);
 edit(f,'q','#1104');
 assert.equal(f['forge-preview'].hidden,false);
 assert.equal(f['forge-hand'].value,'offhand');
 assert.equal(f['forge-b-forgeLevel'].value,'6');
 assert.match(f['forge-log'].textContent,/目前 \+1.*1 次.*1 顆.*100,000 點/);
 assert.equal(f['forge-roll'].disabled,false);
 edit(f,'q','#1105');
 assert.equal(f['forge-b-forgeLevel'].value,'8');
 assert.match(f['forge-log'].textContent,/累計 0 次/);
 edit(f,'q','#2311');
 edit(f,'q','#1104');
 assert.match(f['forge-log'].textContent,/目前 \+1.*1 次/);
});
test('更新自訂材料費只讓使用該費用的其他試敲重新起算，保留圖書館紀錄',()=>{
 const {nodes:e}=launch('#equipment?simulate=1',{});
 e['forge-roll'].onclick();
 edit(e,'q','#1105');
 edit(e,'source','custom');
 edit(e,'1-rate',100);edit(e,'1-stones',1);edit(e,'1-kafra',200);
 e['forge-roll'].onclick();
 assert.match(e['forge-log'].textContent,/累計 1 次.*200 點/);
 edit(e,'q','#1104');
 assert.equal(e['forge-source'].value,'library');
 assert.match(e['forge-log'].textContent,/累計 1 次.*100,000 點/);
 edit(e,'q','#1107');assert.equal(e['forge-item'].value,'1107');
 edit(e,'source','custom');edit(e,'1-kafra',300);
 edit(e,'q','#1105');
 assert.equal(e['forge-source'].value,'custom');
 assert.match(e['forge-log'].textContent,/累計 0 次/);
 edit(e,'q','#1104');
 assert.match(e['forge-log'].textContent,/累計 1 次.*100,000 點/);
});
test('舊版試敲沿用自訂成本，傷害更新為圖書館數值，切回圖書館不混用次數',()=>{
 const previous={id:1104,before:{},after:{forge:'fire',forgeLevel:2,forgeBonus:28},
   prices:{fire:{1:{rate:100,stones:2,kafra:50},2:{rate:50,stones:2,kafra:120}}},
   trial:{level:1,count:1,success:true,stones:2,kafra:50}};
 const {nodes:e}=launch('#equipment?simulate=1',{forge:previous});
 assert.equal(e['forge-source'].value,'custom');
 assert.equal(e['forge-b-forgeBonus'].textContent,'+6%');
 assert.match(e['forge-log'].textContent,/目前 \+1.*1 次.*2 顆.*50 點/);
 assert.match(e['forge-budget'].innerHTML,/3 次.*6 顆.*290 點/);
 edit(e,'source','library');
 assert.match(e['forge-log'].textContent,/目前 \+0.*0 次/);
 assert.match(e['forge-budget'].innerHTML,/2\.05 次.*2\.05 顆.*257,895 點/);
});
test('期望成本、逐級試敲及本機進度，換屬性重新起算且分開保存費用',()=>{
 const {nodes:e,location,events}=launch('#equipment?simulate=1',{});
 e['forge-costs'].open=true;
 edit(e,'b-forgeLevel',2);
 assert.equal(e['forge-roll'].disabled,false);
 assert.match(e['forge-budget'].innerHTML,/2\.05 次.*2\.05 顆.*257,895 點/);
 assert.match(e['forge-steps'].innerHTML,/\+9.*32%.*3 顆.*1,000,000.*49%.*49%/);
 edit(e,'source','custom');
 for(const [n,rate] of [[1,100],[2,50]]){
   edit(e,n+'-rate',rate);
   edit(e,n+'-stones',2);
   edit(e,n+'-kafra',100);
 }
 assert.match(e['forge-budget'].innerHTML,/3 次.*6 顆.*300 點/);
 e['forge-roll'].onclick();
 assert.match(e['forge-log'].textContent,/上次成功.*目前 \+1.*1 次.*2 顆.*100 點/);
 const reload=launch(location.hash,events.snapshot()).nodes;
 assert.equal(reload['forge-costs'].open,true);
 assert.equal(reload['forge-b-forgeLevel'].value,'2');
 assert.match(reload['forge-log'].textContent,/目前 \+1.*1 次.*2 顆.*100 點/);
 reload['forge-restart'].onclick();
 assert.match(reload['forge-log'].textContent,/目前 \+0.*0 次/);
 edit(reload,'a-forge','fire');
 assert.match(reload['forge-budget'].innerHTML,/2 次.*4 顆.*200 點/);
 edit(reload,'b-forge','holy');
 assert.match(reload['forge-cost-note'].textContent,/換屬性.*\+0.*兩種石頭/);
 assert.equal(reload['forge-roll'].disabled,false);
 assert.match(reload['forge-budget'].innerHTML,/4\.11 顆.*257,895 點.*冰之心 2\.05 顆、風之毛 2\.05 顆/);
 edit(reload,'2-stones',3);
 assert.match(reload['forge-budget'].innerHTML,/待確認/);
 edit(reload,'b-forge','fire');
 assert.match(reload['forge-budget'].innerHTML,/2 次.*4 顆.*200 點/);
 edit(reload,'source','library');
 assert.match(reload['forge-budget'].innerHTML,/1\.05 次.*157,895 點/);
});

test('裝備屬性說明從相剋表帶出所有防禦等級、24 把武器與卡片，重開後保留選擇',()=>{
 const {nodes:e,location,events}=launch('#equipment?group=weapon',{});
 e['affinity-tab'].onclick();
 assert.equal(location.hash,'#equipment?group=weapon&affinity=1');
 assert.equal(e['gear-list'].hidden,true);
 assert.equal(e['forge-simulator'].hidden,true);
 const chart=JSON.parse(read('skills.json')).elements;
 const output=()=>e['affinity-output'].innerHTML;
 const choose=(field,v)=>{const el=e['affinity-'+field];el.value=v;el.onchange()};
 for(const [key,name] of Object.entries(chart.names)){
   choose('type',key);
   for(let lv=1;lv<=4;lv++){
     choose('level',String(lv));
     assert.ok(output().includes(name+'防禦 Lv.'+lv));
     assert.equal(output().match(/#equipment\//g).length,24);
     for(const [k,n] of Object.entries(chart.names)){
       const row=output().split('<tr><th scope="row">'+n+'</th>')[1].split('</tr>')[0];
       assert.ok(row.includes('>×'+chart.chart[k][key][lv-1]+'<')||chart.chart[k][key][lv-1]===0&&row.includes('×0 免疫'));
     }
   }
 }
 assert.match(output(),/#equipment\/1522\?group=weapon&amp;affinity=1/);
 choose('type','holy');choose('mode','defend');
 assert.equal(e['affinity-rank'].hidden,true);
 assert.match(output(),/聖攻擊.*×0.*接觸傷害.*0\.5.*天使波利卡片/);
 assert.equal(output().match(/#cards\//g).length,9);
 assert.match(output(),/×0<\/td><td>×0\.5<\/td><td>.*天使波利/);
 assert.equal(e['affinity-resist'].innerHTML.match(/#cards\//g).length,7);
 assert.equal(e['affinity-resist'].innerHTML.match(/#equipment\//g).length,5);
 for(const [i,tip] of [/通用選地.*巴科納瓦/,/優先選水/,/優先選地/,/不死屬性用聖或火/,/念、無.*部分念屬性.*沒有建議/].entries()){
   choose('region',String(i));
   assert.match(e['affinity-armor'].innerHTML,tip);
 }
 const back=launch(location.hash,events.snapshot()).nodes;
 assert.equal(back['affinity-output'].innerHTML,output());
 assert.equal(back['affinity-region'].value,'4');
 back['gear-list-tab'].onclick();
 assert.equal(back['group'].value,'weapon');
 assert.equal(back['gear-list'].hidden,false);
});
test('武器、防具、屬性盾的詳情分別列出適用規則，屬性說明可往返',()=>{
 const {nodes,location}=launch('#equipment/2159?affinity=1');
 assert.match(nodes.detail.innerHTML,/火抗 10%.*惡魔族.*5%/);
 nodes.close.onclick();assert.equal(location.hash,'#equipment?affinity=1');
 location.replace('#equipment/2311');
 assert.match(nodes.detail.innerHTML,/鎧甲為無屬性 Lv.1.*最後一張有效卡/);
 location.replace('#equipment/1104');
 assert.match(nodes.detail.innerHTML,/依目標比較武器與轉換器.*魔法另比較技能屬性.*指定法術不必同屬/);
});
test('無際武器篩選、補齊 13 件圖像與固有加成詳情',()=>{
 for(const id of [2169,2491,2590,2907,2910,2911,5263,13469,15051,18537,21055,26138,28023]){
   const x=data.items.find(g=>g.id===id);
   assert.equal(x.icon,'items/'+id+'.png');
   assert.equal(x.art,'items/'+id+'_art.png');
 }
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
 assert.match(e.detail.innerHTML,/data-gear="15051".*南海秘境套裝.*5 個部位.*T10・無際.*5 件.*25%/s);
 assert.doesNotMatch(e.detail.innerHTML,/圖示<br>待確認|undefined/);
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

test('裝備強度依三類 GS 分開計分，攻防四捨五入和固有加成採各自的計算順序',()=>{
 const {item}=model.createEquipmentIndex(data);
 const {rate}=model.equipmentGS;
 const sword=item.get(1143),rod=item.get(1624);
 assert.deepEqual(rate(sword,10,0).score,{近戰:150,魔法:48,遠程:130});
 const tough=rate(sword,10,0,1.13);
 assert.equal(tough.stats.atk,85);
 assert.deepEqual(tough.stats.bonuses,[{name:'STR',value:11,unit:'',raw:10}]);
 assert.deepEqual(tough.score,{近戰:166,魔法:50,遠程:143});
 assert.deepEqual(rate(rod,10,0).score,{近戰:112,魔法:178,遠程:127});
 assert.equal(rate(rod,10,0).stats.matk,73);
 assert.equal(rate(item.get(2501),5,0).score.近戰,Math.round(15+10*250*(21/101-20/100)));
 assert.equal(rate(item.get(2604),5,4).score.近戰,30);
 assert.equal(rate(item.get(2604),5,0).score.近戰,15);
 const fixed=rate(item.get(2311),10,0);
 assert.equal(fixed.score.近戰,134);
 assert.deepEqual(fixed.stats.bonuses.map(b=>b.value),[60,4]);
 const bow=rate(item.get(1722),10,0);
 assert.equal(bow.two,true);
 assert.equal(bow.score.遠程,380);
 assert.equal(rate(item.get(13160),10,4).score.遠程,513);
 assert.equal(rate(item.get(5012),10,4).score.近戰,Math.round(60+20*250*(21/101-.2)+6));
 for(const [x,t,q,scale] of [[item.get(1101),10,4,1],[sword,11,4,1],[rod,10,5,1],[rod,10,0,null],
   [item.get(5227),9,4,1],[{...rod,stars:[{name:'未知效果',value:5}]},10,0,1]])assert.equal(rate(x,t,q,scale),null);
});

test('排行按實際副本池匹配，無法確認的地獄 V 和套裝不混用普通 GS',()=>{
 const gs=model.equipmentGS;
 const run=p=>gs.rank(data,data.items,p);
 const mixed=run({});
 assert.equal(mixed.length,918);
 assert.equal(mixed.filter(row=>row.place!=null).length,891);
 assert.equal(run({pool:'plain'}).length,900);
 assert.equal(run({pool:'nightmare'}).length,299);
 const hell=run({pool:'hell'});
 assert.equal(hell.length,299);
 assert.ok(hell.every(r=>r.item.direct.includes(r.source.id)&&r.tier===r.source.tier&&r.level.id==='hell4'));
 assert.equal(hell.find(r=>r.item.id===1143).tier,10);
 const lower=run({pool:'hell',pr:'raid_r4',pq:'0'});
 assert.equal(lower.length,53);
 const sword=lower.find(r=>r.item.id===1143);
 assert.deepEqual([sword.tier,sword.result.stats.atk,sword.result.stats.bonuses[0].value],[8,78,10]);
 assert.ok(run({pool:'hell',pd:'hell5'}).every(r=>r.gs===null&&r.gain===null&&r.place===null&&r.ordinary>0));
 const sets=run({pool:'sets'});
 assert.equal(sets.length,18);
 assert.ok(sets.every(r=>r.item.hellSet&&r.tier===10&&r.gs===null&&r.strength===r.ordinary));
 assert.deepEqual(sets.slice(0,3).map(r=>r.place),[1,1,1]);
 assert.ok(run({metric:'gain'}).every(r=>r.source));
 assert.ok(run({metric:'INT'}).every(r=>r.base.stats.bonuses.some(b=>b.name==='INT')));
 for(const metric of ['low','gs','atk','matk','def','gain','護甲','減傷%']){
   const ordered=run({metric});
   assert.ok(ordered.length);
   for(const [i,r] of ordered.entries()){
     if(r.strength==null){assert.equal(r.place,null);continue}
     if(i===0){assert.equal(r.place,1);continue}
     const p=ordered[i-1];
     assert.notEqual(p.place,null);
     assert.ok(metric==='low'?r.strength>=p.strength:r.strength<=p.strength);
     if(r.strength===p.strength){assert.equal(p.place,r.place);assert.ok(p.item.id<r.item.id)}
     else assert.equal(r.place,i+1);
   }
 }
 for(const j of data.jobs)assert.equal(j.gsType,world.gs.groups.find(g=>g.jobs.includes(j.name)).name);
 assert.equal(run({job:'arch_bishop'})[0].type,'魔法');
 assert.equal(run({job:'arch_bishop',ps:'遠程'})[0].type,'遠程');
 assert.deepEqual(gs.settings(data,{pool:'x',pr:'bad',pd:'xxx',pq:10,pt:11,ps:'any',metric:'???'}),gs.defaults);
});

test('普通裝詳情初次開啟就套用排行 T 值，固有屬性與 GS 一致',()=>{
 const {nodes:e}=launch('#equipment/1624?power=1&pool=plain&pt=10&pq=0');
 assert.equal(e['star-tier'].value,'10');
 assert.match(e['star-values'].textContent,/INT \+10、DEX \+10/);
 assert.match(e.detail.innerHTML,/普通裝試算 · T10 · 普通.*魔法 GS.*178/);
});

test('素質強度逐項比較，T8 精煉 +10 仍是 T8，不從已取整的 +18 外推',()=>{
 const {compare,attributes}=model.equipmentCompare;
 const result=compare(data);
 assert.deepEqual(result.raid.map(x=>x.id),[5128]);
 assert.deepEqual(result.rows.map(r=>[r.label,r.base,r.value,r.delta,r.winner]),[
   ['一般 T8',11,18,-5,false],['一般 T10',13,23,0,true],
   ['地獄 IV T8',14,23,0,true],['地獄 V T8',12,21,-2,false]
 ]);
 assert.deepEqual(compare(data,{refine:9,stars:7}).rows.map(r=>r.value),[18,22,23,20]);
 assert.deepEqual(compare(data,{refine:0,stars:0}).rows.map(r=>r.value),[8,10,10,9]);
 assert.deepEqual(compare(data,{refine:10,stars:0}).rows.map(r=>r.value),[14,17,17,15]);
 for(const x of data.items)for(const line of x.stars||[]){
   if(attributes.includes(line.name))assert.equal(line.value,1);
 }
 for(const stat of ['STR','AGI']){
   const pair=compare(data,{part:'武器',stat});
   assert.ok(pair.raid.some(x=>x.id===1186));
   assert.deepEqual(pair.rows.map(r=>r.value),[18,23,23,21]);
   const end=compare(data,{part:'武器',stat,tier:10});
   assert.deepEqual(end.rows.map(r=>r.value),[23,28,25]);
   assert.equal(end.rows[1].winner,true);
 }
});

test('素質比較會排除不存在的副本來源，手填值不再乘精煉、升星或地獄倍率',()=>{
 const {compare,settings,defaults}=model.equipmentCompare;
 const sample=compare(data,{tier:10});
 assert.deepEqual(sample.raid,[]);
 assert.equal(sample.rows[1].eligible,false);
 const override=compare(data,{tier:10,normal10:18,hell4:18,hell5:19});
 assert.deepEqual(override.rows.map(r=>r.value),[18,18,19]);
 assert.equal(override.rows[2].winner,true);
 assert.equal(override.rows[2].delta,1);
 assert.equal(compare(data,{hell5:23}).rows.filter(r=>r.winner).length,3);
 assert.equal(compare(data,{hell5:0}).rows.at(-1).value,0);
 for(const part of ['頭飾（中）','頭飾（下）','飾品']){
   const x=compare(data,{part,refine:10,stars:0});
   assert.equal(x.canRefine,false);
   assert.equal(x.config.refine,'0');
   assert.equal(x.normal,10);
 }
 assert.deepEqual(settings(data,{part:'bad',stat:'bad',tier:'11',stars:-1,refine:11,hell5:'NaN',hell4:'-1',normal10:'1.5'}),defaults);
});

test('裝備模擬整合強度、同部位比較與排名，切換保留目前與目標',()=>{
 const {nodes:e,location}=launch('#equipment?simulate=1',{forge:{id:2109,free:true,
   before:{tier:8,difficulty:'hell5',hellMultiplier:1.4,quality:4,refine:8,star:10},
   after:{tier:12,lap:6,quality:4,refine:8,star:10}}});
 assert.equal(e['power-tab'],undefined);
 assert.equal(e['forge-tab']['aria-pressed'],'true');
 assert.equal(e['single-tab']['aria-pressed'],'true');
 assert.equal(e['power-modes'].hidden,false);
 const before=e['forge-output'].innerHTML;
 assert.match(before,/單件能力推估.*目標較高.*forge-gain/);
 e['compare-tab'].onclick();
 assert.equal(e['forge-tab']['aria-pressed'],'true');
 assert.equal(e['single-tab']['aria-pressed'],'false');
 assert.equal(e['forge-simulator'].hidden,true);
 assert.equal(e['compare-part'].value,'盾牌');
 assert.equal(e['compare-stat'].value,'INT');
 assert.equal(e['compare-tier'].value,'8');
 assert.equal(e['compare-refine'].value,'8');
 assert.equal(e['compare-stars'].value,'10');
 assert.equal(e['compare-bdTier'].value,'12');
 assert.equal(e['compare-bdLap'].value,'6');
 assert.equal(e['compare-rate'].value,'1.4');
 e['ranking-tab'].onclick();e['single-tab'].onclick();
 assert.match(location.hash,/simulate=1/);
 assert.equal(e['forge-output'].innerHTML,before);
 e['forge-copy'].onclick();
 assert.match(e['forge-output'].innerHTML,/數值相同/);
 e['gear-list-tab'].onclick();
 assert.equal(e['power-modes'].hidden,true);
 assert.equal(e['forge-tab']['aria-pressed'],'false');
});
test('同部位比較實際值可還原，切換 GS 排名後仍可返回',()=>{
 const {nodes:e,location,events}=launch('#equipment',{});
 e['forge-tab'].onclick();e['compare-tab'].onclick();
 assert.equal(e['stat-compare'].hidden,false);
 assert.equal(e['power-settings'].hidden,true);
 assert.match(e['compare-winner'].textContent,/並列最高.*VIT \+23/);
 assert.match(e['compare-why'].textContent,/地獄 V.*\+24/);
 e['compare-fill'].onclick();
 e['compare-hell5'].value='２４';e['compare-hell5'].oninput();
 assert.match(e['compare-winner'].textContent,/地獄 V T8.*VIT \+24/);
 const saved=location.hash;
 const again=launch(saved,events.snapshot()).nodes;
 assert.equal(again['compare-hell5'].value,'24');
 assert.equal(again['compare-values'].hidden,false);
 e['ranking-tab'].onclick();
 assert.equal(e['power-settings'].hidden,false);
 assert.equal(e['stat-compare'].hidden,true);
 assert.match(e.results.innerHTML,/power-tile/);
 e['compare-tab'].onclick();
 assert.equal(location.hash,saved);
 const href=e['compare-items'].innerHTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;','&');
 location.replace(href);
 assert.match(e.detail.innerHTML,/哥夫內的頭具/);
 e.close.onclick();
 assert.equal(location.hash,saved);
 e['compare-stat'].value='STR';e['compare-stat'].onchange();
 assert.equal(e['compare-hell5'].value,'');
 assert.match(e['compare-items'].innerHTML,/魔術無邊帽/);
 assert.match(e['compare-rows'].innerHTML,/基礎 ×1/);
});

test('強度查詢、翻頁和詳情獨立切換，回到排行保留來源、副本難度與品質',()=>{
 const {nodes:e,events,location}=launch('#equipment?power=1&pool=hell&pr=raid_r8&pq=0',{});
 assert.equal(e['power-settings'].hidden,false);
 assert.equal(e['forge-tab']['aria-pressed'],'true');
 assert.equal(e['ranking-tab']['aria-pressed'],'true');
 assert.match(e.count.textContent,/共 52 件/);
 e.next.onclick();
 assert.match(e.count.textContent,/25–48/);
 assert.match(location.hash,/page=2/);
 e.q.value='#1143';e.q.oninput();
 assert.match(e.results.innerHTML,/尋礦之劍.*封印神殿 · 地獄 IV · T10.*183.*166.*\+17.*83 → .*94/);
 assert.doesNotMatch(location.hash,/page=2/);
 const back=location.hash;
 const href=e.results.innerHTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;','&');
 location.replace(href);
 assert.match(e.detail.innerHTML,/單件 GS 推估 · 地獄 IV · T10 · 普通.*近戰 GS.*183.*GS 166.*GS 183.*基礎 ×1.*GS 166/);
 e['stage-switch'].onclick({target:{closest:()=>({dataset:{stageDifficulty:'hell5'}})}});
 assert.match(e['gear-raid-preview'].innerHTML,/近戰 GS.*166.*基礎 ×1/);
 e.close.onclick();
 assert.equal(location.hash,back);
 assert.match(e.results.innerHTML,/地獄 IV/);
 e['power-metric'].onchange({target:{value:'gain'}});
 const restored=launch(location.hash,events.snapshot()).nodes;
 assert.equal(restored['power-metric'].value,'gain');
 assert.equal(restored['power-pq'].value,'0');
 assert.equal(restored['power-pr'].value,'raid_r8');
 restored['gear-list-tab'].onclick();
 assert.equal(restored['power-settings'].hidden,true);
 assert.match(restored.results.innerHTML,/尋礦之劍/);
 assert.doesNotMatch(restored.results.innerHTML,/power-tile/);
 restored['forge-tab'].onclick();restored['ranking-tab'].onclick();
 assert.equal(restored['power-settings'].hidden,false);
 assert.equal(restored['power-pr'].value,'raid_r8');
});

test('地獄 V 基準、追平、倍率快選與還原使用同一套數字',()=>{
 const {nodes:e,events}=launch('#equipment?simulate=1',{forge:{id:2109,free:true,
   before:{tier:8,refine:8,star:10,quality:4,difficulty:'hell5'},after:{tier:12,lap:6,refine:8,star:10,quality:4}}});
 const result=()=>e['forge-output'].innerHTML;
 assert.match(result(),/基礎 ×1.*INT.*>21<.*>57<.*目前欄追平目標 · ×2.64/);
 assert.equal(e['forge-b-quick'].disabled,true);
 edit(e,'a-quick',2);
 assert.equal(events.snapshot().forge.before.hellMultiplier,2);
 assert.match(result(),/手填 ×2.*INT.*>43<.*>57<.*追平目標 · ×2.64/);
 assert.match(e['forge-a-quick'].innerHTML,/追平 ×2.64/);
 edit(e,'a-quick',2.64);
 assert.match(result(),/INT.*>57<.*>57<.*>0<.*DEF.*>169.5<.*>169.5</);
 edit(e,'a-quick','');
 assert.equal(events.snapshot().forge.before.hellMultiplier,undefined);
 const {nodes:q,location}=launch('#equipment?power=1&part=盾牌&stat=INT&bdTier=12&bdLap=6&refine=8&stars=10');
 assert.match(q['compare-why'].textContent,/追平.*×2.64/);
 q['compare-quick'].value='2';q['compare-quick'].onchange();
 assert.match(q['compare-rows'].innerHTML,/手填 ×2.*>\+43</);
 assert.match(location.hash,/rate=2/);
 const panel=launch('#equipment/2109?raid=raid_r8&difficulty=hell5&quality=4').nodes;
 panel['gear-h5-quick'].value='2';panel['gear-h5-quick'].onchange();
 assert.match(panel['gear-raid-preview'].innerHTML,/手填試算.*INT.*>22</);
});

test('鍛造反推可分欄、分階記錄，採用地獄 V 推估須主動點擊，切換條件不混用',()=>{
 const state={quality:4,refine:8,star:10};
 const {nodes:e,events}=launch('#equipment?simulate=1',{forge:{id:2109,free:true,
   before:{...state,tier:8,difficulty:'hell5'},after:{...state,tier:12,lap:6}}});
 const inv=()=>e['forge-inv-result'].innerHTML;
 e['forge-inverse'].open=true;
 edit(e,'inv-value0',169.5);edit(e,'inv-value1',57);
 assert.match(inv(),/第 6 階.*×2.*包含公開/);
 e['forge-inv-lap1'].onclick();
 assert.equal(e['forge-inv-value0'].value,'');
 assert.match(e['forge-inv-seen6'].textContent,/×2/);
 edit(e,'inv-value1','32');
 assert.match(inv(),/第 1 階/);
 edit(e,'inv-side','a');
 assert.equal(e['forge-inv-value1'].value,'');
 edit(e,'inv-value0',169.5);edit(e,'inv-value1',40);
 assert.match(inv(),/無法對應/);
 assert.equal(e['forge-inv-apply'].hidden,true);
 edit(e,'inv-value1',57);
 assert.match(inv(),/推估整件.*×2.64/);
 assert.equal(events.snapshot().forge.before.hellMultiplier,undefined);
 e['forge-inv-apply'].onclick();
 assert.equal(events.snapshot().forge.before.hellMultiplier,2.64);
 edit(e,'a-star',9);
 assert.equal(e['forge-inv-value0'].value,'');
 edit(e,'a-star',10);
 const b=launch('#equipment?simulate=1',events.snapshot()).nodes;
 assert.match(b['forge-inv-result'].innerHTML,/×2.64/);
 assert.equal(b['forge-inverse'].open,true);
 b['forge-inv-clear'].onclick();
 assert.equal(b['forge-inv-value1'].value,'');
 edit(b,'inv-side','b');
 assert.equal(b['forge-inv-value1'].value,'32');
 b['forge-inv-lap6'].onclick();
 assert.equal(b['forge-inv-value1'].value,'57');
 edit(b,'mode','worldBoss');
 assert.equal(b['forge-inv-value1'].value,'');
 assert.equal(b['forge-inv-ref6'].textContent,'×1.5');
});

test('整合式裝備篩選可逐項移除，快速開啟保留其他搜尋條件',()=>{
 const {nodes:e,location}=launch('#equipment?slot=武器&chapter=6');
 const remove=(gearFilter,value)=>e['gear-applied'].onclick({target:{closest:()=>({dataset:{gearFilter,value}})}});
 assert.match(e.count.textContent,/共 195 件/);
 assert.match(e['gear-applied'].innerHTML,/武器.*無際篇章/);
 remove('chapter','6');
 assert.match(e.count.textContent,/共 499 件/);
 assert.doesNotMatch(location.hash,/chapter=/);
 e.q.value='#1624';e.q.oninput();
 assert.match(e['gear-match-list'].innerHTML,/href="#equipment\/1624\?.*slot=.*里奇的骷髏魔杖/);
 e['gear-view'].onclick();
 assert.equal(e['gear-list-view']['aria-pressed'],'false');
 e['gear-list-view'].onclick();
 assert.equal(e['gear-view']['aria-pressed'],'false');
 e['gear-free'].onclick();
 e['gear-refine'].value='8';e['gear-refine'].onchange();
 assert.match(e['gear-applied'].innerHTML,/data-gear-filter="trialR"/);
 remove('preview','10');
 assert.equal(e['gear-refine'].value,'0');
 assert.doesNotMatch(location.hash,/preview=|trialR=/);
 assert.equal(e['gear-choice'].textContent,'實際掉落');
 assert.equal(e.q.value,'#1624');
});
