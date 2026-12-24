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
 function jobBoost(data,jobId,skillId,{mode='stage',boss=false,elite=false,advance=1,active=true}={}){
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
   const raw=Math.min(6,(row.coef??1)*target);
   const world=mode==='wb'&&c>0?row.world??1:1;
   const factor=Math.max(1,Math.min(maximum,(1+(raw-1)*c)*world)/Math.max(1,advance));
   const cdCut=low>0?(row.cd||0)*(limited?low:1):0;
   const step=limited?(scale.hits??low):1;
   // Boomerangs count both directions. Keep the existing extra two
   // arrows of Arrow Shower's rain variant outside its adjustable volley.
   const passes=['axe_boomerang','round_trip'].includes(skillId)?2:1;
   const hits=row.hits?Math.round((row.hits[1]-row.hits[0])*step)*passes:0;
   return {factor,hits,cdCut,cast:1,applied:true,mode,
     pending:!!(limited||row.dynamic||row.other||row.changes?.length||job.combinations&&limited)};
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
   double_strafe:2,pierce:3,holy_cross:2,judex:3,acid_demonstration:5,cross_impact:7,cross_slash:2,
   metallic_sound:2,hundred_spear:5,eswhoo:3,tetra_vortex:4,chain_combo:4,sonic_blow:8,fan_of_knives:2,
   cart_tornado:3,great_echo:3,fire_dance:2,earth_drive:3,skynet_blow:3,dissonance:4,axe_tornado:3,
   fire_pillar:4,magnus_exorcismus:6,thunderstorm:7,meteor_storm:4,storm_gust:10,lord_of_vermilion:12,
   heavens_drive:5,adoramus:4,swirling_petal:5,severe_rainstorm:10,arrow_storm:3,genesis_ray:5,
   varetyr_spear:3,psychic_wave:8,diamond_dust:5,star_emperor_advent:6,jack_frost:3,ore_discovery:6,
   beast_strafing:2,vulcan_arm:5,triangle_shot:3,arrow_vulcan:5,finger_offensive:3,
   huuma:2,spear_boomerang:2,shield_boomerang:2,axe_boomerang:2,kunai_splash:16,round_trip:24,
   jupitel_thunder:1,venom_knife:1,acid_terror:1,full_moon_kick:1,rolling_cutter:1,aimed_bolt:1,
   cannon_spear:1,ignition_break:1,wind_cutter:1,knuckle_arrow:1,comet:1};
 function attackStats(a,{atk=0,matk=0,extraAttributes:plus={}}={},intBonus=0){
   const effective=x=>x-Math.max(0,x-99)/2;
   const str=effective(a.str)+(plus.str||0),dex=effective(a.dex)+(plus.dex||0),int=effective(a.int)+intBonus+(plus.int||0);
   const melee=atk+3*str,ranged=atk+str+3*dex,magic=matk+3*int;
   return {melee,ranged,magic,hybrid:ranged+magic};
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
 function simulate(s,inputs={},tal={}){
   const p={...defaults,shots:hits[s.id]??(s.id==='soul_strike'?3:1),aspect:0,rarity:0,bonus:0,...inputs};
   const {dex,shots,aspect,rarity}=p;
   if(![p.bonus,...Object.keys(defaults).filter(k=>typeof defaults[k]==='number').map(k=>p[k])].every(Number.isFinite)||
      p.bonus<=-100||dex<0||p.agi<0||p.luk<0||p.critical<0||p.cap<0||[p.kd,p.kp,p.kc].some(k=>k<0||k>10)||
      !Number.isSafeInteger(shots)||shots<1||shots>=Number.MAX_SAFE_INTEGER||!cards[aspect]?.[rarity]||
      ![0,1].includes(aspect)||![0,1,2,3].includes(rarity))return null;
   const odds=chance(s,p,tal);
   const haste=p.haste/100+(p.derive?p.agi*(1/.6-1)/99:0)+(tal.cd||0);
   const castSpeed=odds.cast+(tal.skillCast||0);
   const boost=p.jobBoost;
   const cast=s.cast*Math.max(0,1-dex/(s.castKind==='area'?150:100))/(1+Math.max(0,castSpeed))*(boost?.cast??1);
   const cd=h=>s.cd*(p.loadoutCooldown??1)*(1-(boost?.cdCut??0))/(1+Math.max(0,h));
   const before=cd(haste);
   const out={cast,before,odds,haste,castSpeed,gain:null};
   const field=s.id==='signum_crucis'&&p.fieldEstimate;
   if((!s.model&&!field)||tal.blocked)return out;
   const added=cards[aspect][rarity]/100;
   const after=cd(haste+(aspect===1?added:0));
   const pool=1+p.bonus/100+(tal.dmg||0);
   const magnitude=aspect===0?1+added/pool:1;
   // Both base and talent hits count every outbound and returning hit on the same target.
   const count=(s.rankStep?shots+(tal.bolts||0):hits[s.id]?shots+(tal.hits||0):1)+(boost?.hits||0);
   const countFactor=s.rankStep?(count+1)/count:1;
   const frequency=(before+cast)/(after+cast);
   const gain=100*(magnitude*countFactor*frequency-1);
   // Compare identical encounters. Omitted equipment, target and job multipliers cancel.
   const factor=key=>1+p[key]/100+(tal[key]||0);
   const independent=factor('general')*(s.area?factor('area'):1)*(s.stat==='混合'?factor('hybrid'):1)
     *(p.stat2&&p.attributes?.vit?1+(p.attributes.vit+(p.extraAttributes?.vit||0))*.002:1)
     *(p.boss||p.eliteTarget?factor('elite'):1)*(p.boss?factor('undead'):1)*(tal.direct??1)*(p.loadoutFactor??1)*(boost?.factor??1);
   const power=sourcePower(s,p,tal);
   const beast=p.boss&&s.id==='beast_strafing'?(tal.heavy?2.5:1.5):1;
   const basePerHit=pool*independent*power*beast;
   const perHit=basePerHit*odds.expected;
   const weight=perHit*count/(before+cast);
   if(!Number.isFinite(gain)||!Number.isFinite(weight)||weight<=0)return null;
   return {...out,after,gain,magnitude,countFactor,frequency,weight,basePerHit,perHit,count,pool,power};
 }
 function project(s,inputs,tal){
   const raw=simulate(s,inputs),now=simulate(s,inputs,tal);
   if(!raw||!now)return null;
   const factor=now.weight==null?null:now.weight/raw.weight;
   return {...now,raw,factor,planGain:factor==null?null:(factor-1)*100};
 }
 return {defaults,cards,hits,chance,critOverflow,simulate,project,attackStats,attackPower,elementType,elementHit,forgeArea,grips,withHands,jobBoost,timedCast,spellForge};
})();
if(typeof module==='object'&&module.exports)module.exports=HansModel;
