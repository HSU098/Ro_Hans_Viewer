'use strict';
// All talent rates in the dataset are fractions. Inputs from the form are percentage points.
const HansModel=(()=>{
 const pierceIds=new Set(('throw_stone shuriken kunai triple_action rapid_shower jupitel_thunder beast_strafing kunai_splash vulcan_arm aimed_bolt round_trip triangle_shot knuckle_arrow arrow_vulcan finger_offensive venom_knife acid_terror').split(' '));
 const cards=[[20,25,30,40],[6,7.5,9,12]];
 const clamp=v=>Math.min(1,Math.max(0,v));
 // Direct hits have a separate attack-element table. The original
 // skill tag still describes the template in modes without this system.
 function elementType(elements,skill){
   if(/pet|summon|falcon|homun/i.test(skill.id))return 'neutral';
   if(Object.hasOwn(elements.skills,skill.id))return elements.skills[skill.id];
   if(!Object.hasOwn(elements.names,skill.element))return null;
   return skill.element==='neutral'?'weapon':skill.element;
 }
 // The three trial caves use the solo-dungeon label in the atlas.
 function forgeArea(s,combat){
   if(!s)return 'pending';
   if(s.mode==='無際篇章')return 'region';
   if(combat.trials.includes(s.id))return 'chapter';
   if(['一般','英雄','每日王'].includes(s.mode)&&combat.chapters.includes(s.chapter))return 'chapter';
   if(['遠征副本','個人副本','無限之塔','無盡之塔','世界王','公會戰','主戰場','PVP','PvP'].includes(s.mode))return 'excluded';
   return 'pending';
 }
 const grips={single:'單手・空副手',shield:'單手配盾',two:'雙手武器',dual:'雙刀'};
 // Re-evaluate the equipped hands for each preview, including swap recommendations.
 function withHands(input,parts){
   const hands=parts?.hands;
   return {...input,weapon:parts?.element||input.manualWeapon||input.weapon,
     grip:hands?.grip||input.manualGrip||input.grip||'single',blocked:hands?.blocked||''};
 }
 // Each preview uses the active job, never a sum over its ancestors. Only
 // model the constant part until the encounter supplies a conditional proc.
 function jobBoost(data,jobId,skillId,{mode='stage',boss=false,elite=false,advance=1,active=true,triggerFactor=1}={}){
   const job=data.jobUpdates?.[jobId],row=job?.entries?.[skillId];
   const none={factor:1,hits:0,cdCut:0,cast:1,pending:false,applied:false,mode};
   if(!active||!job)return none;
   const limited=mode==='raid'||mode==='wb';
   if(!row?.modes.includes(mode))return none;
   const bd=mode==='bd'?row.boundless:null;
   const scale=limited?(row.scale?.[mode]??job.scale?.[mode]??0):bd?.scale??1;
   const mob=typeof scale==='number'?scale:scale.mob??scale.boss??0;
   const big=typeof scale==='number'?scale:scale.boss??scale.mob??0;
   const low=Math.min(mob,big),c=boss||elite?big:mob;
   const target=boss||elite?(bd?.boss??row.boss??1):(bd?.mob??row.mob??1);
   const maximum=job.cap?.[mode]??Infinity;
   // The Boundless check tests only this spell being equipped in this job.
   const ignition=jobId==='rune_knight'&&skillId==='ignition_break';
   const raw=Math.min(6,(row.coef??1)*target*(ignition&&mode==='bd'&&row.dynamic===2?2:Math.min(row.dynamic||1,Math.max(1,triggerFactor))));
   const world=mode==='wb'&&c>0?row.world??1:1;
   const factor=Math.max(1,Math.min(maximum,(1+(raw-1)*c)*world)/Math.max(1,advance));
   const cdCut=low>0?(row.cd||0)*(limited?low:1):0;
   const step=limited?(scale.hits??low):1;
   // Boomerangs count both directions. Keep the existing extra two
   // arrows of Arrow Shower's rain variant outside its adjustable volley.
   const passes=['axe_boomerang','round_trip'].includes(skillId)?2:1;
   // HANS uses the same field for a target limit, a full magazine and actual hits.
   const conditional=skillId==='round_trip',multiTarget=skillId==='esma';
   const added=row.hits?Math.round((row.hits[1]-row.hits[0])*step)*passes:0;
   const hits=conditional||multiTarget?0:added;
   const extra={};
   if(conditional&&added)extra.magazineHits=added;
   if(multiTarget&&row.changes?.some(([key])=>key==='num')&&!limited)extra.burst=1.25;
   if(jobId==='ranger'&&['warg_strike','aimed_bolt'].includes(skillId)&&mode!=='wb'){
     // Delayed bonus is based on the recorded impact, net of overlapping advancement.
     extra.biteScale=target<=0?0:Math.min(1,(1+(target-1)*c)/Math.max(1,advance))*c;
     if(skillId==='warg_strike'&&!limited)extra.resetAt=6;
   }
   if(jobId==='royal_guard'){
     if(!limited)extra.rotation=true;
     // Timer reset uses the job clamp. Damage from quakes is separately gated.
     if(skillId==='cannon_spear'||skillId==='shield_press')extra.shieldReset=limited?low:1;
     if(limited&&skillId==='earth_drive'&&advance===1){
       extra.earthGain=Math.min(maximum,1+(row.dynamic-1)*c)/factor;
     }
   }
   if(jobId==='warlock'&&skillId==='tetra_vortex'&&!limited)extra.vortex=Math.max(0,1.25/Math.max(1,advance)-1);
   // A folded follow-up is damage, not another set of direct-hit triggers.
   if(jobId==='wizard'&&skillId==='jupitel_thunder')extra.followUp=5*(mode==='raid'&&(boss||elite) ? 0.73 : 1);
   const duration=!limited&&row.changes?.find(([key])=>key==='duration')?.[2];
   return {factor,hits,cdCut,cast:1,applied:true,mode,...extra,...(duration?{duration}:{}),
     pending:!!(limited||row.dynamic&&!ignition||row.other||row.changes?.length||job.combinations&&limited)};
 }
 // Show timed conditions as a one-cast preview, independent of sustained DPS.
 function timedCast(job,id,mode,count){
   if(!['stage','hero','bd','solo'].includes(mode))return null;
   if(job==='arch_bishop'&&id==='judex'&&Number.isInteger(count)&&count>0){
     const boosted=Math.min(count-1,Math.floor(1200/180));
     return {requires:'lauda_ramus',boosted,multiple:3,extra:2*boosted};
   }
   if(job==='warlock'&&id==='comet')return {requires:'summon_spheres',cast:.5};
   return null;
 }
 function spellForge(elements,job,id){
   return elements.forge.spells?.[job]?.includes?.(id)===true;
 }
 function elementHit(elements,skill,{weapon='neutral',forge='',forgeSlot='main',forgeLevel=0,
   job='',jobId=job||skill.job,previous=false,
   grip='single',offForge='',offLevel=0,fixedForge=false,blocked='',chapter=false,affinityOff=false,legacy=false,
   converter='',defense,level,boss=false,region=false,floor=0,floorScope='neutral',cap=elements.cap}={}){
   const rule=elementType(elements,skill),plain=chapter||affinityOff;
   if(!rule||!Object.hasOwn(grips,grip)||!['main','offhand'].includes(forgeSlot))return null;
   if(plain){defense='neutral';level=1;cap=elements.cap;floor=0;floorScope='neutral'}
   if(!Object.hasOwn(elements.names,defense)||!Number.isInteger(level)||level<1||level>4||
     !Number.isFinite(floor)||floor<0||floor>1||!['neutral','all'].includes(floorScope)||
     !Number.isFinite(cap)||cap<1||cap>elements.cap)return null;
   const modern=!legacy&&!previous&&!!elements.forge.spells;
   const converted=plain||converter==='neutral'||modern&&!region?'':converter;
   const magic=modern&&spellForge(elements,jobId,skill.id);
   // A neutral spell can inherit a weapon element without being a confirmed
   // weapon hit. Avoid crediting the physical bonus to unlisted magic.
   const unknownSpell=modern&&rule==='weapon'&&skill.stat==='魔法'&&!skill.id.startsWith('atk_')&&!magic;
   const valid=(attr,n)=>!attr||Object.hasOwn(elements.forge.recipes,attr)&&Number.isInteger(n)&&
     (n===0||n>0&&Number.isFinite(elements.forge.levels[n]?.dmg));
   const dual=!legacy&&grip==='dual',eligible=legacy?region&&!affinityOff:chapter||region;
   const main=forgeSlot==='main'&&!blocked&&(!modern||eligible)?forge:'';
   if(!valid(main,forgeLevel)||dual&&!valid(offForge,offLevel))return null;
   const grade=(attr,n)=>attr&&n?elements.forge.levels[n].dmg:0;
   const base=grade(main,forgeLevel),off=dual?grade(offForge,offLevel):0;
   const uncertain=dual&&!!(base||off)&&(!base||!off||main!==offForge);
   const possible=legacy?base:uncertain?0:dual?base+off:base*elements.forge.combat.singleRate;
   function hit(attack,source){
     const chart=plain?1:elements.chart[attack]?.[defense]?.[level-1];
     if(!Object.hasOwn(elements.names,attack)||!Number.isFinite(chart))return null;
     const fixed=rule!=='weapon'&&rule!=='neutral';
     const matched=eligible&&main===attack&&!uncertain&&(modern||!region||!converted||converted===main);
     const conditional=matched&&fixed&&!legacy&&!modern;
     const active=matched&&!unknownSpell&&(rule==='weapon'||conditional&&fixedForge);
     // Spell clamp applies to the complete forging multiplier (1 + bonus).
     const castForge=magic&&eligible&&attack!=='neutral'&&!uncertain&&!!main;
     const bonus=castForge?Math.min(75,possible):active?possible:0;
     const minimum=boss&&(attack==='neutral'||floorScope==='all')?floor:0;
     const multiplier=Math.min(cap,Math.max(0,chart*(1+bonus/100),minimum));
     return {attack,source,defense,level,chart,multiplier,cap,forgeBonus:bonus,
       grip,plain,conditional,magic,pending:eligible&&(uncertain||unknownSpell&&!!base)&&!blocked,unknownSpell,blocked,base,off,
       canUpgrade:(active||castForge)&&(!dual||off>0)&&forgeLevel<10,canUpgradeOff:(active||castForge)&&dual&&base>0&&offLevel<10};
   }
   if(modern&&region&&!plain){
     const native=main||weapon;
     const arm=hit(native,main?'鍛造':'武器');
     const swap=converted?hit(converted,'轉換器'):null;
     if(!arm||converted&&!swap)return null;
     if(rule==='weapon'){
       if(!swap||swap.attack===arm.attack)return arm;
       const chosen=arm.multiplier>swap.multiplier?arm:swap;
       return {...chosen,comparison:{own:arm,other:swap},candidates:[arm,swap],
         canUpgrade:arm.canUpgrade,canUpgradeOff:arm.canUpgradeOff};
     }
     if(rule!=='neutral'){
       const own=hit(rule,'技能');
       if(!own)return null;
       const candidates=[own];
       for(const e of [swap,arm])if(e&&!candidates.some(z=>z.attack===e.attack))candidates.push(e);
       const raw=e=>Math.min(cap,Math.max(0,e.chart,boss&&(e.attack==='neutral'||floorScope==='all')?floor:0));
       const chosen=candidates.reduce((a,b)=>raw(b)>raw(a)?b:a);
       return {...chosen,candidates,comparison:candidates.length>1?{own,other:candidates[1]}:null};
     }
   }
   if(rule!=='weapon'){
     const own=hit(rule,'技能');
     if(!own||!region||rule==='neutral'||!converted||converted===rule)return own;
     const other=hit(converted,'轉換器');
     if(!other)return null;
     return {...(other.multiplier>own.multiplier?other:own),comparison:{own,other}};
   }
   return hit(converted||main||weapon,converted?'轉換器':main?'鍛造':'武器');
 }
 const defaults={crit:3,critical:160,repeat:0,pierce:0,dex:0,agi:0,luk:0,haste:0,castHaste:0,atk:0,matk:0,stat2:false,
   general:0,elite:0,undead:0,area:0,hybrid:0,melee:0,derive:false,ov:false,pvp:false,kd:1,kp:1,kc:0.4,cap:0};
 const hits={sword_dance:3,desperado:4,arrow_shower:2,arrow_rain:12,flaming_petals:4,zeny_rain:3,
   throw_stone:1,shuriken:1,kunai:3,triple_action:3,rapid_shower:5,
   double_strafe:2,pierce:3,holy_cross:2,judex:3,acid_demonstration:5,cross_impact:7,dark_claw:3,cross_slash:2,
   metallic_sound:2,hundred_spear:5,eswhoo:3,tetra_vortex:4,chain_combo:4,sonic_blow:8,fan_of_knives:2,
   cart_tornado:3,great_echo:3,fire_dance:2,earth_drive:3,skynet_blow:3,dissonance:4,axe_tornado:3,
   fire_pillar:4,magnus_exorcismus:6,thunderstorm:7,meteor_storm:4,storm_gust:10,lord_of_vermilion:12,
   heavens_drive:5,adoramus:4,swirling_petal:5,severe_rainstorm:10,arrow_storm:3,genesis_ray:5,
   varetyr_spear:3,psychic_wave:8,diamond_dust:5,star_emperor_advent:6,jack_frost:3,ore_discovery:6,
   beast_strafing:2,vulcan_arm:5,triangle_shot:3,arrow_vulcan:5,finger_offensive:3,
   huuma:2,spear_boomerang:2,shield_boomerang:2,axe_boomerang:2,kunai_splash:16,round_trip:24,
   jupitel_thunder:1,venom_knife:1,acid_terror:1,full_moon_kick:1,rolling_cutter:1,aimed_bolt:1,
   cannon_spear:1,ignition_break:1,wind_cutter:1,knuckle_arrow:1,comet:1};
 function attackStats(a,{atk=0,matk=0,extraAttributes:plus={},actual={}}={},intBonus=0){
   const effective=x=>x-Math.max(0,x-99)/2;
   const str=effective(a.str)+(plus.str||0),dex=effective(a.dex)+(plus.dex||0),int=effective(a.int)+intBonus+(plus.int||0);
   const melee=actual.atk??(atk+3*str),ranged=actual.rangedAtk??(atk+str+3*dex),magic=actual.matk??(matk+3*int);
   return {melee,ranged,magic,hybrid:ranged+magic};
 }
 // Character totals include passive talents. Preserve the original inputs for
 // comparisons and subtract only the shared contribution from a measured stat.
 const panelTalents={crit:'crit',critical:'critical',repeat:'repeat',pierce:'pierce',haste:'cd',castHaste:'cast',
   general:'general',area:'area',elite:'elite',undead:'undead',melee:'melee',hybrid:'hybrid'};
 const six=['str','agi','vit','int','dex','luk'];
 function panelValues(p,passive={}){
   const a=p.attributes||{},plus=p.extraAttributes||{};
   const sixValues=Object.fromEntries(six.map(k=>[k,(a[k]||0)+(plus[k]||0)]));
   sixValues.dex=p.dex;
   if(p.derive)Object.assign(sixValues,{agi:p.agi,luk:p.luk});
   const power=attackStats({str:0,dex:0,int:0,...a},p);
   const result={...sixValues,atk:power.melee,rangedAtk:power.ranged,matk:power.magic};
   for(const [key,field] of Object.entries(panelTalents))result[key]=p[key]+100*(passive[field]||0);
   if(p.derive){
     result.crit+=p.luk*.3;
     result.repeat+=p.dex*.1+p.luk*.05;
     result.haste+=p.agi*(1/.6-1)*100/99;
   }
   if(p.stat2&&a.luk)result.critical+=sixValues.luk*.15;
   return result;
 }
 function applyPanel(input,actual,passive={}){
   const p={...input,actual,extraAttributes:{...input.extraAttributes}};
   const a=p.attributes||{},before=panelValues(input,passive);
   for(const k of six){
     if(!Number.isFinite(actual[k]))continue;
     const delta=actual[k]-before[k];
     p.extraAttributes[k]=actual[k]-(a[k]||0);
     if(k==='dex'||p.derive&&['agi','luk'].includes(k))p[k]=actual[k];
     if(!p.derive){
       if(k==='luk'){p.crit+=delta*.3;p.repeat+=delta*.05}
       if(k==='dex')p.repeat+=(actual.dex-(input.extraAttributes?.dex||0))*.1;
       if(k==='agi')p.haste+=delta*(1/.6-1)*100/99;
     }
   }
   const estimate=panelValues(p,passive);
   for(const key of Object.keys(panelTalents)){
     if(Number.isFinite(actual[key]))p[key]+=actual[key]-estimate[key];
   }
   return p;
 }
 function attackPower(x,stage){
   const z=Math.max(0,x)/15.46,first=1+.045*z*z;
   return stage>=2?Math.max(1+.0075*z**3,1.5*first):first;
 }
 function sourcePower(s,p,tal){
   const x=attackStats(p.attributes||{str:0,dex:0,int:0},p,p.attributes?tal.int||0:0);
   const power=k=>{
     return p.attributes||x[k]>0?attackPower(x[k],p.stage):1;
   };
   const melee=power('melee')*(1+p.melee/100+(tal.melee||0));
   if(s.id==='ruwach')return Math.max(melee,power('magic'));
   if(s.id==='atk_rod'){
     // Ordinary rod attack: attenuate the first-job power only. The change
     // in magic power at the second job is retained through the jump ratio.
     const first=p.attributes||x.magic>0?attackPower(x.magic,1):1;
     return first**(p.stage>=2?.65:.5)*(power('magic')/first);
   }
   if(['tornado_kick','heel_drop','roundhouse','counter_kick'].includes(s.id))return Math.max(melee,power('ranged'),power('magic'));
   if(['raid','graffiti','demonstration','summon_flora','venom_dust'].includes(s.id))return Math.max(melee,power('ranged'));
   return s.stat==='近戰物理'?melee:power({'遠程物理':'ranged','魔法':'magic','混合':'hybrid'}[s.stat]);
 }
 const critOverflow=(rate,pvp)=>5*(pvp?.5:1)*Math.max(0,rate-1);
 function chance(skill,inputs={},tal={}){
   const p={...defaults,...inputs};
   const derived=p.derive;
   const rate=p.crit/100+(derived?p.luk*.003:0)+(tal.crit||0);
   const mult=p.critical/100+(tal.critical||0)+(p.stat2&&p.attributes?.luk?(p.attributes.luk+(p.extraAttributes?.luk||0))*.0015:0);
   const repeat=p.repeat/100+(derived?p.dex*.001+p.luk*.0005:0)+(tal.repeat||0);
   const pierce=p.pierce/100+(tal.pierce||0);
   const cast=p.castHaste/100+(tal.cast||0);
   const canRepeat=!['buff','orbit'].includes(skill.type)&&skill.id!=='retreat';
   const canPierce=skill.id==='atk_rod'||pierceIds.has(skill.id);
   const threshold=skill.castKind==='area'?150:100;
   const h=p.pvp?.5:1;
   const critOver=critOverflow(rate,p.pvp);
   // Skill-specific echo, pierce and cast speed are deliberately excluded from excess.
   const d=canRepeat?Math.max(0,repeat-1):0;
   const x=canPierce?Math.max(0,pierce-.75):0;
   const c=skill.cast>0&&p.dex>=threshold?Math.max(0,cast):0;
   const extra=p.ov?5*h*Math.min(p.cap>0?p.cap/100:Infinity,d*p.kd+x*p.kp+c*p.kc):0;
   const normal=1+extra,critical=mult+critOver+extra;
   const hit=normal+(critical-normal)*clamp(rate);
   const twice=canRepeat?clamp(repeat+(tal.echo||0)):0;
   return {rate,mult,critOver,extra,normal,critical,hit,twice,canRepeat,canPierce,repeat,pierce,cast,d,x,c,expected:hit*(1+twice)};
 }
 // Additional HANS skills use their registered nominal value, not the generic
 // upgrade template. The schedule describes one cast against ONE living target.
 const extraHits=new Set(('demoralizing_shout fire_wall sight heal ruwach decrease_agi aqua_benedicta mammonite cart_rush vending counter_kick charge_attack auto_counter bowling_bash shield_charge volcano deluge blitz_beat claymore_trap epiclesis oratio highness_heal hells_plant mandragora_howl spirit_charm shadow_warrior flame_launcher silver_sniper cold_slower reverberation warg_strike electric_shocker dragon_tail dragon_breath dragon_howling fatal_menace feint_bomb reproduce masquerade elemental_spirit vacuum_extreme fire_walk soul_curse curse_explosion soul_explosion flash_kick nova_explosion gravity_control howling_of_lion summon_spheres frost_misty sn_breakthrough sanctuary call_spirits asura_strike back_stab graffiti demonstration call_homunculus summon_flora warmth_sun new_moon_kick').split(' '));
 const direct=s=>!!s.model||s.id==='signum_crucis'||extraHits.has(s.id);
 const summons={hells_plant:[12,.8,200],silver_sniper:[10,.8,200],warg_strike:[1.35,.5,120],elemental_spirit:[12,1,120],call_homunculus:[18,1,120],summon_flora:[14,.9,200]};
 const fields={volcano:8,deluge:8,sanctuary:8,graffiti:7,demonstration:6,warmth_sun:8,epiclesis:8};
 const orbits={sight:2,ruwach:2,call_spirits:3,summon_spheres:3};
 const marks={oratio:[20,6],soul_curse:[15,6],graffiti:[10,1],crimson_marker:[15,10]};
 function noviceFactor(level,kinds,breakthrough=false){
   const x=Math.max(1,Math.min(99,level)),n=Math.max(0,Math.min(6,kinds));
   const blend=(a,b,low)=>a*(b/a)**clamp((x-low)/10);
   return (x<=45?blend(.7,1.72,35):blend(1.72,3.14,65))*(1+.05*n)*(breakthrough?1+.08*n:1);
 }
 function schedule(s,p,t){
   const id=s.id,dur=1+(t.duration||0),more=t.extraUnits||0;
   const plan={times:[],extra:0,scale:1,note:'',weights:null};
   const series=(n,delay=0,gap=0)=>{for(let i=0;i<n;i++)plan.times.push(Math.round(delay+gap*i))};
   if(fields[id]){
     const life=(p.jobBoost?.duration||fields[id])*dur;
     const n=id==='epiclesis'?Math.round(life*2):Math.floor(life*2+1e-7);
     series(n,id==='epiclesis'?250:500,500);
     plan.note='假設目標留在單一區域 '+Number(life.toFixed(2))+' 秒，每 0.5 秒一次。';
   }else if(summons[id]){
     const [life,every,delay]=summons[id],units=1+more;
     // 60 Hz cooldown subtraction. A projectile already launched may land after expiry.
     let step=0,left=every;
     while(left>0){step++;left-=1/60}
     for(let frame=25;frame<=life*dur*60;frame+=step)series(units,frame*1000/60+delay);
     plan.note=units+' 隻召喚物，假設全程在射程內且集中同一目標。移動、轉火與召喚上限待確認。';
   }else if(orbits[id]){
     const orbs=orbits[id]+more;
     plan.extra=8*dur;
     series(orbs,0,0);
     plan.note='接觸情境，每顆假設命中一次，不計再生後重撞。持續結束才進入冷卻。';
     if(id==='summon_spheres'){
       series(orbs,plan.extra*1000,100);
       plan.weights=plan.times.map((_,i)=>i<orbs?1:1.5);
       plan.note+='另計結束時每顆 1.5 倍攻擊。';
     }
   }else switch(id){
     case 'fire_wall':series(Math.ceil(3.4*dur/.35),0,350);plan.note='以單格火牆全程接觸估算，擊退可能使目標提早離開。';break;
     case 'aqua_benedicta':series(Math.ceil(6*dur),0,1000);plan.note='水窪落地即判定，後續每秒一跳，邊界末跳待確認。';break;
     case 'blitz_beat':
       if(t.deadlyDive){series(1,200);plan.scale=4.5;plan.note='致命俯衝改為一次 4.5 倍。'}
       else{for(let i=0;i<=more;i++)series(3,150+i*50,140);plan.note='各輪俯衝皆命中同一目標，不含普攻機率追擊。'}
       break;
     case 'claymore_trap':
       if(t.bigTrap){series(1,200);plan.scale=3}
       else{series(2+more,200);if(t.rearm)series(2+more,1000)}
       plan.note='假設目標踩中全部陷阱，依首次可觸發時間估算。';break;
     case 'bowling_bash':series(2,0,100);break;
     case 'shadow_warrior':series(3*(1+more),120,160);break;
     case 'flame_launcher':series(3,0,200);plan.note='單條火線全中，其他角度不疊加。';break;
     case 'reverberation':series(2,500,350);break;
     case 'reproduce':series(6+more,300,200);plan.note='隨機落點全中的上限，實際命中待確認。';break;
     case 'fire_walk':
       for(let i=0;i<Math.round(10*dur);i++)series(3+more,i*400,400);
       plan.note='所有火焰區域重疊且全中時的上限，移動時通常較低。';break;
     case 'flash_kick':
       series(4,0,1500);plan.weights=[1,78/308,78/308,78/308];
       plan.note='首踢基值 308，另有三次基值 78 的追擊。額外標記目標不算主目標連擊。';break;
     case 'vending':plan.extra=2*dur;series(1,plan.extra*1000);plan.note='引誘結束才爆炸，引誘時間另計入循環。';break;
     case 'charge_attack':series(1,200);plan.scale=1+(p.distance??0)/100;plan.note='依衝鋒距離計算，路徑上的其他敵人不計。';break;
     case 'dragon_breath':series(1);plan.scale=1+.003*(p.hpRatio??100);plan.note='每次依指定的目前 HP 比例估算，與最大 HP 加成分開。';break;
     case 'soul_explosion':series(1,250);plan.scale=Math.round((30+7*(p.souls??0))*4.42)/133;plan.note='假設每輪施放前有相同靈魂數，施放後清空。補充速度待確認。';break;
     case 'dragon_tail':series(1);plan.scale=p.marked?1:.6;plan.note='未標記傷害為 60%。組合另檢查發射時的標記。';break;
     case 'counter_kick':case 'auto_counter':
       series(1);plan.counter=true;plan.note='需受擊才反擊。未設定受擊間隔時只列單次傷害。';break;
     case 'asura_strike':series(1);plan.note='動態修正前的基準值，伺服器實傷待確認。';break;
     default:series(1,({gravity_control:400,feint_bomb:1200,curse_explosion:200,sn_breakthrough:300})[id]||0);
   }
   plan.manual=!!orbits[id]||['fire_walk','reproduce','asura_strike','claymore_trap','fire_wall'].includes(id);
   plan.times.sort((a,b)=>a-b);
   return plan;
 }
 // HANS V0.34.0. A quantity roll can add a pulse, a projectile, a
 // target or a separate unit. Never add all four to a single target.
 const group=ids=>new Set(ids.split(' '));
 const pulses=group('sword_dance fan_of_knives desperado cart_tornado rolling_cutter great_echo fire_dance earth_drive ignition_break wind_cutter skynet_blow dissonance axe_tornado full_moon_kick');
 const impacts=group('thunderstorm arrow_rain flaming_petals ground_drift zeny_rain meteor_storm fire_pillar storm_gust lord_of_vermilion heavens_drive adoramus swirling_petal severe_rainstorm arrow_storm genesis_ray varetyr_spear psychic_wave diamond_dust star_emperor_advent comet jack_frost magnus_exorcismus ore_discovery');
 const missiles=group('shield_bash arcane_shot fire_arrow arrow_repel throw_stone shuriken kunai huuma triple_action rapid_shower spear_boomerang shield_boomerang jupitel_thunder beast_strafing phantasmic_arrow kunai_splash vulcan_arm aimed_bolt round_trip cannon_spear triangle_shot knuckle_arrow arrow_vulcan finger_offensive venom_knife axe_boomerang acid_terror');
 const returning=group('huuma spear_boomerang shield_boomerang axe_boomerang round_trip');
 const units=group('sight ruwach call_spirits summon_spheres blitz_beat claymore_trap hells_plant shadow_warrior silver_sniper warg_strike reproduce elemental_spirit fire_walk call_homunculus summon_flora');
 function expedition(s,job=s.job,amount=0){
   const id=s.id;
   const unit=pulses.has(id)?'次脈衝':impacts.has(id)?'次衝擊':id==='arrow_shower'?'輪齊射':missiles.has(id)?'發':units.has(id)?'個單位':'';
   const novice=job==='super_novice'&&s.job!==job;
   const cap=!unit||novice?0:id==='arrow_repel'?3:10;
   // The possible final legendary +1 is a separate scenario, not the default.
   const qty=Math.min(cap===10?11:cap,Math.max(0,Math.trunc(Number(amount)||0)));
   return {unit,cap,qty,novice,passes:returning.has(id)?2:1,isUnit:units.has(id),rankStep:!!s.rankStep&&!novice};
 }
 // Quantity is a separate enhancement pool. Talent hits and repeats never
 // spend it. Recheck before each part of a simulated legendary card.
 function quantityGain(rule,amount,quality=0,legendary=false){
   const left=Math.max(0,rule.cap-Math.max(0,Math.trunc(+amount||0)));
   if(!left||rule.cap===3&&legendary)return 0;
   return Math.min(left,quality===3&&rule.cap!==3?2:1);
 }
 // One opening skill, then one level per additional slot before upgrades.
 // A second talent-granted starting skill does not consume a level.
 function expeditionRoster(choices,ids,active,automatic=false){
   // Base skills can be selected manually even without dedicated talent points.
   const learned=choices.filter(c=>c.t.learned===true);
   const fixed=active?learned.filter(c=>c.t.openingTalent).map(c=>c.s.id):[];
   const allowed=new Set(learned.filter(c=>!automatic||c.t.specific>0).map(c=>c.s.id));
   ids=ids.map(id=>allowed.has(id)?id:'');
   if(!fixed.length)return {fixed,ids};
   const rest=ids.filter(id=>id&&!fixed.includes(id));
   return {fixed,ids:[...fixed,...rest].slice(0,6)};
 }
 function dealExpedition(skills,job,plan={},preview=false){
   const clamp=n=>Math.min(10000,Math.max(1,Math.floor(Number(n)||1)));
   const rows=[],seen=new Set();
   const selected=Math.min(6,Math.max(new Set(skills.filter(Boolean).map(s=>s.id)).size,Math.trunc(plan.selected)||0));
   const opening=Math.min(selected,Math.max(1,Math.trunc(plan.opening)||1));
   const start=1+selected-opening,level=Math.max(start,clamp(plan.level)),budget=level-start;
   let left=budget,seed=Number(plan.seed)>>>0;
   function random(){
     seed=(Math.imul(1664525,seed)+1013904223)>>>0;
     return seed/4294967296;
   }
   const choose=a=>a[Math.floor(random()*a.length)];
   for(const s of skills){
     if(!s||seen.has(s.id)||rows.length===6)continue;
     seen.add(s.id);
     const banned=plan.banned?.includes(s.id)===true;
     const minimum=banned?1:clamp(plan.minimum?.[s.id]);
     const fixed=Math.min(left,minimum-1);
     left-=fixed;
     rows.push({id:s.id,banned,minimum,fixed,rank:1,amount:0,damage:0,haste:0,rule:expedition(s,job)});
   }
   const available=rows.filter(r=>!r.banned);
   const reserved=budget-left;
   if(preview)return {rows,level,start,budget,reserved,random:available.length?left:0,left:available.length?0:left};
   let last;
   function upgrade(r){
     last=r.id;r.rank++;
     if(r.rule.novice){r.damage+=25;return}
     // Base rarity weights, no discovery modifier. Only supported output aspects.
     const roll=random()*101.1;
     const rarity=roll<55?0:roll<80?1:roll<93?2:roll<99.6?3:4;
     for(const q of rarity===4?[3,2]:[rarity]){
       const count=quantityGain(r.rule,r.amount,q,rarity===4);
       const key=choose(count?['damage','haste','amount']:['damage','haste']);
       if(key==='amount')r.amount+=count;
       else r[key]+=cards[key==='damage'?0:1][q];
     }
   }
   for(const r of rows)for(let i=0;i<r.fixed;i++)upgrade(r);
   while(left&&available.length){upgrade(choose(available));left--}
   return {rows,level,start,budget,reserved,random:budget-reserved-left,left,last};
 }
 function simulate(s,inputs={},tal={}){
   const p={...defaults,shots:hits[s.id]??(s.id==='soul_strike'?3:1),aspect:0,rarity:0,bonus:0,...inputs};
   const pick=p.expedition;
   let extra=0;
   if(pick){
     const {isUnit,qty,passes,novice}=expedition(s,pick.job,pick.amount);
     if(isUnit)tal={...tal,extraUnits:(tal.extraUnits||0)+qty};
     else extra=qty*passes;
     p.bonus+=pick.damage??0;
     if(!novice)p.haste+=pick.haste??0;
   }
   const {dex,shots,aspect,rarity}=p;
   if(![p.bonus,...Object.keys(defaults).filter(k=>typeof defaults[k]==='number').map(k=>p[k])].every(Number.isFinite)||
      p.bonus<=-100||dex<0||p.agi<0||p.luk<0||p.critical<0||p.cap<0||[p.kd,p.kp,p.kc].some(k=>k<0||k>10)||
      !Number.isSafeInteger(shots)||shots<1||shots>=Number.MAX_SAFE_INTEGER||!cards[aspect]?.[rarity]||
      ![0,1].includes(aspect)||![0,1,2,3].includes(rarity))return null;
   const odds=chance(s,p,tal);
   if(extraHits.has(s.id)){
     for(const [key,max] of [['hpRatio',100],['distance',100],['souls',10],['incoming',10],['marked',1]]){
       const value=p[key]??0;
       if(!Number.isFinite(value)||value<0||value>max||(key==='souls'||key==='marked')&&!Number.isInteger(value))return null;
     }
   }
   const pattern=extraHits.has(s.id)?schedule(s,p,tal):null;
   if(pattern?.counter){odds.twice=0;odds.expected=odds.hit;odds.canRepeat=false}
   const haste=p.haste/100+(p.derive?p.agi*(1/.6-1)/99:0)+(tal.cd||0);
   const castSpeed=odds.cast+(tal.skillCast||0);
   const boost=p.jobBoost;
   const cast=s.cast*Math.max(0,1-dex/(s.castKind==='area'?150:100))/(1+Math.max(0,castSpeed))*(boost?.cast??1);
   const cd=h=>Math.min(boost?.resetAt??Infinity,s.cd*(p.loadoutCooldown??1)*(1-(boost?.cdCut??0))/(1+Math.max(0,h)));
   const before=cd(haste);
   const out={cast,before,odds,haste,castSpeed,gain:null,pattern,mark:s.id==='soul_curse'?[15,6*(1+(tal.duration||0))]:marks[s.id]};
   const field=s.id==='signum_crucis'&&p.fieldEstimate;
   if((!s.model&&!field&&!pattern)||tal.blocked)return out;
   const added=cards[aspect][rarity]/100;
   const after=cd(haste+(aspect===1?added:0));
   const pool=1+p.bonus/100+(tal.dmg||0);
   const magnitude=aspect===0?1+added/pool:1;
   // Both base and talent hits count every outbound and returning hit on the same target.
   const volley=n=>Math.round(n*(boost?.burst??1));
   const count=pattern?pattern.times.length:s.id==='caltrops'?1+Math.floor(4.3*(1+(tal.duration||0))*60/31):
     (s.rankStep?volley(shots)+(tal.bolts||0):hits[s.id]?shots+(tal.hits||0):1)+(boost?.hits||0)+(p.magazine?boost?.magazineHits||0:0)+extra;
   const countFactor=s.rankStep?(volley(shots+1)+(tal.bolts||0))/count:1;
   const cycle=cd=>pattern?.counter&&p.incoming?Math.ceil(cd/p.incoming)*p.incoming:cd+cast+(pattern?.extra||0);
   const frequency=cycle(before)/cycle(after);
   const gain=100*(magnitude*countFactor*frequency-1);
   // Compare identical encounters. Omitted equipment, target and job multipliers cancel.
   const factor=key=>1+p[key]/100+(tal[key]||0);
   const independent=factor('general')*(s.area?factor('area'):1)*(s.stat==='混合'?factor('hybrid'):1)
     *(p.stat2&&p.attributes?.vit?1+(p.attributes.vit+(p.extraAttributes?.vit||0))*.002:1)
     *(p.boss||p.eliteTarget?factor('elite'):1)*(p.boss?factor('undead'):1)*(tal.direct??1)*(p.loadoutFactor??1)*(boost?.factor??1);
   const power=sourcePower(s,p,tal);
   const beast=p.boss&&s.id==='beast_strafing'?(tal.heavy?2.5:1.5):1;
   const novice=p.noviceLevel?noviceFactor(p.noviceLevel,p.noviceKinds||0,s.id==='sn_breakthrough'):1;
   const basePerHit=pool*independent*power*beast*(pattern?.scale??1)*novice;
   const perHit=basePerHit*odds.expected;
   const delayed=s.id==='warg_strike'&&count>=2?boost?.biteScale||0:0;
   const weight=perHit*((1+(boost?.followUp||0)+(boost?.vortex||0))*(pattern?.weights?.reduce((a,b)=>a+b,0)??count)+delayed)/cycle(before);
   if(!Number.isFinite(gain)||!Number.isFinite(weight)||weight<=0)return null;
   return {...out,jobBoost:boost,after,gain:pattern||p.noviceLevel||field?null:gain,magnitude,countFactor,frequency,weight,basePerHit,perHit,count,pool,power,cycle:cycle(before)};
 }
 function project(s,inputs,tal){
   const raw=simulate(s,inputs),now=simulate(s,inputs,tal);
   if(!raw||!now)return null;
   const factor=now.weight==null?null:now.weight/raw.weight;
   return {...now,raw,factor,planGain:factor==null?null:(factor-1)*100};
 }
 // Status applications use their own power and tick rules. They cannot crit
 // or inherit a direct hit's single-target, area or overflow multiplier.
 const buffTime={hiding:4,shadowstep:2,cloaking:4,hallucination_walk:8,
   provoke:5,endure:8,hp_recovery:10,concentration:10,blessing:12,enlarge_weight:4,sprint:5,
   spear_quicken:10,auto_guard:12,detecting:6,sandman:2.5,lauda_ramus:10,neutral_barrier:10,
   windmill_rush:12,frigg_song:12,fear_breeze:10,prestige:10,inspiration:12,giant_growth:10,
   soul_collect:12,universe_stance:12,raising_dragon:12,sn_limit_break:10,lullaby:2.5,
   lokis_veil:8,drum_battlefield:12,siegfried:10,impositio:15,magnificat:12,fury:12,
   divest_weapon:8,weapon_perfection:14,chemical_protection:15,union:15,kaizel:30,kaahi:15,
   hindsight:10,auto_shadow_spell:10};
 function status(item,{boss=false,raid=false,lane=1,correction=1}={}){
   const {s,t,c,result:v}=item;
   if(!t.learned||!v)return null;
   const duration=1+(t.duration||0),cd=v.before;
   const uptime=buffTime[s.id]*duration;
   if(uptime){
     const result={kind:'buff',duration:uptime,cd,coverage:Math.min(1,uptime/(cd+(v.cast||0)))};
     const basic=s.id==='hindsight';
     if((basic||s.id==='auto_shadow_spell')&&[lane,correction].every(Number.isFinite)){
       const p={...defaults,...item.stat},skill=c.factors[s.id]||[1,1,1];
       const power=sourcePower(basic?{...s,stat:'魔法'}:s,p,t);
       const raw=s.value*power*(1+(t.dmg||0)+(p.bonus||0)/100)*(1+p.general/100+(t.general||0))*
         (raid?c.raid:c.normal)*skill[raid?1:0]*(boss?skill[2]:1)*lane*correction;
       result.proc={basic,raw,chance:basic?.45:.2,gap:basic?0:150,duration:uptime};
     }
     return result;
   }
   const base={envenom:30,poison_bomb:10,venom_knife:3.1,poison_smoke:12,venom_dust:19,enchant_poison:5}[s.id];
   if(!base)return null;
   const p={...defaults,...item.stat},zone=['poison_smoke','venom_dust'].includes(s.id);
   const skill=c.factors[s.id]||[1,1,1],fast=1-Math.min(.5,t.poisonFast||0);
   const scale=(raid?c.raid:c.normal)*skill[raid?1:0]*(boss||p.eliteTarget?skill[2]:1);
   const power=sourcePower(zone?s:{...s,stat:'近戰物理'},p,t);
   const raw=(base+(t.poisonFlat||0))*power*(1+(t.poisonMult||0))*(1+p.general/100+(t.general||0))*scale*
     (zone?1+(p.bonus||0)/100+(t.dmg||0):1)*(1+(t.poisonVuln||0))/fast;
   const life=(s.id==='poison_bomb'?6:3)+(t.poisonTime||0);
   const buff=s.id==='enchant_poison';
   return {kind:'poison',id:s.id,cd,raw,bonus:t.poisonDmg||0,life:life*fast,repeat:v.odds.twice,zone,buff,
     duration:zone?6*duration:buff?12*duration:0,first:s.id==='venom_dust'?.5:0,
     applications:zone?(s.id==='venom_dust'?Math.floor(12*duration+1e-6):Math.round(12*duration)):1};
 }
 // This is a simulation policy, not a claim that the server accepts every hit.
 function hitPolicy(s){
   if(!direct(s))return {eligible:false,note:'此招沒有可直接計數的直擊。輔助、追擊或狀態傷害不另累積卡片次數，實際觸發待確認。'};
   const note={
     tetra_vortex:'直擊 4 段為基礎。一般場次首擊後超過 1.3 秒才補差額，補傷不另累積卡片次數。',
     warg_strike:'同次施放的第 2 口後 0.45 秒補 1 口。世界王除外，補傷不加卡片次數。',
     aimed_bolt:'同一目標被座狼咬過後 1.5 秒內，命中可補傷。世界王除外。',
     jupitel_thunder:'一發直擊按 1 次命中，合併補傷不多算 5 次。',
     earth_drive:'加農矛帶出的 3 次震波另列補傷。遠征與世界王不加震波傷害。',
     shield_press:'加農矛重置冷卻後，須實際再施放才多算命中。',
     cannon_spear:'重置盾壓本身沒有傷害。大地衝擊連動另計。',
     esma:'目標增加不會多打同一隻王。適用場次每目標連數另乘 1.25 再四捨五入。',
     round_trip:'一般場次滿 6 彈才會多 3 發，來回全中多 6 段。表格採未滿彈。',
     rolling_cutter:'每圈命中同一個目標計 1 次。迴旋層數不會增加卡片觸發次數。',
     cross_ripper_slasher:'追加目標與彈射不算同一隻王的直擊。迴旋層數只增加傷害。'
   }[s.id];
   return {eligible:true,note:note|| (extraHits.has(s.id)?'依接觸、持續時間或召喚物實際命中估計，卡片觸發待確認。':'每次全中按直擊段數累積，連放另算。')};
 }
 return {hitPolicy,defaults,cards,hits,expedition,quantityGain,expeditionRoster,dealExpedition,chance,critOverflow,simulate,project,status,attackStats,attackPower,panelValues,applyPanel,elementType,elementHit,forgeArea,grips,withHands,jobBoost,timedCast,spellForge,direct,noviceFactor,marks,buffTime};
})();
if(typeof module==='object'&&module.exports)module.exports=HansModel;
