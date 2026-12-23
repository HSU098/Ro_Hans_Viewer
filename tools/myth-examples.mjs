import HansBattle from '../site/combat.js';
// Build and regression tests only.
export default function createMyths(data,model){
  const {burn,mammoth,factors}=HansBattle.effects(data,model);
  function overflow(x){
    const skill=data.skills.find(s=>s.id===x.skillId);
    const a=model.chance(skill,x);
    const weights={d:a.d*x.kd,p:a.x*x.kp,c:a.c*x.kc};
    const sum=weights.d+weights.p+weights.c;
    const capped=x.cap>0&&sum>x.cap/100+1e-12;
    const normal=x.base*a.normal,critical=x.base*a.critical;
    const before=x.base*a.mult;
    return {skill,a,weights,sum,capped,normal,critical,before,gain:(a.critical/a.mult-1)*100};
  }
  // Per normal kill, normal kill cap per game second, elite/boss refund.
  // Card descriptions round these parameters, so retain four places here.
  const refunds=[
    [[.0568,.284,1.42],[.06,.3,1.5],[.0628,.314,1.57],[.0652,.326,1.63],[.0676,.338,1.69],
     [.0692,.346,1.73],[.1384,.5,3],[.2353,.5,3],[.3529,.5,3],[.4588,.5,3],[.5508,.5,3]],
    [[.1137,.5,2.8414],[.1201,.5,3],[.1257,.5,3],[.1305,.5,3],[.1353,.5,3],
     [.1385,.5,3],[.277,.5,3],[.4709,.5,3],[.7064,.5,3],[.9183,.5,3],[1.1025,.5,3]]
  ];
  function kiel({hero,tier,restricted,minor,big,jobLeft,cardLeft}){
    const [per,cap,elite]=refunds[restricted?0:hero][tier];
    const regular=Math.min(per*minor,cap);
    const refund=regular+big*elite;
    return {per,cap,elite,regular,refund,job:Math.max(0,jobLeft-refund),card:cardLeft};
  }
  function skill({matk,bonus,global,shots,crit,element}){
    const power=model.attackPower(matk,1);
    const hit=data.firebolt*power*(1+bonus/100)*(1+global/100)*element;
    const critical=hit*crit/100;
    return {power,hit,critical,all:hit*shots,allCritical:critical*shots};
  }
  // Each branch spends 12 points after learning the skill. Adoramus uses one
  // shared repeat roll. The repeat fires after 0.2 s without starting another CD.
  function adoramus({adBase=1000,adRepeat=7.5,adCrit=8,adCritical=190,adHaste=10,
    adBonus=0,adHits=0,adMark=1,adOv=0,adK=1,adCap=0}={}){
    const common={crit:adCrit,critical:adCritical,haste:adHaste,bonus:adBonus,
      shots:model.hits.adoramus+adHits,ov:!!adOv,kd:adOv?adK:1,cap:adOv?adCap:0};
    const rain={hits:2,cd:.18,echo:1},radiant={dmg:1.34,critical:.3,cd:.12};
    function branch(talent,repeat){
      const s=model.simulate(data.adoramus,{...common,repeat},talent);
      const {twice,hit,extra}=s.odds;
      const unit=adBase*s.basePerHit*hit;
      // Damage resolves before the mark is applied. If the first burst starts
      // unmarked, only that first hit is excluded, even when volleys overlap.
      const marked=talent===radiant&&adMark!==0;
      const second=unit*s.count*(marked?1.15:1);
      const first=second-(marked&&adMark===1?unit*.15:0);
      const total=first+twice*second;
      return {count:s.count,hits:s.count*(1+twice),twice,extra,cd:s.before,
        first,second,total,dps:total/s.before};
    }
    const left=branch(rain,adRepeat),right=branch(radiant,adRepeat);
    // On [0,100] the left side is constant, and only the right repeat can vary.
    // Above 100% overflow may change the result, so never extrapolate this line.
    const min=branch(radiant,0),target=branch(rain,0).dps;
    const cross=100*(target*min.cd-min.first)/min.second;
    const winner=Math.abs(left.dps-right.dps)<1e-10*Math.max(left.dps,right.dps)?'tie':
      left.dps>right.dps?'left':'right';
    const lead=(Math.max(left.dps,right.dps)/Math.min(left.dps,right.dps)-1)*100;
    return {left,right,cross,winner,lead};
  }
  function stomp({bursts,casts,targets,prior,actual}){
    const hits=casts===0?actual:bursts*casts*targets;
    const carry=(prior+hits)%8;
    return {hits,triggers:Math.floor((prior+hits)/8),carry,next:8-carry};
  }
  return {burn,skill,adoramus,mammoth,stomp,overflow,kiel,factors};
}

