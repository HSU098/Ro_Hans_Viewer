'use strict';
const HansBattle=(()=>{
 // HANS V0.33.1 public skill definitions. Delay from launch to first hit,
 // then spacing within a volley, in milliseconds. Exclude projectile travel.
 const timings={
   adoramus:[350,250],judex:[0,180],shield_press:[0,0],earth_drive:[0,300],
   genesis_ray:[300,200],comet:[900,200],crimson_rock:[500,0],tetra_vortex:[200,200],
   jack_frost:[300,250],psychic_wave:[300,500],diamond_dust:[300,150],
   varetyr_spear:[300,200],rolling_cutter:[0,200],cross_impact:[0,60]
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
 // Hold the hit sequence and all non-stomp damage fixed. Percentages are
 // relative gains before rounding individual stomps to whole damage.
 function hpTradeoff(p,x,delta=10){
   const k=factors[p?.stomp]?.[1];
   if(!k||!Number.isFinite(p.hp)||!Number.isFinite(delta)||delta<0||!(x?.damage>0))return null;
   const share=x.sources.stomp/x.damage;
   const scale=hp=>1+k*Math.max(0,hp)/100;
   const stompPct=100*(scale(p.hp+delta)/scale(p.hp)-1);
   const totalPct=stompPct*share;
   return {stompPct,totalPct,share,dps:x.dps*(1+totalPct/100)};
 }
 // Only the variable part of a stomp scales with bonus HP. Below zero the
 // game floors the bonus at zero, so first recover any negative balance.
 function hpToMatch(p,x,targetDps){
   const k=factors[p?.stomp]?.[1];
   if(!k||!Number.isFinite(p.hp)||!Number.isFinite(targetDps)||!Number.isFinite(x?.dps))return null;
   if(targetDps<=x.dps)return 0;
   if(!(x.sources.stomp>0))return null;
   return Math.max(0,-p.hp)+(targetDps-x.dps)*x.seconds/x.sources.stomp*(100/k+Math.max(0,p.hp));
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
 const special={4430:'ifrit',4487:'sealed',4462:'stomp',4148:'pharaoh',4978:'pharaoh',4354:'gemini',4641:'gemini',
   4458:'duneyrr',27298:'wootan',4995:'packet'};
 const limited=mode=>['worldBoss','pvp','battlefield'].includes(mode);
 function deck(applied,rules,mode='normal'){
   const out={ifrit:-1,sealed:-1,stomp:-1,pharaoh:-1,gemini:-1,pharaohHero:false,geminiHero:false,
     duneyrr:-1,wootan:-1,packet:-1,dragon:false,sharedCap:false,armor:0,
     dot:0,hp:0,flee:0,burnCrit:false,duplicates:[],pending:[]};
   const best={};
   for(const {card,index,copies=1,factor=1} of applied){
     if(!(copies>0))continue;
     const id=card.id;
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
     if(id===4276&&copies>1)out.duplicates.push(card.name);
     if(id===4276)out.burnCrit=true;
     if(id===4994)out.dragon=true;
     if(rules.sharedCap?.includes(id))out.sharedCap=true;
     out.armor+=(rules.armor?.[id]?.[index]||0)*copies*factor;
     if(rules.pending.includes(id))out.pending.push(card.name);
     out.hp+=(rules.hp[id]?.[index]||0)*copies*factor;
     out.dot+=(rules.dot[id]?.[index]||0)*copies*factor;
     // RO_CMFB reads card affixes at unit strength even in a one-hand or
     // shield socket. AGI, sets and the final dodge rate are not inputs.
     out.flee+=(rules.flee?.[id]?.[index]||0)*copies;
   }
   out.flee=Math.max(0,out.flee);
   return out;
 }
 function equipmentStat(key,setup,defense,frontier,mode){
   let total=0;
   for(const entry of setup?.parts?.entries||[]){
     if(!entry.reason)total+=defense.stats(entry.item,entry,frontier,mode).stats[key]||0;
   }
   for(const set of setup?.parts?.sets||[]){
     if(set.hell){total+=set.stats[key]||0;continue}
     const pattern=key==='armor'?/護甲 \+([\d.]+)(?![\d.%])/u:/最大 HP \+([\d.]+)%/u;
     for(const tier of set.tiers)if(tier.active)total+=Number(tier.effect.match(pattern)?.[1]||0);
   }
   for(const set of setup?.set?.rows||[])total+=set[key]||0;
   return total;
 }
 const equipmentHP=(...args)=>equipmentStat('hpPct',...args);
 const equipmentArmor=(...args)=>equipmentStat('armor',...args);
 function inputs(s,rules,mode,settings={}){
   const {item,x,long}=s;
   if(!x||!long||!item.t.learned)return null;
   const v=item.result,o=v.odds;
   const cards=deck(item.setup?.plan.applied||[],rules,mode);
   const roleCrit=Math.max(0,o.rate-(item.t.localCrit||0));
   return {...cards,mode,area:item.s.area,skill:item.s.id,field:item.s.id==='signum_crucis',count:x.count,
     region:!!s.context?.region,armor:cards.armor+(settings.gearArmor||0)+(settings.armor||0),
     cd:v.before,cast:v.cast,cycle:long.cycle,castChance:clamp(o.twice),crit:clamp(o.rate),roleCrit,
     mult:Math.max(0,o.mult-(item.t.localCritical||0)),normal:x.normalHit,critical:x.criticalHit,
     dot:cards.dot+(settings.dot||0),hp:cards.hp+(settings.hp||0)+(settings.gearHP||0),gearHP:settings.gearHP||0,
     burnCrit:cards.burnCrit||!!settings.burnCrit,flee:cards.flee+(settings.flee||0),
     mark:item.s.id==='adoramus'?settings.mark||0:0,delay:settings.delay||0,interval:settings.interval||0,
     staff:settings.staff??null,seconds:settings.seconds||60};
 }
 // Compare the same numbered trials across builds. Separate roll streams prevent
 // an extra volley from shifting every later repeat check.
 function generator(seed){
   return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 }
 function simulate(p,rules,model,trials=160){
   if(!p||!Number.isFinite(p.cycle)||p.cycle<=0||![30,60,180].includes(p.seconds)||
     !Number.isInteger(p.count)||p.count<1||!Number.isFinite(p.normal+p.critical+p.hp+p.dot)||
     p.count*Math.ceil(p.seconds/p.cycle)>20000||!Number.isInteger(trials)||trials<1||trials>512)return null;
   const {burn,factors}=effects(rules,model);
   const mode=p.mode==='worldBoss'?2:['pvp','battlefield'].includes(p.mode)?1:0;
   const seconds=p.seconds,volley=p.skill==='adoramus',end=seconds*1000;
   // A rod has its own clock. A supplied final hit has no additional crit roll.
   const staff=p.staff,staffCrit=staff?.crit??0,staffRepeat=staff?.repeat??0,shots=[];
   if(staff!=null){
     if(!Number.isFinite(staff.damage)||staff.damage<0||!Number.isFinite(staff.first)||staff.first<0||
        !Number.isFinite(staff.interval)||staff.interval<=0||end/staff.interval>20000||
        ![staffCrit,staffRepeat].every(n=>Number.isFinite(n)&&n>=0&&n<=1)||
        (staffCrit>0&&(!Number.isFinite(staff.critical)||staff.critical<0)))return null;
     for(let i=0;;i++){
       const ms=Math.round(staff.first+i*staff.interval);
       if(ms>=end)break;
       shots.push(ms);
     }
   }
   const interval=volley?250:p.field?1000:p.interval,delay=volley?350:p.field?1000:p.delay;
   const fire={damage:p.critical,ifrit:p.ifrit,sealed:p.sealed,dot:p.dot,rate:p.roleCrit*100,mode,event:1};
   const canFire=p.ifrit>=0||p.sealed>=0&&p.area;
   const defaultFire=canFire&&p.critical>0?burn(fire):null;
   const tickFactor=p.burnCrit?1+clamp(p.roleCrit)*(p.mult+model.critOverflow(p.roleCrit,mode===1)-1):1;
   const stompFactor=p.stomp<0?0:factors[p.stomp][0]*(1+Math.max(0,p.hp)/100*factors[p.stomp][1])*(mode?.5:1);
   const pharaoh=p.pharaoh>=0?curses[p.pharaohHero&&!limited(p.mode)?1:0][p.pharaoh]:0;
   const flee=Math.max(0,Math.min(.5,(p.flee||0)/100));
   const gemini=p.gemini>=0?Math.min(.6,copiesByTier[p.gemini]*(1+flee*.8*(mode===1?.5:1))):0;
   if(!Number.isFinite(pharaoh+gemini))return null;
   const armor=Math.max(0,p.armor??0);
   const rock=p.duneyrr>=0?rockDamage[p.duneyrr]*(1+Math.min(.3,armor*.01))*(mode?.5:1):0;
   // Other special mechanisms compete for a changing secondary budget.
   // Do not sum an uncapped second proc when the budget is unknown.
   const wootan=p.wootan>=0&&p.region&&!mode&&!p.sharedCap?
     3*(1+Math.min(1.2,armor/100)*3.662681930337736*wootanLevels[p.wootan]**2):0;
   const red=p.packet>=0,packetPeriod=p.dragon?15000:20000;
   if(!Number.isFinite(rock+wootan)||red&&!packetHit[p.packet])return null;
   const sources={direct:0,staff:0,burn:0,pillar:0,stomp:0,pharaoh:0,gemini:0,wootan:0,packet:0};
   const events={casts:0,repeat:0,hits:0,crits:0,staffHits:0,staffCrits:0,staffRepeats:0,pillars:0,stomps:0,explosions:0,shadows:0,copies:0,
     rocks:0,wootan:0,packets:0,packetHits:0};
   const bins=Array.from({length:12},()=>({...sources})),samples=[];
   let unpaid=0,unspent=0,lastFive=0,peaks=0,rockPreview=0;
   const fixed=!red&&[p.crit,p.castChance,staffCrit,staffRepeat].every(n=>n===0||n===1);
   if(fixed)trials=1;
   for(let n=0;n<trials;n++){
     const repeat=generator((n+1)*2654435761),critical=generator((n+1)*2246822519+123);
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
     const hits=[];
     for(let i=0;i*p.cycle*1000<end;i++){
       const first=Math.round((i*p.cycle+p.cast)*1000)+delay;
       if(first>=end)break;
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
     let peak=0,sample=0,remaining=0,ticks=0,nextTick=Infinity,nextPillar=0,bank=0,bankStart=0,average=0,hitsDone=0,last=-Infinity;
     let curse=0,expires=0,sync=0,nextShadow=0,until=0;
     function add(key,damage,ms){
       sources[key]+=damage;sample+=damage;
       if(ms>=end-5000&&ms<=end)lastFive+=damage;
       peak=Math.max(peak,damage);
       bins[Math.min(11,Math.floor(ms*12/end))][key]+=damage;
     }
     function settle(ms){
       while(ticks&&nextTick<=ms){
         const tick=remaining/ticks;
         remaining-=tick;ticks--;add('burn',tick*tickFactor,nextTick);nextTick+=500;
       }
     }
     // Merge sorted streams without changing skill RNG. For a millisecond
     // tie process the skill first and still count both impacts.
     for(let i=0,j=0;i<hits.length||j<impacts.length;){
       const rod=i===hits.length||impacts[j]<hits[i];
       const ms=rod?impacts[j++]:hits[i++];
       settle(ms);
       const crit=rod?rodCrit()<staffCrit:critical()<p.crit;
       const base=rod?(crit?staff.critical:staff.damage):
         (crit?p.critical:p.normal)*(p.mark&&ms-last<4000?1+p.mark/100:1);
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
         if(ms<bonusUntil)damage*=1+packetBuff[p.packet];
         if(charged){
           damage*=1+(packetHit[p.packet]-1)*(mode?.5:1);
           charged=false;events.packetHits++;
         }
       }
       if(damage<=0)continue;
       if(rod){events.staffHits++;add('staff',base,ms)}
       else{last=ms;events.hits++;add('direct',base,ms)}
       if(damage>base){add('packet',damage-base,ms);peak=Math.max(peak,damage)}
       // Count only a real direct hit on the selected living enemy. Independent
       // card hits enter the tally, never the hit loop or its other counters.
       if(pharaoh){
         if(ms>=expires)curse=0;
         expires=ms+6000;
         if(++curse===5){
           curse=0;events.explosions++;
           add('pharaoh',Math.max(1,Math.round(damage*pharaoh)),ms);
         }
       }
       if(gemini){
         if(++sync>=10&&ms>=nextShadow){
           sync=0;nextShadow=ms+5000;until=ms+3000;events.shadows++;
         }
         if(ms<until){events.copies++;add('gemini',Math.max(1,Math.round(damage*gemini)),ms)}
       }
       if(stompFactor||rock||wootan){
         average=hitsDone?.97*average+.03*damage:damage;
         hitsDone++;
         if(rock&&hitsDone>1&&hitsDone%10===1){
           // Activation is server-controlled. Never send this preview through add().
           events.rocks++;rockPreview+=Math.max(1,Math.round(average*rock));
         }
         if(wootan&&hitsDone%10===0){
           events.wootan++;add('wootan',Math.max(1,Math.round(average*wootan)),ms);
         }
         if(stompFactor&&hitsDone%8===0){
           events.stomps++;add('stomp',Math.max(1,Math.round(average*stompFactor)),ms);
         }
       }
       if(!crit)continue;
       if(rod)events.staffCrits++;else events.crits++;
       if(!canFire||rod&&p.ifrit<0)continue;
       const area=!rod&&p.area;
       const ready=area&&p.sealed>=0&&ms>=nextPillar;
       if(ms-bankStart>2000)bank=0;
       const result=!defaultFire||ready&&(bank||damage!==p.critical)?burn({...fire,damage,bank}):defaultFire;
       const soul=defaultFire?defaultFire.soul*damage/p.critical:result.soul;
       const added=soul+(ready?result.fire:0);
       if(ready){
         add('pillar',result.pillar,ms);events.pillars++;
         nextPillar=ms+300;bank=0;
       }else if(p.sealed>=0&&area&&mode!==2){
         if(!bank)bankStart=ms;
         bank+=damage;
       }
       if(added>0){
         if(!ticks)nextTick=ms+500;
         remaining+=added;ticks=20;
       }
     }
     if(red)events.packets+=Math.floor((end-1)/packetPeriod);
     settle(end);unpaid+=remaining*tickFactor;
     unspent+=end-bankStart<=2000?bank:0;
     samples.push(sample);peaks+=peak;
   }
   for(const group of [sources,events,...bins])for(const k of Object.keys(group))group[k]/=trials;
   const damage=Object.values(sources).reduce((a,b)=>a+b,0);
   samples.sort((a,b)=>a-b);
   return {seconds,trials,sources,events,bins,damage,dps:damage/seconds,rockPreview:rockPreview/trials,lastFiveDps:lastFive/trials/5,peakHit:peaks/trials,unpaid:unpaid/trials,unspent:unspent/trials,
     low:samples[Math.floor(.1*trials)],high:samples[Math.ceil(.9*trials)-1]};
 }
 return {effects,deck,inputs,simulate,equipmentHP,equipmentArmor,timing,hpTradeoff,hpToMatch};
})();
if(typeof module==='object'&&module.exports)module.exports=HansBattle;
