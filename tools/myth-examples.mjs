import HansBattle from '../site/combat.js';
// The first difficulty with the final printed effect is a target for that
// effect only. Do not infer an individual drop rate, price or time to obtain.
export function renderRaidGuide(atlas){
  const escape=atlas.esc;
  const cards=atlas.roster.cards.filter(c=>c.raidStage);
  const plans={
    4143:['每秒回復最大 HP',/每秒回復 ([\d.]+%)/,'低血量時保命。還缺血量或護甲才繼續升。'],
    4145:['下一技冷卻減少',/冷卻減少 ([\d.]+%)/,'每 8 秒一次。普通減少 50%，追求更短冷卻可升到地獄 IV。'],
    4456:['高血量增傷',/、傷害 \+([\d.]+%)/,'血量能維持在 80% 以上才值得追，剛好 80% 不觸發。',['高血量減傷',/受到的傷害 -([\d.]+%)/]],
    4534:['反擊傷害',/單次傷害 ([\d.]+ 倍)/,'經常受擊才值得追反擊傷害。',['反擊機率',/被擊中時 ([\d.]+%)/]],
    4601:['每層增傷',/每層受到的傷害 \+([\d.]+%)/,'能持續命中頭目或不死系時，優先補足刻印。'],
    4980:['普攻觸發率',/普通攻擊命中時 ([\d.]+%)/,'高頻普攻較適合，每秒最多一次。',['追加技能傷害',/（([\d.]+%) 傷害/]],
    4983:['閃避回復',/成功閃避時回復 ([\d.]+%)/,'閃避穩定再投資，每秒最多回復一次。'],
    4985:['頭目傷害',/的頭目傷害 ×([\d.]+)/,'僅在敵人血量低於 15% 時生效。頭目與非頭目的特殊倍率都在地獄 IV 達到本表最高值。',['非頭目傷害',/非頭目敵人傷害 ×([\d.]+)/]]
  };
  const utility={
    4533:'兼顧跑速與閃避，重視跑速時優先。',4603:'經常扛傷時補盾牌減傷。',4981:'飾品缺常駐增傷時可用。',
    4982:'同時提高固定回復量及最大 HP 百分比。',4984:'同時提高穿透及傷害，先看原有穿透。',
    4986:'盔甲需要最大 HP 與減傷時優先。',4987:'鞋子同時需要跑速和閃避時可用。'
  };
  const bosses=[],others=[];
  let example='';
  for(const c of cards){
    const rows=atlas.gs.raidProgress(c);
    const last=rows.at(-1);
    const complete=rows.length===atlas.raidLevels.length&&rows.every((r,i)=>r.grade===atlas.raidLevels[i].grade);
    const hasEffect=rows.some(r=>r.effect);
    const route=atlas.sources.get(c.id).find(s=>s.id===c.raidStage);
    const plan=plans[c.id];
    const choice=hasEffect?bosses:others;
    const metric=([name,pattern])=>{
      const values=rows.map(r=>r.effect.match(pattern)?.[1]);
      if(values.some(x=>!x))return null;
      const index=values.findIndex((v,i)=>values.slice(i).every(x=>x===v));
      const value=values[index]+(c.id===4985?' 倍':'');
      const result=name+' '+value;
      return {row:rows[index],result,values};
    };
    const primary=complete&&hasEffect&&plan&&metric(plan);
    const secondary=primary&&plan[3]&&metric(plan[3]);
    const target=primary?.row||last;
    const render=m=>'<b>'+escape(m.row.label)+'</b> '+escape(m.result);
    let result='效果與建議待確認。';
    if(primary&&(!plan[3]||secondary)){
      const limit=c.notes.includes('不適用傭兵。')?'不適用傭兵。':'';
      result=render(primary)+(secondary?'<br>'+render(secondary):'')+'<p>'+escape(plan[2]+limit)+'</p>';
      if(c.id===4143){
        const sample=rows.flatMap((r,i)=>i&&primary.values[i]===primary.values[i-1]?[]:
          [escape(r.label)+' '+escape(primary.values[i])]).join('、');
        example='<p class="raid-example"><strong>範例</strong> '+escape(c.name)+'觸發後，每秒回復的最大 HP 比例為'+sample+
          '。只想提高回復量，刷到 <b>'+escape(primary.row.label)+'</b> 即可。</p>';
      }
    }else if(complete&&!hasEffect&&utility[c.id]){
      result='<b>普通</b> '+escape(rows[0].stats)+'<br><b>'+escape(last.label)+'</b> '+escape(last.stats)+'<p>'+escape(utility[c.id])+'</p>';
    }
    const title=escape(c.name.replace(/卡片$/,''));
    const link='./atlas.html#cards/'+c.id+(target?'?grade='+encodeURIComponent(target.grade):'');
    choice.push('<li data-raid-card="'+c.id+'"><a href="'+link+'">'+title+' ↗</a>'+
      '<small>'+escape(c.slot)+' · '+escape(route?.name)+'</small><div>'+result+'</div></li>');
  }
  return '<!-- raid-guide -->\n   <div class="raid-cp" id="myth-raid-cards">'+
    '<h3>遠征副本卡刷到哪一階最划算？</h3>'+
    '<p>事實 · 卡面「已達上限」指該階的指定數值。例如別西卜普通已達 50%，升階後仍可提高。V0.36.0 玩家卡的 8 種特殊能力，地獄 IV 和 V 讀取同一組數值。地獄 V 的基礎素質仍提高，GS 另行推估。公告約 1.25 倍是與無際六周目比較，不再加乘。傭兵沿用舊值。</p><p>推薦 · 鎖定特效先刷地獄 IV，追求面板再換 V。只列各能力首度達到地獄 V 數值的難度。</p>'+example+
    '<h4>特殊能力優先 · '+bosses.length+' 張</h4><ul>'+bosses.join('')+'</ul>'+
    '<h4>卡面未列特殊能力 · '+others.length+' 張</h4>'+
    '<p>先用能穩定通關的難度補部位。以下列出普通與地獄 V 的差距，點卡名可看中間各階。</p>'+
    '<ul>'+others.join('')+'</ul>'+
    '<p>CP 值依需求與難度取捨。個人掉率、每場耗時及交易價格待確認，無法判定每小時收益。</p></div>\n   <!-- /raid-guide -->';
}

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
        first,second,total,dps:total/s.before,
        // Pass individual hits to the combat model. It rolls crits and applies
        // the mark after the opening hit, before updating the stomp average.
        combat:{skill:data.adoramus.id,count:s.count,cast:s.cast,cycle:s.before+s.cast,
          normal:adBase*s.basePerHit*s.odds.normal,critical:adBase*s.basePerHit*s.odds.critical,
          castChance:twice,crit:s.odds.rate,mark:marked?15:0}};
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
  // Identical crit samples in each comparison. A staff hit supplies its own
  // final damage and only joins the timeline when explicitly requested.
  function bossDps(line,tier,{staff,hp=data.cardHP[tier]}={}){
    const result=HansBattle.simulate({...line.combat,mode:'normal',seconds:180,stomp:tier,
      hp,staff,ifrit:-1,sealed:-1,dot:0},data,model,512);
    if(!result||!result.events.stomps)throw Error('讚頌與猛瑪的命中資料待確認');
    const {events,sources,seconds}=result;
    return {...result,perStomp:sources.stomp/events.stomps,directDps:sources.direct/seconds,
      stompDps:sources.stomp/seconds,staffDps:sources.staff/seconds};
  }
  // This example starts with no stored hits or mark. The common 1,000 base
  // already includes the passive damage bonus, but not the stomp itself.
  function branchStomps(line,tier){
    if(line.twice!==1)throw Error('兩條讚頌路線均須保證兩輪');
    const first=stomp({casts:0,actual:line.hits,prior:0});
    const second=stomp({casts:0,actual:line.hits,prior:first.carry});
    const ten=stomp({casts:0,actual:line.hits*10,prior:0});
    return {first,second,ten,...bossDps(line,tier)};
  }
  function staffComparison(tier){
    const hp=data.cardHP[tier],params={stomp:tier,hp};
    const compare=(a,b)=>{
      const gain=HansBattle.hpTradeoff(params,a,10);
      // The common HP factor changes only the stomps. Find the first whole
      // total HP percentage above parity with the right build held fixed.
      const pass=target=>Math.floor(hp+HansBattle.hpToMatch(params,a,target))+1;
      return {a,b,gain,rightGain:HansBattle.hpTradeoff(params,b,10),
        passStomp:pass(a.dps-a.stompDps+b.stompDps),passTotal:pass(b.dps)};
    };
    const {left}=adoramus({adRepeat:0}),{right}=adoramus({adRepeat:100});
    const withStaff=first=>{
      const staff={damage:100,interval:850/1.1,first};
      return compare(bossDps(left,tier,{staff}),bossDps(right,tier,{staff}));
    };
    const early=withStaff(100);
    const full=compare(early.a,bossDps(right,tier,{staff:{damage:100,interval:850/1.1,first:100,repeat:1}}));
    return {base:compare(branchStomps(left,tier),branchStomps(right,tier)),early,late:withStaff(500),full};
  }
  // Ordered positive direct damage only. Start with the first real hit, keep
  // the running average across triggers, and round only the damage of a stomp.
  function stompSequence(hits,tier){
    const procs=[];
    let average=0,count=0,direct=0;
    for(const last of hits){
      if(!(last>0))continue;
      const hit=mammoth({avg:count?average:last,last,hp:0,tier});
      average=hit.average;
      direct+=last;
      if(++count%8===0)procs.push(hit.normal);
    }
    const damage=procs.reduce((sum,hit)=>sum+hit,0);
    return {count,procs,direct,damage,total:direct+damage};
  }
  // HANS #4354, ordinary PvE, one card and no set overclock. Use integer
  // milliseconds: the activating hit counts, the exact expiry time does not.
  function gemini(events,{tier,flee=0}){
    const copy=data.gemini.effect[1][tier]/100;
    const rate=Math.min(.6,copy*(1+Math.min(.5,Math.max(0,flee/100))*.8));
    let next=0,until=0,bank=0,windows=0,hits=0,copied=0,damage=0;
    for(const {ms,kind,hit,lethal} of events){
      const dodge=kind==='dodge';
      if(!dodge){
        if(kind!=='direct'||!(hit>0))continue;
        hits++;bank++;
      }
      if(ms>=next&&(dodge||bank>=10)){
        if(!dodge)bank=0;
        next=ms+5000;until=ms+3000;windows++;
      }
      if(dodge||lethal||ms>=until)continue;
      damage+=Math.max(1,Math.round(hit*rate));copied++;
    }
    return {hits,copied,damage,windows,rate,bank};
  }
  return {burn,skill,adoramus,mammoth,stomp,bossDps,staffComparison,branchStomps,stompSequence,gemini,overflow,kiel,factors};
}

