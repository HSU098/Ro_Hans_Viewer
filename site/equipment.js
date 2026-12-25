'use strict';
function rateOptions(rate){
 return '<option value="choose" disabled selected>選擇倍率</option>'+
   (rate!=null?'<option value="'+rate+'">追平 ×'+rate+'</option>':'')+HansGear.rateChoices.map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('');
}
function rateText(rate){
 return rate==null?'×3 內無法追平':'×'+rate;
}
function mountEquipment(){
 const listen=typeof window!=='undefined'&&window.HansApp?.listen||((type,fn)=>window.addEventListener(type,fn));
 const by=id=>document.getElementById(id);
 const data=JSON.parse(by('equipment-data').textContent);
 const {item,monster,stage,sets,hellSets,find,findMaterials,listedJobsFor,dropRoutes,drops,availability}=createEquipmentIndex(data);
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const chapter=n=>n===6?'無際篇章':n?'第'+'一二三四五'[n-1]+'章':'跨章／其他';
 const chapters=[1,2,3,4,5,6,0].map(n=>[String(n),chapter(n)]);
 const slots=['武器','盾牌','頭飾（上）','頭飾（中）','頭飾（下）','盔甲','披肩','鞋子','飾品'];
 const origins=['一般怪物','BOSS','遠征副本','地獄套裝','區域套裝','世界王限定','新手裝備','怪物不掉落','來源待確認'];
 const elements=['水','地','火','風','毒','聖','暗','念','不死','無'];
 const areas=[...sets.values()].map(s=>s.region);
 const types=[...new Set(data.items.map(x=>x.type))];
 const panel=by('panel'),results=by('results');
 const prior=window.HansApp?.saved?.('equipment');
 const guideBox=document.querySelector?.('.gear-guide'),help=document.querySelector?.('main details.help');
 if(guideBox)guideBox.open=prior?.guide===true;
 if(help)help.open=prior?.help===true;
 let grid=prior?.grid===true;
 let raidQuality=Number.isInteger(prior?.raidQuality)&&equipmentQualities[prior.raidQuality]?prior.raidQuality:4;
 let lastTier;
 if(item.get(prior?.tier?.id)?.stars&&Number.isInteger(prior.tier.value)&&prior.tier.value>=1&&prior.tier.value<=12)
   lastTier={id:prior.tier.id,value:prior.tier.value,preview:equipmentVersions.find(([n])=>n===prior.tier.preview)?.[0]??10};
 const versionMenu=src=>equipmentVersions.map(([n,label])=>{
   const hint=n<11?'':n===12&&src&&!src.special?'（僅假設）':'（試算）';
   return '<option value="'+n+'">'+label+hint+'</option>';
 }).join('');
 const preview=by('gear-preview');
 preview.innerHTML=versionMenu();
 const display=by('gear-display'),dropButton=by('gear-drops'),freeButton=by('gear-free');
 const settings={},defaults={},optionsByKey={};
 function menu(key,id,values){
   const input=settings[key]=by('gear-'+id);
   optionsByKey[key]=values.map(([k])=>String(k));
   defaults[key]=String(values[0][0]);
   input.innerHTML=values.map(([value,label])=>'<option value="'+esc(value)+'">'+esc(label)+'</option>').join('');
   input.onchange=refresh;
 }
 const levels=data.raidLevels.map(l=>[l.id,l.label]);
 const sequence=Array.from({length:11},(_,i)=>i);
 const attributes=[...new Set(data.items.flatMap(x=>(x.stars||[]).map(v=>v.name)))];
 const statsOrder=['STR','AGI','VIT','INT','DEX','LUK'];
 menu('mainStat','stat',[['','全部主屬性'],...[...statsOrder,...attributes.filter(k=>!statsOrder.includes(k))].map(v=>[v,v])]);
 menu('dropT','tier',[['','全部階級'],...sequence.slice(1).map(i=>[i,'T'+i]),['unknown','待確認']]);
 menu('dropD','diff',[['','全部來源'],...levels]);
 menu('trialD','sim-level',[['','無難度加成'],...levels.slice(1)]);
 const boundOptions=data.frontier.gradeFactors.map((rate,i)=>[i+1,'第 '+(i+1)+' 階 · ×'+rate]);
 menu('trialL','trial-lap',[[0,'不計'],...boundOptions]);
 menu('trialQ','rarity',equipmentQualities.map((label,i)=>[i,label]));
 menu('trialR','refine',sequence.map(i=>[i,'+'+i]));
 menu('trialS','stars',sequence.map(i=>[i,i+' 星']));
 let free=false;
 const activeSetting=k=>k==='mainStat'||k.startsWith(free?'trial':'drop');
 function displayMode(){
   display.hidden=power.active;
   dropButton.setAttribute('aria-pressed',String(!free));
   freeButton.setAttribute('aria-pressed',String(free));
   by('gear-version').hidden=by('gear-test-diff').hidden=by('gear-enhance').hidden=power.active||!free;
   by('gear-drop-tier').hidden=by('gear-drop-diff').hidden=free;
   settings.trialD.disabled=Number(preview.value)>10;
   by('gear-test-lap').hidden=power.active||!free;
   settings.trialL.disabled=![9,10,12].includes(+preview.value)||!!settings.trialD.value;
 }
 function dropInfoFor(x){
   return drops(x,{source:controls.source.value,chapter:controls.chapter.value,region:controls.region.value,
     dropT:free||settings.dropT.value==='unknown'?'':settings.dropT.value,dropD:free?'':settings.dropD.value});
 }
 by('stamp').textContent='HANS   V'+data.version+'　·　'+data.verified+' 核對';
 by('type').innerHTML='<option value="">全部類型</option>'+types.map(t=>'<option>'+esc(t)+'</option>').join('');
 by('set').innerHTML='<option value="">不限套裝</option>'+[...hellSets.values(),...sets.values()].map(s=>
   '<option value="'+esc(s.id)+'">'+(s.target?'地獄 V · ':'')+esc(s.name)+'</option>').join('');
 const jobStages=['一轉','二轉','三轉'];
 by('job').innerHTML='<option value="">全部職業</option>'+jobStages.map((label,i)=>
   '<optgroup label="'+label+'">'+data.jobs.filter(j=>j.stage===i+1).map(j=>
     '<option value="'+esc(j.id)+'">'+esc(j.name)+'</option>').join('')+'</optgroup>').join('');
 const tabTotal=document.querySelector?.('#tabs a[aria-current] small');
 const guide=data.frontier;
 const forge=guide?.forge;
 function forgeBonus(){
   return forge?'<p><b class="gear-trigger">主手鍛造 +'+forge.maxLevel+' · 基礎增傷 +'+forge.maxBonus+'%</b>'+
     '第一至五章與無際篇章符合條件時，單持、配盾或雙手武器 +10 增傷 105%，同屬雙刀各 +10 合計 120%。異屬雙刀待確認。'+
     '指定法術不必同屬，鍛造倍率最高 ×1.75（+75%）。遠征副本、世界王、PvP、公會戰、主戰場與無盡之塔不計入。</p>':'';
 }
 function materialList(materials){
   const regions=[...new Set(materials.map(m=>m.region))];
   return '<div class="gear-materials">'+regions.map(region=>
     '<section><a href="./atlas.html#stages?chapter=6&amp;type='+encodeURIComponent(region)+'">'+esc(region)+' →</a>'+
     materials.filter(m=>m.region===region).map(m=>'<div><b>'+esc(m.name)+'</b> <small>#'+m.id+'</small><small>'+esc(m.type)+'</small></div>').join('')+
     '</section>').join('')+'</div>';
 }
 function forgeGuide(){
   if(!forge)return '';
   return forgeBonus()+'<p>第一至五章不套用轉換器及相剋。無際篇章逐一比對目標，普攻與隨武器技能在武器和轉換器間擇優，選到鍛造屬性才有同屬增傷。選「無屬性」花費 0 點，仍會保留武器的鍛造屬性。</p>'+
     '<p>魔法技能另外比較技能屬性。火箭術、冰箭術、雷擊術適用魔法師、巫師、賢者、咒術士與元素使的鍛造加成。巫師與咒術士另有隕石術、火柱攻擊、暴風雪、霜凍之術、雷鳴術、怒雷強擊。賢者與元素使另有崩裂術、火元素領域、水元素領域。</p>'+
     '<p>聖、暗、念每一級都要兩種屬性石。聖用水與風、暗用火與地、念用風與地，兩種各消耗表列顆數。<a href="#equipment?simulate=1">查看 +1～+10 成功率、費用、增傷與戰力 →</a></p>'+
     '<h3>背包材料 · 屬性石與屬性材料</h3><p>屬性石可鍛造或兌換。用 '+forge.exchange+' 顆可換 1 顆指定屬性石，能混用，但不能含目標屬性。手續費與每日兌換上限待確認。其餘六種屬性材料目前沒有消耗用途。</p>'+
     materialList(forge.materials)+'<p>聖骸遺跡與幽冥幻境也會掉落屬性石，種類待確認。每日達上限後掉率降低，各區實際掉率及上限待確認。可在遊戲背包「材料」查看交易方式。</p>';
 }
 let mode=guide&&equipmentMode(guide,typeof prior?.mode==='string'?prior.mode:'normal');
 function modePicker(id,hell=false){
   return '<label class="gear-mode">適用模式<select id="'+id+'">'+Object.entries(equipmentModes).map(([key,name])=>
     '<option value="'+key+'"'+(key===mode.key?' selected':'')+'>'+(hell&&key==='pvp'?'PvP／公會戰':name)+'</option>').join('')+'</select></label>';
 }
 function gradeList(){
   return mode.factors.map((f,i)=>'<span>第 '+(i+1)+' 階<b>×'+f.toFixed(3).replace(/0$/,'')+'</b></span>').join('');
 }
 function switchMode(value){
   mode=equipmentMode(guide,value);
   by('guide-mode').value=mode.key;
   by('gear-grades').innerHTML=gradeList();
 }
 if(guide){
   by('guide').innerHTML='<h3>地獄 V 裝備與 T11</h3>'+
     '<p>更新前的地獄 IV、V 難度裝已升為地獄 V。更新後地獄 IV 新掉落維持 IV。地獄 V、新舊轉蛋 T11 與 T11・地獄 V 整件增幅已提高，實際倍率待確認。一般 T11 詞綴 ×1.3，T11・地獄 V 詞綴 ×2.7。</p>'+
     '<div class="pills"><a class="pill" href="#equipment?source=地獄套裝">地獄套裝 · 18 件</a>'+[...hellSets.values()].map(s=>
       '<a class="pill" href="#equipment?set='+esc(s.id)+'">'+esc(s.name+' · '+s.target)+'</a>').join('')+'</div>'+
     '<h3>周目與裝備階級</h3><p>'+esc(guide.gradeNote)+'</p>'+
     modePicker('guide-mode')+'<div class="gear-grades" id="gear-grades" aria-live="polite">'+gradeList()+'</div>'+
     '<p>'+esc(guide.modeNote)+'例如六周目的一般倍率為 ×2.00，改用世界王時為 ×1.50。</p>'+
     '<p>階級依取得周目判定，與裝備的 T 值分開。上述倍率不計入圖鑑數值。</p>'+
     '<h3>武器屬性與鐵匠鍛造</h3><p>無際武器共 24 把，23 把有明列屬性。船錨扳手沿用遊戲的預設無屬性。</p><p>'+esc(guide.forgeNote)+'</p>'+forgeGuide()+
     '<h3>五區套裝</h3><p>'+esc(guide.setNote)+'</p><div class="pills">'+[...sets.values()].map(s=>
       '<a class="pill" href="#equipment?set='+encodeURIComponent(s.id)+'">'+esc(s.region+' · '+s.name)+'</a>').join('')+'</div>';
   by('guide-mode').onchange=event=>switchMode(event.target.value);
 }
 const controls={
   q:by('q'),job:by('job'),type:by('type'),sort:by('sort'),set:by('set'),group:by('group'),
   chapter:createCardGS.checks(by('chapter'),'章節',chapters,refresh),
   slot:createCardGS.checks(by('slot'),'部位',slots,refresh),
   source:createCardGS.checks(by('source'),'來源',origins,refresh),
   region:createCardGS.checks(by('region'),'區域',areas,refresh),
   element:createCardGS.checks(by('element'),'屬性',elements,refresh)
 };
 const facets=by('gear-filters'),toggle=by('gear-filter-toggle');
 const applied=by('gear-applied'),form=by('search'),quick=by('gear-matches');
 let sheetOpen=false;
 function setExpanded(open){
   facets.hidden=!open;
   toggle.setAttribute('aria-expanded',String(open));
   toggle.textContent=open?'收合篩選':'展開篩選';
 }
 function openFacets(open){
   if(!open&&sheetOpen){window.HansGuide.closeSheet();return}
   setExpanded(open);
   if(!open)return;
   facets.querySelector?.('.gear-facets')?.scrollTo(0,0);
   sheetOpen=!!window.HansGuide?.sheet?.(form,()=>{
     sheetOpen=false;
     setExpanded(false);
     toggle.focus({preventScroll:true});
   },'篩選裝備');
   if(!sheetOpen)firstRow();
 }
 const multi=new Set(['slot','chapter','source','region','element']);
 const trialLabels={trialQ:'品質',trialR:'精煉',trialS:'升星',trialL:'無際',trialD:'難度'};
 const selectedLabel=field=>field.selectedOptions?.[0]?.textContent||field.value;
 function filterSummary(params,count){
   const chips=[];
   function add(key,value,label){
     chips.push('<button type="button" data-gear-filter="'+key+'" data-value="'+esc(value)+'" aria-label="移除'+esc(label)+'">'+esc(label)+' <span aria-hidden="true">×</span></button>');
   }
   for(const key of ['job','group','type','set',...multi]){
     const value=params.get(key);
     if(!value)continue;
     if(multi.has(key)){
       for(const part of value.split(','))add(key,part,key==='chapter'?chapter(Number(part)):part);
     }else add(key,value,selectedLabel(controls[key]));
   }
   if(!power.active){
     if(free)add('preview',preview.value,'自由試算 · '+selectedLabel(preview));
     for(const [key,field] of Object.entries(settings)){
       if(!activeSetting(key)||field.disabled||!params.has(key))continue;
       const prefix=trialLabels[key];
       add(key,field.value,(prefix?prefix+' ':'')+selectedLabel(field));
     }
   }
   applied.hidden=!chips.length;
   applied.innerHTML=chips.join('');
   by('gear-show-results').textContent='查看結果（'+count+' 件）';
   if(tabTotal){
     const all=data.items.length;
     tabTotal.textContent=count===all?String(all):count+'/'+all;
     tabTotal.title='符合 '+count+' 件，共 '+all+' 件';
   }
 }
 applied.onclick=e=>{
   const button=e.target.closest('[data-gear-filter]');
   if(!button)return;
   const {gearFilter:key,value}=button.dataset;
   if(key==='preview'){
     free=false;lastTier=undefined;preview.value='10';
     for(const [k,f] of Object.entries(settings))if(k.startsWith('trial'))f.value=defaults[k];
   }
   else if(Object.hasOwn(settings,key))settings[key].value=defaults[key];
   else if(Object.hasOwn(controls,key)){
     const field=controls[key];
     field.value=multi.has(key)?field.value.split(',').filter(v=>v!==value).join(','):'';
   }else return;
   refresh();
   (applied.querySelector?.('button')||toggle).focus({preventScroll:true});
 };
 function quickMatches(rows){
   quick.hidden=power.active||page!==1||!controls.q.value.trim();
   if(quick.hidden){by('gear-match-list').innerHTML='';return}
   by('gear-match-count').textContent=rows.length?'符合 '+rows.length+' 件':'找不到符合條件的裝備';
   by('gear-match-list').innerHTML=rows.slice(0,4).map(x=>
     '<a href="#equipment/'+x.id+esc(query)+'" aria-haspopup="dialog">'+esc(x.name)+' <small>#'+x.id+'</small></a>').join('');
 }
 quick.onclick=e=>{if(e.target.closest('a'))openFacets(false)};
 const affinity=mountAffinity({by,data,esc,item,prior:prior?.affinity});
 const compare=mountStatCompare({by,data,esc,slots,prior:prior?.comparison,update});
 const power=mountGearPower({by,data,esc,slots,controls,compare,prior:prior?.power,refresh});
 function displayTool(active,id){
   if(active)openFacets(false);
   const showGuide=active==='affinity';
   simulator.show(active===true,id);
   affinity.show(showGuide);
   power.show(active==='power');
   compare.show(active==='compare');
   const simulation=simulator.active||compare.active||power.active;
   by('power-modes').hidden=!simulation;
   by('forge-tab').setAttribute('aria-pressed',String(simulation));
   by('single-tab').setAttribute('aria-pressed',String(simulator.active));
   by('compare-tab').setAttribute('aria-pressed',String(compare.active));
   by('ranking-tab').setAttribute('aria-pressed',String(power.active));
   if(guideBox)guideBox.hidden=power.active;
   by('gear-list').hidden=!!active&&!power.active;
   by('gear-list-tab').setAttribute('aria-pressed',String(!active));
 }
 function switchTool(active,id){
   if(panel.open)panel.close();
   displayTool(active,id);
   update();
   if(id||active===true&&window.matchMedia?.('(max-width:760px)').matches)
     by('forge-tab').scrollIntoView({block:'start',behavior:'instant'});
 }
 by('forge-tab').onclick=by('single-tab').onclick=()=>switchTool(true);
 by('affinity-tab').onclick=()=>switchTool('affinity');
 by('compare-tab').onclick=()=>{
   // Keep actual panel readings tied to the comparison that produced them.
   if(simulator.active&&!equipmentCompare.actual.some(key=>compare.config[key]!=null)){
     const seed=simulator.comparison(compare.config);
     if(seed)compare.restore(seed);
   }
   switchTool('compare');
 };
 by('ranking-tab').onclick=()=>{if(!power.active)page=1;switchTool('power')};
 by('gear-list-tab').onclick=()=>switchTool(false);
 const pageSize=24;
 let page=1,query='',lastList=null;
 function load(params){
   for(const [key,field] of Object.entries(controls))field.value=(params.get(key)||'').slice(0,100);
   if(!controls.sort.value)controls.sort.value='id';
   const version=params.get('preview');
   free=equipmentVersions.some(([n])=>String(n)===version);
   preview.value=free?version:'10';
   for(const [k,input] of Object.entries(settings)){
     const value=params.get(k);
     input.value=optionsByKey[k].includes(value)?value:defaults[k];
   }
   page=Math.max(1,parseInt(params.get('page'),10)||1);
 }
 function stats(x){
   if(x.hellSet)return '<div class="gear-stats"><span>T10 固有 <b>'+esc(equipmentStars(x,10).join('、'))+'</b></span></div>';
   if(!x.base)return '<small>基礎能力待確認</small>';
   const labels={atk:'物理攻擊',matk:'魔法攻擊',def:'防禦'};
   return '<div class="gear-stats">'+Object.entries(labels).map(([key,label])=>
     '<span title="'+label+'">'+key.toUpperCase()+' <b>'+esc(x.base[key]??'待確認')+'</b></span>').join('')+'</div>';
 }
 const category=x=>x.slot==='武器'?x.slot+' · '+x.type:x.slot;
 const origin=x=>x.hellSet?'地獄 V 首領掉落或 3 換 1':x.worldBoss?esc(x.worldBoss)+'限定頭飾'+(x.appearance?' · 外觀 '+esc(x.appearance.name):''):x.set?esc(sets.get(x.set).name):x.starter?'新手裝備':x.unavailableDrop?'怪物不掉落':'來源待確認';
 const image=x=>x.icon?'<span class="gear-icon" data-gear="'+x.id+'"></span>':'<span class="gear-icon gear-missing">圖示<br>待確認</span>';
 const badges=x=>x.hellSet?'<div class="gear-badges"><strong>'+esc(hellSets.get(x.hellSet).name)+'</strong><span>'+esc(hellSets.get(x.hellSet).target)+'</span></div>':
   x.region?'<div class="gear-badges"><span>'+esc(x.region)+'</span>'+
   (x.element?'<strong>'+esc(x.element)+'屬性</strong>':x.set?'<strong>套裝部件</strong>':'')+'</div>':'';
 const simulator=mountForge({by,data,item,slots,esc,stats,image,draw,availability,prior:prior?.forge});
 function draw(root,mini){
   for(const holder of root.querySelectorAll('[data-gear]')){
     const x=item.get(Number(holder.dataset.gear));
     const path=mini?x.icon:x.art||x.icon;
     const size=mini?40:120;
     if(!HansPortraits.mount(holder,{path,alt:x.name,item:true},size,size,mini))holder.textContent='無圖';
   }
 }
 // A name may refer to several distinct items, even if a filter leaves only one.
 const idsByName=new Map();
 for(const x of data.items){
   if(!idsByName.has(x.name))idsByName.set(x.name,[]);
   idsByName.get(x.name).push(x.id);
 }
 const identity=x=>'<small>'+esc(category(x))+'　裝備 ID #'+x.id+'</small>';
 function mainStats(x,info,detail=false){
   const {tiers,best,unknown,raidTop}=info;
   const tierText=equipmentTierText(tiers);
   const src=availability(x);
   const showSource=!x.hellSet&&!x.starter&&!x.set&&(detail||src.special||free&&+preview.value===12);
   const caption='<small class="gear-tier-line">'+(x.hellSet?'地獄套裝':x.set?'無際套裝':'可取得階級')+' · '+tierText+
     (showSource?' · '+src.status:'')+'</small>';
   let label='',lines=[],note='';
   if(x.hellSet){
     label='T10 固有基準';lines=equipmentStars(x,10);
     note='地獄 V 整件倍率待確認';
   }else if(free){
     const v=gearTrial(x,{version:+preview.value,quality:+settings.trialQ.value,
       refine:+settings.trialR.value,stars:+settings.trialS.value,frontier:data.frontier,lap:+settings.trialL.value,level:data.raidLevels.find(d=>d.id===settings.trialD.value)});
     label=equipmentVersions[v.tier-1][1]+' 試算'+(v.difficulty?' · '+v.difficulty.label:'');
     if(v.bound)label+=' · 無際第 '+settings.trialL.value+' 階（推估 ×'+v.bound+'）';
     lines=v.lines;
     if(v.pending)note='地獄 V 整件倍率待確認 · 基礎 ×1';
     if(v.attack)note+=(v.pending?' · ':'')+'試算 '+Object.entries(v.attack).map(([k,n])=>k.toUpperCase()+' '+n).join(' · ');
     if(+settings.trialR.value&&!v.enhance)note+=(note?' · ':'')+'不可精煉';
     if(v.bound&&v.tier!==12&&!src.boundless.has(v.tier))note+=(note?' · ':'')+'無際來源待確認';
     if(v.tier===12&&!src.registered)note+=(note?' · ':'')+(src.special?'強化版待確認':'假設值，未查到無際掉落');
   }else{
     if(best){
       label=(info.selected?'所選階級':x.stars?.length?'已知最高':'基礎階級')+' · T'+best.tier+(best.raid?' '+best.level.label:'');
       lines=equipmentStars(x,best.tier,best.scale,!!best.raid);
     }
     if(unknown)note='地獄 V 整件倍率待確認';
     if(!best&&raidTop){
       label='T'+raidTop.tier+' 地獄 V · 基礎 ×1';
       lines=equipmentStars(x,raidTop.tier,1,true);
     }
   }
   if(detail&&src.special)note+=(note?' · ':'')+src.regions.join('、')+(src.registered?' · 套裝需 T10・無際':' · 有無際候選，強化版待確認');
   return caption+'<div class="gear-main">'+(label?'<strong>'+esc(label)+'</strong>':'')+
     (lines.length?lines.map(v=>'<span>★ '+esc(v)+'</span>').join(''):'<small>★ '+(x.stars?.length?'主屬性':'固有加成')+'待確認</small>')+'</div>'+
     (note?'<small class="gear-tier-note">'+esc(note)+'</small>':'')+(!detail&&!x.stars?.length?stats(x):'');
 }
 function sourceText(x,info){
   const unique=a=>[...new Set(a)];
   const {routes,best,raidTop}=info;
   const mobs=unique(routes.filter(r=>r.mob).map(r=>r.mob.id)),raids=unique(routes.filter(r=>r.raid).map(r=>r.stage.id));
   const names=(ids,map,unit)=>esc(map.get(ids[0]).name)+(ids.length>1?' 等 '+ids.length+unit:'');
   const summary=[mobs.length&&names(mobs,monster,' 種怪物'),raids.length&&names(raids,stage,' 個副本')].filter(Boolean);
   const lead=best||raidTop;
   const regionBoss=lead?.set?.drop?.match(/^區域王([^\s、，。\d]+)/u)?.[1];
   const hint=lead?.raid?'擲骰 · '+lead.stage.name:lead?.mob?
     '候選 · '+chapter(lead.stage.chapter)+' · '+lead.stage.name+' / '+lead.mob.name:
     x.set?'無際篇章 · '+x.region+(regionBoss?' / '+regionBoss+' 等':''):
     x.hellSet?'遠征副本':x.worldBoss?'世界王 · '+x.worldBoss:x.unavailableDrop?'取得方式待確認':'';
   return '<div class="gear-origin"><div class="gear-source">'+(summary.join(' · ')||origin(x))+'</div>'+
     (hint?'<small>'+esc(hint)+'</small>':'')+'</div>';
 }
 function powerTile(row){
   const {item:x,place,source,level,tier,type,gs,ordinary,result,base,gain}=row;
   const suffix=source?'&raid='+source.id+'&difficulty='+level.id+'&quality='+row.quality:'';
   const tierLabel=x.hellSet?hellSets.get(x.hellSet).name:source?source.name+' · '+level.label:'普通裝';
   const setsOnly=power.config.pool==='sets';
   const baselineOnly=source&&level?.id==='hell5'&&gs==null;
   const score=setsOnly||baselineOnly?ordinary:gs;
   const known=score!=null;
   const numbers=known?'<strong>'+score+'</strong>':'<b>待確認</b>';
   const delta=gain==null?'':'<span class="power-gain">'+(gain>0?'+':'')+gain+'</span>';
   const baseline=baselineOnly?'<small class="rate-estimate">基礎 ×1 · 不列排名</small>':source||x.hellSet&&!setsOnly?'<small>'+(source?'同 T 普通':'T10 基準')+' GS '+(ordinary??'待確認')+' '+delta+'</small>':'';
   const attr=power.lines(result||base,source&&result?base:null,row.metric);
   const set=x.hellSet?'<span class="power-set">'+esc(hellSets.get(x.hellSet).target)+' · 2／4／6 件</span>':'';
   return '<a class="tile power-tile" href="#equipment/'+x.id+esc(query+suffix)+'" aria-haspopup="dialog">'+
     '<div class="lead"><span class="gear-index" aria-label="'+(place?'第 '+place+' 名':'未排名')+'">'+(place||'—')+'</span>'+
     image(x)+'<div><small>'+esc(category(x))+' · #'+x.id+'</small><h2>'+esc(x.name)+'</h2>'+
     '<small class="power-origin">'+esc(tierLabel)+' · T'+tier+(x.element?' · '+esc(x.element)+'屬性':'')+'</small></div></div>'+
     '<div class="power-score"><div>'+(setsOnly?'基準 ':esc(type))+' GS '+numbers+'</div>'+baseline+'</div>'+
     '<div class="power-attrs">'+(!result&&base?'<small>倍率前基準</small>':'')+attr+set+'</div></a>';
 }
 function tile(x,position){
   const info=dropInfoFor(x);
   const same=idsByName.get(x.name).length>1?' <span class="gear-same">同名</span>':'';
   // The catalogue's base values are independent of the selected ★ tier.
   const base=x.stars?.length&&!x.hellSet?['atk','matk','def'].filter(k=>x.base?.[k]>0)
     .map(k=>k.toUpperCase()+' '+x.base[k]).join(' · '):'';
   return '<a class="tile" href="#equipment/'+x.id+query+'" aria-haspopup="dialog">'+
     '<div class="lead"><span class="gear-index" aria-label="第 '+position+' 件">'+position+'</span>'+
     image(x)+'<div>'+identity(x)+'<h2>'+esc(x.name)+same+'</h2>'+(base?'<small>圖鑑基礎 '+esc(base)+'</small>':'')+'</div></div>'+
     '<div class="gear-attributes">'+badges(x)+mainStats(x,info)+'</div>'+sourceText(x,info)+'</a>';
 }
 function starInfo(x){
   if(x.hellSet)return '<p class="sub">限 T10，模板 DEF '+esc(x.base.def)+'。上方列出未強化固有加成，實際防禦與整件數值待確認。</p>';
   if(!x.stars)return '<p class="sub">★ 固有加成待確認</p>';
   return '<div class="gear-star"><label>★ 固有加成 <select id="star-tier" aria-label="固有加成的裝備版本">'+
     versionMenu(availability(x))+'</select></label><div id="star-values" aria-live="polite"></div></div>'+
     '<p class="sub">不含精煉、升星、無際周目倍率與套裝效果。特殊 T10 按有效階級 11、整件 ×1.08 試算。</p>';
 }
 function setPerks(s){
   return s.bonus.map(b=>{
     let text=esc(b.statsText||b.effect);
     if(b.mechanism){
       const title=b.mechanism.match(/^【.+?】/)?.[0]||'區域機制';
       text+='<span class="gear-trigger'+(mode.limited?' inactive':'')+'">'+
         esc(mode.limited?title+'在'+mode.name+'不觸發。':b.mechanism)+'</span>';
     }
     if(b.cooldownNote)text+='<span class="gear-trigger">'+esc(b.cooldownNote)+'</span>';
     return '<div><b>'+b.pieces+' 件</b><span>'+text+'</span></div>';
   }).join('');
 }
 const stageLink=(s,label=s.name)=>'<a class="pill" href="./atlas.html#stages/'+encodeURIComponent(s.id)+
   '" aria-label="'+esc(s.name+' · '+s.mode)+'">'+esc(label)+'</a>';
 function raidPanel(x,params,info){
   const bar=by('stage-switch');
   const raids=x.direct.map(id=>stage.get(id)).filter(s=>s?.mode==='遠征副本'&&s.perTen);
   bar.hidden=!raids.length;
   bar.onclick=null;
   bar.innerHTML='';
   if(!raids.length)return null;
   const levels=data.raidLevels.slice();
   const rate=Number(params.get('h5')??params.get('rate'));
   const h5=levels.findIndex(d=>d.id==='hell5');
   if(h5>=0&&params.get('difficulty')==='hell5')levels[h5]=HansGear.difficultyLevel(levels[h5],rate);
   const current=!power.active&&!free?info:null;
   let useRaid=params.has('raid')||params.has('difficulty')||!!current?.best?.raid;
   const matchedTier=current?.raidTop?.stage||raids.find(s=>s.tier===Number(power.active?power.config.pt:preview.value));
   let source=raids.find(s=>s.id===params.get('raid'))||matchedTier||raids[0];
   let level=levels.find(d=>d.id===params.get('difficulty'))||
     (current?.raidTop&&levels.find(d=>d.id===settings.dropD.value))||
     (!params.has('raid')&&current?.best?.raid&&current.best.level)||levels[0];
   // Hold quality constant across difficulties. A boss's first-piece guarantee
   // does not determine the quality of every other item in the roll.
   if(/^[0-4]$/.test(params.get('quality')))raidQuality=Number(params.get('quality'));
   else if(power.active)raidQuality=Number(power.config.pq);
   const fields='<div class="gear-raid-fields">'+(raids.length===1?'<strong>'+esc(source.name)+' · T'+source.tier+'</strong>':
     '<label>來源副本<select id="gear-raid-source">'+raids.map(s=>'<option value="'+esc(s.id)+'"'+(s===source?' selected':'')+'>'+
       esc(s.name)+' · T'+s.tier+'</option>').join('')+'</select></label>')+
     '<label>試看品質<select id="gear-raid-quality">'+equipmentQualities.map((q,i)=>
       '<option value="'+i+'"'+(raidQuality===i?' selected':'')+'>'+q+'</option>').join('')+'</select></label></div>';
   function gains(rows,selected){
     const delta=(change,unit)=>change==null?'':!change?'持平':
       (change>0?'+':'')+change+esc(unit==='%'?' 點':unit);
     const main=selected.stats.find(s=>s.name==='MATK')||selected.stats[0];
     const rating=power.ratingType();
     const hint=selected.increase===null?'整件增幅待確認':!selected.previous?'普通為基準':main?'較'+esc(selected.previous)+' · '+esc(main.name)+' '+delta(main.change,main.unit):
       '整件較普通 +'+selected.increase+'%';
     const body=rows.map((r,i)=>{
       if(!r)return '<tr><th scope="row">'+esc(levels[i].label)+'</th><td colspan="2">待確認</td></tr>';
       const score=equipmentGS.value(equipmentGS.rate(x,source.tier,raidQuality,r.level.gear??1,true),rating);
       const lines=r.stats.map(s=>'<div>'+esc(s.name)+' <b>'+(s.value??s.base)+esc(s.unit)+'</b> '+
         '<small>'+delta(s.change,s.unit)+'</small></div>').join('');
       const extra=r.affix?'×'+r.level.affix+'<small>暴擊率 +'+r.affix.percent+'%</small>':'無';
       return '<tr'+(r===selected?' aria-current="true"':'')+'><th scope="row">'+esc(r.level.label)+(r.level.manual?'（手填）':'')+
         '<small>'+(r.increase===null?'基礎 ×1':r.increase?'+'+r.increase+'%':'基準')+'</small></th><td><div class="power-step">GS '+(score??'待確認')+'</div>'+(lines||'')+'</td><td>'+extra+'</td></tr>';
     }).join('');
     const special=levels.find(d=>d.special);
     return '<details class="gear-raid-gains"><summary>七階效益 <span>'+hint+'</span></summary>'+
       '<p>固定 '+esc(source.name)+' T'+source.tier+'、'+equipmentQualities[raidQuality]+'品質、'+esc(rating)+' GS'+
       '。整件增幅與普通比較，數值差與前一階比較。百分比差以百分點顯示。</p>'+
       '<table aria-label="各難度擲骰裝備基礎數值與詞綴"><thead><tr><th scope="col">難度<small>整件增幅</small></th>'+
       '<th scope="col">基礎值 · 較前階</th><th scope="col">難度詞綴<small>隨機一條</small></th></tr></thead><tbody>'+
       body+'</tbody></table><p>暴擊率是詞綴範例，未乘整件倍率。實際詞綴由裝備可抽取的項目決定。</p>'+
       (special?'<p><b>地獄 V 整件增幅已提高，倍率待確認。</b>新版地獄 IV 僅代表更新後的新掉落。舊地獄 IV、V 難度裝統一升為地獄 V。'+
         '特殊 T11 地獄 V 裝備的詞綴 ×'+special.special.affix+'，整件倍率與取得率待確認。</p>':'')+'</details>';
   }
   function raidPreview(){
     const rows=raidEquipmentProgression(x,source,levels,raidQuality);
     const selected=rows[levels.indexOf(level)];
     if(!selected)return '<div class="sub">本階裝備數值待確認。</div>';
     const {stats,affix}=selected;
     const {gear,grade,first,special}=level;
     const boss=monster.get(source.boss)?.name||'待確認';
     const tag='T'+source.tier+' · '+grade;
     const pending=selected.increase===null;
     const lines=stats.map(({name,base,value,unit})=>'<div><dt>'+esc(name)+'</dt><dd>'+
       (level.affix&&!pending?'<small>'+base+esc(unit)+' → </small>':'')+'<b class="rate-'+(pending?'estimate':level.manual?'manual':'fact')+'">'+(value??base)+esc(unit)+'</b></dd></div>').join('');
     const extra=affix?'<div class="gear-raid-extra"><strong>難度詞綴範例 · 隨機 1 條 ×'+level.affix+'</strong>'+
       '<div class="gear-raid-rolls"><span>主屬性 <b>+'+affix.main+'</b></span><span>暴擊率 <b>+'+affix.percent+'%</b></span>'+
       '<span>最大 HP <b>+'+affix.hp+'</b></span></div>'+
       '<details class="gear-raid-rules"><summary>查看抽取規則</summary>以上是 T'+(source.tier+1)+' 詞綴表換算的範例，尚未乘整件倍率。'+
       '只從此裝備可出的非技能詞綴抽一條，50% 主屬性、25% 攻擊類、25% 生存或移動類。掉落時固定，洗鍊、刻印都不會改變。</details></div>':
       '<div class="gear-raid-extra"><strong>難度詞綴 · 無</strong></div>';
     return '<div class="gear-raid-title"><strong>擲骰裝備 · '+esc(tag)+'（按 '+(source.tier+1)+' 階）</strong><b>'+(pending?'整件倍率待確認 · 基礎 ×1':(level.manual?'手填試算 · ':'')+'整件 ×'+gear)+'</b></div>'+
       (special?'<div class="gear-h5"><label>整件倍率 × <input type="number" inputmode="decimal" min="1" max="3" step="any" id="gear-h5-rate" placeholder="基礎 ×1" value="'+(level.manual?gear:'')+'"></label>'+
       '<select id="gear-h5-quick" aria-label="地獄 V 倍率快選">'+rateOptions()+'</select>'+
       '<small><span class="rate-fact">事實 · 按 T'+(source.tier+1)+' 取值，×2.3 只用於一條隨機詞綴。</span><br>'+
       '<span class="rate-estimate">推估 · 空白顯示基礎值 ×1。</span> <span class="rate-manual">快選為假設，可改填面板的難度加成（1～3）。</span></small></div>':'')+
       (level.id==='hell4'||level.id==='hell5'?'<p class="sub">V0.34.0 之前取得的地獄 IV、V 難度裝已提升至地獄 V。只有新版地獄 IV 新掉落保留 IV。</p>':'')+
       power.detail(x,source.tier,raidQuality,level)+
       (lines?'<dl class="gear-raid-stats">'+lines+'</dl><div class="sub">'+
       (pending?'基礎值，未套用地獄 V 整件加成。':level.affix?'普通 → '+esc(level.label)+'，同品質。':'普通難度。')+'不含精煉、升星或詞綴。</div>':
       '<div class="sub">可比較的基礎數值待確認。</div>')+extra+gains(rows,selected)+
       '<div class="gear-raid-drop"><a href="./atlas.html#stages/'+encodeURIComponent(source.id)+'?difficulty='+level.id+'">'+
       esc(source.name+' · '+level.label)+' →</a> <span>'+esc(boss)+' · 首件保底'+(first||'待確認')+'</span></div>'+
       '<div class="sub">BOSS 每 10 人約 '+source.perTen+' 件，依隊伍人數無條件進位。精英另計，單件取得率待確認。</div>'+
       (special?'<div class="gear-raid-special">BOSS 掉落有機會換成 <b>'+esc(special.name)+
         '</b>（整件倍率待確認、詞綴 ×'+special.affix+'），另有機會取得 <a href="#equipment?source=地獄套裝">地獄套裝 T10</a>。各自機率待確認。</div>':'')+
       (level.affix?'<div class="sub">惡夢以上品質提高。首通、兌換及場內小怪掉落不帶難度加成。</div>':'');
   }
   const pools=()=>raids.map(s=>'<a class="pill"'+(s===source?' aria-current="true"':'')+
     ' href="./atlas.html#stages/'+encodeURIComponent(s.id)+'?difficulty='+level.id+'">'+
     esc(s.name)+'<span>T'+s.tier+' · '+esc(level.label)+'</span></a>').join('');
   function refreshRaid(){
     useRaid=true;
     const params=new URLSearchParams(query);
     params.set('raid',source.id);
     params.set('difficulty',level.id);
     params.set('quality',raidQuality);
     if(level.manual)params.set('h5',level.gear);
     else if(level.id==='hell5'&&params.has('rate'))params.set('h5','');
     const hash='#equipment/'+x.id+'?'+params;
     try{history.replaceState(history.state,'',hash)}catch{location.replace(hash);return}
     for(const b of bar.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.stageDifficulty===level.id));
     const area=by('gear-raid-preview');
     const expanded=['.gear-raid-rules','.gear-raid-gains'].filter(s=>area.querySelector?.(s)?.open);
     const poolsNode=by('gear-raid-pools');
     // Keep a reader at the drops in place when the affix or the V notice
     // changes height above them. Short lists can already be at the bottom.
     const atEnd=panel.scrollTop>0&&panel.scrollHeight-panel.scrollTop-panel.clientHeight<=1;
     const comparison=area.querySelector?.('.gear-raid-gains');
     const reading=comparison?.open&&comparison.getBoundingClientRect().top<=bar.getBoundingClientRect().bottom+16&&
       comparison.getBoundingClientRect().bottom>bar.getBoundingClientRect().bottom;
     const offset=(reading?comparison:poolsNode).getBoundingClientRect?.().top;
     const below=panel.scrollTop>0&&area.getBoundingClientRect?.().top<bar.getBoundingClientRect?.().bottom&&
       offset<panel.getBoundingClientRect?.().bottom;
     area.innerHTML=raidPreview();
     mountRate();
     for(const selector of expanded){
       const fold=area.querySelector(selector);
       if(fold)fold.open=true;
     }
     poolsNode.innerHTML=pools();
     if(atEnd)panel.scrollTop=panel.scrollHeight;
     else if(reading||below)panel.scrollTop+=(reading?area.querySelector('.gear-raid-gains'):poolsNode).getBoundingClientRect().top-offset;
     window.HansApp?.remember();
   }
   function mountRate(){
     const field=by('gear-h5-rate');
     if(!field)return;
     const quick=by('gear-h5-quick');
     if(quick)quick.onchange=()=>{field.value=quick.value;field.onchange()};
     field.onchange=()=>{
       if(field.value!==''&&!(Number(field.value)>=1&&Number(field.value)<=3)){
         field.reportValidity?.();return;
       }
       const original=data.raidLevels.find(d=>d.id==='hell5');
       level=HansGear.difficultyLevel(original,Number(field.value));
       levels[data.raidLevels.indexOf(original)]=level;
       refreshRaid();
     };
   }
   function mount(){
     mountRate();
     bar.innerHTML=levels.map(({id,label})=>'<button type="button" data-stage-difficulty="'+esc(id)+
       '" aria-controls="gear-raid-preview" aria-pressed="'+(id===level.id)+'">'+
       esc(label).replace(/ (I+|IV|V)$/,' <span>$1</span>')+'</button>').join('');
     bar.onclick=e=>{
       const id=e.target.closest('button[data-stage-difficulty]')?.dataset.stageDifficulty;
       const next=levels.find(d=>d.id===id);
       if(!next||next===level)return;
       level=next;refreshRaid();
     };
     if(raids.length>1)by('gear-raid-source').onchange=e=>{
       const next=raids.find(s=>s.id===e.target.value);
       if(!next||next===source)return;
       source=next;refreshRaid();
     };
     by('gear-raid-quality').onchange=e=>{
       if(!/^[0-4]$/.test(e.target.value))return;
       raidQuality=Number(e.target.value);refreshRaid();
     };
   }
   return {mount,pools,selection:()=>useRaid?{tier:source.tier,difficulty:level.id,quality:raidQuality,hellMultiplier:level.manual?level.gear:undefined}:null,
     useCustom:()=>{useRaid=false},html:'<section class="gear-raid" aria-label="副本裝備預覽">'+fields+
     '<div id="gear-raid-preview" aria-live="polite">'+raidPreview()+'</div></section>'};
 }
 const monsterLink=m=>'<a href="./atlas.html#monsters/'+encodeURIComponent(m.id)+'">'+esc(m.name+' · '+m.type)+'</a>';
 const areaTitle=(label,area)=>'<h4><span>'+esc(label)+'</span>'+esc(area||'')+'</h4>';
 function routeList(rows){
   return '<ul class="drop-routes">'+rows.map(({chapter:n,area,monsters,stages})=>{
     const links=stages.map((s,i)=>{
       if(s.mode==='每日王')return stageLink(s,(i?'每日王':s.name)+' · 輪替候選');
       if(s.mode==='英雄'&&i)return stageLink(s,s.name.slice(s.name.lastIndexOf('英雄')));
       return stageLink(s,s.name+(['一般','特殊'].includes(s.mode)?' · '+s.mode:''));
     });
     const tiers=equipmentTierText([...new Set(stages.flatMap(s=>s.tiers||[]))].sort((a,b)=>a-b));
     return '<li><div class="drop-head">'+areaTitle(n?chapter(n):stages[0].mode,area)+
       '<div class="drop-residents">'+monsters.map(monsterLink).join('')+'</div></div>'+
       (stages.some(s=>s.tiers)?'<small>關卡基礎階級 · '+tiers+'</small>':'')+
       '<div class="drop-places"><small>關卡</small><div class="pills">'+links.join('')+'</div></div></li>';
   }).join('')+'</ul>';
 }
 function dropInfo(x,raid){
   const {candidates,instances,excluded,unknown}=dropRoutes(x);
   let html='<section class="drop-areas"><h3>掉落區域</h3>';
   if(raid)html+='<h4>遠征副本裝備池</h4><div id="gear-raid-pools" class="pills">'+raid.pools()+'</div>';
   if(candidates.length)html+='<p class="sub">依章節列出候選怪物與出現關卡，實際掉率待確認。</p>'+routeList(candidates);
   if(unknown.length)html+='<h4>出現關卡待確認</h4><div class="drop-residents">'+unknown.map(monsterLink).join('')+'</div>';
   if(instances.length)html+='<details><summary>副本怪物出沒地點 · 僅供查找</summary>'+
     '<p class="sub">副本獎勵依各自的裝備池分配，遇到怪物不代表能取得這件裝備。</p>'+routeList(instances)+'</details>';
   if(excluded.length)html+='<details><summary>不掉落裝備的關卡</summary>'+routeList(excluded)+'</details>';
   return html+'</section>';
 }
 function setInfo(x,s){
   const parts=s.pieces.map(group=>'<div class="gear-parts">'+group.map(id=>{
     const label=esc(item.get(id).name);
     return id===x.id?'<b aria-current="true">'+label+'</b>':'<a href="#equipment/'+id+query+'">'+label+'</a>';
   }).join('<small>或</small>')+'</div>').join('');
   return '<h3>'+esc(s.name)+' · '+s.pieces.length+' 個部位</h3><p>'+esc(guide.setNote)+'</p>'+parts+
     modePicker('gear-set-mode')+'<p class="sub">'+esc(guide.modeNote)+'</p>'+
     '<div class="gear-perks" id="gear-perks" aria-live="polite">'+setPerks(s)+'</div>'+
     '<section class="drop-areas"><h3>掉落區域</h3>'+areaTitle(chapter(6),s.region)+'<p>'+esc(s.drop)+'</p>'+
     '<p class="sub">機率按套裝部件計算。指定部位與個人取得率待確認。</p>'+
     '<div class="pills">'+s.stages.filter(id=>stage.has(id)).map(id=>stageLink(stage.get(id))).join('')+'</div></section>';
 }
 function hellPerks(s){
   const labels={general:'傷害',elite:'對王與菁英傷害',hpPct:'最大 HP',reduction:'減傷'};
   const bonuses=ids=>{
     const {stats}=HansGear.hellBonus(guide,ids,{mode:mode.key});
     return Object.keys(guide.hellCap).filter(k=>stats[k]).map(k=>
       '<span>'+esc(labels[k]||k.toUpperCase())+' <b>+'+stats[k]+(labels[k]?'%':'')+'</b></span>').join('');
   };
   const others=[...hellSets.values()].filter(set=>set!==s);
   // Mix on distinct slots (top/armor/cloak/shoes, then the two accessories).
   const compare=(title,ids)=>'<div><strong>'+esc(title)+'</strong><div class="gear-hell-stats">'+bonuses(ids)+'</div></div>';
   return s.bonus.map(({pieces})=>compare(pieces+' 件',s.pieces.slice(0,pieces))).join('')+
     '<details class="gear-hell-more"><summary>比較其他滿套與 4＋2 混搭</summary>'+
     '<div class="gear-perks">'+others.map(t=>compare(t.name+' 6 件',t.pieces)).join('')+
     others.map(t=>compare(s.name+' 4 件 ＋ '+t.name+' 2 件',[...s.pieces.slice(0,4),...t.pieces.slice(4)])).join('')+
     '</div><p class="sub">混搭分開計件，再合併各項上限。傷害最多 +18%、對王與菁英 +30%、最大 HP +10%、減傷 +5%，STR、DEX、INT、VIT 各 +5。世界王與對戰模式的百分比再減半。</p></details>';
 }
 function hellInfo(x,s){
   const links=s.pieces.map(id=>{
     const part=item.get(id);
     const content='<small>'+esc(part.slot)+'</small> '+esc(part.name);
     return id===x.id?'<b aria-current="true">'+content+'</b>':'<a href="#equipment/'+id+esc(query)+'">'+content+'</a>';
   }).join('');
   const raids=x.stages.map(id=>{
     const r=stage.get(id),boss=monster.get(r.boss);
     return '<li><div class="drop-head">'+areaTitle(r.mode,r.name)+
       '<div class="drop-residents">'+(boss?'<a href="./atlas.html#monsters/'+encodeURIComponent(boss.id)+
       '?raid='+encodeURIComponent(id)+'&amp;difficulty=hell5">'+esc(boss.name)+' · 首領</a>':'首領待確認')+'</div></div>'+
       '<a class="pill" href="./atlas.html#stages/'+encodeURIComponent(id)+'?difficulty=hell5">地獄 V · 關卡 →</a></li>';
   }).join('');
   return '<section class="gear-hell"><h3>'+esc(s.name)+' · 地獄套裝</h3><div class="gear-parts">'+links+'</div>'+
     modePicker('gear-set-mode',true)+'<p class="sub">以下為累計套裝效果。世界王、PvP、公會戰與主戰場的百分比減半，六圍不減。</p>'+
     '<div class="gear-perks" id="gear-perks" aria-live="polite">'+hellPerks(s)+'</div>'+
     '<p class="sub">限定地獄 V 首領掉落或兌換的 T10 部件。舊地獄 IV 升階裝、其他來源及相同外觀物品不計件。</p>'+
     '<div class="pills"><a class="pill" href="#equipment?source=地獄套裝">全部地獄套裝</a>'+
     [...hellSets.values()].map(t=>'<a class="pill" href="#equipment?set='+esc(t.id)+'">'+esc(t.name)+'</a>').join('')+'</div></section>'+
     '<section class="drop-areas"><h3>掉落區域 · 遠征地獄 V</h3>'+
     '<p>八座副本的首領每件掉裝均有機會轉成套裝，三套均分、部位隨機。實際取得率待確認。地獄 IV 不掉落。建議戰力 15,000 以上。</p>'+
     '<h4>兌換 · 3 換 1</h4><p>遠征副本管理員可將 3 件換成指定部件，品質取三件最低值，新裝不帶卡。請保留未綁定、未鎖定、未穿戴、未強化、未打孔及未插卡的部件。</p>'+
     '<ul class="drop-routes">'+raids+'</ul></section>';
 }
 function detail(x,params){
   // Same-name links can lead to an ID outside the current list filters.
   const filtered=dropInfoFor(x);
   const info=filtered.routes.length?filtered:drops(x);
   const raid=raidPanel(x,params,info);
   const custom=lastTier?.id===x.id&&lastTier.preview===Number(preview.value);
   const version=x.hellSet?10:power.active?Number(power.config.pt):custom?lastTier.value:
     !free&&info.best?info.best.tier:Number(preview.value);
   const others=idsByName.get(x.name).filter(id=>id!==x.id);
   const related=others.length?'<div class="pills">同名裝備'+others.map(id=>
     '<a class="pill" href="#equipment/'+id+query+'">裝備 ID #'+id+'</a>').join('')+'</div>':'';
   const jobs=listedJobsFor(x);
   const caption='<span class="gear-jobs" title="可裝備職業">'+esc(jobs.join(', '))+'</span>';
   let html='<div class="lead">'+image(x)+'<div class="gear-heading"><div>'+identity(x)+'<h2 id="title">'+esc(x.name)+'</h2>'+
     badges(x)+(raid?'':stats(x))+'</div>'+caption+'</div></div>'+related+
     (!power.active&&!x.hellSet?'<section class="gear-summary-detail" aria-label="清單數值">'+mainStats(x,info,true)+sourceText(x,info)+'</section>':'')+
     ((!raid||power.active&&power.config.pool==='plain')&&(free||power.active||info.best||x.hellSet)?'<div id="power-detail">'+power.detail(x,version,Number(power.config.pq))+'</div>':'')+
     (raid?raid.html+'<details class="gear-original"><summary>圖鑑原始數值與自訂 T 值</summary>'+
       stats(x)+starInfo(x)+'</details>':!power.active&&!x.hellSet&&x.stars?'<details class="gear-original"><summary>自由試算 · 未強化固有加成</summary>'+starInfo(x)+'</details>':starInfo(x));
   if(x.element){
     html+='<h3>武器原始屬性 · '+esc(x.element)+'屬性</h3><p>'+
       (x.defaultElement?'遊戲的固定屬性表未列此武器，未鍛造時按預設無屬性處理。':'遊戲的固定屬性表列為'+esc(x.element)+'屬性。')+
       '</p>'+forgeBonus()+'<p class="sub">'+esc(guide.forgeNote)+'</p>';
   }
   html+=affinity.note(x,query);
   if(x.set)html+=setInfo(x,sets.get(x.set));
   if(x.hellSet)html+=hellInfo(x,hellSets.get(x.hellSet));
   if(x.worldBoss)html+='<h3>世界王限定頭飾</h3><p><a href="./atlas.html#monsters/wb_lost_dragon">'+esc(x.worldBoss)+'</a> · 每週四、週日出現。實際取得條件與機率待確認。</p>';
   if(x.appearance)html+='<p>同一世界王另有外觀「'+esc(x.appearance.name)+'」 #'+x.appearance.id+'。本頁能力值屬於頭飾「'+esc(x.name)+'」。</p>';
   if(x.direct.length||x.monsters.length)html+=dropInfo(x,raid);
   else if(!x.set&&!x.worldBoss&&!x.hellSet){
     html+='<h3>取得來源</h3><p>'+origin(x)+(x.unavailableDrop?'，取得方式待確認':'')+'</p>';
   }
   by('detail').innerHTML=html;
   raid?.mount();
   window.HansGuide?.item(by('detail'),'gear',x,()=>raid?.selection()||({
     tier:x.starter?1:Number(by('star-tier')?.value||version)||1,
     quality:!x.starter&&power.active?Number(power.config.pq)||0:0
   }));
   if(x.set||x.hellSet)by('gear-set-mode').onchange=event=>{
     const open=by('gear-perks').querySelector?.('details')?.open;
     switchMode(event.target.value);
     by('gear-perks').innerHTML=x.hellSet?hellPerks(hellSets.get(x.hellSet)):setPerks(sets.get(x.set));
     if(open&&x.hellSet)by('gear-perks').querySelector('details').open=true;
   };
   const tier=by('star-tier');
   if(tier){
     tier.value=String(version);
     by('star-values').textContent=equipmentStars(x,version).join('、');
     tier.onchange=()=>{
       raid?.useCustom();
       lastTier={id:x.id,value:Number(tier.value),preview:Number(preview.value)};
       by('star-values').textContent=equipmentStars(x,lastTier.value).join('、');
       const box=by('power-detail');
       if(box)box.innerHTML=power.detail(x,lastTier.value,Number(power.config.pq));
     };
   }
   by('return').href='#equipment'+query;
   by('return').textContent=affinity.active?'返回屬性說明':compare.active?'返回同部位比較':power.active?'返回強度排行':'返回清單';
   by('forge-import').onclick=()=>{
     const selection=raid?.selection();
     switchTool(true,x.id);
     if(selection)simulator.applyTarget(selection);
   };
   if(!panel.open)panel.showModal();
   panel.scrollTop=0;
   draw(by('detail'),false);
 }
 function render(){
   const params=new URLSearchParams();
   for(const [key,{value}] of Object.entries(controls)){
     if(value&&!(key==='sort'&&value==='id'))params.set(key,value);
   }
   if(free)params.set('preview',preview.value);
   if(free){
     if(+preview.value>10)settings.trialD.value='';
     if(settings.trialD.value||![9,10,12].includes(+preview.value))settings.trialL.value='0';
   }
   for(const [k,input] of Object.entries(settings))if(activeSetting(k)&&input.value!==defaults[k])params.set(k,input.value);
   displayMode();
   if(compare.active){
     if(tabTotal){tabTotal.textContent=String(data.items.length);tabTotal.title='全部裝備'}
     if(page>1)params.set('page',page);
     compare.render(params);
     query='?'+params;
     return;
   }
   const matches=find(Object.fromEntries(params)).filter(x=>{
     if(power.active)return true;
     if(settings.mainStat.value&&!x.stars?.some(v=>v.name===settings.mainStat.value))return false;
     if(free||!settings.dropT.value&&!settings.dropD.value&&!controls.chapter.value&&!controls.region.value)return true;
     const {routes}=dropInfoFor(x);
     if(settings.dropT.value==='unknown')return !settings.dropD.value&&!routes.length;
     return routes.length>0||(!settings.dropT.value&&!settings.dropD.value&&!x.monsters.length&&!x.direct.length);
   });
   // Keep the chosen sort order within each relevance group.
   if(!power.active&&controls.q.value.trim()){
     const words=HansSearch.terms(controls.q.value);
     const named=x=>HansSearch.matches(words,HansSearch.normalize(x.name),x.id);
     matches.sort((a,b)=>Number(named(b))-Number(named(a)));
   }
   const rows=power.active?power.rank(matches,params):matches;
   const pages=Math.max(1,Math.ceil(rows.length/pageSize));
   page=Math.min(pages,page);
   if(page>1)params.set('page',page);
   if(simulator.active)params.set('simulate','1');
   if(affinity.active)params.set('affinity','1');
   query=params.size?'?'+params:'';
   if(affinity.active)affinity.links(query);
   filterSummary(params,simulator.active||affinity.active?data.items.length:rows.length);
   if(simulator.active||affinity.active)return;
   const key=query+':'+grid;
   results.classList?.toggle('book-list',power.active||!grid);
   results.classList?.toggle('power-list',power.active);
   by('gear-views').hidden=power.active;
   by('gear-count-note').hidden=!power.active;
   by('gear-choice').hidden=power.active;
   by('gear-choice').textContent=free?'自由試算 · 假設值':'實際掉落';
   quickMatches(rows);
   by('gear-preview-note').textContent=power.active?'':!free?
     '★ 顯示未精煉、未升星的已知最高加成。怪物為掉落候選，遠征依擲骰池。':
     Number(preview.value)>10?'★ 特殊 T10 以有效階級 11、整件 ×1.08 試算，不疊加副本難度或周目。':
     '★ 假設同階試算，不代表可取得。品質只影響武器攻擊。';
   by('gear-list-view').setAttribute('aria-pressed',String(!grid));
   by('gear-view').setAttribute('aria-pressed',String(grid));
   if(lastList===key)return;
   lastList=key;
   const offset=(page-1)*pageSize,visible=rows.slice(offset,offset+pageSize);
   by('count').textContent=rows.length?'顯示 '+(offset+1)+'–'+(offset+visible.length)+' 件，共 '+rows.length+' 件':'找不到符合條件的裝備';
   const materials=!rows.length&&controls.q.value.trim()?findMaterials(controls.q.value):[];
   results.innerHTML=(power.active?visible.map(powerTile):visible.map((x,i)=>tile(x,offset+i+1))).join('')||'<div class="empty">'+
     (materials.length?'符合關鍵字的背包材料 · 點選區域查看關卡'+materialList(materials):'請試試其他關鍵字或放寬篩選條件。')+
     '<button id="clear">清除篩選</button></div>';
   if(!rows.length)by('clear').onclick=reset;
   draw(results,true);
   by('pager').innerHTML=pages>1?'<button id="prev" '+(page===1?'disabled':'')+'>上一頁</button><span>'+page+' / '+pages+'</span><button id="next" '+(page===pages?'disabled':'')+'>下一頁</button>':'';
   if(pages>1){
     by('prev').onclick=()=>turn(-1);
     by('next').onclick=()=>turn(1);
   }
 }
 function update(){
   render();
   const hash='#equipment'+query;
   try{history.replaceState(null,'',hash);window.HansApp?.remember()}catch{location.replace(hash)}
 }
 function firstRow(){by('gear-browse').scrollIntoView({block:'start',behavior:'instant'})}
 function refresh(){
   page=1;update();
   if(facets.hidden&&document.activeElement!==controls.q&&by('gear-browse').getBoundingClientRect?.().top<by('search').getBoundingClientRect?.().top)firstRow();
 }
 function turn(delta){page+=delta;openFacets(false);update();firstRow()}
 function reset(){lastTier=undefined;load(new URLSearchParams());if(power.active)power.restore();refresh();if(facets.hidden)by('q').focus()}
 function visit({resumeList=false}={}){
   if(location.hash==='#search'){displayTool(false);by('q').focus();if(lastList!==null)return}
   const [key,search]=location.hash.slice(1).split('?');
   const id=key.match(/^equipment\/(\d+)$/)?.[1];
   const target=id&&item.get(Number(id));
   const params=new URLSearchParams(search??location.search);
   if(target&&sheetOpen)openFacets(false);
   if(!target||!resumeList){
     const view=params.get('power');
     const ranking=view==='gs'||view==='1'&&Object.keys(equipmentGS.defaults).some(k=>params.has(k));
     const tool=params.get('affinity')==='1'?'affinity':!target&&params.get('simulate')==='1'?true:
       ranking?'power':view==='1'?'compare':false;
     if(tool==='power')power.restore(Object.fromEntries(params));
     if(tool==='compare')compare.restore(Object.fromEntries(params));
     displayTool(tool);
     load(params);
     render();
   }
   if(target)detail(target,params);
   else if(panel.open)panel.close();
 }
 function close(){location.replace('#equipment'+query)}
 toggle.onclick=()=>openFacets(facets.hidden);
 by('gear-show-results').onclick=()=>{
   openFacets(false);toggle.focus({preventScroll:true});firstRow();
 };
 by('search').onkeydown=e=>{
   if(e.key==='Escape'&&!facets.hidden){e.preventDefault();openFacets(false);toggle.focus()}
 };
 by('search').onsubmit=e=>{e.preventDefault();openFacets(false);refresh();firstRow()};
 by('search').onreset=e=>{e.preventDefault();reset()};
 controls.q.oninput=refresh;
 dropButton.onclick=()=>{if(free){free=false;lastTier=undefined;refresh()}};
 freeButton.onclick=()=>{if(!free){free=true;lastTier=undefined;refresh()}};
 preview.onchange=()=>{free=true;lastTier=undefined;update()};
 controls.job.onchange=controls.sort.onchange=controls.type.onchange=controls.group.onchange=controls.set.onchange=refresh;
 by('gear-view').onclick=()=>{grid=true;update()};
 by('gear-list-view').onclick=()=>{grid=false;update()};
 by('close').onclick=close;
 panel.oncancel=e=>{e.preventDefault();close()};
 listen('resetBrowse',()=>{grid=false;lastTier=undefined;raidQuality=4;lastList=null});
 listen('hashchange',visit);
 visit();
 window.HansApp?.persist?.('equipment',()=>({
   grid,mode:mode?.key,tier:lastTier,raidQuality,power:power.config,comparison:compare.config,
   guide:guideBox?.open,help:help?.open,forge:simulator.snapshot(),affinity:affinity.snapshot()
 }));
}
function mountStatCompare({by,data,esc,slots,prior,update}){
 const model=equipmentCompare,get=k=>by('compare-'+k);
 const options=(k,values,format=String)=>{
   get(k).innerHTML=values.map(v=>'<option value="'+esc(v)+'">'+esc(format(v))+'</option>').join('');
 };
 const ten=Array.from({length:11},(_,i)=>i);
 options('part',slots);
 options('stat',model.attributes);
 options('tier',[...new Set(data.stages.filter(s=>s.mode==='遠征副本').map(s=>s.tier))].sort((a,b)=>a-b),v=>'T'+v);
 options('refine',ten,v=>'+'+v);
 options('stars',ten,v=>v+' 星');
 options('bdTier',[9,10,12],v=>equipmentVersions[v-1][1]);
 options('bdLap',[0,1,2,3,4,5,6],v=>v?'第 '+v+' 階 · ×'+data.frontier.gradeFactors[v-1]:'不比較');
 let config,active=false;
 function toggle(open){
   get('values').hidden=!open;
   get('fill').setAttribute('aria-expanded',String(open));
   get('fill').textContent=open?'收合輸入':'填入實際值';
 }
 function restore(input){
   config=model.settings(data,input);
   get('rate').value=config.rate??'';
   for(const k of Object.keys(model.defaults))get(k).value=config[k];
   for(const k of model.actual)get(k).value=config[k]??'';
   toggle(model.actual.some(k=>config[k]!=null));
 }
 restore(prior);
 get('quick').innerHTML=rateOptions();
 get('quick').onchange=()=>{
   get('rate').value=get('quick').value;
   get('quick').value='choose';
   get('rate').onchange();
 };
 get('rate').onchange=()=>{
   const n=Number(get('rate').value);
   if(n>=1&&n<=3)config.rate=String(n);
   else{delete config.rate;get('rate').value=''}
   delete config.hell5;get('hell5').value='';
   update();
 };
 get('fill').onclick=()=>toggle(get('values').hidden);
 get('clear').onclick=()=>{
   for(const k of model.actual){delete config[k];get(k).value=''}
   update();
 };
 for(const k of Object.keys(model.defaults))get(k).onchange=()=>{
   const next={...config,[k]:get(k).value};
   if(k==='bdTier'&&next.bdLap==='0')next.bdLap='1';
   for(const key of model.actual)delete next[key];
   restore(next);update();
 };
 for(const k of model.actual)get(k).oninput=()=>{
   const input=get(k);
   const value=input.value.normalize('NFKC').trim().replace(/^\+/,'');
   if(!/^\d{0,4}$/.test(value)){input.value=config[k]??'';return}
   input.value=value===''?'':String(Number(value));
   if(value==='')delete config[k];else config[k]=input.value;
   update();
 };
 function render(params){
   params.set('power','1');
   for(const [k,v] of Object.entries(config))if(v!==model.defaults[k])params.set(k,v);
   const {rows,raid,stages,best,canRefine,boundItems,boundRate,target,needed}=model.compare(data,config);
   get('bound-wrap').hidden=!boundRate;
   const {stat,part,tier,stars,refine}=config;
   get('quick').innerHTML=rateOptions(raid.length?needed:null);
   const contenders=rows.filter(r=>r.eligible);
   const winners=contenders.filter(r=>r.winner);
   const override=rows.some(r=>r.manual);
   const unknown=rows.find(r=>r.id==='hell5').baseline;
   const sign=n=>n>0?'+'+n:String(n);
   const lead=boundRate||config.rate?'試算最高':contenders.length===1?'一般 T10 參考值':winners.length>1?'並列最高':'建議穿'+winners[0].label;
   const other=contenders.filter(r=>!r.winner).sort((a,b)=>b.value-a.value)[0];
   const reason=contenders.length===1?'請填入實際裝備數值再比較。':
     winners.length>1?winners.map(r=>r.label).join('、')+' 同分。':
     '比'+other.label+' 多 '+(best-other.value)+' 點。';
   get('winner').textContent=lead+(boundRate||config.rate?' · '+winners.map(r=>r.label).join('、'):'')+' · '+stat+' '+sign(best);
   get('why').textContent=(boundRate&&!target.eligible?'無際裝僅供參考，未列入上方排名。':reason)+(unknown&&!boundRate&&raid.length&&contenders.length>1?'地獄 V 要達到 '+sign(best+1)+' 才能勝出。':'')+
     (winners.length>1&&!boundRate?'可再看詞綴、卡槽與套裝。':'')+
     (raid.length?' 地獄 V 追平 '+target.label+'（'+stat+' '+sign(target.value)+'）所需倍率 · '+rateText(needed)+'。':'');
   get('refine').disabled=!canRefine;
   get('title').textContent=stat+' 單項強度 · '+stars+' 星';
   const showBase=canRefine&&refine!=='0';
   get('start').hidden=!showBase;
   get('end').textContent=override?'採用值':showBase?'精煉 +'+refine:'素質';
   get('rows').innerHTML=rows.map(r=>{
     const delta=r.delta==null?'—':r.id==='normal10'?'基準':r.delta===0?'相同':sign(r.delta);
     const label=r.manual?'<small class="rate-manual">手填</small>':r.baseline?'<small class="rate-estimate">基礎 ×1</small>':r.customRate?'<small class="rate-manual">手填 ×'+r.customRate+'</small>':r.id==='reference'||r.id==='bound'&&!r.eligible?'<small>參考</small>':r.id==='bound'?'<small>推估</small>':'';
     return '<tr'+(r.winner&&contenders.length>1?' class="best"':'')+'><th scope="row">'+r.label+label+'</th>'+
       (showBase?'<td>'+(r.base==null||r.manual?'—':sign(r.base))+'</td>':'')+
       '<td><b class="rate-'+(r.manual||r.customRate?'manual':r.baseline||r.id==='bound'?'estimate':'fact')+'">'+(r.value==null?'待確認':sign(r.value))+'</b></td><td>'+delta+'</td></tr>';
   }).join('');
   for(const k of model.actual){
     const estimate=rows.find(r=>r.id===k)?.estimate;
     get(k).placeholder=estimate==null?'待確認':'試算 '+sign(estimate);
   }
   get('input-hint').textContent='填入裝備上顯示的 '+stat+' 總加成。手填值直接比較，不再乘精煉、星數或難度。';
   get('note').textContent=(!raid.length?'未收錄對應副本裝，地獄裝只採用手填值。':'')+(canRefine?'':'此部位不可精煉。')+
     (override?'標記「手填」的數值已取代試算。':'每 T +1 的單項素質，未含隨機詞綴與套裝。')+
     (unknown?'地獄 V 整件倍率待確認，基礎值不列入最高值。':'')+
     (raid.length?'追平以 0.01 為單位，按該部位每階 +1 試算。快選為假設，手填素質優先。':'')+
     (boundRate&&config.bound===undefined?'無際為一般戰鬥推估，採公開參考值 ×'+boundRate+'，實際開關與倍率待確認。'+
       (!boundItems.length?'查無相符無際裝，僅供參考，不列入最高值。':''):'');
   const links=raid.map(x=>{
     const s=stages.find(stage=>x.direct.includes(stage.id));
     const difficulty=config.rate||rows.find(r=>r.id==='hell5').winner?'hell5':'hell4';
     return '<a class="pill" href="#equipment/'+x.id+'?'+esc(params.toString())+'&amp;raid='+esc(s.id)+
       '&amp;difficulty='+difficulty+'">'+esc(x.name)+' <small>'+esc(s.name)+'</small></a>';
   }).join('');
   const boundLinks=boundItems.map(x=>'<a class="pill" href="#equipment/'+x.id+'?'+esc(params.toString())+'">'+esc(x.name)+'</a>').join('');
   get('items').innerHTML=(raid.length?'<b>T'+tier+' 副本'+part+' · 含 '+stat+'</b><div class="pills">'+links+'</div>':'')+
     (boundLinks?'<b>無際來源 · 含 '+stat+'</b><div class="pills">'+boundLinks+'</div>':'');
 }
 function shortcuts(item,raidTier,rate){
   if(active)return '';
   const stats=model.attributes.filter(stat=>model.hasStat(item,stat));
   if(!stats.length)return '';
   const links=stats.map(stat=>{
     const p=new URLSearchParams({power:'1',part:item.slot,stat,tier:raidTier??config.tier,refine:config.refine,stars:config.stars});
     if(rate)p.set('rate',rate);
     return '<a class="pill" href="#equipment?'+esc(p.toString())+'">比較 '+stat+' →</a>';
   });
   return '<div class="pills">'+links.join('')+'</div>';
 }
 function show(on){active=on;by('stat-compare').hidden=!on}
 return {get config(){return config},get active(){return active},restore,render,show,shortcuts};
}
function mountGearPower({by,data,esc,slots,controls,compare,prior,refresh}){
 const get=k=>by('power-'+k);
 const gs=equipmentGS;
 const countNote=by('gear-count-note'),initialTip=countNote.textContent;
 const list=by('gear-view');
 const configs=Object.keys(gs.defaults).filter(k=>k!=='pool');
 let active=false,config;
 const choices=entries=>entries.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(v)+'</option>').join('');
 get('pt').innerHTML=choices(Array.from({length:10},(_,i)=>[i+1,'T'+(i+1)]));
 get('pq').innerHTML=choices(equipmentQualities.map((v,i)=>[i,v]));
 get('ps').innerHTML=choices([['auto','自動依職業'],...gs.types.map(v=>[v,v])]);
 get('pd').innerHTML=choices(data.raidLevels.filter(d=>d.id.startsWith('hell')).map(d=>[d.id,d.label]));
 get('pr').innerHTML=choices([['','各件最高 T'],...data.stages.filter(s=>s.mode==='遠征副本').map(s=>[s.id,s.name+' · T'+s.tier])]);
 get('slot').innerHTML=choices([['','全部部位'],...slots.map(v=>[v,v]),['multi','選擇多部位']]);
 get('metric').innerHTML=choices(Object.entries(gs.fields))+'<optgroup label="固有屬性高到低">'+
   choices(gs.attrs.map(k=>[k,k]))+'</optgroup>';
 function restore(input){
   config=gs.settings(data,input);
   if(['plain','sets'].includes(config.pool)&&config.metric==='gain')config.metric='gs';
   for(const key of configs)get(key).value=config[key];
   get('pools').innerHTML=Object.entries(gs.pools).map(([id,name])=>
     '<button type="button" data-pool="'+id+'" aria-pressed="'+(config.pool===id)+'">'+name+'</button>').join('');
   get('level').hidden=!['all','hell'].includes(config.pool);
   get('raid').hidden=!['hell','nightmare'].includes(config.pool);
   get('tier').hidden=!['all','plain'].includes(config.pool);
   const gain=get('metric').querySelector?.('option[value="gain"]');
   if(gain)gain.disabled=['plain','sets'].includes(config.pool);
 }
 restore(prior||{});
 for(const key of configs)get(key).onchange=event=>{
   restore({...config,[key]:event.target.value});refresh();
 };
 get('pools').onclick=event=>{
   const pool=event.target.closest('button[data-pool]')?.dataset.pool;
   if(!pool||pool===config.pool)return;
   restore({...config,pool});refresh();
   get('pools').querySelector?.('[aria-pressed=true]')?.focus({preventScroll:true});
 };
 get('slot').onchange=event=>{
   if(event.target.value==='multi'){
     if(by('gear-filters').hidden)by('gear-filter-toggle').click();
     get('slot').value=controls.slot.value.includes(',')?'multi':controls.slot.value;
     by('slot').querySelector('input')?.focus?.();
   }
   else{controls.slot.value=event.target.value;refresh()}
 };
 function show(on){
   active=on;
   get('settings').hidden=!active;
   get('metric').hidden=!active;
   controls.sort.hidden=active;
   list.hidden=active;
   if(!active)countNote.textContent=initialTip;
 }
 function ratingType(){
   return active&&config.ps!=='auto'?config.ps:data.jobs.find(j=>j.id===controls.job.value)?.gsType||'最高';
 }
 function rank(items,params){
   const {pool,pd,pq}=config;
   params.set('power','gs');
   for(const [k,v] of Object.entries(config))if(v!==gs.defaults[k])params.set(k,v);
   get('slot').value=controls.slot.value.includes(',')?'multi':controls.slot.value;
   const rows=gs.rank(data,items,{...config,job:controls.job.value});
   const n=rows.filter(r=>r.place!=null).length;
   const sets=pool==='sets',special=pd==='hell5'&&['all','hell'].includes(pool);
   const origin=sets?'地獄 V 套裝按 T10 基準排名，整件 GS 待確認。':
     pool==='plain'?'普通裝同 T 試算，不含周目。':
     special?'地獄 V 倍率待確認，只列普通基準。':
     '普通 → '+(pool==='nightmare'?'惡夢':data.raidLevels.find(d=>d.id===pd).label)+(pool==='all'?'，副本取最高 T':'');
   get('note').textContent=ratingType()+' GS · '+origin+' · 不含詞綴';
   countNote.textContent='可排名 '+n+' 件'+(n<rows.length?' · '+(rows.length-n)+' 件待確認':'')+
     '。同分並列，可依職業、部位及固有屬性篩選。';
   return rows;
 }
 function lines(result,base,metric){
   if(!result)return '<small>屬性待確認</small>';
   const parts=[];
   function line(k,label,v,b,unit=''){
     const compare=b!=null&&b!==v?'<small>'+b+unit+' → </small>':'';
     parts.push('<span'+(k===metric?' class="power-focus"':'')+'>'+esc(label)+' '+compare+'<b>'+v+unit+'</b></span>');
   }
   for(const k of ['atk','matk','def']){
     const value=result.stats[k];
     if(value)line(k,k.toUpperCase(),value,base?.stats[k]);
   }
   for(const {name,value,unit} of result.stats.bonuses){
     const before=base?.stats.bonuses.find(b=>b.name===name&&b.unit===unit)?.value;
     line(name+unit,name,value,before,unit);
   }
   return parts.join('')||'<small>僅計入 T 值與品質分數</small>';
 }
 function detail(x,tier,quality,level){
   const base=gs.rate(x,tier,quality,1,!!level),scale=x.hellSet?null:level?level.gear:1;
   const baseline=level?.id==='hell5'&&scale==null;
   const current=baseline?base:scale==null?null:scale===1?base:gs.rate(x,tier,quality,scale,!!level);
   if(!base)return '<p class="sub">單件 GS 待確認。'+(x.starter?'新手裝備不套用一般裝備公式。':'')+'</p>';
   const label=level?level.label:x.hellSet?'地獄套裝':'普通裝試算';
   const cells=gs.types.map(key=>{
     const before=base.score[key],after=current?.score[key],change=after-before;
     const delta=change>0?'+'+change:String(change);
     return '<div><span>'+key+' GS</span><strong>'+(after??'待確認')+'</strong>'+
       (!current?'<small>'+(x.hellSet?'T10 基準 ':'普通 ')+before+'</small>':
         baseline?'<small class="rate-estimate">基礎 ×1</small>':scale!==1?'<small>普通 '+before+' · '+(change?delta:'持平')+'</small>':'')+'</div>';
   }).join('');
   const note=baseline?'未套用整件加成。':!current?'整件倍率待確認，以下屬性為倍率前基準。':level&&level.gear!==1?'以同 T、同品質普通副本裝為基準。':'';
   return '<section class="power-detail"><div class="power-title">單件 GS 推估 · '+esc(label)+' · T'+tier+' · '+equipmentQualities[quality]+'</div>'+
     '<div class="power-cells">'+cells+'</div>'+
     (!level?'<div class="power-attrs">'+lines(current||base)+'</div>':'')+
     '<p class="sub">'+note+(base.two?'雙手武器基準 ×1.75。':'')+'未計卡片、強化、詞綴及套裝。</p>'+
     (!level&&powerHasRaid(x)?'':compare.shortcuts(x,level?tier:null,level?.manual?level.gear:null))+'</section>';
 }
 function powerHasRaid(item){return item.direct.some(id=>data.stages.some(s=>s.id===id&&s.mode==='遠征副本'))}
 return {get active(){return active},get config(){return config},restore,show,rank,lines,detail,ratingType};
}
// Use the same chart as skills and forge. Player armor always uses column 1.
function mountAffinity({by,data,esc,item,prior}){
 const {names,chart,rules,regions}=JSON.parse(by('forge-data').textContent);
 const keys=Object.keys(names);
 const shields={2145:'無屬性抗性 10%',2159:'火抗 10%，受惡魔族接觸傷害增加 5%',
   2169:'水抗 10%、暗抗 5%',2193:'聖抗 10%、不死抗性 5%',28907:'風抗 15%'};
 const zoneTips={
   馬來亞區:'通用選地。打巨鱷或巴科納瓦時可改用風。',
   熔岩谷:'優先選水，避開火屬性目標的火傷免疫。',
   風暴沼澤:'優先選地，對付風屬性目標。',
   聖骸遺跡:'對不死屬性用聖或火，對天使用暗。',
   幽冥幻境:'可選火、水、聖或暗。部分念屬性目標免疫無屬性攻擊。'
 };
 const armors=rules.filter(c=>c.elementRule.startsWith('鎧甲為'));
 const resist=rules.filter(c=>!armors.includes(c));
 const armor=key=>armors.find(c=>c.elementRule==='鎧甲為'+names[key]+'屬性');
 const weaponByType=new Map(keys.map(key=>[key,data.items.filter(x=>x.slot==='武器'&&x.element===names[key])]));
 const ref=key=>by('affinity-'+key);
 const mode=ref('mode'),level=ref('level'),type=ref('type'),area=ref('region');
 let suffix='?affinity=1';
 const eq=x=>'<a href="#equipment/'+x.id+esc(suffix)+'">'+esc(x.name)+'</a>';
 const card=x=>'<a href="./atlas.html#cards/'+x.id+'">'+esc(x.name)+'</a>';
 function select(field,choices,preferred,fallback){
   field.innerHTML=choices.map(([key,label])=>'<option value="'+esc(key)+'">'+esc(label)+'</option>').join('');
   field.value=choices.some(([key])=>key===preferred)?preferred:fallback;
 }
 function chooseMode(){
   const defend=mode.value==='defend';
   ref('label').textContent=defend?'敵人攻擊屬性':'敵人防禦屬性';
   ref('rank').hidden=defend;
   const key=type.value,lv=defend?0:Number(level.value)-1;
   const list=keys.map(k=>({k,rate:(defend?chart[key][k]:chart[k][key])[lv]}));
   list.sort((a,b)=>defend?a.rate-b.rate:b.rate-a.rate);
   const best=list.filter(x=>x.rate===list[0].rate).map(x=>names[x.k]);
   const top=best.length===keys.length?'全部屬性相同':best.join('、');
   const context=defend?'抵禦'+names[key]+'攻擊':names[key]+'防禦 Lv.'+level.value;
   let head='<div class="affinity-best"><span>'+context+'</span><b>'+top+'　×'+list[0].rate+'</b></div>';
   head+='<p>'+(defend?'以下是相剋原倍率，未計裝備與卡片抗性。一般接觸傷害仍有 ×0.5 保底。':
      '只列基礎倍率，未加鍛造、頭目保底或增傷。武器範例按原始屬性列出，點名稱可看詳情。')+'</p>';
   const rows=list.map(({k,rate})=>{
     const good=defend?rate<1:rate>1;
     const sample=defend?(armor(k)?card(armor(k)):'未使用轉屬卡'):weaponByType.get(k).map(eq).join(' · ');
     return '<tr><th scope="row">'+names[k]+'</th><td class="'+(rate===1?'':good?'forge-up':'forge-down')+'">×'+rate+
       (rate===0&&!defend?' 免疫':'')+'</td>'+(defend?'<td>×'+Math.max(.5,rate)+'</td>':'')+'<td>'+sample+'</td></tr>';
   }).join('');
   ref('output').innerHTML=head+'<table><thead><tr><th>'+(defend?'鎧甲':'攻擊')+'</th><th>倍率</th><th>'+
     (defend?'接觸</th><th>Lv.1 轉屬卡':'對應的無際武器')+'</th></tr></thead><tbody>'+rows+'</tbody></table>';
 }
 function chooseZone(){
   const z=regions[Number(area.value)];
   ref('armor').innerHTML='<p>區域屬性 '+z.elements.join('、')+'　<a href="./atlas.html#stages/'+z.boss+'">區域王關卡 ↗</a></p>'+
    '<p>建議攻擊屬性　'+esc(zoneTips[z.region]||'待確認')+'</p>'+
    '<p>'+(z.armor.length?'建議鎧甲卡　'+z.armor.map(id=>card(armors.find(c=>c.id===id))).join(' · '):
    '本區沒有建議的轉屬鎧甲卡，可另查念與無屬性抗性。')+'</p>';
 }
 let ready=false;
 function setup(){
   mode.value=prior?.mode==='defend'?'defend':'attack';
   level.value=['1','2','3','4'].includes(prior?.level)?prior.level:'1';
   select(type,keys.map(k=>[k,names[k]+'屬性']),prior?.type,'fire');
   select(area,regions.map((z,i)=>[String(i),z.region]),prior?.region,'0');
   chooseZone();renderLinks();ready=true;
 }
 function renderLinks(){
   ref('resist').innerHTML=resist.map(c=>'<p>'+card(c)+' · '+esc(c.slot)+'　'+esc(c.elementRule)+'</p>').join('')+
     Object.entries(shields).map(([id,text])=>'<p>'+eq(item.get(Number(id)))+'　'+text+'</p>').join('');
   type.onchange=level.onchange=mode.onchange=chooseMode;
   area.onchange=chooseZone;
   chooseMode();
 }
 function note(x,query){
   const params=new URLSearchParams(query);
   params.set('affinity','1');
   const link='<a href="#equipment?'+esc(params.toString())+'">屬性說明與相剋速查 →</a>';
   if(x.element)return '<p>'+link+'</p>';
   let text=shields[x.id];
   if(x.slot==='盔甲')text='未插轉屬卡時，鎧甲為無屬性 Lv.1。多張轉屬卡以最後一張有效卡為準，精煉與升星不改變防禦屬性。';
   if(x.slot==='武器')text='第一至五章不套用轉換器及相剋。無際篇章依目標比較武器與轉換器，魔法另比較技能屬性。普攻與隨武器技能選到鍛造屬性才享有同屬增傷。指定法術不必同屬，仍須鍛造武器。';
   if(!text)return '';
   return '<h3>無際篇章 · '+(x.slot==='武器'?'攻擊屬性':'防禦屬性')+'</h3><p>'+text+
    '　'+link+'</p>';
 }
 return {note,links(query){
   if(suffix!==query){suffix=query;renderLinks()}
 },show(active){
   ref('guide').hidden=!active;ref('tab').setAttribute('aria-pressed',String(active));
   if(active&&!ready)setup();
 },get active(){return !ref('guide').hidden},
 snapshot(){return ready?{mode:mode.value,type:type.value,level:level.value,region:area.value}:prior}};
}
// This form stays independent of the player's skill calculator and of list filters.
function mountForge({by,data,item,slots,esc,stats,image,draw,availability,prior}){
 const node=key=>by('forge-'+key);
 const panel=node('simulator');
 let sim,current,prices={},trial,priceKey='';
 // Only keep one price book. Inactive builds use compact records so that
 // inactive equipment fits in the existing per-page progress budget.
 const builds=new Map();
 const fields=['tier','quality','refine','star','lap','forge','forgeLevel','difficulty','hellMultiplier'];
 const raidTiers=()=>data.raidTiers[current.id]||[];
 const unpack=values=>Object.fromEntries(fields.map((field,i)=>[field,values[i]]));
 function archive(){
   const pack=side=>{const values=read(side);return fields.map(field=>values[field])};
   const run=trial?.count?[trial.level,trial.count,trial.stones,trial.kafra,trial.success]:null;
   builds.set(current.id,[pack('a'),pack('b'),node('hand').value,node('source').value==='custom',run,node('other').value,node('other-level').value,node('free').checked]);
 }
 function switchItem(x){
   if(x===current)return;
   pickSide=true;archive();
   const saved=builds.get(x.id);
   builds.delete(x.id);
   let state;
   if(saved){
     const [a,b,forgeSlot,custom,run,otherForge,otherLevel,free]=saved;
     node('source').value=custom?'custom':'library';
     state={before:unpack(a),after:unpack(b),settings:{forgeSlot,otherForge,otherLevel},free};
     if(Array.isArray(run)){
       const [level,count,stones,kafra,success]=run;
       state.trial={level,count,stones,kafra,success};
     }
   }
   choose(x,state);
   preview();
 }
 const text=n=>Number.isFinite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:4}):'待確認';
 const display=(n,unit='')=>Number.isFinite(n)?text(n)+unit:'待確認';
 const signed=(n,unit='')=>'<b class="'+(n>0?'forge-up':n<0?'forge-down':'')+'">'+(n>0?'+':'')+display(n,unit)+'</b>';
 const number=(raw,max=Number.MAX_SAFE_INTEGER,integer=false)=>{
   if(typeof raw!=='number'&&(typeof raw!=='string'||!raw.trim()))return null;
   const n=Number(raw);
   return Number.isFinite(n)&&n>=0&&n<=max&&(!integer||Number.isSafeInteger(n))?n:null;
 };
 const options=(key,list,value)=>{
   const control=node(key);
   control.innerHTML=list.map(([id,label])=>'<option value="'+esc(id)+'">'+esc(label)+'</option>').join('');
   control.value=String(list.find(([id])=>String(id)===String(value))?.[0]??list[0]?.[0]??'');
 };
 const levels=Array.from({length:11},(_,i)=>[i,'+'+i]);
 const qualities=equipmentQualities.map((v,i)=>[i,v]);
 const laps=[[0,'不計'],...data.frontier.gradeFactors.map((v,i)=>[i+1,'第 '+(i+1)+' 階 · ×'+v])];
 let types;
 const input=(side,key)=>node(side+'-'+key);
 const priceFields=['rate','stones','kafra'];
 const priceLabels=['成功率 %','石頭總數','卡普拉點數'];
 const isWeapon=()=>current.slot==='武器'&&!current.starter;
 function tierChoices(){
   if(current.hellSet)return [[10,'T10・地獄 V']];
   if(current.starter)return [[1,'T1']];
   if(node('free').checked)return equipmentVersions;
   const src=availability(current);
   if(!src.choices.length)return [[1,'T1（基準）']];
   return src.choices.map(([n,label])=>[n,label+((n===12&&!src.registered)||n===11?'（候選）':'')]);
 }
 function canUseLap(tier){
   if(current.hellSet||current.starter||![9,10,12].includes(tier))return false;
   return node('free').checked||availability(current).boundless.has(tier===12?10:tier);
 }
 function selectTier(side,value){
   const choices=tierChoices();
   // Legacy comparisons could save an unsupported enhanced tier and lap.
   // Keep the enhancement settings, but fall back to the nearest base tier.
   const valid=choices.some(([n])=>n===Number(value));
   const base=choices.filter(([n])=>n<=10&&n<=Number(value)).at(-1);
   options(side+'-tier',choices,valid?value:base?.[0]);
 }
 function configure(side,state={}){
   const id=key=>side+'-'+key;
   selectTier(side,state.tier);
   const tiers=raidTiers();
   node('raid-label').hidden=input(side,'difficulty').hidden=!tiers.length;
   options(id('difficulty'),[['','非副本'],...data.raidLevels.map(d=>[d.id,d.label])],
     tiers.includes(Number(input(side,'tier').value))?state.difficulty:'');
   input(side,'hellMultiplier').value=state.hellMultiplier??'';
   options(id('quality'),qualities,state.quality);
   options(id('refine'),levels,state.refine);
   options(id('star'),levels,state.star);
   options(id('lap'),laps,state.lap);
   options(id('forge'),[['','原屬性'],...types.map(key=>[key,sim.names[key]])],state.forge);
   options(id('forgeLevel'),levels,state.forgeLevel);
 }
 function read(side){
   const value=key=>Number(input(side,key).value);
   const tier=value('tier'),level=value('forgeLevel');
   const difficulty=input(side,'difficulty').value;
   return {tier,quality:value('quality'),refine:sim.gear.canRefine(current)?value('refine'):0,
     star:value('star'),lap:!difficulty&&canUseLap(tier)?value('lap'):0,
     ...(difficulty?{difficulty}:{}),
     ...(difficulty==='hell5'&&value('hellMultiplier')>=1&&value('hellMultiplier')<=3?{hellMultiplier:value('hellMultiplier')}:{}),
     forge:isWeapon()&&level?input(side,'forge').value:'',forgeLevel:isWeapon()?level:0};
 }
 function constraints(side,changed){
   const get=key=>input(side,key);
   const refine=sim.gear.canRefine(current);
   const difficulty=get('difficulty'),tiers=raidTiers(),tier=Number(get('tier').value);
   if(difficulty.value&&!tiers.includes(tier)){
     if(changed==='difficulty'&&tiers.length){
       get('tier').value=String(tiers.find(t=>t>=tier)??tiers.at(-1));
     }else difficulty.value='';
   }
   const rate=get('hellMultiplier');
   rate.disabled=difficulty.value!=='hell5';
   if(rate.disabled)rate.value='';
   rate.placeholder=rate.disabled?'—':'基礎 ×1';
   get('quick').disabled=rate.disabled;
   if(rate.disabled)get('quick').value='choose';
   const hide=['a','b'].every(k=>input(k,'difficulty').value!=='hell5');
   node('h5-label').hidden=input('a','hellMultiplier').hidden=input('b','hellMultiplier').hidden=hide;
   node('quick-label').hidden=input('a','quick').hidden=input('b','quick').hidden=hide;
   const lap=!difficulty.value&&canUseLap(Number(get('tier').value));
   for(const key of ['tier','quality','star'])get(key).disabled=!!current.starter;
   get('tier').disabled=tierChoices().length===1;
   get('refine').disabled=!refine;
   if(!refine)get('refine').value='0';
   get('lap').disabled=!lap||!!current.starter;
   if(!lap)get('lap').value='0';
   const forge=get('forge'),level=get('forgeLevel'),bonus=get('forgeBonus');
   if(changed==='forge'&&forge.value&&level.value==='0')level.value='1';
   if(!forge.value||!isWeapon())level.value='0';
   if(level.value==='0')forge.value='';
   level.disabled=!forge.value;
   const step=sim.levels[level.value];
   bonus.textContent='+'+(step?.dmg??0)+'%';
   get('gs').textContent='+'+(step?.gs??0)+'%';
 }
 function settings(){
   return {mode:node('mode').value,forgeSlot:node('hand').value,otherForge:node('other').value,
     otherLevel:node('other').value?Number(node('other-level').value):0,defense:node('defense').value,
     level:Number(node('level').value),converter:node('converter').value};
 }
 // Observations belong to a particular item and setup, independent of the
 // simulated multiplier. Nothing here modifies the shared game tables.
 const observations=new Map();
 let inverse,profileKey='',selectedSide='b',pickSide=true;
 function setupInverse(){
   if(Array.isArray(prior?.observations))for(const pair of prior.observations.slice(-120)){
     if(!Array.isArray(pair)||typeof pair[0]!=='string'||pair[0].length>85||!Array.isArray(pair[1]))continue;
     observations.set(pair[0],pair[1].slice(0,4).map(x=>typeof x==='string'?x.slice(0,16):''));
   }
   node('inverse').open=prior?.inverseOpen===true;
   selectedSide=prior?.inverseSide==='a'?'a':'b';
   node('inv-hell').onclick=()=>{
     pickSide=false;
     const f=input(selectedSide,'difficulty');
     f.value='hell5';f.onchange();window.HansApp?.remember?.();
   };
   node('inv-bound').onclick=()=>{
     pickSide=false;
     const side=selectedSide,available=tierChoices().map(([n])=>n);
     const tier=[+input(side,'tier').value,12,10,9].find(t=>available.includes(t)&&canUseLap(t));
     if(!tier)return;
     configure(side,{...read(side),tier,difficulty:'',hellMultiplier:undefined,lap:1});
     constraints(side);calculate();window.HansApp?.remember?.();
   };
   node('inv-side').onchange=()=>{
     selectedSide=node('inv-side').value==='a'?'a':'b';
     pickSide=false;profileKey='';calculate();
   };
   for(let i=0;i<4;i++)node('inv-value'+i).oninput=()=>{
     if(!inverse)return;
     const values=inverse.fields.map((_,j)=>node('inv-value'+j).value);
     observations.delete(profileKey);
     if(values.some(v=>v.trim()))observations.set(profileKey,values);
     if(observations.size>120)observations.delete(observations.keys().next().value);
     showEstimate();window.HansApp?.remember?.();
   };
   for(let n=1;n<=6;n++)node('inv-lap'+n).onclick=()=>{
     if(!inverse||inverse.hell)return;
     input(selectedSide,'lap').value=String(n);
     calculate();window.HansApp?.remember?.();
   };
   node('inv-clear').onclick=()=>{
     observations.delete(profileKey);profileKey='';calculate();window.HansApp?.remember?.();
   };
   node('inv-apply').onclick=()=>{
     if(!inverse?.hell||!inverse.suggestion)return;
     const field=input(selectedSide,'hellMultiplier');
     field.value=String(inverse.suggestion);field.onchange();window.HansApp?.remember?.();
   };
 }
 function syncInverse(states,rule){
   const profiles=states.map(state=>sim.panelProfile(current,state,rule));
   if(pickSide){
     const useA=selectedSide==='a';
     if(profiles[useA?0:1].error&&!profiles[useA?1:0].error)selectedSide=useA?'b':'a';
   }
   node('inv-side').value=selectedSide;
   const index=selectedSide==='a'?0:1,profile=profiles[index],state=states[index];
   const {tier,star,quality,refine,lap}=state;
   const label=tier===12?'T10・無際':'T'+tier;
   const mode=({normal:'無際篇章',chapter:'第一至五章'})[rule.mode]||equipmentModes[rule.mode];
   node('inv-config').textContent=[label,state.difficulty==='hell5'?'地獄 V':lap?'第 '+lap+' 階':'',
     qualities[quality][1],'精煉 +'+refine,'升星 +'+star,mode].filter(Boolean).join(' · ');
   const intro=node('inv-intro');
   node('inv-work').hidden=!!profile.error;
   node('inv-hell').hidden=!raidTiers().length||state.difficulty==='hell5'||!!current.hellSet;
   node('inv-bound').hidden=!!lap||!tierChoices().some(([n])=>canUseLap(n));
   node('inv-start').hidden=!profile.error||node('inv-hell').hidden&&node('inv-bound').hidden;
   if(profile.error){
     intro.textContent=profile.error+(!profiles[1-index].error?' 也可以切換到另一欄。':'')+
       (!current.hellSet&&!current.starter&&!lap&&node('inv-bound').hidden?' 如要假設無際來源，可勾選「自由試算」。':'');
     inverse=null;profileKey='';return;
   }
   const prefix=[current.id,profile.hell?'h5':'bd',tier,quality,refine,star,rule.mode].join('/')+'/';
   const key=prefix+lap;
   inverse={...profile,prefix,lap};
   node('inv-grades').hidden=profile.hell;
   intro.innerHTML='<span class="rate-fact">已核對 · '+(profile.hell?'副本按 T'+profile.grade+' 計算，單條詞綴 ×2.3 已排除。':
     '無際加成看取得階級。')+'</span>'+
     (!profile.hell&&profile.enhanced?'<br>假設強化版 T10 已套用 ×1.08，反推時先排除這項加成。':'')+
     (!profile.hell&&profile.limited?'<br>本模式參考值只取一半額外加成，反推顯示該模式下的有效倍率。':'')+
     (!profile.hell&&node('free').checked?'<br>自由試算不代表這件裝備有無際掉落。':'');
   if(profileKey!==key){
     profileKey=key;
     const saved=observations.get(key)||[];
     for(let i=0;i<4;i++){
       const f=profile.fields[i];
       node('inv-label'+i).hidden=!f;
       if(!f)continue;
       node('inv-name'+i).textContent=f.label+(f.unit?'（'+f.unit+'）':'');
       const field=node('inv-value'+i);
       field.value=saved[i]||'';
       field.placeholder='基礎 '+text(Math.round(f.base*10**f.precision)/10**f.precision);
     }
   }
   showEstimate();
 }
 function showEstimate(){
   const {fields,prefix,hell,lap,references}=inverse;
   function result(n){
     const values=observations.get(prefix+n)||[];
     return sim.inferRate(fields,Object.fromEntries(fields.map((f,i)=>[f.key,values[i]])),references[n-1]);
   }
   const report=result(lap);
   const rounded=n=>Number(n.toFixed(6));
   const estimate=r=>'約 ×'+rounded(r.suggestion)+'（+'+Number(((r.suggestion-1)*100).toFixed(3))+'%）';
   let message='';
   if(report.status==='empty')message='輸入後自動反推。欄內提示是未套用'+(hell?'地獄 V 整件':'無際階級')+'倍率的基礎值。';
   if(report.status==='invalid')message=esc(report.field.label)+' 請輸入正數，'+(report.field.precision?'最多 '+report.field.precision+' 位小數。':'限整數。');
   if(report.status==='outside')message=esc(report.field.label)+' 超出 ×1～×3 可推算範圍。請核對階級、品質、精煉與升星。';
   if(report.status==='conflict')message='各項數值無法對應同一倍率。請核對裝備設定，並確認只填入單件攻防或 ★ 數值。';
   inverse.suggestion=report.suggestion;
   const apply=node('inv-apply');
   apply.hidden=!hell||report.status!=='ok';
   if(!apply.hidden)apply.textContent='套用推估 ×'+rounded(report.suggestion)+' 至'+(selectedSide==='a'?'目前':'目標');
   if(report.status==='ok'){
     const {low,high,used}=report;
     const span=(a,b)=>'約 ×'+rounded(a)+' ～ ×'+rounded(b);
     const summary=used.map(f=>esc(f.label)+' '+text(f.value)+esc(f.unit)).join('、');
     message='<span class="rate-manual">面板輸入 · '+summary+'</span><br>'+
       '<strong class="rate-estimate">推估'+(hell?'整件':'第 '+lap+' 階')+' '+estimate(report)+'</strong><br>'+
       '符合取整的範圍 '+span(low,high)+'。'+(hell?'':report.referenceMatch?'包含公開參考值。':'與公開參考值不符，請核對條件。')+
       '<br>試算優先取最接近區間中點的可用兩位小數。'+
       (high-low>.01?'目前有多種可能，補填其他欄可縮小範圍。':'');
   }
   if(!hell){
     let lower=0,conflict=false;
     for(let n=1;n<=6;n++){
       const r=result(n);
       node('inv-lap'+n).setAttribute('aria-pressed',String(n===lap));
       node('inv-ref'+n).textContent='×'+text(references[n-1]);
       node('inv-seen'+n).textContent=r.status==='ok'?estimate(r)+(r.referenceMatch?'':' · 有差異'):r.status==='empty'?'未輸入':'請核對';
       if(r.status==='ok'){
         if(r.high<=lower)conflict=true;
         lower=Math.max(lower,r.low);
       }
     }
     if(conflict)message+='<br>各階結果與逐階提升規則不符，請檢查是否混用不同來源或強化條件。';
   }
   node('inv-result').innerHTML=message;
 }
 function calculate(){
   const rule=settings();
   const compareHit=isWeapon()&&['chapter','normal'].includes(rule.mode);
   const pair=['dual','offhand'].includes(rule.forgeSlot);
   node('target').hidden=!compareHit||rule.mode==='chapter';
   node('pair').hidden=!compareHit||!pair;
   node('other-label').textContent=rule.forgeSlot==='offhand'?'主手鍛造屬性':'副手鍛造屬性';
   node('other-level').disabled=!rule.otherForge;
   const states=[read('a'),read('b')];
   syncInverse(states,rule);
   const {before,after,rows,gain,catchUp}=sim.compare(current,...states,rule);
   const h5=states.some(v=>v.difficulty==='hell5');
   const invalid=states.some((v,i)=>v.difficulty==='hell5'&&v.hellMultiplier==null&&input(i?'b':'a','hellMultiplier').value!=='');
   const tone=i=>states[i].hellMultiplier?'manual':states[i].difficulty==='hell5'||states[i].lap?'estimate':'';
   if(isWeapon())showRates(rule);
   const raid=before.raid||after.raid;
   const detail=(label,show)=>'<tr><th scope="row">'+label+'</th><td>'+show(before.raid)+'</td><td>'+show(after.raid)+'</td><td>—</td></tr>';
   const context=raid?detail('副本難度',d=>d?esc(d.label):'非副本')+
     detail('整件倍率',d=>!d?'—':d.gear==null?'<b class="rate-estimate">基礎 ×1</b>':'<b class="rate-'+(d.manual?'manual':'fact')+'">'+(d.manual?'手填 ':'')+'×'+text(d.gear)+'</b>')+
     detail('隨機詞綴',d=>d?.affix?'<span class="rate-fact">×'+text(d.affix)+'</span>':'—'):'';
   const cell=(i,v,r)=>'<td'+(tone(i)&&r.key!=='sockets'?' class="rate-'+tone(i)+'"':'')+'>'+display(v,r.unit)+'</td>';
   const change=rows.map(r=>'<tr><th scope="row">'+esc(r.label)+'</th>'+cell(0,r.before,r)+cell(1,r.after,r)+
     '<td'+(r.delta?' class="'+(r.delta>0?'forge-gain':'forge-loss')+'"':'')+'>'+signed(r.delta,r.unit)+'</td></tr>').join('');
   const measured=rows.filter(r=>r.key!=='sockets'&&Number.isFinite(r.delta));
   const up=measured.some(r=>r.delta>0),down=measured.some(r=>r.delta<0);
   const verdict=up&&down?'各有優勢':up?'目標較高':down?'目前較高':'數值相同';
   const summary=measured.length?'<div class="forge-verdict"><span>單件能力推估</span><strong>'+verdict+'</strong></div>':'';
   let result=change&&!current.starter?summary+'<table><thead><tr><th>單件能力</th><th>目前</th><th>目標</th><th>差值</th></tr></thead><tbody>'+context+change+'</tbody></table>':'';
   if(h5){
     for(const [i,side] of ['a','b'].entries()){
       const quick=input(side,'quick');
       quick.innerHTML=rateOptions(catchUp[i]?.rate);
       quick.value='choose';
     }
     if(invalid)result+='<p role="alert">請輸入 1～3，超出範圍先以基礎 ×1 推估。</p>';
     result+=catchUp.map((goal,i)=>{
       if(!goal)return '';
       const other=states[1-i];
       const name=i?'目標欄追平目前':'目前欄追平目標';
       const target=other.difficulty==='hell5'?'（對側固定 ×'+(other.hellMultiplier??1)+'）':'';
       return '<div class="forge-threshold"><b>'+name+target+' · '+rateText(goal.rate)+'</b>'+
         (goal.stats.length>1?'<small>'+goal.stats.map(s=>esc(s.label)+' '+rateText(s.rate)).join('　')+'</small>':'')+'</div>';
     }).join('');
     if(catchUp.some(Boolean))result+='<p>推估所需整件倍率，從 ×1 至 ×3 每 0.01 比較取整後數值。以各項皆達標為準，不含卡槽、詞綴與屬性剋制。</p>';
     result+='<p><span class="rate-fact">已核對</span> · <span class="rate-estimate">基礎／推估</span> · <span class="rate-manual">手填／快選</span></p>';
   }
   if(compareHit){
     const comparison=h=>!h?.candidates?'':'<br><small>'+h.candidates.map(c=>
       esc(c.source)+' ×'+text(c.multiplier)).join('、')+'<br>'+
       (h.candidates[0].multiplier===h.candidates[1].multiplier?'同倍率，實際選用順序待確認':'採用'+esc(h.source))+'</small>';
     const hit=(which,h)=>'<div><small>'+which+' · '+esc(h?sim.names[h.attack]+'屬性':'待確認')+'</small>'+
       '<strong>'+(h?'×'+text(h.multiplier):'待確認')+'</strong>'+
       (h?'<small>'+(h.plain?'不套用相剋':'剋制 ×'+text(h.chart))+' · '+(h.pending?'增傷待確認':'增傷 '+text(h.forgeBonus)+'%')+
          (h.chart*(1+h.forgeBonus/100)>h.cap?' · 已達倍率上限':'')+'</small>':'')+comparison(h)+'</div>';
     const zero=before.hit?.multiplier===0;
     result+='<h3>跟隨武器的攻擊 · 屬性倍率</h3><div class="forge-hits">'+hit('目前',before.hit)+hit('目標',after.hit)+'</div>'+
       '<p>屬性倍率變化 '+(before.hit?.pending||after.hit?.pending?'待確認':zero?'原倍率為 0，無法計算增幅':signed(gain,'%'))+'。未計入上方攻擊力差值。</p>';
   }
   const notes=new Set([before.reason,after.reason,...before.notes,...after.notes].filter(Boolean));
   if(raid)notes.add('副本基值按 T＋1 計算。隨機詞綴只影響一條屬性，未計入差值。');
   if(h5){
     for(const note of notes)if(note.startsWith('地獄 V 整件'))notes.delete(note);
     notes.add('地獄 V 整件倍率待確認。可填面板的「難度加成 ×」（1～3）。空白以 ×1 比較，快選為假設值。');
   }
   const unknown=(current.stars||[]).filter(s=>!rows.some(r=>r.label===s.name));
   if(['a','b'].some(k=>read(k).lap))notes.add('無際第 1～6 階採一般戰鬥參考值，主戰場、世界王與 PvP 只計一半額外加成。實際開放與倍率待確認。');
   if(unknown.length)notes.add(unknown.map(s=>s.name).join('、')+'的強化效果待確認，未計入。');
   const src=availability(current);
   const hypothesis=node('free').checked||!src.choices.length&&!current.starter;
   const message=hypothesis?'假設值 · 不代表可取得此階級或周目。':
     !src.registered&&['a','b'].some(side=>read(side).tier===12)?'無際怪物掉落候選 · T10・無際強化版待確認。':'';
   node('output').innerHTML=(message?'<p class="forge-hypothesis">'+message+'</p>':'')+result+[...notes].map(note=>'<p>'+esc(note)+'</p>').join('');
 }
 // Legacy hypothetical prices remain available only in the custom mode.
 function restorePrices(saved){
   for(const kind of types){
     const table=prices[kind]=sim.supplies(kind).prices;
     for(let n=1;n<=10;n++){
       const row=saved?.[kind]?.[n];
       if(row){
         const qty=number(row.stones,undefined,true);
         table[n]={rate:number(row.rate,100),stones:qty%sim.recipes[kind].length?null:qty,kafra:number(row.kafra,undefined,true)};
       }
     }
   }
 }
 function plan(){
   const a=read('a'),b=read('b'),change=!!a.forge&&a.forge!==b.forge;
   const custom=node('source').value==='custom';
   const recipe=sim.supplies(b.forge);
   return {change,start:change?0:a.forgeLevel,target:b.forgeLevel,kind:b.forge,custom,
     names:recipe?.names||[],table:custom?prices[b.forge]:recipe?.prices};
 }
 function resetTrial(saved){
   const {start,target}=plan();
   const count=number(saved?.count,undefined,true),level=number(saved?.level,target,true);
   trial={level:start,count:0,stones:0,kafra:0};
   if(level!==null&&level>=start&&count>0&&count>=level-start){
     trial={level,count,success:saved.success===true,stones:number(saved.stones,undefined,true),kafra:number(saved.kafra,undefined,true)};
   }
 }
 let limit,odds;
 function risk(){
   if(!limit)return;
   const {table,target}=plan();
   const balance=Number.isFinite(trial.kafra)&&limit.value!==''&&limit.validity.valid?Math.max(0,+limit.value-trial.kafra):null;
   const stats=sim.distribution(trial.level,target,table,balance);
   const f=n=>n.toLocaleString('zh-TW');
   odds.replaceChildren();
   const row=t=>window.HansGuide.el(odds,'p',t,'hg-note');
   if(!stats?.kafra||!stats.attempts||!stats.stones){row('達標機率待確認，請檢查預算與各級單價。自訂成本差距過大時無法估計。');return}
   if(trial.level===target){row('已達目標，無需追加預算。');return}
   for(const [k,title] of [['attempts','剩餘次數'],['kafra','卡普拉點數'],['stones','屬性石合計']]){
     const d=stats[k];row(title+'　50% 需 '+f(d.median)+' · 90% 需 '+f(d.p90)+' · 95% 需 '+f(d.p95));
   }
   const {chance,levels}=stats.kafra;
   const stop=trial.level+levels.filter(x=>x>=.8-1e-12).length-1;
   const pct=chance>0&&chance<.0001?'低於 0.01%':chance<1&&chance>.9999?'高於 99.99%':(chance*100).toFixed(2)+'%';
   row('扣除本輪試敲後剩 '+f(balance)+' 點，達 +'+target+' 的機率'+(pct.startsWith('高')||pct.startsWith('低')?'':'約 ')+pct+'。');
   row((stop===trial.level?'若要求八成把握，建議先停在目前等級。':'若要求八成把握，建議以 +'+stop+' 為目標。')+
     (balance<table[trial.level+1].kafra?'再試一次會超出預算。':'下一次超出剩餘點數時就停手。')+'假設材料足夠、各次獨立。三種門檻分別估算。');
 }
 function budget(){
   const {start,target,table,names,custom}=plan();
   const info=sim.cost(start,target,table);
   const total=p=>'屬性石 '+display(p.stones,' 顆')+' · 卡普拉點數 '+display(p.kafra,' 點');
   const mean=(n,unit,digits=2)=>Number.isFinite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:digits})+unit:'待確認';
   const amounts=Number.isFinite(info.stones)?names.map(name=>esc(name)+' '+mean(info.stones/names.length,' 顆')).join('、'):'待確認';
   const pending=info.missing.length?'請檢查 '+info.missing.map(n=>'+'+n).join('、')+' 級的成功率與消耗。石頭總數須能平均分配給每一種。':'假設每次成功率固定，實際消耗會隨成敗變動。';
   const done=trial.level>=target,next=table[trial.level+1];
   const ready=next?.rate>0&&next.stones!==null&&next.kafra!==null;
   node('budget').innerHTML='<div class="forge-totals">'+
     [['平均試敲',mean(info.attempts,' 次')],['屬性石合計',mean(info.stones,' 顆')],['卡普拉點數',mean(info.kafra,' 點',0)]]
       .map(([label,num])=>'<div><small>'+label+'</small><strong>'+num+'</strong></div>').join('')+'</div>'+
     '<p>全程平均用量　'+amounts+'。'+pending+'</p>'+
     (done?'':'<p class="forge-next">下一次 · +'+(trial.level+1)+'　'+(custom?'自訂':'圖書館')+'成功率 '+display(next?.rate,'%')+
       '　'+(ready?total(next):'待確認')+'</p>');
   node('roll').disabled=done||!ready;
   risk();
   node('roll').textContent=done?'已達目標':'試敲一次 → +'+(trial.level+1);
   node('restart').disabled=!trial.count;
   node('log').textContent=(trial.count?'上次'+(trial.success?'成功':'失敗')+' · ':'')+'目前 +'+trial.level+
     ' · 累計 '+trial.count+' 次 · '+total(trial)+(done?'。已達目標。':'');
 }
 function showRates(rule){
   const {start,target,kind}=plan(),available=target>start&&!!kind;
   const targetItem=read('b');
   node('steps').innerHTML=Object.entries(sim.levels).map(([n,r])=>{
     const cls=!available?'':+n===target?'goal':+n>start&&+n<target?'range':'';
     const h=kind?sim.evaluate(current,{...targetItem,forgeLevel:+n},rule).hit:null;
     const applied=!kind?'未指定':h?.pending?'待確認':h?'+'+text(h.forgeBonus)+'%':'不適用';
     return '<tr class="'+cls+'"><th scope="row">+'+n+'</th><td>'+r.rate+'%</td><td>'+r.stones+' 顆</td><td>'+text(r.kafra)+
       '</td><td>+'+r.dmg+'%</td><td><b>'+applied+'</b></td><td>+'+r.gs+'%</td></tr>';
   }).join('');
 }
 function costForm(saved){
   const {start,target,kind,change,table,names,custom}=plan();
   const key=[kind,start,target,change,custom].join('.');
   if(key===priceKey)return;
   priceKey=key;
   const available=isWeapon()&&target>start&&!!kind;
   node('roll').hidden=node('restart').hidden=!available;
   node('prices').hidden=!available||!custom;
   if(!available){
     node('cost-note').textContent='請選擇目標鍛造屬性與更高的等級，查看所需材料與費用。';
     node('prices').innerHTML=node('budget').innerHTML=node('log').textContent='';
     trial=null;return;
   }
   node('cost-note').textContent=(change?'換屬性，成本從 +0 算起。是否保留等級待確認。':'')+(custom?'自訂費用 · ':'')+sim.names[kind]+'屬性　+'+start+' → +'+target+
     '　'+(names.length>1?'兩種石頭各一份 · ':'')+names.join('、');
   let html='';
   if(custom){
     html='<b>目標</b>'+priceLabels.map(t=>'<b>'+t+'</b>').join('');
     for(let n=start+1;n<=target;n++){
       html+='<span>+'+n+'</span>'+priceFields.map((key,i)=>'<input id="forge-'+n+'-'+key+'" aria-label="升到 +'+n+' 的'+priceLabels[i]+
         '" type="number" min="0" '+(i?'inputmode="numeric" step="'+(i===1?names.length:1)+'"':'inputmode="decimal" step="any" max="100"')+' placeholder="待確認">').join('');
     }
   }
   node('prices').innerHTML=html;
   if(custom)for(let n=start+1;n<=target;n++)for(const field of priceFields){
     const element=node(n+'-'+field);
     element.value=table[n][field]??'';
     element.oninput=()=>{
       const value=field==='rate'?number(element.value,100):number(element.value,undefined,true);
       table[n][field]=field==='stones'&&value%names.length?null:value;
       // Trials using the edited custom recipe must not mix old and new prices.
       for(const entry of builds.values()){
         const [a,b,,useCustom]=entry;
         if(useCustom&&b[5]===kind&&n<=b[6]&&(a[5]!==kind||n>a[6]))entry[4]=null;
       }
       resetTrial();budget();
     };
   }
   node('roll').onclick=()=>{
     if(!trial||node('layout').hidden||trial.level>=target||node('roll').disabled)return;
     const hit=sim.tryForge(trial.level,table[trial.level+1]);
     if(!hit)return;
     trial.count++;trial.level=hit.level;trial.success=hit.success;
     for(const field of ['stones','kafra'])trial[field]=trial[field]===null||hit[field]===null?null:trial[field]+hit[field];
     budget();
   };
   node('restart').onclick=()=>{resetTrial();budget()};
   resetTrial(saved);budget();
 }
 function preview(){
   const x=current;
   node('preview').innerHTML=image(x)+'<div><strong>'+esc(x.name)+'</strong> <small>#'+x.id+' · '+esc(x.type)+
     (x.element?' · 原始'+esc(x.element)+'屬性':'')+'</small><div class="forge-base">圖鑑基礎值 '+stats(x)+'</div></div>';
   draw(node('preview'),true);
 }
 function choose(x,saved){
   current=x;
   const src=availability(x);
   node('free-wrap').hidden=!!(x.starter||x.hellSet);
   node('bound').hidden=node('free-wrap').hidden;
   node('free').checked=!node('free-wrap').hidden&&saved?.free===true;
   node('provenance').textContent=src.status+' · '+(src.tiers.length?equipmentTierText(src.tiers):'階級待確認');
   configure('a',saved?.before||{});
   configure('b',saved?.after||(isWeapon()?{forge:'fire',forgeLevel:10}:{refine:1,star:1}));
   constraints('a');constraints('b');
   const hands=sim.gear.isTwoHanded(x)?[['main','雙手武器']]:[['main','單手・空副手'],['shield','單手配盾']];
   if(sim.canDual(x))hands.push(['dual','雙刀・比較主手'],['offhand','雙刀・比較副手']);
   options('hand',hands,saved?.settings?.forgeSlot);
   options('other',[['','未鍛造'],...types.map(k=>[k,sim.names[k]+'屬性'])],saved?.settings?.otherForge);
   options('other-level',levels,saved?.settings?.otherLevel);
   node('hand-wrap').hidden=!isWeapon();
   node('hand').disabled=hands.length===1;
   node('weapon').hidden=node('costs').hidden=!isWeapon();
   node('copy').disabled=!!x.starter;
   const rules=[];
   if(!x.starter&&!x.hellSet&&!src.special)rules.push('比對無際第 1～6 階可勾選「自由試算」，再選 T9、T10 或 T10・無際。');
   if(raidTiers().length)rules.push('副本可選 '+equipmentTierText(raidTiers())+'。選難度時會自動調整不符的階級，改到其他階級則切回非副本。');
   if(x.starter)rules.push('初始裝備無法進行屬性鍛造。');
   else if(!sim.gear.canRefine(x))rules.push('此部位不可精煉。');
   if(isWeapon()&&x.element&&!x.defaultElement)rules.push('固定屬性武器僅供假設試算，鍛造開放狀態待確認。');
   if(x.hellSet)rules.push('地獄套裝限 T10，不計無際周目。這裡只比較單件，套裝加成請在職業技能配裝查看。');
   else if(!x.starter){
     if(src.special)rules.push(src.regions.join('、')+'。'+(src.registered?'套裝需 T10・無際。':'有無際怪物候選，強化版待確認。')+'取得周目只適用於無際來源。');
     else rules.push((src.raid10.length?'副本 T10 來源為'+src.raid10.join('、')+'。':'')+'未查到無際掉落，預設不套用無際周目。');
     if(!src.choices.length)rules.push('暫以 T1 為基準，其他階級可用自由試算。');
   }
   if(isWeapon())rules.push('移除鍛造屬性後回復武器原屬性，材料不退。移除費用待確認，未計入成本。');
   node('rule').textContent=rules.join('');
   priceKey='';trial=null;
   calculate();costForm(saved?.trial);
 }
 function showSelection(){
   const selected=item.get(Number(node('item').value));
   node('message').hidden=!!selected;
   node('layout').hidden=node('preview').hidden=!selected;
   if(!selected){
     node('message').textContent=(node('item').disabled?'查無裝備，請修改搜尋條件。':'請先選擇裝備。')+'原有設定與試敲進度已保留。';
     node('costs').hidden=node('roll').disabled=node('restart').disabled=true;
     return;
   }
   if(current!==selected)switchItem(selected);
   else{
     node('costs').hidden=!isWeapon();
     if(trial)budget();
   }
 }
 function filter(preferred){
   const q=HansSearch.terms(node('q').value),slot=node('slot').value;
   const list=data.items.filter(x=>(!slot||slot===x.slot)&&(!q.length||
     HansSearch.matches(q,HansSearch.normalize([x.name,x.type,x.id,
       x.hellSet?'地獄套裝 地獄 V '+data.frontier.hellSets.find(s=>s.id===x.hellSet).name:''].join(' ')),x.id)));
   const choices=list.map(x=>[x.id,x.name+' · #'+x.id]);
   node('found').textContent='（'+list.length+' 件）';
   node('item').disabled=!list.length;
   options('item',[['',list.length?'請選擇裝備':'查無裝備'],...choices],preferred);
   if(list.length===1)node('item').value=String(list[0].id);
   showSelection();
 }
 function setup(){
   sim=HansForge.create({...data,elements:JSON.parse(node('data').textContent)});
   const elements=Object.entries(sim.names);
   options('slot',[['','全部部位'],...slots.map(k=>[k,k])],prior?.slot);
   node('q').value=typeof prior?.q==='string'?prior.q.slice(0,80):'';
   options('mode',Object.entries({...equipmentModes,normal:'無際篇章',chapter:'第一至五章・試煉洞窟'}),prior?.settings?.mode);
   options('defense',elements,prior?.settings?.defense||'earth');
   options('converter',[['','不使用'],...elements.map(([key,name])=>[key,key==='neutral'?'無（還原）':name])],prior?.settings?.converter);
   options('level',[1,2,3,4].map(i=>[i,'Lv.'+i]),prior?.settings?.level);
   types=Object.keys(sim.recipes);
   node('costs').open=prior?.costs!==false;
   if(window.HansGuide){
     const {el}=window.HansGuide,box=el(node('costs'),'div',null,'hg hs');
     const label=el(box,'label','本輪卡普拉點數上限');
     limit=el(label,'input');limit.type='number';limit.min=0;limit.max=1e12;limit.step=1;
     limit.inputMode='numeric';limit.value=Number.isSafeInteger(prior?.limit)&&prior.limit>=0?prior.limit:10000000;
     odds=el(box,'div');odds.setAttribute('aria-live','polite');limit.oninput=risk;
   }
   // A pre-library roll belongs to the old custom prices. Never add it to a library run.
   const previousRoll=prior?.custom===undefined&&number(prior?.trial?.count,undefined,true)>0;
   node('source').value=prior?.custom===true||previousRoll?'custom':'library';
   restorePrices(prior?.prices);
   const restored=item.get(prior?.id),initial=restored||item.get(1104)||data.items[0];
   if(Array.isArray(prior?.builds))for(const row of prior.builds){
     if(!Array.isArray(row))continue;
     const [id,state]=row;
     if(id!==initial.id&&item.has(id)&&Array.isArray(state)&&Array.isArray(state[0])&&Array.isArray(state[1]))builds.set(id,state);
   }
   setupInverse();
   choose(initial,restored?prior:null);
   filter(initial.id);
   node('q').oninput=node('slot').onchange=()=>filter(current.id);
   node('item').onchange=showSelection;
   node('reset').onclick=()=>{pickSide=true;choose(current)};
   node('free').onchange=()=>{
     for(const side of ['a','b']){
       selectTier(side,input(side,'tier').value);
       constraints(side);
     }
     calculate();
   };
   node('copy').onclick=()=>{configure('b',read('a'));constraints('b');calculate();costForm()};
   node('bound').onclick=()=>{
     const prior=read('b');
     const hypothetical=!availability(current).registered;
     if(hypothetical&&!node('free').checked){
       node('free').checked=true;
       selectTier('a',input('a','tier').value);
     }
     applyTarget({tier:12,difficulty:'',hellMultiplier:undefined,lap:prior.lap||1});
     input('b','lap').focus();
   };
   window.HansGuide?.forge(node('copy'),()=>({id:current.id,name:current.name,values:read('b'),rule:settings()}));
   node('source').onchange=()=>costForm();
   for(const side of ['a','b']){
     const quick=input(side,'quick'),field=input(side,'hellMultiplier');
     quick.innerHTML=rateOptions();
     quick.onchange=()=>{field.value=quick.value;quick.value='choose';field.onchange()};
     field.oninput=calculate;
     for(const key of fields){
       input(side,key).onchange=()=>{constraints(side,key);calculate();costForm()};
     }
   }
   for(const key of ['mode','hand','other','other-level','defense','level','converter'])node(key).onchange=calculate;
 }
 function show(active,id){
   if(active&&!sim)setup();
   panel.hidden=!active;
   if(active&&id){
     node('slot').value='';node('q').value='';filter(id);
   }
   if(active)preview();
 }
 function snapshot(){
   return sim?{id:current.id,q:node('q').value,slot:node('slot').value,free:node('free').checked,
     inverseOpen:node('inverse').open,inverseSide:selectedSide,observations:[...observations],
     before:read('a'),after:read('b'),settings:settings(),prices,custom:node('source').value==='custom',trial,
     ...(limit?{limit:+limit.value}:{}),costs:node('costs').open,builds:[...builds]}:prior;
 }
 function applyTarget(selection){
   selectedSide='b';pickSide=true;
   configure('b',{...read('b'),lap:0,...selection});
   constraints('b');calculate();costForm();
 }
 function comparison(config){
   if(!current||!node('item').value||current.starter)return;
   const options=equipmentCompare.attributes.filter(stat=>equipmentCompare.hasStat(current,stat));
   if(!options.length)return;
   const a=read('a'),b=read('b'),raid=b.difficulty?b:a.difficulty?a:null;
   const bound=b.lap?b:a.lap?a:null;
   const hell=[b,a].find(s=>s.difficulty==='hell5');
   return {part:current.slot,stat:options.includes(config.stat)?config.stat:options[0],
     tier:raid?.tier??config.tier,refine:b.refine,stars:b.star,
     bdTier:bound?.tier??config.bdTier,bdLap:bound?.lap??0,rate:hell?.hellMultiplier};
 }
 return {show,snapshot,applyTarget,comparison,get active(){return !panel.hidden}};
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('equipment',mountEquipment);
else mountEquipment();
