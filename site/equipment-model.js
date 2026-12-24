'use strict';

function buildEquipment(world,items=[],frontier,jobs,raidGuide){
 const {source,version,verified}=world;
 // The stage album calls the same region 馬來亞區, the set list calls it 馬來亞.
 const stages=world.stages.map(({id,name,mode,chapter,region,place,tier,tiers,bosses})=>({id,name,mode,chapter,
   ...(['一般','特殊','無際篇章'].includes(mode)&&tiers?{tiers:[...new Set(tiers)].sort((a,b)=>a-b)}:{}),
   ...(mode==='遠征副本'&&tier?{tier}:{}),
   ...(mode==='遠征副本'&&raidGuide?.perTen[id]?{boss:bosses[0],perTen:raidGuide.perTen[id]}:{}),
   ...(place?{place}:{}),
   ...(region?{region:region==='馬來亞區'?'馬來亞':region}:{})}));
 const monsters=world.monsters.map(({id,name,type})=>({id,name,type,stages:[]}));
 const monster=new Map(monsters.map(m=>[m.id,m]));
 const extras=new Map(items.map(x=>[Number(x.id),x]));
 const eggs=new Set(world.monsters.map(m=>Number(m.egg)));
 const candidates=new Map();
 // Gear and pet eggs share a name table. The table alone cannot establish a source.
 const validId=id=>Number.isSafeInteger(id)&&id>0&&!eggs.has(id);
 function include(ids,key,sourceId){
   for(const id of new Set((ids||[]).map(Number))){
     if(!validId(id))continue;
     if(!candidates.has(id))candidates.set(id,{monsters:[],direct:[]});
     candidates.get(id)[key].push(sourceId);
   }
 }
 for(const m of world.monsters)include(m.gear,'monsters',m.id);
 for(const s of world.stages){
   const residents=new Set([s.monsters,s.bosses,s.intruders,s.summons].flat());
   for(const id of residents)monster.get(id)?.stages.push(s.id);
   include(s.gear,'direct',s.id);
 }
 for(const [id,x] of extras){
   if(!validId(id)||candidates.has(id)||x.type==='寵物蛋')continue;
   if(typeof x.name!=='string'||!x.name.trim()||typeof x.slot!=='string'||!x.slot.trim())continue;
   candidates.set(id,{monsters:[],direct:[]});
 }
 const equipment=[];
 for(const [id,links] of candidates){
   const extra=extras.get(id)||{};
   // A monster being present in a stage is distinct from an item in that stage's own pool.
   const related=new Set(links.direct);
   for(const mid of links.monsters)for(const sid of monster.get(mid).stages)related.add(sid);
   // The Hell V replacement roll is separate from each stage's normal gear pool.
   if(extra.hellSet)for(const s of stages)if(s.mode==='遠征副本')related.add(s.id);
   const routes=stages.filter(s=>related.has(s.id));
   const chapters=[...new Set([...routes.map(s=>s.chapter),...(extra.region?[6]:[])])].sort((a,b)=>a-b);
   equipment.push({...extra,id,name:world.gear[id]||extra.name||'待確認',
     slot:extra.slot||'待確認',type:extra.type||'待確認',
     ...links,stages:routes.map(s=>s.id),chapters});
 }
 equipment.sort((a,b)=>a.id-b.id);
 // Only direct raid rolls qualify. Shared by the forge and job simulators.
 const raidTier=new Map(stages.filter(s=>s.mode==='遠征副本'&&s.perTen).map(s=>[s.id,s.tier]));
 const raidTiers={};
 for(const item of equipment){
   const tiers=[...new Set(item.direct.map(id=>raidTier.get(id)).filter(Boolean))].sort((a,b)=>a-b);
   if(tiers.length&&!item.starter&&!item.hellSet)raidTiers[item.id]=tiers;
 }
 return {source,version,verified,items:equipment,monsters,stages,...(frontier?{frontier}:{}),
   ...(raidGuide?{raidLevels:raidGuide.levels,raidTiers}:{}),
   ...(jobs?{jobs:jobs.map(({id,name,stage})=>({id,name,stage,
     gsType:world.gs?.groups.find(g=>g.jobs.includes(name))?.name}))}:{})};
}

// Use the same version codes as the forge and skill calculators. 11 and 12
// refer to enhanced T10, not the separate T11 lottery items.
const equipmentVersions=Array.from({length:12},(_,i)=>[i+1,i<10?'T'+(i+1):i===10?'T10・第五章':'T10・無際']);
function equipmentStars(item,version=1,scale=1,raid=false){
 if(!Number.isInteger(version)||version<1||version>equipmentVersions.length)return [];
 const factor=(item.hellSet?10:version>10?11*1.08:version+Number(raid))*scale;
 return (item.stars||[]).map(({name,value,unit=''})=>{
   const bonus=/^(STR|AGI|VIT|INT|DEX|LUK)$/.test(name)?Math.round(value*factor):Number((value*factor).toFixed(3));
   return name+' +'+bonus+unit;
 });
}