// Render verified scenarios at build time. The reading page ships no calculator or data tables.
export function fillExamples(html,guide,model){
  const {burn,skill,adoramus,mammoth,overflow,kiel}=createMyths(guide,model);
  const fire={damage:10000,ifrit:0,sealed:0,event:1,rate:100};
  const pair=burn(fire),world=burn({...fire,mode:2}),cool=burn({...fire,event:2});
  const sealedOnly=burn({...fire,ifrit:-1}),stronger=burn({...fire,damage:11000});
  const dotGain=burn({...fire,dot:10}).added-pair.added;
  const mainGain=1000+stronger.added-pair.added+stronger.pillar-pair.pillar;
  const bolt=skill({matk:150,bonus:20,global:10,shots:5,crit:160,element:1});
  const normal={skillId:'jupitel_thunder',base:10000,crit:100,critical:160,repeat:100,pierce:75,
    castHaste:0,dex:100,kd:1,kp:1,kc:.4,cap:0,ov:1};
  const full={...normal,crit:110,repeat:110,pierce:80,castHaste:25};
  const kill={tier:0,restricted:0,minor:0,big:1,jobLeft:10,cardLeft:5};
  const fmt=n=>{
    if(!Number.isFinite(n))throw Error('範例數值待確認');
    return n.toLocaleString('zh-TW',{maximumFractionDigits:2});
  };
  const branch=adRepeat=>{
    const answer=adoramus({adRepeat});
    return answer.winner==='tie'?'相同':(answer.winner==='left'?'左線':'右線')+'領先 '+fmt(answer.lead)+'%';
  };
  const results={
    cross:fmt(adoramus().cross),noMark:fmt(adoramus({adMark:0}).cross),marked:fmt(adoramus({adMark:2}).cross),
    sealedPillar:fmt(sealedOnly.pillar),sealedTotal:fmt(sealedOnly.added+sealedOnly.pillar),
    pairTotal:fmt(pair.added+pair.pillar),mainGain:fmt(mainGain),priceLimit:fmt(mainGain/dotGain),
    fullBoost:fmt(stronger.added-pair.added),pillarBoost:fmt(stronger.pillar-pair.pillar),dotBoost:fmt(dotGain),
    setGain:fmt((pair.added/burn({...fire,sealed:-1}).added-1)*100),
    alone:fmt(burn({...fire,sealed:-1}).added),sealed:fmt(burn({...fire,ifrit:-1}).added),
    burn:fmt(pair.added),pillar:fmt(pair.pillar),cool:fmt(cool.added),
    world:fmt(world.added),worldPillar:fmt(world.pillar),
    low:branch(7.5),mid:branch(50),high:branch(100),
    hit:fmt(bolt.hit),crit:fmt(bolt.critical),all:fmt(bolt.all),allCrit:fmt(bolt.allCritical),
    stomp:fmt(mammoth({avg:10000,last:20000,hp:28,tier:0}).normal),
    overCrit:fmt(overflow({...normal,crit:110}).critical),
    overDouble:fmt(overflow({...normal,repeat:110}).critical),
    overPierce:fmt(overflow({...normal,pierce:80}).critical),
    overCast:fmt(overflow({...normal,castHaste:25}).critical),
    together:fmt(overflow(full).critical),pvp:fmt(overflow({...full,pvp:1}).critical),
    off:fmt(overflow({...full,ov:0}).critical),
    job:fmt(kiel({...kill,hero:0}).job),hero:fmt(kiel({...kill,hero:1}).job)
  };
  const remaining=new Set(Object.keys(results));
  const page=html.replace(/(<b data-example="(\w+)">)[^<]*<\/b>/g,(_,open,key)=>{
    if(!Object.hasOwn(results,key))throw Error('找不到範例 '+key);
    remaining.delete(key);
    return open+results[key]+'</b>';
  });
  if(remaining.size)throw Error('缺少範例 '+[...remaining].join(', '));
  return page;
}
