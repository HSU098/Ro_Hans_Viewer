'use strict';
const HansProjection=(()=>{
 const undeadTargets=new Set(('ghostring osiris ancient_mummy wanderer dark_illusion dark_lord dullahan dark_priest necromancer maero_of_thanatos dolor_of_thanatos odium_of_thanatos despero_of_thanatos c4f_wanderer drake skeleton_general hyegun').split(' '));
 const holyHits=new Set(('soul_strike holy_light holy_cross grand_cross adoramus judex genesis_ray benedictio magnus_exorcismus').split(' '));
 const volatile=new Set(('thunderstorm arrow_rain flaming_petals meteor_storm storm_gust lord_of_vermilion heavens_drive adoramus swirling_petal severe_rainstorm arrow_storm genesis_ray varetyr_spear psychic_wave diamond_dust star_emperor_advent jack_frost ore_discovery kunai triple_action rapid_shower beast_strafing vulcan_arm triangle_shot arrow_vulcan finger_offensive huuma spear_boomerang shield_boomerang axe_boomerang kunai_splash round_trip').split(' '));
 function predict(item,{raid=false,lane=1,seconds=60,hits=null,correction=1,enemyId=''}={}){
   const {result:v,c,s,t,baseJob}=item;
   if(!t.learned||v?.gain==null||![lane,seconds,correction].every(Number.isFinite)||seconds<=0||lane<0||correction<0)return null;
   const factors=c.factors[s.id]||[1,1,1];
   const job=raid?c.raid:c.normal;
   const skill=factors[raid?1:0],boss=factors[2];
   const classHit=baseJob==='archer'?.85:s.area&&['swordsman','thief','merchant'].includes(baseJob)?1.4:1;
   const count=hits??v.count;
   if(!Number.isFinite(count)||count<=0)return null;
   const target=!raid&&undeadTargets.has(enemyId)&&holyHits.has(s.id)?2:1;
   const scale=job*skill*boss*classHit*lane*correction*target;
   const hit=s.value*v.perHit*scale/(1+v.odds.twice);
   const cast=hit*count*(1+v.odds.twice);
   const cycle=v.before+v.cast,dps=cast/cycle;
   const gain=(v.magnitude*v.frequency*(s.rankStep?(count+1)/count:1)-1)*100;
   return {job,skill,boss,classHit,target,count,hit,cast,cycle,dps,gain,damage:dps*seconds,lane,uncertain:volatile.has(s.id)};
 }
 function mount(root,api,change){
   const data=JSON.parse(document.getElementById('encounter-data').textContent);
   const el=(p,tag,text,cls)=>{
     const n=document.createElement(tag);
     if(cls)n.className=cls;
     if(text)n.textContent=text;
     p.append(n);return n;
   };
   const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:d}):'待確認';
   const opt=(a,id,name)=>a.append(new Option(name,id));
   const grid=el(root,'div',null,'hp-grid');
   function control(row,title,select=true,value=null){
     const label=el(row,'label',title);
     const input=el(label,select?'select':'input');
     input.setAttribute('aria-label',title);
     if(!select){
       input.type='number';input.min=0;input.max=1000000;input.step='any';input.inputMode='decimal';
       if(value!==null)input.value=String(value);
       input.oninput=change;
     }
     return input;
   }
   const mode=control(grid,'關卡模式'),stage=control(grid,'關卡或副本'),enemy=control(grid,'目標頭目');
   const phase=control(grid,'首領階段'),period=control(grid,'估算秒數',false,60);
   const correction=control(grid,'額外傷害倍率',false,1);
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
     phase.parentNode.hidden=choices.length<2;
   }
   function updateMode(){
     stage.replaceChildren();
     for(const x of data.stages.filter(x=>x.mode===mode.value))opt(stage,x.id,x.name);
     updateStage();
   }
   updateMode();
   mode.onchange=()=>{updateMode();change()};
   stage.onchange=()=>{updateStage();change()};
   enemy.onchange=phase.onchange=change;
   const details=el(root,'details',null,'hp-advanced');
   el(details,'summary','命中段數與副本修正');
   const settings=el(details,'div',null,'hc-fields');
   const hits=['A','B'].map(letter=>control(settings,letter+' 每次實中段數',false));
   el(details,'p','留空時假設全中，環射與折返預設僅中一次。可填實測平均段數，已含天賦。調整後只影響下方預估。額外倍率預設 1，可自行計入已知的承傷、屬性或模式修正。','hc-note');
   const description=el(root,'p',null,'hc-note');
   const total=el(root,'div',null,'hp-summary');total.setAttribute('aria-live','polite');
   const output=el(root,'div',null,'hp-lines');
   const note=el(root,'p',null,'hc-note');
   const previous=[];
   function render(links){
     const s=which(),boss=data.bosses.find(x=>x.id===enemy.value),raid=s.mode==='遠征副本';
     const seconds=period.valueAsNumber;
     const current=links.map(link=>link&&api.calculate(link,true));
     const seen=new Set();
     const valid=period.validity.valid&&correction.validity.valid&&seconds>0&&correction.value!=='';
     const reason=[];
     const list=current.map((item,i)=>{
       const id=item?.s.id;
       if(id!==previous[i])hits[i].value='';
       previous[i]=id;hits[i].disabled=!id;
       if(!id){hits[i].placeholder='未選技能';return null}
       hits[i].placeholder='預設 '+(item.result?.count||'待確認');
       if(seen.has(id)){reason[i]='與另一欄重複，未計入';return null}
       seen.add(id);
       if(!item.t.learned){reason[i]='尚未點技能，請先到天賦樹學習';return null}
       if(!valid||!hits[i].validity.valid||hits[i].value!==''&&hits[i].valueAsNumber<=0){reason[i]='請檢查秒數、段數與額外倍率';return null}
       const lane=raid?HansRaid.factor(s.id,phase.value,id,item.c.id):1;
       return predict(item,{raid,lane,seconds,hits:hits[i].value===''?null:hits[i].valueAsNumber,correction:correction.valueAsNumber,enemyId:enemy.value});
     });
     const available=list.filter(Boolean),sum=available.reduce((n,x)=>n+x.dps,0);
     const stages=HansRaid.phases(s.id);
     description.textContent=boss.name+' · '+boss.type+(boss.race?' · '+boss.race+'系':'')+(boss.element?' · '+boss.element+'屬性':'')+' · '+(raid?stages.find(a=>a.id===phase.value)?.name:'一般模式係數')+'。'+api.statSource();
     total.replaceChildren();output.replaceChildren();
     const metric=(name,val)=>{
       const cell=el(total,'div');el(cell,'small',name);el(cell,'strong',val);
     };
     metric('已計入 '+available.length+' 招 · 預估 DPS',available.length?fmt(sum):'待確認');
     metric(fmt(seconds)+' 秒 · 預估直擊總傷',available.length?fmt(sum*seconds):'待確認');
     for(const [i,x] of current.entries()){
       if(!x)continue;
       const row=el(output,'article'),v=list[i];
       el(row,'b','AB'[i]+'　'+x.c.name+'・'+x.s.name);
       const go=el(row,'a',x.t.learned?'調整技能與選牌 →':'前往學習 →');
       go.href=x.t.learned?'#skill-'+x.s.id:'#talents';
       go.onclick=event=>{
         if(!x.t.learned){event.preventDefault();window.HansTalents.focus(x.c.id,x.s.id)}
         else api.edit(x.link,i);
       };
       el(row,'p',api.summaryOf(x),'hc-note');
       if(!v){el(row,'strong',reason[i]||'此招直接輸出待確認，未列入合計');continue}
       el(row,'strong',fmt(v.dps)+' DPS　·　'+(sum?fmt(v.dps*100/sum)+'%':'占比待確認'));
       el(row,'div','每擊 '+fmt(v.hit)+' × '+fmt(v.count)+' 段　·　含雙重每次 '+fmt(v.cast));
       el(row,'div','週期 '+fmt(v.cycle,4)+' 秒　·　'+fmt(seconds)+' 秒 '+fmt(v.damage));
       const p=x.link.params||{};
       const card=['普通','優良','稀有','史詩'][p.rarity||0]+(p.aspect?'急速':'傷害')+'牌';
       el(row,'div',card+'後 '+fmt(v.dps*(1+v.gain/100))+' DPS　·　整體 '+(sum?'+'+fmt(v.gain*v.dps/sum)+'%':'待確認'));
       const more=el(row,'details');el(more,'summary','倍率與機率明細');
       el(more,'p','職業 ×'+fmt(v.job,5)+'　技能 ×'+fmt(v.skill,5)+'　對王 ×'+fmt(v.boss,5)+'　職業線 ×'+fmt(v.classHit,5)+'　副本 ×'+fmt(v.lane,5)+'　不死系 ×'+v.target+'　額外 ×'+fmt(correction.valueAsNumber,5),'hc-note');
       el(more,'p',api.oddsText(x.s,x.result),'hc-note');
       if(x.t.applied.length)el(more,'p','加成來源 · '+x.t.applied.join('、'),'hc-note');
       if(x.t.omitted.length)el(more,'p','條件或換算待確認 · '+x.t.omitted.join('、'),'hc-note');
       if(v.uncertain)el(row,'small','落點、彈道或折返的實中段數待確認，可在上方調整。');
     }
     note.textContent='僅估所選技能對存活單一頭目的長期平均，未含普攻、持續傷害、爆發時序、傷害上限及其他來源。實際階段、元素克制、特殊觸發與伺服器修正待確認。';
   }
   return {render};
 }
 return {predict,mount};
})();
if(typeof module==='object'&&module.exports)module.exports=HansProjection;