// Preserve gaps in a drop table. For example, the sewer has no T2 or T3.
function equipmentTierText(tiers){
 const parts=[];
 for(let i=0;i<tiers.length;i++){
   const start=tiers[i];
   while(tiers[i+1]===tiers[i]+1)i++;
   parts.push('T'+start+(start!==tiers[i]?'～T'+tiers[i]:''));
 }
 return parts.join('、')||'待確認';
}

// A free comparison never changes the source catalogue. Template T10 is the
// only known reference for exclusive Hell set pieces.
function gearTrial(x,{version=10,level,quality=0,refine=0,stars=0,lap=0,frontier}={}){
 const gear=typeof module==='object'&&module.exports?require('./gear-bonus.js'):HansGear;
 const defense=typeof module==='object'&&module.exports?require('./forge-defense.js'):HansDefense;
 const tier=x.hellSet?10:version;
 const difficulty=!x.hellSet&&tier<=10?level:null;
 const enhance=!x.starter&&defense.canRefineSlot(x.slot)?refine:0;
 const bound=!difficulty&&!x.hellSet&&!x.starter&&[9,10,12].includes(tier)&&lap>0?frontier?.gradeFactors?.[lap-1]:null;
 const factor=1.05**stars*defense.refineFactor(enhance)*(bound??1);
 const pending=!!x.hellSet||!!difficulty&&!Number.isFinite(difficulty.gear);
 const scale=factor*(difficulty?.gear??1);
 const attack=x.slot==='武器'&&!x.starter&&!x.hellSet?gear.weaponStats(x,tier>10?11:tier+Number(!!difficulty),quality,scale*(tier>10?1.08:1),!!difficulty):null;
 return {tier,enhance,pending,difficulty,attack,bound,lines:x.hellSet?[]:equipmentStars(x,tier,scale,!!difficulty)};
}

const equipmentQualities=['普通','優良','稀有','史詩','傳說'];
// Compare only the same pool, T and quality. The catalogue's base is a
// description. The public library gives examples for ONE random affix, shown
// on the item before the whole-piece multiplier, not three extra bonuses.
function raidEquipmentPreview(item,stage,level,quality=0){
 const pending=level?.id==='hell5'&&level.gear===null;
 if(!item.direct.includes(stage?.id)||stage.mode!=='遠征副本'||!Number.isInteger(stage.tier)||
    stage.tier<1||stage.tier>10||!level||(!pending&&!Number.isFinite(level.gear)))return null;
 const gear=typeof module==='object'&&module.exports?require('./gear-bonus.js'):HansGear;
 const defense=typeof module==='object'&&module.exports?require('./forge-defense.js'):HansDefense;
 const {tier}=stage;
 if(!Number.isInteger(quality)||!equipmentQualities[quality]||item.slot!=='武器')quality=0;
 const round=n=>Number(n.toFixed(3));
 function values(scale){
   const base=item.slot==='武器'?gear.weaponStats(item,tier+1,quality,scale,true):
     {def:defense.stats(item,{tier,raid:true},undefined,'normal',scale).stats.def};
   const stats=[];
   for(const [key,value] of Object.entries(base||{})){
     if(value)stats.push({name:key.toUpperCase(),value,unit:''});
   }
   // Keep utility bonuses too, including those outside the damage simulator.
   for(const {name,value,unit=''} of item.stars||[]){
     const raw=value*(tier+1)*scale;
     stats.push({name,value:/^(STR|AGI|VIT|INT|DEX|LUK)$/.test(name)?Math.round(raw):round(raw),unit});
   }
   return stats;
 }
 const ordinary=values(1);
 // No confirmed whole-item multiplier for V0.34.0 Hell V. Keep the base
 // comparison and the independently known affix without fabricating a total.
 const stats=pending?ordinary.map(line=>({...line,base:line.value,value:null})):
   values(level.gear).map((line,i)=>({...line,base:ordinary[i].value}));
 const roll=(tier+1)*level.affix;
 const affix=roll?{main:Math.max(1,Math.round(roll)),percent:Math.round(roll*10)/10,
   hp:Math.round(5*(tier+1)*level.affix)}:null;
 return {stats,affix,quality};
}

