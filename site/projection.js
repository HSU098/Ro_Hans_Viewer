'use strict';
const HansProjection=(()=>{
 const undeadTargets=new Set(('ghostring osiris ancient_mummy wanderer dark_illusion dark_lord dullahan dark_priest necromancer maero_of_thanatos dolor_of_thanatos odium_of_thanatos despero_of_thanatos c4f_wanderer drake skeleton_general hyegun').split(' '));
 const holyHits=new Set(('soul_strike holy_light holy_cross grand_cross adoramus judex genesis_ray benedictio magnus_exorcismus').split(' '));
 const volatile=new Set(('thunderstorm arrow_rain flaming_petals meteor_storm storm_gust lord_of_vermilion heavens_drive adoramus swirling_petal severe_rainstorm arrow_storm genesis_ray varetyr_spear psychic_wave diamond_dust star_emperor_advent jack_frost ore_discovery kunai triple_action rapid_shower beast_strafing vulcan_arm triangle_shot arrow_vulcan finger_offensive huuma spear_boomerang shield_boomerang axe_boomerang kunai_splash round_trip').split(' '));
 // A second cast contributes to long-run DPS, never to one hit of the first cast.
 function singleCast(item,{boss=true,raid=false,lane=1,correction=1,enemyId=''}={}){
   const {result:v,c,s,t,baseJob}=item;
   if(!t.learned||v?.gain==null||![lane,correction].every(Number.isFinite)||lane<0||correction<0)return null;
   const factors=c.factors[s.id]||[1,1,1];
   const job=raid?c.raid:c.normal,skill=factors[raid?1:0],bossFactor=boss?factors[2]:1;
   const classHit=baseJob==='archer'?.85:boss&&s.area&&['swordsman','thief','merchant'].includes(baseJob)?1.4:1;
   const field=s.id==='signum_crucis';
   const duration=field?6*(1+(t.fieldDuration||0)):null;
   // Assume one tick per completed second. Do not count a fractional or free opening tick.
   const count=field?Math.floor(duration+1e-9):v.count;
   if(!Number.isFinite(count)||count<=0)return null;
   const target=boss&&!raid&&undeadTargets.has(enemyId)?(field?3:holyHits.has(s.id)?2:1):1;
   const scale=job*skill*bossFactor*classHit*lane*correction*target;
   const hit=s.value*v.perHit*scale/(1+v.odds.twice);
   if(!Number.isFinite(hit)||hit<0)return null;
   return {job,skill,boss:bossFactor,classHit,target,count,hit,full:hit*count,lane,duration,uncertain:volatile.has(s.id)};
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
 function mount(root,api){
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
   const result=el(root,'div',null,'hp-strike');
   result.setAttribute('aria-live','polite');
   const settings=el(root,'div',null,'hp-settings');
   const grid=el(settings,'div',null,'hp-grid');
   const mode=control(grid,'關卡模式'),stage=control(grid,'關卡或副本'),enemy=control(grid,'目標頭目');
   const phase=control(grid,'首領階段'),correction=control(grid,'額外傷害倍率',false,1);
   const more=el(settings,'p',null,'hc-note');
   const which=()=>data.stages.find(x=>x.id===stage.value);
   for(const type of new Set(data.stages.map(x=>x.mode)))opt(mode,type,type);
   mode.value='遠征副本';
   function updateStage(){
     const s=which();
     enemy.replaceChildren();
     for(const id of s.bosses)opt(enemy,id,data.bosses.find(x=>x.id===id)?.name||'待確認');
     enemy.value=s.bosses.at(-1);
     const choices=HansRaid.phases(s.id);
     phase.replaceChildren();
     for(const x of choices)opt(phase,x.id,x.name);
     phase.parentElement.hidden=choices.length<2;
   }
   function updateMode(){
     stage.replaceChildren();
     for(const x of data.stages.filter(x=>x.mode===mode.value))opt(stage,x.id,x.name);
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
   function render(){
     if(!selected())return;
     const s=which(),boss=targetMode.value==='boss',raid=boss&&s.mode==='遠征副本';
     const target=data.bosses.find(x=>x.id===enemy.value);
     settings.hidden=!boss;
     more.textContent=target.name+' · '+target.type+' · '+(target.race||'種族待確認')+'　額外倍率預設 1，可納入已知的承傷或屬性修正。';
     const skill=selected().s,field=skill.id==='signum_crucis';
     const params={bonus:bonus.valueAsNumber,fieldEstimate:field};
     if(skill.rankStep)params.shots=shots.valueAsNumber;
     const link={jobId:current,skillId:skill.id,params};
     const item=api.calculate(link,boss);
     const {t,result:v}=item;
     const lane=raid?HansRaid.factor(s.id,phase.value,skill.id,current):1;
     const opts={boss,raid,lane,correction:boss?correction.valueAsNumber:1,enemyId:enemy.value};
     const valid=bonus.validity.valid&&(!skill.rankStep||shots.validity.valid)&&(!boss||correction.validity.valid);
     const x=valid?singleCast(item,opts):null;
     result.replaceChildren();
     const heading=el(result,'div',null,'hp-strike-head');
     heading.append(window.HansTalents.skillIcon(skill.id,32));
     el(heading,'b',skill.name);
     el(heading,'small',skill.stat+' · '+(boss?target.name:'一般單體'));
     const edit=el(heading,'a',t.learned?'查看天賦 →':'前往學習 →');
     edit.href='#talents';
     edit.onclick=event=>{event.preventDefault();window.HansTalents.focus(current,skill.id)};
     if(!x){
       const message=!t.learned?'尚未學習這招，請先到天賦樹配點。':
         !valid||!v?'請檢查面板數值、同技增傷和發數，欄位不可留空。':
         t.blocked||(!item.enabled?'此招的單段傷害公式待確認。':lane==null?'此目標的技能倍率待確認。':'單段傷害待確認。');
       el(result,'strong',message,'hp-warn');return;
     }
     const unit=field?'跳':'段';
     const label=el(result,'div',null,'hp-number');
     el(label,'span','每'+unit+'期望傷害');el(label,'strong',fmt(x.hit,3));
     const formula='一次施放全數命中 · '+fmt(x.hit,3)+' × '+x.count+' '+unit+' ≈ '+fmt(x.full,3);
     el(result,'p',x.count===1?'單段技能，命中一次即為本次傷害。':formula,'hp-full');
     const applied=t.applied.length?t.applied.join('、'):'尚無可套用的傷害天賦';
     el(result,'p','天賦 · '+applied+(t.dmg?'　同技傷害 +'+fmt(t.dmg*100)+'%':''),'hc-note');
     if(field)el(result,'p','法陣持續 '+fmt(x.duration)+' 秒，假設全程留在圈內，每滿 1 秒計 1 跳。首尾判定、易傷與追加傷害待確認。','hc-note');
     if(x.uncertain)el(result,'p','按同一目標承受全部可命中的落點、投射物或往返段數估算。','hc-note');
     const details=el(result,'details');
     el(details,'summary','計算明細與 DPS');
     const long=predict(item,opts);
     el(details,'p','單段基值 '+fmt(skill.value,6)+' × 同技增傷 '+fmt(v.pool,4)+' × 攻擊力倍率 '+fmt(v.power,4)+' × 暴擊與溢出期望 '+fmt(v.odds.hit,4)+'，另套用職業、卡片及目標修正。','hc-note');
     el(details,'p','職業 ×'+fmt(x.job,5)+'　技能 ×'+fmt(x.skill,5)+'　對王 ×'+fmt(x.boss,5)+'　職業線 ×'+fmt(x.classHit,5)+'　副本 ×'+fmt(x.lane,5)+'　不死系 ×'+x.target+'　額外 ×'+fmt(opts.correction,5),'hc-note');
     el(details,'p','單次傷害已按暴擊率取期望，未含雙重施放。每段及合計皆使用未取整數值計算。','hc-note');
     if(long)el(details,'p','含雙重施放的長期平均約 '+fmt(long.dps)+' DPS（每次 '+fmt(long.cast)+' ÷ 週期 '+fmt(long.cycle,4)+' 秒）。');
     if(t.omitted.length)el(details,'p','條件或換算待確認 · '+t.omitted.join('、'),'hc-note');
   }
   mode.onchange=()=>{updateMode();render()};
   stage.onchange=()=>{updateStage();render()};
   enemy.onchange=phase.onchange=targetMode.onchange=render;
   correction.oninput=render;
   pick.onchange=()=>{choose();render()};
   bonus.oninput=shots.oninput=()=>{
     bySkill.set(current+'/'+pick.value,{bonus:bonus.value,shots:shots.value});
     render();
   };
   return {refresh,request};
 }
 return {singleCast,predict,mount};
})();

if(typeof module==='object'&&module.exports)module.exports=HansProjection;
