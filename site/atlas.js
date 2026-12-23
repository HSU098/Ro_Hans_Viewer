'use strict';
// The same index powers offline navigation, full-text search and validation.
function createAtlas(data,history){
 const ui=typeof module==='object'&&module.exports?require('./card-ui.js'):CardUI;
 const {stages,monsters,cards,sets,gear,sprites}=data;
 const gs=(typeof module==='object'&&module.exports?require('./gs.js'):createCardGS)(data.gs.groups,data);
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
 const where=new Map(monsters.map(x=>[x.id,stages.filter(s=>residents(s).includes(x.id))]));
 const mapped=new Map(monsters.map(x=>[x.id,cards.filter(c=>c.monsterId===x.id)]));
 const npcOnly=c=>[4463,4998].includes(c.id);
 const originals=s=>['一般','特殊'].includes(s.mode);
 const available=new Map(stages.map(s=>{
   const ids=new Set((s.cards||[]).map(n=>s.mode==='遠征副本'?n-6000000:n));
   if(originals(s)||s.chapter===6)for(const id of residents(s))for(const c of mapped.get(id)){
     if(!npcOnly(c)&&!c.sources.includes('英雄')&&c.chapters.includes(s.chapter))ids.add(c.id);
   }
   return [s.id,[...ids].map(n=>card.get(n))];
 }));
 const sources=new Map(cards.map(c=>[c.id,stages.filter(s=>available.get(s.id).includes(c))]));
 const role=(s,id)=>s.hosts?.includes(id)?'宿主':s.intruders.includes(id)?'闖入':s.duo.includes(id)?'雙王':
   s.bossType&&s.bosses.at(-1)===id?s.bossType:s.bosses.includes(id)?'BOSS':s.summons.includes(id)?'召喚':monster.get(id).type;
 const timing=(s,id)=>s.intruders.includes(id)?s.intruderAt:s.bossTimes[s.bosses.indexOf(id)];
 const equipmentLinks=ids=>pills((ids||[]).map(id=>'<a class="pill" href="./equipment.html#equipment/'+id+'">'+esc(gear[id])+'</a>'));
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
     effectText=norm(v.effect||'');
     fields=[gs.category(x),x.slot,x.monster,x.monsterId,x.monsterId?name(monster.get(x.monsterId)):'',v.stats,v.effect,v.tag,...x.sets,...x.notes,...sources.get(x.id).flatMap(stageTitle)];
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
 for(const [k,list] of Object.entries(roster))index[k]=list.map(x=>catalog(k,x));
 let indexedGrade=gs.summary;
 function find(kind,{chapter:ch='',region='',type='',slot='',q='',sort='',categories='',tag='',rarity='',proc='',positive=''}={}){
   if(kind==='cards'&&indexedGrade!==gs.summary){
     index.cards=cards.map(x=>catalog('cards',x));indexedGrade=gs.summary;
   }
   const words=search.terms(q),phrase=kind==='cards'?norm(proc.trim()):'';
   const chapters=ch===''?null:new Set(String(ch).split(',').map(v=>v==='raid'?v:Number(v)));
   const [groups,slots,effects,ranks]=[categories,slot,tag,rarity].map(v=>kind==='cards'&&v?new Set(v.split(',')):null);
   const regions=region?new Set(region.split(',')):null;
   const matches=index[kind].filter(row=>(!phrase||row.effectText.includes(phrase))&&
    (!regions||regions.has(row.x.region))&&(!groups||groups.has(gs.category(row.x)))&&(!ranks||ranks.has(row.x.rarity))&&
    (!chapters||row.chapters.some(n=>chapters.has(n)))&&(!type||row.classes.includes(type))&&
    (!slots||slots.has(row.x.slot))&&(!effects||(positive==='1'?row.gains:row.effects).some(t=>effects.has(t)))&&
    search.matches(words,row.haystack,kind==='cards'?row.x.id:null)).map(row=>row.x);
   if(kind!=='cards')return matches;
   if(!sort||sort==='id')return matches.sort((a,b)=>a.id-b.id);
   if(sort==='chapter')return matches.sort((a,b)=>(a.chapters[0]||99)-(b.chapters[0]||99)||a.id-b.id);
   if(sort==='name'||sort==='slot')return matches.sort((a,b)=>a[sort].localeCompare(b[sort],'zh-Hant-TW')||a.id-b.id);
   return gs.order(matches,sort,x=>gs.preview(x).scores);
 }
 function options(kind){
   const sections=kind==='cards'?[1,2,3,4,5,6,'raid',0]:[1,2,3,4,5,6,0];
   return {chapter:sections.map(n=>[String(n),n===0&&kind==='cards'?'其他':chapter(n)]),
     type:unique(index[kind].flatMap(row=>row.classes)).map(t=>[t,kind==='monsters'&&t==='一般'?'一般怪物':t])};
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
 const pill=(kind,x,suffix='')=>'<a class="pill" href="#'+kind+'/'+esc(x.id)+'">'+esc(name(x))+(suffix?'<b>'+esc(suffix)+'</b>':'')+'</a>';
 const route=(kind,x,left,right)=>'<a class="route" href="#'+kind+'/'+esc(x.id)+'"><b>'+esc(left)+'</b><span>'+esc(name(x))+'</span><small>'+esc(right)+' ›</small></a>';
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
 function stageDetail(s){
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
 function monsterRoutes(x){
   if(x.id==='wb_lost_dragon')return '<section class="drop-areas monster-routes">'+group('出現關卡',
     '<ul class="drop-routes"><li><div class="drop-head"><h4><span>世界王</span>每週四與週日登場</h4>'+
     '<div class="monster-times"><b>當日出現時間待確認</b></div></div>'+
     '<small>地點與關卡難度待確認</small></li></ul>')+'</section>';
   const regular=new Map(),extra=new Map();
   function add(rows,s,events){
     const area=stageLocation(s)||s.mode,title=routeTitle(s);
     const difficulty=s.hero?heroDifficulty(s):
       s.mode==='每日王'?'輪替候選':s.mode==='個人副本'?'依進度調整難度':
       s.mode==='遠征副本'?(s.note?.startsWith('普通難度')?'普通難度':'難度待確認'):
       s.mode==='無限之塔'?'各主題彙整':s.region?(s.gates?.length===6?'關卡周目 1～6':''):s.mode;
     const note=['劇情','無限之塔'].includes(s.mode)?'不掉落裝備與卡片':
       s.mode==='特殊'?'活動開放狀態待確認':'';
     // Combine difficulties only if the place, role and every recorded time match.
     const key=JSON.stringify([s.chapter,area,title,events,note]);
     if(!rows.has(key))rows.set(key,{chapter:s.chapter,area,events,links:[],note});
     const {links}=rows.get(key);
     const full=[title,difficulty].filter(Boolean).join(' · ');
     links.push('<a class="pill" href="#stages/'+encodeURIComponent(s.id)+'" aria-label="'+esc(full)+'">'+
       esc(links.length&&difficulty?difficulty:full)+'</a>');
   }
   for(const s of where.get(x.id))add(regular,s,[[monsterRole(s,x.id),timing(s,x.id)]]);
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
       const times=row.events.map(([label,t,leave])=>'<span>'+esc(label)+' · <b>'+
         (t==null?'出現時間待確認':'開場後 '+time(t))+'</b>'+(leave==null?'':'，'+time(leave)+' 撤離')+'</span>').join('');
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
 function monsterDetail(x){
   const props=[['基礎等級',x.level],['HP',number(x.hp)],['傷害',number(x.damage)],['移速',number(x.speed)],['經驗',number(x.exp)],['種族',x.race],['屬性',elementText(x)||null],['體型',x.size]];
   if(x.ranged)props.push(['遠程距離',x.ranged.range],['遠程冷卻',x.ranged.cd+' 秒']);
   let body=tags([rank(x.type),tag(x.id)])+'<h2 id="title">'+esc(name(x))+'</h2>'+screen([media(x)])+
   stats(props)+para('表列基礎值。難度、周目、英雄強化與隊伍調整後的數值待確認。');
   body+=para(x.note,'focus');
   if(x.hatch)body+=group('孵化',pill('monsters',monster.get(x.hatch.id),x.hatch.secs+' 秒'));
   body+=monsterRoutes(x);
   const list=mapped.get(x.id);
   body+=group('關聯卡片',list.map(c=>route('cards',c,'#'+c.id,npcOnly(c)?'僅限節慶 NPC':focusCard(c))).join(''));
   if(list.length)body+=para('卡冊對應與實際掉落條件可能不同。點選卡片查核可取得的模式與例外。');
   if(x.id==='wb_lost_dragon')body+=group('世界王限定裝備',equipmentLinks([19295]))+para('另有外觀「黃龍天翼」 #19104。實際取得條件與機率待確認。');
   else if(x.type.startsWith('副本'))body+=para('副本裝備及卡片依副本池與擲骰規則分配，請開啟上方關卡。','focus');
   else body+=group('裝備掉落候選',equipmentLinks(x.gear))+group('寵物蛋',para(x.egg?gear[x.egg]+'  #'+x.egg:'待確認'))+para('僅列一般掉落對應。副本另有獨立裝備池，實際機率待確認。');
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
     if(!groups.has(key))groups.set(key,{chapter:raid?s.mode:chapter(s.chapter),area,note,
       ...(raid?{raidId:6000000+c.id}:{}),stages:[]});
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
   let body=ui.profile(c,scoresFor,v,art,meta);
   if(picture?.shared)body+=para('與「'+picture.alt+'」共用卡圖');
   if(v.fallback)body+=para(v.raid?'可在清單的「副本難度」選擇惡夢或地獄 I～V。':c.id===300251?'飛拉加里安卡片僅有原卡，不套用周目。':'補償卡不分周目，保留原值。');
   body+=ui.setEffects(c,scoresFor,v,sets,id=>card.get(id)?.name);
   const routes=sources.get(c.id),drops=cardDrops(c);
   body+=ui.dropAreas(drops,scoresFor,v);
   body+=para((c.dropRate.startsWith('V')?'歷史公告　':'個別掉率　')+c.dropRate+(c.dropRate.startsWith('V')?'。現行個人機率待確認。':''),'focus');
   const notes=c.notes.filter(t=>!drops.methods.includes(t)&&!(t.includes('此處列原卡數值')&&v.i));
   if(notes.length||c.raidStage||routes.some(originals)){
     body+='<details class="cd-fold"><summary>掉落規則與效果補充</summary>'+notes.map(t=>para(t)).join('')+
       (c.raidStage?para(raidRule):'')+(routes.some(originals)?para(basicRule):'')+'</details>';
   }
   return body+ui.cardHistory(history,c.id,v.labels[v.i])+
     '<div class="cd-note">GS 依遊戲公開公式推算，未計角色、裝備與套裝修正。</div>';
 }
 function detail(kind,x,scoresFor,v){
   if(kind==='stages')return stageDetail(x);
   if(kind==='cards')return cardDetail(x,scoresFor,v);
   return monsterDetail(x);
 }
 return {tabs,roster,find,options,detail,tile,esc,mediaURL,media,frameHTML,level,where,sources,available,gs,cardDrops,stageVariants};
}

if(typeof module==='object'&&module.exports)module.exports=createAtlas;
function mountAtlas(){
 const listen=window.HansApp?.listen||((type,listener)=>window.addEventListener(type,listener));
 const by=id=>document.getElementById(id);
 const data=JSON.parse(by('atlas-data').textContent);
 const app=createAtlas(data,CardUI.historyData()),{tabs,roster,esc}=app;
 const photos=new Map();
 for(const list of [data.cards,data.monsters])for(const item of list){
   const info=app.media(item,list===data.cards);
   if(info)photos.set(info.key,info);
 }
 const pageSize=18,dialog=by('panel'),fields=['q','chapter','type'];
 const imagesOK=HansPortraits.supported();
 let kind='stages',page=1,back='',origin=null,quickOrigin=null;
 const hints={
   stages:['搜尋關卡、怪物、卡片、裝備或材料','時間從開場算起。無際篇章可搜「火攻」查看建議用火屬性攻擊的關卡。每日王為輪替候選，特殊關卡開放狀態待確認。'],
   monsters:['搜尋怪物、地圖、卡片、裝備或蛋','可依分類找 MVP、MINI、雙王或闖入者。點選怪物可查出現關卡、裝備候選、卡片與寵物蛋。'],
   cards:['卡名、編號、效果、套裝或關卡','選擇周目或強化上限，點卡片查看實際等級與三類 GS。']
 };
 by('stamp').textContent='HANS   V'+data.version+'　·　'+data.verified+' 核對';
 by('tabs').innerHTML=Object.entries(tabs).map(([key,t])=>'<a href="#'+key+'">'+t+'<small>'+roster[key].length+'</small></a>').join('')+
   '<a href="./equipment.html">裝備<small>'+esc(by('tabs').dataset?.equipment)+'</small></a>';
 // Keep one list per tab. Its link includes the filters so Back and shared links
 // are still authoritative, even after the tab has been used several times.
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
 const cardUI=CardUI.mount(id=>by(names[id]||id),data.cards,app.gs,app.options('cards').chapter,updateCardList);
 const saved=CardUI.favorites();
 const frontier=document.querySelector?.('.frontier details'),help=document.querySelector?.('main details.help');
 const prior=window.HansApp?.saved?.('atlas');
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
 if(frontier)frontier.open=prior?.frontier===true;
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
   const named=rows.filter(c=>HansSearch.matches(words,HansSearch.normalize(c.name),c.id));
   const hits=[...new Set([...named.slice(0,4),...rows.slice(0,4)])].slice(0,4);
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
   let view=views.get(kind);
   const results=by('results');
   if(!view||view.signature!==signature||view.page!==page){
     const all=app.find(kind,state());
     const liked=isCard?all.filter(c=>saved.stars.has(c.id)):[];
     const rows=isCard&&starred?liked:all;
     const pages=Math.max(1,Math.ceil(rows.length/pageSize));
     page=Math.min(page,pages);
     const from=(page-1)*pageSize,suf=suffix();
     const hash='#'+kind+suf.replaceAll('&amp;','&');
     const markup=rows.slice(from,from+pageSize).map(x=>app.tile(kind,x,imagesOK,suf,{list,stars:saved.stars})).join('')||
       '<div class="empty">找不到符合的資料。試試較短的關鍵字。<button type="button" id="clear">清除篩選</button></div>';
     if(visible?.kind===kind)CardUI.replaceRows(results,markup);
     else results.innerHTML=markup;
     if(by('clear'))by('clear').onclick=reset;
     const top=view?.hash===hash?view.top:undefined;
     view={kind,page,pages,signature,hash,top,count:rows.length,total:all.length,liked:liked.length,nodes:Array.from(results.childNodes),
       quick:isCard?quickMatches(rows):null};
     views.set(kind,view);
     if(links.has(kind))links.get(kind).href=hash;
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
     by('count').textContent=tabs[kind]+'　'+view.count+' / '+roster[kind].length+' 筆';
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
 function stageSwitch(s,params){
   const bar=by('stage-switch'),options=s?app.stageVariants(s):[];
   bar.hidden=options.length<2;
   bar.onclick=null;
   bar.innerHTML=bar.hidden?'':options.map(({id,label})=>
     '<button type="button" data-stage-difficulty="'+esc(id)+'" aria-controls="detail" aria-pressed="'+(id===s.id)+'">'+esc(label)+'</button>').join('');
   if(bar.hidden)return;
   bar.onclick=e=>{
     const id=e.target.closest('button[data-stage-difficulty]')?.dataset.stageDifficulty;
     if(id===s.id||!options.some(x=>x.id===id))return;
     // Keep the same part in view even when pressure enemies add several rows.
     const top=dialog.scrollTop,atEnd=top>0&&dialog.scrollHeight-top-dialog.clientHeight<=1;
     const parts=()=>Array.from(by('detail').querySelectorAll('[data-stage-part]'));
     const anchor=top&&!atEnd&&parts().findLast(p=>p.getBoundingClientRect().top<=bar.parentElement.getBoundingClientRect().bottom+18);
     const before=anchor&&anchor.getBoundingClientRect().top;
     const hash='#stages/'+encodeURIComponent(id)+(params.size?'?'+params:'');
     try{history.replaceState(history.state,'',hash)}catch{location.replace(hash);return}
     visit({switchingStage:true});
     if(atEnd)dialog.scrollTop=dialog.scrollHeight;
     else if(anchor){
       const match=parts().find(p=>p.dataset.stagePart===anchor.dataset.stagePart);
       if(match)dialog.scrollTop+=match.getBoundingClientRect().top-before;
     }else dialog.scrollTop=top;
     window.HansApp?.remember();
   };
 }
 function visit({resumeList=false,restoring=false,parkedTop,restoreTop,switchingStage=false}={}){
   const raw=location.hash.slice(1);
   if(/^news(?:[/?]|$)/.test(raw)){location.replace('./updates.html#'+raw);return}
   if(raw==='search'&&by('tabs').querySelector('a[aria-current]')){by(kind==='cards'?'card-q':'q').focus();return}
   const i=raw.indexOf('?'),[section,id]=(i<0?raw:raw.slice(0,i)).split('/');
   const params=new URLSearchParams(i<0?'':raw.slice(i+1));
   const old=visible?.kind;
   kind=section==='bosses'?'monsters':Object.hasOwn(tabs,section)?section:'stages';
   const row=roster[kind].find(x=>String(x.id)===id);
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
     if(visible&&old!==kind)visible.top=parkedTop??window.scrollY;
     for(const [key,a] of links){
       if(key===kind)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
     }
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
       const typeLabel=kind==='stages'?'全部模式':'全部分類';
       by('type').setAttribute('aria-label',typeLabel);
       for(const [key,options] of Object.entries(app.options(kind))){
         const select=by(key);
         if(old!==kind)select.innerHTML='<option value="">'+(key==='chapter'?'全部章節':typeLabel)+'</option>'+
           options.map(([v,t])=>'<option value="'+esc(v)+'">'+esc(t)+'</option>').join('');
         select.value=options.some(([v])=>params.get(key)===v)?params.get(key):'';
       }
       by('q').value=(params.get('q')||'').slice(0,100);
       by('q').placeholder=hints[kind][0];by('tip').textContent=hints[kind][1];
     }
     page=Math.max(1,parseInt(params.get('page'),10)||1);
     if(!row&&dialog.open){dialog.close();stageSwitch(null);by('detail').onclick=null;by('detail').replaceChildren()}
     const view=render(false);
     back=view.hash;
     if(!row&&old&&old!==kind){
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
   const gs=preview?createCardGS(data.gs.groups,data):app.gs;
   if(preview){
     const difficulty=params.get('difficulty')??app.gs.difficulty;
     gs.setJob(params.get('job')??app.gs.job);gs.setLap(params.get('lap')??app.gs.lap);
     gs.setDifficulty(difficulty==='none'?'':difficulty);
   }
   // A shared link takes precedence over a saved legacy grade for this dialog.
   const oldIndex=restoring?prior?.detail?.grade:null;
   const requested=params.get('grade')??(kind==='cards'&&Number.isInteger(oldIndex)?gs.level(row).labels[oldIndex]:null);
   const activeCard=kind==='cards'?gs.preview(row,requested):null;
   stageSwitch(kind==='stages'?row:null,params);
   by('detail').innerHTML=app.detail(kind,row,gs,activeCard);
   if(activeCard){
     CardUI.bindGrades(by('detail'),dialog,row,gs,v=>app.detail('cards',row,gs,v),grade=>{
       params.set('grade',grade);
       try{
         history.replaceState(history.state,'','#cards/'+row.id+'?'+params);
         window.HansApp?.remember();
       }catch{ /* An offline file may have an opaque origin. */ }
     });
   }else by('detail').onclick=null;
   window.HansGuide?.recent(activeCard?'card':kind==='stages'?'stage':'monster',row);
   if(!dialog.open)dialog.showModal();
   dialog.scrollTop=0;
   const target=switchingStage&&by('stage-switch').querySelector('[aria-pressed="true"]');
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
   by('card-notice').textContent=saved.toggle(id);render(true);
   (by('results').querySelector('[data-star="'+id+'"]')||by('starred')).focus({preventScroll:true});
 };
 listen('pageshow',e=>{
   if(e.persisted){app.gs.restore();cardUI.restore();saved.restore();visit()}
 });
 listen('activate',()=>{
   saved.restore();
   if(!dialog.open&&kind==='cards')render(false);
   if(deferredImages)renderImages(by('results'));
 });
 listen('hashchange',visit);
 visit();
 window.HansApp?.persist?.('atlas',()=>({
   expanded,folded:cardUI.folded,frontier:frontier?.open,help:help?.open,
   detail:kind==='cards'?CardUI.detailState(dialog):undefined,
   tabs:Object.fromEntries([...views].map(([key,view])=>[key,{
     query:view.hash.slice(key.length+1),top:view===visible?window.scrollY:view.top
   }]))
 }));
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('atlas',mountAtlas);
else if(typeof document!=='undefined')mountAtlas();