// Compare the actual rounded stat values of adjacent rolls. The exceptional
// T11 conversion is a different pool and never replaces the ordinary V row.
function raidEquipmentProgression(item,stage,levels,quality){
 let previous;
 return levels.map(level=>{
   const preview=raidEquipmentPreview(item,stage,level,quality);
   if(!preview){previous=null;return null}
   const stats=preview.stats.map(line=>{
     const prior=previous?.stats.find(s=>s.name===line.name&&s.unit===line.unit);
     return {...line,change:Number.isFinite(prior?.value)&&Number.isFinite(line.value)?
       Number((line.value-prior.value).toFixed(3)):null};
   });
   const row={...preview,stats,level,previous:previous?.level.label,
     increase:Number.isFinite(level.gear)?Number(((level.gear-1)*100).toFixed(3)):null};
   previous=row;
   return row;
 });
}

// The multiplier includes the base 1. Only the additional lap bonus is halved.
const equipmentModes={normal:'一般',battlefield:'主戰場',worldBoss:'世界王',pvp:'PvP'};
function equipmentMode(frontier,mode){
 const key=Object.hasOwn(equipmentModes,mode)?mode:'normal';
 const limited=key!=='normal';
 const factors=frontier.gradeFactors.map(f=>limited?Number((1+(f-1)/2).toFixed(3)):f);
 return {key,name:equipmentModes[key],limited,factors};
}

const equipmentBossTypes=new Set(['MINI','MVP','副本首領','副本小王','區域王','副王','野外王','小王','隱藏王','世界王']);
function equipmentMonsterSource(m){return equipmentBossTypes.has(m.type)?'BOSS':'一般怪物'}

