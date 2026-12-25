'use strict';
// The same index powers offline navigation, full-text search and validation.
function createAtlas(data,history,defaultLap=1){
 const ui=typeof module==='object'&&module.exports?require('./card-ui.js'):CardUI;
 const {stages,monsters,cards,sets,gear,sprites}=data;
 const gs=(typeof module==='object'&&module.exports?require('./gs.js'):createCardGS)(data.gs.groups,data,false,defaultLap);
 const level=gs.level;
 const byId=list=>new Map(list.map(x=>[x.id,x]));
 const monster=byId(monsters),card=byId(cards),stageById=byId(stages);
 const tabs={stages:'關卡',monsters:'怪物',cards:'卡片'};
 const unique=arr=>[...new Set(arr)];
 const esc=x=>String(x??'待確認').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const search=typeof module==='object'&&module.exports?require('./search.js'):HansSearch;
 const norm=search.normalize;
 const chapter=n=>n===6?'無際篇章':n==='raid'?'遠征副本':n?'第'+'一二三四五'[n-1]+'章':'跨章／其他';
 const time=t=>t==null?'待確認':Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
 const number=n=>n==null?'待確認':n.toLocaleString('zh-TW');
 const roster={stages,monsters,cards};
 const name=x=>x?.name==='待確認'?'待確認 · '+x.id:x?.name??'待確認';
 const residents=s=>unique([...s.monsters,...s.bosses,...s.intruders,...s.summons]);
 const where=new Map(monsters.map(x=>[x.id,[]])),mapped=new Map(monsters.map(x=>[x.id,[]]));
 const sources=new Map(cards.map(c=>[c.id,[]]));
 for(const c of cards)mapped.get(c.monsterId)?.push(c);
 const npcOnly=c=>[4463,4998].includes(c.id);
 const originals=s=>['一般','特殊'].includes(s.mode);
 const available=new Map(stages.map(s=>{
   const occupants=residents(s);
   for(const id of occupants)where.get(id)?.push(s);
   const ids=new Set((s.cards||[]).map(n=>s.mode==='遠征副本'?n-6000000:n));
   if(originals(s)||s.chapter===6)for(const id of occupants)for(const c of mapped.get(id)){
     if((!c.monster?.startsWith("ab_")||s.mode==="一般")&&!npcOnly(c)&&!c.sources.includes('英雄')&&c.chapters.includes(s.chapter))ids.add(c.id);
   }
   for(const id of ids)sources.get(id)?.push(s);
   return [s.id,[...ids].map(n=>card.get(n))];
 }));
 const role=(s,id)=>s.hosts?.includes(id)?'宿主':s.intruders.includes(id)?'闖入':s.duo.includes(id)?'雙王':
   s.bossType&&s.bosses.at(-1)===id?s.bossType:s.bosses.includes(id)?'BOSS':s.summons.includes(id)?'召喚':monster.get(id).type;
 const timing=(s,id)=>s.intruders.includes(id)?s.intruderAt:s.bossTimes[s.bosses.indexOf(id)];
 const equipmentLinks=(ids,suffix='')=>pills((ids||[]).map(id=>'<a class="pill" href="./equipment.html#equipment/'+id+esc(suffix)+'">'+esc(gear[id])+'</a>'));
 const items=ids=>(ids||[]).map(n=>gear[n]??'待確認');
 const elementText=x=>x?.element?x.element+'屬性'+(x.elementLv?' Lv.'+x.elementLv:''):'';
 const attacks=s=>unique((s.recommendations||[]).flatMap(r=>r.attack));
 const stageTitle=s=>{
   const zone=data.frontier?.zones[s.region];
   return [s.name,s.place,s.region,s.mode,chapter(s.chapter),s.id,zone?.key,zone?.inKey];
 };
 const index={};
 const catalog=(kind,x)=>{
   let chapters=[],classes=[],fields=[],effects=[],gains=[],effectText='';
   if(kind==='stages'){
     chapters=[x.chapter];classes=[x.mode,x.region,x.bossType].filter(Boolean);
     const zone=data.frontier?.zones[x.region];
     fields=[...stageTitle(x),x.duoName,x.combat,x.note,...(x.zones||[]),...items(x.gear),...(x.ores||[]),
       ...(zone?.drops||[]),zone?'屬性石':'',...attacks(x).flatMap(t=>[t+'攻',t+'屬性攻擊']),
       ...(x.heroMids||[]).concat(x.heroMidExtra,x.heroPre).filter(Boolean).map(e=>name(monster.get(e.id))),
       ...residents(x).flatMap(id=>[name(monster.get(id)),id,role(x,id),elementText(monster.get(id))]),...available.get(x.id).flatMap(c=>[c.id,c.name])];
   }else if(kind==='cards'){
     chapters=[...x.chapters];
     if(x.raidStage)chapters.push('raid');
     if(!chapters.length)chapters.push(0);
     classes=[x.rarity,...x.sources,...(x.sets.length?['套裝組合']:[]),...(x.effect?['特殊效果']:[])];
     const v=gs.preview(x);
     const attributes={stats:ui.splitStats(v.stats)};
     effects=gs.effectTags(attributes);gains=gs.effectTags(attributes,true);
     const body=v.effect?.replace(/^【[^】]+】/u,'')||'';
     const plain=body?ui.readable(x.id,body):'';
     const help=body?ui.explanation(x.id,body):'';
     const record=ui.cardText(x,v);
     effectText=norm([v.effect,record.search].join(' '));
     fields=[search.cardTerms(x,v.stats),...ui.damageTypes(x),gs.category(x),x.slot,x.monster,x.monsterId,x.monsterId?name(monster.get(x.monsterId)):'',v.stats,v.effect,record.search,ui.plainNote(x,record,v),plain,help,v.tag,...x.sets,...x.notes,...sources.get(x.id).flatMap(stageTitle)];
     if(x.region)fields.push('卡片回收員');
   }else{
     const routes=where.get(x.id);
     chapters=unique(routes.map(s=>s.chapter));
     classes=unique([x.type,...routes.flatMap(s=>[s.region,s.mode==='一般'?'一般關卡':s.mode,role(s,x.id)]),...(x.egg?['寵物蛋']:[]),...(x.achievement?['擊殺成就']:[])].filter(Boolean));
     fields=[x.level,x.race,x.size,elementText(x),x.achievement?.name,...items(x.gear),gear[x.egg],...routes.flatMap(stageTitle),...mapped.get(x.id).flatMap(c=>[c.id,c.name])];
   }
   if(x.id==='wb_lost_dragon')fields.push(gear[19295],'黃龍天翼','19104','19295');
   const haystack=[x.name,x.id,x.region,x.note,...fields,...classes,...chapters.map(chapter)].filter(v=>v!=null&&v!=='').map(norm).join(' ');
   return {x,classes,chapters,haystack,effects,gains,effectText};
 };
 let indexedGrade;
 function searchIndex(kind){
   if(kind==='cards'&&indexedGrade!==gs.summary){
     indexedGrade=gs.summary;
     delete index.cards;
   }
   return index[kind]??=roster[kind].map(x=>catalog(kind,x));
 }
 function find(kind,{chapter:ch='',region='',type='',slot='',q='',sort='',categories='',tag='',rarity='',proc='',positive='',damage='',build=''}={}){
   const words=search.terms(q),phrase=kind==='cards'?norm(proc.trim()):'';
   const chapters=ch===''?null:new Set(String(ch).split(',').map(v=>v==='raid'?v:Number(v)));
   const [groups,slots,effects,ranks]=[categories,slot,tag,rarity].map(v=>kind==='cards'&&v?new Set(v.split(',')):null);
   const regions=region?new Set(region.split(',')):null;
   const damageFilters=kind==='cards'&&damage?new Set(damage.split(',')):null;
   const builds=kind==='cards'&&build?new Set(build.split(',')):null;
   const matches=searchIndex(kind).filter(row=>(!builds||search.cardBuilds(row.x.id).some(t=>builds.has(t)))&&(!damageFilters||ui.damageTypes(row.x).some(t=>damageFilters.has(t)))&&(!phrase||row.effectText.includes(phrase))&&
    (!regions||regions.has(row.x.region))&&(!groups||groups.has(gs.category(row.x)))&&(!ranks||ranks.has(row.x.rarity))&&
    (!chapters||row.chapters.some(n=>chapters.has(n)))&&(!type||row.classes.includes(type))&&
    (!slots||slots.has(row.x.slot))&&(!effects||(positive==='1'?row.gains:row.effects).some(t=>effects.has(t)))&&
    search.matches(words,row.haystack,kind==='cards'?row.x.id:null)).map(row=>row.x);
   if(kind!=='cards')return matches;
   const ranked=rows=>words.length?rows.sort((a,b)=>search.cardRank(words,b)-search.cardRank(words,a)):rows;
   if(!sort||sort==='id')return ranked(matches.sort((a,b)=>a.id-b.id));
   if(sort==='chapter')return ranked(matches.sort((a,b)=>(a.chapters[0]||99)-(b.chapters[0]||99)||a.id-b.id));
   if(sort==='name'||sort==='slot')return ranked(matches.sort((a,b)=>a[sort].localeCompare(b[sort],'zh-Hant-TW')||a.id-b.id));
   return ranked(gs.order(matches,sort,x=>gs.preview(x).scores));
 }
 const chapterOptions=kind=>(kind==='cards'?[1,2,3,4,5,6,'raid',0]:[1,2,3,4,5,6,0])
   .map(n=>[String(n),n===0&&kind==='cards'?'其他':chapter(n)]);
 function options(kind){
   return {chapter:chapterOptions(kind),
     type:unique(searchIndex(kind).flatMap(row=>row.classes)).map(t=>[t,kind==='monsters'&&t==='一般'?'一般怪物':t])};
 }
 function media(x,isCard=false){
   if(!x)return;
   if(isCard){
     // The gift shares the Fallen Bishop illustration only. Keep its own stats and card ID.
     const art=x.id===94441?card.get(4441):x;
     if(!art?.image)return;
     return {key:'c-'+x.id,path:'cards/'+art.id+'.png',size:art.image,card:true,alt:name(art),shared:art.id!==x.id};
   }
   if(sprites[x.sprite])return {key:'m-'+x.id,path:'sprites/'+x.sprite+'.png',...sprites[x.sprite],alt:name(x)};
 }
 const {frameHTML,mediaURL}=typeof module==='object'&&module.exports?require('./portraits.js'):HansPortraits;
 const tag=(v,t='')=>'<span class="tag '+t+'">'+esc(v)+'</span>';
 const tags=arr=>'<div class="tags">'+arr.join('')+'</div>';
 const pill=(kind,x,suffix='',query='')=>'<a class="pill" href="#'+kind+'/'+esc(x.id+query)+'">'+esc(name(x))+(suffix?'<b>'+esc(suffix)+'</b>':'')+'</a>';
 const route=(kind,x,left,right,query='')=>'<a class="route" href="#'+kind+'/'+esc(x.id+query)+'"><b>'+esc(left)+'</b><span>'+esc(name(x))+'</span><small>'+esc(right)+' ›</small></a>';
 const pending='<p class="sub">待確認</p>';
 const group=(label,body)=>'<h3>'+esc(label)+'</h3>'+(body||pending);
 const pills=rows=>rows.length?'<div class="pills">'+rows.join('')+'</div>':'';
 const chips=rows=>rows.length?'<div class="chips">'+rows.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>':'';
 const stats=rows=>'<dl class="stats">'+rows.map(([a,b])=>'<div><dt>'+esc(a)+'</dt><dd>'+esc(b)+'</dd></div>').join('')+'</dl>';
 const para=(s,cl='sub')=>s?'<p class="'+cl+'">'+esc(s)+'</p>':'';
 const img=(info,mini=false)=>{
   if(!info)return '';
   const mark='<div class="frame'+(info.card?' card':'')+'" data-image="'+esc(info.key)+'" data-mini="'+(mini?'1':'0')+'"></div>';
   const caption=info.shared?'與「'+info.alt+'」共用卡圖':info.alt+(info.card?' · 卡圖':' · 待機');
   return mini?mark:'<figure>'+mark+'<figcaption>'+esc(caption)+'</figcaption></figure>';
 };
 const screen=infos=>infos.some(Boolean)?'<div class="media">'+infos.map(i=>img(i)).join('')+'</div>':'';
 const focusCard=c=>[...c.sources,c.rarity,c.slot].join(' · ');
 const cta=(label,t)=>'<div class="line"><em>'+esc(label)+'</em>'+esc(t||'待確認')+'</div>';
 const rank=x=>tag(x,/MVP|王|首領/.test(x)?'rare':'');
 const listNames=list=>list.length?list.slice(0,2).map(name).join('、')+(list.length>2?' 等 '+list.length+' 筆':''):'';
 const preview=x=>x.bosses.length?monster.get(x.bosses.at(-1)):monster.get(x.monsters[0]);
 const hints=(x,kind)=>kind==='cards'?x.chapters.map(chapter).join('、')||x.sources.join('、'):
  kind==='stages'?x.region||chapter(x.chapter):x.level?'Lv. '+x.level:x.type;
 function tile(kind,x,images=false,suffix='',view={}){
   let picture,top='',sub='',bottom='',effect='';
   if(kind==='stages'){
     picture=media(preview(x));
     top=tag(x.mode,x.hero?'rare':'')+' '+(x.levels?'Lv. '+esc(x.levels):'');
     sub=[x.place,x.gsMin!=null?'戰力 '+number(x.gsMin):'',x.runLength?'基準 '+time(x.runLength):''].filter(Boolean).join(' · ');
     if(x.recommendations?.length)effect=cta('建議攻擊屬性',attacks(x).join('、'));
     bottom=cta(x.bossType||(x.mode==='每日王'?'輪替候選':'關卡首領'),name(preview(x))+(x.duo.length?' · 雙王':'')+(x.intruders.length?' · 闖入 '+name(monster.get(x.intruders[0])):''));
   }else if(kind==='cards'){
     const c=ui.atGrade(x,gs);
     c.boss=monster.get(x.monsterId)?.name??(x.sources.includes('英雄')?'帶英雄詞綴的精英':'無對應怪物');
     c.stage=x.id===94441?'信件補償':npcOnly(x)?'節慶 NPC 抽獎':listNames(sources.get(x.id))||x.sources.join('、')||'待確認';
     const art=images&&media(x,true)?'<span class="picture card" data-image="c-'+x.id+'" data-mini="1"></span>':images?'<span class="picture card">原卡圖待確認</span>':'';
     return ui.card(c,{...view,art,gs,history,href:'#cards/'+x.id+suffix});
   }else{
     picture=media(x);
     top=rank(x.type)+(x.element?' '+tag(elementText(x),'special'):'')+(x.egg?' '+tag('蛋','special'):'');
     sub=listNames(where.get(x.id));
     const list=mapped.get(x.id);
     bottom=list.length?cta('關聯卡片',listNames(list)):cta('裝備',items(x.gear).slice(0,2).join('、'));
   }
   return '<a class="tile" href="#'+kind+'/'+esc(x.id)+suffix+'"><div class="tiletop"><span>'+top+'</span><small>'+esc(hints(x,kind))+'</small></div>'+
     '<div class="lead">'+(images?img(picture,true):'')+'<div><h2>'+esc(name(x))+'</h2><p>'+esc(sub)+'</p></div></div>'+effect+bottom+'</a>';
 }
 const basicRule='一般卡於結算時統一擲卡。遊戲圖書館以六個難度滑桿的幾何平均舉例，5、10、20 倍時首領卡與蛋的機率分別為 2%、5%、7.5%。實際個別掉率待確認，尋寶率不增加這項機率。';
 const raidRule='普通副本卡屬性為原卡 4.2 倍，有特殊能力時按 1.6 倍計算。圖書館列出王卡 20～35%、有專屬卡的精英每隻 8%。團隊掉落後另擲骰分配，個人取得率待確認。惡夢以上精英與中王的難度卡須通關後才擲骰。';
 const heroDifficulty=s=>s.hero===1?'英雄':'英雄改+'+(s.hero-1);
 // HANS V0.33.1 / V0.33.2 public expedition guide. HP is in 億, indexed by
 // difficulty. Normal and Hell V have no fixed public value. The first zone
 // has two spawn pools, then each remaining zone has one. Times are zone-local.
 const raidMaps={
   raid_r1:{hardMinutes:15,bossYi:[null,16000,24000,29000,32000,35000,null],hell5:'死神標記',perTen:6,room:'王房',phase:60,
     targets:{orc_lord:2,raid_flower:4},summon:['orc_warrior',6],
     base:[[55000,190],[60000,200],[60000,210],[60000,210]],
     waves:['orc_baby orc_warrior',
            'orc_warrior orc_archer orc_baby orc_zombie',
            'orc_warrior orc_archer orc_zombie',
            'orc_warrior orc_zombie orc_archer orc_lady',
            'orc_warrior orc_baby']},
   raid_r2:{hardMinutes:15,bossYi:[null,27000,39000,44000,52000,81000,null],hell5:'死神標記',perTen:6,room:'王房',phase:60,
     targets:{md_octopus_leg:2},summon:['md_octopus',4],
     base:[[140000,360]],
     waves:['md_octopus kukre marse',
            'md_octopus marse obeaune merman strouf',
            'merman strouf md_octopus marine_sphere obeaune',
            'md_octopus kukre']},
   raid_r3:{hardMinutes:15,bossYi:[null,18000,25000,30000,40000,51000,null],hell5:'王護盾',perTen:6,room:'王房',phase:40,
     targets:{raid_toy_captain:2,raid_giftbox:3},summon:['cruiser',6],
     base:[[320000,560]],
     waves:['cookie christmas_goblin teddy_bear',
            'cruiser teddy_bear myst_case cookie christmas_cookie',
            'cruiser teddy_bear siroma christmas_goblin',
            'myst_case teddy_bear cookie snowier',
            'teddy_bear cruiser']},
   raid_r4:{hardMinutes:20,bossYi:[null,23000,29000,33000,37000,45000,null],hell5:'冥界之鐘',perTen:6,room:'王房',phase:40,
     targets:{nydhog_memory1_1:2,nydhog_memory1_2:2},summon:['novus',6],
     base:[[550000,770]],
     waves:['novus novus_novus dragon_egg',
            'novus novus_novus ferus acidus hydrolancer',
            'ferus_ferus acidus_acidus novus_novus',
            'ferus acidus novus_novus hydrolancer',
            'novus novus_novus']},
   raid_r5:{hardMinutes:20,bossYi:[null,12000,18000,24000,26000,36000,null],hell5:'共用復活有限',perTen:6,room:'王房',phase:40,
     targets:{faceworm_dark:3},
     base:[[1000000,1100]],
     waves:['faceworm_larva faceworm',
            'faceworm faceworm_larva chimera',
            'faceworm_larva',
            'faceworm faceworm_larva',
            'faceworm_larva']},
   raid_r6:{hardMinutes:25,bossYi:[null,84000,160000,200000,250000,280000,null],hell5:'王房瘴氣',perTen:6,room:'王房',phase:40,
     targets:{abysmal_knight:2,bloody_knight:2,mg_corruption_root:3,raid_candle:4},
     base:[[2000000,1650]],
     waves:['zombie_prisoner skeleton_prisoner raydric',
            'raydric raydric_archer khalitzburg zombie_prisoner skeleton_prisoner',
            'raydric wraith evil_druid raydric_archer',
            'zombie_prisoner skeleton_prisoner wraith',
            'zombie_prisoner skeleton_prisoner']},
   raid_r7:{hardMinutes:25,bossYi:[null,46000,100000,130000,170000,280000,null],hell5:'王護盾',perTen:6,room:'冥界廣場',phase:40,
     targets:{mutant_verit:2,dullahan:3},
     base:[[4000000,2500]],
     waves:['lude quve whisper',
            'lude quve gibbet disguise heirozoist bloody_murderer loli_ruri',
            'gibbet disguise bloody_murderer',
            'heirozoist loli_ruri bloody_murderer',
            'lude quve']},
   raid_r8:{hardMinutes:25,bossYi:[null,20000,28000,31000,34000,44000,null],hell5:'世界樹的詛咒',perTen:7.5,room:'王房',phase:40,
     targets:{raid_apostle:2,raid_fly_nest:4},summon:['hunter_fly',8],
     base:[[6000000,3200]],
     waves:['hunter_fly gibbet whisper',
            'hunter_fly dullahan bloody_murderer gibbet loli_ruri disguise',
            'dullahan bloody_murderer hunter_fly',
            'hunter_fly gibbet disguise',
            'hunter_fly',
            'hunter_fly']}
 };
 const raidLevels=[
   {id:'normal',min:2,hp:1,damage:1,card:4.2},
   {id:'nightmare',min:3,hp:2.5,damage:1.75,downs:3,card:6.3,gear:1.05,affix:0.7},
   {id:'hell1',min:6,hp:3.5,damage:2.25,downs:2.5,card:8.4,gear:1.07,affix:1.1,first:'史詩'},
   {id:'hell2',min:6,hp:4.5,damage:2.75,downs:2,card:10.5,gear:1.09,affix:1.5,first:'史詩'},
   {id:'hell3',min:6,hp:5.5,damage:3.25,downs:1.5,card:12.6,gear:1.11,affix:1.9,first:'史詩'},
   {id:'hell4',min:6,hp:6.5,damage:3.75,downs:1.25,card:14,gear:1.13,affix:2.3,first:'傳說'},
   {id:'hell5',min:6,hp:7.5,damage:4.25,downs:1,card:16.8,gear:null,affix:2.3,first:'傳說'}
 ].map((d,i)=>({...d,i,...gs.raidGrades.find(g=>g.id===d.id)}));
 // Embed only the public equipment rules in the equipment tab. Raid V uses
 // the IV pool for ordinary rolls and has a separate server-controlled drop.
 const raidGearGuide={
   levels:raidLevels.map(d=>({id:d.id,label:d.label,grade:d.gearGrade?gs.gradeName(d.gearGrade):d.label,
     gear:d.gear===null?null:d.gear||1,affix:d.affix||0,first:d.first||'',
     ...(d.id==='hell5'?{special:{name:'T11・地獄 V',gear:null,affix:2.7}}:{})})),
   perTen:Object.fromEntries(Object.entries(raidMaps).map(([id,m])=>[id,m.perTen]))
 };
 function raidLevel(s,key){
   if(s?.mode!=='遠征副本'||!Object.hasOwn(raidMaps,s.id))return null;
   return raidLevels.find(d=>d.id===key)||raidLevels[0];
 }
 const raidQuery=(s,d)=>'?raid='+s.id+'&difficulty='+d.id;
 const raidAlias=(s,id)=>s.id==='raid_r7'&&id==='dullahan'?'無顱武士長':name(monster.get(id));
 const raidMinutes=(s,d)=>d.i?raidMaps[s.id].hardMinutes:s.runLength/60;
 function raidBossHP(s,d){
   const hp=raidMaps[s.id].bossYi[d.i];
   return hp?number(hp)+' 億（公開參考值）':d.i?'依伺服器設定，待確認':'依隊伍調整，實際值待確認';
 }
 // Use the same per-zone baselines and local wave times in both directions.
 function raidZones(s,d){
   const map=raidMaps[s.id];
   return s.zones.map((zone,i)=>{
     const [area,...goal]=zone.split('・');
     const [hp,damage]=map.base[i]||map.base[0];
     const pools=i?[[0,map.waves[i+1]]]:[[0,map.waves[0]],[map.phase,map.waves[1]]];
     return {no:i+1,room:i===s.zones.length-1?map.room:area,goal:goal.join('・'),
       hp:number(hp*d.hp),damage:number(damage*d.damage),
       waves:pools.map(([start,ids])=>({start,ids:ids.split(' ')}))};
   });
 }
 function raidWaves(s,map,d){
   const seen=new Set();
   const query=raidQuery(s,d);
   function wave({start,ids}){
     const mobs=ids.map(id=>{
       seen.add(id);
       return '<a href="#monsters/'+esc(id+query)+'">'+esc(name(monster.get(id)))+'</a>';
     });
     return '<div class="raid-wave"><b>'+time(start)+' 起</b><div>'+mobs.join('、')+'</div></div>';
   }
   const zones=raidZones(s,d).map(({room,goal,hp,damage,waves})=>{
     return '<li><strong>'+esc(room)+'</strong> · '+esc(goal)+
       '<div class="raid-preview">小怪 HP '+hp+' · 傷害 '+damage+'</div>'+waves.map(wave).join('')+'</li>';
   });
   const others=s.monsters.filter(id=>!seen.has(id));
   return '<ol class="raid-zones">'+zones.join('')+'</ol>'+
     (others.length?para('其他敵人與機關 · 個別出現時間待確認')+pills(others.map(id=>{
       const label=raidAlias(s,id),same=others.filter(other=>raidAlias(s,other)===label);
       return pill('monsters',{id,name:label},[same.length>1?'#'+(same.indexOf(id)+1):'',
         map.targets[id]?'第 '+map.targets[id]+' 區':''].filter(Boolean).join(' · '),query);
     })):'');
 }
 const raidFold=(key,title,body)=>'<details class="raid-fold" data-raid-fold="'+key+'"><summary>'+esc(title)+'</summary>'+body+'</details>';
 function raidCards(s,d,x){
   const pool=available.get(s.id);
   function entry(c){
     // Resolve the exact label. 副本 is distinct from both 原卡 and 副本+N.
     const v=gs.preview(c,d.grade);
     if(v.labels[v.i]!==d.grade)return para(c.name+' · '+d.label+' 數值待確認');
     const score=unique(v.scores||[]).length===1?v.scores[0]:
       ['近戰','魔法','遠程'].map(t=>t+' '+(v.scores?.[data.gs.groups.findIndex(g=>g.name===t)]??'待確認')).join(' · ');
     const kind=s.bosses.includes(c.monsterId)?'BOSS':'精英／中王';
     return '<a class="raid-card" href="#cards/'+c.id+'?grade='+encodeURIComponent(d.grade)+'">'+
       '<div><strong>'+esc(c.name)+' · '+esc(d.label)+'</strong><b>GS '+esc(score)+'</b></div>'+
       '<small>'+esc(kind+' · '+c.slot)+' · 查看卡片 ›</small>'+ui.stats({stats:ui.splitStats(v.stats)})+'</a>';
   }
   const note='卡片基礎素質為原卡 ×'+d.card+'，特殊能力依卡片詳情。'+
     (d.i?'精英與中王的難度卡須通關才擲骰。':'')+
     '圖書館列出的團隊掉率為王卡 20～35%、有專屬卡的精英每隻 8%。個人取得率待確認。';
   if(!x)return group('副本卡池 · '+d.label,pool.map(entry).join('')+para(note));
   const own=pool.filter(c=>c.monsterId===x.id),others=pool.filter(c=>c.monsterId!==x.id);
   const shared=others.length?raidFold('cards','副本團隊卡池 · '+(own.length?'其他 ':'')+others.length+' 張',
     para('以下為同副本其他敵人的卡片。')+others.map(entry).join('')):'';
   return group('對應副本卡 · '+d.label,(own.length?own.map(entry).join(''):
     para('本副本卡池未列此怪物的專屬卡，個別掉落待確認。'))+shared+para(note));
 }
 function raidGear(s,d,map,fold=false){
   const grade=d.gearGrade?gs.gradeName(d.gearGrade):d.label;
   const label='T'+s.tier+' · '+grade;
   const first=d.first?(d.first==='傳說'?'傳說':'至少'+d.first):'待確認';
   let body=stats([['擲骰裝備',label],['BOSS 首件品質',first],
     ['整件數值',d.gear===null?'待確認':'×'+(d.gear||1)],['隨機難度詞綴',d.affix?'1 條 ×'+d.affix:'無']]);
   if(d.id==='hell5')body+=para('地獄 V 整件增幅已提升，舊地獄 IV／V 難度裝追溯為地獄 V。BOSS 每件掉裝另有機會換成 T11・地獄 V 或 T10 地獄套裝，現行機率依伺服器設定，待確認。','focus')+
     group('地獄套裝 · 18 件',para('僅地獄 V 首領掉落或指定兌換部件可計件。多餘的合格部件 3 換 1，品質取最低。')+
       '<div class="pills">'+[[5227,'赤焰煉獄'],[5138,'墮天深淵'],[18691,'黑龍冥騎']].map(([id,name])=>'<a class="pill" href="./equipment.html#equipment/'+id+'">'+name+' →</a>').join('')+'</div>');
   if(d.id==='hell4')body+=para('更新後新掉落的地獄 IV 裝備保留原難度，不掉地獄套裝。');
   body+=para('BOSS 每 10 人約掉落 '+map.perTen+' 件，按隊伍人數計算並無條件進位，精英另計。'+
     (d.i?'惡夢以上品質提高。首通、兌換及場內小怪掉落的裝備不帶難度加成。':''));
   const title='副本裝備池 · '+label+' · '+s.gear.length+' 件';
   const pool=equipmentLinks(s.gear,raidQuery(s,d));
   body+=(fold?raidFold('gear',title,pool):group(title,pool))+
     para('點選裝備查看此難度的數值與詞綴。副本一般怪拾取上限按隊伍人數乘 100 件。個別裝備與素材的實際機率待確認。');
   return group((fold?'團隊擲骰裝備':'裝備掉落')+' · '+d.label,body);
 }
 const raidJumps=links=>'<div class="raid-jump">'+links.map(([key,label])=>
   '<button type="button" data-jump="'+key+'">'+label+' ↓</button>').join('')+'</div>';
 function raidDetail(s,d){
   const map=raidMaps[s.id],boss=monster.get(s.bosses[0]);
   const next=d.i?'通關本副本「'+raidLevels[d.i-1].label+'」解鎖。隊長戰力門檻待確認。':'';
   const props=[['隊伍人數',d.min+'～30 人'],['通關時限',raidMinutes(s,d)+' 分鐘'],
     ['小怪與精英 HP','×'+d.hp],['怪物傷害','×'+d.damage],['怪物與機關',residents(s).length+' 種'],
     d.i?['全隊倒地上限','人數 ×'+d.downs+'（進位）']:['基礎戰力',number(s.gsMin)]];
   const jumps=[['bosses','BOSS'],['waves','怪物'],['drops','卡片'],['gear','裝備']];
   const info=route('monsters',boss,'第 '+s.zones.length+' 區',map.room,raidQuery(s,d))+
     para('BOSS HP　'+raidBossHP(s,d),'raid-hp')+para('完成前面區域目標後進入王房。從開場到出王的時間依進度而定，確切秒數待確認。')+
     para(s.combat+(d.id==='hell5'?'。地獄 V 建議戰力 15,000+ · 首領強化後數值待確認。追加機制 · '+map.hell5:''),'focus')+
     (data.forgeAreas?.[s.id]==='excluded'?para('本副本不適用同屬鍛造增傷。'):'');
   const waveInfo=para('各難度共用波次表，時間從進入各區起算。小怪數值以區域基準乘上難度倍率估算，未計其他修正。')+raidWaves(s,map,d);
   const rewards=d.i?para('勳章數量同普通。此難度的首通獎勵與素材數量待確認。'):
     group('首通獎勵',para(s.first))+group('通關素材（遊戲標示值）',chips(s.ores));
   return tags([tag(s.mode),tag(d.label,'rare'),tag(s.id)])+'<h2 id="title">'+esc(s.name)+'</h2>'+
     raidJumps(jumps)+stats(props)+para(next)+
     '<section data-stage-part="bosses">'+group('BOSS 出現條件',info)+'</section>'+
     '<section data-stage-part="waves">'+group('區域目標與怪物波次',waveInfo)+'</section>'+
     '<section data-stage-part="drops">'+raidCards(s,d)+'</section>'+
     '<section data-stage-part="gear">'+raidGear(s,d,map)+rewards+'</section>';
 }
 // Keep raid variants together. For other cards, cover the largest number
 // of remaining targets per stop. Only the verified card pools count.
 const expeditions=stages.filter(s=>raidLevel(s,'normal'));
 function farmPlan(stars){
   const pending=new Set(cards.filter(c=>stars.has(c.id)));
   const count=pending.size,raids=[],stops=[];
   for(const s of expeditions){
     const targets=available.get(s.id).filter(c=>pending.has(c));
     if(!targets.length)continue;
     raids.push({s,targets});
     for(const c of targets)pending.delete(c);
   }
   const pools=stages.filter(s=>s.mode!=='遠征副本').map(s=>({s,items:available.get(s.id)}));
   while(pending.size){
     let best=null;
     for(const {s,items} of pools){
       if(items.length<=(best?.targets.length||0))continue;
       const targets=items.filter(c=>pending.has(c));
       if(targets.length>(best?.targets.length||0))best={s,targets};
     }
     if(!best)break;
     stops.push(best);
     for(const c of best.targets)pending.delete(c);
   }
   return {count,raids,stops,other:[...pending]};
 }
 function routePlan(stars,onlyStars,key,team){
   const d=raidLevels.find(d=>d.id===key)||raidLevels[0];
   const n=Number(team),valid=Number.isInteger(n)&&n>=d.min&&n<=30;
   const plan=onlyStars?farmPlan(stars):{raids:expeditions.map(s=>({s,targets:available.get(s.id)})),stops:[],other:[]};
   const scope=onlyStars?'收藏 '+plan.count+' 張 · '+plan.raids.length+' 座副本 · '+plan.stops.length+' 個其他關卡':
     expeditions.length+' 座遠征副本 · '+d.label;
   const entry=d.i?'先通過'+raidLevels[d.i-1].label+'，隊長戰力待確認':'各副本列出基礎戰力';
   const teamText=!valid?'需要 '+d.min+'～30 人，請調整隊伍人數。':
     d.i?'全隊倒地上限 '+Math.ceil(n*d.downs)+' 次。':'';
   const hint=scope+(plan.raids.length?'。'+entry+'。'+teamText:'');
   if(onlyStars&&!plan.count)return {hint,html:'<p>到<a href="#cards">卡片清單</a>點星號收藏想取得的卡片，這裡會依關卡整理刷取路線。</p>'};
   const targetLink=c=>'<a href="#cards/'+c.id+'">'+esc(c.name)+'</a>';
   const parts=plan.raids.map(({s,targets})=>{
     const map=raidMaps[s.id],boss=s.bosses[0],query=esc(raidQuery(s,d));
     const url='#stages/'+s.id+'?difficulty='+d.id;
     const cap=d.i?'通關前一難度':'戰力 '+number(s.gsMin);
     const gearLevel=d.gearGrade?gs.gradeName(d.gearGrade):d.label;
     const goals=raidZones(s,d).map(z=>'<li><b>'+esc(z.room)+'</b> '+esc(z.goal||'待確認')+'</li>').join('');
     const loot=targets.map(c=>{
       const x=monster.get(c.monsterId),encounter=raidEncounter(s,d,x);
       return '<div class="plan-loot"><a href="#cards/'+c.id+'?grade='+encodeURIComponent(d.grade)+'">'+esc(c.name)+'</a>'+
         '<a href="#monsters/'+esc(x.id)+query+'">'+esc(encounter.target?.room||'區域待確認')+' · '+esc(raidAlias(s,x.id))+'</a></div>';
     }).join('');
     return '<section class="plan-stop"><h3><a href="'+url+'">'+esc(s.name)+' ›</a><small>'+cap+' · '+raidMinutes(s,d)+' 分</small></h3>'+
       '<p>'+esc(s.combat)+(d.id==='hell5'?'。地獄 V 建議戰力 15,000+ · 追加「'+esc(map.hell5)+'」':'')+'</p>'+loot+
       '<details data-stop="'+s.id+'"><summary>入場、區域目標與裝備池 · '+s.gear.length+' 件</summary>'+
       '<p>隊伍 '+d.min+'～30 人 · 小怪與精英 HP ×'+d.hp+' · 怪物傷害 ×'+d.damage+'</p><ol>'+goals+'</ol>'+
       '<p><a href="#monsters/'+esc(boss)+query+'">'+esc(raidAlias(s,boss))+'</a> · HP '+esc(raidBossHP(s,d))+'</p>'+
       '<p>擲骰裝備 T'+s.tier+' · '+esc(gearLevel)+(valid?'。'+n+' 人隊伍預估 BOSS 掉落 '+Math.ceil(n*map.perTen/10)+' 件，精英另計。':'。')+
       (d.id==='hell5'?'另有機會替換為 T11 地獄 V 或三套 T10 地獄套裝，整件倍率與掉率待確認。':'')+'</p>'+
       '<a href="'+url+'">查看怪物波次、卡片與全部裝備 →</a></details></section>';
   });
   const other=plan.stops.map(({s,targets})=>'<section class="plan-stop"><h3><a href="#stages/'+esc(s.id)+'">'+
     esc(routeTitle(s))+' ›</a><small>'+esc(chapter(s.chapter)+' · '+(s.hero?heroDifficulty(s):s.mode))+'</small></h3>'+
     '<div class="plan-links">'+targets.map(targetLink).join('')+'</div></section>');
   if(plan.other.length)other.push('<section class="plan-stop"><h3>其他取得方式或來源待確認</h3><div class="plan-links">'+
     plan.other.map(targetLink).join('')+'</div></section>');
   return {hint,html:(onlyStars?'<p class="plan-note">依全部收藏整理，優先列副本卡，再按可同時取得的卡數安排其他關卡。點卡名查看其他來源。個人掉率待確認。</p>':'')+
     '<div class="plan-grid">'+parts.join('')+other.join('')+'</div>'};
 }
 // Match actual stage IDs, not places. The two Biolabs maps share a place.
 const baseStage=s=>s.hero?s.id.replace(/^c(\d+)h\d+_/,'c$1_'):s.id;
 function stageVariants(s){
   if(s.mode!=='一般'&&!s.hero)return [];
   const base=baseStage(s);
   return stages.filter(x=>x.chapter===s.chapter&&(x.mode==='一般'||x.hero)&&baseStage(x)===base)
     .sort((a,b)=>(a.hero||0)-(b.hero||0))
     .map(x=>({id:x.id,label:x.hero?heroDifficulty(x):x.mode}));
 }
 function stageCards(s,pool){
   const title=s.mode==='遠征副本'?'副本卡池':s.hero?'英雄卡池 · '+heroDifficulty(s):'對應卡片';
   const links=pool.map(c=>{
     if(!s.hero)return pill('cards',c,s.mode==='遠征副本'?'副本':c.slot);
     // Read the published rate on each card. Elite cards also have rarity 小王.
     const rates=c.dropRate.match(/^V0\.26\.0 公告中，英雄／改\+1／改\+2 分別為 ([\d.]+%)／([\d.]+%)／([\d.]+%)$/u);
     return pill('cards',c,c.slot+' · '+(rates?.[s.hero]||'待確認'));
   });
   const note=s.hero?para('以下為 V0.26.0 公告掉率。組隊按人數平分機率後各自擲卡，現行個人掉率待確認。'):'';
   return group(title,note+(pills(links)||pending));
 }
 function stageDetail(s,difficulty){
   const level=raidLevel(s,difficulty);
   if(level)return raidDetail(s,level);
   const extra=[...(s.heroMids||[]),s.heroMidExtra,s.heroPre].filter(Boolean);
   const total=unique([...residents(s),...extra.map(e=>e.id)]).length;
   const props=[['建議等級',s.levels],['基礎戰力',s.gsMin===0?'0':number(s.gsMin)],['基準時間',time(s.runLength)],['怪物與機關',total+' 種']];
   const tiers=s.tier?[s.tier]:unique(s.tiers||[]);
   if(tiers.length)props.push(['基礎裝備',tiers.map(n=>'T'+n).join('、')]);
   const area=data.forgeAreas?.[s.id];
   props.push(['同屬鍛造',({chapter:'適用・不套相剋',region:'適用・另計相剋',excluded:'不適用'})[area]||'待確認']);
   if(s.region)props.push(['建議戰力',number(data.frontier.recommended)+' 以上']);
   let body=tags([tag(s.region||chapter(s.chapter)),tag(s.hero?heroDifficulty(s):s.mode,'rare'),tag(s.id)])+'<h2 id="title">'+esc(s.name)+'</h2>'+para(s.place)+stats(props)+para(s.note,'focus');
   if(s.region){
     const f=data.frontier,z=f.zones[s.region];
     if(f.advice?.[s.region])body+=group('無際選屬性',para(f.advice[s.region],'focus')+
       para('攻擊無效時請檢查怪物防禦屬性。武器與有效轉換器逐個目標擇優，魔法另比技能屬性。')+para(f.treasure));
     body+=group('無際篇章 · '+s.bossType,para(f.required+'。建議戰力 '+number(f.recommended)+' 以上。下一周目需先擊敗前一周目的五區區域王。'));
     body+=group('本關建議攻擊屬性',chips((s.recommendations||[]).map(({against,attack})=>attack.join('／')+'攻 → '+against+'屬性怪')));
     if(s.region==='馬來亞區')body+=para('馬來亞怪物的攻擊也會帶屬性，請搭配對應的屬性鎧甲。');
     body+=group('區域掉落 · 屬性石與材料',chips(z.drops||[]))+
       para((z.additionalStones?'本區也掉落屬性石，種類待確認。':'')+'達每日上限後掉率降低。上限、各關掉率與個別怪物來源待確認。');
     body+=group('周目 ・ 門檻戰力與建議減傷',chips(s.gates.map((v,i)=>(i+1)+' 周目　'+number(v)+' / '+f.reduction[i]+'%')))+para('六個周目基礎裝備階級均為 T10。實際開放與掉落倍率待確認。');
     body+=group('區域參考屬性 · '+z.elements.join('、'),para('本區的「'+z.key+'」可減輕'+z.helps+'的機制。挑戰本區時可使用來自'+z.from+'的「'+z.inKey+'」，組隊依隊長持有的鑰匙。'));
     if(s.id!==z.boss)body+=route('stages',stages.find(r=>r.id===z.boss),'區域王','查看關卡');
     else body+=para('各周目首次擊敗本區區域王可取得屬性轉換器券。');
     const defenses=ids=>pills(ids.map(id=>pill('cards',card.get(id),card.get(id).elementRule)));
     if(z.armor.length)body+=group('建議鎧甲卡',defenses(z.armor));
     if(z.resist.length)body+=group('區域屬性與抗性卡',defenses(z.resist));
     body+=group('特殊機制卡宿主',pills(s.hosts.map(id=>pill('monsters',monster.get(id),listNames(mapped.get(id))))));
   }else if(s.gates?.length)body+=group('周目 ・ 戰力與裝備',chips(s.gates.map((v,i)=>(i+1)+' 周目　'+number(v)+(s.tiers?.[i]?' / T'+s.tiers[i]:''))))+para('表列基礎值，實際入場門檻及高階裝備依遊戲調整。');
   const times=[...s.bosses,...s.intruders].map(id=>({id,t:timing(s,id)})).sort((a,b)=>(a.t??Infinity)-(b.t??Infinity));
   body+='<section data-stage-part="bosses">'+group('BOSS 出現順序'+(s.duoName?' ・ '+s.duoName:''),times.map(({id,t})=>{
     const boss=monster.get(id);
     return route('monsters',boss,time(t),[role(s,id),boss.type,elementText(boss)].filter(Boolean).join(' · '));
   }).join(''));
   if(extra.length){
     body+=group('英雄壓力追加敵人',extra.map(e=>route('monsters',monster.get(e.id),time(e.t),e===s.heroPre?'前哨 MVP，'+time(e.leave)+' 撤離':e===s.heroMidExtra?'壓力 3 以上':'英雄中王')).join(''));
   }
   if(s.hero||s.mode==='一般'&&s.chapter>=1&&s.chapter<=5)body+=para('難度滑桿全部調至最高時，遊戲自動開啟三倍速。上方時間依遊戲內計時，單次技能傷害不變。');
   body+='</section><section data-stage-part="waves">';
   if(s.zones)body+=group('區域目標',s.zones.map((v,i)=>para(i+1+'　'+v)).join(''))+para(s.combat,'focus');
   for(const [title,ids] of [['一般波次與機關',s.monsters],['可能召喚',s.summons]])if(ids.length){
     body+=group(title,pills(ids.map(id=>pill('monsters',monster.get(id)))));
   }
   if(s.monsters.length||s.summons.length)body+=para('個別出現時間待確認。');
   body+='</section><section data-stage-part="drops">';
   if(['劇情','無限之塔'].includes(s.mode))body+=group('關卡掉落',para('依遊戲圖書館，本模式不掉裝備與卡片。'));
   else{
     body+=stageCards(s,available.get(s.id));
     if(originals(s))body+=para(basicRule)+para('一般怪裝備拾取上限為每人 150 件，組隊共用。首領裝備、卡與蛋另計。點選怪物可查裝備與寵物蛋。');
     const npc=cards.filter(c=>npcOnly(c)&&residents(s).includes(c.monsterId));
     if(npc.length)body+=group('僅限節慶 NPC 抽獎',pills(npc.map(c=>pill('cards',c))));
   }
   if(s.mode==='遠征副本')body+=para(raidRule,'focus')+group('首通獎勵',para(s.first))+group('通關素材（遊戲標示值）',chips(s.ores))+group('副本裝備池 · '+s.gear.length+' 件',equipmentLinks(s.gear))+para('副本一般怪拾取上限按隊伍人數乘 100 件。個別裝備與素材的實際機率待確認。');
   return body+'</section>';
 }
 function stageLocation(s){
   if(s.region)return s.region==='馬來亞區'?'馬來亞':s.region;
   if(s.mode==='每日王'&&!s.place){
     const base=stageById.get(s.id.replace(/^dboss_/,''));
     if(base?.chapter===s.chapter&&s.name==='每日王・'+base.name)return base.place;
   }
   return s.place;
 }
 const routeTitle=s=>s.hero?s.name.replace(/・(?:第五章)?英雄(?:改\+\d+)?$/u,''):s.name;
 function monsterRole(s,id){
   const kind=role(s,id);
   if(kind==='闖入')return '可能闖入';
   if(kind==='雙王'&&s.duoName)return '雙王 · '+s.duoName;
   if(kind==='召喚')return s.monsters.includes(id)?'一般波次、可能召喚':'可能召喚';
   if(kind==='宿主')return '特殊機制卡宿主';
   return kind==='一般'?'一般波次':kind;
 }
 // A monster ID can be a wave enemy in one expedition and a named target in
 // another. Ordinary catalogue HP, drops and class never determine a raid role.
 function raidEncounter(s,d,x){
   const map=raidMaps[s.id],zones=raidZones(s,d);
   const boss=s.bosses.includes(x.id),device=x.type==='副本機關';
   const target=boss?zones.at(-1):zones[map.targets[x.id]-1];
   const waves=[];
   for(const z of zones){
     const starts=z.waves.filter(w=>w.ids.includes(x.id)).map(w=>w.start);
     if(!starts.length)continue;
     const end=starts.length===1&&starts[0]===0&&z.waves.length===2;
     const when=end?'0:00 至 '+time(map.phase)+' 前':starts.map(t=>time(t)+' 起').join('、');
     waves.push({...z,when});
   }
   const label=boss?'BOSS':device?'副本機關':waves.length?'波次小怪':'精英／中王';
   return {boss,device,target,waves,label};
 }
 function monsterRaid(x,source,key){
   const raids=where.get(x.id).filter(s=>s.mode==='遠征副本'&&Object.hasOwn(raidMaps,s.id));
   if(!raids.length)return null;
   const s=raids.find(row=>row.id===source)||raids[0];
   const d=raidLevel(s,key);
   return {raids,s,d,encounter:raidEncounter(s,d,x)};
 }
 const zoneLabel=z=>'第 '+z.no+' 區 · '+z.room;
 function enemyTimes(x,s,d,{waves,target,boss,device}){
   const map=raidMaps[s.id];
   if(waves.length){
     const rows=waves.map(z=>'<li><div><strong>'+esc(zoneLabel(z))+'</strong><b>'+z.when+'</b></div>'+
       '<div><span>HP <b>'+z.hp+'</b></span><span>傷害 <b>'+z.damage+'</b></span></div></li>').join('');
     const summoned=map.summon?.[0]===x.id?para(name(monster.get(s.bosses[0]))+' 也可能召喚 '+map.summon[1]+
       ' 隻，召喚時間與數值待確認。'):'';
     return para('各難度共用波次，從進入各區起算。數值依區域基準和難度倍率估算。')+
       '<ul class="raid-encounters">'+rows+'</ul>'+summoned;
   }
   let body=para(target?zoneLabel(target):'出現區域待確認','raid-hp');
   if(boss)return body+para('完成前面區域目標後進入'+map.room+'。出現時間依隊伍進度，確切秒數待確認。')+para(s.combat,'focus');
   if(target&&target.no<s.zones.length){
     const goal=target.goal.replace(/(打倒 )([^、]+)((?:、\2)+)$/u,(_,verb,mob,rest)=>verb+mob+' ×'+rest.split('、').length);
     body+=para('區域目標 · '+goal);
   }
   if(x.id==='faceworm_dark')body+=para('三隻依序出現。');
   return body+para('出現時間待確認。'+(device?'機關不套用小怪數值。':'個別基準值待確認，未套用波次小怪數值。'));
 }
 function raidMonsterDetail(x,{raids,s,d,encounter}){
   const {boss,device,waves,label}=encounter;
   const map=raidMaps[s.id];
   const title=raidAlias(s,x.id);
   const switcher=raids.length>1?'<div class="raid-origins" role="group" aria-label="切換來源副本">'+raids.map(r=>
     '<button type="button" data-raid-source="'+esc(r.id)+'" aria-pressed="'+(r===s)+'">'+esc(r.name)+'</button>').join('')+'</div>':'';
   const hp=boss?['BOSS HP',raidBossHP(s,d)]:device?['機關 HP','待確認']:
     [waves.length?'小怪 HP':'精英 HP','×'+d.hp+(waves.length?'':'（基準待確認）')];
   const dmg=device?['機關傷害','待確認']:['怪物傷害','×'+d.damage+(waves.length?'':'（基準待確認）')];
   const intro='<div class="raid-enemy-head">'+screen([media(x)])+'<div>'+tags([rank(label),tag(d.label,'rare')])+
     '<h2 id="title">'+esc(title)+'</h2>'+(x.name!=='待確認'?'<small>'+esc(x.id)+'</small>':'')+
     '<a href="#stages/'+esc(s.id)+'?difficulty='+d.id+'">'+
     esc(s.name)+' · T'+s.tier+' →</a></div></div>';
   const jump=raidJumps([['encounter','出現'],['drops','卡片'],['gear','裝備'],['routes','關卡']]);
   const info=stats([hp,dmg,['通關時限',raidMinutes(s,d)+' 分鐘']])+
     group('出現時間與條件',enemyTimes(x,s,d,encounter))+
     (d.id==='hell5'?para('地獄 V 建議戰力 15,000+ · 首領強化後數值待確認。追加機制 · '+map.hell5,'focus'):'');
   return intro+switcher+jump+'<section class="raid-encounter" data-stage-part="encounter">'+info+'</section>'+
     '<section data-stage-part="drops">'+raidCards(s,d,x)+'</section>'+
     '<section data-stage-part="gear">'+raidGear(s,d,map,true)+'</section>';
 }
 function monsterRoutes(x,raid){
   if(x.id==='wb_lost_dragon')return '<section class="drop-areas monster-routes">'+group('出現關卡',
     '<ul class="drop-routes"><li><div class="drop-head"><h4><span>世界王</span>每週四與週日登場</h4>'+
     '<div class="monster-times"><b>當日出現時間待確認</b></div></div>'+
     '<small>地點與關卡難度待確認</small></li></ul>')+'</section>';
   const regular=new Map(),extra=new Map();
   function add(rows,s,events){
     const area=stageLocation(s)||s.mode,title=routeTitle(s);
     const difficulty=s.hero?heroDifficulty(s):
       s.mode==='每日王'?'輪替候選':s.mode==='個人副本'?'依進度調整難度':
       s.mode==='遠征副本'?(raid?raid.d.label+'難度':'難度待確認'):
       s.mode==='無限之塔'?'各主題彙整':s.region?(s.gates?.length===6?'關卡周目 1～6':''):s.mode;
     const note=['劇情','無限之塔'].includes(s.mode)?'不掉落裝備與卡片':
       s.mode==='特殊'?'活動開放狀態待確認':'';
     // Combine difficulties only if the place, role and every recorded time match.
     const key=JSON.stringify([s.chapter,area,title,events,note]);
     if(!rows.has(key))rows.set(key,{chapter:s.chapter,area,events,links:[],note});
     const {links}=rows.get(key);
     const full=[title,difficulty].filter(Boolean).join(' · ');
     const query=s.mode==='遠征副本'&&raid?.d.i?'?difficulty='+raid.d.id:'';
     links.push('<a class="pill" href="#stages/'+encodeURIComponent(s.id)+query+'" aria-label="'+esc(full)+'">'+
       esc(links.length&&difficulty?difficulty:full)+'</a>');
   }
   for(const s of where.get(x.id)){
     if(s.mode==='遠征副本'&&raid){
       const {waves,label}=s===raid.s?raid.encounter:raidEncounter(s,raid.d,x);
       add(regular,s,waves.length?waves.map(z=>[zoneLabel(z),null,null,'入區 '+z.when]):[[label,null]]);
     }else add(regular,s,[[monsterRole(s,x.id),timing(s,x.id)]]);
   }
   // An elite can have a normal boss time, a pressure appearance, and an extra one.
   for(const s of stages){
     if(!s.hero)continue;
     const events=[];
     for(const e of s.heroMids||[])if(e.id===x.id)events.push(['英雄中王',e.t]);
     if(s.heroMidExtra?.id===x.id)events.push(['英雄中王 · 壓力 3 以上',s.heroMidExtra.t]);
     if(s.heroPre?.id===x.id)events.push(['前哨 MVP',s.heroPre.t,s.heroPre.leave]);
     if(events.length)add(extra,s,events);
   }
   function list(rows){
     const ordered=[...rows.values()].sort((a,b)=>(a.chapter||Number.MAX_SAFE_INTEGER)-(b.chapter||Number.MAX_SAFE_INTEGER));
     return '<ul class="drop-routes">'+ordered.map(row=>{
       const times=row.events.map(([label,t,leave,local])=>'<span>'+esc(label)+' · <b>'+
         (local?esc(local):t==null?'出現時間待確認':'開場後 '+time(t))+'</b>'+(leave==null?'':'，'+time(leave)+' 撤離')+'</span>').join('');
       return '<li><div class="drop-head"><h4><span>'+esc(chapter(row.chapter))+'</span>'+esc(row.area)+'</h4>'+
         '<div class="monster-times">'+times+'</div></div>'+
         '<div class="drop-places"><small>關卡</small>'+pills(row.links)+'</div>'+
         (row.note?para(row.note):'')+'</li>';
     }).join('')+'</ul>';
   }
   let body=group('出現關卡',regular.size?list(regular):pending);
   if(extra.size)body+=group('英雄壓力追加出場',list(extra)+para('依壓力設定可能追加。追加出場不掉卡及寵物蛋，不列為卡片來源。'));
   return '<section class="drop-areas monster-routes">'+body+'</section>';
 }
 function monsterDetail(x,raid){
   const props=[['基礎等級',x.level],['HP',number(x.hp)],['傷害',number(x.damage)],['移速',number(x.speed)],['經驗',number(x.exp)],['種族',x.race],['屬性',elementText(x)||null],['體型',x.size]];
   if(x.ranged)props.push(['遠程距離',x.ranged.range],['遠程冷卻',x.ranged.cd+' 秒']);
   const base=stats(props)+para('表列基礎值。難度、周目、英雄強化與隊伍調整後的數值待確認。');
   let body=raid?raidMonsterDetail(x,raid)+'<div data-stage-part="routes">'+
     (x.level!=null?raidFold('base','圖鑑基礎值 · '+name(x)+'（非遠征）',base):''):
     tags([rank(x.type),tag(x.id)])+'<h2 id="title">'+esc(name(x))+'</h2>'+screen([media(x)])+base;
   body+=para(x.note,'focus');
   if(x.hatch)body+=group('孵化',pill('monsters',monster.get(x.hatch.id),x.hatch.secs+' 秒'));
   body+=monsterRoutes(x,raid);
   if(raid)body+='</div>';
   const list=mapped.get(x.id);
   const related=list.filter(c=>!raid||!available.get(raid.s.id).includes(c));
   if(!raid||related.length)body+=group('關聯卡片',related.map(c=>route('cards',c,'#'+c.id,npcOnly(c)?'僅限節慶 NPC':focusCard(c))).join(''));
   if(related.length)body+=para(raid?'其他模式的關聯卡片，未列入目前副本卡池。':'卡冊對應與實際掉落條件可能不同。點選卡片查核可取得的模式與例外。');
   if(x.id==='wb_lost_dragon')body+=group('世界王限定裝備',equipmentLinks([19295]))+para('另有外觀「黃龍天翼」 #19104。實際取得條件與機率待確認。');
   else if(!x.type.startsWith('副本'))body+=group(raid?'一般裝備掉落候選':'裝備掉落候選',equipmentLinks(x.gear))+group('寵物蛋',para(x.egg?gear[x.egg]+'  #'+x.egg:'待確認'))+para('僅列一般掉落對應。副本另有獨立裝備池，實際機率待確認。');
   if(x.achievement)body+=group('擊殺成就',para('擊殺 '+x.achievement.need+' 次可解鎖「'+x.achievement.name+'」頭飾外觀。','focus'));
   return body;
 }
 // Start with the card pool, never all maps where the same monster appears.
 // A hero map has one link per eligible difficulty, even when the place is shared.
 function cardDrops(c){
   const x=monster.get(c.monsterId),groups=new Map(),methods=[];
   for(const s of sources.get(c.id)){
     const raid=s.mode==='遠征副本';
     const area=stageLocation(s)||'',title=routeTitle(s);
     const difficulty=s.hero?heroDifficulty(s):originals(s)?s.mode:'';
     const t=x?timing(s,x.id):null;
     const kind=x?role(s,x.id):'';
     const hint=kind==='宿主'?'特殊機制卡，擊敗宿主有機會取得':kind==='召喚'?'召喚出現，掉落待確認':
       kind==='闖入'?'可能闖入':kind===x?.type||kind==='BOSS'?'':kind;
     const note=[c.sources.includes('節慶關卡')?'節慶關卡':'',c.sources.includes('隱藏王')?'隱藏王':'',
       hint,t==null?'':'開場後 '+time(t),s.region&&s.gates?.length===6?'關卡周目 1～6':''].filter(Boolean).join(' · ');
     // Frontier maps in the same area can share a row only if their conditions match.
     const key=JSON.stringify([s.chapter,area,s.region?'':title,s.mode,note]);
     if(!groups.has(key)){
       const row={chapter:raid?s.mode:chapter(s.chapter),area,note,stages:[]};
       if(raid){
         const {boss,target,label}=raidEncounter(s,raidLevels[0],x);
         row.raidId=6000000+c.id;
         row.raid={boss,room:target?.room||'待確認',monster:raidAlias(s,x.id)+' · '+label};
       }
       groups.set(key,row);
     }
     groups.get(key).stages.push({id:s.id,title,difficulty});
   }
   if(c.id===94441)methods.push('V0.18.1 公告的信件補償，非擊殺掉落。');
   if(c.sources.includes('節慶 NPC'))methods.push(npcOnly(c)?'僅限節慶 NPC 抽獎，對應怪物不會直接掉落。':'也可透過節慶 NPC 抽獎取得。');
   if(c.sources.includes('世界王'))methods.push(c.id===300251?'世界王 · 週四、週日，取得條件待確認。':'另列為世界王卡，實際取得條件待確認。');
   if(c.region)methods.push('能查看無際篇章時，卡片回收員的一至六周目卡池也有這張卡。MVP 總機率不變。單張機率與保底待確認，請以遊戲內機率表為準。');
   if(!x&&c.sources.includes('英雄'))methods.push(...c.notes.filter(t=>t.includes('帶英雄詞綴的精英')));
   return {rows:[...groups.values()],methods,
     monster:x?{id:x.id,label:name(x)+' · '+x.type}:c.sources.includes('英雄')?{label:'帶英雄詞綴的精英'}:null};
 }
 function cardDetail(c,scoresFor=gs,v=scoresFor.preview(c)){
   const picture=media(c,true);
   const meta=[c.rarity,c.slot,...c.chapters.map(chapter),c.region];
   const art=picture?'<div class="frame card" data-image="'+esc(picture.key)+'" data-mini="0"></div>':'原卡圖待確認';
   let body=ui.profile(c,scoresFor,v,art,meta,stageById.get(c.raidStage)?.name);
   let notices='';
   if(c.slot==='盾')notices+=para('盾牌卡 · 僅裝在盾牌時生效。換裝只會轉移相容的卡片，無盾時不計入試算。');
   if(picture?.shared)notices+=para('與「'+picture.alt+'」共用卡圖');
   if(v.fallback)notices+=para(v.raid?'此卡沒有對應的周目等級，請從上方選擇副本難度。':c.id===300251?'飛拉加里安卡片僅有原卡，不套用周目。':'補償卡不分周目，保留原值。');
   if(notices)body+='<aside class="cd-notices">'+notices+'</aside>';
   body+=ui.setEffects(c,scoresFor,v,sets,id=>card.get(id)?.name);
   const routes=sources.get(c.id),drops=cardDrops(c);
   body+=ui.dropAreas(drops,scoresFor,v);
   let supplement='';
   if(!c.raidStage||c.dropRate!=='待確認')supplement+=para((c.dropRate.startsWith('V')?'歷史公告　':'個別掉率　')+c.dropRate+(c.dropRate.startsWith('V')?'。現行個人機率待確認。':''),'focus');
   const notes=c.notes.filter(t=>!drops.methods.includes(t)&&!(t.includes('此處列原卡數值')&&v.i));
   if(notes.length||c.raidStage||routes.some(originals)){
     const grade=v.labels[v.i],d=c.raidStage&&raidLevels.find(level=>level.grade===grade);
     const raidNote=d?'「'+d.label+'」的卡片基礎素質為原卡 ×'+d.card+'。尋寶率與特殊能力依各階卡面顯示。':
       grade.startsWith('副本+')?'副本強化以普通副本卡為基礎，掉落區域列出強化前的來源。':
       '選取上方副本難度可以查看該階卡面與取得條件。';
     supplement+='<h4>掉落規則與效果補充</h4>'+notes.map(t=>para(t)).join('')+
       (c.raidStage?para(raidNote):'')+(routes.some(originals)?para(basicRule):'');
   }
   return body+ui.cardSupplement(history,c.id,v.labels[v.i],supplement);
 }
 function detail(kind,x,scoresFor,v,source){
   if(kind==='stages')return stageDetail(x,v);
   if(kind==='cards')return cardDetail(x,scoresFor,v);
   return monsterDetail(x,monsterRaid(x,source,v));
 }
 return {tabs,roster,find,options,chapterOptions,detail,tile,esc,mediaURL,media,frameHTML,level,where,sources,available,gs,cardDrops,stageVariants,raidLevel,raidLevels,raidGearGuide,monsterRaid,farmPlan,routePlan};
}
// Keep file:// and the installed app on the same self-contained data. Each
// row stores a shape number instead of repeating the same field names.
createAtlas.unpack=function(data){
 if(data.format!=='atlas-rows-v1')return data;
 const {format,shapes,...world}=data;
 for(const key of ['stages','monsters','cards']){
   world[key]=world[key].map(values=>{
     const fields=shapes[values[0]],row={};
     if(!fields||values.length!==fields.length+1)throw Error('圖鑑資料欄位不符');
     for(let i=0;i<fields.length;i++)row[fields[i]]=values[i+1];
     return row;
   });
 }
 return world;
};
const atlasDocuments=new WeakMap();
createAtlas.fromElement=function(node){
 if(!atlasDocuments.has(node))atlasDocuments.set(node,createAtlas.unpack(JSON.parse(node.textContent)));
 return atlasDocuments.get(node);
};

