import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {buildEquipment,createEquipmentIndex,equipmentStars,equipmentMode} from '../site/equipment-model.js';

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const world=JSON.parse(read('world.json'));
const registered=JSON.parse(read('equipment.json'));
const data=buildEquipment(world);
const {find,monster,stage,item}=createEquipmentIndex(data);
const ids=rows=>rows.map(x=>x.id);

test('裝備索引使用 799 個掉落編號，排除寵物蛋，不憑編號推算部位、類型或掉率',()=>{
 for(const k of ['version','source','verified'])assert.equal(data[k],world[k]);
 const known=new Set(world.monsters.flatMap(m=>m.gear||[]));
 const eggs=new Set(world.monsters.map(m=>m.egg).filter(Boolean));
 assert.equal(known.size,799);
 assert.equal(eggs.size,52);
 assert.equal(item.size,known.size);
 assert.deepEqual(ids(data.items),[...known].sort((a,b)=>a-b));
 for(const id of eggs)assert.ok(!item.has(id));
 for(const x of data.items){
   assert.equal(x.name,world.gear[x.id]);
   assert.equal(x.slot,'待確認');
   assert.equal(x.type,'待確認');
   assert.ok(!Object.hasOwn(x,'dropRate'));
 }
 assert.deepEqual(ids(find({q:'圓月刀'})),[1104,1105]);
 assert.deepEqual(item.get(1104).monsters,['pirate_skel']);
 assert.deepEqual(item.get(1105).monsters,['familiar']);
});

test('逐筆交叉核對怪物、BOSS、闖入者、召喚物和遠征副本直接候選，重複關卡只記一次',()=>{
 assert.equal(monster.size,500);
 assert.equal(stage.size,109);
 assert.equal(data.stages.filter(s=>s.chapter===6).length,13);
 assert.deepEqual(data.stages,world.stages.map(({id,name,chapter,mode,region,place,tiers,tier})=>({id,name,chapter,mode,
   ...(mode==='遠征副本'?{tier}:{}),
   ...(tiers?{tiers:[...new Set(tiers)].sort((a,b)=>a-b)}:{}),
   ...(place?{place}:{}),
   ...(region?{region:region==='馬來亞區'?'馬來亞':region}:{})})));
 for(const m of world.monsters){
   const routes=world.stages.filter(s=>[s.monsters,s.bosses,s.intruders,s.summons].some(list=>list.includes(m.id)));
   assert.deepEqual(monster.get(m.id),{id:m.id,name:m.name,type:m.type,stages:ids(routes)});
 }
 for(const x of data.items){
   const drops=world.monsters.filter(m=>m.gear?.includes(x.id));
   const direct=world.stages.filter(s=>s.gear?.includes(x.id));
   const routes=data.stages.filter(s=>x.direct.includes(s.id)||drops.some(m=>monster.get(m.id).stages.includes(s.id)));
   assert.deepEqual(x.monsters,ids(drops),String(x.id));
   assert.deepEqual(x.direct,ids(direct),String(x.id));
   assert.deepEqual(x.stages,ids(routes),String(x.id));
   assert.deepEqual(x.chapters,[...new Set(routes.map(s=>s.chapter))].sort((a,b)=>a-b));
 }
 assert.equal(data.items.flatMap(x=>x.direct).length,487);
 assert.deepEqual(item.get(1202).stages.filter(id=>stage.get(id).chapter!==6),['prontera','dboss_prontera','endless']);
 assert.deepEqual(item.get(1202).chapters.filter(n=>n!==6),[0,1]);
 assert.deepEqual(monster.get('stormy_knight').stages,['xmas']);
 assert.deepEqual(item.get(1401).direct,['raid_r1','raid_r2']);
});

