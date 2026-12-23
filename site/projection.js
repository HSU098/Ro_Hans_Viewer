'use strict';
const HansProjection=(()=>{
 const undeadTargets=new Set(('ghostring osiris ancient_mummy wanderer dark_illusion dark_lord dullahan dark_priest necromancer maero_of_thanatos dolor_of_thanatos odium_of_thanatos despero_of_thanatos c4f_wanderer drake skeleton_general hyegun').split(' '));
 const holyHits=new Set(('soul_strike holy_light holy_cross grand_cross adoramus judex genesis_ray benedictio magnus_exorcismus').split(' '));
 const volatile=new Set(('thunderstorm arrow_rain flaming_petals meteor_storm storm_gust lord_of_vermilion heavens_drive adoramus swirling_petal severe_rainstorm arrow_storm genesis_ray varetyr_spear psychic_wave diamond_dust star_emperor_advent jack_frost ore_discovery kunai triple_action rapid_shower beast_strafing vulcan_arm triangle_shot arrow_vulcan finger_offensive huuma spear_boomerang shield_boomerang axe_boomerang kunai_splash round_trip').split(' '));
 // A second cast contributes to long-run DPS, never to one hit of the first cast.
 function singleCast(item,{boss=true,raid=false,lane=1,affinity=1,correction=1,enemyId=''}={}){
   const {result:v,c,s,t,baseJob}=item;
   if(!t.learned||v?.gain==null||![lane,affinity,correction].every(n=>Number.isFinite(n)&&n>=0))return null;
   const factors=c.factors[s.id]||[1,1,1];
   const job=raid?c.raid:c.normal,skill=factors[raid?1:0],bossFactor=boss?factors[2]:1;
   const classHit=baseJob==='archer'?.85:boss&&s.area&&['swordsman','thief','merchant'].includes(baseJob)?1.4:1;
   const field=s.id==='signum_crucis';
   const duration=field?6*(1+(t.fieldDuration||0)):null;
   // Assume one tick per completed second. Do not count a fractional or free opening tick.
   const count=field?Math.floor(duration+1e-9):v.count;
   if(!Number.isFinite(count)||count<=0)return null;
   const target=boss&&!raid&&undeadTargets.has(enemyId)?(field?3:holyHits.has(s.id)?2:1):1;
   const scale=job*skill*bossFactor*classHit*lane*correction*target*affinity;
   const base=s.value*v.basePerHit*scale;
   const normalHit=base*v.odds.normal,criticalHit=base*v.odds.critical,hit=base*v.odds.hit;
   const normalFull=normalHit*count,criticalFull=criticalHit*count;
   if(![normalFull,criticalFull,hit*count].every(n=>Number.isFinite(n)&&n>=0))return null;
   return {job,skill,boss:bossFactor,classHit,target,count,normalHit,criticalHit,normalFull,criticalFull,
     hit,full:hit*count,lane,affinity,duration,uncertain:volatile.has(s.id)};
 }
 function predict(item,settings={}){
   const {seconds=60}=settings;
   const x=singleCast(item,settings),v=item.result;
   if(!x||!Number.isFinite(seconds)||seconds<=0)return null;
   const cycle=v.before+v.cast;
   if(!Number.isFinite(cycle)||cycle<=0)return null;
   const cast=x.full*(1+v.odds.twice),dps=cast/cycle;
   return {...x,cast,cycle,dps,gain:v.gain,damage:dps*seconds};
 }
 function mount(root,api,build=root){
   const data=JSON.parse(document.getElementById('encounter-data').textContent);
   const el=(p,tag,text,cls)=>{
     const n=document.createElement(tag);
     if(cls)n.className=cls;
     if(text)n.textContent=text;
     p.append(n);return n;
   };
   const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:d}):'待確認';
   const opt=(a,id,name)=>a.append(new Option(name,id));
   function control(row,title,select=true,value=null){
     const label=el(row,'label',title);
     const input=el(label,select?'select':'input');
     input.setAttribute('aria-label',title);
     if(!select){
       input.type='number';input.min=0;input.max=1000000;input.step='any';input.inputMode='decimal';
       if(value!==null)input.value=String(value);
       input.required=true;
     }
     return input;
   }
   const selection=el(root,'div',null,'hp-choice');
   const pick=control(selection,'要試算的技能');
   const bonus=control(selection,'同技增傷 %（不含天賦）',false,0);
   bonus.min='-99.999';
   const shots=control(selection,'配點前每目標發數',false,1);
   shots.min=1;shots.step=1;shots.parentElement.hidden=true;
   const targetMode=control(selection,'輸出目標');
   opt(targetMode,'normal','一般單體');opt(targetMode,'boss','指定頭目');
   opt(targetMode,'custom','自訂屬性單體');
   let expanded=false;
   const settings=el(root,'div',null,'hp-settings');
   const grid=el(settings,'div',null,'hp-grid');
   const mode=control(grid,'關卡模式'),stage=control(grid,'關卡或副本'),enemy=control(grid,'目標頭目');
   const phase=control(grid,'首領階段'),correction=control(grid,'額外傷害倍率',false,1);
   const more=el(settings,'p',null,'hc-note');
   const {elements}=api;
   const affinityBox=el(root,'div',null,'hp-elements');
   const elementGrid=el(affinityBox,'div',null,'hp-element-grid');
   const active=control(elementGrid,'屬性相剋');
   opt(active,'on','套用相剋');opt(active,'off','不套用');
   function elementControl(label,empty,allowNeutral=true){
     const select=control(elementGrid,label);
     if(empty)opt(select,'',empty);
     for(const [key,name] of Object.entries(elements.names)){
       if(allowNeutral===false&&key==='neutral')continue;
       if(allowNeutral==='forge'&&!Object.hasOwn(elements.forge.recipes,key))continue;
       opt(select,key,name+'屬性');
     }
     return select;
   }
   const defense=elementControl('敵人防禦屬性','待確認');
   const level=control(elementGrid,'防禦屬性等級');
   opt(level,'','待確認');
   for(let i=1;i<=4;i++)opt(level,String(i),String(i));
   const weapon=elementControl('武器原有屬性'),converter=elementControl('有效轉換器','未使用',false);
   opt(converter,'neutral','無屬性（0 點還原）');
   const forge=elementControl('鍛造屬性','未使用','forge');
   const forgeSlot=control(elementGrid,'鍛造武器位置');
   opt(forgeSlot,'main','主手');opt(forgeSlot,'offhand','副手（無增傷）');
   const forgeLevel=control(elementGrid,'主手鍛造等級');
   opt(forgeLevel,'0','+0（僅比屬性）');
   for(const [n,row] of Object.entries(elements.forge.levels))opt(forgeLevel,n,'+'+n+'（增傷 '+row.dmg+'%）');
   let manualWeapon=weapon.value;
   const hint=el(affinityBox,'p',null,'hc-note');
   const limits=el(affinityBox,'details');
   el(limits,'summary','調整屬性倍率上限與頭目保底');
   const bounds=el(limits,'div',null,'hp-element-grid');
   const cap=control(bounds,'倍率上限（1～3）',false,elements.cap);
   cap.min=1;cap.max=elements.cap;
   const floor=control(bounds,'頭目保底（0～1）',false,0);
   floor.max=1;
   const scope=control(bounds,'保底適用的攻擊');
   opt(scope,'neutral','僅無屬性');opt(scope,'all','全部屬性');
   const result=el(root,'div',null,'hp-strike');
   result.setAttribute('aria-live','polite');
   result.tabIndex=-1;
   // This view consumes the same singleCast result as the detailed report.
   // Only the disclosure state is saved. Never carry numbers across builds.
   const live=el(build,'aside',null,'hp-live');
   live.setAttribute('aria-label','即時傷害');
   const bar=el(live,'div',null,'hp-live-bar');
   const title=el(bar,'div',null,'hp-live-title');
   el(title,'small','即時傷害');
   const skillName=el(title,'strong');
   const detail=el(bar,'button','明細','hp-jump');
   detail.type='button';detail.setAttribute('aria-label','查看技能傷害明細');
   detail.onclick=()=>{
     result.scrollIntoView({block:'start',behavior:'instant'});
     result.focus({preventScroll:true});
   };
   const toggle=el(bar,'button',null,'hp-toggle');
   toggle.type='button';toggle.setAttribute('aria-controls','live-damage');
   const output=el(live,'div',null,'hp-live-output');
   output.id='live-damage';
   function collapse(value){
     output.hidden=value===true;
     toggle.textContent=output.hidden?'展開':'收合';
     toggle.setAttribute('aria-label',toggle.textContent+'即時傷害');
     toggle.setAttribute('aria-expanded',String(!output.hidden));
   }
   collapse(false);
   toggle.onclick=()=>collapse(!output.hidden);
   function updateLive(item,x,field,message){
     skillName.textContent=item.s.name;
     output.replaceChildren();
     if(!x){
       el(output,'p',message,'hp-alert');
       return;
     }
     showDamage(x,field,output);
     const notes=[];
     if(item.t.spent===0)notes.push('尚未配點');
     else if(item.t.specific===0)notes.push('未點專屬天賦');
     const plan=item.setup?.plan;
     if(plan?.extras.length)notes.push(plan.strict?'已排除缺孔卡片':'缺孔卡片仍計入');
     if(item.setup?.parts.entries.some(e=>e.reason))notes.push('部分裝備不適用');
     if(!x.affinity||!x.lane)notes.push('目標免疫');
     if(notes.length)el(output,'p',notes.join(' · '),'hp-alert');
   }
   const which=()=>data.stages.find(x=>x.id===stage.value);
   const who=()=>data.bosses.find(x=>x.id===enemy.value);
   function updateDefense(){
     const manual=targetMode.value==='custom';
     const target=who();
     const key=Object.keys(elements.names).find(k=>k===target?.element||elements.names[k]===target?.element);
     defense.value=manual?'neutral':key||'';
     level.value=manual?'1':String(target?.elementLv??'');
     active.value=manual||which()?.mode==='無際篇章'?'on':'off';
   }
   function matchElements(skill,boss,s){
     const innate=api.outfit?.element();
     if(!weapon.disabled)manualWeapon=weapon.value;
     weapon.disabled=!!innate;
     weapon.value=innate||manualWeapon;
     const manual=targetMode.value==='custom',region=s?.mode==='無際篇章';
     const allowed=manual||boss&&(region||elements.raids.includes(s?.id));
     affinityBox.hidden=!allowed;
     if(!allowed)return {enabled:false};
     const enabled=active.value==='on',rule=HansModel.elementType(elements,skill),needsWeapon=rule==='weapon';
     const boundless=manual||region;
     const compare=boundless&&rule&&rule!=='neutral'&&!needsWeapon;
     const forged=enabled&&needsWeapon&&!!forge.value;
     const canBoost=forged&&boundless&&forgeSlot.value==='main';
     const converted=converter.value!=='neutral'&&converter.value;
     const same=canBoost&&(!converted||converted===forge.value);
     const grade=Number(forgeLevel.value);
     active.parentElement.hidden=manual;
     for(const field of [defense,level])field.parentElement.hidden=!enabled;
     for(const field of [weapon,forge])field.parentElement.hidden=!enabled||!needsWeapon;
     converter.parentElement.hidden=!enabled||!(needsWeapon||compare);
     forgeSlot.parentElement.hidden=!forged;
     forgeLevel.parentElement.hidden=!canBoost;
     for(const field of [floor,scope])field.parentElement.hidden=!boss;
     limits.hidden=!enabled;
     hint.textContent=manual?'自訂單體採無際篇章的屬性規則，不套用對王倍率。':
       region?'依無際篇章公開表試算，伺服器實際上限與保底待確認。':
       '此副本的相剋開關待確認。開啟後聖、暗攻擊會影響首領特性，未計無際篇章鍛造增傷及固定技能擇優。';
     if(!enabled)return {enabled};
     if(innate&&needsWeapon)hint.textContent+=' 武器原有屬性已依主手裝備帶入。';
     if((needsWeapon||compare)&&converter.value==='neutral')hint.textContent+=' 0 點會解除轉換器，還原原本的攻擊屬性。';
     if(compare)hint.textContent+=converted?
       ' 固定技能與轉換器取較高倍率，同倍率保留技能屬性。兩者皆不計鍛造增傷。':
       ' 採技能本身的固定屬性，不計鍛造增傷。無轉換器時武器能否參與擇優仍待確認。';
     if(forged&&forgeSlot.value==='offhand')hint.textContent+=' 副手鍛造只影響戰力，不改變主手屬性或傷害。';
     if(canBoost&&!same)hint.textContent+=' 轉換器與主手鍛造屬性不同，這一擊沒有鍛造增傷。';
     if(same&&grade===0)hint.textContent+=' +0 只比較屬性，不計鍛造增傷。';
     if(same&&grade>0)hint.textContent+=' 主手'+elements.names[forge.value]+'屬性 +'+grade+'，同屬性傷害增加 '+elements.forge.levels[grade].dmg+'%。';
     const matchInput={boss,defense:defense.value,level:Number(level.value),
       region:boundless,forgeSlot:forgeSlot.value,forgeLevel:grade,
       weapon:weapon.value,forge:forge.value,converter:converter.value,cap:cap.valueAsNumber,
       floor:boss?floor.valueAsNumber:0,floorScope:scope.value};
     const match=HansModel.elementHit(elements,skill,matchInput);
     return {enabled,match,matchInput,next:same&&grade<10?grade+1:null};
   }
   for(const type of new Set(data.stages.map(x=>x.mode)))opt(mode,type,type);
   mode.value='遠征副本';
   function updateStage(){
     const s=which();
     enemy.replaceChildren();
     for(const id of s?.bosses||[])opt(enemy,id,data.bosses.find(x=>x.id===id)?.name||'待確認');
     if(s?.bosses.length)enemy.value=s.bosses.at(-1);
     else opt(enemy,'','頭目待確認');
     updateDefense();
     const choices=HansRaid.phases(s?.id);
     phase.replaceChildren();
     for(const x of choices)opt(phase,x.id,x.name);
     phase.parentElement.hidden=choices.length<2;
   }
   function updateMode(){
     stage.replaceChildren();
     for(const x of data.stages.filter(x=>x.mode===mode.value))opt(stage,x.id,x.region&&!x.name.includes(x.region)?x.region+' · '+x.name:x.name);
     updateStage();
   }
   updateMode();
   const byJob=new Map(),bySkill=new Map();
   let current,choices=[],pending;
   const selected=()=>choices.find(x=>x.s.id===pick.value);
   const defaults=id=>({bonus:'0',shots:id==='soul_strike'?'3':'1'});
   function request(jobId,skillId,params){
     pending={jobId,skillId,params};
   }
   function choose(){
     const item=selected();
     if(!item)return;
     const {s}=item;
     byJob.set(current,s.id);
     const values=bySkill.get(current+'/'+s.id)||defaults(s.id);
     bonus.value=values.bonus;shots.value=values.shots;
     shots.parentElement.hidden=!s.rankStep;
   }
   function refresh(job,options){
     const changed=current!==job.id;
     current=job.id;choices=options;
     const existing=byJob.get(current);
     const requested=pending?.jobId===current?pending:null;
     const valid=id=>choices.some(x=>x.s.id===id);
     const id=requested&&valid(requested.skillId)?requested.skillId:valid(existing)?existing:
       (options.find(x=>x.t.learned&&x.t.specific&&x.enabled)||options.find(x=>x.t.learned&&x.enabled)||options[0]).s.id;
     if(requested?.params&&requested.skillId===id){
       const {bonus,shots}=requested.params;
       const value=bySkill.get(current+'/'+id)||defaults(id);
       if(Number.isFinite(bonus))value.bonus=String(bonus);
       if(Number.isSafeInteger(shots))value.shots=String(shots);
       bySkill.set(current+'/'+id,value);
     }
     const prev=pick.value;
     pick.replaceChildren();
     for(const x of options){
       const caption=x.s.name+' · '+api.jobs.find(j=>j.id===x.s.job).name;
       const tag=!x.t.learned?'（尚未學習）':!x.enabled&&(x.s.id!=='signum_crucis'||current==='super_novice')?'（待確認）':'';
       opt(pick,x.s.id,caption+tag);
     }
     pick.value=id;
     if(changed||requested||prev!==id)choose();
     pending=null;
     render();
   }
   function showDamage(x,field,container=result){
     const quick=container===output;
     const table=el(container,'table',null,'hp-damage');
     table.setAttribute('aria-label',quick?'即時單段與全中總傷害':'單次施放的單段與全中總傷害');
     const head=el(el(table,'thead'),'tr');
     for(const title of [quick?'每次施放':'一次施放','一般傷害','爆擊傷害'])el(head,'th',title).scope='col';
     const body=el(table,'tbody');
     function row(label,normal,critical){
       const tr=el(body,'tr');
       el(tr,'th',label).scope='row';
       for(const amount of [normal,critical]){
         const text=fmt(amount,3);
         if(text.length>10)table.classList.add('hp-long');
         el(tr,'td',text);
       }
     }
     row(field?'每跳':'單段',x.normalHit,x.criticalHit);
     row(x.count+(field?' 跳':' 段')+'全中',x.normalFull,x.criticalFull);
     if(!quick&&x.count>1)el(result,'p','全中總傷害以同一敵人為準。一般欄全程未爆擊，爆擊欄全程爆擊。','hc-note');
   }
   let scenario;
   const observers=new Set();
   function render(){
     if(!selected()){scenario=null;for(const observe of observers)observe(null);return}
     const selectedBoss=targetMode.value==='boss';
     const combat=api.battle?.(selectedBoss)??{boss:selectedBoss,limited:false};
     const {boss,limited}=combat,stageBound=boss&&!limited;
     const s=stageBound?which():null,raid=s?.mode==='遠征副本';
     const target=stageBound?who():null;
     targetMode.parentElement.hidden=limited;
     settings.hidden=!stageBound;
     more.textContent=target?[target.name,target.type,target.race||'種族待確認',target.element?target.element+'屬性 '+(target.elementLv??'待確認'):'屬性待確認'].join(' · ')+'。額外倍率預設 1，請勿重複計入屬性。':'頭目資料待確認。';
     const skill=selected().s,field=skill.id==='signum_crucis';
     if(limited)affinityBox.hidden=true;
     const {enabled,match,matchInput,next}=limited?{enabled:false}:matchElements(skill,boss,s);
     const params={bonus:bonus.valueAsNumber,fieldEstimate:field};
     if(skill.rankStep)params.shots=shots.valueAsNumber;
     const link={jobId:current,skillId:skill.id,params};
     const context=stageBound?{stageId:s?.id,region:s?.mode==='無際篇章',regionName:s?.region}:{};
     const item=api.calculate(link,boss,context);
     api.outfit?.show(item.setup);
     const {t,result:v}=item;
     const lane=raid?HansRaid.factor(s.id,phase.value,skill.id,current,match&&{element:match.attack,cap:match.cap}):1;
     const opts={boss,raid,lane,affinity:enabled?match?.multiplier??null:1,correction:stageBound?correction.valueAsNumber:1,enemyId:target?.id||''};
     const valid=bonus.validity.valid&&(!skill.rankStep||shots.validity.valid)&&(!stageBound||correction.validity.valid);
     const x=valid&&(!stageBound||target)?singleCast(item,opts):null;
     const long=x?predict(item,opts):null;
     scenario={link,context,boss,item,opts,x,long,next,matchInput,manualWeapon,mode:combat.id,
       target:[combat.name,s?.name,target?.name,match?elements.names[match.defense]+' Lv.'+match.level:''].filter(Boolean).join(' · ')||'一般單體'};
     for(const observe of observers)observe(scenario);
     expanded=result.querySelector('details')?.open??expanded;
     result.replaceChildren();
     const heading=el(result,'div',null,'hp-strike-head');
     heading.append(window.HansTalents.skillIcon(skill.id,32));
     el(heading,'b',skill.name);
     el(heading,'small',skill.stat+' · '+(limited?combat.name+(boss?' · 頭目':' · 對人'):boss?target?.name||'待確認':enabled?'自訂屬性單體':'一般單體'));
     const edit=el(heading,'a',t.learned?'查看天賦 →':'前往學習 →');
     edit.href='#talents';
     edit.onclick=event=>{event.preventDefault();window.HansTalents.focus(current,skill.id)};
     if(!x){
       const message=!t.learned?'尚未學習這招，請先到天賦樹配點。':
         stageBound&&!target?'頭目資料待確認，請選擇其他目標。':
         enabled&&!match?'屬性倍率待確認。請選擇敵人防禦屬性與等級，並檢查倍率上限和保底。':
         !valid||!v?'請檢查面板數值、同技增傷和發數，欄位不可留空。':
         t.blocked||(!item.enabled?'此招的單段傷害公式待確認。':lane==null?'此目標的技能倍率待確認。':'單段傷害待確認。');
       updateLive(item,null,field,message);
       el(result,'strong',message,'hp-warn');return;
     }
     if(match){
       const {names}=elements;
       if(match.comparison){
         const {own,other}=match.comparison;
         const label=h=>h.source+'（'+names[h.attack]+'）×'+fmt(h.multiplier,4);
         el(result,'p',label(own)+'　'+label(other)+'　→ 採用'+match.source,'hc-note');
       }
       el(result,'p',match.source+' · '+names[match.attack]+'攻擊 → '+names[match.defense]+'防禦 Lv.'+match.level+
         '　屬性 ×'+fmt(x.affinity,4)+(match.forgeBonus?'（原倍率 ×'+fmt(match.chart,4)+'，主手鍛造 +'+
           forgeLevel.value+' 增傷 '+fmt(match.forgeBonus,4)+'%'+
           (match.chart*(1+match.forgeBonus/100)>match.cap?'，已達上限':'')+'）':
           match.chart!==x.affinity?'（原倍率 ×'+fmt(match.chart,4)+'）':'')+
         (!x.affinity?' · 屬性免疫':!lane?' · 首領免疫':''),'hp-match');
     }
     showDamage(x,field);
     updateLive(item,x,field);
     if(item.setup?.enabled){
       const baseline=api.calculate(link,boss,{without:true});
       const raw=singleCast(baseline,opts);
       const change=(from,to)=>from>0?(to>from?'+':'')+fmt(100*(to/from-1),2)+'%':'待確認';
       if(raw)el(result,'p','同屬性、同目標，與未加裝備及卡片相比　一般 '+change(raw.normalHit,x.normalHit)+'　爆擊 '+change(raw.criticalHit,x.criticalHit),'ho-stat');
       el(result,'p','套用後爆率 '+fmt(v.odds.rate*100)+'% · 爆傷 ×'+fmt(v.odds.mult+v.odds.critOver,4)+' · 冷卻 '+fmt(v.before,4)+' 秒 · 詠唱 '+fmt(v.cast,4)+' 秒','hc-note');
     }
     const applied=t.applied.length?t.applied.join('、'):'尚無可套用的傷害天賦';
     el(result,'p','天賦 · '+applied+(t.dmg?'　同技傷害 +'+fmt(t.dmg*100)+'%':''),'hc-note');
     if(field)el(result,'p','法陣持續 '+fmt(x.duration)+' 秒，假設全程留在圈內，每滿 1 秒計 1 跳。首尾判定、易傷與追加傷害待確認。','hc-note');
     if(x.uncertain&&x.count===1)el(result,'p','假設這次攻擊命中目標。','hc-note');
     const details=el(result,'details');
     details.open=expanded;
     el(details,'summary','計算明細與 DPS');
     el(details,'p','單段基值 '+fmt(skill.value,6)+' × 同技增傷 '+fmt(v.pool,4)+' × 攻擊力倍率 '+fmt(v.power,4)+'，另套用職業、卡片及目標修正。','hc-note');
     el(details,'p','一般 ×'+fmt(v.odds.normal,4)+'　爆擊 ×'+fmt(v.odds.critical,4)+'。兩欄均含已啟用的溢出加成，爆擊欄另含爆率溢出。','hc-note');
     el(details,'a','爆擊、雙重、穿透與詠唱溢出的效果 →','myth-ref').href='./myths.html#myths/overflow';
     el(details,'p','職業 ×'+fmt(x.job,5)+'　技能 ×'+fmt(x.skill,5)+'　對王 ×'+fmt(x.boss,5)+'　職業線 ×'+fmt(x.classHit,5)+'　副本 ×'+fmt(x.lane,5)+'　不死系 ×'+x.target+'　屬性 ×'+fmt(x.affinity,4)+'　額外 ×'+fmt(opts.correction,5),'hc-note');
     el(details,'p','依有效爆擊率 '+fmt(Math.min(1,Math.max(0,v.odds.rate))*100)+'% 加權，平均每'+(field?'跳':'段')+' '+fmt(x.hit,3)+'，全中平均 '+fmt(x.full,3)+'。單次施放不含雙重施放。合計採未取整的平均倍率，不含逐擊約 ±10% 的隨機浮動。','hc-note');
     if(long)el(details,'p','含雙重施放的長期平均約 '+fmt(long.dps)+' DPS（每次 '+fmt(long.cast)+' ÷ 週期 '+fmt(long.cycle,4)+' 秒）。');
     if(t.omitted.length)el(details,'p','條件或換算待確認 · '+t.omitted.join('、'),'hc-note');
   }
   mode.onchange=()=>{updateMode();render()};
   stage.onchange=()=>{updateStage();render()};
   enemy.onchange=targetMode.onchange=()=>{updateDefense();render()};
   for(const input of [phase,active,weapon,forge,forgeSlot,converter,defense,level,scope])input.onchange=render;
   forgeLevel.onchange=render;
   cap.oninput=floor.oninput=render;
   correction.oninput=render;
   pick.onchange=()=>{choose();render()};
   bonus.oninput=shots.oninput=()=>{
     bySkill.set(current+'/'+pick.value,{bonus:bonus.value,shots:shots.value});
     render();
   };
   const targetFields={targetMode,mode,stage,enemy,phase,active,defense,level,forge,forgeSlot,forgeLevel,converter,scope,cap,floor,correction};
   function snapshot(){
     const target=Object.fromEntries(Object.entries(targetFields).map(([key,input])=>[key,input.value]));
     return {target,manualWeapon,byJob:Object.fromEntries(byJob),bySkill:Object.fromEntries(bySkill),
       expanded:result.querySelector('details')?.open??expanded,limits:limits.open,liveCollapsed:output.hidden};
   }
   function restore(saved){
     if(!saved||typeof saved!=='object')return;
     function numeric(input,value,fallback){
       if(typeof value!=='string'||!value.trim()||value.length>48)return fallback;
       const n=Number(value);
       return Number.isFinite(n)&&n>=Number(input.min)&&n<=Number(input.max)&&
         (Number(input.step)!==1||Number.isInteger(n))?String(n):fallback;
     }
     function select(input,value){
       if(typeof value!=='string'||!Array.from(input.children).some(o=>o.value===value))return false;
       input.value=value;return true;
     }
     byJob.clear();bySkill.clear();
     for(const {id} of api.jobs){
       const skill=saved.byJob?.[id];
       if(typeof skill==='string'&&api.canLink(id,skill))byJob.set(id,skill);
     }
     for(const [key,values] of Object.entries(saved.bySkill||{})){
       const [job,skill,extra]=key.split('/');
       if(extra!==undefined||!values||!api.canLink(job,skill))continue;
       const base=defaults(skill);
       bySkill.set(key,{bonus:numeric(bonus,values.bonus,base.bonus),shots:numeric(shots,values.shots,base.shots)});
     }
     // Force refresh() to select from the restored job's current options, even
     // when the shared stat form has already rendered the same default job.
     current=undefined;pending=null;
     const target=saved.target||{};
     select(targetMode,target.targetMode);
     const sameMode=select(mode,target.mode);
     updateMode();
     const sameStage=sameMode&&select(stage,target.stage);
     updateStage();
     const sameTarget=sameStage&&select(enemy,target.enemy);
     updateDefense();
     if(sameTarget)select(phase,target.phase);
     if(sameTarget||targetMode.value==='custom'){
       if(targetMode.value!=='custom')select(active,target.active);
       // Old snapshots may have blanks for bosses whose affinities are now known.
       const legacyBoss=targetMode.value==='boss'&&target.forgeLevel===undefined;
       if(!legacyBoss||target.defense)select(defense,target.defense);
       if(!legacyBoss||target.level)select(level,target.level);
     }
     if(select(weapon,saved.manualWeapon))manualWeapon=weapon.value;
     for(const key of ['forge','converter','scope'])select(targetFields[key],target[key]);
     if(!select(forgeSlot,target.forgeSlot))forgeSlot.value='main';
     if(!select(forgeLevel,target.forgeLevel))forgeLevel.value='0';

     for(const key of ['cap','floor','correction']){
       const input=targetFields[key];
       input.value=numeric(input,target[key],input.value);
     }
     limits.open=saved.limits===true;
     collapse(saved.liveCollapsed);
     expanded=saved.expanded===true;
     result.replaceChildren();
   }
   return {refresh,request,snapshot,restore,current:()=>scenario,observe:fn=>observers.add(fn)};
 }
 return {singleCast,predict,mount};
})();

if(typeof module==='object'&&module.exports)module.exports=HansProjection;
