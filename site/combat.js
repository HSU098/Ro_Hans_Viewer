'use strict';
const HansBattle=(()=>{
 // HANS through V0.34.0. Delay from launch to first hit,
 // then spacing within a volley, in milliseconds. Exclude projectile travel.
 const timings={
   adoramus:[350,250],judex:[0,180],shield_press:[0,0],earth_drive:[0,300],
   genesis_ray:[300,200],comet:[900,200],crimson_rock:[500,0],tetra_vortex:[200,200],
   jack_frost:[300,250],psychic_wave:[300,500],diamond_dust:[300,150],
   varetyr_spear:[300,200],rolling_cutter:[0,200],cross_ripper_slasher:[180,0],cross_impact:[0,60],
   dark_claw:[0,100],sonic_blow:[0,45],fan_of_knives:[0,300],poison_bomb:[450,0],caltrops:[0,500]
 };
 function timing(skillId){
   if(!Object.hasOwn(timings,skillId))return null;
   const [delay,interval]=timings[skillId];
   return {delay,interval};
 }
 // Raw card coefficients for 4462. The game displays only two decimals.
 // The raid entry between 改⁵ and 改⁵+1 is not a playable tier of this card.
 const factors=[
    [3.266,.8165],[3.45,.8625],[3.611,.9028],[3.749,.9373],[3.887,.9718],[3.979,.9948],
    [7.958,1.9896],[13.5286,3.3823],[20.2929,5.0735],[26.3808,6.5955],[31.6728,7.9186]
 ];
 // Hold the hit sequence fixed. Each quake and its aftershock inherit
 // the triggering card's HP slope. Armor-based recoil has no HP slope.
 function hpSlope(p,x){
   const weights={stomp:(p.quakeParams||factors[p.stomp])?.[1],mutant:wootanLevels[p.mutant],colossus:wootanLevels[p.colossus]};
   let gain=0;
   for(const [key,k] of Object.entries(weights))if(k){
     gain+=((x.sources[key]||0)+(x.shockBy?.[key]||0))/(100/k+Math.max(0,p.hp));
   }
   return gain;
 }
 function hpTradeoff(p,x,delta=10){
   if(p?.effects035?.[4700])return null;
   const k=(p?.quakeParams||factors[p?.stomp])?.[1];
   if(!k||!Number.isFinite(p.hp)||!Number.isFinite(delta)||delta<0||!(x?.damage>0))return null;
   const share=x.sources.stomp/x.damage;
   const scale=hp=>1+k*Math.max(0,hp)/100;
   const stompPct=100*(scale(p.hp+delta)/scale(p.hp)-1);
   const totalPct=100*hpSlope(p,x)*Math.max(0,delta+Math.min(0,p.hp))/x.damage;
   return {stompPct,totalPct,share,dps:x.dps*(1+totalPct/100)};
 }
 // Only the variable part of a stomp scales with bonus HP. Below zero the
 // game floors the bonus at zero, so first recover any negative balance.
 function hpToMatch(p,x,targetDps){
   const k=(p?.quakeParams||factors[p?.stomp])?.[1];
   if(!k||!Number.isFinite(p.hp)||!Number.isFinite(targetDps)||!Number.isFinite(x?.dps))return null;
   if(targetDps<=x.dps)return 0;
   const slope=hpSlope(p,x);
   if(!(slope>0))return null;
   return Math.max(0,-p.hp)+(targetDps-x.dps)*x.seconds/slope;
 }
 function effects(data,model){
  // Both ignites use the triggering critical hit. Only the pillar consumes the cooldown bank.
  function burn({damage,ifrit,sealed,event,dot=0,remaining=0,burnCrit=0,rate=100,mult=160,mode=0,bank=0,age=0}){
    const pair=ifrit>=0&&sealed>=0;
    const pillarReady=sealed>=0&&event===1;
    const legacy=mode===2;
    const weight=mode===1?.5:1;
    const chance=legacy?0:Math.min(20,Math.max(0,rate/100*weight));
    const soulRate=ifrit<0||event===3?0:pair?data.pairFlame[sealed]:data.flame[ifrit];
    const fireRate=pillarReady?data.ignite[sealed]:0;
    const pillarRate=pillarReady?(pair?data.pairPillar:data.pillar)[sealed]:0;
    const soulLink=ifrit<0?1:Math.max(1,weight*(1+chance*data.flameK[ifrit]/100));
    const activeBank=sealed>=0&&!legacy&&age<=2?bank:0;
    const nextBank=pillarReady?0:activeBank+(sealed>=0&&!legacy&&event===2?damage:0);
    const carry=pillarReady?activeBank*Math.min(1,data.bankRate[sealed]/100):0;
    const pillarLink=pillarReady?weight*(1+chance*data.pillarK[sealed]/100):1;
    const base=pillarReady?Math.max(damage,(damage+carry)*pillarLink):0;
    const pillar=pillarReady?Math.max(1,Math.round(base*(pillarRate/100))):0;
    const soul=damage*(soulRate/100)*soulLink*(1+dot/100);
    const fire=base*(fireRate/100)*(1+dot/100);
    const added=soul+fire;
    // A missed trigger leaves the old timer alone.
    const total=added>0?remaining+added:null;
    const tick=total===null?null:total/20;
    const critical=burnCrit?mult/100+model.critOverflow(rate/100,mode===1):1;
    const expected=total===null?null:total*(1+Math.min(1,rate/100)*(critical-1));
    return {pair,pillarReady,soulRate,fireRate,pillarRate,pillar,soul,fire,added,total,tick,
      chance,soulLink,activeBank,nextBank,carry,pillarLink,base,second:total===null?null:total/10,critical,expected};
  }
  function mammoth({avg,last,hp,tier}){
    const [multiple,scaling]=factors[tier];
    const average=(avg*97+last*3)/100;
    const card=data.cardHP[tier];
    const hpFactor=1+Math.max(0,card+hp)/100*scaling;
    const raw=average*multiple*hpFactor;
    return {average,card,multiple,scaling,hpFactor,normal:Math.max(1,Math.round(raw)),
      reduced:Math.max(1,Math.round(raw*.5))};
  }
  return {burn,mammoth,factors};
 }
 const clamp=p=>Math.max(0,Math.min(1,p));
 // HANS V0.33.1, #4148 / #4978. Card text rounds multipliers to two
 // decimals. Drop the internal raid entry after 改⁵ for both normal albums.
 const curses=[
   [4.0825,4.3125,4.5138,4.6863,4.8588,4.9738,9.9476,16.9109,25.3664,32.9763,39.5914],
   [8.165,8.625,9.0275,9.3725,9.7175,9.9475,19.895,33.8215,50.7322,65.9519,79.1821]
 ];
 const scores=[
   [16.33,17.25,18.05,18.75,19.43,19.89,39.79,67.64,101.47,131.9,158.36],
   [32.66,34.5,36.11,37.49,38.87,39.79,79.58,135.29,202.93,263.81,316.73]
 ];
 const copiesByTier=[.3,.3169,.3317,.3444,.357,.3655,.6,.6,.6];
 // V0.34.0, ordinary album indices only. The two 岩甲重擊 skills
 // have different scaling axes and trigger on different hit numbers.
 const rockDamage=[3,3.169,3.3168,3.4438,3.5703,3.655,7.31,12.427,18.6405];
 const wootanLevels=[1,1.0563,1.1056,1.1479,1.1901,1.2183,2.4366,4.1422,6.2133];
 const packetBuff=[.213,.225,.2355,.2445,.2535,.2625,.525,.8925,1.3387,1.7404,2.0895];
 const packetHit=[3.13,3.25,3.355,3.445,3.535,3.625,6.25,9.925,14.3875,18.4038,21.895];
 // V0.34.0 public mechanism parameters, excluding the internal raid row.
 const mutant=[1.5,1.5845,1.6584,1.7219,1.7851,1.8274,3.6548,6.2132,9.3197];
 const colossus=[1.8,1.9013,1.9901,2.0662,2.1422,2.1929,4.3858,7.4559,11.1838];
 const recoil=[3,3.1689,3.3168,3.4437,3.5703,3.6549,7.3098,12.4267,18.64];
 const prototypeBlast=[2,2.1126,2.2112,2.2958,2.3802,2.4366,4.8732,8.2844,12.4267];
 const special={4352:'mutant',4651:'mutant',4679:'colossus',4242:'recoil',4643:'recoil',4672:'proto',4430:'ifrit',4487:'sealed',4462:'stomp',4148:'pharaoh',4978:'pharaoh',4354:'gemini',4641:'gemini',
   4458:'duneyrr',27298:'wootan',4995:'packet'};
 const limited=mode=>['worldBoss','pvp','battlefield'].includes(mode);
 // Separate the actual equipped IDs (sets) from inherited combat parameters.
 function merge035(applied,rules,out,mode){
   if(!rules.card035)return;
   const slots=new Map(),effects={},sources={};
   for(const {card:{id},index,copies=1} of applied){
     if(copies<1||!rules.card035[id]&&!rules.source035?.[id])continue;
     const prior=slots.get(id);
     slots.set(id,{grade:Math.max(index,prior?.grade??0),n:(prior?.n||0)+copies});
   }
   for(const [id,{grade}] of slots){
     const base=rules.source035?.[id]?.[grade];
     if(base)sources[id]={...base};
   }
   for(const [id,{grade,n}] of slots){
     const info=rules.card035[id],params=info?.values[grade];
     if(!params)continue;
     effects[id]={...params,nCards:n,grade,name:info.name};
     if(!info.link)continue;
     const [src,add,mult]=info.link,actual=sources[src];
     const combined={...(actual||params)};
     for(const k of add)combined[k]=(actual?.[k]||0)+n*params[k];
     for(const k of mult)combined[k]=(actual?.[k]??1)+n*(params[k]-1);
     sources[src]=combined;
   }
   if(effects[4074]){
     const [m,h]=factors[out.stomp]||[0,0],a=effects[4074];
     out.quakeParams=[m+a.mult*a.nCards,h+a.hpMul*a.nCards];
   }
   if(effects[4124])out.extraCurse=effects[4124].mult*effects[4124].nCards;
   if(Object.keys(effects).length)out.effects035=effects;
   if(Object.keys(sources).length)out.sources035=sources;
   const half=['pvp','battlefield'].includes(mode);
   const e=effects[4706];
   if(e&&!half)out.blood={scale:e.cdx*e.cdK**(e.nCards-1),cost:e.cost+e.costN*(e.nCards-1)};
   if(effects[4699]&&!half)out.joker=Math.min(1,effects[4699].chance*effects[4699].nCards);
 }
 function cooldownRefund(p,end){
   const q=p.sources035?.[4403],step=Math.round(p.killGap*1000);
   const list=[];
   if(!q||!(step>=100))return list;
   let bucket=-1,used=0,last=-Infinity;
   for(let ms=step;ms<end;ms+=step){
     if(Math.floor(ms/1000)!==bucket){bucket=Math.floor(ms/1000);used=0}
     const inc=Math.max(0,Math.min(q.per,q.max-used));used+=inc;
     if(ms<=last)list.at(-1).value+=1000*inc;
     else {last=Math.max(ms,last+q.cd*1000);list.push({at:last,value:1000*inc})}
   }
   return list;
 }
 // Public V0.35.0 RO_CMECH.dm, dDm. Only equipped IDs qualify for pairs.
 // Resolve competing hero records before merging weaker, additive variants.
 function hitDeck(applied,rules,mode,out,members,count){
   if(!rules.hitRates)return;
   const grades={},names={},rates={},copiesById={},hero={4640:4392,4974:4357,4975:4365,4979:4989};
   for(const {card,index,copies=1} of applied){
     if(copies<=0)continue;
     const id=card.id;
     const key=hero[id]||id;
     copiesById[key]=(copiesById[key]||0)+copies;
     if(rules.hitRates[id]||[94441,4122,4136,4438,4700,4705].includes(id)){
       grades[id]=Math.max(grades[id]??0,index);names[id]=card.name;
     }
   }
   for(const key of Object.keys(grades).map(Number)){
     const id=hero[key]||key,index=grades[key];
     const fields=rules.hitRates[limited(mode)?id:key];
     if(!fields)continue;
     const value=Object.fromEntries(Object.entries(fields).map(([k,list])=>[k,list[index]]));
     if(!Object.values(value).every(Number.isFinite))continue;
     if(!rates[id]||value.score>rates[id].score)rates[id]=value;
   }
   for(const weak of [4122,4136,4438]){
     const item=out.effects035?.[weak];
     if(!item)continue;
     const [id,sum,above]=rules.card035[weak].link;
     const q=rates[id]||{hp:item.hp};
     for(const key of sum)q[key]=(q[key]||0)+item[key]*item.nCards;
     for(const key of above)q[key]=(q[key]??1)+(item[key]-1)*item.nCards;
     rates[id]=q;
   }
   if(members.has(94441))rates[4441]={low:Math.max(rates[4441]?.low||0,.16)};
   if(rates[4276])out.burningBonus=rates[4276].burn;
   if(rates[4690])out.wrath=rates[4690].dmg;
   const roles={4352:4346,4675:4351,4676:4349};
   const lab=new Set((rules.procSets?.S1||[]).filter(id=>members.has(id)).map(id=>roles[id]||id)).size;
   const sets={lab,factory:count('S2')>=3,ants:count('S5')>=7&&members.has(4146)?7:count('S5')>=4?4:0,sand:count('S3')>=5,demon:count('S6')>=4,mad:count('S8'),night:count('S10')>=4,sea:count('S11')};
   if(sets.ants||sets.lab>=3||sets.sand||sets.demon||sets.night||sets.mad>=7||Object.keys(grades).length){
     out.hitCards={rates,names,sets,copiesById,wolfPair:members.has(4082),antPair:members.has(4680),eggPair:members.has(4013),underworld:members.has(4399),paired:members.has(4088),bow:members.has(4365),lucky:members.has(4997)};
   }
   // Leave partial effects in the audit list, e.g. the additional splash on a different enemy.
   const covered=new Set([4145,4534,4980,4123,4490,4678,4677,4681,4682,4690,4122,4136,4137,4263,4305,4438,4441,4456,4590,4591,4592,4601,4705,4985,94441]);
   out.pending=out.pending.filter(name=>!Object.keys(names).some(id=>covered.has(+id)&&names[id]===name));
 }
 function hitTimeline(p,n,castMarks,bloodScale,events,splash){
   const {rates:r,sets,paired,bow,lucky}=p.hitCards;
   const manual=new Set(p.manualRates||[]),k=limited(p.mode)?.5:1;
   const boss=p.targetBoss!==false,elite=boss||p.targetElite,dist=p.hitDistance??0;
   const move=p.movement==='run',stationary=p.movement==='still';
   const ice=generator((n+1)*26743),lab=generator((n+1)*47911),burst=generator((n+1)*78341);
   const gap=v=>v>=.1?Math.round(v*1000):Infinity;
   const small=gap(p.killGap),big=gap(p.eliteGap),executions=gap(p.executeGap);
   let smallAt=small,bigAt=big,execAt=executions,kills=0,giant=0,mad=0;
   let plunder=0,ein=0,bull=0,rage=0,firework=0,gift=0,gifts=0,blood=0,bloodEnd=0;
   let frost=0,bites=0,biteEnd=0,howl=0,night=0,dream=0,dreamEnd=0,curse=0,curseEnd=0;
   let ambush=-Infinity,hurt=-Infinity,fox=0,dodgeReady=0,magic=0,magicEnd=0,ci=0;
   let iceEnd=0,nextLab=20000,breakEnd=0,labEnd=0,hawk=0,hawkReady=0,blastReady=0;
   const wait=2000/(1+Math.min(.5,Math.max(0,p.moveBonus||0)/100)*.8*k);
   let tiger=wait,pounce=false,ambushed=false,shots=0;
   function mana(t){
     if(t>=magicEnd)magic=0;
     magic=(magic+1)%8;magicEnd=t+6000;
   }
   function nightmare(t){
     if(t>=dreamEnd)dream=0;
     dreamEnd=t+6000;
     if(++dream>=6){dream=0;night=t+5000}
   }
   function kill(t,strong){
     if(strong){
       plunder=t+12000;firework=t+6000;
       if(p.pickOfferings){gifts=Math.min(3,t<gift?gifts+1:1);gift=t+8000}
     }
     if(++kills%25===0)ein=t+8000;
     if(t>=bull&&++giant===20){giant=0;bull=t+7000}
     if(sets.mad>=7&&(!rage||t>=rage+3000)&&++mad===100){mad=0;rage=t+8000}
     if(sets.night&&p.nearKills)nightmare(t);
   }
   function before(t,hp,fixed){
     // Surrounding kills, distance and HP are scenario inputs, never inferred from DPS.
     for(let at;(at=Math.min(smallAt,bigAt,execAt))<=t;){
       if(at===smallAt){smallAt+=small;kill(at,false)}
       if(at===bigAt){bigAt+=big;kill(at,true)}
       if(at===execAt){execAt+=executions;blood=Math.min(12,at<bloodEnd?blood+1:1);bloodEnd=at+6000}
     }
     if(r[4365])while(ci<castMarks.length&&castMarks[ci]<=t)mana(castMarks[ci++]);
     if(sets.lab>=3)while(t>=nextLab){
       if(sets.lab>=6){breakEnd=nextLab+6300;labEnd=nextLab+11500}
       else if(Math.floor(lab()*6)===1)breakEnd=nextLab+6000;
       nextLab+=20000;
     }
     let m=1;
     pounce=r[4123]&&move&&t>=tiger;
     if(pounce){m*=r[4123].mult;tiger=t+3000}
     ambushed=r[4678]&&t-Math.max(ambush,hurt)>=2500;
     if(ambushed){ambush=t;m*=r[4678].mult*bloodScale(paired)}
     if(r[4318]){
       if(!boss&&ice()<.08)iceEnd=t+1500;
       if(t<iceEnd)m*=r[4318].mult;
     }
     if(r[4137]&&t<plunder)m*=1+r[4137].dmg;
     if(r[4263])m*=1+Math.min(r[4263].max,r[4263].per*Math.floor((100-hp)/10+1e-9));
     if(r[4441]&&(hp<40||p.berserk))m*=1+r[4441].low;
     if(r[4456]&&hp>80)m*=1+r[4456].dmg;
     if(r[4989]&&hp<30)m*=1+r[4989].dmg;
     if(r[4985]&&p.enemyHp<15)m*=boss?r[4985].boss:r[4985].mult;
     if(r[4407]&&t<ein)m*=1+r[4407].dmg;
     if(r[4490]&&t<fox&&!manual.has('pair-4490'))m*=1+(r[4263]?r[4490].setDmg:r[4490].dmg);
     if(r[4485]&&elite&&dist<=10&&!manual.has('pair-4485')&&t>=1000&&(t-1000)%8000<(r[4407]?7000:5000))
       m*=1+(r[4407]?r[4485].setDmg:r[4485].dmg);
     if(r[4601]&&(boss||p.targetUndead)&&t<curseEnd)m*=1+r[4601].per*curse;
     if(t<night&&!manual.has('S10'))m*=1+(r[4590]?.amp??.1)*k;
     if(r[4357]&&t<bloodEnd)m*=1+r[4357].per*blood;
     if(r[4365]&&t<magicEnd)m*=1+r[4365].per*magic;
     if(r[4367]&&!manual.has('pair-4367'))m*=1+Math.min(bow?r[4367].setMax:r[4367].max,r[4367].per*Math.max(0,dist-1));
     if(r[4376]&&t<gift&&!manual.has('pair-4997'))m*=1+r[4376].dmg*gifts*(lucky?2:1)*k;
     if(r[4992]&&t<biteEnd)m*=1+r[4992].per*bites;
     if(r[4993]&&!manual.has('pair-4993')){
       const a=r[4993],steps=Math.floor(t/60000)+(p.elapsedMinutes||0);
       m*=1+Math.min((r[4992]?a.setMax:a.max)*k,steps*(r[4992]?a.setPer:a.per));
     }
     if(r[4994]&&t<firework)m*=1+r[4994].dmg;
     const cost=sets.mad>=5?0:sets.mad>=3?.5:1;
     if(r[4684]&&!manual.has('bull')&&!manual.has('bull-end')){
       if(t<bull)m*=1+r[4684].dmg;
       else if(bull&&t<bull+3000)m*=1-.2*cost;
     }
     if(r[4687]&&stationary&&t>=500&&!manual.has('standing'))m*=1-.15*cost;
     if(rage&&!manual.has('rage')&&!manual.has('rage-end')){
       if(t<rage)m*=1+.5*k;
       else if(t<rage+3000)m*=.7;
     }
     if(t<breakEnd&&(!sets.lab||sets.lab<6||t>=breakEnd-6000)&&!manual.has('S1-break'))m*=1+.1*k;
     if(t<labEnd&&t>=labEnd-10000&&!manual.has('S1'))m*=1+.2*k;
     if(sets.sand&&t>=45000&&t%45000<8000&&!manual.has('S3'))m*=1+.15*k;
     if(sets.demon&&t>=90000&&t%90000<10000&&!manual.has('S6'))m*=1+.25*k;
     return fixed?1:m;
   }
   // S11 is rolled once per activation. Death roll repeats one bite, not a four-hit volley.
   const seaRoll=generator((n+1)*92863);
   const echo=()=>sets.sea>=2&&seaRoll()<(sets.sea>=3?.5:.25);
   let rollCount=0,rollReady=0,rollAt=Infinity,remaining=0,rollAmount=0,rollEcho=false,source,slam=0;
   let moon=r[4591]&&dist<=5?10000:Infinity;
   function deal(key,amount,t,add,id,again){
     add(key,Math.max(1,Math.round(amount)),t,id);events[key]++;
     if(key!=='deathRoll'){
       const radius={laugh:3,explosion:2.5,moon:5}[key];
       splash(key,Math.max(1,Math.round(amount)),t,radius);
       if(again)splash('seaEcho',Math.max(1,Math.round(amount*.6*k)),t,radius);
     }
     if(again){add('seaEcho',Math.max(1,Math.round(amount*.6*k)),t,id);events.seaEcho++}
   }
   function advance(t,add,avg,prev){
     while(rollAt<=t){
       remaining--;
       deal('deathRoll',rollAmount,rollAt,add,source,remaining===0&&rollEcho);
       rollAt=remaining?rollAt+200:Infinity;
     }
     while(moon<=t){
       if(avg>0)deal('moon',avg*r[4591].mult*k,moon,add,prev,echo());
       moon+=10000;
     }
   }
   function after(t,damage,add,avg,id,wrath){
     if(ambushed)splash('ambush',damage*r[4678].splash,t,1.5);
     if(pounce)splash('tiger',damage*r[4123].splash,t,2);
     if(id==='atk_rod'){
       if(wrath&&r[4690])splash('wrath',damage*r[4690].splash,t,1.5);
       if(r[4684]&&(manual.has('bull')||t<bull&&!manual.has('bull-end')))splash('bull',damage*r[4684].splash,t,1.5);
     }
     if(r[4490]&&t<fox&&shots>0){
       shots--;
       const amount=damage*r[4490].pct;
       add('fox',amount,t,id);events.fox++;
       splash('fox',amount,t,4,(r[4263]?r[4490].setBounce:r[4490].bounce)-1);
     }
     if(r[4582]&&++slam===8){
       slam=0;deal('laugh',avg*r[4582].mult*k,t,add,id,echo());
     }
     if(r[4592]&&++rollCount>=6&&t>=rollReady&&!remaining){
       rollCount=0;rollReady=t+1000;source=id;rollAmount=avg*r[4592].mult*k;
       rollEcho=echo();remaining=4;rollAt=t;advance(t,add,avg,id);
     }
     if(r[4601]){curse=Math.min(5,t<curseEnd?curse+1:1);curseEnd=t+5000}
     if(r[4590])nightmare(t);
     if(r[4992]){
       bites=Math.min(6,t<biteEnd?bites+1:1);biteEnd=t+5000;
       if(bites===6&&t>=howl){howl=t+1000;bites=0}
     }
     if(r[4367]&&bow&&++hawk>=6&&t>=hawkReady){hawk=0;hawkReady=t+500;mana(t)}
     if(r[4305]&&t>=blastReady&&burst()<.15){
       blastReady=t+800;
       if(dist<=2.5){
         deal('explosion',damage*r[4305].mult*k,t,add,id,echo());
       }
     }
   }
   return {before,after,advance,hurt(t){hurt=t},dodge(t){if(t>=dodgeReady){fox=t+4000;shots=3;dodgeReady=t+6000}}};
 }
 function deck(applied,rules,mode='normal',hpLines){
   const out={ifrit:-1,sealed:-1,stomp:-1,pharaoh:-1,gemini:-1,pharaohHero:false,geminiHero:false,
     duneyrr:-1,wootan:-1,packet:-1,dragon:false,sharedCap:false,armor:0,
     dot:0,hp:0,flee:0,burnCrit:false,duplicates:[],pending:[]};
   const best={},members=new Set(),grades=new Map();
   const aliases={4640:4392,4641:4354,4643:4242,4644:4342,4651:4352};
   for(const {card,index,copies=1,factor=1} of applied){
     if(!(copies>0))continue;
     const id=card.id;
     members.add(aliases[id]||id);
     if(rules.conditional?.[id])grades.set(id,Math.max(grades.get(id)??0,index));
     // One mechanism per family. Heroes and normal cards compete on the
     // mechanism's own score (not the card's total GS). Ties go to normal.
     const key=special[id],hero=id===4978||id===4641;
     if(key){
       const score=key==='pharaoh'?scores[hero&&!limited(mode)?1:0][index]:index;
       if(copies>1||best[key])out.duplicates.push(card.name);
       if(!best[key]||score>best[key].score||score===best[key].score&&!hero){
         best[key]={score};out[key]=index;
         if(key==='pharaoh'||key==='gemini')out[key+'Hero']=hero;
       }
     }
     if(id===4276){
       if(copies>1||out.burnCrit)out.duplicates.push(card.name);
       out.burnCrit=true;
       out.burningBonus=Math.max(out.burningBonus||0,(rules.burningBonus?.[index]||0)/100);
     }
     if(id===4690)out.wrath=Math.max(out.wrath||0,(rules.wrath?.[index]||0)/100);
     if(id===4994)out.dragon=true;
     if(id===4996)out.winter=true;
     if(rules.sharedCap?.includes(id))out.sharedCap=true;
     out.armor+=(rules.armor?.[id]?.[index]||0)*copies*factor;
     if(![4074,4124,4229,4699,4700,4706,4707,4089,4106,4121,4236,4403].includes(id)&&rules.pending.includes(id)&&!out.pending.includes(card.name))out.pending.push(card.name);
     const value=(rules.hp[id]?.[index]||0)*copies*factor;
     out.hp+=value;
     if(value)hpLines?.push({source:'cards',name:card.name,card,index,copies,factor,value});
     out.dot+=(rules.dot[id]?.[index]||0)*copies*factor;
     // RO_CMFB reads card affixes at unit strength even in a one-hand or
     // shield socket. AGI, sets and the final dodge rate are not inputs.
     out.flee+=(rules.flee?.[id]?.[index]||0)*copies;
   }
   const count=id=>rules.procSets?.[id]?.filter(cid=>members.has(cid)).length||0;
   if(grades.size){
     out.conditional={};
     for(const [id,index] of grades){
       const spec=rules.conditional[id],paired=!!spec.pair&&members.has(spec.pair);
       const c={id,index,cardName:applied.find(row=>row.card.id===id).card.name,paired,factor:paired?spec.setMult:1};
       for(const [k,v] of Object.entries(spec))c[k]=Array.isArray(v)?v[index]:v;
       if(Object.values(c).every(v=>v!==undefined))out.conditional[id]=c;
     }
   }
   merge035(applied,rules,out,mode);
   hitDeck(applied,rules,mode,out,members,count);
   out.beast=count('S7');
   out.overclock=count('S2')>=5&&!limited(mode);
   const blood=rules.procSets?.S4||[];
   out.pairs=blood.filter((id,i)=>i%2&&members.has(id)&&members.has(blood[i-1])).length;
   out.mudPair=members.has(4101);
   out.protoPair=members.has(4401);
   out.flee=Math.max(0,out.flee);
   return out;
 }
 function equipmentStat(key,setup,defense,frontier,mode,lines){
   let total=0;
   function credit(source,name,value){
     if(!value)return;
     total+=value;
     lines?.push({source,name,value});
   }
   for(const entry of setup?.parts?.entries||[]){
     if(!entry.reason)credit('gear',entry.item.name,defense.stats(entry.item,entry,frontier,mode).stats[key]);
   }
   for(const set of setup?.parts?.sets||[]){
     if(set.hell){credit('sets',set.name,set.stats[key]);continue}
     const pattern=key==='armor'?/護甲 \+([\d.]+)(?![\d.%])/u:/最大 HP \+([\d.]+)%/u;
     for(const tier of set.tiers)if(tier.active)credit('sets',set.name+' '+tier.pieces+' 件',Number(tier.effect.match(pattern)?.[1]||0));
   }
   for(const set of setup?.set?.rows||[])credit('sets',set.name+' '+set.count+' 張',set[key]);
   return total;
 }
 const equipmentHP=(...args)=>equipmentStat('hpPct',...args);
 const equipmentArmor=(...args)=>equipmentStat('armor',...args);
 // All inputs are percentage points. A measured panel value replaces the
 // whole estimate, including talents, even when the player entered zero.
 function hpTotals(item,cards,settings){
   const estimate=cards.hp+(item.t?.hpPct||0)+(settings.gearHP||0)+(settings.hp||0);
   const actual=item.stat?.actual?.hp;
   return {estimate,actual,used:actual??estimate};
 }
 function hpEffects(cards,hp,mode){
   const positive=Math.max(0,hp),iron=cards.effects035?.[4700];
   const [power,scale]=cards.quakeParams||factors[cards.stomp]||[0,0];
   const stompGain=positive/100*scale;
   const stompBase=power*(limited(mode)?.5:1);
   const step=iron?iron.step*100:0;
   const stacks=iron?Math.floor(positive/100/iron.step+1e-9):0;
   const per=iron?iron.per*iron.nCards*(['pvp','battlefield'].includes(mode)?.5:1):0;
   return {stompBase,scale,stompGain,stompFactor:stompBase*(1+stompGain),
     stacks,step,per,hpDamage:1+stacks*per,needed:iron?(stacks+1)*step-hp:0};
 }
 function inputs(s,rules,mode,settings={}){
   const {item,x,long}=s;
   if(!x||!long||!item.t.learned)return null;
   const v=item.result,o=v.odds;
   const cards=deck(item.setup?.plan.applied||[],rules,mode);
   const actual=item.stat?.actual||{};
   const roleCrit=Math.max(0,o.rate-(item.t.localCrit||0));
   return {...cards,markedKills:settings.markedKills,nearby:settings.nearby,spacing:settings.spacing,webOffset:settings.webOffset,turretHaste:settings.turretHaste,basicDps:settings.basicDps,
     angelRate:item.setup?.set?.rows?.find(r=>r.id==='pair-27328')?.multiplier||1,assumeCards:!!settings.assumeCards,targetBoss:s.boss??true,
     targetElite:!!s.context?.elite,targetUndead:!!settings.targetUndead,
     manualRates:(item.setup?.set?.rows||[]).flatMap(r=>(r.controls||[]).filter(c=>c.checked).map(c=>c.group||c.key)),
     berserk:!!settings.berserk,startHp:settings.startHp??100,enemyHp:settings.enemyHp??100,hitDistance:settings.hitDistance??0,
     movement:settings.movement,moveBonus:settings.moveBonus,elapsedMinutes:settings.elapsedMinutes,
     eliteGap:settings.eliteGap,executeGap:settings.executeGap,pickOfferings:settings.pickOfferings,nearKills:settings.nearKills,
     manualAngel:item.setup?.set?.rows?.some(r=>r.id==='pair-27328'&&r.multiplier>1),
     absoluteHp:settings.absoluteHp,incomingHit:settings.incomingHit,killGap:settings.killGap,dodgeGap:settings.dodgeGap||0,hurtGap:settings.hurtGap||0,clockStart:settings.clockStart||0,mode,area:item.s.area,skill:item.s.id,field:item.s.id==='signum_crucis',count:x.count,
     blades:long.blades,poison:s.status?.kind==='poison'?s.status:null,bleed:item.t.bleed||0,markTime:item.s.id==='dark_claw'?6000:(v.mark?.[1]??4)*1000,
     vortex:item.stat?.jobBoost?.vortex||0,biteScale:item.stat?.jobBoost?.biteScale||0,rotation:!!item.stat?.jobBoost?.rotation,advance:item.stat?.advance||s.context?.advance||1,
     shieldReset:item.stat?.jobBoost?.shieldReset,earthGain:item.stat?.jobBoost?.earthGain,
     pattern:v.pattern,proc:s.status?.proc,orbit:item.s.type==='orbit'||item.s.type==='buff',incoming:item.stat?.incoming,marked:item.stat?.marked,origin:item.s.job,
     novice:item.stat?.noviceLevel,kinds:item.stat?.noviceKinds,
     region:!!s.context?.region,armor:actual.armor??(cards.armor+(settings.gearArmor||0)+(settings.armor||0)),
     cd:v.before,cast:v.cast,cycle:long.cycle,castChance:clamp(o.twice),crit:clamp(o.rate),roleCrit,
     mult:Math.max(0,o.mult-(item.t.localCritical||0)),normal:x.normalHit,critical:x.criticalHit,followUp:item.stat?.jobBoost?.followUp||0,
     dot:actual.dot??(cards.dot+(settings.dot||0)),hp:hpTotals(item,cards,settings).used,gearHP:settings.gearHP||0,
     burnCrit:cards.burnCrit||!!settings.burnCrit,flee:actual.flee??(cards.flee+(settings.flee||0)),
     mark:item.s.id==='dark_claw'?20:v.mark?.[0]||settings.mark||0,delay:settings.delay||0,interval:settings.interval||0,
     staff:settings.staff??null,seconds:settings.seconds||60};
 }
 // Compare the same numbered trials across builds. Separate roll streams prevent
 // an extra volley from shifting every later repeat check.
 function generator(seed){
   return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 }
 // HANS executes scheduled callbacks before weapon updates. Even a zero-delay
 // pulse waits for the next update. Reproduce the 60 Hz countdown subtraction.
 function frames(seconds){
   let n=0;
   do{n++;seconds-=1/60}while(seconds>0&&n<12000);
   return n;
 }
 const opening=frames(.4),echoFrames=frames(.2),flight=frames(.18);
 function bladePlan(cutter,ripper){
   const skills=[cutter,ripper].map((s,i)=>{
     if(!s)return null;
     const {cd,count,crit,repeat,normal,critical}=s;
     if(![cd,crit,repeat,normal,critical].every(Number.isFinite)||cd<=0||cd>180||
       ![crit,repeat].every(v=>v>=0&&v<=1)||!Number.isInteger(count)||count<1||count>100||
       count*180/cd>20000||i&&count!==1)return null;
     return {...s,step:frames(cd),gaps:Array.from({length:count},(_,j)=>i?flight:frames(j*.2))};
   });
   if((cutter&&!skills[0])||(ripper&&!skills[1])||!skills.some(Boolean))return null;
   return {skills,fixed:skills.every(s=>!s||s.repeat===0||s.repeat===1)};
 }
 // Trial-local cooldown queue. A critical hit is rolled once and reused for
 // damage. A late projectile can reset the next timer, never a card timer.
 function castClock(s,seed,end,tick=1){
   const rng=generator((seed+1)*12347+(s.seed||0)),refunds=cooldownRefund(s,end*tick);
   const enabled=s.joker&&!s.pattern?.counter&&s.normal+s.critical>0&&s.critical>0;
   const dt=1000/60/tick,limit=Math.ceil(end/dt),marks=enabled?new Uint8Array(limit):null;
   let cursor=0,success=0,early=0,echoSuccess=0;
   function impact(at,echo=false){
     if(!enabled)return;
     const critical=rng()<s.crit;
     if(at<end&&critical&&rng()<s.joker){
       success++;if(echo)echoSuccess++;
       marks[Math.min(limit-1,Math.round(at/dt))]=1;
     }
     return critical;
   }
   // Each skill has one pending echo. Resolve old projectiles and due echoes
   // before checking the timer. Only one release can occur per update.
   function play(first,period,repeat,roll,fire,adjust=x=>x){
     const cast=Math.round((s.cast||0)*60),cd=Math.max(1,Math.ceil(period/dt-cast-1e-8));
     const gap=tick===1?12:echoFrames;
     let echo=Infinity,release=Math.round(first/dt),ready=release-cast,extra=false;
     for(let f=release;f<limit;f++){
       if(f===echo){echo=Infinity;fire(f*dt,true)}
       while(cursor<refunds.length&&refunds[cursor].at<=f*1000/60){
         if(f<ready){ready=Math.max(f,ready-Math.round(refunds[cursor].value*.06));release=ready+cast}
         cursor++;
       }
       if(marks[f]){
         if(f<ready){ready=f;release=f+cast;early++}
         else if(f<release)extra=true;
         marks[f]=0;
       }
       if(f<release)continue;
       fire(f*dt,false);
       if(roll()<repeat)echo=f+gap;
       const instant=extra||marks[f];
       if(instant)early++;
       extra=false;
       const natural=(f+cd)*dt;
       ready=instant?f+1:Math.max(f+1,Math.ceil(adjust(natural,f*dt)/dt-1e-8));
       release=ready+cast;
     }
   }
   function record(events){
     if(!enabled)return;
     for(const [key,n] of Object.entries({jokerRolls:success,jokerEcho:echoSuccess,jokerCuts:early}))events[key]=(events[key]||0)+n;
   }
   function next(at,natural){
     let due=natural;
     while(cursor<refunds.length&&refunds[cursor].at/tick<=at)cursor++;
     while(cursor<refunds.length&&refunds[cursor].at/tick<due){
       const event=refunds[cursor++];
       due=Math.max(event.at/tick,due-event.value/tick);
     }
     const ready=Math.max(at+dt,due)+(due<natural?(s.cast||0)*1000/tick:0);
     return tick===1?ready:Math.ceil(ready);
   }
   return {impact,next,play,record,enabled};
 }
 function bladeTimeline(plan,seconds,seed=0){
   const end=seconds*60,queue=[],payments=[],castMarks=[],events={casts:0,repeat:0,generated:0,wasted:0,spent:0,remaining:0,
     cutterCasts:0,ripperCasts:0,cutterEcho:0,ripperEcho:0,echoSpent:0,cutterHits:0,ripperHits:0,fullSpends:0};
   for(const [i,s] of plan.skills.entries()){
     if(!s)continue;
     const roll=generator((seed+1)*(i?2654435761:1597334677)+i*123);
     let pending=Infinity;
     const clock=castClock(s,seed,end,1000/60);
     function cast(frame,echo){
       if(frame>=end)return;
       if(!echo)castMarks.push(frame*1000/60);
       if(!echo&&s.blood)payments.push(Math.round(frame*1000/60));
       events[echo?'repeat':'casts']++;
       events[i?(echo?'ripperEcho':'ripperCasts'):(echo?'cutterEcho':'cutterCasts')]++;
       if(i)queue.push({frame,spend:true,echo,critical:clock.impact(frame+flight,echo)});
       else for(const gap of s.gaps)if(frame+gap<end)queue.push({frame:frame+gap,echo,cast:frame,critical:clock.impact(frame+gap,echo)});
     }
     if(clock.enabled){
       clock.play(opening,s.step,s.repeat,roll,cast);
       clock.record(events);continue;
     }
     for(let at=opening;at<end;at=clock.next(at,at+s.step)){
       // A skill has one pending echo. Echoes never roll another echo.
       if(pending<=at){cast(pending,true);pending=Infinity}
       cast(at,false);
       if(roll()<s.repeat)pending=at+echoFrames;
     }
     cast(pending,true);
   }
   queue.sort((a,b)=>a.frame-b.frame||Number(!!a.spend)-Number(!!b.spend));
   let stacks=0;
   const hits=[];
   for(const e of queue){
     if(e.spend){
       events.spent+=stacks;
       if(e.echo)events.echoSpent+=stacks;
       if(stacks===5)events.fullSpends++;
       if(e.frame+flight<end)hits.push({frame:e.frame+flight,cast:e.frame,echo:e.echo,critical:e.critical,id:1,stacks});
       stacks=0;
     }else{
       events.generated++;
       if(stacks<5)stacks++;else events.wasted++;
       hits.push({...e,id:0,stacks});
     }
   }
   events.remaining=stacks;
   // Equal-frame callbacks run in reverse insertion order.
   hits.sort((a,b)=>a.frame-b.frame||b.cast-a.cast||b.id-a.id);
   let mark=0,until=0;
   for(const h of hits){
     h.ms=Math.round(h.frame*1000/60);
     events[h.id?'ripperHits':'cutterHits']++;
     if(h.frame>=until)mark=0;
     h.factor=(h.id?1+h.stacks*.12:1)*(1+mark/100);
     const applied=plan.skills[h.id].mark;
     if(applied){mark=Math.max(mark,applied);until=h.frame+240}
   }
   return {hits,events,payments,castMarks};
 }
 // Loadout comparisons often change damage while leaving every cast identical.
 // Cache only the event weights, never a player's attack, crit or card results.
 const schedules=new Map();
 function bladeAverage(plan,seconds=180){
   const trials=plan.fixed?1:80;
   const key=JSON.stringify([seconds,...plan.skills.map(s=>s&&[s.step,s.count,s.repeat,s.mark])]);
   if(!schedules.has(key)){
     const weights=[0,0],events={};
     for(let n=0;n<trials;n++){
       const row=bladeTimeline(plan,seconds,n);
       for(const [k,v] of Object.entries(row.events))events[k]=(events[k]||0)+v;
       for(const h of row.hits)weights[h.id]+=h.factor;
     }
     for(const k of Object.keys(events))events[k]/=trials;
     if(schedules.size>=32)schedules.delete(schedules.keys().next().value);
     schedules.set(key,{weights,events});
   }
   const {weights,events}=schedules.get(key);
   const [cut,slash]=plan.skills.map((s,i)=>s?(s.normal+(s.critical-s.normal)*s.crit)*weights[i]/trials/seconds:0);
   return {cut,slash,dps:cut+slash,events:{...events},trials,seconds};
 }
 // Both statuses tick independently of direct hits. Bleed retains the damage
 // of each hit, while poison from a single source uses a fixed per-stack DPS.
 function statusTicks(kind,times,seconds,life,cap,power,record){
   const end=seconds*1000;
   let active=[],next=Infinity,ticks=0,damage=0,peak=0;
   function until(limit){
     while(next<=limit&&next<end){
       active=active.filter(x=>x.until>next);
       if(!active.length){next=Infinity;break}
       const sum=active.reduce((total,x)=>total+x.dps,0);
       const value=Math.max(1,Math.round(sum*.5));
       damage+=value;ticks++;
       if(record)record(kind,value,next,active,sum);
       next+=500;
     }
   }
   for(const [i,ms] of times.entries()){
     if(ms>=end)break;
     until(ms-1);
     active=active.filter(x=>x.until>ms);
     if(!active.length)next=ms+500;
     active.push({until:ms+life,dps:power(i),index:i});
     if(active.length>cap)active.shift();
     peak=Math.max(peak,active.length);
   }
   until(end);
   return {ticks,damage,peak};
 }
 function poisonTicks(profile,times,seconds,dot=0,record){
   const power=profile.raw*(1+profile.bonus+dot/100);
   return statusTicks('poison',times,seconds,profile.life*1000,3,()=>power,record);
 }
 function zoneHits(p,at,endFrame,twice,emit){
   for(let j=0;j<p.applications;j++){
     const frame=at+frames(p.first+j*.5);
     if(frame>=endFrame)break;
     emit(Math.round(frame*1000/60));
     if(twice&&frame+echoFrames<endFrame)emit(Math.round((frame+echoFrames)*1000/60));
   }
 }
 function poisonWindow(p,seconds,dot=0,hitsPerSecond=1){
   if(!p||(!p.zone&&!p.buff)||!Number.isFinite(p.cd)||p.cd<=0||!Number.isFinite(hitsPerSecond)||
      hitsPerSecond<=0||hitsPerSecond>100||![30,60,180].includes(seconds)||seconds/p.cd*p.applications>20000)return null;
   const trials=p.zone&&p.repeat>0&&p.repeat<1?80:1;
   let damage=0,ticks=0,peak=0,casts=0,applications=0;
   for(let n=0;n<trials;n++){
     const roll=generator((n+1)*2654435761),times=[];
     let next=opening;
     for(let i=opening;i<seconds*60;i+=frames(p.cd)){
       casts++;
       if(p.buff){
         next=Math.max(i,next);
         while(next<i+p.duration*60&&next<seconds*60){
           times.push(Math.round(next*1000/60));next+=60/hitsPerSecond;
         }
       }else zoneHits(p,i,seconds*60,roll()<p.repeat,ms=>times.push(ms));
     }
     const row=poisonTicks(p,times.sort((a,b)=>a-b),seconds,dot);
     damage+=row.damage;ticks+=row.ticks;peak=Math.max(peak,row.peak);applications+=times.length;
   }
   return {casts:casts/trials,applications:applications/trials,damage:damage/trials,dps:damage/trials/seconds,ticks:ticks/trials,peak,trials};
 }
 // Each slot has a clock and an independent double-cast roll. Merge before
 // resolving marks or on-hit effects so all six slots use the same counters.
 const horizons=[5,10,30,60];
 const bladeIds=['rolling_cutter','cross_ripper_slasher'];
 function lineupTimeline(group,blades,n,end=60000,openingMs=400,fly=null){
   // One shared timer. Resolve the earliest eligible cast, then replay the
   // same random stream so that the shorter cooldown can alter the next winner.
   const cut=group[0]?.hitCards?.rates[4145]?.cut;
   if(cut&&!fly){
     const state={spent:new Set(),ready:0};
     const normal=group.filter(s=>!bladeIds.includes(s.skill)&&!s.poison&&!s.proc&&!s.pattern?.counter);
     // Without external resets, a small event queue suffices. Repeats do not
     // start a cooldown. The same schedule is shared across all six skills.
     if(group.every(s=>!s.joker&&!s.rotation&&!s.shieldReset&&!s.sources035?.[4403])){
       const queue=normal.map(s=>({s,at:openingMs+s.cast*1000}));
       while(queue.length){
         const first=queue.reduce((a,b)=>a.at<=b.at?a:b);
         const {s,at}=first;
         if(at>=end)break;
         const active=at>=state.ready;
         if(active){state.spent.add(s.skill+'/'+at);state.ready=at+8000}
         const due=at+Math.max(1000/60,s.cycle*1000);
         first.at=active?Math.max(at+1000/60,due-cut*Math.max(0,due-at-s.cast*1000)):due;
       }
       const result=lineupTimeline(group,blades,n,end,openingMs,state);
       result.events.flyCuts=state.spent.size;
       return result;
     }
     for(;;){
       state.next=null;
       const result=lineupTimeline(group,blades,n,end,openingMs,state);
       if(!state.next){
         result.events.flyCuts=state.spent.size;
         return result;
       }
       state.spent.add(state.next.key);
       state.ready=state.next.at+8000;
     }
   }
   const hits=[],wishCasts=[],payments=[],castMarks=[];
   let casts=0,repeat=0,spin;
   if(blades){
     const row=bladeTimeline(blades,end/1000,n);
     spin=row.events;castMarks.push(...row.castMarks);payments.push(...row.payments);
     casts=row.events.casts;repeat=row.events.repeat;
     const owners=bladeIds.map(id=>group.find(s=>s.skill===id));
     for(const h of row.hits)hits.push({ms:h.ms,critical:h.critical,castAt:h.echo?null:h.cast*1000/60,owner:owners[h.id],factor:h.id?1+h.stacks*.12:1});
   }
   // At equal times a natural shield cast wins. Never grant a second free opening cast.
   const spear=group.find(s=>s.skill==='cannon_spear'&&(s.rotation||s.shieldReset));
   const press=group.find(s=>s.skill==='shield_press'&&(s.rotation||s.shieldReset));
   const earth=group.find(s=>s.skill==='earth_drive'&&s.rotation);
   const resets=[];
   if(spear&&press){
     let ready=-Infinity;
     for(let at=openingMs+spear.cast*1000;at<end;at+=spear.cycle*1000){
       if(at>=ready){resets.push(at);ready=at+1000}
     }
   }
   let resetsUsed=0;
   const stats={};
   for(const owner of group){
     if(bladeIds.includes(owner.skill)||owner.poison?.buff||owner.proc)continue;
     const roll=generator(Math.imul(n+1,2654435761)+owner.seed);
     if(owner.poison?.zone){
       const p=owner.poison;
       for(let at=opening;at<end*.06;at+=frames(p.cd)){
         castMarks.push(at*1000/60);if(owner.blood)payments.push(at*1000/60);
         casts++;
         const twice=roll()<p.repeat;
         if(twice&&at+echoFrames<60*60)repeat++;
         zoneHits(p,at,end*.06,twice,ms=>hits.push({owner,ms}));
       }
       continue;
     }
     const count=owner.count;
     const interval=owner.field?1000:owner.interval;
     const delay=owner.field?1000:owner.delay;
     const first=owner.pattern?.counter?owner.incoming*1000:openingMs+owner.cast*1000;
     let resetIndex=0;
     const clock=castClock(owner,n,end);
     function adjust(natural,at){
       if(fly&&!owner.pattern?.counter){
         const key=owner.skill+'/'+at;
         if(fly.spent.has(key)){
           const remaining=Math.max(0,natural-at-(clock.enabled?0:owner.cast*1000));
           natural=Math.max(at+1000/60,natural-cut*remaining);
         }else if(at>=fly.ready&&at<end&&(!fly.next||at<fly.next.at))fly.next={at,key};
       }
       if(owner!==press)return natural;
       while(resets[resetIndex]<=at)resetIndex++;
       let due=natural;
       while(resets[resetIndex]<due){
         const trigger=resets[resetIndex++];
         due=trigger+(due-trigger)*(1-(spear.shieldReset??1));
         resetsUsed++;
       }
       return due;
     }
     function fire(at,echo){
       if(echo)repeat++;
       else {
         casts++;
         if(!owner.pattern?.counter)castMarks.push(at);
         if(owner.blood&&!owner.pattern?.counter)payments.push(at);
         if(owner.assumeCards&&owner.conditional?.[4638]&&!owner.pattern?.counter)wishCasts.push({ms:Math.round(at),owner});
       }
       for(let j=0;j<count;j++){
         const ms=Math.round(at+(owner.pattern?.times[j]??delay+j*interval));
         const factor=owner.pattern?.weights?.[j]??1;
         if(ms>=end)break;
         hits.push({ms,owner,factor,critical:factor>0?clock.impact(ms,echo):undefined,castAt:echo?'echo'+at:at});
         if(!echo&&!j&&owner===spear&&earth&&ms<=at+550){
           for(let k=0;k<3;k++){
             const when=Math.round(at+550+300*k);
             if(when<end)hits.push({ms:when,owner:earth,quake:true});
           }
         }
       }
     }
     if(clock.enabled){
       clock.play(first,owner.cycle*1000,owner.castChance,roll,fire,adjust);
       clock.record(stats);
     }else for(let at=first;at<end;at=adjust(clock.next(at,at+owner.cycle*1000),at)){
       fire(at,false);
       if(roll()<owner.castChance&&at+200<end)fire(at+200,true);
     }
   }
   hits.sort((a,b)=>a.ms-b.ms||a.owner.order-b.owner.order);
   const bites=new Map();
   for(const h of hits){
     if(h.owner.skill!=='warg_strike'||!h.owner.biteScale)continue;
     const n=(bites.get(h.castAt)||0)+1;
     bites.set(h.castAt,n);
     if(n===2)h.third=true;
   }
   for(const k in stats)stats[k]+=spin?.[k]||0;
   return {hits,payments,castMarks:castMarks.map(Math.round).sort((a,b)=>a-b),wishCasts:wishCasts.sort((a,b)=>a.ms-b.ms),events:{...spin,...stats,casts,repeat,resetsUsed}};
 }
 function lineup(profiles,rules,model,trials=120){
   if(!Array.isArray(profiles)||!profiles.length||profiles.length>6||new Set(profiles.map(x=>x?.skill)).size!==profiles.length)return null;
   if(profiles.some(s=>typeof s?.skill!=='string'||!s.skill||![s.cycle,s.cast,s.crit,s.castChance,s.normal,s.critical,s.delay,s.interval].every(Number.isFinite)||
     s.crit<0||s.crit>1||s.castChance<0||s.castChance>1||s.normal<0||s.critical<0||
     s.cycle<=0||s.cast<0||s.delay<0||s.interval<0||!Number.isInteger(s.count)||s.count<1||
     (s.poison?.applications||s.count)*Math.ceil(60/s.cycle)>20000))return null;
   const group=profiles.map((s,order)=>({...s,...timing(s.skill),order,seed:[...s.skill].reduce((v,c)=>Math.imul(v,31)+c.charCodeAt(0)|0,0)}));
   for(const s of group)if(s.blood&&!s.proc&&!s.poison?.buff&&!s.pattern?.counter){
     s.cycle=s.cast+Math.max(1/60,(s.cycle-s.cast)*s.blood.scale);
     s.cd=Math.max(1/60,s.cd*s.blood.scale);
     if(s.poison?.zone)s.poison={...s.poison,cd:s.poison.cd*s.blood.scale};
   }
   const schools=new Set(group.filter(s=>s.novice&&s.origin!=='super_novice').map(s=>s.origin)).size;
   for(const s of group)if(s.novice){
     const factor=n=>model.noviceFactor(s.novice,n,s.skill==='sn_breakthrough');
     const gain=factor(schools)/factor(s.kinds);
     s.normal*=gain;s.critical*=gain;
   }
   const pair=bladeIds.map(id=>{
     const s=group.find(r=>r.skill===id);
     return s&&{...s,repeat:s.castChance,mark:0};
   });
   const blades=bladePlan(...pair);
   if(pair.some(Boolean)&&!blades)return null;
   const first=group.find(s=>!s.poison?.zone&&!s.poison?.buff&&!s.proc)||group[0];
   return simulate({...first,seconds:60,group,blades},rules,model,trials);
 }
 // Optional single-target scenario. No server availability data is read.
 // V0.35.0. Only primary hits feed the rolling samples. Companions never
 // call the skill hit loop. Distances, survival and kill timing are scenario inputs.
 const companionKeys={4392:'turret',4677:'wolf',4689:'hound',4681:'soldier',4685:'mummy',4682:'egg',4146:'queen',4488:'orb',4399:'soulChain'};
 function companions(p,n,add,events,splash,neighbors,bloodScale,boosted,pay){
   const {rates:r,sets,copiesById:copies,wolfPair,antPair,eggPair,underworld}=p.hitCards;
   const k=limited(p.mode)?.5:1,dist=p.hitDistance??0;
   const legion=(copies[4708]||0)*k;
   const power=1+legion*(r[4708]?.dmg||0),life=1+.5*legion;
   const extra=+sets.factory,ants=sets.ants,pack=[],guns=[],queue=[];
   const turret=r[4392],orb=r[4488],egg=r[4682];
   const cap=turret?Math.min(k<1?6:15,turret.maxN*copies[4392]+extra):0;
   const orbCap=orb?(underworld?orb.setMax:orb.max):0;
   const chance=id=>generator(Math.imul(n+1,39709)+id);
   const hatch=chance(4681),raise=chance(4685),fly=chance(4146);
   const gap=x=>x>=.1?Math.round(1000*x):Infinity;
   const small=gap(p.killGap),big=gap(p.eliteGap);
   let kill=small,elite=big,queenAt=0,orbs=0,orbAt=orb?2000:Infinity,orbHit=Infinity;
   let packAt=r[4677]||r[4689]?10000:Infinity,antAt=ants?15000:Infinity;
   const eggs=[];
   let charges=0,ready=Infinity,hatchAt=0,bombAt=Infinity,freeAt=0;
   let average=0,recent=0,basic=0,frequency=0,time=0,lastBasic=-1;
   let mad=0,rageUntil=-Infinity;
   const reference=!p.staff&&p.basicDps>0?p.basicDps:0;
   let gunAt=turret&&(reference||p.staff)&&dist<=6?50:Infinity,load=0,targets=0;
   function decay(t){
     const f=Math.exp((time-t)/3000);
     recent*=f;basic*=f;frequency*=f;time=t;
   }
   function shot(key,amount,t,source='timed'){
     if(!(amount>0))return;
     const damage=amount*(key==='soulChain'?1:power);
     add(key,damage,t,source);events[key]++;
   }
   function spawn(key,t,period,duration,limit){
     if(pack.filter(a=>a.key===key).length>=limit)return false;
     pack.push({key,at:t+period,period,end:t+duration*life});
     return true;
   }
   function onKill(t){
     if(sets.mad>=7&&t>=rageUntil+3000&&++mad===100){mad=0;rageUntil=t+8000}
     if(r[4681]&&hatch()<r[4681].chance)spawn('soldier',t,1500,10000,4+extra);
     if(r[4685]&&raise()<Math.min(.5,r[4685].chance*(k===1&&t<rageUntil?2:1))&&spawn('mummy',t,1000,10000,4+extra)){
       pay(t,sets.mad>=5?0:sets.mad>=3?.01:.02);
     }
     const q=r[4146];
     if(q&&t>=queenAt&&(p.spacing||0)<=4&&fly()<(ants===7&&k===1?Math.min(.6,2*q.chance):q.chance)){
       queenAt=t+1500;
       shot('queen',average*q.mult,t,'kill');
       splash('queen',average*q.mult*power,t,4,q.bounce-1);
     }
     if(r[4399]&&p.markedKills){
       if(orb)orbs=Math.min(orbCap,orbs+1);
       if(orbHit===Infinity&&orb)orbHit=t+2000;
       if((p.spacing||0)<=4){
         shot('soulChain',average*r[4399].mult,t,'kill');
         splash('soulChain',average*r[4399].mult,t,4,r[4399].bounce-1);
       }
     }
   }
   function shoot(t){
     // Single primary basic target. 50 ms integration, one-second sliding target budget.
     if(guns.length<cap&&t>=300*guns.length)guns.push({store:0,elapsed:0});
     while(queue.length&&queue[0].time<=t-1000)load-=queue.shift().v;
     const count=1+neighbors(2,4),rate=(reference||basic/3)*turret.kB*(1+Math.max(0,p.turretHaste||0)/100*turret.hK)*k;
     const interval=1000/Math.max(.5,Math.min(4,reference?1:frequency/3,60/(guns.length*(targets||1))));
     for(const gun of guns){
       gun.store=Math.min(2*rate,gun.store+rate*.05);
       gun.elapsed=Math.min(interval,gun.elapsed+50);
       if(gun.elapsed<interval||!gun.store||load+count>60)continue;
       const mob=gun.store*(1+.5*(count-1));
       shot('turret',p.targetBoss===false?mob:gun.store,t);
       splash('turret',mob*power,t,2,4);
       gun.store=gun.elapsed=0;queue.push({time:t,v:count});load+=count;
       targets=targets?targets*.9+count*.1:count;
     }
     gunAt+=50;
   }
   function attacked(t){
     if(!egg)return;
     if(++charges>=(boosted(t)?5:10)){
       charges=0;ready=Math.max(t,hatchAt);
     }
   }
   function advance(limit){
     for(;;){
       let t=Math.min(kill,elite,orbAt,orbHit,packAt,antAt,ready,bombAt,gunAt);
       for(const a of pack)t=Math.min(t,a.at,a.end);
       if(t>limit)break;
       decay(t);
       for(let j=pack.length-1;j>=0;j--){
         const a=pack[j];
         if(t>=a.end){
           pack.splice(j,1);
           if(a.key==='army'&&ants===7&&dist<=2){
             shot('antBurst',average*1.5*k,t);splash('antBurst',average*1.5*k*power,t,2);
           }
         }else if(a.at===t){
           a.at+=a.period;
           if(dist>5)continue;
           const amount=a.key==='wolf'?recent/3*1.5*r[4677].dK*(1+Math.min(20,p.roleCrit||0)*r[4677].xK)*bloodScale(wolfPair):
             average*(a.key==='hound'?r[4689].mult:a.key==='army'?.5*k:a.key==='soldier'?r[4681].mult*bloodScale(antPair):r[4685].mult);
           shot(a.key,amount,t);
         }
       }
       if(t===kill){kill+=small;onKill(t)}
       if(t===elite){elite+=big;onKill(t)}
       if(t===packAt){
         if(r[4677])spawn('wolf',t,1500,Infinity,3+extra);
         if(r[4689])spawn('hound',t,1500,Infinity,3+extra);
         packAt+=10000;
       }
       if(t===antAt){spawn('army',t,1000,ants===7?120000:60000,ants===7?8:4);antAt+=15000}
       if(t===orbAt){
         orbs=Math.min(orbCap,orbs+1);orbAt+=8000;
         if(orbHit===Infinity)orbHit=t+2000;
       }
       if(t===orbHit){
         if(dist<=3){
           const count=1+neighbors(3,orbs-1),amt=average*orb.pct;
           for(let i=0;i<orbs;i++){
             if(i%count===0)shot('orb',amt,t);
             else splash('orb',amt*power,t,3,1);
           }
         }
         orbHit+=2000;
       }
       if(t===ready){
         ready=Infinity;
         if(dist<=6){
           if(eggs.length<4)eggs.push(false);
           if(eggs.length<4&&neighbors(6,1))eggs.push(true);
           hatchAt=t+2000;
           bombAt=Math.max(t,freeAt);
         }
       }
       if(t===bombAt){
         const amount=recent/3*egg.secs*(1+Math.max(0,p.hp)/100*egg.hpK)*k*bloodScale(eggPair);
         const center=eggs.shift()&&!neighbors(1.5);
         if(!center)shot('egg',amount,t,'received');
         splash('egg',amount*power,t,center?6:1.5,center?1:2);
         freeAt=t+1000;bombAt=eggs.length?freeAt:Infinity;
       }
       if(t===gunAt)shoot(t);
     }
   }
   return {advance,attacked,hit(t,dmg,rod,speed){
     decay(t);
     average=average ? .97*average+.03*dmg : dmg;recent+=dmg;
     if(rod){
       basic+=dmg/speed;
       if(lastBasic!==t)frequency+=1/speed;
       lastBasic=t;
     }
   }};
 }
 function conditionalBattle(p,add,events,trial,casts,splash,neighbors){
   const cards=p.conditional,scale=limited(p.mode) ? .5 : 1;
   const cds={},rolls={},balance={},memory=new Map(),pets=[];
   const hp=Math.max(0,p.absoluteHp||0),incoming=Math.max(0,p.incomingHit||0);
   let avg=0,rawAvg=0,count=0,ready=false,shield=0,stacks=0,expires=0;
   let next=500,castIndex=0,bolt=0,lastBoss=-Infinity;
   const killGap=p.killGap>=.1?Math.round(p.killGap*1000):Infinity;
   let killAt=killGap;
   const history=[],recent=[];
   let sum=0,total=0,hits=0;
   function readyAt(id,ms){
     const c=cards[id];
     if(!c||ms<cds[id])return false;
     if(c.chance){
       const roll=rolls[id]??=generator(Math.imul(trial+1,1597334677)+id);
       if(roll()>=c.chance)return false;
     }
     cds[id]=ms+(c.cd||0)*1000;
     return true;
   }
   // The second group excludes its own direct buffs from the rolling average.
   function replenish(c,ms,initial){
     const ix=c.paired?2:0;
     const rate=c.id===27328?Math.max(0,c.rates[ix+1]-c.rates[ix]):c.rates[ix+(ms-lastBoss<=10000?0:1)];
     const output=history.reduce((v,h)=>v+h.total,0)/history.length||rawAvg*8;
     const frequency=history.reduce((v,h)=>v+h.hits,0)/history.length||8;
     const h=initial?(frequency||8):Math.min(1,frequency||8);
     const cycle=Math.max(c.period,(c.n||0)/h,c.chance?1/(c.chance*(c.id===27360?h:1)):0);
     const perSecond=rate*(output||rawAvg*8)*1.1*scale;
     const value=initial?perSecond*cycle:Math.min(perSecond*cycle,balance[c.id]+perSecond);
     if(value>0||!initial)balance[c.id]=value;
   }
   function proc(id,ms,source='timed',amount,others=false){
     const c=cards[id];
     if(!c)return;
     let value=(amount??((c.rates?rawAvg:avg)*c.mult))*c.factor*scale;
     if(!(value>0))return;
     if(c.rates){
       if(balance[id]===undefined)replenish(c,ms,true);
       value=Math.min(value,balance[id]||0);
       balance[id]=(balance[id]||0)-value;
     }
     if(value>0){
       if(others){splash('cm'+id,value,ms,c.r,1);return}
       events['cm'+id]++;
       add('cm'+id,value,ms,source);
     }
   }
   function second(ms){
     recent.push(sum);sum=0;
     if(recent.length>3)recent.shift();
     if(total||history.length){
       history.push({total,hits});total=hits=0;
       if(history.length>3)history.shift();
     }
     for(const c of Object.values(cards))if(c.rates)replenish(c,ms,balance[c.id]===undefined);
     if(ms<expires)proc(27209,ms,'timed',rawAvg*cards[27209].mult*stacks);
     const recentDamage=recent.reduce((a,b)=>a+b,0);
     if(ms%10000===0&&cards[27306])proc(27306,ms,'timed',recentDamage*cards[27306].mult);
     if(cards[300145]){
       const offset=ms%6000;
       if(!offset)bolt=recentDamage*cards[300145].mult/3;
       else if(offset<=3000)proc(300145,ms,'timed',bolt);
     }
     if(ms%8000===0){proc(27225,ms);proc(300019,ms)}
     else if(ms>8000)proc(4508,ms);
   }
   function kill(ms){
     if(readyAt(4607,ms))proc(4607,ms,'kill');
     if(!readyAt(27025,ms))return;
     const c=cards[27025],until=ms+c.life*1000;
     if(pets.length<c.maxN)pets.push({at:ms+1000,until});
     else pets.reduce((a,b)=>a.until<b.until?a:b).until=until;
   }
   function wish(ms,owner){
     const record=memory.get(owner.skill);
     if(!record)return;
     if(record.sum)record.last=record.last ? .7*record.last+.3*record.sum : record.sum;
     record.sum=0;
     if(ms-record.time>3000||!record.last||!owner.castChance)return;
     const roll=rolls.cast??=generator(Math.imul(trial+1,3266489917)+4638);
     if(roll()<owner.castChance&&readyAt(4638,ms))proc(4638,ms,owner.skill,record.last*cards[4638].mult);
   }
   return {
     advance(limit){
       for(;;){
         let ms=Math.min(next,killAt,casts[castIndex]?.ms??Infinity);
         for(const pet of pets)ms=Math.min(ms,pet.at);
         if(ms>limit)break;
         if(ms===next){
           next+=500;
           if(ms%1000===0)second(ms);
           if(ms>=10000&&ms%10000<2000)proc(300195,ms);
         }
         for(let i=pets.length-1;i>=0;i--){
           const pet=pets[i];
           if(pet.until<=ms)pets.splice(i,1);
           else if(pet.at===ms){proc(27025,ms,'kill');pet.at+=1000}
         }
         if(ms===killAt){kill(ms);killAt+=killGap}
         while(casts[castIndex]?.ms===ms)wish(ms,casts[castIndex++].owner);
       }
     },
     dodge(ms){
       if(readyAt(4510,ms))ready=true;
       if(readyAt(4516,ms))proc(4516,ms,'evade');
     },
     hurt(ms){
       if(hp&&readyAt(27125,ms))proc(27125,ms,'received',hp*cards[27125].hpPct);
       if(!cards[27224]||!hp||!incoming)return;
       if(shield>0&&(shield-=incoming)<=0)proc(27224,ms,'received');
       if(readyAt(27224,ms))shield=Math.max(shield,hp*cards[27224].shield);
     },
     hit(ms,damage,source,fixedRod){
       // Exclude this family's own buffs from its average and splash.
       let raw=damage;
       const angel=cards[27328];
       const active=c=>c&&ms>=c.every*1000&&ms%(c.every*1000)<c.secs*1000;
       for(const id of [27328,300199]){
         const c=cards[id];
         const manual=id===27328&&p.manualAngel;
         if(!c||!manual&&!active(c)||id===300199&&p.webOffset>c.r)continue;
         if(manual||fixedRod){
           raw/=manual&&p.angelRate>1?p.angelRate:1+(c.dmg??c.amp)*c.factor*scale;
           continue;
         }
         const extra=damage*(c.dmg??c.amp)*c.factor*scale;
         add('cm'+id,extra,ms,source);events['cm'+id]++;damage+=extra;
       }
       if(p.targetBoss!==false)lastBoss=ms;
       rawAvg=count ? .97*rawAvg+.03*raw : raw;
       avg=count ? .97*avg+.03*damage : damage;
       sum+=damage;total+=raw;hits++;count++;
       if(active(angel)||angel&&p.manualAngel){
         const n=neighbors(angel.r);
         if(n)proc(27328,ms,source,raw*angel.splash*n,true);
       }
       if(cards[4638]&&source!=='atk_rod'){
         if(!memory.has(source))memory.set(source,{sum:0});
         const record=memory.get(source);record.time=ms;record.sum+=damage;
       }
       if(ready){proc(4510,ms,source);ready=false}
       if(cards[27209]){
         stacks=Math.min(cards[27209].stacks,ms<expires?stacks+1:1);
         expires=ms+cards[27209].secs*1000;
       }
       for(const id of [4472,4526,4698,300272])if(cards[id]&&count%cards[id].n===0){
         proc(id,ms,source);
         const c=cards[id];
         if(id===300272&&neighbors(c.r))proc(id,ms,source,rawAvg*c.mult*c.splash*neighbors(c.r),true);
       }
       for(const id of [4529,27360])if(readyAt(id,ms))proc(id,ms,source);
       return damage;
     }
   };
 }
 function simulate(p,rules,model,trials=160){
   if(!p||!Number.isFinite(p.cycle)||p.cycle<=0||![30,60,180].includes(p.seconds)||
     !Number.isInteger(p.count)||p.count<1||!Number.isFinite(p.normal+p.critical+p.hp+p.dot)||
     p.count*Math.ceil(p.seconds/p.cycle)>20000||!Number.isInteger(trials)||trials<1||trials>512)return null;
   if(!p.group&&!p.blades&&(p.joker||p.blood||p.sources035?.[4403]||p.hitCards?.rates[4145])&&p.skill){
     const s={...p,...timing(p.skill),cast:p.cast||0,order:0,seed:0};
     if(s.blood&&!s.proc&&!s.poison?.buff&&!s.pattern?.counter){
       s.cycle=s.cast+Math.max(1/60,(s.cycle-s.cast)*s.blood.scale);
       s.cd=Math.max(1/60,(s.cd??p.cycle)*s.blood.scale);
     }
     p={...s,group:[s],solo035:true};
   }
   if(!p.group&&p.blades&&(p.joker||p.blood)){
     const pair=p.blades.skills.map(s=>s&&{...s,joker:p.joker,blood:p.blood,cd:s.cd*(p.blood?.scale||1)});
     const blades=bladePlan(...pair);
     if(!blades)return null;
     p={...p,blades};
   }
   const {burn}=effects(rules,model);
   const mode=p.mode==='worldBoss'?2:['pvp','battlefield'].includes(p.mode)?1:0;
   const seconds=p.seconds,volley=p.skill==='adoramus',end=seconds*1000;
   // A rod has its own clock. A supplied final hit has no additional crit roll.
   const effects35=p.effects035||{},shared=p.sources035||{};
   const flow=effects35[4705],barrage=effects35[4707],speed=effects35[4694];
   const staff=p.staff,staffCrit=staff?.crit??0,staffRepeat=staff?.repeat??0,shots=[];
   if(staff!=null){
     if(!Number.isFinite(staff.damage)||staff.damage<0||!Number.isFinite(staff.first)||staff.first<0||
        !Number.isFinite(staff.interval)||staff.interval<=0||end/staff.interval>20000||
        ![staffCrit,staffRepeat].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||
        (staffCrit>0&&(!Number.isFinite(staff.critical)||staff.critical<0)))return null;
     let action=staff.first;
     for(let i=0;i<20000;i++){
       const ms=Math.round(action);
       const bonus=speed&&staff.interval<=speed.idle*1000?Math.max(0,action-staff.first)/1000*speed.haste*speed.nCards:0;
       action+=bonus?Math.max(1000/60,staff.interval/(1+bonus)):staff.interval;
       if(ms>=end)break;
       shots.push(ms);
     }
   }
   const interval=volley?250:p.field?1000:p.interval,delay=volley?350:p.field?1000:p.delay;
   const fire={damage:p.critical,ifrit:p.ifrit,sealed:p.sealed,dot:p.dot,rate:p.roleCrit*100,mode,event:1};
   const group=p.group;
   const canFire=p.ifrit>=0||p.sealed>=0&&(group?group.some(s=>s.area):p.area);
   const defaultFire=canFire&&p.critical>0?burn(fire):null;
   const tickFactor=p.burnCrit?1+clamp(p.roleCrit)*(p.mult+model.critOverflow(p.roleCrit,mode===1)-1):1;
   const {stompFactor,hpDamage}=hpEffects(p,p.hp,p.mode);
   const pharaoh=(p.pharaoh>=0?curses[p.pharaohHero&&!limited(p.mode)?1:0][p.pharaoh]:0)+(p.extraCurse||0);
   const flee=Math.max(0,Math.min(.5,(p.flee||0)/100));
   const gemini=p.gemini>=0?Math.min(.6,copiesByTier[p.gemini]*(1+flee*.8*(mode===1?.5:1))):0;
   if(!Number.isFinite(pharaoh+gemini))return null;
   const armor=Math.max(0,p.armor??0);
   const rock=p.duneyrr>=0?rockDamage[p.duneyrr]*(1+Math.min(.3,armor*.01))*(mode?.5:1):0;
   // Other special mechanisms compete for a changing secondary budget.
   // Do not sum an uncapped second proc when the budget is unknown.
   const wootan=p.wootan>=0&&p.region&&!mode&&!p.sharedCap?
     3*(1+Math.min(1.2,armor/100)*3.662681930337736*wootanLevels[p.wootan]**2):0;
   const hpProc=(table,i)=>i>=0?table[i]*(1+Math.max(0,p.hp)/100*wootanLevels[i])*(mode?.5:1):0;
   const mutation=hpProc(mutant,p.mutant),mud=hpProc(colossus,p.colossus);
   const counter=p.recoil>=0?recoil[p.recoil]*(1+armor*.02):0;
   const proto=p.proto>=0?copiesByTier[p.proto]:0;
   const protoK=1+flee*.8*(mode===1?.5:1);
   const boosted=ms=>p.overclock&&!mode&&(ms>=60000||p.clockStart===60)&&ms%60000<10000;
   const intervalMs=value=>Number.isFinite(value)&&value>=.1?Math.round(value*1000):Infinity;
   const active=p.assumeCards?p.conditional:null;
   const rates=p.hitCards?.rates||{};
   const dodgeMs=gemini||proto||rates[4682]||rates[4490]||active?.[4510]||active?.[4516]?intervalMs(p.dodgeGap):Infinity;
   const hurtMs=rates[4534]||counter||p.wrath||rates[4682]||rates[4678]||p.hitCards&&p.incomingHit>0||active?.[27125]||active?.[27224]?intervalMs(p.hurtGap):Infinity;
   const red=p.packet>=0,packetPeriod=p.dragon?15000:20000;
   if(!Number.isFinite(rock+wootan)||red&&!packetHit[p.packet])return null;
   const sources={direct:0,staff:0,burn:0,pillar:0,stomp:0,pharaoh:0,gemini:0,wootan:0,packet:0};
   const spear=shared[4121],sun=shared[4236],mirror=shared[4359];
   if(spear)sources.thrust=0;
   if(sun)sources.sun=0;
   if(mirror)sources.mirror=0;
   if(barrage)sources.combo=0;
   if(mutation)sources.mutant=0;
   if(mud)sources.colossus=0;
   if(counter)sources.recoil=0;
   if(proto){sources.proto=0;sources.blast=0}
   if(p.beast>=4)sources.aftershock=0;
   if(p.biteScale||p.followUp||p.vortex||group?.some(s=>s.biteScale||s.followUp||s.vortex||s.rotation))sources.bonus=0;
   if(p.poison||group?.some(s=>s.poison))sources.poison=0;
   const spells=group?.filter(s=>s.proc)||[];
   if(spells.length)sources.spell=0;
   const bleeding=group?group.some(s=>s.bleed>0):p.blades?p.blades.skills.some(s=>s?.bleed>0):p.bleed>0;
   if(bleeding)sources.bleed=0;
   const events={casts:0,repeat:0,hits:0,crits:0,staffHits:0,staffCrits:0,staffRepeats:0,pillars:0,stomps:0,explosions:0,shadows:0,copies:0,
     wrath:0,mutant:0,colossus:0,recoil:0,aftershock:0,dodgeShadows:0,proto:0,blast:0,rocks:0,wootan:0,packets:0,packetHits:0};
   const malaya={4305:'explosion',4582:'laugh',4592:'deathRoll',4591:'moon'};
   const procKeys=Object.keys(malaya).filter(id=>rates[id]).map(id=>malaya[id]);
   const sea=procKeys.length&&p.hitCards.sets.sea>=2;
   if(sea)procKeys.push('seaEcho');
   const pets=Object.keys(companionKeys).filter(id=>rates[id]).map(id=>companionKeys[id]);
   if(p.hitCards?.sets.ants)pets.push('army');
   if(p.hitCards?.sets.ants===7)pets.push('antBurst');
   procKeys.push(...pets);
   if(rates[4534])procKeys.push('tentacle');
   const freePool=(group||[p]).filter(s=>!s.proc&&!s.poison&&!s.pattern?.counter&&!s.orbit&&s.skill!=='atk_rod'&&s.normal>0);
   if(rates[4980])procKeys.push('puppet');
   if(rates[4490])procKeys.push('fox');
   for(const key of procKeys)events[key]=sources[key]=0;
   const optional=Object.values(active||{}).filter(c=>c.id!==27308);
   for(const c of optional)sources['cm'+c.id]=events['cm'+c.id]=0;
   const shockBy={};
   const bins=Array.from({length:12},()=>({...sources})),samples=[];
   let unpaid=0,unspent=0,lastFive=0,peaks=0,rockPreview=0;
   const randomPet=((p.killGap>=.1||p.eliteGap>=.1)&&(rates[4681]||rates[4685]||rates[4146]))||
     p.pairs>=5&&(rates[4677]||rates[4682]);
   const fixed=!(rates[4534]&&hurtMs<Infinity)&&!(rates[4980]&&staff)&&!randomPet&&!sea&&!rates[4305]&&!(rates[4318]&&p.targetBoss===false)&&!(p.hitCards?.sets.lab>=3&&p.hitCards.sets.lab<6)&&!(p.pairs>=5&&rates[4678])&&!p.joker&&!barrage&&!optional.some(c=>c.chance)&&!red&&!(p.pairs>=5&&(mud||proto))&&[p.crit,p.castChance,staffCrit,staffRepeat].every(n=>n===0||n===1)&&
     (!p.blades||p.blades.fixed&&p.blades.skills.every(s=>!s||s.crit===0||s.crit===1));
   const stable=group?.every(s=>!s.joker&&(s.castChance===0||s.castChance===1));
   // Bound the sampling cost when many delayed hits can reset successive timers.
   if(p.joker)trials=Math.min(trials,16);
   const planned=group?(stable?lineupTimeline(group,p.blades,0,end,p.solo035?0:400):null):p.blades?.fixed&&!p.joker?bladeTimeline(p.blades,seconds):null;
   if(p.blades&&!group)Object.assign(events,{cutDamage:0,slashDamage:0});
   if(fixed&&(!group||stable&&group.every(s=>s.crit===0||s.crit===1)))trials=1;
   const ledger=new Map();
   // Other enemies have a separate ledger. Never recycle splashes as main hits.
   const nearby=Math.min(30,Math.max(0,Math.floor(p.nearby||0))),other={};
   const neighbors=(radius,cap=nearby)=>(p.spacing||0)<=radius?Math.min(nearby,cap):0;
   function splash(key,amount,t,radius,cap){
     const value=neighbors(radius,cap)*amount;
     if(!(value>0)||t>=end)return;
     const line=other[key]??=horizons.map(()=>0);
     for(let i=0;i<horizons.length;i++)if(t<horizons[i]*1000)line[i]+=value;
   }
   const triggers=group?horizons.map(()=>({direct:0,staff:0,stomp:0,wrath:0,mutant:0,colossus:0,recoil:0,aftershock:0,dodgeShadows:0,proto:0,blast:0,pharaoh:0,gemini:0,shadows:0,pillar:0,ignitions:0,wootan:0})):null;
   for(const row of triggers||[]){
     for(const c of optional)row['cm'+c.id]=0;
     for(const k of ['combo','thrust','sun','mirror',...procKeys])if(k in sources)row[k]=0;
   }
   // Count activations when they happen. DOT ticks and copies are separate events.
   function activation(key,ms,id){
     if(!group)return;
     const bySource=id&&entry(id,key==='ignitions'?'burn':key==='sealed'?'ignite':key==='puppet'?'puppet':'gemini').starts;
     for(let i=0;i<horizons.length;i++)if(ms<horizons[i]*1000){if(key!=='sealed')triggers[i][key]++;if(bySource)bySource[i]++}
   }
   function entry(id,key){
     const tag=id+'/'+key;
     if(!ledger.has(tag))ledger.set(tag,{id,key,damage:horizons.map(()=>0),counts:horizons.map(()=>0),starts:horizons.map(()=>0)});
     return ledger.get(tag);
   }
   function credit(id,key,amount,ms){
     const row=entry(id,key),line=row.damage;
     for(let i=0;i<horizons.length;i++)if(ms<horizons[i]*1000){
       line[i]+=amount;
       row.counts[i]++;
       if(Object.hasOwn(triggers[i],key))triggers[i][key]++;
     }
   }
   for(let n=0;n<trials;n++){
     const repeat=generator((n+1)*2654435761),critical=generator((n+1)*2246822519+123);
     const tentRoll=generator((n+1)*90149),freeRoll=generator((n+1)*99133);
     let tentReady=0,freeReady=0;
     const rodCrit=generator((n+1)*3266489917+457);
     const packetRoll=red&&generator((n+1)*668265263+971);
     let nextPacket=red?packetPeriod:Infinity,bonusUntil=0,charged=false;
     let impacts=shots;
     if(staffRepeat){
       const echo=generator((n+1)*1597334677+281);
       impacts=shots.slice();
       for(const ms of shots)if(ms+200<end&&echo()<staffRepeat){
         impacts.push(ms+200);events.staffRepeats++;
       }
       impacts.sort((a,b)=>a-b);
     }
     const wishCasts=[],hits=[],rotation=planned||(group?lineupTimeline(group,p.blades,n,end,p.solo035?0:400):
       p.pattern?lineupTimeline([{...p,seed:0,order:0}],null,n,end,0):p.blades&&bladeTimeline(p.blades,seconds,n));
     const bleedTimes=[],bleedRates=[];
     const comboRoll=generator((n+1)*12773),losses=[];
     let spikes=0,readySpike=0,nextSun=sun?sun.every*1000:Infinity,life=p.startHp??100,lost=0;
     let nextLoss=p.absoluteHp>0&&p.incomingHit>0&&p.hitCards?hurtMs:Infinity;
     const costs=p.blood&&rotation?rotation.payments.map(t=>Math.round(t)).sort((a,b)=>a-b):[];
     const floor=100/Math.max(1,p.absoluteHp||10000);
     life=Math.max(floor,life);
     let ci=0,peakFlow=0;
     function through(ms){
       while(nextLoss<=ms||costs[ci]<ms){
         const incoming=nextLoss<=(costs[ci]??Infinity);
         const at=incoming?nextLoss:costs[ci++];
         if(incoming)nextLoss+=hurtMs;
         const amount=Math.min(Math.max(0,life-floor),incoming?100*p.incomingHit/p.absoluteHp:life*p.blood.cost);
         life-=amount;
         if(flow&&amount>0){
           const expires=at+flow.win*1000;
           lost+=amount;
           if(losses.at(-1)?.[0]===expires)losses.at(-1)[1]+=amount;
           else losses.push([expires,amount]);
           if(losses.length>512)lost-=losses.shift()[1];
         }
       }
       while(losses.length&&losses[0][0]<=ms)lost-=losses.shift()[1];
       if(!losses.length)lost=0;
       while(nextSun<=ms){
         if(average>0)add('sun',average*sun.mult,nextSun,'solar');
         nextSun+=sun.every*1000;
       }
     }
     const castMarks=rotation?.castMarks||[];
     if(rotation){
       for(const [key,value] of Object.entries(rotation.events))events[key]=(events[key]||0)+value;
       for(const h of rotation.hits)hits.push(h.ms);
     }else for(let i=0;i*p.cycle*1000<end;i++){
       const first=Math.round((i*p.cycle+p.cast)*1000)+delay;
       if(first>=end)break;
       if(rates[4365]&&!p.pattern?.counter)castMarks.push(first-delay);
       if(active?.[4638])wishCasts.push({ms:first-delay,owner:p});
       events.casts++;
       const twice=repeat()<p.castChance;
       if(twice&&first+200<end)events.repeat++;
       for(let j=0;j<p.count;j++){
         const at=first+j*interval;
         if(at>=end)break;
         hits.push(at);
         if(twice&&at+200<end)hits.push(at+200);
       }
     }
     hits.sort((a,b)=>a-b);
     let burnUntil=0,peak=0,sample=0,remaining=0,ticks=0,nextTick=Infinity,nextPillar=0,bank=0,bankStart=0,average=0,hitsDone=0,last=-Infinity;
     let curse=0,expires=0,sync=0,nextShadow=0,until=0;
     let mutantN=0,mudN=0,counterN=0,stacks=0,stackEnd=0,shockReady=0;
     let rageN=0,rageReady=0,rageUntil=0;
     let nextDodge=dodgeMs,nextHurt=hurtMs,protoReady=0,protoEnd=Infinity;
     const bloodRoll=generator((n+1)*78157);
     function bloodScale(paired){
       const k=mode?.5:1;
       return (paired?1+.2*k:1)*(p.pairs>=3?1+.3*k:1)*(p.pairs>=5&&bloodRoll()<.2*k?2:1);
     }
     function quake(key,amount,ms,id){
       events[key==='stomp'?'stomps':key]++;
       const radius=key==='stomp'&&p.winter?4.5:3;
       if(amount>0){
         const hit=Math.max(1,Math.round(amount));
         add(key,hit,ms,id);
         splash(key,hit,ms,radius);
       }
       if(!(p.beast>=3))return;
       if(ms>=stackEnd)stacks=0;
       // S7 reads the old stack count. The extra hit never feeds back into bst.
       if(p.beast>=4&&stacks===10&&ms>=shockReady){
         shockReady=ms+8000;events.aftershock++;
         if(amount>0){
           const extra=Math.max(1,Math.round(amount*(mode?.25:.5)));
           shockBy[key]=(shockBy[key]||0)+extra;
           add('aftershock',extra,ms,id);splash('aftershock',extra,ms,radius+2);
         }
       }
       stacks=Math.min(10,stacks+1);stackEnd=ms+8000;
     }
     function shadow(ms,id){
       nextShadow=ms+(boosted(ms)?2500:5000);until=ms+3000;
       events.shadows++;activation('shadows',ms,id);
       if(!id){events.dodgeShadows++;activation('dodgeShadows',ms,null)}
     }
     // Fixed successful dodges and received hits are separate user assumptions.
     // Resolve expiration, dodge and received hit before a simultaneous player hit.
     const boosts=p.hitCards?hitTimeline(p,n,castMarks,bloodScale,events,splash):null;
     const petsActive=pets.length?companions(p,n,add,events,splash,neighbors,bloodScale,boosted,(t,pct)=>{
       through(t);
       const cost=Math.min(life-floor,life*pct);
       life-=cost;
       if(flow&&cost>0){lost+=cost;losses.push([t+flow.win*1000,cost])}
     }):null;
     const extra=optional.length?conditionalBattle(p,add,events,n,rotation?.wishCasts||wishCasts,splash,neighbors):null;
     function incomingThrough(limit){
       for(let ms;(ms=Math.min(nextDodge,nextHurt,protoEnd))<=limit;){
         extra?.advance(ms);petsActive?.advance(ms);
         if(ms===protoEnd){
           protoEnd=Infinity;
           if(average>0){
             events.blast++;
             const blast=Math.max(1,Math.round(average*prototypeBlast[p.proto]*protoK*bloodScale(p.protoPair)));
             add('blast',blast,ms,'evade');splash('blast',blast,ms,2);
           }
         }
         if(ms===nextDodge){
           nextDodge+=dodgeMs;boosts?.dodge(ms);extra?.dodge(ms);petsActive?.attacked(ms);
           if(gemini&&ms>=nextShadow)shadow(ms,null);
           if(proto&&ms>=protoReady){
             protoReady=ms+(boosted(ms)?2500:5000);
             protoEnd=ms+3000;
           }
         }
         if(ms===nextHurt){
           nextHurt+=hurtMs;boosts?.hurt(ms);extra?.hurt(ms);petsActive?.attacked(ms);
           const tent=rates[4534];
           if(tent&&ms>=tentReady&&tentRoll()<tent.chance){
             tentReady=ms+1000;
             if(average>0&&(p.hitDistance??0)<=2.5){
               events.tentacle++;activation('tentacle',ms,null);
               const hit=average*tent.mult;
               add('tentacle',hit,ms,'received');splash('tentacle',hit,ms,2.5);
             }
           }
           if(counter&&++counterN>=(boosted(ms)?5:10)){
             counterN=0;
             quake('recoil',average*counter,ms,'received');
           }
           if(p.wrath&&ms>=rageReady&&++rageN>=(boosted(ms)?7:15)){
             rageN=0;rageReady=ms+(boosted(ms)?17500:35000);rageUntil=ms+6000;
             events.wrath++;activation('wrath',ms,null);
           }
         }
       }
       extra?.advance(limit);petsActive?.advance(limit);
     }
     let vortexAt=-Infinity,vortexPool=0;
     function releaseVortex(ms){
       if(vortexPool&&ms>vortexAt+1300){
         // First millisecond outside the inclusive 1.3 s window. Do not roll cards again.
         add('bonus',vortexPool,vortexAt+1301,'tetra_vortex');
         vortexPool=0;
       }
     }
     let biteTime=-Infinity,thirdTime=-Infinity,earthAvg=0,spearAvg=0;
     let lastMain,owner,mark=0,markUntil=0,soulUntil=0,markStart=-Infinity;
     const poisons=new Map(),burnShares=new Map(),bleedOwners=[];
     const enchant=group?.find(s=>s.poison?.buff);
     const echoes=spells.map(s=>({...s.proc,id:s.skill,period:s.cycle*1000,locks:[]}));
     function applyPoison(skill,ms){
       if(!poisons.has(skill))poisons.set(skill,[]);
       poisons.get(skill).push(ms);
     }
     function add(key,damage,ms,id=owner?.skill){
       if(group&&id)credit(id,key,damage,ms);
       sources[key]+=damage;sample+=damage;
       if(ms>=end-5000&&ms<=end)lastFive+=damage;
       peak=Math.max(peak,damage);
       bins[Math.min(11,Math.floor(ms*12/end))][key]+=damage;
     }
     function settle(ms){
       while(ticks&&nextTick<=ms){
         const tick=remaining/ticks;
         if(group)for(const [tag,pool] of burnShares){
           const [id,key]=tag.split('/');
           credit(id,key,pool/ticks*tickFactor,nextTick);
           burnShares.set(tag,pool-pool/ticks);
         }
         remaining-=tick;ticks--;add('burn',tick*tickFactor,nextTick,null);nextTick+=500;
       }
     }
     // Merge sorted streams without changing skill RNG. For a millisecond
     // tie process the skill first and still count both impacts.
     for(let i=0,j=0;i<hits.length||j<impacts.length;){
       const rod=i===hits.length||impacts[j]<hits[i];
       const hit=!rod&&rotation?.hits[i],blade=!group&&hit&&p.blades?.skills[hit.id];
       const ms=rod?impacts[j++]:hits[i++];
       boosts?.advance(ms,add,average,lastMain);
       incomingThrough(ms);
       settle(ms);
       owner=rod?{skill:'atk_rod'}:group?hit.owner:p;
       // A linked hit spends neither an additional crit roll nor a card counter.
       if(hit?.quake){
         const amount=.35*(earthAvg||spearAvg*18.4/48);
         if(amount>0)add('bonus',amount,ms,owner.skill);
         continue;
       }
       if(group&&owner.poison?.zone){applyPoison(owner,ms);continue}
       if(ms>=markUntil)mark=0;
       // Dragon Tail checks at launch. Hammer and the soul bonuses check on impact.
       const follow=mark&&owner.skill==='dragon_tail'&&!owner.marked&&ms>markStart?1/.6:
         mark&&owner.skill==='hammer_of_god'?1.5:
         ms<soulUntil&&owner.skill==='curse_explosion'?1.6:ms<soulUntil&&owner.skill==='espa'?1.3:1;
       const crit=rod?rodCrit()<staffCrit:hit?.critical??(critical()<(blade?blade.crit:owner.crit));
       const unbranded=rod?(crit?staff.critical:staff.damage):
         group?(crit?owner.critical:owner.normal)*hit.factor*(1+mark/100)*follow*(owner.earthGain??1)*(ms>=40000?(owner.after40??1):1):
         blade?(crit?blade.critical:blade.normal)*hit.factor:
         (crit?p.critical:p.normal)*(hit?.factor??1)*(p.mark&&ms-last<(p.markTime||4000)?1+p.mark/100:1);
       // #4276 checks the target before this hit applies or refreshes a burn.
       if(sun||p.blood||flow||nextLoss<=ms)through(ms);
       const boost=hpDamage*(1+Math.max(0,lost)*(flow?.per||0)*(flow?.nCards||0)*(mode===1?.5:1));
       if(flow&&!(rod&&staff.fixed))peakFlow=Math.max(peakFlow,(boost/hpDamage-1)*100);
       const multiplier=unbranded>0&&boosts?boosts.before(ms,life,rod&&staff.fixed):1;
       const base=rod&&staff.fixed?unbranded:unbranded*boost*multiplier*(ms<burnUntil?1+(p.burningBonus||0):1)*(ms<rageUntil?1+p.wrath:1);
       // Free cast estimate, restricted to modeled offensive skills. No
       // recursive procs, extra repeats, cooldown changes or resource gains.
       const puppet=rates[4980];
       if(rod&&puppet&&base>0&&freePool.length&&ms>=freeReady&&freeRoll()<puppet.chance){
         freeReady=ms+1000;
         const s=freePool[Math.floor(freeRoll()*freePool.length)];
         events.puppet++;activation('puppet',ms,s.skill);
         for(let j=0;j<s.count;j++){
           const t=ms+(s.pattern?.times[j]??s.delay+j*s.interval);
           if(t>=end)break;
           const hit=(freeRoll()<s.crit?s.critical:s.normal)*(s.pattern?.weights?.[j]??1);
           add('puppet',hit*puppet.mult,t,s.skill);
         }
       }
       if(unbranded>0&&base!==unbranded)events.rateHits=(events.rateHits||0)+1;
       if(blade)events[hit.id?'slashDamage':'cutDamage']+=base;
       // Only the incremental portion of an empowered main hit is attributed
       // to the packet. Use the complete hit once for downstream triggers.
       let damage=base;
       if(red){
         while(nextPacket<=ms){
           const reward=Math.floor(packetRoll()*3);
           if(reward===0)bonusUntil=nextPacket+8000;
           if(reward===2)charged=true;
           nextPacket+=packetPeriod;
         }
         if(ms<bonusUntil&&!(rod&&staff.fixed))damage*=1+(rates[4995]?.dmg??packetBuff[p.packet]);
         if(charged){
           if(!(rod&&staff.fixed))damage*=1+((rates[4995]?.crit??packetHit[p.packet])-1)*(mode?.5:1);
           charged=false;events.packetHits++;
         }
       }
       if(damage<=0)continue;
       if(damage>base){add('packet',damage-base,ms);peak=Math.max(peak,damage)}
       if(extra)damage=extra.hit(ms,damage,owner.skill,rod&&staff.fixed);
       if(group&&!rod){
         if(owner.mark){if(!mark)markStart=ms;mark=Math.max(mark,owner.mark);markUntil=ms+owner.markTime}
         if(owner.skill==='soul_curse')soulUntil=ms+owner.markTime;
         if(owner.poison)applyPoison(owner,ms);
         if(enchant&&owner.physical&&ms>=400&&(ms-400)%(enchant.cycle*1000)<enchant.poison.duration*1000)applyPoison(enchant,ms);
       }
       if(rod){events.staffHits++;add('staff',base,ms)}
       else{
         last=ms;events.hits++;add('direct',base,ms);
         if(owner.vortex){
           releaseVortex(ms);
           if(!vortexPool)vortexAt=ms;
           vortexPool+=damage*owner.vortex;
         }
         if(owner.followUp)add('bonus',base*owner.followUp,ms);
         if(owner.rotation){
           const raw=damage/(owner.advance||1);
           const avg=old=>old>0 ? .7*old+.3*raw : raw;
           if(owner.skill==='earth_drive')earthAvg=avg(earthAvg);
           if(owner.skill==='cannon_spear')spearAvg=avg(spearAvg);
         }
         if(owner.biteScale&&owner.skill==='warg_strike'){
           biteTime=ms;
           if(hit?.third&&ms+450<end){
             thirdTime=ms+450;
             add('bonus',damage*owner.biteScale,thirdTime);
           }
         }
         if(owner.biteScale&&owner.skill==='aimed_bolt'&&ms-Math.max(biteTime,thirdTime<=ms?thirdTime:-Infinity)<=1500)
           add('bonus',damage*owner.biteScale,ms);
       }
       // A successful roll locks out all others for 150 ms. Successes inside
       // that interval are mutually exclusive, so their probabilities add.
       for(const echo of echoes){
         if(echo.basic&&!rod||ms<400||(ms-400)%echo.period>=echo.duration*1000||ms+150>=end)continue;
         echo.locks=echo.locks.filter(x=>x.until>ms);
         const chance=echo.chance*Math.max(0,1-echo.locks.reduce((a,x)=>a+x.chance,0));
         if(echo.gap)echo.locks.push({until:ms+echo.gap,chance});
         add('spell',echo.raw*chance,ms+150,echo.id);
       }
       const bleed=blade?blade.bleed:owner.bleed;
       if(!rod&&bleed>0){
         bleedTimes.push(ms);
         if(group)bleedOwners.push(owner.skill);
         bleedRates.push(damage*bleed*(1+p.dot/100)/3);
       }
       if(petsActive){
         const speedUp=rod&&speed&&staff.interval<=speed.idle*1000?Math.max(0,ms-staff.first)/1000*speed.haste*speed.nCards:0;
         petsActive.hit(ms,damage,rod,1+speedUp);
       }
       if(boosts){
         lastMain=owner.skill;
         boosts.after(ms,damage,add,hitsDone?.97*average+.03*damage:damage,lastMain,ms<rageUntil);
       }
       // Count only a real direct hit on the selected living enemy. Independent
       // card hits enter the tally, never the hit loop or its other counters.
       if(rod&&barrage){
         const chance=barrage.chance*barrage.nCards;
         const times=Math.floor(chance)+(comboRoll()<chance%1?1:0);
         for(let k=0;k<times;k++)add('combo',damage,ms);
       }
       if(spear&&++spikes>=spear.n&&ms>=readySpike){
         spikes=0;readySpike=ms+spear.cd*1000;add('thrust',damage*spear.mult,ms);
       }
       if(mirror&&ms>=mirror.every*1000&&ms%(mirror.every*1000)<mirror.secs*1000)add('mirror',damage*mirror.pct,ms);
       if(pharaoh){
         if(ms>=expires)curse=0;
         expires=ms+6000;
         if(++curse===5){
           curse=0;events.explosions++;
           add('pharaoh',Math.max(1,Math.round(damage*pharaoh)),ms);
         }
       }
       if(gemini){
         if(++sync>=(boosted(ms)?5:10)&&ms>=nextShadow){
           sync=0;shadow(ms,owner.skill);
         }
         if(ms<until){events.copies++;add('gemini',Math.max(1,Math.round(damage*gemini)),ms)}
       }
       if(proto&&protoEnd!==Infinity){
         events.proto++;
         add('proto',Math.max(1,Math.round(damage*proto*bloodScale(p.protoPair))),ms);
       }
       if(stompFactor||sun||rock||wootan||mutation||mud||counter||proto||procKeys.length){
         average=hitsDone?.97*average+.03*damage:damage;
         hitsDone++;
         if(rock&&hitsDone>1&&hitsDone%10===1){
           const slam=Math.max(1,Math.round(average*rock));
           events.rocks++;rockPreview+=slam;
           if(active?.[4458]){events.cm4458++;add('cm4458',slam,ms)}
         }
         if(wootan&&hitsDone%10===0){
           events.wootan++;add('wootan',Math.max(1,Math.round(average*wootan)),ms);
         }
         const threshold=boosted(ms)?5:10;
         if(mutation&&++mutantN>=threshold){
           mutantN=0;quake('mutant',average*mutation,ms,owner.skill);
         }
         if(mud&&++mudN>=threshold){
           mudN=0;quake('colossus',average*mud*bloodScale(p.mudPair),ms,owner.skill);
         }
         if(stompFactor&&hitsDone%8===0){
           quake('stomp',average*stompFactor,ms,owner.skill);
         }
       }
       if(!crit)continue;
       if(rod)events.staffCrits++;else events.crits++;
       if(!canFire||rod&&p.ifrit<0)continue;
       const area=!rod&&owner.area;
       const ready=area&&p.sealed>=0&&ms>=nextPillar;
       if(ms-bankStart>2000)bank=0;
       const result=!defaultFire||ready&&(bank||damage!==p.critical)?burn({...fire,damage,bank}):defaultFire;
       const soul=defaultFire?defaultFire.soul*damage/p.critical:result.soul;
       const added=soul+(ready?result.fire:0);
       if(ready){
         add('pillar',result.pillar,ms);splash('pillar',result.pillar,ms,2);events.pillars++;
         nextPillar=ms+300;bank=0;
       }else if(p.sealed>=0&&area&&mode!==2){
         if(!bank)bankStart=ms;
         bank+=damage;
       }
       if(added>0){
         if(group){
           const share=(key,value)=>{
             const tag=owner.skill+'/'+key;
             if(value)burnShares.set(tag,(burnShares.get(tag)||0)+value);
           };
           if(soul>0)activation('ignitions',ms,owner.skill);
           share('burn',soul);if(ready&&result.fire>0){activation('sealed',ms,owner.skill);share('ignite',result.fire)}
         }
         if(!ticks)nextTick=ms+500;
         burnUntil=ms+10000;
         remaining+=added;ticks=20;
       }
     }
     if(group){
       for(const [s,times] of poisons)poisonTicks(s.poison,times,seconds,p.dot,(k,v,t)=>add(k,v,t,s.skill));
     }else if(p.poison&&p.normal>0)poisonTicks(p.poison,hits,seconds,p.dot,add);
     if(bleedTimes.length)statusTicks('bleed',bleedTimes,seconds,3000,40,i=>bleedRates[i],group?
       (k,v,t,active,sum)=>{
         add(k,v,t,null);
         for(const charge of active)credit(bleedOwners[charge.index],k,v*charge.dps/sum,t);
       }:add);
     boosts?.advance(end-.00001,add,average,lastMain);
     if(sun)through(end-1);
     if(p.blood||flow||nextLoss<Infinity){
       nextSun=Infinity;through(end-.00001);
       events.bloodCosts=(events.bloodCosts||0)+ci;
       events.hpLeft=(events.hpLeft||0)+life;
       events.peakFlow=(events.peakFlow||0)+peakFlow;
     }
     incomingThrough(end-1);
     if(red)events.packets+=Math.floor((end-1)/packetPeriod);
     releaseVortex(end-1);
     settle(group?end-1:end);unpaid+=remaining*tickFactor;
     unspent+=end-bankStart<=2000?bank:0;
     samples.push(sample);peaks+=peak;
   }
   for(const group of [sources,events,shockBy,...bins])for(const k of Object.keys(group))group[k]/=trials;
   const damage=Object.values(sources).reduce((a,b)=>a+b,0);
   for(const line of Object.values(other))for(let i=0;i<line.length;i++)line[i]/=trials;
   const crowd={nearby,other,totals:horizons.map((_,i)=>Object.values(other).reduce((sum,row)=>sum+row[i],0))};
   if(group&&!p.solo035){
     const rows=Array.from(ledger.values(),r=>({...r,damage:r.damage.map(v=>v/trials),counts:r.counts.map(v=>v/trials),starts:r.starts.map(v=>v/trials)}));
     const totals=horizons.map((t,i)=>rows.reduce((sum,r)=>sum+r.damage[i],0));
     for(const counts of triggers)for(const k in counts)counts[k]/=trials;
     return {crowd,rows,horizons:[...horizons],totals,dps:totals.map((v,i)=>v/horizons[i]),triggers,events,sources,damage,trials};
   }
   samples.sort((a,b)=>a-b);
   return {crowd,seconds,trials,sources,shockBy,events,bins,damage,dps:damage/seconds,rockPreview:rockPreview/trials,lastFiveDps:lastFive/trials/5,peakHit:peaks/trials,unpaid:unpaid/trials,unspent:unspent/trials,
     low:samples[Math.floor(.1*trials)],high:samples[Math.ceil(.9*trials)-1]};
 }
 return {effects,deck,inputs,simulate,lineup,equipmentHP,equipmentArmor,hpTotals,hpEffects,timing,hpTradeoff,hpToMatch,bladePlan,bladeTimeline,bladeAverage,poisonTicks,poisonWindow};
})();
if(typeof module==='object'&&module.exports)module.exports=HansBattle;