test('裝備掉落區域只合併同章、同關且候選怪物相同的模式，保留每一組出現紀錄',()=>{
 const ix=createEquipmentIndex(buildEquipment(world,registered.items,registered.frontier));
 for(const x of ix.item.values()){
   const {candidates,instances,excluded,unknown}=ix.dropRoutes(x);
   assert.deepEqual(ids(unknown),x.monsters.filter(id=>!monster.get(id).stages.length));
   const expected=x.monsters.flatMap(id=>monster.get(id).stages.map(sid=>id+'/'+sid));
   const actual=[];
   for(const row of [...candidates,...instances,...excluded]){
     for(const s of row.stages){
       assert.equal(row.chapter,s.chapter);
       if(s.region||s.place)assert.equal(row.area,s.region||s.place);
       assert.equal(excluded.includes(row),['劇情','無限之塔'].includes(s.mode));
       assert.equal(instances.includes(row),['個人副本','遠征副本'].includes(s.mode));
       for(const m of row.monsters)actual.push(m.id+'/'+s.id);
     }
   }
   assert.deepEqual(actual.sort(),expected.sort(),String(x.id));
   assert.ok(candidates.every((r,i)=>r.area&&r.chapter>0&&(!i||candidates[i-1].chapter<=r.chapter)));
 }
 const staff=ix.dropRoutes(ix.item.get(1624));
 assert.deepEqual(staff.candidates.map(r=>[r.chapter,r.area,r.stages.length]),[
   [3,'吉芬尼亞',1],[3,'達納托斯之塔',2],[4,'齊爾的工廠',5],[5,'螞蟻地獄',4],[6,'馬來亞',1]]);
 assert.deepEqual(ids(ix.find({q:'#1624 齊爾的工廠'})),[1624]);
});

test('來源分開篩選，遠征副本只計直接候選，來源多到少以怪物與直接副本數排序',()=>{
 const normal=find({source:'一般怪物'}),boss=find({source:'BOSS'}),raid=find({source:'遠征副本'});
 assert.equal(normal.length,474);
 assert.equal(boss.length,500);
 assert.equal(raid.length,299);
 assert.ok(raid.every(x=>x.direct.length>0));
 assert.deepEqual(raid,data.items.filter(x=>x.direct.length));
 assert.equal(find({source:'一般怪物,BOSS'}).length,799);
 assert.deepEqual(find({source:'BOSS,遠征副本',chapter:'2,3'}),
   data.items.filter(x=>(boss.includes(x)||raid.includes(x))&&x.chapters.some(n=>[2,3].includes(n))));
 const count=x=>x.monsters.length+x.direct.length;
 const sorted=find({sort:'sources'});
 assert.deepEqual(sorted,[...data.items].sort((a,b)=>count(b)-count(a)||a.id-b.id));
 assert.deepEqual(find({sort:'name'}),[...data.items].sort((a,b)=>a.name.localeCompare(b.name,'zh-Hant-TW')||a.id-b.id));
 assert.deepEqual(find(),data.items);
});

test('多詞搜尋可交叉比對裝備、怪物、關卡及全形 ID，補充資料不覆蓋世界圖鑑的來源',()=>{
 const details={slot:'武器',type:'刀',effect:'力量 +5',icon:'blade',art:'item',slots:2,base:{atk:20,matk:5,def:2,wlv:1,elv:3}};
 const custom=buildEquipment(world,[
   {id:'1104',name:'錯誤名稱',...details,monsters:[],direct:[],stages:[],chapters:[]},
   {id:1105,slot:'武器',type:'短刀',slots:0},{id:1202,slot:'武器',type:'短劍'},{id:9001,type:'寵物蛋'},{id:999999,type:'未知'}
 ]);
 const ix=createEquipmentIndex(custom);
 assert.equal(ix.item.size,item.size);
 assert.deepEqual(ix.item.get(1104),{...item.get(1104),...details});
 assert.deepEqual(ids(ix.find({q:'圓月刀 ２洞'})),[1104]);
 assert.deepEqual(ids(ix.find({q:'0洞'})),[1105]);
 assert.deepEqual(ids(ix.find({q:'波利 短劍 普隆德拉 第１章'})),[1202]);
 assert.deepEqual(ids(ix.find({q:'＃１２０２ PORING DBOSS_prontera',chapter:0})),[1202]);
 assert.deepEqual(ids(ix.find({q:'圓月刀 力量',slot:'防具,武器',type:'短劍,刀',source:'遠征副本'})),[1104]);
 assert.deepEqual(ids(ix.find({slot:'武器',type:'短刀，短劍',chapter:'1'})),[1105,1202]);
 assert.equal(ix.find({slot:'待確認',type:'待確認'}).length,item.size-3);
 assert.deepEqual(ids(ix.find({q:'波利 短劍',source:'BOSS'})),[1233]);
 assert.deepEqual(ix.find({q:'波利 短劍',source:'BOSS',chapter:1}),[]);
});

