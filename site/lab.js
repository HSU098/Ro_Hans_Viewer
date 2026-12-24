'use strict';
// Use the calculator's own projection for both saved results and hypothetical changes.
const HansLab=(()=>{
 const metrics={normalHit:'一般單段',criticalHit:'爆擊單段',normalFull:'一般全中',criticalFull:'爆擊全中',cd:'冷卻秒數',dps:'平均 DPS'};
 const copy=x=>JSON.parse(JSON.stringify(x));
 const fmt=n=>Number.isFinite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:2}):'待確認';
 function costOrder(rows){
   return rows.filter(x=>x.gain>0&&Number.isFinite(x.cost)&&x.cost>0)
     .sort((a,b)=>b.gain/b.cost-a.gain/a.cost);
 }
 // The first direct hit applies the mark. A repeat shares one roll for the volley.
 function withMark(item,output,mark){
   if(!output||mark==='off')return output;
   const excluded=mark==='after'?1:0;
   const first=output.count-excluded;
   const cast=output.cast+(output.cast-excluded*output.hit)*.15;
   return {...output,normalHit:output.normalHit*(excluded?1:1.15),criticalHit:output.criticalHit*(excluded?1:1.15),
     normalFull:output.normalFull+output.normalHit*first*.15,criticalFull:output.criticalFull+output.criticalHit*first*.15,
     cast,dps:cast/output.cycle};
 }
 function delta(a,b){
   if(![a,b].every(Number.isFinite))return '待確認';
   const n=b-a;
   return (n>0?'+':'')+fmt(n)+(a?'（'+(n>0?'+':'')+fmt(100*n/a)+'%）':'');
 }
 const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
 function compact({talents:t,skills:s,calculator:c},line){
   const {job,battle,outfit:o,projection:p}=c;
   const {target,manualWeapon}=p;
   const byJob={[job]:p.byJob[job]},key=job+'/'+byJob[job];
   const entries=Object.fromEntries(line.map(id=>[id,t.entries[id]||{branch:0,points:{}}]));
   return copy({talents:{job:t.job,active:t.active,calculator:job,entries},
     skills:{attrs:s.attrs,stats:s.stats,otherAttack:s.otherAttack,actual:{[job]:s.actual?.[job]||{}}},
     calculator:{job,battle,projection:{target,manualWeapon,byJob,bySkill:{[key]:p.bySkill[key]}},
       outfit:{gear:o.gear,strict:o.strict,maxSockets:o.maxSockets,hand:o.hand,enhance:o.enhance,giftSlot:o.giftSlot,
         conditions:o.conditions,cards:{picks:o.cards.picks.filter(p=>p.copies)}}}});
 }
 function valid(b){
   if(!record(b)||!record(b.talents?.entries)||!record(b.skills?.stats))return false;
   const c=b.calculator,o=c?.outfit,p=c?.projection;
   return typeof c?.job==='string'&&Array.isArray(o?.gear)&&o.gear.length<=10&&o.gear.every(record)&&
     Array.isArray(o.cards?.picks)&&o.cards.picks.length<=500&&o.cards.picks.every(record)&&
     record(p?.target)&&record(p.byJob)&&record(p.bySkill)&&!('reports' in c)&&!('library' in b.skills)&&
     Object.values(b.talents.entries).every(x=>record(x?.points));
 }
 function merge(saved,current){
   const p=current.calculator.projection,o=current.calculator.outfit,c=saved.calculator;
   const actual={...current.skills.actual,[c.job]:saved.skills.actual?.[c.job]||{}};
   return {talents:{...saved.talents,entries:{...current.talents.entries,...saved.talents.entries}},skills:{...saved.skills,actual},calculator:{...c,
     projection:{...p,...c.projection,manualPick:[...new Set([...(p.manualPick||[]),c.job])],byJob:{...p.byJob,...c.projection.byJob},bySkill:{...p.bySkill,...c.projection.bySkill}},
     outfit:{...o,...c.outfit,cards:{...o.cards,...c.outfit.cards}}}};
 }
 function addCard(o,data,id,grade){
   const card=data.cards.find(c=>c.id===id);
   if(!card)throw Error('這張卡的試算資料待確認。');
   const list=data.tiers[card.tier];
   if(grade&&!list.includes(grade))throw Error(card.name+'的等級待確認。');
   const old=o.cards.picks.find(p=>p.id===id);
   if(old){old.copies=Math.max(1,old.copies);if(grade)old.grade=grade}
   else o.cards.picks.push({id,grade:grade||list[0],copies:1});
 }
 // Derive a fresh preset from a published guide, keeping the user's panel and equipment.
 function guideBuild(current,guide,catalog,restore,canLink){
   const {job,skill,hash,cards,stage,enemy,phase}=guide;
   const plan=restore(hash);
   if(plan.error||job!==plan.job||!canLink(job,skill))throw Error('職業或配點版本不符，已保留原設定。');
   const b=copy(current),c=b.calculator,p=c.projection,o=c.outfit;
   const entries=Object.fromEntries([...plan.plans].map(([k,v])=>[k,{branch:v.branch,points:v.points}]));
   b.talents={job,active:job,calculator:job,overview:false,entries};
   c.job=job;c.battle='normal';
   o.conditions=[];o.strict=true;o.maxSockets=true;o.hand='single';o.enhance=true;
   o.cards={picks:[],q:'',categories:[],slot:'',set:'',open:true};
   for(const pair of cards.split(',')){
     const [id,grade]=pair.split(':');
     addCard(o,catalog.cards,Number(id),grade);
   }
   const target=catalog.stages.find(s=>s.id===stage);
   if(o.cards.picks.length!==7||!target?.bosses.includes(enemy))throw Error('目前版本的卡片或關卡目標待確認，已保留原設定。');
   p.target={...p.target,targetMode:'boss',mode:target.mode,stage:target.id,difficulty:'5',
     enemy,phase,active:'off',correction:'1',converter:'',boostActive:'on'};
   p.byJob={[job]:skill};p.bySkill={[job+'/'+skill]:{bonus:'0',shots:'1'}};
   p.manualPick=[job];
   return b;
 }
 function equip(o,gear,job,item,values={},slot){
   const candidates=gear.slots.filter(s=>gear.options(s,job,o.gear).some(i=>i.id===item.id));
   slot=slot||candidates.find(s=>!o.gear.some(e=>e.slot===s))||candidates[0];
   if(!candidates.includes(slot))throw Error('職業或部位不相容，請先調整職業、雙手武器或副手。');
   const {quality=0,refine=0,star=0}=values;
   const gearValues=item.hellSet?{tier:10,lap:0,hellSource:values.hellSource??'drop'}:
     {tier:values.tier??(item.region?12:1),lap:values.lap??0};
   const rows=o.gear.filter(e=>e.slot!==slot).concat({id:item.id,slot,quality,refine,star,...gearValues});
   // Inactive pieces left over from another job need not block a valid change.
   const prior=gear.compute(o.gear,job).entries;
   const problem=gear.compute(rows,job).entries.find(e=>e.reason&&(e.slot===slot||
     !prior.some(p=>p.slot===e.slot&&p.id===e.id&&p.reason===e.reason)));
   if(problem)throw Error(problem.reason+'。原配裝已保留。');
   o.gear=rows;return slot;
 }
 // Prepare independent candidates. Dismissing the chooser must never mutate a saved build.
 function atlasGear(o,gear,job,items,transfer){
   const item=items.find(i=>i.id===transfer.id);
   if(!item)throw Error('裝備資料待確認。');
   const slots=gear.slots.filter(slot=>gear.options(slot,job,o.gear).some(i=>i.id===item.id));
   if(!slots.length)throw Error('職業或持武方式不相容，請先檢查職業與主副手。');
   const current=slot=>o.gear.find(e=>e.slot===slot);
   const empty=slots.find(slot=>!current(slot));
   return (empty?[empty]:slots).map(slot=>{
     const old=current(slot),next=copy(o);
     equip(next,gear,job,item,transfer.values,slot);
     next.slot=slot;next.q='';
     const worn=items.find(i=>i.id===old?.id);
     const label=old?'替換'+slot+' · '+(worn?.name||'#'+old.id)+'（精煉 +'+(old.refine??0)+'、★'+(old.star??0)+'）':'裝備至'+slot;
     return {next,label,auto:!old};
   });
 }
 function atlasCards(o,data,plan,{id,grade}){
   const byId=new Map(data.cards.map(c=>[c.id,c])),card=byId.get(id);
   if(!card||!data.tiers[card.tier]?.includes(grade))throw Error('這張卡片的等級待確認。');
   const assigned=new Map(plan.applied.map(p=>[p.card.id,p.slot]));
   const where=p=>assigned.get(p.id)||(byId.get(p.id)?.slot==='任何部位'?o.giftSlot:byId.get(p.id)?.slot);
   const selected=o.cards.picks.filter(p=>p.copies>0);
   const same=selected.find(p=>p.id===id);
   const flexible=card.slot==='任何部位';
   const available=slot=>(plan.capacity[slot]||0)>(plan.used[slot]||0);
   const slot=flexible?(assigned.get(id)||o.giftSlot||Object.keys(plan.capacity).find(available)):card.slot;
   const old=selected.filter(p=>!slot||where(p)===slot);
   if(slot&&!plan.capacity[slot])throw Error('此部位無可用孔位，請確認裝備或插卡頁的持武方式與孔數。');
   const choices=[];
   function option(label,remove,change=false){
     const next=copy(o),picks=next.cards.picks;
     const index=remove?picks.findIndex(p=>p.id===remove.id):-1;
     if(index>=0){
       picks[index].copies--;
       if(!picks[index].copies)picks.splice(index,1);
     }
     const existing=picks.find(p=>p.id===id&&p.copies>0);
     if(existing&&!change)existing.copies++;
     else addCard(next,data,id,grade);
     // Preserve socket priority even when some picks no longer fit after a gear change.
     const added=picks.findIndex(p=>p.id===id);
     if(index>=0&&added>index)picks.splice(index,0,...picks.splice(added,1));
     if(flexible)next.giftSlot=slot||where(remove);
     Object.assign(next.cards,{q:card.name,slot:card.slot,set:'',categories:[],open:true,top:0,cap:''});
     choices.push({next,label,auto:!old.length&&!remove&&!change});
   }
   if(same&&same.grade!==grade){
     option('將此卡 '+same.copies+' 張由 '+same.grade+' 改為 '+grade,null,true);
     return choices;
   }
   if(same&&flexible)throw Error('已插入這張補償卡。');
   if(same&&same.copies>=plan.capacity[slot])throw Error('已選用相同卡片及等級，沒有其他空孔。');
   if(slot&&available(slot))option('加入'+slot+'空孔');
   for(const pick of old){
     if(pick.id===id||!assigned.has(pick.id)||!plan.capacity[where(pick)])continue;
     const name=byId.get(pick.id)?.name;
     option('替換'+where(pick)+' · '+name+'（'+pick.grade+' ×'+pick.copies+'）中的 1 張',pick);
   }
   if(!choices.length)throw Error(same?'已選用相同卡片及等級，沒有其他空孔。':'此部位無可用孔位，請確認裝備或插卡頁的持武方式與孔數。');
   return choices;
 }
 function pack(obj){
   const bytes=new TextEncoder().encode(JSON.stringify(obj));
   if(bytes.length>30000)throw Error('配裝太大，請使用進度匯出。');
   return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
 }
 function unpack(value){
   if(!value||value.length>40000||!/^[\w-]+$/.test(value))return;
   try{
     const raw=atob(value.replaceAll('-','+').replaceAll('_','/'));
     const b=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));
     if(valid(b))return b;
   }catch{}
 }
 function mount({api,projection,catalog,setup,buildTitle}){
   const app=window.HansApp,g=window.HansGuide;
   const {el,btn,select}=g,gear=api.outfit.gear,data=catalog.cards;
   const lab=el(setup,'details',null,'hg lab');
   buildTitle.after(lab);
   el(lab,'summary','配裝方案、A/B 比較與升級推薦');
   const notice=el(lab,'p','','hg-note');notice.setAttribute('role','status');
   const say=message=>{lab.open=true;notice.textContent=message};
   const bar=el(lab,'div',null,'hg-row');
   const name=el(bar,'input');name.placeholder='方案名稱，例如讚頌左線';name.maxLength=26;
   name.setAttribute('aria-label','方案名稱');
   const state=g.state,profiles=state.plans;
   const capture=()=>compact(app.capture(),window.HansTalents.line());
   let undo;
   function apply(build,message){
     if(!valid(build)||!api.jobs.some(j=>j.id===build.calculator.job))return say('方案格式或職業無法辨識，已保留原設定。');
     const prev=app.capture();
     try{
       app.applyBuild(merge(build,prev));undo=prev;back.disabled=false;
       const x=projection.current()?.item.setup;
       say(message+(x?.plan.extras.length?' 孔位不足，超過容量的卡片已排除。':'')+
         (x?.parts.entries.some(e=>e.reason)?' 有不適用的裝備。':''));
     }catch{say('無法帶入，請確認版本與配裝內容。')}
   }
   function save(label){
     const b=capture(),i=profiles.findIndex(p=>p.label===label);
     if(i<0&&profiles.length>=32)return say('已達 32 組，請先刪除舊方案。');
     const s=projection.current();
     const p={label,build:b,version:api.version,skill:s?.item.s.name,job:s?.item.c.name,target:s?.target,
       values:s?.x?{...s.x,cd:s.item.result.before,dps:s.long?.dps}:{}};
     if(i>=0)profiles.splice(i,1,p);else profiles.push(p);
     refreshList(label);say(g.save()?'已儲存「'+label+'」。':'儲存空間不足，僅本次可用。');
   }
   btn(bar,'儲存方案',()=>{
     const label=name.value.trim();
     if(!label||['A','B'].includes(label))return say('請輸入名稱，A 和 B 保留給比較用。');
     if(!profiles.some(p=>p.label===label)||confirm('覆蓋同名方案？'))save(label);
   });
   btn(bar,'記為 A',()=>save('A'));btn(bar,'記為 B',()=>save('B'));
   const row=el(lab,'div',null,'hg-row');
   const list=select(row,'已存方案',[]);
   const find=()=>profiles.find(p=>p.label===list.value);
   btn(row,'套用',()=>{const p=find();if(p)apply(p.build,'已套用「'+p.label+'」，依目前版本重算。')});
   btn(row,'只套用天賦',()=>{
     const p=find(),b=capture();if(!p)return;
     if(b.talents.job!==p.build.talents.job)return say('請選同職業線，或套用完整方案。');
     b.talents=p.build.talents;apply(b,'已套用天賦，其餘面板和裝備保留。');
   });
   btn(row,'刪除',()=>{const p=find();if(p&&confirm('刪除「'+p.label+'」？')){profiles.splice(profiles.indexOf(p),1);g.save();refreshList();say('已刪除。')}});
   const back=btn(row,'復原帶入',()=>{if(undo){app.applyBuild(undo);undo=null;back.disabled=true;say('已復原上次帶入前的設定。')}});
   back.disabled=true;
   const share=el(lab,'div',null,'hg-row');
   btn(share,'分享目前配裝',async()=>{
     try{
       const url=new URL('skills.html',location.href);
       url.hash='calculator?build='+pack(capture());
       link.hidden=false;link.value=url.href;link.select();
       try{await navigator.clipboard.writeText(url.href);say('連結已複製，只包含目前職業線、面板、目標與配裝。')}
       catch{say('請複製已選取的配裝連結。')}
     }catch(e){say(e.message)}
   });
   const link=el(share,'input');link.readOnly=true;link.hidden=true;link.setAttribute('aria-label','分享連結');
   const incoming=btn(share,'套用分享方案',()=>{apply(pending,'已套用分享方案。');incoming.hidden=true});
   incoming.hidden=true;
   const table=el(lab,'div',null,'hg-ab');
   function refreshList(label){
     list.replaceChildren();
     for(const p of profiles)list.append(new Option(p.label+' · '+(p.skill||p.job||'配點'),p.label));
     if(label)list.value=label;
     table.replaceChildren();
     const [a,b]=['A','B'].map(id=>profiles.find(p=>p.label===id));
     if(!a||!b){el(table,'p','先記為 A，換卡、改天賦或鍛造後記為 B，就能比較兩組輸出。','hg-note');return}
     for(const p of [a,b])el(table,'p',p.label+' · '+[p.job,p.skill,p.target].filter(Boolean).join(' / '));
     if([a,b].some(p=>p.version!==api.version))el(table,'strong','含舊版快照，請重新套用並存回 A、B。');
     if(a.skill!==b.skill||a.target!==b.target||a.build.calculator.battle!==b.build.calculator.battle)
       el(table,'strong','技能或目標不同，差異包含戰鬥條件。');
     const grid=el(table,'div',null,'hg-grid');
     for(const t of ['項目','A','B','B 相對 A'])el(grid,'b',t);
     for(const [k,title] of Object.entries(metrics)){
       const x=a.values[k],y=b.values[k];
       for(const t of [title,fmt(x),fmt(y)])el(grid,'span',t);
       el(grid,'span',delta(x,y),x===y?'':(y-x)*(k==='cd'?-1:1)>0?'hg-up':'hg-down');
     }
     const diffs=el(table,'details');el(diffs,'summary','配點、卡片與裝備差異');
     for(const p of [a,b]){
       const {talents,calculator:c}=p.build;
       const points=Object.entries(talents.entries).map(([j,t])=>api.jobs.find(i=>i.id===j)?.name+' '+Object.values(t.points).reduce((n,v)=>n+v,0)+' 點');
       el(diffs,'p',p.label+' · '+points.join(' / '));
       el(diffs,'p',c.outfit.gear.map(e=>catalog.gear.items.find(i=>i.id===e.id)?.name+' 精煉+'+e.refine+' ★'+e.star).join('、')||'未穿裝備');
       el(diffs,'p',c.outfit.cards.picks.map(e=>data.cards.find(i=>i.id===e.id)?.name+' '+e.grade+' ×'+e.copies).join('、')||'未裝卡片');
     }
   }
   refreshList();
   const box=el(lab,'div',null,'hg-rank');
   el(box,'h3','目前技能的升級效益');
   const controls=el(box,'div',null,'hg-row');
   const goal=select(controls,'比較指標',[['dps','平均 DPS'],...Object.entries(metrics).filter(([k])=>!['dps','cd'].includes(k))]);
   const kind=select(controls,'比較類型',[['stats','屬性與鍛造'],['branch','左右分支'],['worn','已裝備的貢獻'],['cards','換卡推薦'],['sets','補齊套裝'],['gear','換裝推薦']]);
   const mark=select(controls,'讚頌烙印狀態',[['after','首段後有烙印'],['on','全程有烙印'],['off','不計烙印']]);
   const replace=select(controls,'要替換的卡片或部位',[]);
   const ownedBox=el(controls,'label'),owned=el(ownedBox,'input');owned.type='checkbox';ownedBox.append(' 只看已擁有');
   const note=el(box,'p',null,'hg-note');
   const run=btn(controls,'比較效益',rank);
   const result=el(box,'div');
   let seq=0;
   function clear(){
     seq++;result.replaceChildren();run.disabled=false;
     replace.hidden=!['cards','gear'].includes(kind.value);
     ownedBox.hidden=!['cards','sets','gear'].includes(kind.value);
     const prior=replace.value;replace.replaceChildren();
     if(kind.value==='gear')for(const slot of gear.slots)replace.append(new Option(slot,slot));
     if(kind.value==='cards'){
       replace.append(new Option('加一張新卡',''));
       for(const p of api.outfit.snapshot().cards.picks.filter(x=>x.copies))
         replace.append(new Option('替換一張 '+data.cards.find(c=>c.id===p.id)?.name,p.id));
     }
     if([...replace.options].some(o=>o.value===prior))replace.value=prior;
     const s=projection.current();
     mark.hidden=kind.value!=='branch'||s?.link.skillId!=='adoramus';
     note.textContent=s?.x?s.item.s.name+' · '+s.target+' · 改變設定後請重新比較。':'請先選擇已學習且可試算的技能，並確認目標。';
   }
   controls.onchange=clear;projection.observe(clear);clear();
   async function rank(){
     const s=projection.current(),metric=goal.value,type=kind.value;
     const value=(x,long)=>metric==='dps'?long?.dps:x?.[metric];
     const baseline=value(s?.x,s?.long);
     if(!Number.isFinite(baseline))return say('目前沒有可比較的傷害，請先完成技能與目標設定。');
     const id=++seq,base=api.outfit.snapshot(),{jobId}=s.link,ctx={...s.context,boss:s.boss,mode:api.battle(s.boss).id};
     const results=[],jobs=[];
     run.disabled=true;result.replaceChildren();
     const offer=(title,changes={},info='')=>jobs.push({title,changes,info});
     if(type==='stats'){
       for(const [key,n,title] of [['atk',100,'物攻 +100'],['matk',100,'魔攻 +100'],['crit',5,'爆率 +5%'],['critical',10,'爆傷 +10%'],['repeat',5,'雙重 +5%'],['castHaste',5,'詠唱加速 +5%'],['general',10,'全域傷害 +10%']])
         offer(title,{delta:{[key]:n}});
       for(const [hand,n,field] of [['主手',s.next,'forgeLevel'],['副手',s.nextOff,'offLevel']]){
         if(!n)continue;
         const x=api.elements.forge.levels[n];
         offer(hand+'鍛造 +'+n,{step:{[field]:n}},'成功率 '+x.rate+'% · 每種材料各 '+x.stones+' 顆、'+fmt(x.kafra)+' 卡普拉點數');
       }
     }else if(type==='branch'){
       const rows=window.HansTalents.alternatives(jobId,s.item.s);
       for(const {path,label,t,points} of rows){
         const side=path.endsWith('.a')?'左線':path.endsWith('.b')?'右線':'分支';
         offer(side+' · '+label,{talent:t,path},points+' 點'+(t.omitted.length?' · 有未計入的效果':''));
       }
     }else if(type==='worn'){
       for(const p of base.cards.picks.filter(x=>x.copies))offer(data.cards.find(c=>c.id===p.id).name+' ×'+p.copies,{remove:p.id});
       for(const p of base.gear)offer(p.slot+' · '+catalog.gear.items.find(i=>i.id===p.id)?.name,{strip:p.slot});
     }else if(type==='gear'){
       for(const item of gear.options(replace.value,jobId,base.gear)){
         if(owned.checked&&!g.has('gear',item.id)||base.gear.some(e=>e.slot===replace.value&&e.id===item.id))continue;
         offer(item.name,{item,slot:replace.value},'未強化 · '+(item.region?'12':'1')+' 階');
       }
     }else{
       const worn=base.cards.picks.filter(p=>p.copies).map(p=>p.id);
       const choices=type==='cards'?data.cards.map(c=>({name:c.name,cards:[c.id]})):data.sets;
       for(const row of choices){
         const ids=row.cards.filter(n=>!worn.includes(n));
         if(!ids.length||owned.checked&&!ids.every(n=>g.has('card',n)))continue;
         const cards=ids.map(n=>({id:n,grade:g.grade(n)||data.tiers[data.cards.find(c=>c.id===n)?.tier]?.[0]}));
         offer(row.name,{cards,swap:type==='cards'?Number(replace.value):0},
           type==='cards'?cards[0].grade:'補 '+ids.length+' 種成員卡');
       }
     }
     function evaluate({title,changes:c,info}){
       const opts={...s.opts},extra={...s.context},o=copy(base);
       if(c.delta)extra.delta=c.delta;
       if(c.step)opts.affinity=HansModel.elementHit(api.elements,s.item.s,{...s.matchInput,...c.step})?.multiplier;
       if(c.talent)extra.talent=c.talent;
       if(type!=='stats'&&type!=='branch'){
         if(c.remove)o.cards.picks=o.cards.picks.filter(p=>p.id!==c.remove);
         if(c.strip)o.gear=o.gear.filter(p=>p.slot!==c.strip);
         if(c.item)equip(o,gear,jobId,c.item,{},c.slot);
         if(c.swap)o.cards.picks.find(p=>p.id===c.swap).copies--;
         if(c.cards)for(const p of c.cards)addCard(o,data,p.id,p.grade);
         const preview=api.outfit.preview(jobId,ctx,o);
         if(preview.parts.entries.some(e=>e.reason)||type!=='worn'&&o.strict&&preview.plan.extras.length)return;
         if(preview.plan.extras.length&&type!=='worn')info+=' · 缺孔，僅自由試配';
         const newSets=preview.set.rows.filter(r=>r.active&&!s.item.setup?.set.rows.some(old=>old.id===r.id&&old.active));
         if(newSets.length)info+=' · 啟動 '+newSets.map(r=>r.name).join('、');
         extra.preview=preview;
         if(s.matchInput)opts.affinity=HansModel.elementHit(api.elements,s.item.s,HansModel.withHands(s.matchInput,preview.parts))?.multiplier;
       }
       const item=api.calculate(s.link,s.boss,extra);
       const long=HansProjection.forecast(item,opts,s.partner,api,extra);
       const marked=c.path==='adoramus.b'?withMark(item,long,mark.value):null;
       const n=value(marked||HansProjection.singleCast(item,opts),marked||long);
       if(!Number.isFinite(n))return;
       const [before,after]=type==='worn'?[n,baseline]:[baseline,n];
       const key=[type,title,c.cards?.map(x=>x.grade).join('/')||'',c.level||'',c.slot||''].join('|');
       results.push({title,info,before,after,gain:after-before,key,cost:state.costs[key],o:['gear','cards','sets'].includes(type)?o:null});
     }
     let skipped=0;
     try{
       for(let i=0;i<jobs.length;i++){
         if(i%24===0){
           note.textContent='比較中 '+i+' / '+jobs.length;
           await new Promise(r=>setTimeout(r,0));if(seq!==id)return;
         }
         try{evaluate(jobs[i])}catch{skipped++}
       }
       results.sort((a,b)=>b.gain-a.gain);
       note.textContent=s.item.s.name+' · '+s.target+' · '+metrics[metric]+' '+fmt(baseline)+'。'+
        (type==='stats'?'各項獨立試加，沿用目前溢出設定。'+(s.next||s.nextOff?'鍛造列出成功後增幅。':'無適用的下一級鍛造。'):
         type==='worn'?'各列獨立移除再裝回，含失去的套裝加成，不可相加。':
         '依目前孔位規則，沿用面板和鍛造。套裝按補齊名單比較，缺卡依登記等級或原卡。')+
        ' 未計卡片觸發傷害及市價。'+(skipped?' 條件待確認 '+skipped+' 筆。':'');
       if(type==='branch'){
         note.textContent='同面板與目標，假設單一分支點滿。只比較可換算效果，前置點數及剩餘點數仍需在天賦樹確認。'+
          (s.link.skillId==='adoramus'?'烙印僅套用於此處的右線，單段指第一段。':'')+' 不更動配點。';
         if(results.length>=2){
           const [best,other]=results;
           el(result,'strong',Math.abs(best.after-other.after)<1e-8?'兩線的這項輸出相同。':
             '依'+metrics[metric]+' 推薦 '+best.title+'，較另一線 '+delta(other.after,best.after),'hg-up');
         }else el(result,'p','這招沒有兩條可核對的分支，或尚未確認分支傷害。');
       }else if(!results.length)el(result,'p','沒有符合的項目，請確認擁有清單、裝備相容性與孔位。');
       const cp=type!=='branch'&&type!=='worn'&&results.length>0;
       const recommendation=el(result,'p',null,'hg-note');
       function updateCosts(){
         const [best]=costOrder(results);
         recommendation.textContent=best?'已填成本中，優先選「'+best.title+'」。每 100 單位成本增加 '+fmt(best.gain/best.cost*100)+' '+metrics[metric]+'。':
           '按增幅排序。填入同單位的總成本可比較 CP 值，留空不排名。鍛造請填成功一次的預期總成本。';
       }
       if(cp)updateCosts();
       const list=el(result,'div'),more=btn(result,'再顯示 10 筆',page);
       let offset=0;
       function page(){
         for(const r of results.slice(offset,offset+10)){
           const line=el(list,'div',null,'hg-item');
           const text=el(line,'div');el(text,'b',r.title);
           el(text,'small',type==='branch'?r.info:(r.info?r.info+' · ':'')+fmt(r.before)+' → '+fmt(r.after));
           el(line,'strong',type==='branch'?fmt(r.after):delta(r.before,r.after),r.gain>0?'hg-up':r.gain<0?'hg-down':'');
           if(cp&&r.gain>0){
             const cost=el(line,'input',null,'hg-cost');cost.type='number';cost.min=0;cost.step='any';
             cost.placeholder='總成本';cost.setAttribute('aria-label',r.title+'總成本');cost.value=r.cost||'';
             cost.oninput=()=>{
               const n=cost.valueAsNumber;
               if(Number.isFinite(n)&&n>0)r.cost=state.costs[r.key]=n;
               else{delete state.costs[r.key];delete r.cost}
               g.save();updateCosts();
             };
           }
           if(r.o)btn(line,'試用',()=>{const b=capture();b.calculator.outfit=r.o;apply(b,'已試用「'+r.title+'」，可復原帶入。')});
         }
         offset+=10;more.hidden=offset>=results.length;
       }
       page();
     }finally{if(seq===id)run.disabled=false}
   }
   const picker=el(setup.closest('main'),'dialog',null,'hg hg-dialog hg-replace');
   picker.setAttribute('aria-labelledby','replace-heading');
   const notices={};
   for(const step of ['gear','sockets']){
     const target=document.getElementById(step);
     const box=el(target,'div',null,'hg hg-row hg-received');
     target.firstElementChild.after(box);
     box.setAttribute('role','status');box.hidden=true;notices[step]=box;
   }
   function fromAtlas(transfer){
     const equipment=transfer.atlas==='gear',box=notices[equipment?'gear':'sockets'];
     for(const notice of Object.values(notices))notice.hidden=true;
     const job=window.HansTalents.job(),jobName=api.jobs.find(j=>j.id===job)?.name;
     const prev=api.outfit.snapshot();
     const message=text=>{box.hidden=false;box.replaceChildren();el(box,'span',text)};
     const tier=transfer.values?.tier;
     const name=transfer.name+' · '+(equipment?(tier===12?'T10 無際':tier===11?'T10 第五章':'T'+tier):HansCards.grade(transfer.grade));
     try{
       const options=equipment?atlasGear(prev,gear,job,catalog.gear.items,transfer):
         atlasCards(prev,data,api.outfit.read(job,{mode:api.battle().id}).plan,transfer);
       function choose(option){
         if(picker.open)picker.close();
         api.outfit.restore(option.next);
         app.remember();
         message(jobName+' · 已帶入 '+name);
         const after=JSON.stringify(api.outfit.snapshot());
         btn(box,'復原帶入',()=>{
           if(after!==JSON.stringify(api.outfit.snapshot())&&!confirm('帶入後已修改配裝。要將裝備與卡片還原到帶入前嗎？'))return;
           api.outfit.restore(prev);app.remember();message('已還原帶入前的裝備與卡片。');
         });
       }
       if(options.length===1&&options[0].auto){choose(options[0]);return}
       picker.replaceChildren();
       el(picker,'h2',equipment?'要替換目前的裝備嗎？':'選擇要替換的卡片').id='replace-heading';
       el(picker,'strong',jobName+' · '+name);
       el(picker,'p',equipment?'新裝備會使用圖鑑階級，精煉與升星從 +0 開始。已選卡片會保留，孔數不足的卡片暫停生效。':'每次替換一張。同名同卡號共用一個等級，調整卡等會一起更新。','hg-note');
       const rows=el(picker,'div',null,'hg-body');
       for(const option of options)btn(rows,option.label,()=>choose(option));
       const cancel=btn(picker,'取消，保留原設定',()=>picker.close());
       picker.showModal();cancel.focus({preventScroll:true});
     }catch(error){message(jobName+' · '+name+' 未帶入。'+error.message)}
   }
   app.listen('deactivate',()=>{if(picker.open)picker.close()});
   let pending;
   function incomingBuild(){
     const code=new URLSearchParams(location.hash.split('?')[1]).get('build');
     pending=unpack(code);incoming.hidden=!pending;
     if(code)say(pending?'收到分享配裝。按「套用分享方案」後才會更動目前設定。':'分享連結無效，未變更配裝。');
     const transfer=g.take();
     if(!transfer)return;
     if(transfer.atlas){fromAtlas(transfer);return}
     if(transfer.guide){
       try{
         const b=guideBuild(capture(),transfer.guide,catalog,window.HansTalents.restoreLink,api.canLink);
         apply(b,'已帶入天賦及七張核心卡，沿用自己的面板、裝備與戰鬥秒數。'+
           (transfer.guide.stage==='raid_r5'?'地獄 IV · 森靈皇后。':'第五章 · 次元裂縫的莫洛克化身・真。')+'可按「復原帶入」還原。');
       }catch(e){say(e.message)}
       return;
     }
     if(transfer.profile){
       apply(transfer.profile,'已套用常用方案，可復原帶入。');
       lab.scrollIntoView({block:'center'});return;
     }
     if(transfer.job&&api.jobs.some(j=>j.id===transfer.job)){
       undo=app.capture();back.disabled=false;
       window.HansTalents.useJob(transfer.job);window.HansCalc.refresh(true);app.remember();
       say('已切換常用職業。');lab.scrollIntoView({block:'center'});return;
     }
     const b=capture(),c=b.calculator,o=c.outfit;
     try{
       if(transfer.cards)for(const x of transfer.cards)addCard(o,data,x.id,x.grade);
       else{
         const item=catalog.gear.items.find(i=>i.id===transfer.id);
         if(!item)throw Error('裝備資料待確認。');
         const v=transfer.values,r=transfer.rule;
         const slot=equip(o,gear,c.job,item,v,item.slot==='武器'?(r?.forgeSlot==='offhand'?'盾牌':'武器'):undefined);
         if(r&&HansGear.modes.some(m=>m.id===r.mode))c.battle=r.mode;
         if(item.slot==='武器'){
           const t=c.projection.target;
           if(slot==='盾牌'){
             Object.assign(t,{offForge:v?.forge||'',offLevel:String(v?.forgeLevel||0)});
             if(r?.otherForge)Object.assign(t,{forge:r.otherForge,forgeLevel:String(r.otherLevel||0)});
           }else{
             Object.assign(t,{forge:v?.forge||'',forgeLevel:String(v?.forgeLevel||0)});
             if(r?.forgeSlot==='dual')Object.assign(t,{offForge:r.otherForge||'',offLevel:String(r.otherLevel||0)});
           }
           if(r&&['normal','chapter'].includes(r.mode)){
             Object.assign(t,{targetMode:r.mode==='chapter'?'normal':'custom',active:'on',
               converter:r.converter,defense:r.defense,level:String(r.level)});c.battle='normal';
           }
         }
       }
       apply(b,'已帶入「'+transfer.name+'」。'+(transfer.rule?'持武依目前配裝判定。雙刀須裝上兩把武器，另一把只帶入鍛造設定。':transfer.cards?'同一卡片保留張數，等級依選擇更新。':'以基礎裝備試配，請確認強化和孔位。'));
     }catch(e){say(e.message)}
     lab.scrollIntoView({block:'center'});
   }
   app.listen('ready',incomingBuild);
   app.listen('activate',incomingBuild);app.listen('hashchange',incomingBuild);
   if(typeof HansStrategy!=='undefined')HansStrategy.mount({api,projection,catalog,lab,apply,capture,save,gear});
 }
 return {mount,valid,compact,merge,delta,addCard,guideBuild,equip,atlasCards,atlasGear,pack,unpack,costOrder,withMark};
})();
if(typeof module==='object'&&module.exports)module.exports=HansLab;