function createEquipmentIndex(data){
 const index=list=>new Map(list.map(x=>[x.id,x]));
 const monster=index(data.monsters),stage=index(data.stages),item=index(data.items);
 const sets=index(data.frontier?.sets||[]);
 const hellSets=index(data.frontier?.hellSets||[]);
 const jobs=index(data.jobs||[]);
 const gear=jobs.size&&(typeof module==='object'&&module.exports?require('./gear-bonus.js'):HansGear);
 // Item captions follow the registry. The filter below also checks inherited jobs.
 const listedJobsFor=x=>{
   if(!gear)return ['待確認'];
   const names=gear.listedJobs(x).map(id=>jobs.get(id)?.name||'待確認');
   if(names.length)return names;
   return [x.slot!=='待確認'&&x.slot!=='武器'&&data.jobs.every(j=>gear.canEquip(x,j.id))?'全職業':'待確認'];
 };
 // Only a registered monster candidate on a map with a published tier
 // table, a direct raid roll, or an explicit set rule supplies a tier.
 // Joining a raid by monster appearance would invent extra loot.
 const dropTable=new Map();
 function pathsFor(x){
   if(dropTable.has(x.id))return dropTable.get(x.id);
   const paths=[];
   if(x.hellSet){
     paths.push({tier:x.tier,kind:'地獄套裝'});
   }else if(x.set){
     const set=sets.get(x.set);
     if(set)paths.push({tier:10,kind:'區域套裝',set});
   }else if(!x.starter&&!x.unavailableDrop&&!x.worldBoss){
     for(const id of x.direct){
       const s=stage.get(id);
       if(s?.mode==='遠征副本'&&s.tier)paths.push({tier:s.tier,kind:s.mode,stage:s,raid:true});
     }
     for(const id of x.monsters){
       const mob=monster.get(id);
       for(const sid of mob.stages){
         const s=stage.get(sid);
         if(!s.tiers?.length)continue;
         paths.push({kind:equipmentMonsterSource(mob),mob,stage:s});
       }
     }
   }
   dropTable.set(x.id,paths);
   return paths;
 }
 // Provenance belongs to the equipment ID, not the selected battle mode,
 // the item name, or the currently filtered subset of the catalogue.
 const versionsById=new Map();
 function availability(x){
   if(versionsById.has(x.id))return versionsById.get(x.id);
   const tiers=new Set(),boundless=new Set(),regions=new Set(),raid10=[];
   let fifth=false,registered=false;
   for(const path of pathsFor(x)){
     const s=path.stage,values=path.tier?[path.tier]:s.tiers;
     for(const n of values)tiers.add(n);
     if(path.raid&&path.tier===10)raid10.push(s.name);
     if(path.set)registered=true;
     if(s?.chapter===5&&values.includes(10))fifth=true;
     if(path.set||s?.mode==='無際篇章'){
       regions.add(path.set?.region||s.region||s.name);
       for(const n of values)boundless.add(n);
     }
   }
   const special=boundless.has(10);
   const status=registered?'無際套裝':special?'無際掉落候選':x.hellSet?'地獄套裝限定':x.starter?'初始裝備':'無際來源待確認';
   const choices=equipmentVersions.filter(([n])=>n===12?special:n===11?fifth:tiers.has(n));
   const result={tiers:[...tiers].sort((a,b)=>a-b),boundless,regions:[...regions],raid10,registered,special,status,choices};
   versionsById.set(x.id,result);
   return result;
 }
 function drops(x,{source='',chapter='',region='',dropT='',dropD=''}={}){
   const selects=(value,key)=>!value||value.split(/[,，、]/u).some(v=>v.trim()===String(key));
   const levels=data.raidLevels||[],specified=levels.find(d=>d.id===dropD);
   const highest=specified||levels.filter(d=>Number.isFinite(d.gear)).reduce((a,b)=>!a||a.gear<b.gear?b:a,null);
   const tiers=new Set(),routes=[];
   let best=null,raidTop=null,unknown=false;
   for(const path of pathsFor(x)){
     const {kind,stage:s,raid}=path,hell=kind==='地獄套裝';
     if(!selects(source,kind)&&!(hell&&selects(source,'遠征副本')))continue;
     if(!selects(chapter,s?.chapter??(hell?0:6))||!selects(region,s?.region??x.region))continue;
     if(dropD&&!raid&&!(hell&&dropD==='hell5'))continue;
     const options=path.tier?[path.tier]:s.tiers;
     // Keep the full available range visible when selecting a specific tier.
     for(const t of options)tiers.add(t);
     if(dropT&&!options.includes(+dropT))continue;
     const tier=dropT?+dropT:Math.max(...options);
     const level=raid?highest:null;
     if(hell||raid&&(!dropD||!Number.isFinite(level?.gear)))unknown=true;
     const scale=hell?null:raid?level?.gear:1;
     const row={...path,tier,level,scale};
     routes.push(row);
     if(raid&&(!raidTop||tier>raidTop.tier))raidTop=row;
     if(Number.isFinite(scale)&&(!best||(tier+Number(!!raid))*scale>(best.tier+Number(!!best.raid))*best.scale))best=row;
   }
   return {routes,tiers:[...tiers].sort((a,b)=>a-b),best,raidTop,unknown,selected:!!dropT};
 }
 // A shared map label must not extend a monster's appearances to other difficulties.
 const maps=new Map(data.stages.filter(s=>s.mode==='一般').map(s=>[s.chapter+'/'+s.name,s]));
 function dropRoutes(x){
   const groups=new Map(),unknown=[];
   const mobs=x.monsters.map(id=>monster.get(id));
   for(const m of mobs)if(!m.stages.length)unknown.push(m);
   for(const id of x.stages){
     const s=stage.get(id),residents=mobs.filter(m=>m.stages.includes(id));
     if(!residents.length)continue;
     const name=s.mode==='每日王'?s.name.replace(/^每日王・/,''):
       s.mode==='英雄'?s.name.replace(/・(?:第五章)?英雄(?:改\+\d+)?$/,''):s.name;
     const base=name===s.name?s:maps.get(s.chapter+'/'+name)||s;
     const key=JSON.stringify([base.id,residents.map(m=>m.id)]);
     if(!groups.has(key))groups.set(key,{chapter:s.chapter,area:s.region||s.place||base.place,
       monsters:residents,stages:[]});
     groups.get(key).stages.push(s);
   }
   const routes={candidates:[],instances:[],excluded:[],unknown};
   for(const row of groups.values()){
     const mode=row.stages[0].mode;
     if(mode==='劇情'||mode==='無限之塔')routes.excluded.push(row);
     else if(mode==='遠征副本'||mode==='個人副本')routes.instances.push(row);
     else routes.candidates.push(row);
   }
   routes.candidates.sort((a,b)=>a.chapter-b.chapter);
   return routes;
 }
 const search=typeof module==='object'&&module.exports?require('./search.js'):HansSearch;
 const {normalize:norm,terms}=search;
 const rows=data.items.map(x=>{
   const mobs=x.monsters.map(id=>monster.get(id)),routes=x.stages.map(id=>stage.get(id));
   const hell=hellSets.get(x.hellSet);
   const set=hell||sets.get(x.set);
   const regions=new Set([x.region,...routes.filter(s=>s.chapter===6).map(s=>s.region)].filter(Boolean));
   const sources=new Set(mobs.map(equipmentMonsterSource));
   for(const id of x.direct)sources.add(stage.get(id).mode);
   // Explicit item flags are filters, not monster or stage drop candidates.
   if(x.starter===true)sources.add('新手裝備');
   if(x.unavailableDrop===true)sources.add('怪物不掉落');
   if(x.set)sources.add('區域套裝');
   if(hell){sources.add('地獄套裝');sources.add('遠征副本')}
   if(x.worldBoss)sources.add('世界王限定');
   if(!sources.size)sources.add('來源待確認');
   const fields=[x.id,x.name,x.slot,x.type,x.rarity,x.effect,x.desc,x.note,x.stats,...sources,
     ...(hell?['地獄 V','地獄5','地獄五','地獄Ⅴ','T10',hell.target,hell.name+'套裝','兌換',...routes.map(s=>monster.get(s.boss)?.name)]:[]),
     x.appearance?.name,x.appearance?.id,...regions,regions.has('馬來亞')?'馬來亞區':null,x.element&&x.element+'屬性',x.worldBoss,set?.name,set?.drop,
     ...((set?.bonus||[]).flatMap(b=>[b.effect,b.mechanism,b.cooldownNote])),...(x.stars||[]).map(s=>s.name),
     ...((set?.stages||[]).map(id=>stage.get(id)?.name)),
     Number.isInteger(x.slots)?x.slots+'洞':null,
     ...mobs.flatMap(m=>[m.id,m.name,m.type]),...routes.flatMap(s=>[s.id,s.name,s.mode,s.place]),
     ...x.chapters.flatMap(n=>n===6?['無際篇章']:n?['第'+n+'章','第'+('一二三四五'[n-1]||n)+'章']:['跨章','其他'])];
   const text=fields.flat().filter(v=>v!=null).map(norm).join(' ');
   return {x,sources,regions,text,count:hell?routes.length:x.monsters.length+x.direct.length};
 });
 function find({q='',chapter='',slot='',type='',source='',sort='id',region='',element='',group='',set='',job=''}={}){
   const words=terms(q);
   const [chapters,slots,types,sources,regions,elements]=[chapter,slot,type,source,region,element].map(value=>
     new Set(String(value).split(/[,，、]/u).map(v=>v.trim()).filter(Boolean)));
   const result=rows.filter(({x,text,sources:origin,regions:areas})=>
     (!jobs.has(job)||gear.canEquip(x,job))&&
     (!group||(group==='new'&&(x.region||x.worldBoss))||(group==='weapon'&&x.element)||
       (group==='shield'&&x.region&&x.slot==='盾牌')||(group==='set'&&x.set)||(group==='hell'&&x.hellSet))&&
     (!set||set===x.set||set===x.hellSet)&&(!elements.size||elements.has(x.element))&&
     (!regions.size||[...areas].some(n=>regions.has(n)))&&
     (!chapters.size||x.chapters.some(n=>chapters.has(String(n))))&&
     (!slots.size||slots.has(x.slot))&&(!types.size||types.has(x.type))&&
     (!sources.size||[...origin].some(v=>sources.has(v)))&&
     search.matches(words,text,x.id));
   result.sort((a,b)=>{
     if(sort==='sources'&&a.count!==b.count)return b.count-a.count;
     if(sort==='name'&&a.x.name!==b.x.name)return a.x.name.localeCompare(b.x.name,'zh-Hant-TW');
     return a.x.id-b.x.id;
   });
   return result.map(row=>row.x);
 }
 // 材料在背包另列，不併入裝備筆數，也不當作裝備掉落。
 function findMaterials(q){
   const words=terms(q);
   return (data.frontier?.forge?.materials||[]).filter(m=>{
     const text=norm([m.id,m.name,m.region,m.type].join(' '));
     return search.matches(words,text,m.id);
   });
 }
 return {find,findMaterials,monster,stage,item,sets,hellSets,listedJobsFor,dropRoutes,drops,availability};
}