test('同版 918 件裝備分開列出一般掉落、地獄與區域套裝、世界王頭飾及未確認來源',()=>{
 assert.equal(registered.version,world.version);
 assert.equal(registered.source,world.source);
 const full=buildEquipment(world,registered.items,registered.frontier);
 const ix=createEquipmentIndex(full);
 assert.equal(ix.item.size,918);
 assert.deepEqual(ids(full.items),ids(registered.items).sort((a,b)=>a-b));
 const bySource=source=>ix.find({source});
 const mapped=bySource('一般怪物,BOSS,遠征副本');
 assert.deepEqual(ids(mapped.filter(x=>!x.hellSet)),ids(data.items));
 for(const source of ['一般怪物','BOSS','遠征副本'])assert.deepEqual(ids(bySource(source).filter(x=>!x.hellSet)),ids(find({source})));
 assert.equal(bySource('地獄套裝').length,18);
 assert.equal(bySource('遠征副本').length,317);
 const starter=bySource('新手裝備'),noDrop=bySource('怪物不掉落'),pending=bySource('來源待確認');
 assert.deepEqual([starter.length,noDrop.length,pending.length],[9,6,61]);
 assert.deepEqual(starter,full.items.filter(x=>x.starter===true));
 assert.deepEqual(noDrop,full.items.filter(x=>x.unavailableDrop===true));
 assert.deepEqual(pending,full.items.filter(x=>!item.has(x.id)&&!x.starter&&!x.unavailableDrop&&!x.set&&!x.hellSet&&!x.worldBoss));
 assert.equal(bySource('區域套裝').length,24);
 assert.deepEqual(ids(bySource('世界王限定')),[19295]);
 const other=bySource('新手裝備,怪物不掉落,來源待確認');
 assert.equal(other.length,76);
 for(const x of other){
   assert.equal(item.has(x.id),false);
   for(const key of ['monsters','direct','stages','chapters'])assert.deepEqual(x[key],[]);
   assert.ok(!Object.hasOwn(x,'dropRate'));
 }
 assert.deepEqual(ids(ix.find({q:'剛尼爾長矛 怪物不掉落'})),[1413]);
 assert.deepEqual(ids(ix.find({q:'長劍',source:'新手裝備'})),[1101]);
 assert.deepEqual(ids(ix.find({q:'#1107 來源待確認'})),[1107]);
 assert.deepEqual(ix.find({source:'新手裝備,怪物不掉落,來源待確認',chapter:'0,1,2,3,4,5'}),[]);
});

test('額外登錄的裝備保留獨立 ID，來源不明時不補章節或假定怪物、關卡',()=>{
 const extra={id:900001,name:'圓月刀',slot:'武器',type:'刀',unavailableDrop:true};
 const custom=buildEquipment(world,[
   {...extra,monsters:['poring'],stages:['prontera'],direct:['raid_r1'],chapters:[1]},
   {id:900002,name:'測試頭飾',slot:'頭上'},
   {...extra,id:9001},{...extra,id:0},{...extra,id:-1},{...extra,id:1.5},
   {...extra,id:900003,name:' '},{...extra,id:900004,slot:''},{...extra,id:900005,type:'寵物蛋'}
 ]);
 const ix=createEquipmentIndex(custom);
 assert.equal(ix.item.size,item.size+2);
 assert.deepEqual(ix.item.get(extra.id),{...extra,monsters:[],stages:[],direct:[],chapters:[]});
 assert.equal(ix.item.get(900002).type,'待確認');
 assert.deepEqual(ids(ix.find({source:'來源待確認'})),[900002]);
 assert.deepEqual(ids(ix.find({q:'圓月刀 怪物不掉落'})),[900001]);
 assert.deepEqual(ids(ix.find({q:'圓月刀',source:'遠征副本,怪物不掉落'})),[1104,900001]);
 assert.deepEqual(ix.find({source:'來源待確認',chapter:0}),[]);
 assert.deepEqual(ix.find({source:'一般怪物,BOSS,遠征副本'}),data.items);
 assert.deepEqual(ids(ix.find({sort:'sources'}).slice(-2)),[900001,900002]);
});