// Render verified scenarios at build time. The reading page ships no calculator or data tables.
export function fillExamples(html,guide,model){
  const {burn,skill,adoramus,mammoth,staffComparison,stompSequence,gemini,overflow,kiel,factors}=createMyths(guide,model);
  const baseline=guide.tiers.indexOf('改⁵');
  if(baseline!==5)throw Error('迷思基準卡等需要核對');
  const fire={damage:10000,ifrit:baseline,sealed:baseline,event:1,rate:100};
  const pair=burn(fire),world=burn({...fire,mode:2}),cool=burn({...fire,event:2});
  const sealedOnly=burn({...fire,ifrit:-1}),stronger=burn({...fire,damage:11000});
  const dotGain=burn({...fire,dot:10}).added-pair.added;
  const mainGain=1000+stronger.added-pair.added+stronger.pillar-pair.pillar;
  const bolt=skill({matk:150,bonus:20,global:10,shots:5,crit:160,element:1});
  const normal={skillId:'jupitel_thunder',base:10000,crit:100,critical:160,repeat:100,pierce:75,
    castHaste:0,dex:100,kd:1,kp:1,kc:.4,cap:0,ov:1};
  const full={...normal,crit:110,repeat:110,pierce:80,castHaste:25};
  const kill={tier:baseline,restricted:0,minor:0,big:1,jobLeft:10,cardLeft:5};
  const fmt=n=>{
    if(!Number.isFinite(n))throw Error('範例數值待確認');
    return n.toLocaleString('zh-TW',{maximumFractionDigits:2});
  };
  // Compare opposite upgrades from a common starting pair. Keep actual crit
  // damage constant so card stats already in that hit are not applied twice.
  function outcome(ifrit,sealed){
    const r=burn({...fire,ifrit,sealed});
    // The source percentages have two decimals. Remove binary rounding
    // noise before formatting half cents (e.g. 418512.205).
    const clean=n=>Number(n.toFixed(7));
    return {burn:clean(r.added),pillar:r.pillar,total:clean(r.added+r.pillar)};
  }
  function mixed(high,low){
    const hi=guide.tiers.indexOf(high),lo=guide.tiers.indexOf(low);
    if(lo<0||hi<=lo)throw Error('焰王卡等待確認');
    const base=outcome(lo,lo),a=outcome(hi,lo),b=outcome(lo,hi);
    const row=(left,right,r)=>'<tr><th scope="row">'+left.replace('改⁵+','+')+'／'+right.replace('改⁵+','+')+'</th>'+
      '<td>'+fmt(r.burn)+'</td><td>'+fmt(r.pillar)+'</td><td>'+fmt(r.total)+'</td></tr>';
    const lead=100*(b.total/a.total-1),cost=(b.total-base.total)/(a.total-base.total);
    if(lead<=0||cost<=1)throw Error('焰王的高階卡推薦需重新核對');
    return '<div class="myth-pair"><table class="myth-compare" aria-label="'+high+' 與 '+low+' 的焰王配卡">'+
      '<thead><tr><th scope="col">火／封火</th><th scope="col">新增燃燒</th><th scope="col">火柱直傷</th><th scope="col">追加合計</th></tr></thead>'+
      '<tbody>'+row(low,low,base)+row(high,low,a)+row(low,high,b)+'</tbody></table>'+
      '<p>由兩張'+low+'起步。先升封火的追加合計比先升火高 <b>'+fmt(lead)+'%</b>。封火升級費用低於火的 <b>'+fmt(cost)+' 倍</b>時，先升封火較划算。</p></div>';
  }
  const tierPairs=[['改⁵+1','改⁵'],['改⁵+2','改⁵+1']];
  // Both reading directions use the same 36 precomputed examples. Never
  // reconstruct damage or a percentage from the rounded display strings.
  const ranks=guide.tiers.slice(baseline);
  if(ranks.join('|')!=='改⁵|改⁵+1|改⁵+2|改⁵+3|改⁵+4|改⁵+5')throw Error('請重新核對雙伊夫卡等');
  const pairs=ranks.map((_,i)=>ranks.map((_,j)=>outcome(baseline+i,baseline+j)));
  // One comparison for the triggering soul alone, another including a ready
  // pillar. A weaker set coefficient can lose the first but win the second.
  const soloFire=ranks.map((_,i)=>outcome(baseline+i,-1));
  const pureSoul=sealed=>burn({...fire,ifrit:baseline+2,sealed,event:0});
  const only=pureSoul(-1),weak=pureSoul(baseline),up=pureSoul(baseline+1);
  const floor=ranks.map((_,i)=>guide.pairFlame.slice(baseline).findIndex(rate=>rate>=guide.flame[baseline+i]));
  if(floor.join(',')!=='0,0,1,2,2,3'||!(weak.soul<only.soul&&up.soul>only.soul&&
      pairs[2][0].burn<soloFire[2].burn&&pairs[2][0].total>soloFire[2].total&&pairs[3][0].total<soloFire[3].total))
    throw Error('請重新核對焰王的點燃門檻與單卡比較');
  function rankTable(fixed,level){
    const fireFixed=fixed==='fire';
    const values=fireFixed?pairs[level]:pairs.map(row=>row[level]);
    const title=fireFixed?'伊夫':'封印伊夫',variable=fireFixed?'封印伊夫':'伊夫';
    const rows=values.map((v,k)=>{
      const prev=values[k-1]?.total;
      const diff=k?'<b>+'+fmt(Number((v.total-prev).toFixed(7)))+'</b><small>+'+fmt(100*(v.total/prev-1))+'%</small>':'基準';
      return '<tr><th scope="row">'+ranks[k]+'</th><td>'+fmt(v.burn)+'</td><td>'+fmt(v.pillar)+'</td>'+
        '<td><b>'+fmt(v.total)+'</b></td><td>'+diff+'</td></tr>';
    });
    return '<table data-rank="'+fixed+'-'+level+'"'+(fireFixed&&!level?'':' hidden')+'>'+
      '<caption>固定'+title+' <b>'+ranks[level]+'</b>，比較'+variable+'各階'+
      (fireFixed?'。不插封火時，燃燒 '+fmt(soloFire[level].burn):'')+'</caption>'+
      '<thead><tr><th scope="col">'+variable+'</th><th scope="col">新增燃燒</th><th scope="col">火柱直傷</th>'+
      '<th scope="col">追加合計</th><th scope="col">比前階多</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
  }
  const comparisons=['fire','seal'].flatMap(side=>ranks.map((_,i)=>rankTable(side,i))).join('\n');
  const fee=[0,80,100]; // units of 10,000 Kafra points, V0.18.7 announcement
  const fuse=n=>n===0?{cards:1,cost:0}:(p=>({cards:3*p.cards,cost:3*p.cost+fee[n]}))(fuse(n-1));
  const fusion=[[0,0],[1,0],[1,1],[2,1]].map(([i,j])=>{
    const a=fuse(i),b=fuse(j);
    const tag=n=>n?'+'+n:'改⁵';
    return '<tr><th scope="row">'+tag(i)+'／'+tag(j)+'</th><td>'+a.cards+'</td><td>'+b.cards+'</td><td>'+
      (a.cost+b.cost?fmt(a.cost+b.cost)+' 萬':'0')+'</td></tr>';
  }).join('');
  for(const [id,body] of [['rank-table',comparisons],['pair-plus',tierPairs.map(args=>mixed(...args)).join('')],['fusion',fusion]]){
    const block=new RegExp('<!-- '+id+' -->[\\s\\S]*?<!-- /'+id+' -->');
    if(!block.test(html))throw Error('缺少焰王配卡比較 '+id);
    html=html.replace(block,()=>'<!-- '+id+' -->'+body+'<!-- /'+id+' -->');
  }
  const branch=adRepeat=>{
    const answer=adoramus({adRepeat});
    return answer.winner==='tie'?'相同':(answer.winner==='left'?'左線':'右線')+'領先 '+fmt(answer.lead)+'%';
  };
  // The two builds have different panel repeat rates. Apply the same baseline
  // damage, critical chance, haste and first-hit mark condition to each.
  const {left}=adoramus({adRepeat:0}),{right}=adoramus({adRepeat:100});
  const staff=staffComparison(baseline),{a:rain,b:radiant}=staff.base;
  // Reuse the table's full precision DPS. Only the stomp term scales with HP.
  const slot=/(<script type="application\/json" id="mammoth-curves">)[^<]*(<\/script>)/;
  if(!slot.test(html))throw Error('缺少猛瑪分支比較資料區');
  const curvePoint=x=>({stomp:x.stompDps,direct:x.directDps+x.staffDps,count:x.events.stomps});
  const scenes=Object.fromEntries(['full','base','early','late'].map(id=>{
    const {a,b}=staff[id];
    return [id,{left:curvePoint(a),right:curvePoint(b)}];
  }));
  const curves={hp:guide.cardHP[baseline],k:factors[baseline][1],seconds:rain.seconds,scenes};
  html=html.replace(slot,(_,open,close)=>open+JSON.stringify(curves)+close);
  const mainHits=Array(8).fill(10000);
  const solo=stompSequence(mainHits,baseline);
  const mixedHits=stompSequence(mainHits.flatMap(hit=>[hit,1000,1000]),baseline);
  const fieldFirst=stompSequence(mainHits.flatMap(hit=>[1000,hit,1000]),baseline);
  if(!(rain.events.stomps>radiant.events.stomps&&radiant.dps>rain.dps&&
      mixedHits.procs.every(hit=>hit<solo.procs[0])&&mixedHits.damage>solo.damage&&
      mixedHits.direct===fieldFirst.direct&&fieldFirst.total<solo.total))
    throw Error('猛瑪的分支與多段傷害推薦需重新核對');
  const whole=value=>fmt(Math.round(value));
  function staffExamples(){
    const {base,early,late,full}=staff;
    const rows=[early.a,late.a,early.b,late.b];
    if(!rows.every(x=>x.events.staffHits===233))throw Error('請重新核對法杖命中次數');
    for(const {a,b} of [early,late,full]){
      if(!(a.perStomp<rain.perStomp&&b.perStomp<radiant.perStomp&&a.dps>rain.dps&&b.dps>radiant.dps&&
           b.stompDps>a.stompDps&&b.directDps>a.directDps))throw Error('請重新核對法杖與猛瑪的配裝建議');
    }
    if(!(early.b.stompDps<radiant.stompDps&&late.b.stompDps>radiant.stompDps))
      throw Error('請重新核對法杖首擊時序');
    const values=(prefix,x)=>({
      [prefix+'Stomps']:whole(x.events.stomps),[prefix+'Avg']:whole(x.perStomp),
      [prefix+'StompDps']:whole(x.stompDps),[prefix+'Total']:whole(x.dps)
    });
    const thresholds=(prefix,x)=>({[prefix+'StompHp']:whole(x.passStomp),[prefix+'TotalHp']:whole(x.passTotal)});
    return {
      ...values('rainEarly',early.a),...values('radiantEarly',early.b),
      ...values('rainLate',late.a),...values('radiantLate',late.b),
      ...values('radiantFull',full.b),...thresholds('full',full),staffFullHits:whole(full.b.events.staffHits),
      ...thresholds('base',base),...thresholds('early',early),...thresholds('late',late),
      staffHits:whole(early.a.events.staffHits),staffDps:whole(early.a.staffDps),
      staffStompHpGain:fmt(early.gain.stompPct),staffLeftHpGain:fmt(early.gain.totalPct),
      staffRightHpGain:fmt(full.rightGain.totalPct),
      leftHpPerDps:fmt(10/full.gain.totalPct),rightHpPerDps:fmt(10/full.rightGain.totalPct)
    };
  }
  // Fix the actual direct hit so that wearing a companion card never changes
  // the numerator. Credit the eventual burn payout, including its tail.
  function twinExamples(){
    const tier=baseline,hit=10000;
    const hits=(count,ms)=>Array.from({length:count},(_,i)=>({ms:(i+1)*ms,kind:'direct',hit}));
    const stream=hits(600,100),direct=stream.length*hit;
    const twin=gemini(stream,{tier}),base=gemini(stream,{tier:0});
    const pillarless=burn({...fire,sealed:-1}).added*stream.length;
    const stomp=stompSequence(stream.map(x=>x.hit),tier);
    // The card text shows 4.97, the public combat table uses 4.9738.
    const pharaohFactor=4.9738;
    if(guide.pharaoh.effect[1][tier]!==Number(pharaohFactor.toFixed(2))||
       guide.gemini.effect[1][tier]!==36.55)throw Error('雙子星或法老王改⁵參數需要核對');
    const explosions=Math.floor(stream.length/5),curse=explosions*Math.round(hit*pharaohFactor);
    const gain=other=>fmt(100*twin.damage/(direct+other));
    const one=flee=>gemini(hits(10,100),{tier,flee}).damage;
    const burst=gemini(hits(12,100),{tier}),field=gemini(hits(16,500),{tier});
    if(!(curse>twin.damage&&stomp.damage>pillarless&&pillarless>0))throw Error('雙子星配卡建議需要重核');
    return {
      twinRate:fmt(twin.rate*100),twinArmor:fmt(guide.gemini.stats[1][tier]),twinReduction:fmt(guide.gemini.stats[2][tier]),
      twinWindows:fmt(twin.windows),twinCount:fmt(twin.copied),twinDamage:fmt(twin.damage),
      twinDirect:gain(0),twinProcHeavy:gain(direct*4),twinFire:gain(pillarless),twinStomp:gain(stomp.damage),twinCurse:gain(curse),
      twinStomps:fmt(stomp.procs.length),twinExplosions:fmt(explosions),twinCurseDamage:fmt(curse),
      twinLow:fmt(one(0)),twinMid:fmt(one(25)),twinHigh:fmt(one(50)),
      twinBurst:fmt(burst.copied),twinBurstDamage:fmt(burst.damage),
      twinField:fmt(field.copied),twinFieldDamage:fmt(field.damage),
      twinOriginal:fmt(100*base.damage/direct),twinUpgrade:fmt(100*(twin.damage-base.damage)/(direct+base.damage))
    };
  }
  function mixedValues(prefix,{procs,damage,total}){
    return {
      [prefix+'One']:fmt(procs[0]),[prefix+'Two']:fmt(procs[1]),[prefix+'Three']:fmt(procs[2]),
      [prefix+'Stomps']:fmt(damage),[prefix+'Average']:whole(damage/procs.length),[prefix+'Total']:fmt(total)
    };
  }
  function stompValues(prefix,line){
    const {events,first,second,ten}=line;
    return {
      [prefix+'First']:fmt(first.triggers),[prefix+'Second']:fmt(second.triggers),[prefix+'Ten']:fmt(ten.triggers),
      [prefix+'Casts']:fmt(events.casts),[prefix+'Hits']:fmt(events.hits),[prefix+'Stomps']:fmt(events.stomps),
      [prefix+'PerStomp']:whole(line.perStomp),[prefix+'Direct']:whole(line.directDps),
      [prefix+'StompDps']:whole(line.stompDps),[prefix+'Total']:whole(line.dps)
    };
  }
  const strike=input=>fmt(10000*model.elementHit(guide.elements,{id:'weapon_attack',element:'neutral'},input).multiplier);
  const trial={chapter:true,forge:'fire',forgeLevel:10};
  const boundless={region:true,forge:'water',defense:'fire',level:3};
  const spell={jobId:'mage',grip:'shield',forge:'water',forgeLevel:10};
  const boltHit=input=>fmt(10000*model.elementHit(guide.elements,{id:'firebolt',element:'fire'},{...spell,...input}).multiplier);
  const plusOne=guide.tiers.indexOf('改⁵+1'),plusTwo=guide.tiers.indexOf('改⁵+2');
  const current=outcome(plusOne,baseline).total;
  const raiseSeal=outcome(plusOne,plusOne).total-current;
  const raiseFire=outcome(plusTwo,baseline).total-current;
  if(!(raiseSeal>raiseFire&&raiseFire>0))throw Error('持有 +1 火時的升級推薦需重新核對');
  const results={
    soloRate:fmt(only.soulRate),sealRate:fmt(weak.soulRate),upRate:fmt(up.soulRate),
    soloPlusTwo:fmt(soloFire[2].burn),weakSoul:fmt(weak.soul),upSoul:fmt(up.soul),
    soulLoss:fmt(100*(1-weak.soul/only.soul)),
    weakFire:fmt(pairs[2][0].burn),weakTotal:fmt(pairs[2][0].total),
    upFire:fmt(pairs[2][1].burn),upTotal:fmt(pairs[2][1].total),
    weakThree:fmt(pairs[3][0].total),soloThree:fmt(soloFire[3].burn),
    ...twinExamples(),...staffExamples(),
    ...stompValues('rain',rain),...stompValues('radiant',radiant),
    stompLead:fmt(100*(radiant.dps/rain.dps-1)),rainCarry:fmt(rain.first.carry),stompHp:fmt(guide.cardHP[baseline]),
    soloStomp:fmt(solo.damage),soloTotal:fmt(solo.total),
    ...mixedValues('mixed',mixedHits),...mixedValues('field',fieldFirst),
    raiseSeal:fmt(raiseSeal),raiseFire:fmt(raiseFire),
    forgeTen:strike(trial),forgePair:strike({...trial,grip:'dual',offForge:'fire',offLevel:10}),
    forgeSpell:boltHit({chapter:true}),forgeRaid:boltHit({affinityOff:true}),
    forgeChoose:strike({...boundless,forgeLevel:10,converter:'fire'}),
    cappedNine:strike({...boundless,forgeLevel:9}),cappedTen:strike({...boundless,forgeLevel:10}),
    leftCd:fmt(left.cd),rightCd:fmt(right.cd),leftCast:fmt(left.total),rightCast:fmt(right.total),
    leftDps:fmt(left.dps),rightDps:fmt(right.dps),splitLead:fmt(100*(right.dps/left.dps-1)),
    threeNormal:fmt(bolt.hit*3),threeMixed:fmt(2*bolt.hit+bolt.critical),threeCrit:fmt(3*bolt.critical),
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
    stomp:fmt(mammoth({avg:10000,last:20000,hp:28,tier:baseline}).normal),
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
