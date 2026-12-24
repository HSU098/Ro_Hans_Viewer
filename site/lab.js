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
   const byJob={[job]:p.byJob[job]};
   const bySkill=Object.fromEntries(Object.entries(p.bySkill).filter(([key])=>key.startsWith(job+'/')));
   const entries=Object.fromEntries(line.map(id=>[id,t.entries[id]||{branch:0,points:{}}]));
   return copy({talents:{job:t.job,active:t.active,calculator:job,entries},
     skills:{attrs:s.attrs,stats:s.stats,otherAttack:s.otherAttack,actual:{[job]:s.actual?.[job]||{}}},
     calculator:{job,battle,projection:{target,manualWeapon,byJob,bySkill},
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
   if(old){old.copies=Math.max(1,old.copies);if(grade){old.grade=grade;delete old.grades}}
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
   if(values.difficulty)gearValues.difficulty=values.difficulty;
   if(values.difficulty==='hell5'&&Number.isFinite(values.hellMultiplier))gearValues.hellMultiplier=values.hellMultiplier;
   if(values.chapter4)gearValues.chapter4=true;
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
   const cards=typeof module==='object'&&module.exports?require('./loadout.js'):HansCards;
   const assigned=new Map(plan.applied.map(p=>[p.card.id,p.slot]));
   const partOf=key=>assigned.get(key)||(byId.get(key)?.slot==='任何部位'?o.giftSlot:byId.get(key)?.slot);
   const flexible=card.slot==='任何部位';
   const available=slot=>(plan.capacity[slot]||0)>(plan.used[slot]||0);
   const slot=flexible?(assigned.get(id)||o.giftSlot||Object.keys(plan.capacity).find(available)):card.slot;
   const old=cards.holesFor(o.cards.picks,partOf).filter(c=>!slot||c.part===slot);
   const choices=[];
   function option(part,number,prior){
     const next=copy(o);
     const picks=cards.changeHole(o.cards.picks,partOf,part,number,{id,grade});
     if(flexible)next.giftSlot=part;
     Object.assign(next.cards,{picks,q:'',slot:part,part,set:'',categories:[],open:true,top:0,cap:''});
     const where=part+'第 '+number+' 孔';
     const label=prior?'替換'+where+' · '+byId.get(prior.id).name+'（'+prior.grade+'）':'加入'+where+'（空孔）';
     choices.push({next,label,auto:!old.length&&!prior});
   }
   const same=old.find(c=>c.id===id);
   if(slot&&available(slot)&&!(same&&flexible)){
     let number=1;
     while(old.some(c=>c.number===number))number++;
     if(number<=plan.capacity[slot])option(slot,number);
   }
   for(const c of old){
     if(c.number>plan.capacity[c.part]||c.id===id&&c.grade===grade||flexible&&same&&c.id!==id)continue;
     option(c.part,c.number,c);
   }
   if(!choices.length)throw Error(same?'已選用相同卡片及等級，沒有其他空孔。':'此部位無可用孔位，請確認裝備或插卡頁的持武方式。');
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
   const {el,btn}=g,gear=api.outfit.gear,data=catalog.cards;
   const lab=el(setup,'div',null,'hg hg-row hg-transfer');
   buildTitle.after(lab);
   lab.hidden=true;
   const notice=el(lab,'span');notice.setAttribute('role','status');
   const say=message=>{lab.hidden=false;notice.textContent=message;back.hidden=!undo};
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
   const back=btn(lab,'復原帶入',()=>{
     if(undo){app.applyBuild(undo);undo=null;say('已復原上次帶入前的設定。')}
   });
   back.hidden=true;
   const incoming=btn(lab,'套用分享方案',()=>{apply(pending,'已套用分享方案。');incoming.hidden=true});
   incoming.hidden=true;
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
     const name=transfer.name+' · '+(equipment?gear.versionName(transfer.values):HansCards.grade(transfer.grade));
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
       el(picker,'p',equipment?'新裝備會使用圖鑑階級，精煉與升星從 +0 開始。已選卡片會保留，孔數不足的卡片暫停生效。':'只變更選定的孔位，其他孔的卡片和等級維持不變。','hg-note');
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
   if(typeof HansStrategy!=='undefined')HansStrategy.mount({api,projection,catalog,lab,gear});
 }
 return {mount,valid,compact,merge,delta,addCard,guideBuild,equip,atlasCards,atlasGear,pack,unpack,costOrder,withMark};
})();
if(typeof module==='object'&&module.exports)module.exports=HansLab;
