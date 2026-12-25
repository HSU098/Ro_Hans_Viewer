'use strict';
// Each stage keeps its own branch. Legacy levels are validated only when importing links.
function createPlanner(trees,jobs,version){
 const rules=(typeof module==='object'&&module.exports?require('./talent-rules.js'):createTalentRules)(trees,jobs);
 // V0.36.0 Ls / ST.maxHpPct passives. Only the unconditional percentage
 // line qualifies, not flat HP, healing based on HP or Berserk's HP cap.
 const hpRates=new Map();
 for(const branches of Object.values(trees))for(const branch of branches)for(const n of branch.nodes){
   const match=n.desc?.match(/^每點最大 HP \+([\d.]+)%$/);
   if(match)hpRates.set(n,Number(match[1]));
 }
 // Only import releases with verified identical node order and prerequisites.
 const verified=['0.28.42','0.29.0','0.31.1','0.31.2','0.31.3','0.32.0','0.33.0','0.33.1','0.33.2','0.34.0','0.35.0','0.36.0'];
 const compatible=v=>v===version||verified.indexOf(version)>=4&&verified.includes(v)&&verified.indexOf(v)<verified.indexOf(version);
 const legacyExtended=new Set(['ninja','gunslinger','super_novice']);
 const empty=job=>({job,branch:0,budget:rules.cap(job),points:{}});
 function key(branch,node){return branch+':'+node.id}
 function change(plan,node,step){
   const {job,branch,budget,points}=plan,id=key(branch,node),value=(points[id]??0)+step;
   const after={...points,[id]:value};
   const error=rules.validate(job,after,budget);
   if(error)return {error};
   if(!value)delete after[id];
   return {plan:{...plan,points:after}};
 }
 function link(plan){
   const {job,branch,points}=plan,items=[];
   trees[job].forEach((b,i)=>b.nodes.forEach((n,j)=>{
     const v=points[key(i,n)];
     if(v)items.push([i,j,v].join('.'));
   }));
   return '#talents?'+new URLSearchParams({v:version,job,branch,lv:rules.cap(job),p:items.join('-')});
 }
 // Local records use stable node IDs. Always get point caps and prerequisites
 // from the installed game data, even when reading a record from an older build.
 function readPlans(records){
   const restored=new Map();
   for(const {id} of jobs){
     const data=records?.[id];
     if(!data||!Number.isInteger(data.branch)||!trees[id]?.[data.branch]||
        rules.validate(id,data.points))continue;
     restored.set(id,{...empty(id),branch:data.branch,points:{...data.points}});
   }
   return restored;
 }
 function parse(hash){
   const query=new URLSearchParams(hash.split('?')[1]);
   const job=query.get('job');
   if(!Object.hasOwn(trees,job)||!rules.cap(job))return {error:'無法辨識配點職業。'};
   if((query.has('v')||query.get('p'))&&!compatible(query.get('v')))return {error:'配點連結的遊戲版本不同，未套用舊版點數。'};
   const branch=Number(query.get('branch')||0),budget=rules.cap(job);
   const level=Number(query.get('lv')??budget),oldLimit=legacyExtended.has(job)?70:budget;
   if(!Number.isInteger(branch)||!trees[job][branch]||!Number.isInteger(level)||level<1||level>oldLimit)return {error:'請檢查分享連結的分支與職業等級。'};
   const points={},raw=query.get('p');
   if(raw&&raw.length>1000)return {error:'配點連結過長。'};
   for(const item of raw?raw.split('-'):[]){
     if(!/^\d+\.\d+\.\d+$/.test(item))return {error:'配點連結格式錯誤。'};
     const [i,j,v]=item.split('.').map(Number),n=trees[job][i]?.nodes[j];
     if(!n||v<1||Object.hasOwn(points,key(i,n)))return {error:'配點連結包含無效節點。'};
     points[key(i,n)]=v;
   }
   const spent=rules.total(points);
   if(spent>budget)return {error:'此轉已分配 '+spent+' 點，超過固定上限 '+budget+' 點，未套用整條配點。'};
   const error=rules.validate(job,points,Math.min(level,budget));
   return error?{error}:{plan:{job,branch,budget,points}};
 }
 const byId=new Map(jobs.map(j=>[j.id,j]));
 const finals=jobs.filter(j=>j.stage===3);
 function family(job){
   const stages=[];
   for(let j=byId.get(job);j;j=byId.get(j.parent))stages.unshift(j);
   return stages;
 }
 function endpoint(id,current){
   if(family(current).some(j=>j.id===id))return current;
   return finals.find(f=>family(f.id).some(j=>j.id===id))?.id||id;
 }
 function share(plans,job,active=job){
   const query=new URLSearchParams(link(plans.get(job)||empty(job)).split('?')[1]);
   query.set('active',active);
   for(const j of family(job).slice(0,-1)){
     const params=new URLSearchParams(link(plans.get(j.id)||empty(j.id)).split('?')[1]);
     query.set('stage'+j.stage,[params.get('branch'),params.get('lv'),params.get('p')].join(':'));
   }
   return '#talents?'+query;
 }
 function restore(hash){
   const main=parse(hash);
   if(main.error)return main;
   const {job}=main.plan,query=new URLSearchParams(hash.split('?')[1]);
   const full=query.has('active')||query.has('stage1')||query.has('stage2');
   const plans=new Map([[job,main.plan]]);
   if(!full)return {job:endpoint(job),active:job,plans};
   const active=query.get('active'),stages=family(job);
   if(!stages.some(j=>j.id===active)||!compatible(query.get('v'))||
     endpoint(job)!==job||[1,2].some(i=>query.has('stage'+i)!==stages.slice(0,-1).some(j=>j.stage===i)))return {error:'職業線或版本不符，未套用配點。'};
   for(const j of stages.slice(0,-1)){
     const raw=query.get('stage'+j.stage);
     if(!/^\d+:\d+:[.\d-]*$/.test(raw))return {error:'轉職配點格式錯誤。'};
     const [branch,lv,p]=raw.split(':');
     const loaded=parse('#talents?'+new URLSearchParams({job:j.id,v:version,branch,lv,p}));
     if(loaded.error)return {error:j.name+' · '+loaded.error};
     plans.set(j.id,loaded.plan);
   }
   return {job,active,plans};
 }
 function connections(branch){
   const lines=[],previous=new Map();
   for(const n of [...branch.nodes].sort((a,b)=>a.row-b.row)){
     for(const from of n.req)lines.push({from,to:n.id,kind:'required'});
     if(!n.path)continue;
     const from=previous.get(n.path);
     if(from&&!n.req.includes(from))lines.push({from,to:n.id,kind:'route'});
     previous.set(n.path,n.id);
   }
   return lines;
 }
 const extraDuration={
   // Explicitly quantified effects only. Leave unquantified duration upgrades pending.
   'blessing/bless_dur':.15,'concentration/improve_concentration':.15,'enlarge_weight/enlarge_dur':.15,
   'sprint/sprint_dur':.15,'spear_quicken/s1a1':.15,'lokis_veil/s2a1':.15,
   'drum_battlefield/s1a1':.15,'siegfried/s2a1':.15,'impositio/s1a2':.15,'magnificat/s2a2':.15,
   'fury/s1a1':.15,'weapon_perfection/s1a1':.15,'chemical_protection/s2a1':.15,
   'chemical_protection/s2af':.5,'union/s2a1':.15,'kaahi/s1a2':.15,'lauda_ramus/s2a1':.15,
   'neutral_barrier/s2a1':.15,'windmill_rush/s2a1':.15,'frigg_song/s2a1':.15,'frigg_song/s2a4':.1,
   'fear_breeze/s2a1':.15,'inspiration/s2a1':.15,'prestige/s2a1':.15,'giant_growth/s2a1':.15,
   'soul_collect/s1a1':.15,'universe_stance/s2a1':.15,'raising_dragon/s2a1':.15,
   'sn_limit_break/s1b1':.15,'sn_limit_break/s1b2':.1,'sn_limit_break/s1b4':.1,
   'hindsight/s1a2':.15,'auto_shadow_spell/s2a1':.15,
   'volcano/s1a2':.15,'epiclesis/s1a3':.15,'sanctuary/s1a2':.15,'sanctuary/s1af':.3,
   'graffiti/s2a2':.15,'graffiti/s2af':.4,'demonstration/s2a2':.2,'warmth_sun/s1a2':.15,
   'call_homunculus/s1a1':.15,'summon_flora/s2a3':.15,'summon_flora/s2af':.3,
   'call_spirits/s1a3':.15,'hells_plant/s1a2':.15,'elemental_spirit/s1a4':.15,
   'fire_walk/s1a1':.15,'summon_spheres/s1a3':.15,'soul_curse/s1a4':.15
 };
 const extraUnits=new Set(('sight/sight_count ruwach/ruwach_count blitz_beat/blitz_count claymore_trap/trap_count call_spirits/s1a1 call_homunculus/s1a3 summon_flora/s2a1 hells_plant/s1a1 silver_sniper/s1a1 warg_strike/s1a1 elemental_spirit/s1a1 summon_spheres/s1a1 shadow_warrior/s2a1 reproduce/s1a1').split(' '));
 // Test one talent at a time. Opposite paths cannot be added together.
 function hitGuide(s,model){
   const id=s.id,notes=[],nodes=(trees[s.job]||[]).flatMap(b=>b.nodes).filter(n=>n.skill===id&&!n.learn);
   const result=model.direct(s)?model.simulate(s,{fieldEstimate:true}):null;
   const base=id==='signum_crucis'?6:result?.count;
   const scenario=id==='signum_crucis'||id==='caltrops'||!!result?.pattern?.note;
   let add=false,more=false,again=false,targets=false,secondary=false;
   for(const n of nodes){
     const k=id+'/'+n.id,step=n.bolts||n.hits;
     if(step&&base){
       add=true;
       notes.push(n.name+'每點 +'+step+' 段，單看這個節點點滿時 '+base+' → '+(base+step*n.max)+' 段。');
     }
     if(n.echo){again=true;notes.push(n.name+'可再施放一次，第二輪另計。')}
     if(base&&/流血|命中後留下持續傷害區域|每 0.5 秒追加|追加相當於盾擊|使敵人灼燒/.test(n.desc||'')){
       secondary=true;
       notes.push(n.name+'另計追加傷害。'+n.desc+'。不併入每輪直擊段數。');
     }
     if(!step&&/多選.{0,10}目標|目標數量參數/.test(n.desc||'')){
       targets=true;notes.push(n.name+'影響可命中的目標數，不直接加到單一頭目。');
     }
     const duration=extraDuration[k]||(['crucis_dur','caltrop_dur'].includes(n.id)?0.15:0);
     if(!base)continue;
     const mod=extraUnits.has(k)?{extraUnits:n.max}:duration?{duration:n.max*duration}:
       n.id==='rearm'?{rearm:true}:n.id==='deadly_dive'?{deadlyDive:true}:n.id==='big_charge'?{bigTrap:true}:null;
     if(mod){
       const count=id==='signum_crucis'?Math.floor(6*(1+mod.duration)+1e-9):model.simulate(s,{fieldEstimate:true},mod)?.count;
       if(count&&count!==base){
         more||=count>base;
         notes.push(n.name+'單獨點滿，全程命中估計 '+base+' → '+count+' 段。');
       }
     }
   }
   if(id==='aqua_benedicta'){more=true;notes.push('天使之光的法陣延長天賦也會延長水窪，可能多跳。')}
   const title=base?(scenario?'情境 ':'基礎 ')+base+' 段':s.support?'無直擊':s.unit==='中毒'?'中毒按時間跳傷':'觸發段數待確認';
   const tags=[add&&'可加段',more&&'可增加命中',again&&'可再施放',targets&&'增加目標',secondary&&'另有追加傷害'].filter(Boolean);
   const talent=tags.length?'天賦'+tags.join('、'):s.support?'輔助／控制':!base?'天賦加段待確認':'未見直接加段天賦';
   if(s.rankStep)notes.push('以初始發數示範，升階另加發數。');
   if(id==='signum_crucis')notes.push('目標留在法陣 6 秒，每滿 1 秒計 1 跳。');
   if(result?.pattern?.note)notes.push(result.pattern.note);
   if(id==='adoramus')notes.push('第二篇詩篇點滿後每輪 6 段，連放兩輪全中才是 12 段。');
   return {title,talent,base,notes:[...new Set(notes)],add,again,targets,more,secondary};
 }
 const openingSkills={
   'acolyte/0/fountain':'heal','acolyte/1/divine_judgement':'signum_crucis','acolyte/2/light_strike':'holy_smite',
   'mage/0/fire_conduit':'firebolt','mage/1/water_conduit':'coldbolt','mage/2/wind_conduit':'lightning',
   'mage/2/soul_split':'soul_strike','archer/0/aa_storm':'double_strafe'
 };
 function effects(plans,job,s,hypothesis){
   const chosen=[],seen=new Set();
   let unlock=false;
   for(let id=job;id&&trees[id]&&!seen.has(id);id=jobs.find(j=>j.id===id)?.parent){
     seen.add(id);
     const plan=plans.get(id);
     const points=plan&&!rules.validate(id,plan.points,plan.budget)?plan.points:{};
     trees[id].forEach((b,i)=>b.nodes.forEach(n=>{
       if(n.learn&&n.skill===s.id)unlock=true;
       const test=hypothesis&&id===s.job&&n.path?.startsWith(s.id+'.');
       const v=test?(n.path===hypothesis?n.max:0):points[key(i,n)];
       if(v)chosen.push({n,v,id,key:id+'/'+i+'/'+n.id});
     }));
   }
   const has=k=>chosen.some(x=>x.key===k);
   const bolts=['firebolt','coldbolt','lightning'],index=bolts.indexOf(s.id);
   const conduit=index>=0&&has('mage/'+index+'/'+['fire','water','wind'][index]+'_conduit');
   const element=s.id==='thunderstorm'&&has('mage/0/firestorm')?'fire':s.element;
   const result={spent:0,specific:0,learned:!unlock,applied:[],omitted:[],direct:1};
   if(s.id==='atk_rod')result.infused=chosen.some(({id,n})=>id==='mage'&&n.id.endsWith('_infusion'));
   if(index>=0&&has('mage/1/slow'))result.blocked='箭術轉換後的共享倍率待確認';
   for(const {n,v,key:k} of chosen){
     result.spent+=v;
     if(hpRates.has(n)){
       const value=hpRates.get(n)*v;
       result.hpPct=(result.hpPct||0)+value;
       (result.hpNodes??=[]).push({name:n.name,points:v,value});
       continue;
     }
     if(openingSkills[k]===s.id&&s.id)result.openingTalent=n.name;
     if(n.skill===s.id){
       result.specific+=v;
       if(n.learn)result.learned=true;
     }
     if(k==='acolyte/1/crucis_dur'&&s.id==='aqua_benedicta'){
       result.duration=.15*v;result.applied.push(n.name+' '+v+' 點');continue;
     }
     if(n.learn||n.skill&&n.skill!==s.id&&!(conduit&&bolts.includes(n.skill)))continue;
     if(n.element&&n.element!==element)continue;
     if(n.area&&!s.area||n.hybrid&&s.stat!=='混合')continue;
     let applied=false;
     if(n.skill===s.id){
       const key=s.id+'/'+n.id;
       const life=extraDuration[key];
       if(life){result.duration=(result.duration||0)+life*v;applied=true}
       if(extraUnits.has(key)){result.extraUnits=(result.extraUnits||0)+v;applied=true}
       const flag={deadly_dive:'deadlyDive',big_charge:'bigTrap',rearm:'rearm'}[n.id];
       if(flag&&k.startsWith('hunter/')){result[flag]=true;applied=true}
     }
     if(['assassin/0/s1a1','assassin/0/s2bf','guillotine_cross/0/s2a1','guillotine_cross/1/s1a1','guillotine_cross/1/s2a1',
         'thief/0/fan','thief/0/bomb_count'].includes(k)){result.extraTargets=v;applied=true}
     if(['assassin/0/s2b2','assassin/2/s2b3','guillotine_cross/0/s1b3','guillotine_cross/0/s2b3',
         'guillotine_cross/1/s1b3'].includes(k)){result.mark=5*v;applied=true}
     const duration={'thief/2/hiding_dur':.15,'thief/2/step_dur':.05,'thief/2/caltrop_dur':.15,'assassin/1/s1a1':.15,'assassin/1/s1af':.6,
       'assassin/1/s2a2':.2,'assassin/1/s2af':1,'assassin/2/s1a1':.15,'assassin/2/s1af':.6,
       'guillotine_cross/2/s1a2':.15,'guillotine_cross/2/s1af':.5,'guillotine_cross/2/s2a1':.15,'guillotine_cross/2/s2af':.6}[k];
     if(duration){result.duration=(result.duration||0)+duration*v;applied=true}
     if(k==='thief/2/caltrop_count'){result.cells=v;applied=true}
     if(['assassin/0/s1a3','assassin/0/s2a2','guillotine_cross/0/s1a3','guillotine_cross/1/s1a3','guillotine_cross/1/s2b2'].includes(k)){
       result.bleed=(s.id==='grimtooth'?.2:.15)*v;applied=true;
     }
     if(['poison_bomb','envenom','venom_knife','poison_smoke','venom_dust','enchant_poison'].includes(s.id)){
       const poison={'thief/0/toxicology':['poisonDmg',.04],'thief/0/edp':['poisonTime',1],'thief/0/potent':['poisonFast',.1],
         'thief/0/poison':['poisonMult',.05],'thief/0/poison_react':['poisonVuln',.01],'thief/0/toxin':['poisonTime',1],
         'assassin/1/p0':['poisonDmg',.04],'assassin/1/p1':['poisonVuln',.03],'assassin/1/p4':['poisonTime',.5],
         'assassin/1/s1a2':['poisonMult',.2],'assassin/2/s2a3':['poisonFlat',4]}[k];
       if(poison){const [field,amount]=poison;result[field]=(result[field]||0)+amount*v;applied=true}
     }
     if(k==='acolyte/1/crucis_dur'&&s.id==='signum_crucis'){result.fieldDuration=.15*v;applied=true}
     if(k==='arch_bishop/0/s1b3'&&s.id==='adoramus')result.mark=5*v;
     if(k==='hunter/2/heavy_shot'){result.heavy=true;applied=true}
     if(k==='archer/1/insight'&&['魔法','混合'].includes(s.stat)){result.int=2*v;applied=true}
     if(n.melee&&(s.stat!=='近戰物理'||['raid','graffiti','demonstration','summon_flora','venom_dust'].includes(s.id)))continue;
     for(const field of ['dmg','cd','cast','skillCast','bolts','hits','melee','general','area','hybrid','elite','undead','crit','critical','repeat','echo','pierce','skillPierce']){
       if(n[field]==null)continue;
       result[field]=(result[field]||0)+n[field]*v;
       if(n.skill&&(field==='crit'||field==='critical')){
         const key=field==='crit'?'localCrit':'localCritical';
         result[key]=(result[key]||0)+n[field]*v;
       }
       applied=true;
     }
     if(k==='swordsman/0/magnum_inferno'){result.direct*=.15;applied=true}
     if(k==='swordsman/1/auto_berserk'&&has('swordsman/1/berserk')){result.direct*=1+.08*v;applied=true}
     const entry=n.name+' '+v+' 點';
     if(applied)result.applied.push(entry);
     if(!applied||n.desc?.includes('待確認'))result.omitted.push(entry);
   }
   return result;
 }
 function alternatives(plans,job,skill){
   const rows=[];
   for(const b of trees[skill.job]||[]){
     for(const [path,label] of Object.entries(b.paths||{})){
       if(!path.startsWith(skill.id+'.'))continue;
       const nodes=b.nodes.filter(n=>n.path===path);
       if(!nodes.length)continue;
       rows.push({path,label,points:nodes.reduce((sum,n)=>sum+n.max,0),t:effects(plans,job,skill,path)});
     }
   }
   return rows;
 }
 const group=ids=>new Set(ids.split(' '));
 const locks=group('judex sonic_blow cross_impact cross_ripper_slasher dark_claw holy_cross pierce acid_demonstration hundred_spear eswhoo cross_slash chain_combo metallic_sound tetra_vortex arms_cannon shield_press');
 function hitPaths(s,model,data,job=s.job,{amount=10,double=false,rank=1}={}){
   const id=s.id,guide=hitGuide(s,model),base=guide.base;
   if(!base)return {rows:[],note:guide.title};
   const {unit,cap,qty,novice,passes,isUnit}=model.expedition(s,job,amount);
   const boost=model.jobBoost(data,job,id,{mode:'raid',boss:true});
   const stageBoost=model.jobBoost(data,job,id,{mode:'stage',boss:true});
   const paths=alternatives(new Map(),s.job,s);
   const nodes=trees[s.job].flatMap(b=>b.nodes).filter(n=>(n.skill===id&&!n.learn)||(id==='aqua_benedicta'&&n.id==='crucis_dur'));
   const canRepeat=model.chance(s).canRepeat&&!['counter_kick','auto_counter'].includes(id);
   const effectiveRank=Number.isSafeInteger(rank)&&rank>0&&rank<Number.MAX_SAFE_INTEGER-100?rank:1;
   const important=n=>n.hits||n.bolts||n.echo||extraUnits.has(id+'/'+n.id)||extraDuration[id+'/'+n.id]||
     ['crucis_dur','caltrop_dur','rearm','big_charge','deadly_dive'].includes(n.id);
   if(!paths.length){
     const t={};
     for(const n of nodes.filter(important)){
       for(const key of ['hits','bolts','echo'])if(n[key])t[key]=(t[key]||0)+n[key]*n.max;
       if(extraUnits.has(id+'/'+n.id))t.extraUnits=n.max;
       if(n.id==='crucis_dur'||n.id==='caltrop_dur')t.duration=.15*n.max;
     }
     paths.push({label:'天賦點滿',t});
   }

   function compare({path,label,points,t},basic=false){
     const chosen=basic?[]:nodes.filter(n=>n.path===path);
     const keys=chosen.filter(important);
     const names=keys.map(n=>n.name+' '+n.max+' 點');
     if(!keys.length&&path&&chosen.length){
       const target=chosen.find(n=>/多選.{0,10}目標|目標數量參數/.test(n.desc||'')||(locks.has(id)&&n.desc?.includes('數量參數')));
       const key=target||chosen.at(-1);
       names.push(key.name+' '+key.max+' 點'+(target?'，加目標':'，不加段'));
     }
     const rounds=(double||t.echo)&&canRepeat?2:1;
     const per=(raid,extra,ordinary=false)=>{
       const params={fieldEstimate:true};
       if(raid)params.jobBoost=boost;
       else if(ordinary)params.jobBoost=stageBoost;
       if(raid&&s.rankStep&&!novice)params.shots=base-1+effectiveRank;
       if(id==='signum_crucis')return Math.floor(6*(1+(t.duration||0))+1e-9);
       if(extra)params.expedition={job,amount:extra};
       return model.simulate(s,params,t)?.count;
     };
     const normal=per(false,0),stage=per(false,0,true),raid=per(true,qty);
     const innate=isUnit?t.extraUnits||0:(t.hits||0)/passes;
     return {side:path?(path.endsWith('.a')?'左線':'右線'):'',label,points,names,
       normal,stage,stageTotal:stage*rounds,raid,rounds,total:normal*rounds,raidTotal:raid*rounds,innate,
       panel:innate+qty,raidMax:raid*(canRepeat?2:1),echo:!!t.echo,conditional:!!(t.bigTrap||t.deadlyDive)};
   }
   const basic=compare({label:'基本',t:{}},true),rows=paths.map(path=>compare(path));
   const note=novice?'超級初學者的共用技能僅抽傷害強化。':
     s.rankStep?'每升一階每個目標多 1 發。請填含共享強化的有效階級，遠征最高階待確認。':
     id==='rolling_cutter'?'每圈打中同一隻王算 1 下。迴旋計數最多 5 層，雙重不會追加第三輪。':
     locks.has(id)||guide.targets&&!cap?'增加目標不會多打同一隻王。':
     passes===2?'每發去、回都中才算 2 下。':
     id==='adoramus'?'每次衝擊都要落在王身上。雙重最多 2 輪，右線的傷害加成另計。':
     !cap?'此處只列單一目標命中，沒有套用額外的數量加成。':'';
   return {rows,basic,base,unit,cap,qty,note,rankStep:s.rankStep&&!novice,bonus:boost.hits||0,
     scenario:guide.title.startsWith('情境')||isUnit,canRepeat};
 }
 // Summarize only the displayed branch. A route can include passives that
 // affect other skills, so don't treat a path alone as a skill modifier.
 function branchSummary(plan){
   const branch=trees[plan.job][plan.branch],groups=new Map();
   let total=0;
   for(const n of branch.nodes){
     const count=plan.points[key(plan.branch,n)];
     if(!count)continue;
     const id=n.skill||n.path?.split('.')[0]||'';
     if(!groups.has(id))groups.set(id,{id,points:0,learn:0,linked:0,path:'',stats:new Map(),notes:[]});
     const group=groups.get(id);
     total+=count;
     group.points+=count;
     if(n.path)group.path=branch.paths?.[n.path]||'';
     if(n.learn){group.learn+=count;continue}
     if(n.path&&!n.skill)group.linked+=count;
     const note=(type,text)=>group.notes.push({type,name:n.name,count,text});
     const raw=n.desc||'效果待確認';
     if(raw.includes('待確認')){note('待確認',raw);continue}
     const add=(label,unit,value)=>{
       const k=label+'|'+unit;
       if(!group.stats.has(k))group.stats.set(k,{label,unit,value:0});
       group.stats.get(k).value+=value;
     };
     // Converted range is already included in the verified damage factor.
     if(n.dmg&&raw.includes('專屬範圍轉為傷害')){
       add('傷害','%',n.dmg*100*count);
       note('轉換','專屬範圍已轉入傷害，不重複計入範圍');
       continue;
     }
     // Accept explicit, additive per-rank lines and single-rank bonuses.
     // Never scale timers, caps, proc counts, or a second clause by inference.
     const equip=raw.match(/^(需裝備[^，。]+)，/);
     let text=raw.slice(equip?.[0].length||0),tail='';
     if(n.dmg&&text.includes('，')){
       tail=text.slice(text.indexOf('，')+1);
       text=text.slice(0,text.indexOf('，'));
     }
     const fixed=n.max===1;
     const parts=text.replace(/^每點\s*/,'').split('、').map(s=>
       s.match(/^([\p{Script=Han}a-zA-Z\d ]+) ([+−-])(\d+(?:\.\d+)?)(%| 秒)?(（\d+ 秒）|（依技能單位換算）)?$/u));
     if((fixed||text.startsWith('每點'))&&parts.every(Boolean)){
       for(const [,title,sign,amount,unit='',post=''] of parts){
         const label=n.dmg&&title.endsWith('傷害')?'傷害':title;
         // The tooltip rounds some values, e.g. 1/15 is displayed as 6.67%.
         const factor=label==='穿透機率'?n.skillPierce??n.pierce:label==='傷害'?n.dmg??n.general:null;
         const value=(factor!=null?factor*100:Number(amount)*(sign==='+'?1:-1))*count;
         const timing=post.includes('秒')?post:'';
         if(equip||timing||/^(對|受擊|施放後|普通攻擊|命中|3 秒流血|範圍技能)/.test(label)||(!n.skill&&n.path)){
           note('條件',(equip?.[0]||'')+label+' '+signedAmount(value,unit)+timing);
         }else if(n.skill==='signum_crucis'&&n.id==='crucis_dmg')add('法陣每跳傷害',unit,value);
         else if(n.skill==='adoramus'&&n.hits)add('每輪聖光',' 道',n.hits*count);
         else add(label,unit,value);
       }
       if(tail)note('附加',scaleNote(tail,count));
     }else{
       // Show the original condition intact for irregular effects.
       if(n.dmg)add('傷害','%',n.dmg*100*count);
       const condition=!!equip||!n.skill&&n.path||/觸發|命中|施放|擊殺|需裝備|期間|受擊|受到|低於|時|生效|站定|靜止|普攻/.test(raw);
       if(!n.dmg||tail)note(condition?'條件':'效果',scaleNote(n.dmg?tail:raw,count));
     }
   }
   const rows=[...groups.values()].sort((a,b)=>Number(!a.id)-Number(!b.id));
   for(const group of rows){
     group.stats=[...group.stats.values()].map(({label,value,unit})=>({label,amount:signedAmount(value,unit)}));
   }
   return {total,groups:rows};
 }
 function signedAmount(value,unit){
   return (value<0?'−':'+')+Number(Math.abs(value).toFixed(2))+unit;
 }
 function scaleNote(text,count){
   // Keep the timing, target and caps of a conditional bonus. Only the
   // number tied directly to a rank is scalable. Leave complex clauses intact.
   if(count===1||text.includes('並增加'))return text;
   const times=n=>Number((Number(n)*count).toFixed(2));
   return text.replace(/每點(多[\p{Script=Han}]+) (\d+)([^，]+，(?:去回程)?全中同一敵人時多 )(\d+) 段$/u,
       (_,action,n,unit,hits)=>action+' '+times(n)+unit+times(hits)+' 段')
     .replace(/(\d+(?:\.\d+)?)%／點/g,(_,value)=>times(value)+'%')
     .replace(/每點(在 \d+ 秒內追加該次傷害的|[^，。、「」\d+−]*?) ([+−]?)(\d+(?:\.\d+)?)/gu,
       (full,label,sign,value)=>{
         const additive=/(有|增加|再加|降低|縮短|緩速|致盲|每秒回復|額外發射|額外祝福|減少|造成|造成每秒|持續|多抵擋|額外閃避|額外獲得|傷害的|HP 的|冷卻的)$/.test(label);
         return sign||additive?label+' '+sign+times(value):full;
       });
 }
 return {rules,empty,key,change,link,parse,hitGuide,hitPaths,effects,alternatives,finals,family,endpoint,share,restore,readPlans,connections,branchSummary};
}
if(typeof module==='object'&&module.exports)module.exports=createPlanner;
function mountPlanner(){
 const listen=typeof window!=='undefined'&&window.HansApp?.listen||((type,fn)=>window.addEventListener(type,fn));
 window.HansTalents=(()=>{
 const by=id=>document.getElementById(id),el=name=>by('tal-'+name);
 const {jobs,skills,version}=JSON.parse(by('skill-data').textContent);
 const trees=JSON.parse(by('talent-data').textContent);
 const icons=JSON.parse(by('skill-icons').textContent);
 const planner=createPlanner(trees,jobs,version);
 const {rules,empty,key,change,hitGuide,hitPaths,effects,alternatives,finals,family,endpoint,share,restore,readPlans,connections,branchSummary}=planner;
 const labels=new Map(skills.map(s=>[s.id,s.name]));
 const defaultCalcText=el('calc').textContent;
 // A path identifies a branch of the tree. Its passive may affect other skills.
 function context(n,path){
   if(n.skill)return path?'路線「'+path+'」':'';
   if(n.path){
     const source=labels.get(n.path.split('.')[0]);
     return [source,path].filter(Boolean).join('／')+' 路線';
   }
   if(n.desc?.includes('裝備'))return '裝備條件';
   if(/普攻|普通攻擊/.test(n.desc))return '普攻相關';
   return '被動天賦';
 }
 function description(n,name){
   if(n.learn)return '解鎖「'+(name||n.name)+'」';
   const text=n.desc||'效果待確認';
   if(!name)return text;
   const target='「'+name+'」';
   if(n.skill==='signum_crucis'&&n.id==='crucis_dmg'){
     return target+'法陣每跳傷害，每點 +'+percentage(n.dmg)+'%';
   }
   if(text.includes(name))return text.replace(name,target);
   if(text.startsWith('每點施放後'))return '施放'+target+'後，每點'+text.slice(5);
   if(text.startsWith('每點受擊目標'))return target+'命中後，每點使'+text.slice(2);
   if(text.startsWith('每點'))return target+'每投入 1 點，'+text.slice(2).replace(/^傷害 /,'技能傷害 ');
   if(text.startsWith('普攻有'))return text.replace('觸發','觸發'+target);
   if(text.startsWith('擊殺'))return '關聯技能'+target+' · '+text;
   if(text.startsWith('延長技能'))return '延長'+target+text.slice(4);
   return target+text;
 }
 const rates={dmg:'傷害',cd:'冷卻速度',general:'傷害',cast:'詠唱速度',skillCast:'詠唱速度',
   crit:'暴擊率',critical:'暴擊傷害',repeat:'雙重施放率',echo:'雙重施放率',pierce:'穿透機率',
   skillPierce:'穿透機率',melee:'近戰攻擊力',elite:'對王與菁英',undead:'對王與不死系',
   area:'範圍技能傷害',hybrid:'混合傷害',bolts:'每目標發數',hits:'數量',fieldDuration:'持續時間'};
 const percentage=x=>Number((100*x).toFixed(2));
 function rankSummary(n,count){
   // Only explicit per-rank values are safe to scale. Keep the description's units.
   if(n.skill==='signum_crucis'&&n.id==='crucis_dur')n={...n,fieldDuration:.15};
   const fields=Object.keys(rates).filter(k=>Number.isFinite(n[k]));
   return fields.map(k=>{
     const flat=k==='hits'||k==='bolts';
     const points=(k==='cd'||k==='cast')&&!n.desc.includes('%');
     const label=k==='cd'&&n.desc.includes('急速')?'急速':rates[k];
     const at=i=>(i?'+':'')+(flat?n[k]*i:percentage(n[k]*i))+(flat||points?'':'%');
     const parts=[label+' '+at(count)];
     if(count+1<n.max)parts.push('下一點 '+at(count+1));
     if(count<n.max)parts.push('點滿 '+at(n.max));
     return parts.join(' → ');
   });
 }
 const plans=new Map(),undo=new Map(),panels=new Map();
 const msg=text=>{el('message').textContent=text;el('url').hidden=true};
 const stages=['','一轉','二轉','三轉'];
 const scales=[75,90,100,115,130];
 const small=()=>window.matchMedia?.('(max-width: 1020px)').matches;
 let quick,scale=2,overview=!small(),job=finals[0].id,active=job,calculator=jobs[0].id,selected,restoredNode;
 const get=id=>plans.get(id)||empty(id);
 const historyOf=id=>undo.get(id);
 const current=()=>get(active);
 const branchOf=p=>trees[p.job][p.branch];
 const amount=(p,n,i=p.branch)=>p.points[key(i,n)]||0;
 function problem(p,n){
   const need=rules.gate(p.job,p.branch,n.row);
   if(need>=p.budget)return '前排需先投入 '+need+' 點，本轉固定 '+p.budget+' 點，無法再點此天賦。';
   return rules.check(p.job,p.branch,n.id,p.points,p.budget);
 }
 const make=(tag,txt,cls)=>{
   const element=document.createElement(tag);
   if(txt!=null)element.textContent=txt;
   if(cls)element.className=cls;
   return element;
 };
 function icon(id,size=32){
   const holder=make('span',null,'tal-icon');
   holder.setAttribute('aria-hidden','true');
   holder.style.setProperty('--icon-size',size+'px');
   if(!id||!HansPortraits.mount(holder,{path:'icons/'+id+'.png',size:[24,24],alt:'',icon:true},size,size,true)){
     holder.textContent='?';holder.title='圖示待確認';
   }
   return holder;
 }
 const skillIcon=(id,size)=>icon(icons.skills[id],size);
 for(const j of finals)el('job').append(new Option([j.name,...j.aliases].join('／'),j.id));
 const link=()=>share(plans,job,active);
 function sync(){
   try{history.replaceState(null,'',link());window.HansApp?.remember()}catch{}
 }
 function selectStage(id,n){
   if(!family(calculator).some(j=>j.id===id))calculator=job;
   active=id;
   const plan=current(),nodes=branchOf(plan).nodes;
   selected=n||nodes.find(x=>amount(plan,x))||nodes.find(x=>!x.row)||nodes[0];
 }
 const boardObserver=typeof ResizeObserver==='function'?new ResizeObserver(drawAll):null;
 // Keep the editing mode local to this view. Never restore a destructive tap mode.
 const tools=el('taps');
 const readout=make('div'),focusName=make('strong'),feedback=make('span'),unlockButton=make('button','補前置');
 readout.setAttribute('role','status');
 readout.append(focusName,feedback,unlockButton);
 unlockButton.onclick=()=>quick?.openNode();
 const modes=make('div'),undoTap=make('button','復原');
 modes.setAttribute('role','group');modes.setAttribute('aria-label','點擊天賦圖示時的操作');
 let tapMode='view';
 const actions=new Map();
 function setMode(value){
   tapMode=value;
   for(const [mode,btn] of actions)btn.setAttribute('aria-pressed',String(mode===value));
 }
 modes.append(make('span','點圖示'));
 for(const [mode,label] of Object.entries({view:'查看',add:'＋1',max:'點滿',minus:'退 1'})){
   const btn=make('button',label);
   btn.onclick=()=>setMode(mode);
   actions.set(mode,btn);modes.append(btn);
 }
 undoTap.onclick=()=>panels.get(active).back.onclick();
 modes.append(undoTap);tools.append(readout,modes);
 listen('deactivate',()=>setMode('view'));
 function tap(id,n){
   selectStage(id,n);
   const plan=current(),v=amount(plan,n),left=plan.budget-rules.total(plan.points);
   const delta=tapMode==='minus'?(v?-1:0):tapMode==='max'?n.max-v:tapMode==='add'&&v<n.max?1:0;
   if(delta){
     const result=change(plan,n,delta);
     if(result.plan){assign(result.plan);return}
   }
   render();sync();
   if(tapMode==='minus'&&!v&&!problem(plan,n))feedback.textContent='尚未配點';
   if(delta>left&&!problem(plan,n))feedback.textContent='還差 '+(delta-left)+' 點才能點滿';
 }
 function loadLine(){
   setMode('view');
   el('job').value=job;
   const line=family(job);
   el('path').textContent=line.map(j=>j.name).join(' → ');
   el('stages').replaceChildren();el('panels').replaceChildren();
   el('stages').style.setProperty('--count',line.length);
   el('all').hidden=line.length===1;
   boardObserver?.disconnect();
   panels.clear();
   for(const j of line){
     const id=j.id;
     if(!plans.has(id))plans.set(id,empty(id));
     if(!undo.has(id))undo.set(id,[]);
     const card=make('div',null,'tal-stage'),tab=make('button'),spent=make('small'),bar=make('progress');
     tab.setAttribute('aria-label',stages[j.stage]+' '+j.name);
     tab.append(make('span',stages[j.stage]),make('strong',j.name),spent,bar);
     tab.onclick=()=>{overview=false;selectStage(id);render();sync()};
     card.append(tab);el('stages').append(card);
     const panel=make('div',null,'tal-panel'),header=make('div',null,'tal-head');
     const back=make('button','復原'),clear=make('button','重置'),left=make('small');
     back.setAttribute('aria-label',j.name+' 復原');clear.setAttribute('aria-label',j.name+' 重置');
     back.onclick=()=>{
       const old=historyOf(id).pop();if(!old)return;
       const rebuild=get(id).branch!==old.branch;
       plans.set(id,old);selectStage(id);if(rebuild)buildBoard(id);render();sync();
     };
     clear.onclick=()=>{if(active!==id)selectStage(id);assign({...get(id),points:{}})};
     const heading=make('strong');
     header.append(heading,left,back,clear);
     const branches=make('div',null,'tal-branches'),board=make('div',null,'tal-board');
     panel.setAttribute('role','group');panel.setAttribute('aria-label',j.name+'天賦樹');
     branches.setAttribute('role','group');branches.setAttribute('aria-label',j.name+'天賦分支');
     trees[id].forEach((b,i)=>{
       const button=make('button');
       button.append(icon(icons.trees[id][i].icon,18),make('span',b.name),make('small'));
       button.onclick=()=>{
         if(get(id).branch!==i){plans.set(id,{...get(id),branch:i});buildBoard(id)}
         selectStage(id);render();sync();
       };
       branches.append(button);
     });
     panel.append(header,branches,board);el('panels').append(panel);
     const part={j,card,tab,spent,bar,panel,branches,board,heading,back,clear,left,buttons:new Map()};
     panels.set(id,part);buildBoard(id);
     boardObserver?.observe(board);
   }
   const focus=restoredNode?.id===active&&restoredNode.branch===current().branch?
     branchOf(current()).nodes.find(n=>n.id===restoredNode.node):null;
   restoredNode=null;
   selectStage(active,focus);render();
 }
 function assign(next){
   const history=historyOf(next.job);
   history.push(get(next.job));if(history.length>120)history.shift();
   plans.set(next.job,next);render();sync();
 }
 let sideMode,summaryPlan;
 function summaryLayout(){
   const side=(!overview||panels.size===1)&&!window.matchMedia?.('(max-width: 820px)').matches;
   if(sideMode===side)return;
   sideMode=side;
   el('summary').open=side;
 }
 listen('resize',summaryLayout);
 function showSummary(plan,branch){
   summaryLayout();
   if(summaryPlan===plan)return;
   summaryPlan=plan;
   const {total,groups}=branchSummary(plan);
   el('scope').textContent=panels.get(plan.job).j.name+' · '+branch.name;
   el('count').textContent=total+' 點';
   const holder=el('groups');
   holder.replaceChildren();
   if(!total){
     holder.append(make('p','這個分支尚未配點。選取技能並加點後，這裡會列出各項加成。','tal-empty'));
     return;
   }
   for(const group of groups){
     const block=make('section',null,'tal-group');
     const heading=make('h3',labels.get(group.id)||'通用被動');
     if(group.path)heading.append(make('small',group.path));
     heading.append(make('b',group.points+' 點'));
     block.append(heading);
     if(group.learn){
       const split='解鎖 '+group.learn+' 點 · 專屬強化 '+(group.points-group.learn-group.linked)+' 點';
       block.append(make('small',split+(group.linked?' · 路線被動 '+group.linked+' 點':'')));
     }
     if(group.stats.length){
       const stats=make('div',null,'tal-stats');
       for(const {label,amount} of group.stats){
         const row=make('span',label);
         row.append(make('b',amount));
         stats.append(row);
       }
       block.append(stats);
     }
     for(const {type,name,count,text} of group.notes){
       const row=make('p',null,'tal-note');
       row.append(make('b',type),make('strong',name+' '+count+' 點'),make('span',text));
       block.append(row);
     }
     holder.append(block);
   }
 }
 function render(){
   quick?.checkUndo();
   msg('');
   let total=0,cap=0;
   el('all').setAttribute('aria-pressed',String(overview));
   el('panels').style.setProperty('--count',overview?panels.size:1);
   el('panels').dataset.all=String(overview&&panels.size>1);
   for(const [id,part] of panels){
     const plan=get(id),spent=rules.total(plan.points),left=plan.budget-spent;
     total+=spent;cap+=plan.budget;
     part.tab.setAttribute('aria-pressed',String(!overview&&id===active));
     part.card.dataset.active=String(id===active);
     part.panel.hidden=!overview&&id!==active;
     part.panel.dataset.active=String(id===active);
     part.spent.textContent=spent+' / '+plan.budget;
     part.bar.max=plan.budget;part.bar.value=spent;
     part.left.textContent='剩 '+left+' 點';
     part.back.disabled=!historyOf(id).length;part.clear.disabled=!spent;
     if(part.panel.hidden)continue;
     part.heading.textContent=(overview?part.j.name+' · ':'')+branchOf(plan).name;
     trees[id].forEach((b,i)=>{
       const button=part.branches.children[i],used=b.nodes.reduce((sum,n)=>sum+amount(plan,n,i),0);
       const locked=part.j.stage>=2&&spent>0&&!used;
       button.lastChild.textContent=String(used);
       button.setAttribute('aria-label',b.name+' '+used+' 點'+(locked?'，已鎖定，仍可查看':''));
       button.setAttribute('aria-pressed',String(i===plan.branch));
       if(i===plan.branch){
         part.panel.dataset.spec=locked?'locked':used&&part.j.stage>=2?'active':'none';
       }
     });
     for(const n of branchOf(plan).nodes){
       const {node,select,rank}=part.buttons.get(n.id),v=amount(plan,n);
       const stop=v===n.max?'已滿':problem(plan,n);
       node.dataset.state=v===n.max?'full':v?'spent':stop?'locked':'available';
       node.dataset.selected=String(selected===n);
       select.setAttribute('aria-pressed',String(selected===n));
       rank.textContent=v+'/'+n.max;
       select.title=n.name+' '+rank.textContent+' · '+(stop||'可配點');
       select.setAttribute('aria-label',select.title);
     }
   }
   el('total').textContent='合計 '+total+' / '+cap+' 點';
   const plan=current(),branch=branchOf(plan),n=selected,count=amount(plan,n),info=el('info');
   showSummary(plan,branch);
   const left=plan.budget-rules.total(plan.points);
   el('balance').textContent='剩餘 '+left+' 點';
   const head=make('div',null,'tal-heading');
   head.append(make('strong',n.name),make('b',count+' / '+n.max));
   const path=n.path&&branch.paths?.[n.path];
   const title=[panels.get(active).j.name,branch.name,'第 '+(n.row+1)+' 排',context(n,path)].filter(Boolean).join(' · ');
   const name=labels.get(n.skill);
   info.replaceChildren(make('small',title),head,make('p',description(n,name)));
   rankSummary(n,count).forEach((line,i)=>{
     const row=make('small',(i?'':'天賦累計 · ')+line,'tal-sum');
     row.title='僅列本節點加成，單次傷害請查看試算。';
     info.append(row);
   });
   if(n.req.length)info.append(make('small','需點滿 '+n.req.map(id=>branch.nodes.find(p=>p.id===id)?.name??'待確認').join('、')));
   el('skill').hidden=!name;
   if(name){el('skill').href='#skill-'+n.skill;el('skill').textContent='查看'+name+'與試算 →'}
   el('calc').textContent=name?'估算'+name+'單段傷害 →':defaultCalcText;
   el('calc').onclick=name?()=>{window.HansCalc?.requestStrike?.(calculator,n.skill)}:null;
   const stop=count===n.max?'已點滿':problem(plan,n),remove=count?change(plan,n,-1).error:'';
   el('minus').disabled=!count||!!remove;
   el('minus').title=remove||(!count?'尚未配點':'退 1 點');
   el('plus').disabled=!!stop;
   el('plus').title=stop||'加 1 點';
   el('minus').setAttribute('aria-label',n.name+' 退 1 點');
   el('plus').setAttribute('aria-label',n.name+' 加 1 點');
   el('max').setAttribute('aria-label',n.name+' 點滿');
   el('max').disabled=!!stop||n.max-count>left;
   el('reason').textContent=remove?'無法退點 · '+remove:count===n.max?'已點滿':stop||'可再投入 '+Math.min(left,n.max-count)+' 點';
   focusName.textContent=n.name+' '+count+'/'+n.max;
   feedback.textContent=(tapMode==='minus'&&remove)||(count===n.max?'已滿 · 剩 '+left+' 點':stop||'剩 '+left+' 點');
   unlockButton.hidden=!quick||!stop||count===n.max||!left||/專精|擇一|無法再點/.test(stop);
   undoTap.disabled=!historyOf(active).length;
   window.HansSkills?.preview(get(calculator),n);
   info.parentElement.scrollTop=0;
   drawAll();
 }
 function buildBoard(id){
   const part=panels.get(id),{board,buttons}=part,plan=get(id),branch=branchOf(plan),nodes=branch.nodes;
   const art=icons.trees[id][plan.branch];
   board.replaceChildren();buttons.clear();
   board.style.setProperty('--tal-cols',String(Math.max(...nodes.map(n=>n.col))+1));
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('aria-hidden','true');board.append(svg);
   const defs=document.createElementNS(svg.namespaceURI,'defs');
   svg.append(defs);
   for(const state of ['off','on']){
     const marker=document.createElementNS(svg.namespaceURI,'marker');
     marker.id='tal-arrow-'+id+'-'+state;
     marker.setAttribute('orient','auto');
     marker.setAttribute('markerUnits','userSpaceOnUse');
     marker.setAttribute('markerWidth','8');marker.setAttribute('markerHeight','8');
     marker.setAttribute('refX','7');marker.setAttribute('refY','4');
     const tip=document.createElementNS(svg.namespaceURI,'path');
     tip.setAttribute('d','M0 0 L7 4 L0 8 Z');tip.setAttribute('class','tal-arrow '+state);
     marker.append(tip);defs.append(marker);
   }
   for(let row=0;row<=Math.max(...nodes.map(n=>n.row));row++){
     const need=rules.gate(id,plan.branch,row),label=make('span',String(need),'tal-gate');
     label.title='第 '+(row+1)+' 排 · 前排需 '+need+' 點';
     label.style.gridArea=(row+1)+' / 1 / auto / -1';board.append(label);
   }
   for(const n of nodes){
     const node=make('div',null,'tal-node'),select=make('button',null,'tal-select');
     node.style.gridArea=(n.row+1)+' / '+(n.col+2);
     node.dataset.learn=n.learn?'1':'0';
     node.setAttribute('role','group');node.setAttribute('aria-label',n.name+' 配點');
     const rank=make('b',null,'tal-rank');
     select.append(icon(art.nodes[n.id],24),rank);
     select.onclick=()=>tap(id,n);
     node.append(select);
     buttons.set(n.id,{node,select,rank});board.append(node);
   }
   part.edges=connections(branch).map(({from,to,kind})=>{
     const path=document.createElementNS('http://www.w3.org/2000/svg','path');
     path.setAttribute('data-kind',kind);svg.append(path);
     return {from:buttons.get(from).node,to:buttons.get(to).node,path,id};
   });
 }
 function drawAll(){
   // Measure the three boards together before writing any SVG paths. Reattaching
   // the page also triggers ResizeObserver even when the geometry is unchanged.
   const changes=[];
   const cx=n=>n.offsetLeft+n.offsetWidth/2;
   for(const part of panels.values()){
     if(part.panel.hidden||!part.board.clientWidth)continue;
     for(const edge of part.edges){
       const {from:a,to:b}=edge;
       const ax=cx(a),bx=cx(b),y=a.offsetTop+a.offsetHeight/2;
       const dir=Math.sign(bx-ax);
       // Leave a side edge for a fork, then turn down the destination column.
       // Same-row prerequisites join the two facing edges directly.
       const start=dir?'M'+(ax+dir*a.offsetWidth/2)+' '+y:'M'+ax+' '+(a.offsetTop+a.offsetHeight);
       const d=start+(a.offsetTop===b.offsetTop?' H'+(bx-dir*b.offsetWidth/2):
         (dir?' H'+bx:'')+' V'+b.offsetTop);
       const open=['spent','full'].includes(a.dataset.state);
       if(edge.d!==d||edge.open!==open)changes.push({edge,d,open});
     }
   }
   for(const {edge,d,open} of changes){
     if(edge.d!==d)edge.path.setAttribute('d',d);
     if(edge.open!==open){
       edge.path.classList.toggle('open',open);
       edge.path.setAttribute('marker-end','url(#tal-arrow-'+edge.id+'-'+(open?'on':'off')+')');
     }
     edge.d=d;edge.open=open;
   }
 }
 function zoom(index){
   scale=Math.min(scales.length-1,Math.max(0,index));
   el('scale').textContent=scales[scale]+'%';
   el('out').disabled=scale===0;el('in').disabled=scale===scales.length-1;
   el('panels').style.setProperty('--zoom',String(scales[scale]/100));
   drawAll();
 }
 el('out').onclick=()=>zoom(scale-1);
 el('in').onclick=()=>zoom(scale+1);
 el('scale').onclick=()=>zoom(2);
 zoom(2);
 if(!boardObserver)listen('resize',drawAll);
 el('all').onclick=()=>{overview=!overview;render()};
 el('job').onchange=()=>{
   job=calculator=el('job').value;
   active=job;overview=!small();loadLine();window.HansCalc?.refresh?.();sync();
 };
 function spend(step){
   const result=change(current(),selected,step);
   if(result.error){el('reason').textContent=result.error;return}
   assign(result.plan);
 }
 el('minus').onclick=()=>spend(-1);
 el('plus').onclick=()=>spend(1);
 el('max').onclick=()=>spend(selected.max-amount(current(),selected));
 el('more').onclick=()=>{
   const box=el('info').parentElement,expanded=box.dataset.expanded!=='true';
   box.dataset.expanded=String(expanded);
   el('more').setAttribute('aria-expanded',String(expanded));
   el('more').textContent=expanded?'收合':'詳細';
   box.scrollTop=0;
 };
 el('share').onclick=async()=>{
   const url=new URL(link(),new URL('skills.html',location.href));
   const text=location.protocol==='file:'?url.hash:url.href;
   try{await navigator.clipboard.writeText(text);msg('已複製各轉配點'+(location.protocol==='file:'?'代碼':'連結'))}
   catch{msg('請手動複製配點連結。');el('url').hidden=false;el('url').value=text;el('url').select()}
 };
 let pendingFocus;
 function activate(){
   const requested=pendingFocus;
   pendingFocus=null;
   if(location.hash.startsWith('#talents?')){
     const samePlan=location.hash===link();
     const loaded=restore(location.hash);
     if(loaded.error){loadLine();msg(loaded.error);return}
     if(!samePlan)restoredNode=null;
     job=loaded.job;active=loaded.active;
     if(!samePlan)calculator=job;
     for(const [id,plan] of loaded.plans){
       if(JSON.stringify(plan)!==JSON.stringify(get(id)))undo.set(id,[]);
       plans.set(id,plan);
     }
   }
   loadLine();
   window.HansCalc?.refresh?.();
   if(!requested||active!==requested.target||location.hash!==requested.hash)return;
   const n=branchOf(current()).nodes.find(x=>x.skill===requested.skill);
   if(!n)return;
   selectStage(active,n);render();
   const button=panels.get(active).buttons.get(n.id).select;
   requestAnimationFrame(()=>{
     if(!button.isConnected||selected!==n)return;
     button.focus({preventScroll:true});button.scrollIntoView({block:'center'});
   });
 }
 function profile(id,skill){return effects(plans,id,skill)}
 function focus(id,skill){
   const target=family(id).reverse().find(j=>trees[j.id].some(b=>b.nodes.some(n=>n.skill===skill)))?.id||id;
   const i=trees[target].findIndex(b=>b.nodes.some(n=>n.skill===skill));
   if(i>=0)plans.set(target,{...get(target),branch:i});
   calculator=id;job=endpoint(id,job);active=target;overview=false;
   const hash=link();
   pendingFocus={target,skill,hash};
   if(location.hash===hash)activate();else location.hash=hash;
 }
 function useJob(id){
   if(!Object.hasOwn(trees,id))return;
   if(calculator===id&&family(job).some(j=>j.id===id))return;
   calculator=id;job=endpoint(id,job);active=id;
 }
 function locate(id,index,node){
   if(!Object.hasOwn(trees,id))return;
   const branch=Number.isInteger(index)?index:get(id).branch;
   if(!trees[id][branch])return;
   job=endpoint(id,job);active=id;overview=false;
   plans.set(id,{...get(id),branch});
   restoredNode={id,branch,node};
   loadLine();sync();
   const button=panels.get(id)?.buttons.get(node)?.select;
   if(button)requestAnimationFrame(()=>{
     if(button.isConnected){button.focus({preventScroll:true});button.scrollIntoView({block:'center'})}
   });
 }
 function snapshot(){
   const entries={};
   for(const [id,plan] of plans)entries[id]={branch:plan.branch,points:plan.points};
   const node=branchOf(current()).nodes.includes(selected)?{id:active,branch:current().branch,node:selected.id}:restoredNode;
   return {entries,job,active,calculator,scale:scales[scale],overview,node,quick:quick?.snapshot()};
 }
 function resume(state){
   quick?.resume(state.quick);
   // Applying a saved build supplies a merged snapshot. An undo must also
   // remove jobs that did not exist in the previous snapshot.
   if(state.entries){
     const next=readPlans(state.entries);
     for(const [id,plan] of plans)if(JSON.stringify(plan)!==JSON.stringify(next.get(id)))undo.delete(id);
     plans.clear();
     for(const [id,plan] of next)plans.set(id,plan);
   }
   if(finals.some(j=>j.id===state.job)||state.job==='super_novice'&&trees.super_novice){
     job=state.job;
     const line=family(job);
     active=line.some(j=>j.id===state.active)?state.active:job;
     calculator=line.some(j=>j.id===state.calculator)?state.calculator:job;
     restoredNode=state.node;
   }
   if(typeof state.overview==='boolean')overview=state.overview;
   if(scales.includes(state.scale))zoom(scales.indexOf(state.scale));
 }
 if(typeof HansQuickTalents!=='undefined')quick=HansQuickTalents.mount({planner,trees,jobs,skills,version,
   read:()=>({job,active,calculator,plans:new Map(plans),branch:current().branch,node:selected}),
   apply(next,stage,focus,slots,calc){
     for(const j of family(job)){
       plans.set(j.id,next.get(j.id));undo.delete(j.id);
     }
     active=stage;calculator=family(job).some(j=>j.id===calc)?calc:job;
     restoredNode={id:active,branch:current().branch,node:focus?.split(':')[1]};
     window.HansCalc.quick().setSlots(job,slots);
     loadLine();window.HansCalc.refresh();sync();
   }
 });
 if(quick){
   listen('deactivate',quick.close);
   listen('hashchange',quick.close);
 }else if(el('quick'))el('quick').hidden=true;
 window.HansApp?.persist?.('talents',snapshot,resume);
 return {activate,useJob,locate,hitPaths:(s,data,job,options)=>hitPaths(s,HansModel,data,job,options),hitGuide:s=>hitGuide(s,HansModel),restoreLink:restore,job:()=>calculator,line:()=>family(job).map(j=>j.id),link,profile,focus,skillIcon,
   alternatives:(id,s)=>alternatives(plans,id,s)};
})();
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('skills',mountPlanner);
else if(typeof document!=='undefined')mountPlanner();
