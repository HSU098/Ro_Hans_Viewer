'use strict';
const HansStrategy=(()=>{
 const clone=x=>JSON.parse(JSON.stringify(x));
 const num=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:d}):'待確認';
 const signed=n=>(n>0?'+':'')+num(n,2);
 const pct=(n,base)=>base>0?signed(100*(n/base-1))+'%':'待確認';
 const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
 function qualifiesForSet(set,piece){
   if(!set.pieces.some(group=>group.includes(piece.id)))return false;
   if(set.hell)return piece.tier===10&&['drop','exchange'].includes(piece.hellSource??'drop');
   return piece.tier>=set.min&&(set.min!==11||piece.tier===11);
 }
 // Keep the scale stable throughout a drag. Typed values and a pinned
 // break-even point can extend it beyond the selected preset.
 const plotLimits=[50,100,300,500,1000,2000,5000,10000,20000,50000,100000];
 function plotLimit(preset,amount,equal){
   const needed=Math.max(preset,amount,Number.isFinite(equal)?Math.min(100000,equal):0);
   return plotLimits.find(n=>n>=needed)??100000;
 }
 function pickPoint(ratio,limit){
   const scale=limit<=100?10:1;
   return Math.round(Math.max(0,Math.min(1,ratio))*limit*scale)/scale;
 }
 // Keep a one-step comparison as grade names, never as a saved DPS reading.
 // The old and new decks must be evaluated against the same skill and target.
 function changeRaid(rows,id,grade){
   const before=rows.filter(r=>!id||r.id===id);
   if(!before.length||before.every(r=>r.grade===grade))return null;
   return {before,after:before.map(r=>({...r,grade}))};
 }
 function priorDeck(outfit,change){
   if(!change?.after.every(row=>outfit.cards.picks.some(p=>
     p.id===row.id&&p.grade===row.grade&&p.copies===row.copies)))return null;
   const grades=new Map(change.before.map(p=>[p.id,p.grade]));
   const picks=outfit.cards.picks.map(p=>({...p,grade:grades.get(p.id)??p.grade}));
   return {...outfit,cards:{...outfit.cards,picks}};
 }
 // Include secondary-stat candidates when an equipped trigger benefits. A
 // direct-damage shortlist alone can discard every HP card for a mammoth build.
 function finalists(entries,deck){
   const ordered=entries.slice().sort((a,b)=>b.value-a.value);
   const result=new Set(ordered.slice(0,12));
   if(deck){
     const marked=new Set();
     for(const r of ordered.filter(r=>r.trigger)){
       const key=r.card?.id??r.title;
       if(!marked.has(key)&&marked.size<12){result.add(r);marked.add(key)}
     }
     for(const [key,on] of [['hp',deck.stomp>=0],['dot',deck.ifrit>=0||deck.sealed>=0],['flee',deck.gemini>=0],
       ['armor',deck.wootan>=0&&deck.region&&!deck.sharedCap]]){
       if(!on)continue;
       for(const r of ordered.filter(r=>r[key]>0).sort((a,b)=>b[key]-a[key]).slice(0,3))result.add(r);
     }
   }
   return [...result];
 }
 function sourceDelta(before,after,seconds){
   if(!before||!after||!(seconds>0))return;
   return Object.keys(before).map(key=>({key,dps:(after[key]-before[key])/seconds}))
     .filter(x=>Math.abs(x.dps)>=.005).sort((a,b)=>Math.abs(b.dps)-Math.abs(a.dps))[0];
 }
 // Only search a monotone stat interval, and verify the first integer that reaches the goal.
 function needed(value,target,max=1000000){
   const now=value(0);
   if(!Number.isFinite(now)||!Number.isFinite(target)||target<=0)return null;
   if(now>=target)return 0;
   let lo=0,hi=1;
   while(hi<max&&value(hi)<target){lo=hi;hi=Math.min(max,hi*2)}
   if(!(value(hi)>=target))return null;
   while(hi-lo>1){
     const mid=Math.floor((lo+hi)/2);
     if(value(mid)>=target)hi=mid;else lo=mid;
   }
   return hi;
 }
 // Enumerate compatible subsets for a small user-priced shortlist. Each subset
 // is projected from its own panel, so multiplying percentage pools is preserved.
 function portfolios(offers,budget,score){
   const rows=offers.filter(x=>Number.isFinite(x.cost)&&x.cost>0).slice(0,12);
   let best={list:[],cost:0,score:score([])};
   function visit(i,list,cost){
     for(let j=i;j<rows.length;j++){
       const row=rows[j],spent=cost+row.cost;
       if(spent>budget)continue;
       const next=list.concat(row),value=score(next);
       if(value>best.score||value===best.score&&spent<best.cost)best={list:next,cost:spent,score:value};
       visit(j+1,next,spent);
     }
   }
   visit(0,[],0);
   const order=[],rest=best.list.slice();
   while(rest.length){
     const prior=score(order);
     rest.sort((a,b)=>(score(order.concat(b))-prior)/b.cost-(score(order.concat(a))-prior)/a.cost);
     order.push(rest.shift());
   }
   return {...best,order};
 }
 function mount({api,projection,catalog,lab,apply,capture,save,gear}){
   const g=window.HansGuide,{el,btn,select}=g,app=window.HansApp;
   const data=catalog.cards,rules=catalog.combat;
   const byId=new Map(data.cards.map(c=>[c.id,c]));
   const wrap=document.createElement('div');wrap.className='hg hs';lab.after(wrap);
   const fields=new Map(),panels=new Map();
   function panel(id,title){
     const p=el(wrap,'details');panels.set(id,p);el(p,'summary',title);
     return p;
   }
   const line=p=>el(p,'div',null,'hg-row');
   const note=(p,t)=>el(p,'p',t,'hg-note');
   function control(p,key,title,values,initial){
     const label=el(p,'label',title);
     const n=Array.isArray(values)?select(label,title,values):el(label,'input');
     if(!Array.isArray(values)){
       n.type='number';n.inputMode='decimal';n.min=0;n.max=values;n.step='any';n.setAttribute('aria-label',title);
     }
     if(initial!==undefined)n.value=initial;
     fields.set(key,n);return n;
   }
   const report=(p,key,value,cls)=>{
     const item=el(p,'div',null,'hs-pair');el(item,'span',key);el(item,'strong',value,cls);return item;
   };
   function meter(p,title,n,maximum,label,tone){
     const row=el(p,'div',null,'hs-metric');
     report(row,title,label);
     const rail=el(row,'div',null,'hs-rail');
     el(rail,'div',null,tone).style.width=(maximum>0?Math.min(100,Math.max(0,100*n/maximum)):0)+'%';
   }
   function valid(p){return [...p.querySelectorAll('input[type=number]')].every(n=>n.disabled||n.closest('.hs-compare')||n.value!==''&&n.validity.valid)}
   const battle=panel('combat','單招與連動實戰模擬 · 卡片觸發與傷害占比');
   if(api.dungeonsOnly)battle.open=true;
   const live=document.querySelector('#calculator .hp-live-output');
   const total=live?el(live.parentElement,'div',null,'hs-total'):null;
   const intro=note(battle,'依照技能、目標與目前插卡試算。');
   const config=line(battle);
   const duration=control(config,'duration','戰鬥時間',[[30,'30 秒'],[60,'60 秒'],[180,'180 秒']],60);
   const between=control(config,'gap','其他多段技能間隔 ms',5000,0);
   const delay=control(config,'delay','其他技能首擊延遲 ms',5000,0);
   const venomHits=control(config,'venomHits','塗毒期間每秒有效物理命中',100,1);
   venomHits.min=.01;venomHits.parentElement.hidden=venomHits.disabled=true;
   const extra=line(api.panel.base);extra.classList.add('ability-extras');
   extra.addEventListener('input',()=>{invalidate();app.remember()});
   const dot=control(extra,'dot','卡片外持續傷害 %',100000,0);
   const hp=control(extra,'hp','額外最大 HP 加成 %',100000,0);
   const flee=control(extra,'flee','裝備詞綴閃避 %',100000,0);
   const armor=control(extra,'armor','額外護甲（不含已列入的加成）',100000,0);
   const burnCrit=control(config,'burnCrit','縱火魔',[[0,'未啟用'],[1,'啟用燃燒爆擊']]);
   const rodBox=el(battle,'div',null,'hs-rod');
   const rodLine=line(rodBox);
   const rodMode=control(rodLine,'rod','法杖普攻',[['auto','依主手自動判斷'],['panel','假設持杖 · 依面板'],['fixed','自訂每發實傷'],['off','不計普攻']]);
   const rodFirst=control(rodLine,'rodFirst','首次命中 ms',30000,500);
   const rodDamage=control(rodLine,'rodDamage','每發實傷（已含增傷）',1e24,100);
   const rodInterval=control(rodLine,'rodInterval','間隔 ms（0 依急速）',180000,0);
   const rodDouble=control(rodLine,'rodDouble','法杖雙重',[['role','依角色雙重'],['single','固定每次一發']]);
   const rodNote=note(rodBox,'');
   const plotControls=document.createElement('div');
   plotControls.className='hs-plot-controls';
   const plotMode=control(plotControls,'hpMode','比較方式',[['same','等量比較'],['pin','固定全域傷害']]);
   const step=control(plotControls,'hpStep','比較加成（百分點）',100000,10);
   const target=control(plotControls,'hpTarget','全域傷害（百分點）',100000,10);
   const scale=control(plotControls,'hpRange','拖曳範圍',plotLimits.map(n=>[n,'0 – '+num(n)]));
   function showField(n,show){
     n.parentElement.hidden=n.disabled=!show;
   }
   const rodJobs=new Map();
   function staffState(s){
     const weapon=s.item.setup?.weapon,held=gear.weaponType(weapon)==='法杖';
     const job=s.link.jobId;
     if(!rodJobs.has(job))rodJobs.set(job,gear.options('武器',job).some(w=>gear.weaponType(w)==='法杖'));
     const eligible=held||!weapon&&rodJobs.get(job);
     if(!eligible)return {hidden:true};
     if(rodMode.value==='off')return {hint:'僅計所選技能和卡片觸發，保留裝備屬性。'};
     if(!held&&rodMode.value==='auto')return {hint:'尚未裝備法杖。可選「假設持杖」使用目前面板，或填入每發實傷。'};
     const t=window.HansTalents.profile(s.link.jobId,HansProjection.rod);
     if(t.infused)return {hint:'元素附魔已取代普通魔法彈，附魔攻擊待確認，未列入。'};
     const shot=HansProjection.staffAttack(s,t,HansModel,HansRaid,api.elements);
     if(!shot)return {hint:'法杖的目標倍率或面板待確認，未列入。'};
     const fixed=rodMode.value==='fixed';
     const staff={...shot,first:+rodFirst.value};
     if(fixed){
       staff.damage=+rodDamage.value;staff.crit=0;
       if(+rodInterval.value>0)staff.interval=+rodInterval.value;
       if(rodDouble.value==='single')staff.repeat=0;
     }
     return {staff,fixed,held};
   }
   function syncStaff(s){
     const state=s?.long||s?.status?.proc?staffState(s):{hidden:true},a=state.staff;
     rodBox.hidden=!!state.hidden;
     showField(rodFirst,!!a);
     for(const field of [rodDamage,rodInterval,rodDouble])showField(field,!!state.fixed);
     rodNote.textContent=!a?state.hint||'':
       (state.held?s.item.setup.weapon.name:'未裝主手，假設持法杖')+' · '+
       (state.fixed?'固定實傷，不另擲爆擊或套增傷':'一般 '+num(a.damage)+' / 爆擊 '+num(a.critical))+
       ' · 間隔 '+num(a.interval,2)+' ms · 雙重 '+num(a.repeat*100)+'%。首擊時間含飛行，請按距離調整。';
   }
   const trigger=btn(config,'重新模擬',renderBattle);
   const outcome=el(battle,'div');outcome.setAttribute('aria-live','polite');
   const modeOf=s=>s.mode||api.battle(s.boss).id;
   function additions(s){
     return {dot:+dot.value,hp:+hp.value,flee:+flee.value,
       gearHP:HansBattle.equipmentHP(s.item.setup,HansDefense,catalog.gear.frontier,modeOf(s)),
       gearArmor:HansBattle.equipmentArmor(s.item.setup,HansDefense,catalog.gear.frontier,modeOf(s)),armor:+armor.value};
   }
   function scenario(s){
     return HansBattle.inputs(s,rules,modeOf(s),{...additions(s),mark:s.item.t.mark||0,staff:staffState(s).staff,
       burnCrit:burnCrit.value==='1',seconds:+duration.value,interval:+between.value,delay:+delay.value,...HansBattle.timing(s.item.s.id)});
   }
   const labels={direct:'技能直擊',poison:'已結算中毒',bleed:'已結算流血',staff:'法杖普攻',burn:'已結算燃燒',pillar:'地獄火柱',stomp:'冰原踐踏',pharaoh:'法老詛咒',gemini:'雙子殘影',
     wootan:'古代伍坦 · 岩甲重擊',packet:'白素貞 · 紅包增傷'};
   const rosters=new Map();
   const multi=document.createElement('section');
   multi.className='hg hs-lineup';multi.setAttribute('aria-label','單場技能組合');
   projection.strike.before(multi);
   const toolbar=line(multi),counter=el(toolbar,'strong');
   btn(toolbar,'跟隨上方',()=>{cancelSuggestion();rosters.delete(projection.current()?.link.jobId);updateSlots();app.remember()});
   btn(toolbar,'清空',()=>setSlots([]));
   const slotBox=el(multi,'div',null,'hs-slots');
   const slots=Array.from({length:6},(_,i)=>{
     const box=el(slotBox,'div'),n=el(box,'span',String(i+1));
     n.setAttribute('aria-hidden','true');
     const picker=select(box,'第 '+(i+1)+' 招',[]);
     picker.onchange=()=>setSlots(slots.map(s=>s.value));
     return picker;
   });
   const tabs=line(multi),description=el(tabs,'strong');
   const period=select(tabs,'組合試算秒數',[['all','全部秒數'],...[5,10,30,60].map(t=>[t,t+' 秒'])]);
   const suggest=btn(tabs,'推薦技能',recommendSkills);
   btn(tabs,'單招卡裝推薦',()=>{smart.open=true;smart.scrollIntoView({block:'center'})});
   const suggestion=el(multi,'div',null,'hs-suggest');
   let requestId=0;
   function cancelSuggestion(){
     requestId++;suggest.disabled=false;suggestion.replaceChildren();
   }
   period.onchange=()=>{cancelSuggestion();paintRows();app.remember()};
   let cumulative=false,displayRows=null,signature='';
   const avgBtn=btn(tabs,'平均 DPS',()=>{cumulative=false;paintRows();app.remember()});
   const dmgBtn=btn(tabs,'累計傷害',()=>{cumulative=true;paintRows();app.remember()});
   const breakdown=el(multi,'div',null,'hs-breakdown');
   breakdown.setAttribute('aria-live','polite');
   const explain=el(multi,'details');
   el(explain,'summary','計算方式與卡片歸屬');
   note(explain,'每欄從開場累計到指定秒數，平均 DPS 為累計傷害除以秒數。共用同一目標、配點、面板、裝備與插卡。上方單招可調整各招同技增傷及發數，手動選好組合後不隨單招切換。');
   note(explain,'Φ 代表由這一擊觸發的卡片追加傷害。例：其他技能先命中 7 次，讚頌打出第 8 擊，這次踐踏歸在「讚頌 Φ 猛瑪」。猛瑪取所有有效命中的移動平均。常駐加成已計入各招，追加傷害不重複觸發。');
   note(explain,'假設同一目標持續存活且全中，開場約 0.4 秒開始，各招獨立計冷卻、詠唱與雙重。同時命中按欄位順序處理。迴旋與十字撕裂斬依已選技能連動。法杖普攻及額外加成沿用下方實戰設定。未核對的段距暫按同時命中，走位、擊殺重置、額外增益聯動及伺服器減傷待確認。');
   function setSlots(ids){
     const job=projection.current()?.link.jobId;
     if(!job)return;
     cancelSuggestion();rosters.set(job,ids.slice(0,6));updateSlots();app.remember();
   }
   function syncSlots(s){
     multi.hidden=!s;
     if(!s)return;
     const choices=projection.choices(),saved=rosters.get(s.link.jobId);
     const ids=saved||[s.link.skillId,s.partner?.skillId];
     const sig=JSON.stringify([s.link.jobId,ids,choices.map(c=>[c.s.id,c.t.learned,c.enabled])]);
     if(signature===sig)return;
     signature=sig;
     const names=new Map(api.jobs.map(j=>[j.id,j.name]));
     const entries=choices.map(({s:skill,t,enabled})=>{
       const status=!t.learned?'（尚未學習）':['hindsight','auto_shadow_spell'].includes(skill.id)?'（追擊）':!enabled&&skill.unit!=='中毒'&&skill.id!=='signum_crucis'?'（輔助／待確認）':'';
       return [skill.id,skill.name+status+' · '+names.get(skill.job)];
     });
     slots.forEach((slot,i)=>{
       slot.replaceChildren(new Option('未選擇',''));
       for(const [id,name] of entries){
         const option=new Option(name,id);
         option.disabled=ids.includes(id)&&id!==ids[i];slot.append(option);
       }
       slot.value=ids[i]||'';
     });
     counter.textContent='單場技能組合 · '+slots.filter(n=>n.value).length+' / 6'+(saved?'':' · 自動');
   }
   const effectLabels={stomp:'猛瑪',pharaoh:'法老王',gemini:'雙子星',burn:'伊夫燃燒',ignite:'封印伊夫燃燒',pillar:'封印伊夫火柱',wootan:'古代伍坦',packet:'白素貞'};
   function paintRows(){
     avgBtn.setAttribute('aria-pressed',String(!cumulative));dmgBtn.setAttribute('aria-pressed',String(cumulative));
     if(!displayRows)return;
     const {result:r,rows,p}=displayRows;
     const visible=r.horizons.map(t=>period.value==='all'||+period.value===t);
     const table=document.createElement('table');
     table.classList.toggle('one-period',period.value!=='all');
     table.setAttribute('aria-label',cumulative?'各技能累計傷害':'各技能平均 DPS');
     const heading=el(el(table,'thead'),'tr');
     for(const text of ['傷害來源',...r.horizons.filter((_,i)=>visible[i]).map(t=>t+' 秒')])el(heading,'th',text).scope='col';
     const body=el(table,'tbody');
     for(const {title,damage,kind} of [{title:'合計',damage:r.totals,kind:'total'},...rows]){
       const tr=el(body,'tr',null,'lineup-'+kind);
       el(tr,'th',title).scope='row';
       damage.forEach((d,i)=>{
         if(!visible[i])return;
         const value=cumulative?d:d/r.horizons[i],full=num(value,2);
         const cell=el(tr,'td',value>=100000000?num(value/1e8,2)+'億':value>=10000?num(value/1e4,2)+'萬':num(value,1));
         cell.title=full;cell.setAttribute('aria-label',full);
       });
     }
     const old=breakdown.querySelector('table');
     if(old)old.replaceWith(table);else breakdown.prepend(table);
     breakdown.querySelector('.hs-counts')?.remove();
     const seconds=+period.value||60,counts=r.triggers[r.horizons.indexOf(seconds)],warnings=[];
     if(seconds===60&&r.events.ripperCasts)warnings.push('撕裂消耗 '+num(r.events.spent)+' 層');
     if(p.stomp>=0)warnings.push('猛瑪踐踏 '+num(counts.stomp)+' 次');
     if(p.pharaoh>=0)warnings.push('法老引爆 '+num(counts.pharaoh)+' 次');
     if(p.gemini>=0)warnings.push('雙子複製 '+num(counts.gemini)+' 下');
     if(p.sealed>=0)warnings.push('地獄火柱 '+num(counts.pillar)+' 次');
     if(warnings.length)table.after(el(breakdown,'p',seconds+' 秒 · '+warnings.join(' · '),'hg-note hs-counts'));
   }
   function skillProfile(id){
     const source=projection.lineupItem(id);
     if(!source)return;
     const {item,status}=source;
     // A poison zone, enchantment or triggered bolt emits no initial impact. Supply a clock only.
     const base=source.long?source:{...source,x:{normalHit:0,criticalHit:0,count:1},long:{cycle:status.cd+item.result.cast}};
     const p=scenario(base);
     if(!p)return;
     if(!HansBattle.timing(id)&&id!==projection.current().link.skillId){p.interval=0;p.delay=0}
     p.physical=['近戰物理','遠程物理'].includes(item.s.stat);
     return p;
   }
   async function recommendSkills(){
     cancelSuggestion();
     if(!projection.current()?.targetReady||!valid(battle)){note(suggestion,'請先確認目標及能力值。');return}
     const stamp=requestId,seconds=Number(period.value)||60;
     const names=new Map(projection.choices().filter(r=>r.t.learned).map(r=>[r.s.id,r.s.name]));
     const progress=note(suggestion,'正在比較 '+seconds+' 秒的組合 DPS…');
     suggest.disabled=true;
     try{
       const pool=Array.from(names.keys(),skillProfile).filter(p=>p&&!p.pattern?.manual&&(!p.proc?.basic||p.staff)),selected=[];
       let best=0;
       while(pool.length&&selected.length<6){
         let index=-1;
         for(const [i,p] of pool.entries()){
           if(i%3===0)await new Promise(resolve=>setTimeout(resolve,0));
           if(stamp!==requestId)return;
           const r=HansBattle.lineup([...selected,p],rules,HansModel,32);
           if(!r)continue;
           const score=r.dps[r.horizons.indexOf(seconds)];
           if(score>best){best=score;index=i}
         }
         if(index<0)break;
         selected.push(...pool.splice(index,1));
       }
       if(!selected.length){progress.textContent='尚無可推薦的攻擊技能。請確認配點，或手動選入需指定接觸條件的招式。';return}
       const ids=selected.map(p=>p.skill),result=HansBattle.lineup(selected,rules,HansModel);
       progress.textContent=seconds+' 秒推薦 · '+num(result.dps[result.horizons.indexOf(seconds)],1)+' DPS';
       el(suggestion,'strong',ids.map(id=>names.get(id)).join('、'));
       note(suggestion,'固定目前配裝與能力值，每輪加入預估提升最多的一招，至多六招。已計入可模擬的卡片觸發，未學習、僅有命中上限、需假設接觸次數或公式待確認的技能不參與。逐招挑選可能漏掉需同時搭配的組合。');
       btn(suggestion,'套用推薦組合',()=>setSlots(ids));
     }finally{if(stamp===requestId)suggest.disabled=false}
   }
   function updateSlots(){
     const s=projection.current();syncSlots(s);
     displayRows=null;breakdown.replaceChildren();paintRows();
     if(!s)return;
     const ids=slots.map(n=>n.value).filter(Boolean),profiles=[],skipped=[],names=new Map();
     description.textContent='開場至指定秒數';
     if(!ids.length){note(breakdown,'選擇 1～6 招，或按「跟隨上方」帶入目前技能。');return}
     if(!valid(battle)||!s.targetReady){note(breakdown,'請檢查輸出目標與實戰設定。');return}
     for(const id of ids){
       const choice=projection.choices().find(x=>x.s.id===id);
       if(!choice)continue;
       const name=choice.s.name;
       const p=skillProfile(id);
       if(!p){
         skipped.push(name+(!choice.t.learned?'（尚未學習）':['counter_kick','auto_counter'].includes(id)?'（請設定受擊間隔）':HansModel.buffTime[id]?'（僅估效果時間）':'（輔助效果或公式待確認）'));continue;
       }
       profiles.push(p);names.set(id,name);
     }
     const result=profiles.length?HansBattle.lineup(profiles,rules,HansModel):null;
     if(result){
       const rows=[];
       names.set('atk_rod','法杖普攻');
       for(const [id,name] of names){
         const own=result.rows.filter(r=>r.id===id);
         if(id==='atk_rod'&&!own.length)continue;
         const direct=own.find(r=>r.key==='direct'||r.key==='staff');
         const zero=result.horizons.map(()=>0);
         if(direct||!own.length)rows.push({title:name,damage:direct?.damage||zero,kind:'skill'});
         if(profiles[0].stomp>=0&&direct&&!own.some(r=>r.key==='stomp')){
           rows.push({title:name+' Φ 猛瑪',damage:zero,kind:'card'});
         }
         for(const row of own){
           if(row===direct)continue;
           const card=effectLabels[row.key];
           rows.push({title:name+(card?' Φ '+card:' · '+(row.key==='spell'?'追擊期望':row.key==='poison'?'中毒':'流血')),damage:row.damage,kind:card?'card':'dot'});
         }
       }
       description.textContent=skipped.length?'已計 '+profiles.length+' 招 · 部分結果':'開場至指定秒數';
       displayRows={result,rows,p:profiles[0]};paintRows();
     }else if(profiles.length)note(breakdown,'此組合的時間或數值超出可模擬範圍，待確認。');
     if(skipped.length)note(breakdown,'未計入 · '+skipped.join('、'));
     if(!result)return;
     const p=profiles[0];
     if(p.pending.length||p.duneyrr>=0||p.wootan>=0&&(!p.region||p.sharedCap))note(breakdown,'部分卡片效果或啟動條件待確認，僅納入已核對的效果。');
     for(const row of profiles)if(row.proc)note(breakdown,names.get(row.skill)+' · '+(row.proc.basic?(row.staff?'只計法杖普攻，45% 機率。':'未加入法杖普攻，無可估算的普攻追擊。'):'以技能直擊和法杖命中估算 20% 追擊，最短間隔 0.15 秒。')+'延遲 0.15 秒，假設目標存活。追擊只列基準期望，隨機屬性、爆擊及再觸發卡片待確認。');
     for(const row of profiles)if(row.pattern?.note)note(breakdown,names.get(row.skill)+' · '+row.pattern.note);
     if(profiles.some(row=>row.mark))note(breakdown,'標記命中後對後續攻擊生效，取較高加成。詛咒爆炸與艾斯帕另檢查靈魂詛咒，龍尾與神之雷鎚另檢查標記。');
     if(profiles.some(p=>p.poison?.buff))note(breakdown,'塗毒依所選物理技能的實際命中時點估算，未加入其他普攻。');
   }
   function staffReport(p,x){
     const raw=HansBattle.simulate({...p,staff:null},rules,HansModel);
     if(!raw)return;
     const box=el(outcome,'div',null,'hs-insight');
     const delta=x.dps-raw.dps;
     report(box,'計入法杖後的總 DPS',signed(delta)+(raw.dps>0?'（'+pct(x.dps,raw.dps)+'）':''),delta<0?'hg-down':'hg-up');
     note(box,'法杖命中 '+num(x.events.staffHits)+' 次，含雙重追加 '+num(x.events.staffRepeats)+' 發。比較時只切換普攻，裝備和技能維持相同。');
     const row=(label,a,b)=>report(box,label,(Number.isFinite(a)?num(a):'—')+' → '+(Number.isFinite(b)?num(b):'—'));
     if(p.stomp>=0){
       row('踐踏次數',raw.events.stomps,x.events.stomps);
       row('平均每踩傷害',raw.sources.stomp/raw.events.stomps,x.sources.stomp/x.events.stomps);
       row('猛瑪 DPS',raw.sources.stomp/x.seconds,x.sources.stomp/x.seconds);
     }
     row('總 DPS',raw.dps,x.dps);
   }
   let settlePlot;
   function balanceReport(s,p,x){
     const box=el(outcome,'div',null,'hs-insight hs-compare');
     el(box,'strong','目前配裝 · 最大 HP 與全域傷害');
     el(box,'a','看改⁵猛瑪的讚頌左右線 HP 曲線 →','hs-branch-link').href='./myths.html#myths/mammoth';
     const share=HansBattle.hpTradeoff(p,x)?.share;
     note(box,'目前最大 HP 加成 '+signed(p.hp)+'% · 踐踏占總傷 '+num(100*(share||0),2)+'%。');
     if(!share){note(box,'這段時間內沒有踐踏傷害，提高 HP 暫時沒有輸出收益。');return}
     box.append(plotControls);
     const legend=el(box,'div',null,'hs-legend');
     function series(kind,title){
       const cell=el(legend,'div',null,kind);
       const name=el(cell,'span',title);
       const value=el(cell,'b'),gain=el(cell,'small');
       return (amount,dps)=>{
         name.textContent=title+' +'+num(amount,2);
         value.textContent=num(dps)+' DPS';
         gain.textContent=pct(dps,x.dps);
       };
     }
     const hpValue=series('hs-maxhp','最大 HP'),dmgValue=series('hs-dmg','全域傷害');
     const plot=el(box,'div',null,'hs-plot');
     plot.setAttribute('aria-hidden','true');
     const ymax=el(plot,'span',null,'hs-ymax'),ymid=el(plot,'span',null,'hs-ymid');
     el(plot,'span','0%','hs-yzero');
     const graph=document.createElementNS('http://www.w3.org/2000/svg','svg');
     plot.append(graph);
     function segment(cls){
       const path=document.createElementNS(graph.namespaceURI,'line');
       path.setAttribute('class',cls);graph.append(path);
       return (start,y1,y2,end=100)=>{
         path.setAttribute('x1',start+'%');path.setAttribute('x2',end+'%');
         path.setAttribute('y1',y1+'%');path.setAttribute('y2',y2+'%');
       };
     }
     const drawFlat=p.hp<0?segment('hs-maxhp'):null;
     const drawHp=segment('hs-maxhp'),drawDmg=segment('hs-dmg');
     const crossing=el(plot,'i',null,'hs-cross');
     const cursor=el(plot,'div',null,'hs-cursor');
     const hpDot=el(cursor,'i',null,'hs-maxhp'),dmgDot=el(cursor,'i',null,'hs-dmg');
     const slider=el(box,'input',null,'hs-range');
     slider.type='range';slider.min=0;slider.step='any';
     const axis=el(box,'div',null,'hs-xaxis');
     el(axis,'span','0');
     const xLabel=el(axis,'span'),xMax=el(axis,'span');
     const verdict=el(box,'div',null,'hs-verdict'),summary=note(box,'');
     const snap=btn(box,'移到平衡點',()=>{
       if(!(equal>0&&equal<=+step.max))return;
       if(!pinned()){target.value=step.value;plotMode.value='pin'}
       choose(+equal.toFixed(2));
     });
     const hint=note(box,'');
     const error=note(box,'');
     // The general damage pool is additive, but custom staff damage is fixed.
     // Sample the actual loadout at the far end rather than scaling all hits.
     let limit,edge,anchor,top,equal;
     const globalDps=amount=>{
       if(!amount)return x.dps;
       const next=forecast(s,{delta:{general:amount}});
       return next&&HansBattle.simulate(scenario(next),rules,HansModel)?.dps;
     };
     const gain=dps=>100*(dps/x.dps-1);
     const y=dps=>100-Math.max(0,Math.min(100,100*gain(dps)/top));
     const pinned=()=>plotMode.value==='pin';
     function draw(fast){
       clearTimeout(settlePlot);
       const pin=pinned(),amount=+step.value,other=pin?+target.value:amount;
       showField(target,pin);
       const label=pin?'最大 HP（百分點）':'比較加成（百分點）';
       step.parentNode.firstChild.data=label;step.setAttribute('aria-label',label);
       slider.setAttribute('aria-label','拖曳調整'+label);
       if([step,target].some(n=>!n.disabled&&(!n.value||!n.validity.valid))){
         error.textContent='請輸入 0 到 100,000 的加成。圖表保留上次有效數值。';return;
       }
       error.textContent='';
       const fixed=pin?(anchor?.amount===other?anchor.dps:globalDps(other)):null;
       if(pin)anchor={amount:other,dps:fixed};
       const match=pin?HansBattle.hpToMatch(p,x,fixed):null;
       const max=plotLimit(+scale.value,amount,match);
       scale.value=max;
       if(max!==limit||pin!==box.classList.contains('hs-pinned')){
         limit=max;edge=pin?null:globalDps(max);
         box.classList.toggle('hs-pinned',pin);
       }
       const ceiling=pin?fixed:edge;
       const high=HansBattle.hpTradeoff(p,x,max).dps;
       if(!Number.isFinite(ceiling)){error.textContent='加成後的傷害待確認。';return}
       const estimate=HansBattle.hpTradeoff(p,x,amount);
       // Keep the live DOM and the pointer capture intact. At rest both
       // readouts are re-simulated with the same trials and integer procs.
       const a=fast?estimate.dps:amount?HansBattle.simulate({...p,hp:p.hp+amount},rules,HansModel)?.dps:x.dps;
       const b=pin?fixed:fast?x.dps+(edge-x.dps)*amount/max:globalDps(other);
       if(!Number.isFinite(a+b)){error.textContent='加成後的傷害待確認。';return}
       hpValue(amount,a);dmgValue(other,b);
       const peak=Math.max(.02,gain(high),gain(ceiling));
       const tick=10**Math.floor(Math.log10(peak));
       top=Math.ceil(peak*1.05/tick)*tick;
       ymax.textContent='+'+num(top,2)+'%';ymid.textContent='+'+num(top/2,2)+'%';
       const floor=100*Math.min(1,Math.max(0,-p.hp/max));
       if(drawFlat)drawFlat(0,100,100,floor);
       drawHp(floor,100,y(high));
       drawDmg(0,pin?y(fixed):100,y(ceiling));
       cursor.style.left=100*amount/max+'%';
       hpDot.style.top=y(a)+'%';dmgDot.style.top=y(b)+'%';
       slider.max=max;slider.value=amount;
       slider.setAttribute('aria-valuetext',num(amount,2)+' 個百分點');
       xLabel.textContent=pin?'拖曳調整最大 HP（百分點）':'拖曳調整兩項加成（百分點）';
       xMax.textContent=num(max,0);
       equal=pin?match:HansBattle.hpToMatch(p,x,b);
       const visible=equal>0&&equal<=max;
       crossing.hidden=!pin||!visible;
       if(!crossing.hidden){crossing.style.left=100*equal/max+'%';crossing.style.top=y(fixed)+'%'}
       snap.hidden=!(equal>0&&equal<=+step.max);
       snap.textContent=pin?'移到平衡點':'固定全域傷害，查看平衡點';
       const diff=Math.abs(a-b);
       const same=diff<.005||pin&&equal>0&&Math.abs(amount-equal)<.0051;
       verdict.textContent=(fast?'預估 · ':'')+(same?'兩者輸出相近':(a>b?'最大 HP':'全域傷害')+'方案多 '+num(diff,2)+' DPS');
       summary.textContent='踐踏傷害約 '+signed(estimate.stompPct)+'%。'+(equal>0?
         '全域傷害 +'+num(other,2)+' 個百分點 ≈ 最大 HP +'+num(equal,2)+' 個百分點。':'');
       hint.textContent=pin?'金色虛線固定全域傷害。沿綠線拖曳，交點代表兩者的總 DPS 相同。':'兩種方案各加相同百分點。縱軸為總 DPS 增幅，未計生存收益。';
       if(fast)settlePlot=setTimeout(()=>draw(false),130);
     }
     function choose(value){
       step.value=value;
       step.dispatchEvent(new Event('input',{bubbles:true}));
     }
     box.oninput=e=>{
       e.stopPropagation();
       if(e.target===slider)step.value=pickPoint(+slider.value/limit,limit);
       if(e.target===scale&&+step.value>+scale.value)step.value=scale.value;
       if(e.target===plotMode&&pinned())target.value=step.value||0;
       draw(true);
     };
     slider.onchange=()=>draw(false);
     slider.onkeydown=e=>{
       const direction={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];
       if(!direction)return;
       e.preventDefault();
       choose(+Math.max(0,Math.min(limit,+step.value+direction*(e.shiftKey?.1:1))).toFixed(2));
     };
     function drag(e){
       const rect=plot.getBoundingClientRect();
       if(rect.width)choose(pickPoint((e.clientX-rect.left)/rect.width,limit));
     }
     // Delay touch selection so a vertical scroll does not change the build.
     let touchStart=null;
     plot.onpointerdown=e=>{
       if(!e.isPrimary||e.button!==0||!limit)return;
       plot.setPointerCapture(e.pointerId);
       touchStart=e.pointerType==='touch'?e.clientX:null;
       if(touchStart==null)drag(e);
     };
     plot.onpointermove=e=>{
       if(!plot.hasPointerCapture(e.pointerId)||touchStart!=null&&Math.abs(e.clientX-touchStart)<5)return;
       touchStart=null;drag(e);
     };
     plot.onpointerup=e=>{
       if(!plot.hasPointerCapture(e.pointerId))return;
       if(touchStart!=null)drag(e);
       plot.releasePointerCapture(e.pointerId);draw(false);
     };
     draw(false);
   }
   function renderBattle(){
     clearTimeout(settlePlot);
     if(total)total.textContent='';
     const s=projection.current();
     outcome.replaceChildren();
     const status=s?.status;
     venomHits.parentElement.hidden=venomHits.disabled=!status?.buff;
     updateSlots();
     if(status&&!s.long){
       if(status.kind==='buff'){
         report(outcome,'理論覆蓋率',num(status.coverage*100)+'%');
         if(status.proc){note(outcome,'請在六招組合查看追擊期望。需搭配'+(status.proc.basic?'法杖普攻':'其他攻擊')+'才有追擊傷害。');return}
         note(outcome,'假設附近一直有合適目標，且每次冷卻結束後成功施放。只估效果時間，觸發追擊、控制抗性與其他技能的增幅待確認。');return;
       }
       const cards=HansBattle.deck(s.item.setup?.plan.applied||[],rules,modeOf(s));
       const row=valid(battle)&&HansBattle.poisonWindow(status,+duration.value,s.item.stat.actual?.dot??(cards.dot+(+dot.value)),+venomHits.value);
       if(!row){note(outcome,'請確認命中頻率與持續傷害欄位。');return}
       if(total)total.textContent='單招 '+duration.value+' 秒 · 中毒 '+num(row.dps)+' DPS';
       report(outcome,'中毒 DPS',num(row.dps));report(outcome,'期間毒傷',num(row.damage));
       report(outcome,'施毒次數 / 結算跳數',num(row.applications)+' / '+num(row.ticks));report(outcome,'最高同來源層數',row.peak+' 層');
       note(outcome,(status.buff?'假設增益期間按設定頻率持續命中。':'假設目標全程留在範圍內。每次持續 '+num(status.duration)+' 秒。')+
         '僅估算這項毒傷。未套用直擊爆擊、卡片追加傷害或其他毒源，特殊目標減傷、屬性與首尾跳點待確認。');return;
     }
     if(s?.item.result?.pattern?.counter&&!s.item.stat.incoming){note(outcome,'請設定受擊間隔，才能估算反擊次數與 DPS。');return}
     if(!s?.long){note(outcome,'請先學習技能並確認輸出目標。若此招尚無傷害模型，實戰數字待確認。');return}
     if(!valid(battle)){note(outcome,'請檢查數字範圍，沒有額外加成時填 0。');return}
     const p=scenario(s);
     const x=HansBattle.simulate(p,rules,HansModel);
     if(!x){note(outcome,'這組段數或循環超出可模擬範圍，結果待確認。');return}
     showGradeDps(s,x);
     if(total){
       const sources=x.damage-(x.sources.direct+x.sources.staff+(x.sources.poison||0)+(x.sources.bleed||0));
       total.textContent=(s.partner?'雙招連動 ':'單招 ')+num(x.seconds)+' 秒 · '+num(x.dps)+' DPS'+(sources>1e-7?' · 卡片 '+num(100*sources/x.damage)+'%':p.poison?' · 含中毒':x.sources.bleed?' · 含流血':' · 直擊');
     }
     const head=el(outcome,'div',null,'hs-head');
     for(const [k,v] of [['期間平均 DPS',x.dps],['期間總傷害',x.damage],['有效命中',x.events.hits+x.events.staffHits]]){
       const box=el(head,'div');el(box,'small',k);el(box,'b',num(v));
     }
     if(s.context?.training){
       const training=el(outcome,'div',null,'hs-insight');
       el(training,'strong','修煉場 · 滿血木樁');
       report(training,'最後 5 秒 DPS',num(x.lastFiveDps));
       report(training,'單下最高傷害（各場平均）',num(x.peakHit));
       note(training,'單人測試，不組隊、無傭兵。木樁保持滿血，不觸發斬殺。');
     }
     const visible=Object.entries(labels).filter(([k])=>x.sources[k]||k==='direct'||p[k]>=0&&['pharaoh','gemini','stomp','packet'].includes(k)||
       k==='wootan'&&p.wootan>=0&&p.region&&!p.sharedCap||k==='burn'&&(p.ifrit>=0||p.sealed>=0)||k==='pillar'&&p.sealed>=0);
     for(const [k,name] of visible){
       meter(outcome,name,x.sources[k],x.damage,num(x.sources[k])+' · '+num(x.damage>0?100*x.sources[k]/x.damage:0)+'%','hs-'+k);
     }
     const ev=x.events;
     if(p.blades){
       const line=el(outcome,'div',null,'hs-insight');
       el(line,'strong','迴旋計數 · 開場 0 層');
       if(p.blades.skills[0])report(line,'迴旋斬 · '+num(ev.cutterCasts)+' 次，雙重 '+num(ev.cutterEcho)+' 次',num(ev.cutDamage/x.seconds)+' DPS');
       if(p.blades.skills[1])report(line,'十字撕裂斬 · '+num(ev.ripperCasts)+' 次，雙重 '+num(ev.ripperEcho)+' 次',num(ev.slashDamage/x.seconds)+' DPS');
       note(line,'累積 '+num(ev.generated)+' 層，消耗 '+num(ev.spent)+' 層（雙重消耗 '+num(ev.echoSpent)+'），溢出 '+num(ev.wasted)+' 層，結束剩 '+num(ev.remaining)+' 層。兩招依命中順序共用卡片計數。');
     }
     note(outcome,'技能施放 '+num(ev.casts)+' 次 · 技能雙重 '+num(ev.repeat)+' 輪 · 直擊爆擊 '+num(ev.crits+ev.staffCrits)+' 下 · 火柱 '+num(ev.pillars)+' 次 · 踐踏 '+num(ev.stomps)+' 次');
     if(p.wootan>=0||p.duneyrr>=0||p.packet>=0){
       const box=el(outcome,'div',null,'hs-insight');
       el(box,'strong','卡片傷害分項');
       if(p.wootan>=0||p.duneyrr>=0){
         report(box,s.item.stat.actual?.armor!=null?'實際護甲':'已計入護甲 '+num(p.armor-Number(armor.value),3)+' · 手動 +'+num(+armor.value,3),'合計 '+num(p.armor,3));
         note(box,'護甲採計有效插卡與已確認的裝備加成。若有其他來源，只填差額。岩甲重擊依平均單次傷害結算，不增加命中次數。');
       }
       if(p.wootan>=0)note(box,'古代伍坦防禦者 · '+rules.tiers[p.wootan]+' · '+
         (!p.region?'限無際篇章，此模式不觸發。':p.sharedCap?'與其他特效共用上限，實際分配待確認。未併入伍坦追擊，其他來源按單獨效果估算。':
           '每 10 擊追加一次，護甲最多採計 120 點。共 '+num(ev.wootan)+' 次，追加 '+num(x.sources.wootan)+'。'));
       if(p.duneyrr>=0)note(box,'杜尼爾 · '+rules.tiers[p.duneyrr]+' · 伺服器是否啟用待確認。若啟用，第 11、21… 擊合計可追加 '+num(ev.rocks)+' 次，約 '+num(x.rockPreview)+' 傷害。僅供參考，未計入 DPS。');
       if(p.packet>=0)note(box,'新年・白素貞 · '+rules.tiers[p.packet]+' · '+(p.dragon?'龍蛇賀歲每 15 秒':'每 20 秒')+
         '隨機取得紅包。期間 '+num(ev.packets)+' 包，平均 '+num(ev.packetHits,2)+' 次主攻擊獲得下擊強化。增傷只列多出的傷害，回血不計。');
       el(box,'a','對照審判之光與三張卡片的觸發條件 →','hs-branch-link').href='./myths.html#myths/judex';
     }
     if(p.staff)staffReport(p,x);
     if(p.stomp>=0)balanceReport(s,p,x);
     if(p.pharaoh>=0)note(outcome,(p.pharaohHero?'英雄・':'')+'法老王 · '+rules.tiers[p.pharaoh]+' · 詛咒引爆 '+num(ev.explosions)+' 次。單一目標 5 層引爆，僅計王本身受到的傷害。');
     if(p.gemini>=0)note(outcome,(p.geminiHero?'英雄・':'')+'雙子星 · '+rules.tiers[p.gemini]+' · 啟動 '+num(ev.shadows)+' 次，複製 '+num(ev.copies)+' 下。閃避加成 '+num(p.flee)+'%，只計命中觸發，不假設成功閃避或套裝超頻。');
     if(x.trials>1)note(outcome,'固定亂數取樣 '+x.trials+' 場。單場總傷害第 10 至 90 百分位約 '+num(x.low)+' 至 '+num(x.high)+'。');
     const branches=window.HansTalents.alternatives(s.link.jobId,s.item.s);
     if(branches.length>1){
       const comparison=el(outcome,'details');
       el(comparison,'summary','比較左右分支 · 含目前卡片觸發');
       comparison.ontoggle=()=>{
         if(!comparison.open||comparison.childElementCount>1)return;
         const rows=[];
         for(const {t,path,label,points} of branches){
           const other=forecast(s,{talent:t});
           const x=other&&HansBattle.simulate(scenario(other),rules,HansModel);
           if(!x)continue;
           const side=path.endsWith('.a')?'左線':path.endsWith('.b')?'右線':'分支';
           const title=side+'「'+label+'」';
           rows.push({title,side,x});report(comparison,title+' · '+points+' 點',num(x.dps)+' DPS');
           note(comparison,'技能直擊 '+num(x.sources.direct)+(x.sources.poison?' · 中毒 '+num(x.sources.poison):'')+(x.sources.bleed?' · 流血 '+num(x.sources.bleed):'')+(p.staff?' · 法杖 '+num(x.sources.staff):'')+' · 燃燒與火柱 '+num(x.sources.burn+x.sources.pillar)+
             ' · 踐踏 '+num(x.sources.stomp)+'（'+num(x.events.stomps)+' 次） · 法老 '+num(x.sources.pharaoh)+' · 雙子 '+num(x.sources.gemini)+
             (x.sources.wootan?' · 伍坦 '+num(x.sources.wootan):'')+(x.sources.packet?' · 紅包 '+num(x.sources.packet):''));
         }
         rows.sort((a,b)=>b.x.dps-a.x.dps);
         if(rows.length<2)note(comparison,'可用分支不足，效果待確認。');
         else{
           const [a,b]=rows;
           note(comparison,a.x.dps===b.x.dps?'這組條件下輸出相同。':'這組條件優先選 '+a.title+'，期間 DPS '+pct(a.x.dps,b.x.dps)+'。');
           if(p.stomp>=0&&a.x.dps>b.x.dps){
             const hp=HansBattle.hpToMatch(p,b.x,a.x.dps);
             if(hp>0)note(comparison,'固定'+a.side+'，只提高'+b.side+'的最大 HP，總加成約需達到 '+signed(p.hp+hp)+'% 才能追平總 DPS。換卡若影響其他屬性，請重新試算。');
           }
         }
         note(comparison,'兩線沿用目前角色雙重及其餘配裝，各自假設專屬分支點滿。請另確認前置限制，取樣結果接近時建議延長模擬。');
       };
     }
     if(p.ifrit>=0||p.sealed>=0){
       const tags=[p.ifrit>=0?'伊夫 '+rules.tiers[p.ifrit]:'',p.sealed>=0?'封印伊夫 '+rules.tiers[p.sealed]:'',p.ifrit>=0&&p.sealed>=0?'焰王已啟用':''].filter(Boolean);
       report(outcome,tags.join(' / '),'持續傷害 +'+num(p.dot,2)+'%');
       note(outcome,'結束時未燒完約 '+num(x.unpaid)+'，尚未併入火柱的爆擊基數約 '+num(x.unspent)+'，均未列入期間總傷。'+
         (p.burnCrit?'燃燒逐跳以角色爆擊期望計入。':'')+
         (p.sealed>=0&&!p.area?'技能不屬於範圍攻擊，無法觸發火柱。':'')+
         (p.mode==='worldBoss'?'世界王不計火柱累積及爆率連動。':''));
     }
     if(p.stomp>=0)note(outcome,'猛瑪 '+rules.tiers[p.stomp]+' · 最大 HP 加成 '+num(p.hp,2)+'%'+(s.item.stat.actual?.hp!=null?'（實際值）':'（含裝備與套裝 '+signed(p.gearHP)+'%）')+'。每 8 次正傷害直擊觸發，跨輪保留計數。'+(p.mode!=='normal'?'本模式踐踏減半。':''));
     const chart=el(outcome,'details');el(chart,'summary','傷害時間軸 · 每格 '+num(x.seconds/12)+' 秒');
     const totals=x.bins.map(b=>Object.values(b).reduce((a,b)=>a+b,0)),max=Math.max(...totals);
     x.bins.forEach((bin,i)=>{
       const row=el(chart,'details');const title=el(row,'summary',num(i*x.seconds/12)+'–'+num((i+1)*x.seconds/12)+' 秒　'+num(totals[i]));
       const rail=el(title,'div',null,'hs-rail');
       for(const [key,label] of visible){
         el(rail,'div',null,'hs-'+key).style.width=(max?100*bin[key]/max:0)+'%';
         report(row,label,num(bin[key]));
       }
     });
     const warnings=[];
     if(s.item.setup.plan.extras.length)warnings.push('檢查孔位。'+(s.item.setup.plan.strict?'超過容量的卡片已排除。':'目前為自由試配，可能無法實際穿戴。'));
     if(p.poison)warnings.push('中毒另計，跳傷不計入卡片直擊次數。神格、額外毒源、目標特殊修正與首尾跳點待確認。');
     else if(x.sources.bleed)warnings.push('有流血天賦的命中才附加流血。每層維持 3 秒，最多 40 層，每 0.5 秒結算，不重複觸發卡片。首尾跳點待確認。');
     else if(![p.ifrit,p.sealed,p.stomp,p.pharaoh,p.gemini,p.wootan,p.packet,p.duneyrr].some(n=>n>=0))warnings.push('未插可模擬觸發的卡片，目前顯示直擊傷害。');
     if(p.duplicates.length)warnings.push(p.duplicates.join('、')+'同種效果只保留一份，常駐加成按實際張數計入。');
     if(s.match?.conditional||s.match?.pending)warnings.push('鍛造適用性待確認，沿用上方直擊設定。');
     if(s.item.stat.jobBoost?.pending)warnings.push(p.skill==='judex'?'審判之光的三倍連動待確認，實戰 DPS 只採用常駐增幅與可核對的卡片效果。':'職業強化另有條件或限制，未計入的連動傷害待確認。');
     if(p.skill==='shield_press'&&p.count>1)warnings.push('盾壓多段暫以同時命中推估，實際段距待確認。');
     if(s.match?.forgeBonus)warnings.push('直擊已計鍛造，卡片觸發依該次傷害推估，沒有再加一次鍛造。');
     if(p.pending.length)warnings.push('其他機制待確認或未計入，包括 '+p.pending.join('、')+'。保留可核對的常駐及已勾選條件。');
     if(p.mode!=='normal'||s.context.region)warnings.push('場次特有減傷、其他機制及無際特殊縮放待確認。');
     if(p.ifrit>=0||p.sealed>=0)warnings.push('燃燒依公開流程採 10 秒，每 0.5 秒一跳。伊夫卡面寫 3 秒，實際時長與續燒跳點待確認。');
     for(const warning of warnings)note(outcome,warning);
     note(outcome,'假設單一目標存活、全段命中、冷卻與詠唱結束後立即再放。'+
        (p.staff?'普通法杖每發一枚，與技能同毫秒命中時假設技能先結算。未計額外投射物。':'未計普攻。')+
        (p.blades?'每秒 60 步，初始等待 0.4 秒。先結算排定的迴旋，再處理出刀扣層，約 0.18 秒後命中。':
        p.skill==='adoramus'?'讚頌首擊約 0.35 秒，之後每 0.25 秒一道。'+(p.mark?'首擊後套用烙印，命中刷新 4 秒。':''):
        p.field?'法陣每秒一次，實際首尾跳點待確認。':HansBattle.timing(p.skill)?'首擊延遲 '+p.delay+' ms，段距 '+p.interval+' ms。':'無逐段時序時預設同時命中，可自行輸入延遲，時序待確認。')+
        '雙重追加假設延後 0.2 秒。未計齊爾擊殺退還、猛瑪餘震與其他獨立追擊。');
   }
   // Re-evaluate candidates without touching the shared stat controls or the skill tree.
   function forecast(s,{outfit,delta,level,offLevel,old,talent,cardsOnly=false}={}){
     const {link,boss}=s;
     const context={...s.context,delta,talent};
     const opts={...s.opts};
     let matchInput=s.matchInput;
     if(outfit){
       const preview=api.outfit.preview(link.jobId,{...s.context,boss,mode:modeOf(s)},outfit,old?.cards);
       if(preview.parts.entries.some(e=>e.reason)||preview.plan.extras.length&&(outfit.strict||preview.plan.strict))return;
       context.preview=preview;
     }
     // A card-only change keeps the live hand/forge selection, including a
     // simulated fully-punched weapon without a corresponding equipment row.
     if(s.matchInput&&!cardsOnly){
       const input=outfit?HansModel.withHands(s.matchInput,context.preview.parts):{...s.matchInput};
       if(level!==undefined)input.forgeLevel=level;
       if(offLevel!==undefined)input.offLevel=offLevel;
       if(old){
         input.legacy=!old.version.startsWith('0.33.');
         input.previous=true;
         if(/^0\.2\d\./.test(old.version)){input.forge='';input.forgeLevel=0}
       }
       const hit=HansModel.elementHit(api.elements,s.item.s,input);
       if(!hit)return;
       matchInput=input;
       opts.affinity=hit.multiplier;
     }
     const item=api.calculate(link,boss,context);
     if(old){
       const {skill,job}=old;
       item.stat={...item.stat,jobBoost:undefined};
       item.s={...item.s,value:skill[0],cd:skill[1],cast:skill[2],castKind:skill[3]};
       item.c={...item.c,normal:job[0],raid:job[1],factors:job[2]};
       item.result=HansModel.project(item.s,item.stat,item.t);
     }
     if(old&&s.partner)return; // A single historical skill row cannot reconstruct a pair.
     const long=HansProjection.forecast(item,opts,s.partner,api,context);
     if(!long)return;
     return {...s,item,opts,long,x:long,matchInput,status:HansModel.status(item,opts)};
   }
   const raidGrades=HansCards.raidGrades(data);
   const tools=el(wrap,'div',null,'hg hs hs-card-tools');
   const sockets=document.getElementById('sockets'),strike=document.querySelector('#calculator .hp-strike');
   const quick=el(tools,'section',null,'hs-card-grade');
   const top=line(quick);
   el(top,'strong','副本卡難度');
   const subject=select(top,'要調整的副本卡',[]);
   const undo=btn(top,'還原卡等',()=>{
     if(!lastChange)return;
     const changes=lastChange.before;
     lastChange=null;api.outfit.setRaidGrades(changes);
   });
   let lastChange,raidRows=[];
   const gradeBar=el(quick,'div',null,'hs-card-switch');
   gradeBar.setAttribute('role','group');gradeBar.setAttribute('aria-label','切換已插副本卡難度');
   const buttons=raidGrades.map(([grade,label])=>{
     const button=btn(gradeBar,label,()=>{
       const change=changeRaid(raidRows,+subject.value,grade);
       if(!change)return;
       lastChange=change;
       if(!api.outfit.setRaidGrades(change.after))lastChange=null;
     });
     button.dataset.grade=grade;
     if(label.includes(' ')){
       const [name,level]=label.split(' ');
       button.textContent=name+' ';el(button,'span',level);
     }
     return button;
   });
   const gradeDps=el(quick,'div',null,'hs-card-dps');
   gradeDps.setAttribute('role','status');
   const gradeHint=note(quick,'');
   const describe=rows=>{
     const grades=new Set(rows.map(r=>r.grade));
     const grade=rows[0]?.grade;
     return grades.size===1?raidGrades.find(g=>g[0]===grade)?.[1]||grade:'混合卡等';
   };
   function showGradeDps(s,x){
     if(quick.hidden||s.item.setup.plan.extras.length)return;
     const old=lastChange&&priorDeck(api.outfit.snapshot(),lastChange);
     const prior=old&&forecast(s,{outfit:old,cardsOnly:true});
     const before=prior&&HansBattle.simulate(scenario(prior),rules,HansModel)?.dps;
     const stat=num(x.dps,2)+' DPS';
     gradeDps.replaceChildren();
     const subjectLabel=!old?'':lastChange.before.length===1?
       ' · '+byId.get(lastChange.before[0].id).name:' · '+lastChange.before.length+' 種副本卡';
     el(gradeDps,'span',s.item.c.name+' · '+s.item.s.name+' · '+x.seconds+' 秒'+subjectLabel);
     if(!Number.isFinite(before)){
       el(gradeDps,'b',stat+(old?' · 差異待確認':''));return;
     }
     el(gradeDps,'b',describe(lastChange.before)+' '+num(before,2)+' → '+describe(lastChange.after)+' '+stat);
     el(gradeDps,'strong',signed(x.dps-before)+' DPS'+(before>0?'（'+pct(x.dps,before)+'）':''),
       x.dps>before?'hg-up':x.dps<before?'hg-down':'');
   }
   function highlightGrades(){
     const rows=raidRows.filter(r=>!+subject.value||r.id===+subject.value);
     for(const button of buttons)button.setAttribute('aria-pressed',
       String(rows.length>0&&rows.every(r=>r.grade===button.dataset.grade)));
     const limits=raidRows.some(r=>rules.pending.includes(r.id));
     gradeHint.textContent=rows.map(r=>byId.get(r.id).name+' ×'+r.copies+'（'+describe([r])+'）').join('、')+
       '。切換直接更新卡等，保留關卡難度。'+(limits?'另有副本卡特效未計入，實戰效益待確認。':'');
   }
   subject.onchange=highlightGrades;
   function syncGrades(s){
     // Use the same controls on both steps so focus, choices and undo survive navigation.
     const anchor=sockets&&!sockets.hidden?sockets.querySelector('.ho-rack'):strike;
     if(anchor&&anchor.nextElementSibling!==tools)anchor.after(tools);
     const outfit=api.outfit.snapshot();
     if(lastChange&&!priorDeck(outfit,lastChange))lastChange=null;
     raidRows=outfit.cards.picks.filter(r=>r.copies&&byId.get(r.id)?.category==='副本卡');
     quick.hidden=!raidRows.length;
     if(quick.hidden)return;
     const id=subject.value;
     subject.replaceChildren(new Option('全部已插副本卡',''));
     for(const r of raidRows)subject.append(new Option(byId.get(r.id).name,r.id));
     if(raidRows.length>1&&raidRows.some(r=>r.id===+id))subject.value=id;
     subject.hidden=raidRows.length<2;
     undo.hidden=!lastChange;
     highlightGrades();
     gradeDps.textContent=!s?.long?'請先學習並選擇可試算的技能。':
       s.item.setup.plan.extras.length?'孔位不足，超過容量的卡片未計入。':
       !valid(battle)?'請檢查實戰欄位。':'期間 DPS 待確認';
   }
   const smart=panel('smart','職業選卡推薦 · 部位、套裝與換裝');
   tools.append(smart);
   const contextNote=note(smart,'');
   const preferences=line(smart);
   const slotOptions=['武器','盾','頭飾','盔甲','披風','鞋','飾品'].map(k=>[k,k]);
   const cardPart=control(preferences,'cardPart','推薦部位',[['cards','全部卡片部位'],...slotOptions,['all','含裝備與套裝']]);
   const regularGrade=control(preferences,'regularGrade','候選卡等',[['改⁵','改⁵'],['原卡','原卡'],
     ...data.caps.map(x=>[x.value,x.label]),['saved','登記等級或原卡']]);
   const instanceGrade=control(preferences,'instanceGrade','候選副本卡',[...raidGrades,['saved','登記等級或原卡']],'地獄Ⅳ');
   const filters=line(smart);
   const goal=control(filters,'goal','目標',[['live','期間 DPS（含觸發）'],['burst','全中爆擊'],['hit','單段一般'],['crit','單段爆擊']]);
   const scope=control(filters,'owned','來源',[[0,'全部圖鑑'],[1,'只用已擁有']]);
   const strict=control(filters,'strict','孔位',[['follow','沿用試算'],['yes','符合實際孔位']]);
   const wanted=control(smart,'replace','缺卡找替代',[['','不限卡名']]);
   function loadChoices(){
     if(wanted.options.length>1)return;
     const list=document.createDocumentFragment();
     for(const c of data.cards)list.append(new Option(c.name,c.id));
     wanted.append(list);
   }
   function slotLabels(s){
     let plan=s?.item.setup?.plan;
     if(plan&&strict.value==='yes'&&plan.maxSockets){
       const state={...api.outfit.snapshot(),maxSockets:false};
       plan=api.outfit.preview(s.link.jobId,{...s.context,boss:s.boss,mode:modeOf(s)},state).plan;
     }
     for(const option of cardPart.options){
       const key=option.value;
       if(!slotOptions.some(([k])=>key===k))continue;
       const cap=plan?.capacity[key]||0,used=plan?.used[key]||0;
       option.disabled=!!plan&&!cap;
       option.textContent=key+(plan?' · '+(!cap?'無孔位':used>=cap?'換卡':(cap-used)+' 空孔'):'');
     }
     if(cardPart.selectedOptions[0]?.disabled){cardPart.value='cards';wanted.value=''}
   }
   strict.onchange=()=>slotLabels(projection.current());
   smart.ontoggle=()=>{if(smart.open){loadChoices();slotLabels(projection.current())}};
   wanted.onchange=()=>{const c=byId.get(+wanted.value);if(c)cardPart.value=c.slot==='任何部位'?'cards':c.slot};
   cardPart.onchange=()=>{wanted.value=''};
   scope.onchange=()=>{
     regularGrade.disabled=instanceGrade.disabled=scope.value==='1';
   };
   const run=btn(smart,'搜尋推薦',recommend);
   const ranking=el(smart,'div');ranking.setAttribute('aria-live','polite');
   const itemNames=new Map(catalog.gear.items.map(x=>[x.id,x.name]));
   let generation=0;
   async function recommend(){
     const s=projection.current(),stamp=++generation;
     ranking.replaceChildren();
     if(!s?.long||!valid(battle)){note(ranking,'請先選定已學會的技能，並檢查實戰欄位。');return}
     const base=api.outfit.snapshot();
     base.cards.picks=base.cards.picks.filter(p=>p.copies);
     if(strict.value==='yes'){base.strict=true;base.maxSockets=false}
     const live=goal.value==='live',target=byId.get(+wanted.value),cardsOnly=cardPart.value!=='all'||!!target;
     const deck=live?scenario(s):null;
     const part=slotOptions.some(([k])=>k===cardPart.value)?cardPart.value:'';
     const allowed=(kind,id)=>scope.value==='0'||g.has(kind,id);
     const selected=base.cards.picks,ids=new Set(selected.map(v=>v.id));
     const marks=new Set([4430,4487,4462,4276,4148,4978,4354,4641,4995]);
     if(s.context.region)marks.add(27298);
     const jobs=[],seen=new Set(),top=[];
     const slot=id=>byId.get(id)?.slot;
     const direct=s=>s.x[({burst:'criticalFull',hit:'normalHit',crit:'criticalHit'})[goal.value]]??s.long.dps;
     const evaluate=(o,trials=0)=>{
       const next=forecast(s,{outfit:o,cardsOnly});
       if(!next)return;
       const sample=live&&trials?HansBattle.simulate(scenario(next),rules,HansModel,trials):null;
       const value=live&&trials?sample?.dps:direct(next);
       if(!Number.isFinite(value))return;
       const sets=next.item.setup.set.rows.filter(r=>r.active).map(r=>r.name);
       for(const set of next.item.setup.parts.sets||[]){
         if(set.hell&&set.tiers.some(t=>t.active))sets.push(set.name+' '+set.count+' 件');
       }
       return {value,free:next.item.setup.plan.extras.length,sets,
         sources:sample?.sources};
     };
     const prior=evaluate(base,live?160:0);
     if(!prior){note(ranking,'目前配裝不相容、孔位不足或循環待確認。請先檢查裝備與插卡。');return}
     const tier=c=>HansCards.suggestedGrade(data,c,scope.value==='1'?'saved':regularGrade.value,
       scope.value==='1'?'saved':instanceGrade.value,g.grade(c.id));
     function plus(o,id){
       HansLab.addCard(o,data,id,tier(byId.get(id)));return true;
     }
     const add=(category,title,edit,trigger=false,card)=>jobs.push({category,title,edit,trigger,card});
     for(const c of data.cards){
       if(ids.has(c.id)||part&&c.slot!==part||!allowed('card',c.id)||target&&(c.slot!==target.slot||c.id===target.id))continue;
       const grade=tier(c),label=raidGrades.find(g=>g[0]===grade)?.[1]||grade;
       const name=c.name+' · '+c.slot+' · '+label;
       const trigger=marks.has(c.id);
       if(!target||!ids.has(target.id))add('加卡',name,o=>plus(o,c.id),trigger,c);
       for(const p of selected){
         if(target&&target.id!==p.id||slot(p.id)!==c.slot)continue;
         add('換卡',byId.get(p.id).name+' → '+name,o=>{
           const old=o.cards.picks.find(x=>x.id===p.id&&x.copies);
           if(!old)return false;
           old.copies--;
           return plus(o,c.id);
         },trigger,c);
       }
     }
     if(!cardsOnly){
       // Fill one compatible item per set group. Never move a two-hander or
       // overwrite a chosen set piece to fabricate an additional threshold.
       const available=new Map();
       for(const slot of gear.slots)for(const item of gear.options(slot,s.link.jobId,base.gear)){
         if(!allowed('gear',item.id))continue;
         if(!available.has(item.id))available.set(item.id,[]);
         available.get(item.id).push({slot,item});
       }
       for(const set of gear.sets){
         const worn=base.gear.filter(e=>qualifiesForSet(set,e));
         const used=new Set(worn.map(e=>e.slot));
         const missing=set.pieces.filter(group=>!worn.some(e=>group.includes(e.id)));
         const edits=[];
         for(const group of missing){
           const found=group.flatMap(id=>available.get(id)||[]).filter(e=>!used.has(e.slot));
           const pick=found.find(e=>!base.gear.some(x=>x.slot===e.slot))||found[0];
           if(!pick)continue;
           edits.push(pick);used.add(pick.slot);
           const count=set.pieces.length-missing.length+edits.length;
           if(!set.tiers.some(t=>t.pieces===count))continue;
           const plan=edits.slice();
           add('裝備套裝',set.name+' · '+count+' 件',o=>{
             for(const {item,slot} of plan)HansLab.equip(o,gear,s.link.jobId,item,{tier:set.min},slot);
             return true;
           });
         }
       }
       for(const set of data.sets){
         const missing=set.cards.filter(id=>!ids.has(id));
         if(!missing.length||!missing.every(id=>allowed('card',id)))continue;
         add('套裝',set.name+' · 補 '+missing.length+' 種',o=>{
           for(const id of missing){
             if(!plus(o,id))return false;
             if(!o.strict)continue;
             const preview=api.outfit.preview(s.link.jobId,{...s.context,boss:s.boss,mode:modeOf(s)},o);
             if(preview.plan.extras.length){
               const old=o.cards.picks.find(x=>x.copies&&slot(x.id)===slot(id)&&!set.cards.includes(x.id));
               if(!old)return false;
               old.copies--;
             }
           }
           return true;
         },set.cards.some(id=>marks.has(id)));
       }
       for(const where of gear.slots)for(const item of gear.options(where,s.link.jobId,base.gear)){
         if(!allowed('gear',item.id)||base.gear.some(x=>x.id===item.id&&x.slot===where))continue;
         add('換裝',where+' → '+item.name,o=>{HansLab.equip(o,gear,s.link.jobId,item,{},where);return true});
       }
     }
     const status=note(ranking,'準備比較…');
     run.disabled=true;
     function check(job,source=base,category=job.category){
       const o=clone(source);
       try{if(!job.edit(o))return}catch{return}
       o.cards.picks=o.cards.picks.filter(p=>p.copies);
       const key=JSON.stringify([o.gear.map(x=>[x.id,x.slot]),o.cards.picks.map(p=>[p.id,p.copies])]);
       if(seen.has(category+key))return;seen.add(category+key);
       const result=evaluate(o);
       if(!result)return;
       const item={...job,...result,category,o};
       if(job.card){
         const index=data.tiers[job.card.tier].indexOf(tier(job.card));
         for(const k of ['hp','dot','flee','armor'])item[k]=rules[k]?.[job.card.id]?.[index]||0;
       }
       top.push(item);
     }
     try{
       for(let i=0;i<jobs.length;i++){
         if(i%28===0){
           status.textContent='檢查職業、部位與套裝 '+i+' / '+jobs.length;
           await pause();if(stamp!==generation)return;
         }
         check(jobs[i]);
       }
       function best(list,n){
         return list.sort((a,b)=>b.value-a.value).slice(0,n);
       }
       const pool=[];
       for(const category of ['加卡','換卡','套裝','裝備套裝','換裝']){
         const entries=top.filter(x=>x.category===category);
         pool.push(...finalists(entries,deck));
       }
       async function score(list){
         if(!live)return;
         for(const [i,row] of list.entries()){
           if(i%3===0){
             status.textContent='複核觸發與期間傷害 '+i+' / '+list.length;
             await pause();if(stamp!==generation)return;
           }
           const sample=evaluate(row.o,160);row.value=sample?.value??-1;row.sources=sample?.sources;
         }
       }
       await score(pool);if(stamp!==generation)return;
       if(!cardsOnly){
         const proposals=best(pool.filter(x=>x.category==='加卡'||x.category==='換卡'),5);
         const starters=['套裝','裝備套裝','換裝'].flatMap(k=>best(pool.filter(x=>x.category===k),3));
         const start=top.length;
         for(const first of starters)for(const second of proposals){
           check({...second,title:first.title+' ＋ '+second.title},first.o,'組合');
         }
         const combos=top.slice(start);
         await score(combos);if(stamp!==generation)return;
         pool.push(...combos);
       }
       const useful=pool.filter(r=>r.value>=0),winner=best(useful,1)[0];
       const unit=live?' DPS':' 傷害';
       status.textContent=s.item.c.name+' · '+s.item.s.name+' · 目前 '+num(prior.value)+unit+'。已檢查 '+jobs.length+' 種單項候選。'+
         (live?'依直擊與觸發卡分組初選，再用 '+duration.value+' 秒實戰情境複核 '+useful.length+' 組。':'沿用目前目標，爆發以一輪全段爆擊比較。')+
         ' 只列候選中的前段結果，未窮舉所有組合。';
       if(target)note(ranking,'找「'+target.name+'」的同部位替代卡。若已裝備，先換下一張再比。');
       if(!winner){note(ranking,'查無可用配置。請確認已登記的收藏、實際孔位與職業。');return}
       el(ranking,'strong',winner.value>prior.value?'優先比較 '+winner.title+' · '+pct(winner.value,prior.value):'這批候選沒有提升，建議保留原配裝。','hg-up');
       note(ranking,(cardsOnly?'每組加一張新卡或同部位換一張，維持原裝備、套裝條件與目前配點。':
         '換裝以未強化品比較，套裝採最低適用階級。地獄套裝以地獄 V 掉落的 T10 部件比較，同外觀的其他來源不計件。武器沿用目前鍛造條件。')+
         '已排除孔位不足的組合。'+(live?'期間 DPS 計入已支援的追擊與法杖設定。':'只比較技能直擊。')+'未建模的卡片特效待確認。');
       // Start with the advertised candidate so its assumptions and trial
       // button are immediately visible on a small screen.
       for(const category of new Set([winner.category,'換卡','套裝','裝備套裝','組合','加卡','換裝'])){
         const list=best(useful.filter(x=>x.category===category),3);
         if(!list.length)continue;
         el(ranking,'h3',category==='換卡'?'同部位替換候選':category+'候選');
         for(const r of list){
           const row=el(ranking,'div',null,'hg-item'),text=el(row,'div');
           el(text,'b',r.title);el(text,'small',num(r.value)+unit+' · '+pct(r.value,prior.value)+(r.free?' · 缺孔，僅供試配':'')+(r.sets.length?' · '+r.sets.join('、'):''));
           const impact=sourceDelta(prior.sources,r.sources,+duration.value);
           if(impact)el(text,'small','主要變化 · '+labels[impact.key]+' '+signed(impact.dps)+' DPS');
           if(r.card&&rules.pending.includes(r.card.id))el(text,'small','此卡另有未計入的特效，實際效益待確認。');
           const diff=el(text,'details');el(diff,'summary','查看配裝');
           note(diff,r.o.gear.map(x=>itemNames.get(x.id)+' '+(x.tier===12?'T10・無際':x.tier===11?'T10・第五章':'T'+x.tier)).join('、')||'未穿裝備');
           note(diff,r.o.cards.picks.map(x=>byId.get(x.id).name+' '+x.grade+' ×'+x.copies).join('、')||'未裝卡片');
           btn(row,'試用',()=>{
             const b=capture();b.calculator.outfit=r.o;
             apply(b,'已試用「'+r.title+'」，可在方案區復原。');
           });
         }
       }
     }finally{if(stamp===generation)run.disabled=false}
   }
   const invest=panel('invest','投資順序 · 預算、目標傷害與溢出曲線');
   const money=line(invest);
   const budget=control(money,'money','總預算',1e12,0);
   const aim=control(money,'aim','目標傷害',1e30,0);
   const focus=control(money,'focus','指標',[['dps','直擊 DPS'],['normalHit','單段一般'],['criticalHit','單段爆擊'],['criticalFull','全中爆擊']]);
   const choices=[['atk',100,'物攻'],['matk',100,'魔攻'],['general',10,'全域傷害'],['crit',5,'爆率'],['critical',10,'爆傷'],['repeat',5,'雙重'],['castHaste',5,'詠唱加速'],['haste',5,'急速'],['forge',1,'主手鍛造'],['offForge',1,'副手鍛造']];
   note(invest,'每種升級最多選一次。請填入相同單位的成本，0 表示不比較。鍛造填下一級成功所需的預期總成本。此區比較職業技能本身，未加獨立追擊。');
   const prices=el(invest,'div',null,'hs-prices');
   const offers=choices.map(([key,n,label])=>{
     const title=label+' +'+n+(['atk','matk','forge','offForge'].includes(key)?'':'%');
     const input=control(prices,'price-'+key,title,1e12,0);
     return {key,n,title,input};
   });
   const forgeNote=note(invest,'');
   const useFee=btn(invest,'帶入鍛造預期點數',()=>{
     const s=projection.current();
     for(const [key,n] of [['forge',s?.next],['offForge',s?.nextOff]]){
       const price=api.elements.forge.levels[n];
       if(price?.rate)offers.find(x=>x.key===key).input.value=Number((price.kafra*100/price.rate).toFixed(2));
     }
     advice.replaceChildren();
   });
   const calc=btn(invest,'分析投資',analyse);
   const advice=el(invest,'div');
   function analyse(){
     advice.replaceChildren();
     const s=projection.current();if(!s?.long||!valid(invest)){note(advice,'請確認技能、預算與面板。');return}
     const value=x=>x?.long?.[focus.value];
     const start=value(s);
     const score=list=>{
       const delta={},opts={delta};
       for(const {key,n} of list)if(key==='forge')opts.level=s.next;else if(key==='offForge')opts.offLevel=s.nextOff;else delta[key]=n;
       return value(forecast(s,opts));
     };
     const items=offers.filter(r=>r.key==='forge'?s.next:r.key==='offForge'?s.nextOff:true).map(r=>({...r,cost:+r.input.value}));
     const best=portfolios(items,+budget.value,score);
     report(advice,'目前 '+focus.selectedOptions[0].textContent,num(start));
     if(best.list.length){
       report(advice,'建議順序',best.order.map(x=>x.title).join(' → '),'hg-up');
       report(advice,'預估合計成本 '+num(best.cost),num(best.score)+' · '+pct(best.score,start));
       note(advice,'以預算內整組重算後的最高輸出選案，再按每一步的邊際效益排序。');
     }else note(advice,'預算內沒有可提升的已定價項目。');
     const priced=items.filter(x=>x.cost>0).map(x=>({...x,after:score([x])})).sort((a,b)=>(b.after-start)/b.cost-(a.after-start)/a.cost);
     for(const i of priced)report(advice,i.title+' · '+pct(i.after,start),'每百成本 '+signed(100*(i.after-start)/i.cost));
     if(priced.length&&valid(battle)){
       const baseline=HansBattle.simulate(scenario(s),rules,HansModel,96)?.dps;
       const rows=[];
       for(const {key,n,title,cost} of priced){
         const next=forecast(s,key==='forge'?{level:s.next}:key==='offForge'?{offLevel:s.nextOff}:{delta:{[key]:n}});
         if(!next)continue;
         const dps=HansBattle.simulate(scenario(next),rules,HansModel,96)?.dps;
         if(dps>baseline)rows.push({title,cost,dps,gain:(dps-baseline)/cost});
       }
       rows.sort((a,b)=>b.gain-a.gain);
       const pick=rows.find(r=>r.cost<=+budget.value);
       el(advice,'h3','含卡片觸發 · 單項投資');
       note(advice,'沿用 '+duration.value+' 秒戰鬥設定，分別比較一次升級。上方整組預算以所選直擊指標為準。');
       if(pick)report(advice,'預算內每點成本效果最佳',pick.title+' · '+pct(pick.dps,baseline),'hg-up');
       else note(advice,baseline==null?'此情境的戰鬥結果待確認。':'預算內沒有提升期間 DPS 的單項。');
       for(const row of rows.slice(0,3))report(advice,row.title+' · '+num(row.dps)+' DPS','每百成本 '+signed(row.gain*100)+' DPS');
     }
     if(+aim.value>0){
       el(advice,'h3','達標還缺多少？');
       if(start>=+aim.value)note(advice,'目前已達標。');
       else for(const [key,,label] of choices.slice(0,3)){
         const n=needed(i=>score([{key,n:i}]),+aim.value);
         report(advice,'只提高'+label,n==null?'不適用或超出範圍，待確認':'+'+num(n)+(key==='general'?'%':''));
       }
       note(advice,'分別反推最少整數增量，其他條件不變。未檢查裝備是否能提供此數值。');
     }
     el(advice,'h3','溢出與門檻');
     note(advice,s.item.stat.ov?'套用目前填入的溢出係數與上限，伺服器設定待確認。':'只計爆率溢出，雙重、詠唱與穿透的額外溢出未開啟。');
     for(const [key,label] of [['crit','爆率'],['repeat','雙重'],['pierce','穿透'],['castHaste','詠唱加速']]){
       const values=[0,5,10,15,20,25,30,40,50].map(n=>({n,y:score([{key,n}])}));
       const top=Math.max(...values.map(x=>x.y));
       const d=el(advice,'details');el(d,'summary',label+'　+10% 時 '+pct(values[2].y,start)+' · +50% 時 '+pct(top,start));
       for(const {n,y} of values)meter(d,label+' +'+n+'%',y,top,num(y)+' · '+pct(y,start),'hs-direct');
     }
   }
   const history=panel('history','改版前後 · 同配裝傷害對照');
   const historical=control(history,'historical','起始快照',[['','前一次核對']]);
   const compare=btn(history,'比較改版影響',compareEdition),changed=el(history,'div');
   let versions,restoreEdition;
   async function loadEditions(){
     const info=await g.editions();
     if(versions)return;
     if(info.versions.at(-1).version!==api.version)throw Error('版本不同');
     versions=info.versions;
     historical.replaceChildren();
     for(const v of versions.slice(0,-1).reverse())historical.add(new Option(v.label,v.hash));
     if(versions.slice(0,-1).some(x=>x.hash===restoreEdition))historical.value=restoreEdition;
   }
   history.ontoggle=()=>{
     if(history.open)loadEditions().catch(()=>note(changed,'快照待確認，請檢查連線或更新離線版本。'));
   };
   async function compareEdition(){
     changed.replaceChildren();compare.disabled=true;
     try{
       await loadEditions();
       const s=projection.current();
       if(!s?.long||!valid(battle))return note(changed,'請先選定已學習的技能，並確認實戰模擬條件。');
       const i=versions.findIndex(v=>v.hash===historical.value),v=versions[i];
       const skill=v.skills[s.item.s.id],job=v.jobs[s.item.c.id],current=s.item.s;
       if(!job||!skill||!Number.isFinite(skill[0])||skill[4]!==current.stat||skill[5]!==current.area||
          skill[6]!==current.model||skill[7]!==current.job)throw Error();
       const cards=new Map();
       for(const ver of versions.slice(i+1).reverse())for(const [id,row] of ver.reverse)cards.set(id,row);
       const outfit=api.outfit.snapshot();
       if(outfit.gear.some(e=>e.hellSource||gear.sets.some(set=>set.hell&&qualifiesForSet(set,e))))
         return note(changed,'舊版沒有地獄套裝。請先移除這些部件再比同一配裝，跨版效益待確認。');
       const prev=forecast(s,{outfit,old:{skill,job,cards,version:v.version}});
       if(!prev)throw Error();
       el(changed,'h3',v.label+' → '+versions.at(-1).label+' · '+s.item.s.name);
       for(const [k,title] of [['normalHit','單段一般'],['criticalFull','全中爆擊'],['dps','直擊 DPS']]){
         const a=prev.long[k],b=s.long[k];report(changed,title,num(a)+' → '+num(b)+' · '+pct(b,a));
       }
       if(v.fire){
         const a=HansBattle.simulate(scenario(prev),{...rules,...v.fire},HansModel);
         const b=HansBattle.simulate(scenario(s),rules,HansModel);
         if(a&&b)for(const [title,aa,bb] of [['期間 DPS',a.dps,b.dps],['燃燒與火柱',a.sources.burn+a.sources.pillar,b.sources.burn+b.sources.pillar]]){
           report(changed,title,num(aa)+' → '+num(bb)+(aa>0?' · '+pct(bb,aa):''));
         }
       }else note(changed,'舊版卡片觸發待確認。');
       note(changed,'舊版不套用 V0.34.0 職業增幅與指定法術鍛造。V0.33.1 及更早使用當時的屬性規則，V0.31.x 僅無際隨武器攻擊計主手基礎鍛造，V0.29.x 以前不加算鍛造。其餘沿用現行天賦、配裝與目標，舊版完整實戰待確認。');
     }catch{note(changed,'舊版技能、卡片等級或相容性待確認。請檢查快照版本與配裝。')}
     finally{compare.disabled=false}
   }
   let timer;
   function invalidate(){
     generation++;run.disabled=false;ranking.replaceChildren();advice.replaceChildren();changed.replaceChildren();
     const s=projection.current();
     cancelSuggestion();syncSlots(s);
     displayRows=null;breakdown.replaceChildren();
     syncStaff(s);
     if(s){
       const a=additions(s),cards=HansBattle.deck(s.item.setup?.plan.applied||[],rules,modeOf(s));
       api.panel.show(s,{hp:cards.hp+a.hp+a.gearHP,dot:cards.dot+a.dot,flee:cards.flee+a.flee,armor:cards.armor+a.armor+a.gearArmor});
     }
     syncGrades(s);
     if(smart.open)slotLabels(s);
     contextNote.textContent=s?.long?s.item.c.name+' · '+s.item.s.name+' · '+s.target+
       '。依目前天賦、面板、持武及孔位重算。只用已擁有時採登記卡等，未登記等級以原卡計。'+
       (Object.keys(s.item.stat.actual||{}).length?'已填實際值的欄位在換裝時固定。若要比較這些欄位的變化，請先清空對應實際值。':''):'請先到天賦樹學習技能，再至輸出試算選擇目標。';
     intro.textContent=s?s.item.c.name+' · '+s.item.s.name+' · '+s.target+' · 採用目前天賦與配裝。':'請先選擇技能。';
     const fees=[];
     for(const [key,hand,n] of [['forge','主手',s?.next],['offForge','副手',s?.nextOff]]){
       const input=offers.find(x=>x.key===key).input;
       const fee=api.elements.forge.levels[n];
       input.disabled=!fee;
       if(key==='offForge')input.parentElement.hidden=!fee;
       if(fee)fees.push(hand+'下一級 +'+n+' · 成功率 '+fee.rate+'% · 平均 '+num(fee.kafra*100/fee.rate)+' 卡普拉點數');
     }
     useFee.hidden=!fees.length;
     forgeNote.textContent=fees.length?fees.join('。')+'。未含屬性石成本，可另填含材料的總成本。':'此目標沒有可算的下一級鍛造，已排除鍛造投資。';
     between.parentElement.hidden=delay.parentElement.hidden=!!s?.item.result?.pattern||s?.item.s.id==='signum_crucis'||!!HansBattle.timing(s?.item.s.id);
     clearTimeout(timer);clearTimeout(settlePlot);outcome.replaceChildren();
     if(total)total.textContent='';
     if(battle.open||total||!quick.hidden)timer=setTimeout(renderBattle,160);
   }
   battle.ontoggle=()=>{clearTimeout(timer);if(battle.open||total||!quick.hidden)renderBattle()};
   projection.observe(invalidate);invalidate();
   smart.addEventListener('input',()=>{generation++;run.disabled=false;ranking.replaceChildren()});
   wrap.addEventListener('input',e=>{
     if(invest.contains(e.target))advice.replaceChildren();
     else if(smart.contains(e.target))return;
     else if(history.contains(e.target))changed.replaceChildren();
     else invalidate();
   });
   app.listen('deactivate',()=>{cancelSuggestion();clearTimeout(timer);clearTimeout(settlePlot);generation++;run.disabled=false});
   app.listen('activate',()=>{if(battle.open||total||!quick.hidden)renderBattle()});
   app.persist('strategy',()=>({rosters:Object.fromEntries(rosters),cumulative,period:period.value,values:Object.fromEntries([...fields].map(([k,n])=>[k,k==='historical'&&!versions?restoreEdition||'':n.value])),
     opened:[...panels].filter(([,d])=>d.open).map(([id])=>id)}),saved=>{
     rosters.clear();signature='';cumulative=saved.cumulative===true;
     period.value=['5','10','30','60'].includes(saved.period)?saved.period:'all';
     for(const {id} of api.jobs){
       const slots=saved.rosters?.[id];
       if(!Array.isArray(slots))continue;
       const used=new Set();
       rosters.set(id,slots.slice(0,6).map(k=>{
         if(typeof k!=='string'||!k||used.has(k)||!api.canLink(id,k))return '';
         used.add(k);return k;
       }));
     }
     restoreEdition=saved.values?.historical;
     if(saved.values?.replace)loadChoices();
     for(const [k,n] of fields){
       const v=saved.values?.[k];
       if(typeof v!=='string')continue;
       if(n.options?[...n.options].some(o=>o.value===v):v!==''&&Number.isFinite(+v)&&+v>=0&&+v<=+n.max)n.value=v;
     }
     if(Array.isArray(saved.opened))for(const [id,d] of panels)d.open=saved.opened.includes(id);
     scope.onchange();
     invalidate();
   });
 }
 return {needed,portfolios,plotLimit,pickPoint,changeRaid,priorDeck,finalists,sourceDelta,qualifiesForSet,mount};
})();
if(typeof module==='object'&&module.exports)module.exports=HansStrategy;