// Additional fixed lines outside the combat calculators. Item definitions
// superseded by the drop table have already lost their original bonuses.
const equipmentExtras={
  1504:[['命中暈眩機率',2]],1722:[['額外投射物',1,'']],13160:[['額外投射物',1,'']],
  2214:[['拾取範圍',10]],2252:[['範圍',5]],2260:[['投射物速度',8]],2291:[['低血量傷害',15]],
  2296:[['範圍',6]],2320:[['Zeny',10],['經驗值',5]],2678:[['範圍',5]],5012:[['經驗值',10]],5013:[['範圍',10]]
};
// Effective T1–T10 only. The catalogue's base fields describe the item, not
// its battle values. Apply the verified whole-item scale before rounding.
function equipmentPowerStats(item,tier,quality,scale=1,raid=false){
 if(!item||item.starter||!Number.isSafeInteger(item.id)||item.id<=0||
    !Number.isInteger(tier)||tier<1||tier>10||item.hellSet&&tier!==10||
    !Number.isInteger(quality)||quality<0||quality>4||!Number.isFinite(scale)||scale<=0)return null;
 const gear=typeof module==='object'&&module.exports?require('./gear-bonus.js'):HansGear;
 const defense=typeof module==='object'&&module.exports?require('./forge-defense.js'):HansDefense;
 const grade=tier+Number(raid);
 const weapon=item.slot==='武器'?gear.weaponStats(item,grade,quality,scale,raid):{};
 if(!weapon)return null;
 const {atk=0,matk=0}=weapon;
 const def=defense.stats(item,{tier,raid},undefined,'normal',scale).stats.def||0;
 // Read only fixed lines from each engine. Their full stats already include
 // a subset of ★ bonuses, which would otherwise be counted twice.
 const labels={general:'傷害',undead:'對頭目與不死系傷害',crit:'暴擊率',haste:'急速',castHaste:'詠唱急速',
   armor:'護甲',hp:'最大 HP',hpPct:'最大 HP',dr:'減傷',regen:'每秒回復 HP',flee:'閃避',move:'移動速度',potion:'肉類回復量'};
 const lines=new Map();
 function add(name,raw,unit=''){
   if(!name||!Number.isFinite(raw))return;
   const key=name+unit;
   lines.set(key,{name,unit,raw:Number(((lines.get(key)?.raw||0)+raw).toFixed(10))});
 }
 for(const {name,value,unit} of item.stars||[])if(Number.isFinite(value))add(name,value*grade,unit);
 for(const fixed of [gear.fixedBonuses(item.id),defense.fixedBonuses(item.id)]){
   for(const [key,value] of Object.entries(fixed))add(labels[key],value,['hp','armor','regen'].includes(key)?'':'%');
 }
 for(const [name,raw,unit='%'] of equipmentExtras[item.id]||[])add(name,raw,unit);
 // Some accessories have only the tier and quality contribution.
 if(!atk&&!matk&&!def&&!lines.size&&!item.base)return null;
 const bonuses=Array.from(lines.values(),({name,unit,raw})=>({
   name,value:/^(STR|AGI|VIT|INT|DEX|LUK)$/.test(name)?Math.round(raw*scale):Number((raw*scale).toFixed(3)),unit,raw
 }));
 return {atk,matk,def,bonuses};
}

