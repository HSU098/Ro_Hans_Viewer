'use strict';
const HansBattle=(()=>{
 function effects(data,model){
  // Raw card coefficients for 4462. The game displays only two decimals.
  // The raid entry between 改⁵ and 改⁵+1 is not a playable tier of this card.
  const factors=[
    [3.266,.8165],[3.45,.8625],[3.611,.9028],[3.749,.9373],[3.887,.9718],[3.979,.9948],
    [7.958,1.9896],[13.5286,3.3823],[20.2929,5.0735],[26.3808,6.5955],[31.6728,7.9186]
  ];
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
 function deck(applied,rules){
   const out={ifrit:-1,sealed:-1,stomp:-1,dot:0,hp:0,burnCrit:false,duplicates:[],pending:[]};
   for(const {card,index,copies,factor=1} of applied){
     const id=card.id;
     if([4430,4487,4462,4276].includes(id)&&copies>1)out.duplicates.push(card.name);
     if(id===4430)out.ifrit=index;
     if(id===4487)out.sealed=index;
     if(id===4462)out.stomp=index;
     if(id===4276)out.burnCrit=true;
     if(rules.pending.includes(id))out.pending.push(card.name);
     out.hp+=(rules.hp[id]?.[index]||0)*copies*factor;
     out.dot+=(rules.dot[id]?.[index]||0)*copies*factor;
   }
   return out;
 }
 function equipmentHP(setup,defense,frontier,mode){
   let total=0;
   for(const entry of setup?.parts?.entries||[]){
     if(!entry.reason)total+=defense.stats(entry.item,entry,frontier,mode).stats.hpPct||0;
   }
   for(const set of setup?.parts?.sets||[]){
     for(const tier of set.tiers)if(tier.active)total+=Number(tier.effect.match(/最大 HP \+([\d.]+)%/u)?.[1]||0);
   }
   for(const set of setup?.set?.rows||[])total+=set.hpPct||0;
   return total;
 }
 function inputs(s,rules,mode,settings={}){
   const {item,x,long}=s;
   if(!x||!long||!item.t.learned)return null;
   const v=item.result,o=v.odds;
   const cards=deck(item.setup?.plan.applied||[],rules);
   const roleCrit=Math.max(0,o.rate-(item.t.localCrit||0));
   return {...cards,mode,area:item.s.area,skill:item.s.id,field:item.s.id==='signum_crucis',count:x.count,
     cd:v.before,cast:v.cast,cycle:long.cycle,castChance:clamp(o.twice),crit:clamp(o.rate),roleCrit,
     mult:Math.max(0,o.mult-(item.t.localCritical||0)),normal:x.normalHit,critical:x.criticalHit,
     dot:cards.dot+(settings.dot||0),hp:cards.hp+(settings.hp||0)+(settings.gearHP||0),gearHP:settings.gearHP||0,
     burnCrit:cards.burnCrit||!!settings.burnCrit,
     mark:item.s.id==='adoramus'?settings.mark||0:0,delay:settings.delay||0,interval:settings.interval||0,
     seconds:settings.seconds||60};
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
   const interval=volley?250:p.field?1000:p.interval,delay=volley?350:p.field?1000:p.delay;
   const fire={damage:p.critical,ifrit:p.ifrit,sealed:p.sealed,dot:p.dot,rate:p.roleCrit*100,mode,event:1};
   const canFire=p.ifrit>=0||p.sealed>=0&&p.area;
   const defaultFire=canFire?burn(fire):null;
   const tickFactor=p.burnCrit?1+clamp(p.roleCrit)*(p.mult+model.critOverflow(p.roleCrit,mode===1)-1):1;
   const stompFactor=p.stomp<0?0:factors[p.stomp][0]*(1+Math.max(0,p.hp)/100*factors[p.stomp][1])*(mode?.5:1);
   const sources={direct:0,burn:0,pillar:0,stomp:0},events={casts:0,repeat:0,hits:0,crits:0,pillars:0,stomps:0};
   const bins=Array.from({length:12},()=>({...sources})),samples=[];
   let unpaid=0,unspent=0;
   const fixed=[0,1].includes(p.crit)&&[0,1].includes(p.castChance);
   if(fixed)trials=1;
   for(let n=0;n<trials;n++){
     const repeat=generator((n+1)*2654435761),critical=generator((n+1)*2246822519+123);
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
     let sample=0,remaining=0,ticks=0,nextTick=Infinity,nextPillar=0,bank=0,bankStart=0,average=0,hitsDone=0,last=-Infinity;
     function add(key,damage,ms){
       sources[key]+=damage;sample+=damage;
       bins[Math.min(11,Math.floor(ms*12/end))][key]+=damage;
     }
     function settle(ms){
       while(ticks&&nextTick<=ms){
         const tick=remaining/ticks;
         remaining-=tick;ticks--;add('burn',tick*tickFactor,nextTick);nextTick+=500;
       }
     }
     for(const ms of hits){
       settle(ms);
       const crit=critical()<p.crit;
       const damage=(crit?p.critical:p.normal)*(p.mark&&ms-last<4000?1+p.mark/100:1);
       if(damage<=0)continue;
       last=ms;events.hits++;add('direct',damage,ms);
       if(stompFactor){
         average=hitsDone?.97*average+.03*damage:damage;
         if(++hitsDone%8===0){
           events.stomps++;add('stomp',Math.max(1,Math.round(average*stompFactor)),ms);
         }
       }
       if(!crit)continue;
       events.crits++;
       if(!canFire)continue;
       const ready=p.area&&p.sealed>=0&&ms>=nextPillar;
       if(ms-bankStart>2000)bank=0;
       const result=ready&&(bank||damage!==p.critical)?burn({...fire,damage,bank}):defaultFire;
       const soul=defaultFire.soul*damage/p.critical;
       const added=soul+(ready?result.fire:0);
       if(ready){
         add('pillar',result.pillar,ms);events.pillars++;
         nextPillar=ms+300;bank=0;
       }else if(p.sealed>=0&&p.area&&mode!==2){
         if(!bank)bankStart=ms;
         bank+=damage;
       }
       if(added>0){
         if(!ticks)nextTick=ms+500;
         remaining+=added;ticks=20;
       }
     }
     settle(end);unpaid+=remaining*tickFactor;
     unspent+=end-bankStart<=2000?bank:0;
     samples.push(sample);
   }
   for(const group of [sources,events,...bins])for(const k of Object.keys(group))group[k]/=trials;
   const damage=Object.values(sources).reduce((a,b)=>a+b,0);
   samples.sort((a,b)=>a-b);
   return {seconds,trials,sources,events,bins,damage,dps:damage/seconds,unpaid:unpaid/trials,unspent:unspent/trials,
     low:samples[Math.floor(.1*trials)],high:samples[Math.ceil(.9*trials)-1]};
 }
 return {effects,deck,inputs,simulate,equipmentHP};
})();
if(typeof module==='object'&&module.exports)module.exports=HansBattle;