if(typeof module==='object'&&module.exports)module.exports=createAtlas;
function mountAtlas(){
 const listen=window.HansApp?.listen||((type,listener)=>window.addEventListener(type,listener));
 const by=id=>document.getElementById(id);
 const data=createAtlas.fromElement(by('atlas-data'));
 const app=createAtlas(data,CardUI.historyData(),6),{tabs,roster,esc}=app;
 const photos=new Map();
 for(const list of [data.cards,data.monsters])for(const item of list){
   const info=app.media(item,list===data.cards);
   if(info)photos.set(info.key,info);
 }
 const pageSize=18,dialog=by('panel'),fields=['q','chapter','type'];
 const imagesOK=HansPortraits.supported();
 // Both lists use the same stage details, difficulty picker and legacy URLs.
 const dungeons=roster.stages.filter(s=>s.mode.endsWith('副本'));
 const dungeonModes=new Set(dungeons.map(s=>s.mode));
 const stageTabs=new Set(['stages','raids']);
 const labels={...tabs,raids:'副本'};
 const totals={stages:roster.stages.length-dungeons.length,raids:dungeons.length};
 let kind='cards',tabKey='cards',page=1,back='',origin=null,quickOrigin=null;
 const hints={
   raids:['搜尋副本、怪物、卡片或裝備','遠征副本可在詳情切換難度，查看怪物、首領與掉落。個人副本另列。'],
   stages:['搜尋關卡、怪物、卡片、裝備或材料','時間從開場算起。無際篇章可搜「火攻」查看建議用火屬性攻擊的關卡。每日王為輪替候選，特殊關卡開放狀態待確認。'],
   monsters:['搜尋怪物、地圖、卡片、裝備或蛋','可依分類找 MVP、MINI、雙王或闖入者。點選怪物可查出現關卡、裝備候選、卡片與寵物蛋。'],
   cards:['卡名、編號、效果、套裝或關卡','選擇周目或強化上限，點卡片查看實際等級與三類 GS。']
 };
 by('stamp').textContent='HANS   V'+data.version+'　·　'+data.verified+' 核對';
 // A new tab starts clean. Explicit deep links still carry their own filters.
 const links=new Map([...by('tabs').querySelectorAll('a')].filter(a=>a.hash).map(a=>[a.hash.slice(1),a]));
 const views=new Map();
 let visible=null;
 let deferredImages=false;
 function renderImages(el){
   // A Home Screen launch can be resuming a different page. Do not fill
   // the cache with invisible atlas thumbnails during that transition.
   if(el===by('results')){
     deferredImages=!!document.documentElement?.classList.contains('app-opening');
     if(deferredImages)return;
   }
   if(!imagesOK){
     const area=el.querySelector('.media');
     if(area)area.textContent='此瀏覽器不支援無憑證圖像，可繼續查閱文字。';
     return;
   }
   for(const holder of el.querySelectorAll('[data-image]')){
     if(holder.childElementCount)continue;
     const info=photos.get(holder.dataset.image);
     if(!info){holder.textContent='圖片待確認';continue}
     const mini=holder.dataset.mini==='1';
     // The credentialless fallback uses pixel coordinates. Fit it to the
     // actual list cell so a smaller thumbnail never crops a card or sprite.
     const w=mini?Math.min(holder.clientWidth||64,64):Math.min(holder.clientWidth-12,info.card?180:240);
     const h=mini?Math.min(holder.clientHeight||82,82):Math.min(holder.clientHeight-12,info.card?240:168);
     HansPortraits.mount(holder,info,w,h,mini);
   }
 }
 const updateCardList=()=>{page=1;render(true)};
 const names={q:'card-q',chapter:'card-chapters',slot:'card-slots',tag:'card-effects'};
 const cardUI=CardUI.mount(id=>by(names[id]||id),data.cards,app.gs,app.chapterOptions('cards'),updateCardList);
 const saved=CardUI.favorites();
 const help=document.querySelector?.('main details.help');
 const prior=window.HansApp?.saved?.('atlas');
 const planner=by('route-plan'),grade=by('route-grade'),team=by('route-team'),stops=by('route-results');
 const routeState=prior?.planner;
 let onlyStars=routeState?.favorites===true,planKey='';
 grade.innerHTML=app.raidLevels.map(d=>'<option value="'+d.id+'">'+esc(d.label)+'</option>').join('');
 grade.value=app.raidLevels.find(d=>d.id===routeState?.grade)?.id||app.gs.difficulty||'normal';
 team.innerHTML=Array.from({length:29},(_,i)=>'<option value="'+(i+2)+'">'+(i+2)+' 人</option>').join('');
 team.value=String(Number.isInteger(routeState?.team)&&routeState.team>=2&&routeState.team<=30?routeState.team:30);
 const openedStops=()=>Array.from(stops.querySelectorAll('[data-stop][open]'),el=>el.dataset.stop);
 function renderPlan(){
   by('route-count').textContent='★ '+saved.stars.size;
   if(!planner.open)return;
   const signature=JSON.stringify([onlyStars,grade.value,team.value,onlyStars?[...saved.stars]:null]);
   if(signature===planKey)return;
   const opened=planKey?openedStops():Array.isArray(routeState?.opened)?routeState.opened:[];
   planKey=signature;
   const output=app.routePlan(saved.stars,onlyStars,grade.value,team.value);
   by('route-all').setAttribute('aria-pressed',String(!onlyStars));
   by('route-saved').setAttribute('aria-pressed',String(onlyStars));
   by('route-hint').textContent=output.hint;
   stops.innerHTML=output.html;
   for(const el of stops.querySelectorAll('[data-stop]'))el.open=opened.includes(el.dataset.stop);
 }
 planner.open=routeState?.open===true;
 planner.ontoggle=grade.onchange=team.onchange=renderPlan;
 by('route-all').onclick=()=>{onlyStars=false;renderPlan()};
 by('route-saved').onclick=()=>{onlyStars=true;renderPlan()};
 stops.onclick=e=>{if(e.target.closest('a[href="#cards"]'))planner.open=false};
 renderPlan();
 let expanded=false;
 function moreEffects(open){
   expanded=open;
   by('more-effects').setAttribute('aria-expanded',String(open));
   by('more-effects').textContent=open?'收合效果':'展開全部效果';
   by('card-effects').classList.toggle('short-effects',!open);
 }
 by('more-effects').onclick=()=>moreEffects(!expanded);
 by('positive').onchange=updateCardList;
 by('proc-text').oninput=e=>{if(!e?.isComposing)updateCardList()};
 by('proc-text').oncompositionend=updateCardList;
 if(help)help.open=prior?.help===true;
 cardUI.setFolded(prior?.folded);
 // Save only list filters and offsets. Build fragment links from the known tab
 // names; a stored value can never supply a target URL or an item to open.
 for(const [key,link] of links){
   const tab=prior?.tabs?.[key]??(key==='monsters'?prior?.tabs?.bosses:undefined);
   if(typeof tab?.query!=='string'||tab.query.length>4096)continue;
   const allowed=key==='cards'?[...Object.keys(cardUI.controls),...Object.keys(app.gs.params),'type','view','saved','page','positive','proc']:[...fields,'page','view'];
   const params=new URLSearchParams();
   for(const [name,value] of new URLSearchParams(tab.query)){
     if(allowed.includes(name)&&value&&value.length<=(name==='tag'?512:100))params.set(name,value);
   }
   const hash='#'+key+(params.size?'?'+params:'');
   const top=Number.isFinite(tab.top)&&tab.top>=0&&tab.top<=1e7?tab.top:undefined;
   views.set(key,{hash,top});
   link.href=hash;
 }
 let list=true,starred=false,legacyType='';
 by('book-view').onclick=()=>{list=!list;render(true)};
 const state=()=>kind==='cards'?{
   ...Object.fromEntries(Object.entries(cardUI.controls).map(([key,f])=>[key,f.value])),
   ...app.gs.params,type:legacyType,view:list?'list':'grid',saved:starred?'1':'',
   positive:by('positive').checked?'1':'',proc:by('proc-text').value
 }:{...Object.fromEntries(fields.map(id=>[id,by(id).value])),view:list?'':'grid'};
 const suffix=()=>{
   const params=new URLSearchParams();
   for(const [k,v] of Object.entries(state()))if(v)params.set(k,v);
   if(page>1)params.set('page',String(page));
   return params.size?'?'+esc(params.toString()):'';
 };
 // Surface hits above the filter rows, even while the full list is below the
 // fold or behind the mobile filter sheet. Never bypass active filters or stars.
 function quickMatches(rows){
   const words=HansSearch.terms(by('card-q').value);
   if(!words.length||page!==1)return null;
   const hits=rows.slice(0,4);
   return hits.map(c=>
     '<button type="button" data-card-hit="'+c.id+'" aria-haspopup="dialog">'+esc(c.name)+'<small>#'+c.id+'</small></button>'
   ).join('');
 }
 function render(sync){
   const isCard=kind==='cards',summary=isCard?cardUI.sync():'';
   by('book-view').hidden=isCard;
   by('book-view').textContent=list?'格狀檢視':'清單檢視';
   by('book-view').setAttribute('aria-pressed',String(!list));
   const signature=JSON.stringify([state(),isCard?[...saved.stars]:[]]);
   let view=views.get(tabKey);
   const results=by('results');
   if(!view||view.signature!==signature||view.page!==page){
     const hits=app.find(kind,state());
     const all=kind==='stages'?hits.filter(s=>dungeonModes.has(s.mode)===(tabKey==='raids')):hits;
     const liked=isCard?all.filter(c=>saved.stars.has(c.id)):[];
     const rows=isCard&&starred?liked:all;
     const pages=Math.max(1,Math.ceil(rows.length/pageSize));
     page=Math.min(page,pages);
     const from=(page-1)*pageSize,suf=suffix();
     const hash='#'+tabKey+suf.replaceAll('&amp;','&');
     const markup=rows.slice(from,from+pageSize).map(x=>app.tile(kind,x,imagesOK,suf,{list,stars:saved.stars})).join('')||
       '<div class="empty">找不到符合的資料。試試較短的關鍵字。<button type="button" id="clear">清除篩選</button></div>';
     if(visible?.key===tabKey)CardUI.replaceRows(results,markup);
     else results.innerHTML=markup;
     if(by('clear'))by('clear').onclick=reset;
     const top=view?.hash===hash?view.top:undefined;
     view={key:tabKey,page,pages,signature,hash,top,count:rows.length,total:all.length,liked:liked.length,nodes:Array.from(results.childNodes),
       quick:isCard?quickMatches(rows):null};
     views.set(tabKey,view);
     // Keep filter parameters on detail/return links only.
     if(links.has(tabKey))links.get(tabKey).href='#'+tabKey;
   }else if(visible!==view)results.replaceChildren(...view.nodes);
   if(isCard){
     by('total').textContent=view.total;by('saved').textContent=view.liked;
     cardUI.updateCount(view.count);
     for(const [key,on] of Object.entries({all:!starred,starred,grid:!list,list}))by(key).setAttribute('aria-pressed',String(on));
     by('tip').textContent=[legacyType,summary,'單卡 GS 推算值。'+app.gs.hint(by('sort').value)].filter(Boolean).join(' · ');
   }
   if(visible!==view){
     visible=view;
     by('card-matches').hidden=view.quick==null;
     const matchText=view.count?(starred?'收藏中 ':'找到 ')+view.count+' 張':'沒有符合的卡片，請調整關鍵字或篩選條件。';
     by('card-match-count').textContent=view.quick==null?'':matchText;
     by('card-match-list').innerHTML=view.quick||'';
     by('card-show').hidden=!view.count;
     results.classList.toggle('compact',isCard&&list);
     results.classList.toggle('book-list',!isCard&&list);
     by('count').textContent=labels[tabKey]+'　'+view.count+' / '+(totals[tabKey]??roster[kind].length)+' 筆';
     renderImages(results);
     const {pages}=view;
     by('pager').innerHTML=pages>1?'<button '+(page===1?'disabled':'')+' id="prev">上一頁</button><span>'+page+' / '+pages+'</span><button '+(page===pages?'disabled':'')+' id="next">下一頁</button>':'';
     if(pages>1){
       by('prev').onclick=()=>turn(-1);
       by('next').onclick=()=>turn(1);
     }
   }
   if(sync){
     try{history.replaceState(history.state,'',view.hash);window.HansApp?.remember()}catch{ /* Offline file may have an opaque origin. */ }
   }
   return view;
 }
 function turn(delta){page+=delta;render(true);CardUI.showResults(by('results'))}
 function reset(e){
   e?.preventDefault();
   for(const id of fields)by(id).value='';
   if(kind==='cards'){
     for(const [key,f] of Object.entries(cardUI.controls))f.value=key==='sort'?CardUI.defaultSort:'';
     legacyType='';starred=false;by('positive').checked=false;by('proc-text').value='';moreEffects(false);
   }
   updateCardList();by(kind==='cards'?'card-q':'q').focus();
 }
 function switchDetail(path,params,source=false){
   const hash=path+(params.size?'?'+params:'');
   try{history.replaceState(history.state,'',hash)}catch{location.replace(hash);return}
   visit({switchingStage:true,switchingSource:source});
   window.HansApp?.remember();
 }
 function stageSwitch(s,params,raid,enemy){
   const bar=by('stage-switch'),options=raid?app.raidLevels:s?app.stageVariants(s):[];
   const current=raid?.id??s?.id;
   bar.className=raid?'raid-switch':'';
   bar.setAttribute('aria-label',raid?'切換副本難度':'切換關卡難度');
   bar.hidden=options.length<2;
   bar.onclick=null;
   bar.innerHTML=bar.hidden?'':options.map(({id,label})=>{
     const text=raid?esc(label).replace(/ (I+|IV|V)$/,' <span>$1</span>'):esc(label);
     return '<button type="button" data-stage-difficulty="'+esc(id)+'" aria-controls="detail" aria-pressed="'+(id===current)+'">'+text+'</button>';
   }).join('');
   if(bar.hidden)return;
   bar.onclick=e=>{
     const id=e.target.closest('button[data-stage-difficulty]')?.dataset.stageDifficulty;
     if(id===current||!options.some(x=>x.id===id))return;
     // Keep the same part in view even when pressure enemies add several rows.
     const top=dialog.scrollTop,atEnd=top>0&&dialog.scrollHeight-top-dialog.clientHeight<=1;
     const parts=()=>Array.from(by('detail').querySelectorAll('[data-stage-part]'));
     const anchor=top&&!atEnd&&parts().findLast(p=>p.getBoundingClientRect().top<=bar.parentElement.getBoundingClientRect().bottom+18);
     const before=anchor&&anchor.getBoundingClientRect().top;
     // Expeditions have a single stage ID. Keep difficulty local to this
     // detail URL, independent of the card list's saved grade and filters.
     if(raid){
       if(id==='normal')params.delete('difficulty');else params.set('difficulty',id);
     }
     if(enemy)params.set('raid',s.id);
     switchDetail(enemy?'#monsters/'+encodeURIComponent(enemy.id):'#stages/'+encodeURIComponent(raid?s.id:id),params);
     if(atEnd)dialog.scrollTop=dialog.scrollHeight;
     else if(anchor){
       const match=parts().find(p=>p.dataset.stagePart===anchor.dataset.stagePart);
       if(match)dialog.scrollTop+=match.getBoundingClientRect().top-before;
     }else dialog.scrollTop=top;
   };
 }
 function visit({resumeList=false,restoring=false,parkedTop,restoreTop,switchingStage=false,switchingSource=false}={}){
   const raw=location.hash.slice(1);
   if(/^news(?:[/?]|$)/.test(raw)){location.replace('./updates.html#'+raw);return}
   if(raw==='search'&&by('tabs').querySelector('a[aria-current]')){by(kind==='cards'?'card-q':'q').focus();return}
   const i=raw.indexOf('?'),[section,id]=(i<0?raw:raw.slice(0,i)).split('/');
   const params=new URLSearchParams(i<0?'':raw.slice(i+1));
   const old=visible?.key;
   kind=section==='bosses'?'monsters':stageTabs.has(section)?'stages':Object.hasOwn(tabs,section)?section:'cards';
   const row=roster[kind].find(x=>String(x.id)===id);
   tabKey=kind;
   if(kind==='stages'&&(row?dungeonModes.has(row.mode):section==='raids'||dungeonModes.has(params.get('type'))))tabKey='raids';
   // Retire the old scope without losing explicit filters or shared details.
   if(section==='bosses'||params.has('scope')){
     params.delete('scope');
     const hash='#'+kind+(row?'/'+row.id:'')+(params.size?'?'+params:'');
     try{history.replaceState(history.state,'',hash);window.HansApp?.remember()}catch{ /* Local file */ }
   }
   if(row&&resumeList&&visible){
     back=visible.hash;
   }else if(!dialog.open||!row){
     // During a cross-page transition the viewport still belongs to the
     // outgoing page. Keep each atlas tab's own offset on both sides.
     if(visible&&old!==tabKey){
       views.delete(old);
       app.gs.restore();cardUI.restore();moreEffects(false);
     }
     for(const [key,a] of links){
       if(key===tabKey)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
     }
     planner.hidden=tabKey!=='raids';
     const isCard=kind==='cards';
     by('book').className=isCard?'card-catalog boss-page':'';
     by('search').hidden=isCard;
     by('filters').hidden=by('card-bar').hidden=!isCard;
     list=params.get('view')!=='grid';
     if(isCard){
       cardUI.load(params);
       by('positive').checked=params.get('positive')==='1';
       by('proc-text').value=(params.get('proc')||'').slice(0,100);
       moreEffects(prior?.expanded===true||!!cardUI.controls.tag.value);
       legacyType=app.options('cards').type.some(([v])=>params.get('type')===v)?params.get('type'):'';
       starred=params.get('saved')==='1';
     }else{
       const isDungeon=tabKey==='raids';
       by('chapter').hidden=isDungeon;
       const typeLabel=isDungeon?'全部副本':kind==='stages'?'全部模式':'全部分類';
       by('type').setAttribute('aria-label',typeLabel);
       for(const [key,original] of Object.entries(app.options(kind))){
         const options=kind!=='stages'?original:key==='chapter'?(isDungeon?[]:original):
           original.filter(([mode])=>dungeonModes.has(mode)===isDungeon);
         const select=by(key);
         if(old!==tabKey)select.innerHTML='<option value="">'+(key==='chapter'?'全部章節':typeLabel)+'</option>'+
           options.map(([v,t])=>'<option value="'+esc(v)+'">'+esc(t)+'</option>').join('');
         select.value=options.some(([v])=>params.get(key)===v)?params.get(key):'';
       }
       by('q').value=(params.get('q')||'').slice(0,100);
       by('q').placeholder=hints[tabKey][0];by('tip').textContent=hints[tabKey][1];
     }
     page=Math.max(1,parseInt(params.get('page'),10)||1);
     if(!row&&dialog.open){dialog.close();stageSwitch(null);by('detail').onclick=null;by('detail').replaceChildren()}
     const view=render(false);
     back=view.hash;
     if(!row&&old&&old!==tabKey){
       if(restoreTop)restoreTop(view.top??0);
       else if(view.top!=null)window.scrollTo({top:view.top,behavior:'instant'});
       else{
         const tabs=by('tabs'),wrap=tabs.parentElement;
         // When the tabs are pinned, the old list may be thousands of pixels
         // down. Start a new category at its controls without jumping the banner.
         if(wrap&&wrap.getBoundingClientRect().top<tabs.getBoundingClientRect().top-1)
           wrap.scrollIntoView({block:'start'});
         else if(!window.HansApp)tabs.scrollIntoView({block:'nearest'});
       }
     }
     if(!row&&origin){
       const hit=quickOrigin&&isCard&&by('card-match-list').querySelector('[data-card-hit="'+quickOrigin+'"]');
       const target=hit||Array.from(by('results').querySelectorAll('a')).find(a=>a.hash===origin);
       target?.focus({preventScroll:true});
       origin=quickOrigin=null;
     }
   }
   if(!row)return;
   if(!dialog.open)origin=location.hash;
   by('return').href=back;
   // A link can change card grades while a dialog is already open. The
   // underlying list must retain its own filters when the user goes back.
   const preview=kind==='cards'&&(resumeList||dialog.open)&&
     ['lap','difficulty','job'].some(key=>params.has(key));
   const gs=preview?createCardGS(data.gs.groups,data,false):app.gs;
   if(preview){
     const difficulty=params.get('difficulty')??app.gs.difficulty;
     gs.setJob(params.get('job')??app.gs.job);gs.setLap(params.get('lap')??app.gs.lap);
     gs.setDifficulty(difficulty==='none'?'':difficulty);
   }
   // A shared link takes precedence over a saved legacy grade for this dialog.
   const oldIndex=restoring?prior?.detail?.grade:null;
   const requested=params.get('grade')??(kind==='cards'&&row.raidStage&&params.get('difficulty')==='normal'?'副本':
     kind==='cards'&&Number.isInteger(oldIndex)?gs.level(row).labels[oldIndex]:null);
   const activeCard=kind==='cards'?gs.preview(row,requested):null;
   const enemy=kind==='monsters'?app.monsterRaid(row,params.get('raid'),params.get('difficulty')):null;
   const raid=enemy?.d||(kind==='stages'&&app.raidLevel(row,params.get('difficulty')));
   stageSwitch(kind==='stages'?row:enemy?.s,params,raid,enemy?row:null);
   const box=by('detail'),changingEnemy=enemy&&switchingStage;
   const portrait=changingEnemy&&box.querySelector('.raid-enemy-head .media');
   const savedFolds=restoring&&enemy&&prior?.detail?.raidFolds;
   const openFolds=changingEnemy?openRaidFolds():Array.isArray(savedFolds)?savedFolds:[];
   box.innerHTML=app.detail(kind,row,gs,activeCard||raid?.id,enemy?.s.id);
   if(portrait)box.querySelector('.raid-enemy-head .media')?.replaceWith(portrait);
   if(enemy)for(const fold of box.querySelectorAll('[data-raid-fold]'))fold.open=openFolds.includes(fold.dataset.raidFold);
   if(activeCard){
     let displayedGrade=activeCard.labels[activeCard.i];
     const toolbar=box.querySelector('.cd-id');
     if(toolbar&&window.HansGuide?.transfer){
       const send=window.HansGuide.transfer(toolbar,'帶入試算',()=>({
         atlas:'card',id:row.id,name:row.name,grade:displayedGrade
       }),'sockets');
       send.className='hg-send';
     }
     CardUI.bindGrades(by('detail'),dialog,row,gs,v=>app.detail('cards',row,gs,v),grade=>{
       displayedGrade=grade;
       params.set('grade',grade);
       try{
         history.replaceState(history.state,'','#cards/'+row.id+'?'+params);
         window.HansApp?.remember();
       }catch{ /* An offline file may have an opaque origin. */ }
     },by('stage-switch'));
   }else if(raid){
     by('detail').onclick=e=>{
       const source=enemy&&e.target.closest('button[data-raid-source]')?.dataset.raidSource;
       if(source){
         if(source===enemy.s.id||!enemy.raids.some(s=>s.id===source))return;
         params.set('raid',source);
         switchDetail('#monsters/'+encodeURIComponent(row.id),params,true);
         return;
       }
       const key=e.target.closest('button[data-jump]')?.dataset.jump;
       if(!key)return;
       const part=Array.from(by('detail').querySelectorAll('[data-stage-part]')).find(x=>x.dataset.stagePart===key);
       if(!part)return;
       part.tabIndex=-1;
       part.focus({preventScroll:true});
       part.scrollIntoView({block:'start',behavior:'instant'});
     };
   }else by('detail').onclick=null;
   if(!changingEnemy)window.HansGuide?.recent(activeCard?'card':kind==='stages'?'stage':'monster',row);
   if(!dialog.open)dialog.showModal();
   dialog.scrollTop=0;
   const target=switchingSource?box.querySelector('[data-raid-source][aria-pressed="true"]'):
     switchingStage&&by('stage-switch').querySelector('[aria-pressed="true"]');
   (target||by('close')).focus({preventScroll:true});
   renderImages(by('detail'));
   if(activeCard&&restoring)CardUI.restoreDetail(dialog,prior?.detail);
 }
 const close=()=>{location.replace(back)};
 by('return').onclick=e=>{e.preventDefault();close()};
 dialog.oncancel=e=>{e.preventDefault();close()};
 by('close').onclick=close;
 by('search').onreset=reset;
 by('search').onsubmit=e=>{e.preventDefault();by('q').blur()};
 by('search').oninput=event=>{if(!event?.isComposing)updateCardList()};
 by('q').oncompositionend=updateCardList;
 by('filters').onreset=reset;
 const query=by('card-q'),quickList=by('card-match-list');
 by('filters').onsubmit=e=>{
   e.preventDefault();updateCardList();
   if(!visible.count){query.focus();return}
   query.blur();
   window.HansGuide?.closeSheet();
   CardUI.showResults(by('results'));
 };
 quickList.onclick=e=>{
   const button=e.target.closest('button[data-card-hit]');
   if(!button)return;
   window.HansGuide?.closeSheet();
   quickOrigin=button.dataset.cardHit;
   location.hash=visible.hash.replace('#cards','#cards/'+quickOrigin);
 };
 query.onkeydown=quickList.onkeydown=e=>{
   if(e.isComposing||e.keyCode===229||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
   if(e.key==='Escape'&&e.target!==query){e.preventDefault();query.focus();return}
   if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
   const hits=Array.from(quickList.querySelectorAll('button'));
   if(!hits.length)return;
   const down=e.key==='ArrowDown',i=hits.indexOf(e.target);
   const next=i<0?(down?hits[0]:hits.at(-1)):hits[i+(down?1:-1)];
   e.preventDefault();(next||query).focus();
 };
 // Render IME candidates without writing each intermediate string into the URL.
 // The final input/compositionend and a browser's native search clear commit it.
 query.oninput=e=>{page=1;render(!e?.isComposing)};
 query.oncompositionend=query.onsearch=query.onchange=updateCardList;
 by('all').onclick=()=>{starred=false;updateCardList()};
 by('starred').onclick=()=>{starred=true;updateCardList()};
 by('grid').onclick=()=>{list=false;render(true)};
 by('list').onclick=()=>{list=true;render(true)};
 by('results').onclick=e=>{
   const button=e.target.closest('button[data-star]');
   if(!button||kind!=='cards')return;
   const id=Number(button.dataset.star);
   by('card-notice').textContent=saved.toggle(id);render(true);renderPlan();
   (by('results').querySelector('[data-star="'+id+'"]')||by('starred')).focus({preventScroll:true});
 };
 listen('resetBrowse',()=>{
   views.clear();visible=null;origin=quickOrigin=null;
   for(const [key,a] of links)a.href='#'+key;
   if(help)help.open=false;
   if(planner)planner.open=false;
   onlyStars=false;planKey='';grade.value='normal';team.value='30';
   app.gs.restore();cardUI.restore();cardUI.setFolded();moreEffects(false);
 });
 listen('pageshow',e=>{
   if(e.persisted){app.gs.restore();cardUI.restore();saved.restore();visit();renderPlan()}
 });
 listen('activate',()=>{
   saved.restore();renderPlan();
   if(!dialog.open&&kind==='cards')render(false);
   if(deferredImages)renderImages(by('results'));
 });
 listen('hashchange',visit);
 function openRaidFolds(){
   return Array.from(by('detail').querySelectorAll('[data-raid-fold][open]'),p=>p.dataset.raidFold);
 }
 visit();
 window.HansApp?.persist?.('atlas',()=>({
   planner:{open:planner.open,favorites:onlyStars,grade:grade.value,team:Number(team.value),opened:openedStops()},
   expanded,folded:cardUI.folded,help:help?.open,
   detail:kind==='cards'?CardUI.detailState(dialog):kind==='monsters'&&dialog.open?{raidFolds:openRaidFolds()}:undefined,
   tabs:Object.fromEntries([...views].map(([key,view])=>[key,{
     query:view.hash.slice(key.length+1),top:view===visible?window.scrollY:view.top
   }]))
 }));
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('atlas',mountAtlas);
else if(typeof document!=='undefined')mountAtlas();