// HANS V0.34.0, empty sockets and no random rolls. The item score weights
// raw bonuses before scaling. Only attack and defense round before scoring.
const equipmentGS=(()=>{
 const shared={
   STR:1,AGI:1.5,VIT:1.5,INT:1,DEX:1.5,LUK:1.5,護甲:4,'最大 HP':.25,'每秒回復 HP':12,額外投射物:30,
   '最大 HP%':180,'減傷%':250,'範圍%':100,'急速%':250,'傷害%':250,'移動速度%':120,'閃避%':220,
   '暴擊率%':180,'暴擊傷害%':50,'命中暈眩機率%':120,'低血量傷害%':40,'拾取範圍%':40,
   '對頭目與不死系傷害%':70,'中毒、燃燒與流血傷害%':80,'肉類回復量%':20,'Zeny%':30,'經驗值%':60,
   '投射物速度%':0,'攻擊距離%':0,'詠唱急速%':40,atk:1.2,matk:.3
 };
 const weights={
   近戰:{...shared,STR:3,'攻擊距離%':80},
   魔法:{...shared,atk:.2,matk:1.2,STR:.3,INT:3,DEX:2.5,'詠唱急速%':180},
   遠程:{...shared,DEX:3,額外投射物:50,'投射物速度%':40}
 };
 const defWeight=250*(21/(21+80)-20/(20+80));
 function rate(item,tier,quality,scale=1,raid=false){
   const stats=equipmentPowerStats(item,tier,quality,scale,raid);
   if(!stats)return null;
   const gear=typeof module==='object'&&module.exports?require('./gear-bonus.js'):HansGear;
   const two=gear.isTwoHanded(item),grade=3*(tier+Number(raid))*(1+.25*quality);
   const score={};
   for(const [type,w] of Object.entries(weights)){
     let innate=0;
     for(const {name,unit,raw} of stats.bonuses){
       const k=w[name+unit];
       if(!Number.isFinite(k))return null;
       innate+=raw*k/(unit==='%'?100:1);
     }
     const main=stats.atk*w.atk+stats.matk*w.matk+stats.def*defWeight;
     const base=Math.max(0,Math.round(main+innate*scale+grade));
     score[type]=two?Math.round(base*1.75):base;
   }
   return {stats,score,two};
 }
 const defaults={pool:'all',pd:'hell4',pt:'10',pq:'4',ps:'auto',pr:'',metric:'gs'};
 const fields={gs:'GS 高到低',low:'GS 低到高',gain:'GS 增量',atk:'物理攻擊',matk:'魔法攻擊',def:'防禦'};
 const attrs=Object.keys(shared).filter(k=>!['atk','matk'].includes(k));
 const pools={all:'全部',plain:'非地獄裝',hell:'地獄裝',nightmare:'惡夢裝',sets:'地獄套裝'};
 function settings(data,input={}){
   const out={...defaults};
   if(Object.hasOwn(pools,input.pool))out.pool=input.pool;
   if(data.raidLevels.some(d=>d.id===input.pd&&d.id.startsWith('hell')))out.pd=input.pd;
   if(/^(?:[1-9]|10)$/.test(input.pt))out.pt=String(input.pt);
   if(/^[0-4]$/.test(input.pq))out.pq=String(input.pq);
   if(Object.hasOwn(weights,input.ps))out.ps=input.ps;
   if(data.stages.some(s=>s.id===input.pr&&s.mode==='遠征副本'))out.pr=input.pr;
   if(Object.hasOwn(fields,input.metric)||attrs.includes(input.metric))out.metric=input.metric;
   return out;
 }
 function value(result,type){
   if(!result)return null;
   return result.score[type]??Math.max(...Object.values(result.score));
 }
 function rank(data,items,input={}){
   const config=settings(data,input),{pool,pd,pt,pq,ps,pr,metric}=config;
   const type=ps==='auto'?data.jobs.find(j=>j.id===input.job)?.gsType||'最高':ps;
   const raids=data.stages.filter(s=>s.mode==='遠征副本').sort((a,b)=>b.tier-a.tier);
   const level=data.raidLevels.find(d=>d.id===(pool==='nightmare'?'nightmare':pd));
   const rows=[];
   for(const item of items){
     let source;
     const onlyRaid=pool==='hell'||pool==='nightmare';
     if(onlyRaid||pool==='all')source=raids.find(s=>(!onlyRaid||!pr||pr===s.id)&&item.direct.includes(s.id));
     if(onlyRaid&&!source||pool==='plain'&&item.hellSet||pool==='sets'&&!item.hellSet)continue;
     const tier=item.hellSet?10:source?.tier??Number(pt),quality=Number(pq);
     const base=rate(item,tier,quality,1,!!source);
     const scale=item.hellSet?null:source?level.gear:1;
     const result=scale===1?base:scale==null?null:rate(item,tier,quality,scale,!!source);
     const gs=value(result,type),ordinary=value(base,type);
     const gain=source&&gs!=null&&ordinary!=null?gs-ordinary:null;
     // Never order an unconfirmed Hell V roll by an ordinary score.
     // In the dedicated set view compare only like-for-like T10 templates.
     const compared=pool==='sets'?base:result;
     let strength=value(compared,type);
     if(metric==='gain')strength=gain;
     if(['atk','matk','def'].includes(metric)){
       if(!base?.stats[metric])continue;
       strength=compared?.stats[metric]??null;
     }
     if(attrs.includes(metric)){
       const matches=b=>b.name+b.unit===metric;
       if(!base?.stats.bonuses.some(matches))continue;
       strength=compared?.stats.bonuses.find(matches)?.value??null;
     }
     if(metric==='gain'&&!source)continue;
     rows.push({item,source,level:source?level:null,tier,quality,type,base,result,gs,ordinary,gain,strength,metric});
   }
   rows.sort((a,b)=>(a.strength==null)-(b.strength==null)||
     (metric==='low'?a.strength-b.strength:b.strength-a.strength)||a.item.id-b.item.id);
   let place=0;
   rows.forEach((row,i)=>{
     if(row.strength==null){row.place=null;return}
     if(!i||row.strength!==rows[i-1].strength)place=i+1;
     row.place=place;
   });
   return rows;
 }
 return {rate,rank,value,defaults,settings,fields,attrs,pools,types:Object.keys(weights)};
})();
// Compare one fixed six-stat line. Never extrapolate from a rounded item tooltip
// or apply a random affix multiplier to the whole piece.
const equipmentCompare=(()=>{
 const attributes=['VIT','STR','AGI','INT','DEX','LUK'];
 const defaults={part:'頭飾（上）',stat:'VIT',tier:'8',refine:'10',stars:'6',bdTier:'12',bdLap:'0'};
 const actual=['normal10','hell4','hell5','bound'];
 const defense=()=>typeof module==='object'&&module.exports?require('./forge-defense.js'):HansDefense;
 const hasStat=(item,stat)=>!item.starter&&!item.hellSet&&item.stars?.some(line=>line.name===stat&&line.value===1&&!line.unit);
 function settings(data,input={}){
   const out={...defaults};
   if(data.items.some(x=>x.slot===input.part))out.part=input.part;
   if(attributes.includes(input.stat))out.stat=input.stat;
   if(data.stages.some(s=>s.mode==='遠征副本'&&String(s.tier)===String(input.tier)))out.tier=String(input.tier);
   for(const k of ['refine','stars'])if(/^(?:[0-9]|10)$/.test(input[k]))out[k]=String(input[k]);
   if(!defense().canRefineSlot(out.part))out.refine='0';
   if(['9','10','12'].includes(String(input.bdTier)))out.bdTier=String(input.bdTier);
   if(/^[0-6]$/.test(input.bdLap))out.bdLap=String(input.bdLap);
   if(Number(input.rate)>=1&&Number(input.rate)<=3)out.rate=String(Number(input.rate));
   for(const k of actual)if(/^(?:0|[1-9]\d{0,3})$/.test(input[k]))out[k]=String(input[k]);
   if(out.bdLap==='0')delete out.bound;
   return out;
 }
 function compare(data,input={}){
   const config=settings(data,input),{part,stat,refine,stars}=config,tier=Number(config.tier);
   const stages=data.stages.filter(s=>s.mode==='遠征副本'&&s.tier===tier);
   const raid=data.items.filter(x=>x.slot===part&&hasStat(x,stat)&&stages.some(s=>x.direct.includes(s.id)));
   const starFactor=1.05**Number(stars),refineFactor=defense().refineFactor(Number(refine));
   const rows=[],bd=Number(config.bdTier),lap=Number(config.bdLap);
   const boundRate=lap?data.frontier?.gradeFactors?.[lap-1]:null;
   const boundItems=[];
   if(lap){
     const index=createEquipmentIndex(data);
     for(const x of data.items){
       if(x.slot!==part||!hasStat(x,stat))continue;
       const src=index.availability(x);
       if(bd===12?src.registered:!src.registered&&src.boundless.has(bd))boundItems.push(x);
     }
   }
   function add(id,label,t,scale){
     const raw=scale>0?(t+Number(id.startsWith('hell')))*starFactor*scale:null;
     const base=raw===null?null:Math.round(raw);
     const estimate=raw===null?null:Math.round(raw*refineFactor);
     const manual=config[id]!==undefined;
     const value=manual?Number(config[id]):estimate;
     const eligible=id!=='reference'&&value!=null&&(id==='normal10'||manual||(id==='bound'?boundItems.length>0:raid.length>0));
     rows.push({id,label,t,base,estimate,manual,value,eligible});
   }
   if(tier!==10)add('reference','一般 T'+tier,tier,1);
   add('normal10','一般 T10',10,1);
   for(const id of ['hell4','hell5']){
     const level=data.raidLevels.find(d=>d.id===id);
     const pending=id==='hell5'&&level?.gear==null;
     add(id,(level?.label||'地獄')+' T'+tier,tier,pending?Number(config.rate||1):level?.gear);
     if(pending){
       const row=rows.at(-1);
       row.baseline=!row.manual&&!config.rate;
       row.customRate=!row.manual&&config.rate;
       if(row.baseline)row.eligible=false;
     }
   }
   if(lap)add('bound',(bd===12?'T10・無際':'無際 T'+bd)+' 第'+lap+'階',bd===12?11:bd,boundRate*(bd===12?1.08:1));
   const normal=rows.find(r=>r.id==='normal10').value;
   const best=Math.max(...rows.filter(r=>r.eligible).map(r=>r.value));
   for(const row of rows){
     row.delta=row.value==null?null:row.value-normal;
     row.winner=row.eligible&&row.value===best;
   }
   const gear=typeof module==='object'&&module.exports?require('./gear-bonus.js'):HansGear;
   const target=lap?rows.find(r=>r.id==='bound'):rows.find(r=>r.id==='normal10');
   const needed=gear.catchUpRate(rate=>Math.round((tier+1)*starFactor*rate*refineFactor)>=target.value);
   return {config,rows,raid,stages,normal,best,boundItems,boundRate,target,needed,canRefine:defense().canRefineSlot(part)};
 }
 return {attributes,defaults,actual,settings,compare,hasStat};
})();
if(typeof module==='object'&&module.exports)module.exports={buildEquipment,createEquipmentIndex,equipmentStars,equipmentTierText,gearTrial,equipmentMode,raidEquipmentPreview,raidEquipmentProgression,equipmentPowerStats,equipmentGS,equipmentCompare};
