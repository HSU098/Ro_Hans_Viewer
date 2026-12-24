'use strict';
const HansProjection=(()=>{
 const undeadTargets=new Set(('ghostring osiris ancient_mummy wanderer dark_illusion dark_lord dullahan dark_priest necromancer maero_of_thanatos dolor_of_thanatos odium_of_thanatos despero_of_thanatos c4f_wanderer drake skeleton_general hyegun').split(' '));
 const holyHits=new Set(('soul_strike holy_light holy_cross grand_cross adoramus judex genesis_ray benedictio magnus_exorcismus heal ruwach sanctuary epiclesis oratio highness_heal').split(' '));
 const volatile=new Set(('thunderstorm arrow_rain flaming_petals meteor_storm storm_gust lord_of_vermilion heavens_drive adoramus swirling_petal severe_rainstorm arrow_storm genesis_ray varetyr_spear psychic_wave diamond_dust star_emperor_advent jack_frost ore_discovery kunai triple_action rapid_shower beast_strafing vulcan_arm triangle_shot arrow_vulcan finger_offensive huuma spear_boomerang shield_boomerang axe_boomerang kunai_splash round_trip').split(' '));
 // A second cast contributes to long-run DPS, never to one hit of the first cast.
 function singleCast(item,{boss=true,raid=false,lane=1,affinity=1,correction=1,enemyId='',spin=0}={}){
   const {result:v,c,s,t,baseJob}=item;
   if(!t.learned||v?.basePerHit==null||![lane,affinity,correction].every(n=>Number.isFinite(n)&&n>=0))return null;
   const factors=c.factors[s.id]||(s.id==='atk_rod'&&c.id==='soul_reaper'?[1.66,1.19,1]:[1,1,1]);
   const job=raid?c.raid:c.normal,skill=factors[raid?1:0],bossFactor=boss?factors[2]:1;
   const classHit=baseJob==='archer'?.85:boss&&s.area&&['swordsman','thief','merchant'].includes(baseJob)?1.4:1;
   const field=s.id==='signum_crucis';
   const duration=field?6*(1+(t.fieldDuration||0)):null;
   // Assume one tick per completed second. Do not count a fractional or free opening tick.
   const count=field?Math.floor(duration+1e-9):v.count;
   if(!Number.isFinite(count)||count<=0)return null;
   const target=boss&&!raid&&undeadTargets.has(enemyId)?(field?3:holyHits.has(s.id)?2:1):1;
   const scale=job*skill*bossFactor*classHit*lane*correction*target*affinity;
   if(s.id==='cross_ripper_slasher'&&(!Number.isInteger(spin)||spin<0||spin>5))return null;
   const base=s.value*v.basePerHit*scale*(s.id==='cross_ripper_slasher'?1+spin*.12:1);
   const normalHit=base*v.odds.normal,criticalHit=base*v.odds.critical,hit=base*v.odds.hit;
   const hitsWeight=v.pattern?.weights?.reduce((a,b)=>a+b,0)??(s.id==='dark_claw'?1+(count-1)*1.2:count);
   const boost=v.jobBoost??item.stat?.jobBoost;
   const totalWeight=hitsWeight*(1+(boost?.followUp||0)+(boost?.vortex||0))+(s.id==='warg_strike'&&count>=2?boost?.biteScale||0:0);
   const normalFull=normalHit*totalWeight,criticalFull=criticalHit*totalWeight;
   if(![normalFull,criticalFull,hit*count].every(n=>Number.isFinite(n)&&n>=0))return null;
   return {job,skill,boss:bossFactor,classHit,target,count,normalHit,criticalHit,normalFull,criticalFull,
     hit,full:hit*totalWeight,lane,affinity,duration,uncertain:volatile.has(s.id)};
 }
 function predict(item,settings={}){
   const {seconds=60}=settings;
   // The next Ripper consumes the counters. Never repeat that bonus every cycle.
   const x=singleCast(item,{...settings,spin:0}),v=item.result;
   if(!x||!Number.isFinite(seconds)||seconds<=0)return null;
   if(v.pattern?.counter&&!item.stat?.incoming)return null;
   const cycle=v.cycle??(v.before+v.cast);
   if(!Number.isFinite(cycle)||cycle<=0)return null;
   const cast=x.full*(1+v.odds.twice),dps=cast/cycle;
   return {...x,cast,cycle,dps,gain:v.gain,damage:dps*seconds};
 }
 const blades=['rolling_cutter','cross_ripper_slasher'];
 // These two melee area attacks share the weapon element, target and raid lane.
 // Keep separate cooldowns, talent modifiers, critical rates and double rolls.
 function forecast(item,opts,partner,api,context){
   const basic=predict(item,opts);
   const index=blades.indexOf(item.s.id);
   if(!basic||index<0||item.c.id!=='guillotine_cross')return basic;
   const engine=typeof module==='object'&&module.exports?require('./combat.js'):HansBattle;
   function profile(it){
     const hit=singleCast(it,{...opts,spin:0}),v=it.result;
     return hit&&{cd:v.before,count:hit.count,normal:hit.normalHit,critical:hit.criticalHit,
       crit:Math.max(0,Math.min(1,v.odds.rate)),repeat:v.odds.twice,mark:it.t.mark||0,bleed:it.t.bleed||0};
   }
   const pair=[null,null];
   pair[index]=profile(item);
   if(partner){
     const other=api.calculate(partner,opts.boss,{...context,talent:undefined});
     pair[1-index]=profile(other);
     if(!pair[1-index])return null;
   }
   const plan=engine.bladePlan(...pair);
   if(!plan)return null;
   const average=engine.bladeAverage(plan);
   return {...basic,blades:plan,average,dps:average.dps,damage:average.dps*(opts.seconds??60)};
 }
 // Isolated illustration. Never feed these hypothetical later hits to the
 // sustained projection, equipment comparison or card hit stream.
 function judexPreview(x,timed){
   if(timed?.requires!=='lauda_ramus'||!timed.boosted||!x?.hit)return null;
   return {later:timed.boosted,normalLater:x.normalHit*timed.multiple,criticalLater:x.criticalHit*timed.multiple,
     normalFull:x.normalFull+x.normalHit*timed.extra,criticalFull:x.criticalFull+x.criticalHit*timed.extra};
 }
 // HANS V0.33.2 atk_rod. A weapon projectile uses its own skill profile,
 // attack element and raid lane, not the selected spell's bonuses.
 const rod={id:'atk_rod',type:'projectile',stat:'魔法',element:'neutral',area:false,
   model:true,cast:0,cd:.85,value:12};
 function staffAttack(s,t,model,raid,elements){
   if(t.infused)return null;
   const {item,opts,matchInput}=s;
   const stat={...item.stat,expedition:null,jobBoost:null,bonus:0,shots:1,loadoutCooldown:1};
   const result=model.simulate(rod,stat,t);
   if(!result)return null;
   const match=matchInput?model.elementHit(elements,rod,matchInput):null;
   if(matchInput&&!match)return null;
   const lane=opts.raid?raid.factor(s.context.stageId,s.phase,rod.id,item.c.id,
     match&&{element:match.attack,cap:match.cap}):1;
   const x=singleCast({...item,t,s:rod,result},{...opts,lane,affinity:match?.multiplier??1});
   if(!x)return null;
   return {damage:x.normalHit,critical:x.criticalHit,crit:Math.min(1,Math.max(0,result.odds.rate)),
     repeat:result.odds.twice,interval:result.before*1000};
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
   const conditions={};
   function condition(key,label,options,initial){
     const input=conditions[key]=control(selection,label);
     for(const [value,name] of options)opt(input,String(value),name);
     input.value=String(initial);input.onchange=()=>render();
   }
   const pct=Array.from({length:11},(_,i)=>[i*10,i*10+'%']);
   condition('hpRatio','龍息 · 目前 HP 比例',pct,100);
   condition('distance','衝鋒距離占基礎射程',pct,0);
   condition('souls','靈魂爆炸 · 每輪消耗',pct.map((_,i)=>[i,i+' 個靈魂']),0);
   condition('incoming','反擊 · 每隔多久受擊',[[0,'未設定'],...[.5,1,2,3,5,10].map(t=>[t,t+' 秒'])],0);
   condition('magazine','往返射擊 · 彈匣',[[0,'未滿 6 彈'],[1,'假設每次滿 6 彈']],0);
   condition('marked','龍尾 · 目標標記',[[0,'依組合判斷'],[1,'假設已標記']],0);
   shots.min=1;shots.step=1;shots.parentElement.hidden=true;
   const targetMode=control(selection,'輸出目標');
   opt(targetMode,'normal','一般單體（第一至五章）');opt(targetMode,'boss','指定頭目');
   opt(targetMode,'custom','自訂屬性單體（無際）');
   opt(targetMode,'elite','自訂菁英（無際）');
   opt(targetMode,'training','修煉場 · 大型天使波利');
   const manualTarget=()=>['custom','elite'].includes(targetMode.value);
   const dungeons=api.dungeonsOnly;
   if(dungeons){
     targetMode.value='boss';
     for(const m of HansGear.modes.filter(m=>m.limited))opt(targetMode,m.id,m.name);
     selection.className='hp-target';
     // The six slots own skill selection. Keep the internal choice separate from the target.
     for(const input of [pick,bonus,shots])input.parentElement.remove();
   }
   let expanded=false,judexOpen=false;
   const expedition=el(root,'section',null,'hp-expedition');
   const top=el(expedition,'div',null,'hp-pick-head');
   const pickTitle=el(top,'strong','遠征選牌');
   const policy=el(top,'select');
   policy.setAttribute('aria-label','遠征選牌套用範圍');
   opt(policy,'auto','限遠征副本');opt(policy,'all','一般關卡與副本');opt(policy,'off','暫停套用');
   const clearPick=el(top,'button','重設本招');
   clearPick.type='button';
   const levelBox=el(expedition,'div',null,'hp-deal');
   const dealBar=el(levelBox,'div',null,'hp-deal-bar');
   const runLevel=control(dealBar,'遠征等級',false,1);
   runLevel.min=1;runLevel.max=10000;runLevel.step=1;runLevel.inputMode='numeric';
   const method=control(dealBar,'選牌方式');
   opt(method,'manual','手動選牌');opt(method,'auto','等級分配');
   const levelUp=el(dealBar,'button','升級 +1');levelUp.type='button';
   levelUp.setAttribute('aria-label','升級 +1');
   const shuffle=el(dealBar,'button','隨機選強化');shuffle.type='button';
   shuffle.setAttribute('aria-label','隨機選強化');
   const notice=el(levelBox,'small',null,'hc-status');
   const dealSummary=el(levelBox,'strong',null,'hp-pick-summary');
   dealSummary.setAttribute('aria-live','polite');
   const dealList=el(levelBox,'div',null,'hp-deal-list');
   const help=el(levelBox,'small',null,'hc-note');
   const plans=new Map(),dealFields=[];
   const newPlan=()=>({level:1,auto:false,applied:null,banned:[],minimum:{},seed:Math.floor(Math.random()*4294967296)});
   let getRoster=()=>null,deal=null,dealJob='',rowKey='',draftIds=[],draftSlots={};
   const draws=new WeakMap();
   function selectionOf(plan){
     return {...draftSlots,ids:[...draftIds],level:plan.level,banned:draftIds.filter(id=>plan.banned.includes(id)),
       minimum:Object.fromEntries(draftIds.map(id=>[id,plan.minimum[id]||1]))};
   }
   function planFor(job){
     if(!plans.has(job))plans.set(job,newPlan());
     return plans.get(job);
   }
   function changePlan(edit){
     const plan=planFor(current);
     edit(plan);render();window.HansApp?.remember?.();
   }
   runLevel.onchange=()=>changePlan(plan=>{
     plan.level=Math.min(10000,Math.max(1,Math.floor(+runLevel.value||1)));
   });
   method.onchange=()=>changePlan(plan=>{plan.auto=method.value==='auto'});
   levelUp.onclick=()=>changePlan(plan=>{
     plan.level=Math.min(10000,plan.level+1);
     plan.applied=selectionOf(plan);
     plan.auto=true;
   });
   shuffle.onclick=()=>changePlan(plan=>{
     plan.seed=(plan.seed+2654435769)>>>0;
     plan.applied=selectionOf(plan);
     plan.auto=true;
   });
   function quantityStatus(rule,value){
     if(!rule.cap)return '';
     const n=Math.min(+value,rule.cap);
     return ' · '+rule.unit.replace(/^次/,'')+' +'+n+'/'+rule.cap+
       (n>=rule.cap?'（已滿，不再抽數量牌）':'（還可加 '+(rule.cap-n)+'）');
   }
   function prepareDeal(skill,active){
     const plan=planFor(current);
     const other=blades.find(id=>id!==skill.id);
     const pair=current==='guillotine_cross'&&blades.includes(skill.id)&&rotation.value==='auto'&&
       blades.every(id=>choices.some(c=>c.s.id===id&&c.t.learned));
     const saved=getRoster(current);
     const {ids,fixed}=HansModel.expeditionRoster(choices,saved??[skill.id,pair?other:''],active,!saved&&dungeons);
     const chosen=ids.filter(Boolean).map(id=>choices.find(c=>c.s.id===id));
     const eligible=chosen.filter(c=>c?.t.learned&&!c.t.blocked&&HansModel.direct(c.s)).map(c=>c.s);
     dealJob=current;
     draftIds=eligible.map(s=>s.id);
     draftSlots={selected:chosen.length,opening:fixed.length};
     const result=HansModel.dealExpedition(eligible,current,{...plan,...draftSlots},true);
     if(active){
       runLevel.min=result.start;
       plan.level=result.level;
     }
     // Migrate the previous automatic mode once, keeping its original seed.
     if(active&&plan.auto&&plan.applied===undefined&&draftIds.length)plan.applied=selectionOf(plan);
     const applied=plan.applied;
     deal=null;
     if(active&&plan.auto&&applied){
       if(!draws.has(applied)){
         const skills=applied.ids.map(id=>api.skills?.find(s=>s.id===id)??choices.find(c=>c.s.id===id)?.s);
         draws.set(applied,HansModel.dealExpedition(skills,current,{...applied,seed:plan.seed}));
       }
       deal=draws.get(applied);
     }
     levelBox.hidden=!active;
     if(!active)return;
     runLevel.value=String(plan.level);
     method.value=plan.auto?'auto':'manual';
     shuffle.disabled=!eligible.length;
     levelUp.disabled=!eligible.length||plan.level>=10000;
     levelUp.title='升到 '+(plan.level+1)+' 等，依照目前設定追加一次強化';
     const pending=!applied||plan.level!==applied.level||draftSlots.selected!==(applied.selected??applied.ids.length)||
       draftSlots.opening!==(applied.opening??0)||draftIds.length!==applied.ids.length||
       draftIds.some((id,i)=>id!==applied.ids[i]||plan.banned.includes(id)!==applied.banned.includes(id)||
         (plan.minimum[id]||1)!==(applied.minimum[id]||1));
     notice.textContent=!eligible.length?'請先選擇已學會的輸出技能。':
       !deal?'目前使用手動選牌。按「升級 +1」升一等，或「隨機選強化」套用指定等級。':
       pending?'設定尚未套用，目前沿用上次 '+deal.level+' 等抽牌結果。':
       '已套用 '+deal.level+' 等。'+(deal.last?'最後強化 · '+eligible.find(s=>s.id===deal.last)?.name:'尚未強化。');
     const clipped=result.rows.some(r=>r.fixed<r.minimum-1);
     dealSummary.textContent=(fixed.length?'開場固定 · '+chosen.slice(0,fixed.length).map(c=>c.s.name+'（'+c.t.openingTalent+'）').join('、')+'。':'')+
       draftSlots.selected+' 招 · '+result.start+' 等取得完畢 · '+(pending||!deal?'預計 ':'共 ')+result.budget+' 點 · 指定 '+result.reserved+' · 隨機 '+result.random+' · 剩餘 '+result.left;
     help.textContent=(result.left?'沒有可分配的技能，剩餘點數保留。':'')+
       (clipped?'點數不足，依技能欄順序優先分配保底。':'')+
       (eligible.length<chosen.length?'未學習或尚無直擊模型的技能不分點。':'')+
       '試算假設 · 開場先有技能，之後每學一招用一級，不含轉生及裝備額外選牌。取得完畢後每升一級強化一次。先補保底等級，再由未放逐技能等機率分配。放逐固定 1 等，仍會施放。只抽傷害、急速與可用數量牌，實際牌池與機率待確認。';
     const key=JSON.stringify([current,eligible.map(s=>s.id)]);
     if(key!==rowKey){
       rowKey=key;dealList.replaceChildren();dealFields.length=0;
       for(const skill of eligible){
         const row=el(dealList,'div',null,'hp-deal-row');
         const name=el(row,'span',skill.name);
         const badge=el(name,'b');
         const min=control(row,'保底',false,1);
         min.setAttribute('aria-label',skill.name+'保底等級');
         min.min=1;min.max=10000;min.step=1;min.inputMode='numeric';
         min.onchange=()=>changePlan(p=>{p.minimum[skill.id]=Math.min(10000,Math.max(1,Math.floor(+min.value||1)))});
         const ban=el(row,'label'),check=el(ban,'input');check.type='checkbox';
         check.setAttribute('aria-label','放逐'+skill.name);el(ban,'span','放逐');
         check.onchange=()=>changePlan(p=>{
           p.banned=p.banned.filter(id=>id!==skill.id);
           if(check.checked)p.banned.push(skill.id);
         });
         dealFields.push({min,check,badge,detail:el(row,'small')});
       }
     }
     result.rows.forEach((r,i)=>{
       const {min,check,badge,detail}=dealFields[i];
       check.checked=r.banned;min.disabled=r.banned;
       min.value=String(r.minimum);
       const previous=deal?.rows.find(row=>row.id===r.id);
       const values=deal?(previous||defaults(r.id)):bySkill.get(current+'/'+r.id)||defaults(r.id);
       badge.textContent=deal?' Lv.'+values.rank:'';
       detail.textContent=previous?.banned?'固定 1 等 · 不抽牌':
         '傷害 +'+fmt(+values.damage)+'%'+(r.rule.novice?'':' · 急速 +'+fmt(+values.haste)+'%')+
         quantityStatus(r.rule,values.amount)+(r.rule.rankStep?' · +'+(+values.rank-1)+' 發':'');
     });
   }
   const fields=el(expedition,'div',null,'hp-pick-fields');
   const quantity=control(fields,'數量牌加成');
   const rank=control(fields,'有效階級',false,1);
   rank.min=1;rank.step=1;
   const damage=control(fields,'選牌傷害 %',false,0);
   const haste=control(fields,'選牌急速 %',false,0);
   const addPick=control(fields,'追加一張牌');
   const pickSummary=el(expedition,'strong',null,'hp-pick-summary');
   pickSummary.setAttribute('aria-live','polite');
   const pickNote=el(expedition,'small',null,'hc-note');
   const initialShots=id=>id==='soul_strike'?3:1;
   function loadPicks(s,values){
     const rule=HansModel.expedition(s,current,values.amount);
     quantity.replaceChildren();
     for(let n=0;n<=rule.cap;n++)opt(quantity,String(n),'+'+n+' '+rule.unit+(n===rule.cap?'（選滿）':''));
     quantity.value=String(Math.min(rule.qty,rule.cap));
     quantity.parentElement.hidden=!rule.cap;
     rank.parentElement.hidden=!rule.rankStep;
     rank.value=values.rank;
     damage.value=values.damage;haste.value=values.haste;
     haste.parentElement.hidden=rule.novice;
     loadCardChoices(rule);
   }
   function loadCardChoices(rule){
     addPick.replaceChildren();opt(addPick,'','選擇強化牌');
     const one=HansModel.quantityGain(rule,quantity.value);
     const epic=HansModel.quantityGain(rule,quantity.value,3);
     if(one)opt(addPick,'count/0','數量 +1 '+rule.unit);
     if(epic>one)opt(addPick,'count/3','史詩數量 +2 '+rule.unit);
     HansModel.cards.forEach((row,i)=>{
       if(i&&rule.novice)return;
       row.forEach((value,j)=>opt(addPick,i+'/'+j,['普通','優良','稀有','史詩'][j]+(i?' 急速':' 傷害')+' +'+value+'%'));
     });
   }
   function usePicks(raid,limited){
     return !limited&&targetMode.value!=='training'&&(policy.value==='all'||policy.value==='auto'&&raid);
   }
   function parameters(skill,active,jobId=current){
     const id=skill.id,manual=bySkill.get(jobId+'/'+id)||defaults(id);
     const values=active&&deal&&jobId===dealJob?(deal.rows.find(r=>r.id===id)||defaults(id)):manual;
     const params={bonus:dungeons?0:Number(manual.bonus),fieldEstimate:id==='signum_crucis'};
     if(skill.rankStep)params.shots=dungeons?initialShots(id):Number(manual.shots);
     if(active&&HansModel.direct(skill)){
       const rule=HansModel.expedition(skill,jobId,values.amount);
       params.expedition={job:jobId,amount:Math.min(rule.cap,rule.qty),damage:Number(values.damage),haste:Number(values.haste)};
       if(skill.rankStep)params.shots=initialShots(id)+(rule.rankStep?Number(values.rank)-1:0);
     }
     return params;
   }
   function showPicks(item,active,limited,valid){
     const {s,t,result:v,stat}=item;
     expedition.hidden=limited||targetMode.value==='training';
     shots.parentElement.hidden=!s.rankStep||active;
     pickTitle.textContent='遠征選牌 · '+s.name;
     fields.hidden=clearPick.hidden=!active||!HansModel.direct(s);
     pickSummary.hidden=fields.hidden;
     if(deal){
       fields.hidden=clearPick.hidden=true;
       pickSummary.hidden=true;pickNote.textContent='';
       if(deal.rows.some(r=>r.id===s.id)&&v&&valid){
         pickSummary.hidden=false;
         pickSummary.textContent=s.name+' · 每輪 '+(s.id==='signum_crucis'?Math.floor(6*(1+(t.fieldDuration||0))+1e-9):v.count)+' 段 · 冷卻 '+fmt(v.before,3)+' 秒';
       }
       return;
     }
     if(fields.hidden){
       pickNote.textContent=!active?(policy.value==='off'?'選牌已暫停，保留各招設定。':'目前未套用。切至遠征副本，或選擇「一般關卡與副本」。'):'此招的選牌效果待確認，未計入額外直擊。';
       return;
     }
     const rule=HansModel.expedition(s,current,quantity.value);
     const {expedition:unused,shots:currentShots,...unpicked}=stat;
     const before=HansModel.simulate(s,unpicked,t);
     const count=r=>s.id==='signum_crucis'?Math.floor(6*(1+(t.fieldDuration||0))+1e-9):r?.count;
     const hits=count(v),twice=v?.odds.twice;
     pickSummary.textContent=!t.learned?'尚未學習本招，未計入輸出。':!valid||!hits?'請檢查選牌和能力值。':
       '配點後 '+fmt(count(before))+' 段 → 選牌後每輪 '+hits+' 段'+(twice===1?' · 連放 2 輪共 '+hits*2+' 段':twice>0?' · 含雙重平均 '+fmt(hits*(1+twice))+' 段':'')+' · 冷卻 '+fmt(v.before,3)+' 秒';
     const note=rule.novice?'借用技能只計傷害牌。':rule.rankStep?'每升一階多 1 發。追加一張牌會升一階，手填請含共享強化，上限待確認。':
       !rule.cap?'增加目標不加單體段數。':t.bigTrap||t.deadlyDive?'此天賦將攻擊合併為 1 段。':
       rule.isUnit?'按單位全程命中估算，實際接觸次數待確認。':
       '數量只填選牌增加量，不含天賦。'+(rule.passes===2?'每發去回全中算 2 段。':'');
     pickNote.textContent=(rule.cap&&rule.qty>=rule.cap?'數量牌已滿，後續仍可選傷害或急速。':'')+note+' 傷害、急速填局內累計值，勿與面板重填。各招分開儲存。';
   }
   const settings=el(root,'div',null,'hp-settings');
   const grid=el(settings,'div',null,'hp-grid');
   const mode=control(grid,'關卡模式'),stage=control(grid,'關卡或副本'),enemy=control(grid,'目標頭目');
   const difficulty=control(grid,'遠征難度');
   for(const [i,label] of ['普通','惡夢','地獄 I','地獄 II','地獄 III','地獄 IV','地獄 V'].entries())opt(difficulty,String(i),label);
   difficulty.value='5';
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
   const grip=control(elementGrid,'持武方式');
   for(const [id,name] of Object.entries(HansModel.grips))opt(grip,id,name);
   const forge=elementControl('鍛造屬性','未使用','forge');
   function grades(label){
     const field=control(elementGrid,label);
     opt(field,'0','+0（僅比屬性）');
     for(const [n,row] of Object.entries(elements.forge.levels))opt(field,n,'+'+n+'（基礎 '+row.dmg+'%）');
     return field;
   }
   const forgeLevel=grades('主手鍛造等級');
   const offForge=elementControl('副手鍛造屬性','未使用','forge');
   const offLevel=grades('副手鍛造等級');
   const tuning=el(root,'details',null,'hp-elements');
   el(tuning,'summary','職業增幅與進階抵減');
   const tuningGrid=el(tuning,'div',null,'hp-element-grid');
   const boostActive=control(tuningGrid,'V0.34.0 職業增幅');
   opt(boostActive,'on','套用現職公開設定');opt(boostActive,'off','關閉增幅以對照');
   const advance=control(tuningGrid,'已套用進階倍率',false,1);
   advance.min=1;advance.max=100;
   el(tuning,'p','已套用進階倍率只用來抵減新職業增幅，未進階時留 1。未確認的進階組合、臨時增幅與伺服器調整不列入常駐傷害。','hc-note');
   let manualWeapon=weapon.value,manualGrip=grip.value;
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
   const spin=control(root,'十字撕裂斬施放前的迴旋層數');
   spin.parentElement.className='hp-spin';
   for(let n=0;n<=5;n++)opt(spin,String(n),n+' 層 · 傷害 +'+n*12+'%');
   spin.parentElement.hidden=true;
   const rotation=control(root,'長期 DPS 與實戰模擬');
   rotation.parentElement.className='hp-spin';
   opt(rotation,'auto','自動連動已學會的兩招');
   opt(rotation,'solo','只計所選技能');
   rotation.parentElement.hidden=true;
   const result=el(root,'div',null,'hp-strike');
   if(dungeons){
     // Only custom targets need a manual defense. Weapon/grip come from the equipped items.
     for(const n of [active,weapon,converter,grip,forge,forgeLevel,offForge,offLevel,correction])n.parentElement.remove();
     limits.remove();hint.remove();tuning.remove();
     const special=el(root,'div',null,'hp-grid hp-conditions');
     for(const input of Object.values(conditions))special.append(input.parentElement);
     result.before(special);
   }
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
     skillName.textContent=item.s.name+(item.s.id==='cross_ripper_slasher'&&x?' · '+spin.value+' 層':'');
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
     if(item.setup?.parts.raidNote)notes.push(item.setup.parts.raidNote);
     if(!x.affinity||!x.lane)notes.push('目標免疫');
     if(scenario?.match?.forgeBonus)notes.push('鍛造 +'+fmt(scenario.match.forgeBonus,4)+'%');
     if(scenario?.match?.conditional||scenario?.match?.pending)notes.push('鍛造適用性待確認');
     if(notes.length)el(output,'p',notes.join(' · '),'hp-alert');
   }
   const which=()=>data.stages.find(x=>x.id===stage.value);
   const who=()=>data.bosses.find(x=>x.id===enemy.value);
   function updateDefense(){
     const manual=manualTarget();
     const target=who();
     const key=Object.keys(elements.names).find(k=>k===target?.element||elements.names[k]===target?.element);
     defense.value=manual?'neutral':key||'';
     level.value=manual?'1':String(target?.elementLv??'');
     active.value=manual||which()?.mode==='無際篇章'?'on':'off';
   }
   function matchElements(skill,boss,s){
     const innate=api.outfit?.element(),hands=api.outfit?.hands?.();
     if(!weapon.disabled)manualWeapon=weapon.value;
     if(!grip.disabled)manualGrip=grip.value;
     weapon.disabled=!!innate;weapon.value=innate||manualWeapon;
     grip.disabled=!!hands;grip.value=hands?.grip||manualGrip;
     const manual=manualTarget();
     const area=manual?'region':!boss?'chapter':HansModel.forgeArea(s,elements.forge.combat);
     const chapter=area==='chapter',region=area==='region',canForge=chapter||region;
     const raid=boss&&elements.raids.includes(s?.id);
     const chart=manual||!chapter&&active.value==='on'&&(region||raid);
     const enabled=canForge||chart;
     const rule=HansModel.elementType(elements,skill),needsWeapon=rule==='weapon';
     const magic=HansModel.spellForge(elements,current,skill.id);
     const fixed=!!rule&&rule!=='neutral'&&!needsWeapon,dual=grip.value==='dual';
     const grade=forge.value?Number(forgeLevel.value):0,blocked=hands?.blocked||'';
     affinityBox.hidden=dungeons&&!manual;
     active.parentElement.hidden=manual||!(region||raid);
     for(const field of [defense,level])field.parentElement.hidden=!chart;
     weapon.parentElement.hidden=!enabled||!(needsWeapon||region&&fixed);
     converter.parentElement.hidden=!chart||!region||!(needsWeapon||fixed);
     grip.parentElement.hidden=!canForge;
     forge.parentElement.hidden=!canForge||!!blocked;
     forgeLevel.parentElement.hidden=!canForge||!forge.value||!!blocked;
     offForge.parentElement.hidden=!canForge||!dual||!!blocked;
     offLevel.parentElement.hidden=!canForge||!dual||!offForge.value||!!blocked;
     for(const field of [floor,scope])field.parentElement.hidden=!boss;
     limits.hidden=!chart;
     const notes=[chapter?(s?.id?.startsWith('solo_dg')?'試煉洞窟':'第一至五章')+' · 套用符合條件的鍛造，無相剋及轉換器。':
       region?(manual?'自訂單體採無際篇章規則。':'無際篇章 · 同屬鍛造與相剋分開判定。')+
         (chart?'實際倍率上限與保底待確認。':'已關閉相剋及轉換器。'):
       area==='pending'?'本關鍛造增傷待確認，暫不計入。':'此模式不套用本次鍛造增傷。'];
     if(raid)notes.push('副本相剋開關待確認，可手動模擬。');
     if(!enabled){hint.textContent=notes.join(' ');return {enabled:false}}
     if(chart&&converter.value==='neutral')notes.push('0 點還原，已解除轉換器。');
     if(canForge){
       notes.push((hands?'自動判定':'手動試配')+' · '+HansModel.grips[grip.value]+'。');
       if(blocked)notes.push(blocked+'，未計鍛造。');
       else if(magic)notes.push('指定法術 · 不限鍛造屬性，鍛造後倍率上限 ×1.75（+75%）。');
       else if(skill.stat==='魔法')notes.push(needsWeapon?'此招未列入指定法術。攻擊元素可隨武器，額外增傷待確認，暫不計入。':'不在此現職的指定法術名單，未加算魔法鍛造。');
       else if(fixed)notes.push('固定屬性攻擊，額外鍛造增傷待確認。');
       else if(needsWeapon)notes.push(dual?'兩把同屬時加總各自加成。':'同屬鍛造增幅 ×'+elements.forge.combat.singleRate+'。');
     }
     if(chart&&region)notes.push(fixed?'逐目標比較技能、有效轉換器、武器的相剋倍率，再判斷鍛造資格。':'逐目標比較武器與有效轉換器。');
     const matchInput={boss,defense:defense.value,level:Number(level.value),chapter,region,affinityOff:!chart,
       grip:grip.value,manualGrip,manualWeapon,blocked,forgeLevel:grade,
       offForge:offForge.value,offLevel:offForge.value?Number(offLevel.value):0,
       jobId:current,weapon:weapon.value,forge:forge.value,
       converter:converter.value,cap:cap.valueAsNumber,floor:boss?floor.valueAsNumber:0,floorScope:scope.value};
     const match=HansModel.elementHit(elements,skill,matchInput);
     if(match?.pending&&dual&&!match.unknownSpell)notes.push('雙刀異屬或僅一把鍛造的增傷待確認，暫不加算。');
     else if(match?.conditional)notes.push('固定技能同屬增傷待確認，'+(match.forgeBonus?'本次假設生效。':'預設不加算。'));
     else if(match&&needsWeapon&&!match.unknownSpell&&canForge&&!blocked&&grade&&!match.forgeBonus)notes.push('本次攻擊與鍛造不同屬，沒有鍛造增傷。');
     if(match?.forgeBonus)notes.push('本次鍛造增傷 +'+fmt(match.forgeBonus,4)+'%。');
     hint.textContent=notes.join(' ');
     return {enabled,match,matchInput,next:match?.canUpgrade?grade+1:null,
       nextOff:match?.canUpgradeOff?matchInput.offLevel+1:null};
   }
   for(const type of ['遠征副本','個人副本','無際篇章','一般','英雄','每日王'])opt(mode,type,type);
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
   const byJob=new Map(),bySkill=new Map(),manualPick=new Set();
   let current,choices=[],pending;
   const selected=()=>choices.find(x=>x.s.id===pick.value);
   const defaults=id=>({bonus:'0',shots:String(initialShots(id)),damage:'0',haste:'0',amount:'0',rank:'1'});
   function request(jobId,skillId,params){
     pending={jobId,skillId,params};
   }
   function choose(){
     const item=selected();
     if(!item)return;
     const {s}=item;
     byJob.set(current,s.id);
     const values=bySkill.get(current+'/'+s.id)||defaults(s.id);
     bonus.value=values.bonus;shots.value=values.shots;loadPicks(s,values);
     shots.parentElement.hidden=!s.rankStep;
   }
   function preferredSkill(jobId,options,requested){
     const valid=id=>options.some(x=>x.s.id===id&&x.t.learned);
     if(requested&&valid(requested.skillId))return requested.skillId;
     const existing=byJob.get(jobId);
     const preferred=dungeons&&!manualPick.has(jobId)?options.filter(x=>x.t.learned&&x.t.specific&&x.enabled)
       .sort((a,b)=>b.t.specific-a.t.specific)[0]?.s.id:null;
     return preferred|| (valid(existing)?existing:
       (options.find(x=>x.t.learned&&x.t.specific&&x.enabled)||options.find(x=>x.t.learned&&x.enabled)||options.find(x=>x.t.learned))?.s.id);
   }
   function autoSlots(jobId,profile){
     const options=api.skills.filter(s=>api.canLink(jobId,s.id)).map(s=>({s,t:profile(s),enabled:HansModel.direct(s)}));
     const id=preferredSkill(jobId,options.filter(o=>o.t.specific>0||o.t.openingTalent));
     if(!id)return [];
     if(jobId==='guillotine_cross'&&blades.includes(id)&&rotation.value==='auto'&&
       blades.every(k=>options.some(o=>o.s.id===k&&o.t.learned&&o.t.specific>0)))return [id,blades.find(k=>k!==id)];
     return [id];
   }
   function refresh(job,options){
     const changed=current!==job.id;
     current=job.id;choices=options;
     const requested=pending?.jobId===current?pending:null;
     if(requested&&choices.some(x=>x.s.id===requested.skillId))manualPick.add(current);
     const id=preferredSkill(current,options,requested);
     if(requested?.params&&requested.skillId===id){
       const {bonus,shots}=requested.params;
       const value=bySkill.get(current+'/'+id)||defaults(id);
       if(!dungeons&&Number.isFinite(bonus))value.bonus=String(bonus);
       if(Number.isSafeInteger(shots)){
         value.shots=String(shots);value.rank=String(Math.max(1,shots-initialShots(id)+1));
       }
       bySkill.set(current+'/'+id,value);
     }
     const prev=pick.value;
     pick.replaceChildren();
     for(const x of options){
       const caption=x.s.name+' · '+api.jobs.find(j=>j.id===x.s.job).name;
       const tag=!x.t.learned?'（尚未學習）':x.enabled?'':x.s.unit==='中毒'?'（中毒）':
         ['hindsight','auto_shadow_spell'].includes(x.s.id)?'（追擊）':HansModel.buffTime[x.s.id]?'（效果時間）':'（輔助／待確認）';
       opt(pick,x.s.id,caption+tag);
     }
     pick.value=id;
     if(changed||requested||prev!==id)choose();
     pending=null;
     render();
   }
   function showDamage(x,field,container=result,preview=null){
     const quick=container===output;
     const table=el(container,'table',null,'hp-damage');
     table.setAttribute('aria-label',preview?'假設讚美詩連動的單次傷害':quick?'即時單段與全中總傷害':'單次施放的單段與全中總傷害');
     const head=el(el(table,'thead'),'tr');
     for(const title of [preview?'假設觸發':quick?'每次施放':'一次施放','一般傷害','爆擊傷害'])el(head,'th',title).scope='col';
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
     if(preview){
       row('首發',x.normalHit,x.criticalHit);
       row('後 '+preview.later+' 發各',preview.normalLater,preview.criticalLater);
       row(x.count+' 發全中',preview.normalFull,preview.criticalFull);
       return;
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
     if(dungeons){
       if(limited)targetMode.value=combat.id;
       else if(HansGear.modes.some(m=>m.limited&&m.id===targetMode.value))targetMode.value='boss';
     }
     targetMode.parentElement.hidden=limited&&!dungeons;
     difficulty.parentElement.hidden=!raid||!dungeons;
     settings.hidden=!stageBound;
     more.textContent=target?[target.name,target.type,target.race||'種族待確認',target.element?target.element+'屬性 '+(target.elementLv??'待確認'):'屬性待確認'].join(' · ')+'。額外倍率預設 1，請勿重複計入屬性。':'頭目資料待確認。';
     const grade=raid&&dungeons?difficulty.selectedOptions[0].textContent:'';
     if(grade)more.textContent+=' '+grade+' 沿用副本及首領階段倍率，難度額外減傷待確認。變更目標難度會保留已插卡等級。';
     const skill=selected().s,field=skill.id==='signum_crucis';
     const controls={hpRatio:'dragon_breath',distance:'charge_attack',souls:'soul_explosion',incoming:'auto_counter counter_kick',marked:'dragon_tail',magazine:'round_trip'};
     for(const [key,input] of Object.entries(conditions))input.parentElement.hidden=!choices.some(x=>controls[key].split(' ').includes(x.s.id)&&(x.t.learned||x.s===skill));
     const ripper=skill.id==='cross_ripper_slasher';
     spin.parentElement.hidden=!ripper||!selected().t.learned;
     if(limited)affinityBox.hidden=true;
     const {enabled,match,matchInput,next,nextOff}=limited?{enabled:false}:matchElements(skill,boss,s);
     const picksActive=usePicks(raid,limited);
     prepareDeal(skill,picksActive);
     const params=parameters(skill,picksActive);
     const link={jobId:current,skillId:skill.id,params};
     const training=!limited&&targetMode.value==='training';
     const region=!limited&&(stageBound?s?.mode==='無際篇章':manualTarget());
     const boostMode=limited?(combat.id==='worldBoss'?'wb':'excluded'):region?'bd':raid?'raid':
       s?.mode==='個人副本'?'solo':s?.mode==='英雄'?'hero':'stage';
     const context={stageId:s?.id,region,regionName:s?.region,training,boostMode,
       conditions:Object.fromEntries(Object.entries(conditions).map(([k,n])=>[k,+n.value])),
       elite:!limited&&targetMode.value==='elite',advance:advance.valueAsNumber,boostActive:boostActive.value==='on'};
     const item=api.calculate(link,boss,context);
     api.outfit?.show(item.setup);
     const {t,result:v}=item;
     const lane=raid?HansRaid.factor(s.id,phase.value,skill.id,current,match&&{element:match.attack,cap:match.cap}):1;
     const opts={boss,raid,lane,affinity:enabled?match?.multiplier??null:1,correction:stageBound?correction.valueAsNumber:1,enemyId:target?.id||''};
     const valid=advance.validity.valid&&bonus.validity.valid&&(!stageBound||correction.validity.valid)&&
       (params.expedition?!!deal||[damage,haste,rank].every(i=>i.parentElement.hidden||i.validity.valid):!skill.rankStep||shots.validity.valid);
     showPicks(item,picksActive,limited,valid);
     const x=valid&&(!stageBound||target)?singleCast(item,opts):null;
     const other=blades.find(id=>id!==skill.id);
     const both=current==='guillotine_cross'&&blades.includes(skill.id)&&t.learned&&choices.some(row=>row.s.id===other&&row.t.learned);
     rotation.parentElement.hidden=!both;
     const partner=both&&rotation.value==='auto'?{jobId:current,skillId:other,params:parameters(choices.find(r=>r.s.id===other).s,picksActive)}:null;
     const long=x?forecast(item,opts,partner,api,context):null;
     const status=valid&&(!stageBound||target)&&(x||!item.enabled)?HansModel.status(item,opts):null;
     scenario={link,partner,status,picksActive,valid,context,boss,item,opts,x,long,next,nextOff,match,matchInput,manualWeapon,mode:combat.id,phase:phase.value,
       targetReady:(!stageBound||!!target)&&advance.validity.valid&&(!stageBound||correction.validity.valid),
       target:[limited?combat.name:s?.mode||targetMode.selectedOptions[0]?.textContent,s?.name,grade,target?.name,match&&!match.plain?elements.names[match.defense]+' Lv.'+match.level:''].filter(Boolean).join(' · ')||'一般單體'};
     for(const observe of observers)observe(scenario);
     expanded=result.querySelector('.hp-breakdown')?.open??expanded;
     result.replaceChildren();
     const heading=el(result,'div',null,'hp-strike-head');
     heading.append(window.HansTalents.skillIcon(skill.id,32));
     el(heading,'b',skill.name);
     el(heading,'small',(skill.stat||(skill.id==='hindsight'?'魔法追擊':'輔助'))+' · '+(limited?combat.name+(boss?' · 頭目':' · 對人'):boss?target?.name||'待確認':targetMode.selectedOptions[0]?.textContent));
     const edit=el(heading,'a',t.learned?'查看天賦 →':'前往學習 →');
     edit.href='#talents';
     if((v?.pattern||status?.proc)&&t.learned){
       el(result,'p',skill.note,'hc-note');
       if(status?.proc)el(result,'p','追擊基準每發約 '+fmt(status.proc.raw)+'。在六招組合中搭配'+(status.proc.basic?'法杖普攻':'其他直擊技能')+'，可估算期間追擊傷害。','hp-match');
       if(v.pattern?.note)el(result,'p',v.pattern.note,'hp-match');
       if(v.pattern?.manual)el(result,'p','此為指定情境，僅供手動選入，不參與自動推薦。','hc-note');
     }
     if(item.stat.noviceLevel)el(result,'p','超級初學者 · 等效等級 '+item.stat.noviceLevel+'。單招只算本招來源，組合依已計入的一轉職系數重算。百家輪轉與技能轉換待確認。','hc-note');
     edit.onclick=event=>{event.preventDefault();window.HansTalents.focus(current,skill.id)};
     if(status){
       const poison=status.kind==='poison';
       const line=poison?'每層每秒約 '+fmt(status.raw*(1+status.bonus))+' · 持續 '+fmt(status.life)+' 秒':
         (skill.id==='shadowstep'?'閃避與移速':skill.id==='hiding'?'現身增傷':'效果')+' '+fmt(status.duration)+' 秒 · 理論覆蓋 '+fmt(status.coverage*100)+'%';
       el(result,'strong',line+' · 冷卻 '+fmt(status.cd,3)+' 秒','hp-match');
       if(!status.proc)el(result,'p',skill.note,'hc-note');
       if(poison)el(result,'p','中毒每 0.5 秒結算。此處為面板基準，實戰區另計持續傷害加成，目標特殊修正待確認。','hc-note');
       if(!x){
         if(poison)el(result,'p',status.buff?'塗毒持續 '+fmt(status.duration)+' 秒，請在實戰模擬調整有效物理命中頻率。':
           '每輪 '+fmt(status.duration)+' 秒 · 施毒 '+status.applications+' 次 · 雙重 '+fmt(status.repeat*100)+'%。','hp-match');
         if(t.applied.length)el(result,'p','已套用 · '+t.applied.join('、'),'hc-note');
         if(t.omitted.length)el(result,'p','條件或換算待確認 · '+t.omitted.join('、'),'hc-note');
         updateLive(item,null,field,line);return;
       }
     }
     if(!x){
       if(t.learned&&skill.note&&!v?.pattern)el(result,'p',skill.note,'hc-note');
       if(t.learned&&v&&!item.enabled)el(result,'p','冷卻 '+fmt(v.before,3)+' 秒 · 詠唱 '+fmt(v.cast,3)+' 秒','hp-match');
       const message=!t.learned?'尚未學習這招，請先到天賦樹配點。':
         stageBound&&!target?'頭目資料待確認，請選擇其他目標。':
         enabled&&!match?'屬性倍率待確認。請選擇敵人防禦屬性與等級，並檢查倍率上限和保底。':
         !valid||!v?'請檢查面板數值、同技增傷、發數及選牌欄位，無加成請填 0。':
         t.blocked||(!item.enabled?(!skill.value&&skill.id!=='abracadabra'?'輔助技能，只列效果，不計入直擊 DPS。':'此招的單段傷害公式待確認。'):lane==null?'此目標的技能倍率待確認。':'單段傷害待確認。');
       updateLive(item,null,field,message);
       el(result,'strong',message,'hp-warn');return;
     }
     if(match&&(!match.plain||match.forgeBonus||match.pending||match.conditional)){
       const {names}=elements;
       if(match.comparison){
         const {own,other}=match.comparison;
         const label=h=>h.source+'（'+names[h.attack]+'）×'+fmt(h.multiplier,4);
         el(result,'p',(match.candidates||[own,other]).map(label).join('　')+'　→ 試算採用'+match.source,'hc-note');
       }
       el(result,'p',match.source+' · '+names[match.attack]+'攻擊'+(match.plain?'':' → '+names[match.defense]+'防禦 Lv.'+match.level)+
         '　屬性 ×'+fmt(x.affinity,4)+(match.forgeBonus?'（原倍率 ×'+fmt(match.chart,4)+'，'+HansModel.grips[match.grip]+' 增傷 '+fmt(match.forgeBonus,4)+'%'+(match.conditional?' · 假設生效':'')+
           (match.chart*(1+match.forgeBonus/100)>match.cap?'，已達上限':'')+'）':
           match.chart!==x.affinity?'（原倍率 ×'+fmt(match.chart,4)+'）':'')+
         (!x.affinity?' · 屬性免疫':!lane?' · 首領免疫':''),'hp-match');
     }
     // The manual counter is for this single cast only.
     const shown=ripper?singleCast(item,{...opts,spin:Number(spin.value)}):x;
     if(ripper){
       const cutter=choices.some(row=>row.s.id==='rolling_cutter'&&row.t.learned);
       el(result,'p','本次消耗 '+spin.value+' 層 · 直擊 +'+Number(spin.value)*12+'%。'+
         (cutter?'迴旋斬每轉一圈累積 1 層，最多 5 層。':'尚未學習迴旋斬，非零層數僅供預覽。'),'hp-match');
       el(result,'p','最多選 '+(4+(t.extraTargets||0))+' 個不同目標。單王只算 1 次直擊。附近其他敵人受到 60% 濺射，未計群怪重疊或彈射。','hc-note');
     }else if(skill.id==='rolling_cutter'){
       el(result,'p','每轉一圈累積 1 層，最多 5 層。每層使下一次十字撕裂斬傷害 +12%，施放後清空。','hc-note');
     }
     showDamage(shown,field);
     updateLive(item,shown,field);
     if(long?.blades){
       const {cut,slash,dps,events:e,trials}=long.average;
       const [a,b]=long.blades.skills;
       const box=el(result,'section',null,'hp-rotation');
       el(box,'strong',(a&&b?'雙技能':'單技能')+'直擊 · '+fmt(dps)+' DPS');
       if(a)el(box,'p','迴旋斬 · '+fmt(cut)+' DPS · 冷卻 '+fmt(a.cd,3)+' 秒 · 每輪 '+a.count+' 圈 · 雙重 '+fmt(a.repeat*100)+'%');
       if(b)el(box,'p','十字撕裂斬 · '+fmt(slash)+' DPS · 冷卻 '+fmt(b.cd,3)+' 秒 · 雙重 '+fmt(b.repeat*100)+'%');
       if(a&&b){
         el(box,'p','平均每次消耗 '+fmt(e.spent/(e.ripperCasts+e.ripperEcho))+' 層（含雙重）· 滿層 '+fmt(e.fullSpends)+' 次 · 溢出 '+fmt(e.wasted)+' 層');
         const demo=el(box,'details');
         el(demo,'summary','查看前 8 次出刀 · 一場範例');
         for(const h of HansBattle.bladeTimeline(long.blades,180).hits.filter(h=>h.id).slice(0,8)){
           el(demo,'p',fmt(h.cast/60,3)+' 秒 · '+(h.echo?'雙重':'主放')+' · 消耗 '+h.stacks+' 層 · +'+h.stacks*12+'%');
         }
       }else if(!both)el(box,'p','在迴旋刃舞學會兩招後即可自動連動。');
       el(box,'small','假設開場即在範圍內，從 0 層起算 180 秒'+(trials>1?'，取 '+trials+' 場平均':'')+'。'+
         (a&&b?'開場一起施放，第一刀先消耗 0 層，首圈隨後加層。雙重追加在約 0.2 秒後重新讀取層數，不重置冷卻。':'')+
         (ripper?'手動層數只影響上方單次傷害。':''));
     }else if(x&&blades.includes(skill.id))el(result,'p','連動條件待確認，請檢查兩招數值與冷卻。','hp-warn');
     if(!status&&!blades.includes(skill.id)&&['thief','assassin','guillotine_cross'].includes(skill.job))
       el(result,'p',skill.note,'hc-note');
     if(skill.id==='caltrops')el(result,'p','目前 '+(4+(t.cells||0))+' 格 · 每格 '+fmt(4.3*(1+(t.duration||0)))+' 秒 · 單格全中 '+x.count+' 跳。','hp-match');
     if(t.extraTargets&&!ripper)el(result,'p','天賦增加 '+t.extraTargets+' 個不同目標，單王段數不變。','hc-note');
     if(t.bleed)el(result,'p','每次命中獨立附加流血，3 秒內共計該擊傷害的 '+fmt(t.bleed*100)+'%。實戰模擬另列已跳出的傷害。','hp-match');
     if(skill.id==='dark_claw')el(result,'p','單段顯示未標記的第一爪。全中包含第二、三爪承傷 +20%。實戰模擬另追蹤跨輪標記。','hc-note');
     if(training)el(result,'p','修煉場 · 第一章滿血木樁。無傭兵、相剋與斬殺。下方戰鬥試算可看近 5 秒、平均 DPS 及各來源占比。','hp-match');
     const boost=item.stat.jobBoost;
     if(boost.followUp)el(result,'p','雷鳴術 · 單段列原始直擊，全中及 DPS 含等值 ×'+fmt(1+boost.followUp,2)+' 傷害。每發只算一次卡片命中，場次上限及目標提前死亡待確認。','hp-match');
     if(boost.resetAt)el(result,'p','座狼突襲 · 原始冷卻 9 秒，施放滿 6 秒可重置。急速已縮到 6 秒內時沿用更短的冷卻。同次施放第 2 口後 0.45 秒補第 3 口，假設目標存活。補傷不另計卡片觸發。','hp-match');
     if(skill.id==='round_trip')el(result,'p',boost.magazineHits?'未滿彈匣每輪 12 發，滿 6 彈增至 15 發，去回程分開計。':'這個場次沒有滿彈匣加發，遠征選牌另計。','hc-note');
     const factors=[boost.factor!==1?'直擊 ×'+fmt(boost.factor,4):'',boost.hits?(skill.id==='flash_kick'?'追加標記目標，不加單體段數':'段數 +'+boost.hits):'',
       boost.duration?'領域基礎 '+boost.duration+' 秒':'',boost.cdCut?'冷卻 −'+fmt(boost.cdCut*100)+'%':''].filter(Boolean);
     const judex=current==='arch_bishop'&&skill.id==='judex';
     el(result,'p',item.c.name+' · '+(!context.boostActive?'已關閉職業增幅':factors.join('、')||'此招未計入額外常駐增幅')+
       (boost.pending&&!judex?'。條件連動、進階組合或場次限制待確認。':''),'hc-note');
     if(judex){
       const timed=boost.applied&&HansModel.timedCast(current,skill.id,boostMode,x.count);
       const preview=judexPreview(x,timed);
       const why=!context.boostActive?'已關閉職業增幅。':!timed?'此模式不套用審判之光的職業增幅及三倍連動。':
         (boost.factor>1?'已計入對頭目與菁英的直擊增幅 +'+fmt((boost.factor-1)*100)+'%。':'')+
         '審判庭無法兼點「讚美詩」，隊友分享的是「天使之賜福」。三倍觸發途徑待確認，未計入。';
       el(result,'p',why,'hp-match');
       if(preview){
         const demo=el(result,'details',null,'hp-judex');
         demo.open=judexOpen;
         demo.ontoggle=()=>{if(demo.isConnected)judexOpen=demo.open};
         el(demo,'summary','假設後續命中 ×3 · 僅預覽本次施放');
         el(demo,'p','假設首發直擊時自身已有「讚美詩」，後續各發都在鎖定後 1.2 秒內打中同一存活目標。','hc-note');
         showDamage(x,false,demo,preview);
         el(demo,'p','以上預覽不含卡片追擊，也不會改變即時傷害、實戰 DPS 或配裝推薦。','hc-note');
       }else judexOpen=false;
       el(result,'a','三倍連動和卡片追加傷害怎麼分辨？ →','myth-ref').href='./myths.html#myths/judex';
     }else judexOpen=false;
     // Timed effects apply to a single cast. Do not inflate the sustained DPS.
     if(context.boostActive&&!limited&&!raid&&!judex){
       const learned=id=>choices.some(v=>v.s.id===id&&v.t.learned);
       const timed=HansModel.timedCast(current,skill.id,boostMode,x.count);
       if(timed?.requires==='summon_spheres')el(result,'p',learned(timed.requires)?'元素法球觸發後，下一次彗星術詠唱約 '+fmt(v.cast*timed.cast,3)+' 秒。不視為每次觸發。':'未學習元素法球，未計入詠唱減半。','hp-match');
       if(current==='warlock'&&skill.id==='tetra_vortex')el(result,'p','四重漩渦首擊後超過 1.3 秒，存活目標補足至進階倍率 ×1.25。這次補傷為窗口內直擊的 '+fmt((boost.vortex||0)*100,2)+'%。額外卡片觸發待確認。','hc-note');
       if(current==='royal_guard'&&['shield_press','earth_drive','cannon_spear'].includes(skill.id))el(result,'p','加農矛每秒最多重置 1 次盾壓。裝備大地衝擊時追加 3 震，每震為大地衝擊單次傷害的 35%。三招分屬不同專精，正常配點無法兼學，不會自動加入。其他取得方式與卡片觸發待確認。','hc-note');
     }
     if(item.setup?.enabled){
       if(item.stat?.gearSkillBonus)el(result,'p','裝備 · '+skill.name+' 傷害 +'+fmt(item.stat.gearSkillBonus)+'% 已計入。','ho-stat');
       const baseline=api.calculate(link,boss,{...context,without:true});
       const raw=singleCast(baseline,opts);
       const change=(from,to)=>from>0?(to>from?'+':'')+fmt(100*(to/from-1),2)+'%':'待確認';
       if(raw)el(result,'p','同屬性、同目標，與未加裝備及卡片相比　一般 '+change(raw.normalHit,x.normalHit)+'　爆擊 '+change(raw.criticalHit,x.criticalHit),'ho-stat');
       el(result,'p','套用後爆率 '+fmt(v.odds.rate*100)+'% · 爆傷 ×'+fmt(v.odds.mult+v.odds.critOver,4)+' · 冷卻 '+fmt(v.before,4)+' 秒 · 詠唱 '+fmt(v.cast,4)+' 秒','hc-note');
     }
     const applied=t.applied.length?t.applied.join('、'):'尚無可套用的傷害天賦';
     el(result,'p','天賦 · '+applied+(t.dmg?'　同技傷害 +'+fmt(t.dmg*100)+'%':''),'hc-note');
     if(field)el(result,'p','法陣持續 '+fmt(x.duration)+' 秒，假設全程留在圈內，每滿 1 秒計 1 跳。首尾判定、易傷與追加傷害待確認。','hc-note');
     if(x.uncertain&&x.count===1)el(result,'p','假設這次攻擊命中目標。','hc-note');
     const details=el(result,'details',null,'hp-breakdown');
     details.open=expanded;
     el(details,'summary','計算明細與 DPS');
     el(details,'p','單段基值 '+fmt(skill.value,6)+' × 同技增傷 '+fmt(v.pool,4)+' × 攻擊力倍率 '+fmt(v.power,4)+'，另套用職業、卡片及目標修正。','hc-note');
     if(v.pattern&&v.pattern.scale!==1)el(details,'p','技能條件倍率 ×'+fmt(v.pattern.scale,5),'hc-note');
     if(v.pattern?.weights)el(details,'p','各段相對首擊倍率 · '+v.pattern.weights.map(k=>fmt(k,4)).join('、'),'hc-note');
     el(details,'p','一般 ×'+fmt(v.odds.normal,4)+'　爆擊 ×'+fmt(v.odds.critical,4)+'。兩欄均含已啟用的溢出加成，爆擊欄另含爆率溢出。','hc-note');
     el(details,'a','爆擊、雙重、穿透與詠唱溢出的效果 →','myth-ref').href='./myths.html#myths/overflow';
     el(details,'p','職業 ×'+fmt(x.job,5)+'　現職增幅 ×'+fmt(boost.factor,5)+'　技能 ×'+fmt(x.skill,5)+'　對王 ×'+fmt(x.boss,5)+'　職業線 ×'+fmt(x.classHit,5)+'　副本 ×'+fmt(x.lane,5)+'　不死系 ×'+x.target+'　屬性 ×'+fmt(x.affinity,4)+'　額外 ×'+fmt(opts.correction,5),'hc-note');
     el(details,'p',(ripper?'本次迴旋 ×'+fmt(1+Number(spin.value)*.12)+'。':'')+'依有效爆擊率 '+fmt(Math.min(1,Math.max(0,v.odds.rate))*100)+'% 加權，平均每'+(field?'跳':'段')+' '+fmt(shown.hit,3)+'，全中平均 '+fmt(shown.full,3)+'。單次施放不含雙重施放。合計採未取整的平均倍率，不含逐擊約 ±10% 的隨機浮動。','hc-note');
     if(long&&!long.blades)el(details,'p','含雙重施放的長期平均約 '+fmt(long.dps)+' DPS（每次 '+fmt(long.cast)+' ÷ 週期 '+fmt(long.cycle,4)+' 秒）。');
     if(t.omitted.length)el(details,'p','條件或換算待確認 · '+t.omitted.join('、'),'hc-note');
   }
   mode.onchange=()=>{updateMode();render()};
   spin.onchange=rotation.onchange=render;
   stage.onchange=()=>{updateStage();render()};
   enemy.onchange=()=>{updateDefense();render()};
   targetMode.onchange=()=>{
     updateDefense();
     if(dungeons){
       const mode=HansGear.modes.find(m=>m.limited&&m.id===targetMode.value)?.id||'normal';
       if(mode!==api.battle().id){api.setBattle(mode);return}
     }
     render();
   };
   for(const input of [difficulty,phase,active,weapon,forge,grip,offForge,offLevel,boostActive,converter,defense,level,scope])input.onchange=render;
   advance.oninput=render;
   forgeLevel.onchange=render;
   cap.oninput=floor.oninput=render;
   correction.oninput=render;
   pick.onchange=()=>{manualPick.add(current);choose();render()};
   policy.onchange=render;
   function saveSkill(){
     bySkill.set(current+'/'+pick.value,{bonus:bonus.value,shots:shots.value,amount:quantity.value,
       damage:damage.value,haste:haste.value,rank:rank.value});
     render();
   }
   bonus.oninput=shots.oninput=damage.oninput=haste.oninput=rank.oninput=saveSkill;
   quantity.onchange=()=>{loadCardChoices(HansModel.expedition(selected().s,current));saveSkill()};
   addPick.onchange=()=>{
     if(!addPick.value)return;
     if(addPick.value.startsWith('count/')){
       const rule=HansModel.expedition(selected().s,current);
       const n=HansModel.quantityGain(rule,quantity.value,+addPick.value.split('/')[1]);
       quantity.value=String(+quantity.value+n);
       quantity.onchange();return;
     }
     const [i,j]=addPick.value.split('/').map(Number),field=i?haste:damage;
     field.value=String(Number(field.value)+HansModel.cards[i][j]);
     if(!rank.parentElement.hidden)rank.value=String(Number(rank.value)+1);
     addPick.value='';saveSkill();
   };
   clearPick.onclick=()=>{
     loadPicks(selected().s,defaults(pick.value));saveSkill();
     window.HansApp?.remember?.();
   };
   const targetFields={policy,targetMode,mode,stage,enemy,difficulty,phase,active,defense,level,forge,grip,forgeLevel,offForge,offLevel,boostActive,advance,converter,scope,cap,floor,correction,...conditions};
   function snapshot(){
     const target=Object.fromEntries(Object.entries(targetFields).map(([key,input])=>[key,input.value]));
     target.grip=manualGrip;
     return {target,plans:JSON.parse(JSON.stringify(Object.fromEntries(plans))),spin:spin.value,rotation:rotation.value,manualWeapon,manualPick:[...manualPick],byJob:Object.fromEntries(byJob),bySkill:Object.fromEntries(bySkill),
       expanded:result.querySelector('.hp-breakdown')?.open??expanded,limits:limits.open,liveCollapsed:output.hidden};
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
     byJob.clear();bySkill.clear();manualPick.clear();
     plans.clear();rowKey='';deal=null;
     for(const {id} of api.jobs){
       const v=saved.plans?.[id];
       const plan=restorePlan(id,v);
       if(!plan)continue;
       plan.auto=v.auto===true;plan.seed=v.seed>>>0;
       if(v.applied!==undefined){
         const prior=restorePlan(id,v.applied);
         const ids=v.applied?.ids;
         plan.applied=prior&&Array.isArray(ids)&&ids.length<=6&&ids.every(k=>typeof k==='string'&&api.canLink(id,k))?
           {...prior,ids:[...ids],selected:Math.min(6,Math.max(ids.length,Math.trunc(v.applied.selected)||0)),
             opening:Math.min(6,Math.max(0,Math.trunc(v.applied.opening)||0))}:null;
       }
       plans.set(id,plan);
     }
     function restorePlan(id,v){
       if(!v||!Number.isInteger(v.level)||v.level<1||v.level>10000)return null;
       const plan={level:v.level,banned:[],minimum:{}};
       for(const skillId of new Set([...(Array.isArray(v.banned)?v.banned:[]),...Object.keys(v.minimum||{})])){
         if(typeof skillId!=='string'||!api.canLink(id,skillId))continue;
         if(Array.isArray(v.banned)&&v.banned.includes(skillId))plan.banned.push(skillId);
         const n=v.minimum?.[skillId];
         if(Number.isInteger(n)&&n>=1&&n<=10000)plan.minimum[skillId]=n;
       }
       return plan;
     }
     if(!select(spin,saved.spin))spin.value='0';
     if(!select(rotation,saved.rotation))rotation.value='auto';
     for(const {id} of api.jobs){
       const skill=saved.byJob?.[id];
       if(typeof skill==='string'&&api.canLink(id,skill)){
         byJob.set(id,skill);
         if(!Array.isArray(saved.manualPick)||saved.manualPick.includes(id))manualPick.add(id);
       }
     }
     for(const [key,values] of Object.entries(saved.bySkill||{})){
       const [job,skill,extra]=key.split('/');
       if(extra!==undefined||!values||!api.canLink(job,skill))continue;
       const base=defaults(skill);
       const count=numeric(shots,values.shots,base.shots);
       bySkill.set(key,{bonus:dungeons?'0':numeric(bonus,values.bonus,base.bonus),shots:dungeons?base.shots:count,
         amount:/^(?:[0-9]|1[01])$/.test(String(values.amount))?String(Math.min(10,+values.amount)):'0',
         rank:numeric(rank,values.rank,String(Math.max(1,Number(count)-initialShots(skill)+1))),
         damage:numeric(damage,values.damage,'0'),haste:numeric(haste,values.haste,'0')});
     }
     // Force refresh() to select from the restored job's current options, even
     // when the shared stat form has already rendered the same default job.
     current=undefined;pending=null;
     const target=saved.target||{};
     if(!select(policy,target.policy))policy.value='auto';
     for(const [k,input] of Object.entries(conditions))if(!select(input,target[k]))input.value=k==='hpRatio'?'100':'0';
     if(!select(targetMode,target.targetMode))targetMode.value=dungeons?'boss':'normal';
     select(difficulty,target.difficulty);
     const sameMode=select(mode,target.mode);
     updateMode();
     const sameStage=sameMode&&select(stage,target.stage);
     updateStage();
     const sameTarget=sameStage&&select(enemy,target.enemy);
     updateDefense();
     if(sameTarget)select(phase,target.phase);
     if(sameTarget||manualTarget()){
       if(!manualTarget())select(active,target.active);
       // Old snapshots may have blanks for bosses whose affinities are now known.
       const legacyBoss=targetMode.value==='boss'&&target.forgeLevel===undefined;
       if(!legacyBoss||target.defense)select(defense,target.defense);
       if(!legacyBoss||target.level)select(level,target.level);
     }
     if(select(weapon,saved.manualWeapon))manualWeapon=weapon.value;
     for(const key of ['forge','converter','scope'])select(targetFields[key],target[key]);
     if(!select(grip,target.grip))grip.value='single';
     manualGrip=grip.value;
     if(!select(forgeLevel,target.forgeLevel))forgeLevel.value='0';
     if(!select(offForge,target.offForge))offForge.value='';
     if(!select(offLevel,target.offLevel))offLevel.value='0';
     if(!select(boostActive,target.boostActive))boostActive.value='on';
     advance.value=numeric(advance,target.advance,'1');
     // A legacy offhand was a separate single field. Never turn it into a main-hand bonus.
     if(target.forgeSlot==='offhand'&&target.offForge===undefined){
       offForge.value=forge.value;offLevel.value=forgeLevel.value;forge.value='';forgeLevel.value='0';
       manualGrip=grip.value='dual';
     }

     for(const key of ['cap','floor','correction']){
       const input=targetFields[key];
       input.value=numeric(input,target[key],input.value);
     }
     if(dungeons){
       // Retired controls must not silently apply multipliers from an older snapshot.
       advance.value=correction.value='1';boostActive.value='on';
       manualGrip=grip.value='single';manualWeapon=weapon.value='neutral';
       forge.value=offForge.value=converter.value='';forgeLevel.value=offLevel.value='0';
       cap.value=String(elements.cap);floor.value='0';scope.value='all';
       if(!manualTarget())updateDefense();
     }
     limits.open=saved.limits===true;
     collapse(saved.liveCollapsed);
     expanded=saved.expanded===true;
     result.replaceChildren();
   }
   // Recompute each selected skill against the same encounter. Never reuse
   // the inspected skill's element, boss lane, bonus, or implicit blade pair.
   function lineupItem(id,draft){
     const s=scenario,choice=choices?.find(row=>row.s.id===id),jobId=draft?.job||current;
     if(!s?.targetReady||(!draft&&!choice?.t.learned))return;
     const skill=draft?api.skills.find(x=>x.id===id):choice.s;
     if(!skill||draft&&!api.canLink(jobId,id))return;
     const talent=draft?.profile(skill);
     if(draft&&(!talent.learned||talent.blocked))return;
     const params=parameters(skill,s.picksActive,jobId);
     if(jobId===current&&id===pick.value&&!s.valid)return;
     const link={jobId,skillId:id,params};
     const item=api.calculate(link,s.boss,draft?{...s.context,talent,panelTalent:draft.common}:s.context);
     const match=s.matchInput?HansModel.elementHit(elements,skill,s.matchInput):null;
     const lane=s.opts.raid?HansRaid.factor(s.context.stageId,s.phase,id,jobId,match&&{element:match.attack,cap:match.cap}):1;
     const opts={...s.opts,lane,affinity:s.matchInput?match?.multiplier??null:1};
     const long=predict(item,opts),status=HansModel.status(item,opts);
     if(!long&&!status?.proc&&!(status?.kind==='poison'&&(status.zone||status.buff)))return;
     return {...s,link,item,match,opts,x:long,long,status,partner:null,previewProfile:draft?.profile};
   }
   return {refresh,request,snapshot,restore,current:()=>scenario,observe:fn=>observers.add(fn),
     bindRoster(fn){getRoster=fn},
     rosterChanged(){if(current&&selected())render()},
     expedition,editPicks(id,scroll=true){
       if(!choices.some(x=>x.s.id===id))return;
       pick.value=id;pick.onchange();window.HansApp?.remember?.();
       if(scroll)(expedition.hidden?result:expedition).scrollIntoView({block:'center'});
     },
     lineupItem,autoSlots,choices:()=>choices||[],strike:result};
 }
 return {singleCast,predict,forecast,judexPreview,rod,staffAttack,mount};
})();

if(typeof module==='object'&&module.exports)module.exports=HansProjection;