test('無際武器以登錄 ID 和固有屬性篩選，船錨扳手使用遊戲預設值',()=>{
 const ix=createEquipmentIndex(buildEquipment(world,registered.items,registered.frontier));
 assert.equal(ix.find({group:'new'}).length,54);
 assert.equal(ix.find({group:'weapon'}).length,24);
 assert.equal(ix.find({group:'shield'}).length,5);
 assert.equal(ix.find({group:'new',chapter:6}).length,53);
 assert.equal(ix.find({group:'weapon',region:'馬來亞'}).length,9);
 assert.deepEqual(ids(ix.find({element:'無'})),[1534]);
 assert.equal(ix.item.get(1534).defaultElement,true);
 assert.deepEqual(ids(ix.find({element:'火,地',region:'熔岩谷'})),[1341,1357,26138,28224]);
 assert.deepEqual(ids(ix.find({element:'聖',region:'馬來亞,聖骸遺跡'})),[1729,21055,32027]);
 assert.deepEqual(ids(ix.find({q:'幽冥幻境 念屬性 拳套'})),[560072]);
 assert.deepEqual(ids(ix.find({group:'set',element:'火'})),[]);
 for(const x of ix.find({group:'new'})){
   if(x.dropMonster){
     assert.ok(x.monsters.includes(x.dropMonster),x.name);
     assert.ok(x.stages.some(id=>ix.stage.get(id)?.region===x.region),x.name);
   }
 }
});

test('區域套裝部件按槽位計數，套裝取得機率不混入一般怪物與副本',()=>{
 const ix=createEquipmentIndex(buildEquipment(world,registered.items,registered.frontier));
 assert.equal(ix.sets.size,5);
 assert.equal(ix.find({set:'south_sea'}).length,8);
 assert.equal(ix.sets.get('south_sea').pieces.length,5);
 assert.deepEqual(ix.sets.get('south_sea').pieces[3],[2910,2907,2911]);
 assert.equal(ix.find({q:'時間超越 雙重施放'}).length,4);
 assert.equal(ix.find({q:'熔岩護體',slot:'盔甲'})[0].id,15378);
 assert.match(ix.sets.get('b1_relic').bonus.at(-1).effect,/120 秒/);
 for(const set of ix.sets.values()){
   assert.deepEqual(ids(ix.find({set:set.id})),set.pieces.flat().sort((a,b)=>a-b));
   assert.match(set.drop,/25%.*15%.*3%.*最多.*1 件/);
   for(const id of set.stages)assert.equal(ix.stage.get(id)?.region,set.region,id);
   for(const x of ix.find({set:set.id})){
     assert.equal(x.region,set.region);
     assert.deepEqual(x.monsters,[]);
     assert.deepEqual(x.direct,[]);
   }
 }
});

test('地獄套裝 18 件獨立查詢，八個遠征來源不得混入原本 487 筆擲骰候選',()=>{
 const {find,hellSets,stage,item}=createEquipmentIndex(buildEquipment(world,registered.items,registered.frontier));
 assert.deepEqual([...hellSets.keys()],['hell_crimson','hell_abyss','hell_dragon']);
 const raids=ids([...stage.values()].filter(s=>s.mode==='遠征副本'));
 assert.equal(raids.length,8);
 const hell=find({group:'hell'});
 assert.equal(hell.length,18);
 assert.deepEqual(find({source:'地獄套裝'}),hell);
 assert.deepEqual(find({source:'地獄套裝',chapter:0}),hell);
 assert.equal(find({source:'地獄套裝',chapter:6}).length,0);
 for(const s of hellSets.values()){
   assert.deepEqual(s.bonus.map(b=>b.pieces),[2,4,6]);
   assert.deepEqual(ids(find({q:s.name+'套裝'})),[...s.pieces].sort((a,b)=>a-b));
   assert.deepEqual(ids(find({set:s.id})),[...s.pieces].sort((a,b)=>a-b));
   for(const [i,id] of s.pieces.entries()){
     const x=item.get(id);
     assert.equal(x.tier,10);
     assert.equal(x.hellSet,s.id);
     assert.equal(x.base.def,[1,10,4,3,0,0][i]);
     assert.deepEqual(x.stages,raids);
     assert.deepEqual(x.monsters,[]);
     assert.deepEqual(x.direct,[]);
   }
 }
 assert.deepEqual(ids(find({q:'地獄Ⅴ 物理 業火圍巾'})),[2568]);
 assert.deepEqual(ids(find({q:'T10 兌換 魔法 封印神殿',slot:'鞋子'})),[2447]);
 assert.deepEqual(ids(find({source:'地獄套裝',slot:'盔甲',set:'hell_dragon'})),[15014]);
});

test('固有加成以有效 T 值計算，未加上強化及無際周目倍率',()=>{
 assert.equal(registered.items.filter(x=>x.stars).length,828);
 const weapon=registered.items.find(x=>x.id===1729);
 assert.deepEqual(equipmentStars(weapon),['中毒、燃燒與流血傷害 +3%','INT +1']);
 assert.deepEqual(equipmentStars(weapon,10),['中毒、燃燒與流血傷害 +30%','INT +10']);
 assert.deepEqual(equipmentStars(weapon,13),[]);
 assert.deepEqual(equipmentStars({},1),[]);
 assert.deepEqual(registered.frontier.gradeFactors,[1.15,1.32,1.49,1.66,1.83,2]);
 assert.match(registered.frontier.gradeNote,/預設關閉.*待確認/);
});

test('主戰場、世界王與 PvP 只減半無際周目增加的部分，四種區域機制另列',()=>{
 const f=registered.frontier;
 for(const mode of ['battlefield','worldBoss','pvp']){
   const result=equipmentMode(f,mode);
   assert.equal(result.limited,true);
   assert.deepEqual(result.factors,[1.075,1.16,1.245,1.33,1.415,1.5]);
 }
 assert.deepEqual(equipmentMode(f,'normal').factors,[1.15,1.32,1.49,1.66,1.83,2]);
 assert.equal(equipmentMode(f,'constructor').key,'normal');
 const tiers=f.sets.map(s=>s.bonus.find(b=>b.pieces===4));
 assert.deepEqual(tiers.slice(1).map(t=>t.mechanism.match(/^【(.+?)】/)[1]),['熔岩護體','疾風獵人','天使庇護','時間超越']);
 assert.equal(tiers[0].mechanism,undefined);
 assert.ok(tiers.every(t=>t.effect.startsWith(t.statsText)));
 assert.equal(tiers.filter(t=>t.cooldownNote).length,1);
});

test('離線瀏覽器可直接載入兩個全域函式，副本直接候選不需附會掉落怪物',()=>{
 const browser={};
 runInNewContext(read('search.js')+'\n'+read('equipment-model.js'),browser);
 const fixture={gear:{1:'測試甲',2:'測試乙',3:'測試蛋'},monsters:[{id:'m',name:'測試怪',type:'MINI',gear:[1,1],egg:3}],
   stages:[{id:'s',name:'測試關',mode:'遠征副本',chapter:0,monsters:['m'],bosses:['m'],gear:[2,2]}]};
 const ix=browser.createEquipmentIndex(JSON.parse(JSON.stringify(browser.buildEquipment(fixture))));
 assert.deepEqual(ix.monster.get('m').stages,['s']);
 assert.deepEqual(ix.item.get(1).monsters,['m']);
 assert.deepEqual(ix.item.get(1).direct,[]);
 assert.deepEqual(ix.item.get(2).direct,['s']);
 assert.deepEqual(ix.item.get(2).monsters,[]);
 assert.deepEqual(ix.item.get(2).chapters,[0]);
 assert.equal(ix.find({source:'BOSS'})[0].id,1);
 assert.equal(ix.find({source:'遠征副本'}).length,1);
 assert.equal(ix.find({source:'遠征副本'})[0].id,2);
});
