// Build-time comparison only. Keep the published page static and derive the
// examples from the same character, card and encounter models as the planner.
import Planner from '../site/talents.js';
import Model from '../site/skill-model.js';
import Cards from '../site/loadout.js';
import Outfit from '../site/outfit.js';
import Projection from '../site/projection.js';
import Raid from '../site/raid.js';
import Battle from '../site/combat.js';
import Gear from '../site/gear-bonus.js';

const jobs={
  arch_bishop:{family:['acolyte','priest'],branches:[1,1],skills:['adoramus','judex']},
  royal_guard:{family:['swordsman','crusader'],branches:[0,1],skills:['cannon_spear','shield_press','earth_drive','genesis_ray']},
  warlock:{family:['mage','wizard'],branches:[2,0],skills:['comet','crimson_rock','tetra_vortex','jack_frost']},
  sorcerer:{family:['mage','sage'],branches:[2,2],skills:['psychic_wave','diamond_dust','varetyr_spear']},
  guillotine_cross:{family:['thief','assassin'],branches:[1,0],skills:['rolling_cutter','cross_impact']}
};
const chapter='c5_rift',raid='raid_r5',seconds=30;
// The first four slots are fixed per scenario. Vary the two other weapon
// sockets and the shield or the second headgear socket before ranking.
function cardsFor(stage){
  if(stage===raid){
    return [4462,4534].flatMap(shield=>[[4487,4276],[4487,4980],[4276,4980]]
      .map(extra=>[4601,4148,4985,...extra,shield,4430]));
  }
  return [4148,4354,4374].flatMap(head=>[[4991,4980],[4991,4121],[4121,4980]]
    .map(extra=>[4601,head,4985,...extra,4534,4145]));
}
const swaps=[[4699],[4706],[4706,4705],[4700],[4074],[4124],[4706,4706]];
const raidIds=[4143,4145,4456,4533,4534,4601,4603,4980,4981,4982,4983,4984,4985,4986,4987];
export function jobGuideDependencies(){
  return Object.fromEntries(Object.entries(jobs).map(([id,row])=>[id,{
    jobs:[...row.family,id],gear:[...new Set(gearIds(id).flat())],skills:[...row.skills],stages:[chapter,raid],
    cards:[...new Set([...cardsFor(raid),...cardsFor(chapter),raidIds,...swaps].flat())]
  }]));
}
const check=(x,message)=>{if(!x)throw Error('職業配裝需重新核對 · '+message);return x};
const panel={...Model.defaults,boss:true,stage:3,derive:false,dex:150,crit:40,critical:180,repeat:100,haste:30,atk:300,matk:300};
const skipFirst={
  acolyte:{decagi_area:2,lex_divina:2},
  swordsman:{two_hand:4},
  mage:{stone_curse:2},
  thief:{sand_area:2,blind:1}
};

// First-stage off-build skills are trimmed explicitly. For second and third
// stages pick one exclusive route per skill and keep the main finisher.
function planFor(p,trees,id,branch,main,route){
  const plan={...p.empty(id),branch},b=trees[id][branch];
  const mainNodes=[],secondary=[];
  for(const n of b.nodes){
    if(n.path){
      const side=n.skill===main?route:'b';
      if(!n.path.endsWith('.'+side))continue;
    }
    const arr=n.path&&n.skill!==main?secondary:mainNodes;
    arr.push(n);
  }
  let left=plan.budget;
  // Drop secondary non-essential ranks first, never the passive prerequisite.
  secondary.sort((a,b)=>Number(b.id.endsWith('f'))-Number(a.id.endsWith('f'))||a.row-b.row);
  for(const n of mainNodes.concat(secondary)){
    const v=Math.min(left,n.max-(skipFirst[id]?.[n.id]||0));
    if(v>0){plan.points[p.key(branch,n)]=v;left-=v}
  }
  const invalid=p.rules.validate(id,plan.points);
  check(!invalid&&!left,id+' '+b.name+' '+(invalid||'剩 '+left+' 點'));
  return plan;
}

function loadouts(world,stage){
  const data=Cards.extract(world,{all:true}),table=new Map(data.cards.map(card=>[card.id,card]));
  const picks=cardsFor(stage);
  return picks.map(ids=>{
    const entries=ids.map(id=>{
      const card=check(table.get(id),String(id));
      const difficulty=world.cards.find(c=>c.id===id).raidStage;
      const index=data.tiers[card.tier].indexOf(difficulty?'地獄Ⅳ':'改⁵');
      check(index>=0,card.name);
      return {card,index,copies:1,difficulty:!!difficulty,grade:data.tiers[card.tier][index]};
    });
    // Isolate the cards: a one-handed weapon, shield and the indicated socket
    // budget. No equipment ATK, enhancement, regional set or forge effects.
    const sockets={'頭飾（上）':2,'武器':3,'盾牌':1,'飾品1':1};
    const parts={stats:{},sets:[],entries:Object.entries(sockets).map(([slot,holes])=>({
      slot,holes,item:{slot:slot==='飾品1'?'飾品':slot}
    }))};
    const setup=Outfit.evaluate({isTwoHanded:()=>false},parts,entries,data.sets,{strict:true,enhance:true,boss:true});
    check(!setup.plan.extras.length&&setup.plan.applied.length===ids.length,'卡片孔數');
    return {entries,setup,inputs:Outfit.apply(panel,setup)};
  });
}

function evaluate({s,c,t,plans,branch,route,path,boost},deck,combat,stage,gearHP=0){
  const isRaid=stage===raid,baseJob=jobs[c.id].family[0];
  const phase=['swordsman','thief'].includes(baseJob)?'red':'blue';
  const lane=isRaid?Raid.factor(raid,phase,s.id,c.id):1;
  const opts={boss:true,raid:isRaid,lane,enemyId:isRaid?'faceworm_queen':'morocc_incarnation_true'};
  const stat={...deck.inputs,jobBoost:boost};
  const result=Model.simulate(s,stat,t);
  const item={s,c,t,baseJob,result,setup:deck.setup,stat};
  const x=Projection.singleCast(item,opts),long=Projection.predict(item,opts);
  check(x&&long&&result.odds.twice===1&&result.odds.rate>=1,s.id+' 命中');
  const input=Battle.inputs({item,x,long},combat,'normal',{seconds,...Battle.timing(s.id),mark:t.mark||0,gearHP});
  const run=check(Battle.lineup([input],combat,Model),s.id+' 時間軸');
  const i=run.horizons.indexOf(seconds),sources={...run.sources};
  for(const key of Object.keys(sources))sources[key]=0;
  for(const line of run.rows)sources[line.key==='ignite'?'burn':line.key]+=line.damage[i];
  const counts=run.triggers[i];
  const sample={seconds,trials:run.trials,damage:run.totals[i],dps:run.dps[i],sources,
    events:{hits:counts.direct,pillars:counts.pillar,explosions:counts.pharaoh,stomps:counts.stomp,copies:counts.gemini}};
  check(sample?.trials===1&&sample.dps>0,s.id+' 模擬');
  return {s,c,t,boost,plans,branch,route,path,stage,phase,deck,x,long,sample,run,opts,input,
    proc:sample.damage-sample.sources.direct-(sample.sources.bonus||0)-(sample.sources.bleed||0)};
}

export function compareJobGuides({world,skills:db,talents,combat}){
  const p=Planner(talents,db.jobs,db.version),decks=[chapter,raid].map(stage=>[stage,loadouts(world,stage)]);
  const out={};
  for(const [id,j] of Object.entries(jobs)){
    const c=db.jobs.find(job=>job.id===id);
    const parents=j.family.map((job,i)=>[job,planFor(p,talents,job,j.branches[i])]);
    const rows=[];
    for(const sid of j.skills){
      const s=check(db.skills.find(x=>x.id===sid&&x.job===id&&x.model),sid);
      const branch=talents[id].findIndex(b=>b.nodes.some(n=>n.skill===sid&&n.learn));
      const b=talents[id][branch];
      for(const route of ['a','b']){
        const path=check(b.paths[s.id+'.'+route],s.name);
        const plans=new Map([...parents,[id,planFor(p,talents,id,branch,sid,route)]]);
        const t=p.effects(plans,id,s);
        check(t.learned,s.id+' 技能');
        for(const [stage,picks] of decks){
          const boost=Model.jobBoost(db,id,s.id,{mode:stage===raid?'raid':'stage',boss:true});
          const meta={s,c,t,plans,branch,route,path,boost};
          for(const deck of picks)rows.push(evaluate(meta,deck,combat,stage));
        }
      }
    }
    out[id]=rows;
  }
  return out;
}

// Isolate threshold bonuses from item ATK, rolling quality, forge and unconfirmed
// T11 scaling. The baseline, all three previews and the shield swap use the
// same skill, target, timeline and seven punched core slots.
export function compareHellSets(row,{equipment,world,combat}){
  const {frontier}=equipment;
  const magic=row.s.stat==='魔法';
  const find=id=>check(frontier.hellSets.find(s=>s.id===id),id);
  const attack=find(magic?'hell_abyss':'hell_crimson'),dragon=find('hell_dragon');
  const loadouts=[
    [attack.name+'六件',attack.pieces],
    [attack.name+'四件配黑龍兩件',[...attack.pieces.slice(0,4),...dragon.pieces.slice(4)]],
    [dragon.name+'六件',dragon.pieces]
  ];
  const metric=r=>row.stage===raid?r.sample.dps:r.long.dps;
  const base=metric(row);
  return loadouts.map(([name,ids])=>{
    const {sets,stats}=Gear.hellBonus(frontier,ids,{boss:true});
    check(sets.reduce((n,x)=>n+x.count,0)===6&&stats.general&&stats.elite,name);
    const {entries}=row.deck;
    const parts={...row.deck.setup.parts,sets,stats};
    const setup=Outfit.evaluate({isTwoHanded:()=>false},parts,entries,world.sets,{strict:true,enhance:true,boss:true});
    const alt=evaluate(row,{entries,setup,inputs:Outfit.apply(panel,setup)},combat,row.stage,stats.hpPct);
    const dps=metric(alt);
    return {name,ids,stats,base,dps,gain:100*(dps/base-1)};
  });
}

const profiles={
  arch_bishop:{
    goal:'dps',skillA:'adoramus',skillB:'judex',
    weapon:'單手法杖配盾',
    update:'「讚美詩」與「審判之光」分屬不同三轉專精，無法兼點。隊友共享增益也不符合來源。鎖定後 1.2 秒內後續審判三倍的觸發途徑待確認，試算未計入。遠征與世界王不套用這項連動。讚頌未列入這次直接增幅。',
    a:'讚頌右線把傷害集中在每段聖光，命中後的烙印能強化後續段數。先等王停下，再讓兩輪落在同一處。',
    b:'審判之光右線適合追著單王打。以第一個目標為準，周圍敵人的基值較低。想靠火柱清群就回到讚頌。'
  },
  royal_guard:{
    goal:'burst',skillA:'shield_press',skillB:'genesis_ray',
    weapon:'單手矛配盾',
    update:'盾壓段數設定由一段調至兩段。加農矛、盾壓與大地衝擊分屬不同專精，正常配點無法兼學，未計重置或震波。聖十字審判的冷卻削減設定約 33.33%，不要再疊上十字軍的 50%。無際的 12 筆小怪增傷不沿用到頭目。',
    a:'帶盾貼王。盾壓優先找強敵，重擊有利於點燃。盾壓屬單體，封印伊夫在此提供焰王與面板，沒有火柱。',
    b:'先把怪群引進光區再開創世之光。王一移動就可能漏段，只有一隻高速目標時優先盾壓。'
  },
  warlock:{
    goal:'burst',skillA:'jack_frost',skillB:'comet',
    weapon:'單手法杖配盾',
    update:'元素法球能使下一次彗星術詠唱減半，但分屬不同專精，正常配點無法兼學。四重漩渦在 1.3 秒檢查存活目標，未達門檻才補傷。兩者都沒有列入指定鍛造名單。DEX 已達瞬發時，詠唱減半不會再加快施法。',
    a:'對王取右線的單段威力，靠反覆冰霜暴擊疊燃燒。不要把凍結當成能控住首領的前提。',
    b:'彗星術左線適合抓一波密集怪群。三顆都落在同一隻才有這份傷害，落點分散或下一波來得快就選冰霜。'
  },
  sorcerer:{
    goal:'hits',skillA:'diamond_dust',skillB:'psychic_wave',
    weapon:'單手法杖或書配盾',
    update:'無際有 19 筆小怪增傷設定，對王要另外看。無際清場可試崩裂術、火元素領域或水元素領域配鍛造。賢者的崩裂術直接增幅 46% 不會原樣帶到元素使。',
    a:'頭目免疫凍結。鑽石星塵右線靠每段實傷推高點燃，王停下後才出手，別為了控場選冰凍。',
    b:'念力波左線適合守定點。雙子星從第 10 下啟動，殘影只收進有效直擊。怪群離開波動範圍就會漏段，單王持續輸出優先鑽石星塵。'
  },
  guillotine_cross:{
    goal:'areaDps',skillA:'cross_impact',skillB:'rolling_cutter',
    weapon:'短劍配盾',
    update:'盜賊、刺客與十字斬首者未列入本次職業增幅。保留盾卡選單手配盾。雙刀或拳刃會失去盾卡，請連同盾牌上的增傷與觸發一起扣除後再比較。',
    a:'十字衝擊右線專打高血量單王。十字衝擊本體不出火柱，焰王仍提高點燃。改拿雙刀就得拿掉盾卡並重新比較。',
    b:'迴旋斬左線要貼著怪群打滿。技能本身已有連放，雙重滿時不會再多一輪。只剩單王就用十字衝擊。'
  }
};
const labels={total:'30 秒含特效總傷',dps:'直擊 DPS',areaDps:'範圍技直擊 DPS',burst:'範圍技首輪直擊',hits:'範圍技首輪段數'};
const text=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const fmt=n=>Number(n.toFixed(1)).toLocaleString('zh-TW');
const amount=n=>n>=1e8?fmt(n/1e8)+' 億':fmt(n/1e4)+' 萬';
const side=r=>r.route==='a'?'左線':'右線';
const cards=r=>r.deck.entries.map(e=>e.card.id);

export function rankJobGuide(rows,id,stage){
  const goal=stage===raid?'total':profiles[id].goal;
  const score=r=>goal==='total'?r.sample.damage:goal==='hits'?r.x.count:goal==='burst'?r.x.full:r.long.dps;
  const options=rows.filter(r=>r.stage===stage&&(['total','dps'].includes(goal)||r.s.area)&&
    (goal!=='hits'||cards(r).includes(4354)));
  options.sort((a,b)=>score(b)-score(a)||b.long.dps-a.long.dps);
  const best=options[0],rival=options.find(r=>r.path!==best.path);
  check(best&&rival&&best.s.id===profiles[id][stage===raid?'skillA':'skillB'],id+' '+stage+' 推薦');
  return {goal,best,rival,score,options};
}

function links(entries){
  const slots=new Map();
  for(const {card,difficulty} of entries){
    const suffix=difficulty?'difficulty=hell4':'lap=6';
    if(!slots.has(card.slot))slots.set(card.slot,[]);
    slots.get(card.slot).push('<a href="./atlas.html#cards/'+card.id+'?'+suffix+'">'+text(card.name.replace(/卡片$/,''))+'</a>');
  }
  return [...slots].map(([k,a])=>'<b>'+text(k)+'</b> '+a.join('、')).join('<br>');
}

function article(rows,id,stage,p,data){
  const trees=data.talents;
  const {goal,best:r,rival,score,options}=rankJobGuide(rows,id,stage);
  const isA=stage===raid,{s,x,long,sample,plans,deck}=r;
  const cfg=profiles[id],entries=deck.entries;
  const hash=p.share(plans,id);
  const attrs={'job':id,'skill':s.id,'cards':entries.map(e=>e.card.id+':'+e.grade).join(','),
    'stage':stage,'enemy':r.opts.enemyId,'phase':isA?r.phase:''};
  const meta=Object.entries(attrs).map(([k,v])=>'data-'+k+'="'+text(v)+'"').join(' ');
  const path=[...plans.values()].map(q=>trees[q.job][q.branch].name).join(' → ');
  const where=isA?'地獄 IV · 驚駭森靈皇后'+(r.phase==='blue'?'藍色':'紅色')+'階段':'第五章六周目 · 莫洛克化身・真';
  const title=isA?'A　焰王與法老':goal==='hits'?'B　殘影與多段':'B　技能直擊';
  const metric=n=>goal==='hits'?n+' 段':amount(n);
  const rowsOut=[
    [labels[goal],metric(score(r))],
    ['次高路線 · '+rival.s.name+side(rival),metric(score(rival))],
    ['首輪全中／含雙重',x.count+'／'+x.count*2+' 段']
  ];
  let alt;
  if(isA){
    alt=options.find(z=>z.path===r.path&&cards(z).includes(4462)&&cards(z).filter(c=>c!==4462).every(c=>cards(r).includes(c)));
    check(alt&&cards(r).includes(4534)&&cards(r).includes(4487)&&cards(r).includes(4276),id+' 焰王');
    rowsOut.push(['30 秒燃燒佔比／火柱',fmt(100*sample.sources.burn/sample.damage)+'%／'+sample.events.pillars+' 次'],
      ['法老引爆／改猛瑪後踩踏',sample.events.explosions+'／'+alt.sample.events.stomps+' 次']);
    rowsOut.push(['盾改猛瑪後的總傷',amount(alt.sample.damage)]);
  }else{
    rowsOut.push(['直擊冷卻週期',fmt(long.cycle)+' 秒']);
    if(goal==='hits')rowsOut.push(['30 秒預估殘影複製',sample.events.copies+' 下']);
  }
  const [attack,mix,dragon]=compareHellSets(r,data);
  const benefit=m=>fmt(m.gain)+'%';
  const setType=isA?'30 秒含特效':'主攻技直擊';
  const boostInfo=r.boost.pending?
    '<p class="job-pending">此技能另有未確認的限制或連動，完整實戰效益待確認。</p>':'';
  return '<article class="myth-case job-guide"><h3>'+title+' · '+s.name+'</h3>'+
    '<h4>範例</h4><p>'+where+'。'+path+'，主攻 <b>'+s.name+' · '+side(r)+'「'+r.path+'」</b>。</p>'+
    '<p class="job-cards"><b>持武</b> '+cfg.weapon+'<br>'+links(entries)+'</p>'+
    '<h4>結果</h4><dl>'+rowsOut.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'+
    '<div class="job-upgrade"><b>取得地獄 V 套裝後 · '+setType+' DPS 增幅</b>'+
    [attack,mix,dragon].map(m=>'<span>'+m.name+'<strong>+'+benefit(m)+'</strong></span>').join('')+
    '<small>只換套裝加成，保留本欄技能與卡等。四加二採兩件黑龍飾品。</small></div>'+
    '<div class="myth-choice"><h4>推薦</h4><p>'+(isA?cfg.a:cfg.b)+'</p>'+
    (isA?'<p>死靈騎士讓燃燒也能暴擊。盾留邪惡章魚，靠常駐增傷比換節慶猛瑪高 '+fmt(100*(sample.damage/alt.sample.damage-1))+'%，未計受擊反擊。</p>':
      '<p>不帶焰王、猛瑪或法老。'+(goal==='hits'?'以一次施放打出的段數為優先。':'只比技能本身，排除卡片觸發與擊殺重置。')+'</p>')+
    '<p>後續拚輸出優先比較'+attack.name+'。若經常倒地，黑龍六件提供最大 HP +10%、減傷 +5%。</p>'+boostInfo+
    '</div><div class="myth-links"><a href="./skills.html'+text(hash)+'" data-apply-plan '+meta+'>套用天賦配點 →</a>'+
    '<a href="./skills.html#skill-'+s.id+'">技能說明 →</a><a href="./myths.html#myths/gear">套裝比較 →</a></div></article>';
}

// Compare all legal samples again on the planner clock. Unlike the thematic
// guides, both encounters here optimize the same 30-second total.
export function timedJobComparison(sets,combat,stage){
  return Object.entries(sets).map(([id,rows])=>{
    const samples=rows.filter(r=>r.stage===stage).map(row=>{
      const run=row.run??check(Battle.lineup([row.input],combat,Model),row.s.id+' 時間軸');
      const proc=run.rows.filter(x=>['pillar','ignite','burn','stomp','pharaoh','gemini','wootan','packet'].includes(x.key))
        .reduce((n,x)=>n+x.damage[2],0);
      return {id,row,run,share:100*proc/run.totals[2]};
    }).sort((a,b)=>b.run.dps[2]-a.run.dps[2]);
    const top=samples[0],other=samples.find(s=>s.row.s.id!==top.row.s.id||s.row.route!==top.row.route);
    return {...top,other,tried:samples.length};
  }).sort((a,b)=>b.run.dps[2]-a.run.dps[2]);
}
// Rank full rotations separately from the single-skill controls. Each candidate
// has a fresh combat state. Within a rotation, sockets and counters are shared.
const cardSources=new Set(['thrust','mirror','combo','sun','pillar','ignite','burn','stomp','pharaoh','gemini','wootan','packet']);
const phases=['red','yellow','blue','green'];
function gearIds(id){
  const magic=['arch_bishop','warlock','sorcerer'].includes(id);
  const weapons=magic?[1624,26138]:id==='royal_guard'?[1413,1433]:[1237,13006];
  return weapons.map((weapon,i)=>magic?[weapon,2109,i?2256:2235,2334,2546,2480,2639,2608]:
      [weapon,2107,2256,2375,2546,2441,2621,2638]);
}
function wardrobes(gear,items,id){
  return gearIds(id).map(ids=>{
    const parts=gear.compute(ids.map(key=>({id:key,tier:10,quality:4,refine:gear.canRefine(items.find(x=>x.id===key))?8:0,star:10})),id,{boss:true});
    check(parts.entries.length===8&&parts.entries.every(x=>!x.reason)&&parts.hands.grip==='shield',id+' '+ids[0]+' 裝備 '+parts.entries.map(x=>x.reason).join());
    return parts;
  });
}
function teamChoices(row,setup,learned,data,picks){
  const {c,stage}=row,id=c.id,remote=stage===raid;
  const list=[];
  for(const {s,t} of learned){
    const stat={...Outfit.apply(panel,setup,s.id),fieldEstimate:s.id==='signum_crucis',
      jobBoost:Model.jobBoost(data.skills,id,s.id,{mode:remote?'raid':'stage',boss:true})};
    let upgrade='';
    if(remote&&picks&&s===row.s){
      const rule=Model.expedition(s,id,6);
      stat.expedition={job:id,amount:rule.qty,damage:rule.qty?0:120,haste:0};
      upgrade=rule.qty?'數量 +'+rule.qty:'傷害 +120%';
    }
    const item={s,c,t,baseJob:jobs[id].family[0],stat,setup,result:Model.simulate(s,stat,t)};
    const lanes=remote?phases.map(phase=>Raid.factor(raid,phase,s.id,id)):[1];
    if(!lanes.every(n=>Number.isFinite(n)&&n>0))continue;
    const opts={...row.opts,lane:1};
    const long=Projection.predict(item,opts),status=Model.status(item,opts);
    if(!long||item.result.pattern?.manual)continue;
    const input=Battle.inputs({item,x:long,long,status},data.combat,'normal',
      {mark:t.mark||0,gearHP:setup.parts.stats.hpPct||0,...Battle.timing(s.id)});
    if(!input)continue;
    input.physical=['近戰物理','遠程物理'].includes(s.stat);
    list.push({s,input,upgrade,lanes,dps:long.dps});
  }
  return list;
}
function sixRun(group,combat,nearby=0){
  const runs=group[0].lanes.map((_,i)=>{
    const inputs=group.map(({input,lanes})=>{
      const k=lanes[i];
      return {...input,nearby,spacing:1,normal:input.normal*k,critical:input.critical*k,after40:lanes[(i+1)%lanes.length]/k};
    });
    return check(Battle.lineup(inputs,combat,Model,16),'六技能時間軸');
  });
  const horizons=runs[0].horizons;
  for(const run of runs)check(Math.abs(run.damage-run.totals[3])<=1e-8*run.damage,'特效分帳不符');
  const sum=predicate=>horizons.map((_,i)=>runs.reduce((v,r)=>v+r.rows.reduce((n,x)=>n+(predicate(x)?x.damage[i]:0),0),0)/runs.length);
  const totals=sum(()=>true);
  const pct=values=>values.map((v,i)=>totals[i]?100*v/totals[i]:0);
  const dps=values=>values.map((v,i)=>v/horizons[i]);
  const breakdown=group.map(({s,input,upgrade})=>{
    const damage=sum(x=>x.id===s.id);
    return {s,count:input.count,upgrade,dps:dps(damage),share:pct(damage)};
  });
  const effectNames={thrust:'鑽地突刺',mirror:'幻影分身',combo:'疾風連擊',sun:'太陽審判',pillar:'地獄火柱',ignite:'封印伊夫燃燒',burn:'伊夫燃燒',stomp:'猛瑪',pharaoh:'法老王',gemini:'雙子星',wootan:'古代伍坦',packet:'白素貞'};
  const effects=[...cardSources].map(key=>({name:effectNames[key],share:pct(sum(x=>x.key===key))})).filter(x=>x.share.some(Boolean));
  const splash=dps(horizons.map((_,i)=>runs.reduce((v,r)=>v+r.crowd.totals[i],0)/runs.length));
  return {effects,horizons,splash,dps:dps(totals),cards:pct(sum(x=>cardSources.has(x.key))),breakdown,
    trials:runs[0].trials,phases:runs.length};
}
export function compareSix(data,sets=compareJobGuides(data)){
  const catalog=Cards.extract(data.world,{all:true});
  const choice=(id,diff='地獄Ⅳ')=>{
    const card=catalog.cards.find(x=>x.id===id),difficulty=raidIds.includes(id),grade=difficulty?diff:'改⁵';
    const index=catalog.tiers[card.tier].indexOf(grade);
    check(index>=0,card.name);
    return {card,index,copies:1,grade,difficulty};
  };
  const gear=Gear.create(data.equipment),db=data.skills,planner=Planner(data.talents,db.jobs,db.version);
  const book={};
  for(const [id,rows] of Object.entries(sets)){
    const gearsets=wardrobes(gear,data.equipment.items,id),cache=new Map();
    for(const stage of [chapter,raid]){
      const options=[];
      // Use both deck pools in both encounters. A deck is independent of
      // the target, but modes, coefficients and projection options are not.
      const targets=new Map(rows.filter(x=>x.stage===stage).map(r=>[r.plans,r]));
      for(const template of rows){
        const row={...targets.get(template.plans),deck:template.deck};
        if(!cache.has(row.plans))cache.set(row.plans,db.skills.filter(s=>row.plans.has(s.job)&&Model.direct(s))
          .map(s=>({s,t:planner.effects(row.plans,id,s)})).filter(x=>x.t.learned&&!x.t.blocked));
        for(const parts of gearsets){
          const setup=Outfit.evaluate(gear,parts,row.deck.entries,data.world.sets,{job:id,maxSockets:true,strict:true,boss:true,enhance:true});
          check(setup.plan.applied.length===7&&!setup.plan.extras.length,id+' 插卡');
          const list=teamChoices(row,setup,cache.get(row.plans),data,true);
          const priority=x=>x.s===row.s?2:['rolling_cutter','cross_ripper_slasher'].includes(x.s.id)?1:0;
          list.sort((a,b)=>priority(b)-priority(a)||b.dps-a.dps);
          if(list.length<6||list[0].s!==row.s)continue;
          const group=list.slice(0,6);
          const run=sixRun(group,data.combat);
          options.push({row,parts,setup,group,run,reserve:list.slice(6)});
        }
      }
      const rank=(a,b)=>b.run.dps[2]-a.run.dps[2];
      options.sort(rank);
      let tried=options.length;
      // Give each card pool the same search budget for substitutions.
      const fire=o=>o.row.deck.entries.some(x=>x.card.id===4430);
      const finalists=[true,false].flatMap(enabled=>options.filter(o=>fire(o)===enabled).slice(0,3));
      for(const option of finalists){
        const initial=option.group;
        for(const other of option.reserve)for(let i=1;i<6;i++){
          const group=initial.slice();group[i]=other;
          const run=sixRun(group,data.combat);tried++;
          if(run.dps[2]>option.run.dps[2])Object.assign(option,{group,run});
        }
      }
      options.sort(rank);
      const previous=options[0];
      // Change one or two sockets on each finalist. Keep six skills, talents,
      // equipment and encounter identical so the card difference is measurable.
      for(const base of [true,false].map(flag=>options.find(o=>fire(o)===flag))){
        for(const pair of [...swaps,...raidIds.map(id=>[id])]){
          if(pair.length===1&&base.row.deck.entries.some(e=>e.card.id===pair[0]))continue;
          const entries=base.row.deck.entries.slice(),used=new Set();
          for(const key of pair){
            const value=choice(key);
            const idx=entries.findIndex((x,i)=>x.card.slot===value.card.slot&&!used.has(i));
            const i=idx<0?entries.findIndex(x=>x.card.slot==='武器'):idx;
            entries[i]=value;used.add(i);
          }
          const row={...base.row,deck:{entries}};
          const setup=Outfit.evaluate(gear,base.parts,entries,data.world.sets,{job:id,maxSockets:true,strict:true,boss:true,enhance:true});
          if(setup.plan.extras.length||setup.plan.applied.reduce((a,x)=>a+(x.copies||1),0)!==7)continue;
          const list=teamChoices(row,setup,cache.get(row.plans),data,true);
          const group=base.group.map(x=>list.find(y=>x.s===y.s));
          if(group.some(x=>!x))continue;
          const run=sixRun(group,data.combat);tried++;
          options.push({...base,row,setup,group,run,changes:pair,prior:base.run.dps[2]});
        }
      }
      options.sort(rank);
      const best=check(options[0],id+' '+stage);
      best.original=previous.run.dps[2];
      const challenger=options.find(x=>x.changes);
      if(challenger)best.challenge={changes:challenger.changes,prior:challenger.prior,run:challenger.run};
      const baseline=stage===raid?teamChoices(best.row,best.setup,cache.get(best.row.plans),data,false):null;
      const unpicked=baseline&&sixRun(best.group.map(x=>baseline.find(y=>x.s===y.s)),data.combat);
      const promoted=best.row.deck.entries.map(e=>e.difficulty?choice(e.card.id,'地獄Ⅴ'):e);
      const next=Outfit.evaluate(gear,best.parts,promoted,data.world.sets,{job:id,maxSockets:true,strict:true,boss:true,enhance:true});
      const upgraded=teamChoices(best.row,next,cache.get(best.row.plans),data,true);
      best.gradeV=sixRun(best.group.map(x=>upgraded.find(y=>x.s===y.s)),data.combat);
      best.cluster=sixRun(best.group,data.combat,3);
      const alt=options.find(x=>x.parts!==best.parts);
      const otherDeck=options.find(x=>fire(x)!==fire(best));
      (book[stage]??=[]).push({...best,alt,otherDeck,unpicked,tried,link:planner.share(best.row.plans,id)});
    }
  }
  for(const list of Object.values(book))list.sort((a,b)=>b.run.dps[2]-a.run.dps[2]);
  return book;
}
function renderSix(data,results,stage){
  const unit=n=>(n/1e8).toFixed(2);
  const period=(t,v)=>'<td data-period="'+t+' 秒">'+unit(v)+'</td>';
  const title=stage===raid?'遠征 · 森靈皇后 · 四種起始顏色平均':'第五章六周目 · 莫洛克化身・真';
  const weapon=o=>text(o.parts.entries.find(x=>x.item.slot==='武器').item.name);
  const summary=results.map(o=>{
    const {row:r,run}=o;
    return '<tr data-six="'+r.c.id+'"><th scope="row">'+text(r.c.name)+'<small>'+weapon(o)+'</small></th>'+
      '<td>'+text(r.s.name)+' · '+side(r)+'<small>'+text(r.path)+'</small></td>'+
      run.dps.map((n,i)=>period(run.horizons[i],n)).join('')+'<td data-period="卡片">'+fmt(run.cards[2])+'%</td></tr>';
  }).join('');
  const details=results.map(o=>{
    const {row:r,run,alt,otherDeck,unpicked}=o;
    const family=[...r.plans].map(([id,plan])=>text(data.talents[id][plan.branch].name)).join(' → ');
    const cards=r=>links(r.deck.entries);
    const gear=o=>o.parts.entries.map(x=>text(x.item.name)).join('、');
    const skills=run.breakdown.map(x=>'<div><b>'+text(x.s.name)+'<small>'+x.count+' 段'+(x.upgrade?' · '+x.upgrade:'')+'</small></b>'+
      x.share.map((v,i)=>'<span>'+fmt(v)+'%<small>'+unit(x.dps[i])+'</small></span>').join('')+'</div>').join('');
    const sources=run.effects.map(x=>'<div><b>'+x.name+'</b>'+x.share.map(v=>'<span>'+fmt(v)+'%</span>').join('')+'</div>').join('');
    return '<details class="six-detail"><summary>'+text(r.c.name)+' · '+text(r.s.name)+side(r)+' · '+weapon(o)+'　配裝與六招占比</summary>'+
      '<p>'+family+' · <a href="./skills.html'+text(o.link)+'">查看 50／50／70 點天賦</a>（僅帶入天賦）</p>'+
      (o.challenge?'<p><b>V0.36.0 換卡試算（推估）</b>　'+o.challenge.changes.map(id=>text(data.world.cards.find(c=>c.id===id).name)).join('、')+'。同六招 30 秒 DPS 從 '+unit(o.challenge.prior)+' 億到 '+unit(o.challenge.run.dps[2])+' 億（'+fmt(100*(o.challenge.run.dps[2]/o.challenge.prior-1))+'%）。'+(o.changes?'本輪候選以此組合較高。':'仍建議保留原候選組合。')+'</p>':'')+
      '<p><b>同配裝升地獄 V · 推估</b>　只替換副本卡，30 秒 DPS 從 '+unit(run.dps[2])+' 億到 '+unit(o.gradeV.dps[2])+' 億（'+fmt(100*(o.gradeV.dps[2]/run.dps[2]-1))+'%）。</p>'+
      '<p><b>另有 3 隻小怪 · 推估</b>　間隔 1 公尺，30 秒主目標 '+unit(o.cluster.dps[2])+' 億 DPS，已建模的額外濺射 '+unit(o.cluster.splash[2])+' 億 DPS。未計一般範圍技能打到其他目標的傷害。</p>'+
      '<p><b>裝備</b> '+gear(o)+'</p><p>'+cards(r)+'</p>'+
      (unpicked?'<p>遠征選牌 · '+text(r.s.name)+' '+run.breakdown[0].upgrade+'。同一組六招的 30 秒 DPS 從 '+unit(unpicked.dps[2])+' 億變成 '+unit(run.dps[2])+' 億（'+fmt(100*(run.dps[2]/unpicked.dps[2]-1))+'%）。</p>':'')+
      '<div class="six-split"><div><b>技能含特效</b>'+run.horizons.map(h=>'<b>'+h+' 秒</b>').join('')+'</div>'+skills+
      '<div><b>其中卡片</b>'+run.cards.map(n=>'<b>'+fmt(n)+'%</b>').join('')+'</div>'+sources+'</div>'+
      '<p>上排占比，下排為億 DPS。卡片已歸在觸發它的技能，分項占比不用再加。段數指單輪全中。</p>'+
      '<details><summary>另一套 · '+weapon(alt)+' · '+text(alt.row.s.name)+side(alt.row)+' · 30 秒 '+unit(alt.run.dps[2])+' 億 DPS</summary>'+
      '<p>'+gear(alt)+'</p><p>'+cards(alt.row)+'</p><p>'+alt.run.breakdown.map(x=>text(x.s.name)+(x.upgrade?'（'+x.upgrade+'）':'')).join('、')+'</p>'+
      '<p>'+alt.run.horizons.map((h,i)=>h+' 秒 '+unit(alt.run.dps[i])+' 億').join(' · ')+'。首選 30 秒高 '+fmt(100*(run.dps[2]/alt.run.dps[2]-1))+'%。</p></details>'+
      '<details><summary>換一組核心卡 · '+text(otherDeck.row.s.name)+side(otherDeck.row)+' · 30 秒 '+unit(otherDeck.run.dps[2])+' 億 DPS</summary><p>'+cards(otherDeck.row)+'</p>'+
      '<p>另一卡池的首選 · '+weapon(otherDeck)+' · '+otherDeck.run.breakdown.map(x=>text(x.s.name)+(x.upgrade?'（'+x.upgrade+'）':'')).join('、')+'。配點及裝備可能不同，不能視為單張卡的收益。</p></details>'+
      '<small>本職共試算 '+o.tried+' 次候選組合，另案為另一把武器的最高分組合。</small></details>';
  }).join('');
  return '<table><caption>'+title+'</caption><thead><tr><th>職業與武器</th><th>配點主軸</th><th>5 秒</th><th>10 秒</th><th>30 秒</th><th>60 秒</th><th>卡片占比</th></tr></thead><tbody>'+summary+'</tbody></table>'+details;
}
function renderTimed(sets,combat,stage){
  const results=timedJobComparison(sets,combat,stage);
  const unit=n=>(n/1e8).toFixed(2);
  const title=stage===raid?'地獄 IV 卡等 · 森靈皇后':'第五章六周目 · 莫洛克化身・真';
  const rows=results.map(({id,row:r,run,share,other,tried})=>{
    const alt=other.row;
    const details='<details><summary>配卡與次選</summary>'+links(r.deck.entries)+
      '<p>次選 '+alt.s.name+side(alt)+' · '+unit(other.run.dps[2])+' 億 DPS。首選高 '+fmt(100*(run.dps[2]/other.run.dps[2]-1))+'%。共比較 '+tried+' 組。</p></details>';
    return '<tr data-timed="'+id+'"><th scope="row">'+text(r.c.name)+'<small>'+profiles[id].weapon+'</small></th><td>'+text(r.s.name)+side(r)+details+'</td>'+
      run.dps.map((n,i)=>'<td data-period="'+run.horizons[i]+' 秒">'+unit(n)+'</td>').join('')+
      '<td data-period="卡片">'+fmt(share)+'%</td></tr>';
  });
  return '<table><caption>'+title+'</caption><thead><tr><th>職業</th><th>主攻技</th><th>5 秒</th><th>10 秒</th><th>30 秒</th><th>60 秒</th><th>卡片占比</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
}

// Use the exact same ranked loadouts and equipment logic as the ten articles.
export function renderJobComparison(data,sets=compareJobGuides(data),six=compareSix(data,sets)){
  const dps=n=>(n/1e8).toFixed(2);
  function table(stage,caption){
    const rows=Object.entries(sets).map(([id,candidates])=>{
      const {best:r}=rankJobGuide(candidates,id,stage);
      const [main,mix,dragon]=compareHellSets(r,data);
      const cells=[['基準',dps(main.base)],['四加二',dps(mix.dps)],['黑龍六件',dps(dragon.dps)],
        ['主套六件',dps(main.dps)],['提升','+'+main.gain.toFixed(1)+'%']];
      return '<tr data-job-row="'+id+'"><th scope="row"><a href="./myths.html#myths/'+id+'">'+
        text(r.c.name)+'</a><small>'+text(profiles[id].weapon)+'</small></th><td>'+text(r.s.name)+'・'+side(r)+
        '<small>'+text(main.name)+'</small></td>'+cells.map(([k,n])=>'<td data-stat="'+k+'">'+n+'</td>').join('')+'</tr>';
    });
    return '<table><caption>'+caption+'</caption><thead><tr><th>職業與持武</th><th>主攻技與主套</th>'+
      '<th>基準</th><th>四加二</th><th>黑龍六件</th><th>主套六件</th><th>提升</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
  }
  return '<details id="job-compare" hidden><summary>五職配裝與輸出比較 · 六技能實戰</summary>'+
    '<p>單王全中，依 30 秒平均 DPS 排序，單位為億。先看 5 秒爆發，再看 60 秒持續輸出。每列固定同一套裝備和六招，末欄列出 30 秒卡片追加傷害占比。點職業下方的配裝明細看各招占比與另一把武器。</p>'+
    '<details><summary>比較條件與限制</summary><p>初始攻擊與魔攻各 300、DEX 150、暴擊率 40%、爆傷 180%、急速 30%、雙重 100%。固定三轉配點 50／50／70，不含進階技能組合。兩場先比較 6 組伊夫與 9 組非伊夫配卡，再各取首選逐張比較 15 張副本卡及鬼牌、血祭、血流、鐵血、大腳熊與米杜沙。鬼牌按各段及雙重追加的暴擊判定，後續命中可再清除新冷卻。假設每秒 60 幀且全中，連續重置時容易高估，實際頻率待確認。每種起手最多抽樣 16 次，微小差距不宜直接判定優劣。血祭假設滿血開場、不回血，存活待確認。每職兩組八件 T10 傳說，能精煉的部位 +8，升星 +10，含固有能力與七張核心卡（改⁵或地獄 IV），其餘孔留空。自由試算階級，實際取得待確認。不計隨機詞綴、鍛造、普攻、地獄套裝與未建模的條件增幅。假設敵我血量均維持 100%，詛咒刻印從零疊加，收割不觸發。不設定受擊，普攻和反擊收益待確認。</p>'+
    '<p>固定主軸，優先保留迴旋與撕裂連動，按單招預估挑滿六招，再對兩種卡池各前三組逐格替換比較。各招獨立冷卻，共用卡片觸發計數和卡片冷卻。僅代表候選中最高值，配點、卡池和施放順序未窮舉。</p>'+
    '<p>遠征假設主軸數量 +6，無數量牌時改用傷害 +120%，取得成本與實際選牌待確認。以紅、黃、藍、綠各起手一次，第 40 秒依此順序換色，按命中時點調整直擊，已累積的燃燒沿用原值。實際順序、走位、條件連動與伺服器減傷待確認。</p></details>'+
    renderSix(data,six[raid],raid)+renderSix(data,six[chapter],chapter)+
    '<details><summary>單招對照與地獄套裝</summary>'+
    '<h3>單王全中 · 30 秒含特效推薦</h3>'+
    '<p>同一面板比較各職候選主攻技、左右線與七張卡，按 30 秒平均 DPS 排序。數字單位為億，四個時間都用同一套配裝。卡片占比只計 30 秒已結算的特效，常駐加成已含在技能傷害中。</p>'+
    renderTimed(sets,data.combat,raid)+renderTimed(sets,data.combat,chapter)+
    '<p>使用輸出試算的開場時間與共用卡片計數。每套只放一招，攻擊或魔攻 300、DEX 150、暴擊率 40%、爆傷 180%、急速 30%、雙重 100%，再套配點與插卡。物理打紅階段，魔法打藍階段。60 秒欄固定同色，實戰第 40 秒換色後的傷害待確認。未計普攻、鍛造、地獄套裝及其他技能連動。完整六招比較見上方。</p>'+
    '<h3>依用途選配 · 地獄套裝換裝效益</h3>'+
    '<p>單位為億 DPS。每列固定技能、面板與七張卡，基準不含地獄套裝。四加二使用主套四件與兩件黑龍飾品。提升幅度比較主套六件和基準。</p>'+
    table(raid,'A　地獄 IV 森靈皇后 · 30 秒含卡片特效')+
    '<p>物理職打紅色階段，魔法職打藍色階段。只計 30 秒內結算的傷害。盾牌卡要持盾才生效。</p>'+
    table(chapter,'B　第五章六周目 · 莫洛克化身・真，僅計直擊')+
    '<p>此表顯示各方案的直擊 DPS。皇家與咒術選範圍爆發，元素使選多段，十字選範圍持續輸出。若只打單王，請看下方各職的同卡比較。</p>'+
    '<p>點職業名稱可看完整配卡。數值為單一目標全中推估，排除普攻、鍛造、單件素質與詞綴。實戰減傷與排名待確認。</p></details></details>';
}

export function renderJobGuides(data,sets=compareJobGuides(data)){
  const p=Planner(data.talents,data.skills.jobs,data.skills.version);
  return Object.fromEntries(Object.entries(sets).map(([id,rows])=>{
    const a=rankJobGuide(rows,id,raid).best,b=rankJobGuide(rows,id,chapter).best;
    const single=rows.filter(r=>r.stage===chapter&&r.deck===b.deck).sort((x,y)=>y.long.dps-x.long.dps)[0];
    const choice=single===b?'此配法也有本職同卡候選中最高的單王直擊 DPS。':
      '只打單王時，保留 B 的七張卡，改用'+single.s.name+side(single)+'，直擊 DPS 約 '+(single.long.dps/1e8).toFixed(2)+' 億。';
    const intro='<div class="job-guide-intro"><strong>打森靈皇后選'+a.s.name+side(a)+'。第五章若重視'+labels[profiles[id].goal]+'，選'+b.s.name+side(b)+'。</strong>'+
      '<p>第五章同卡比較 · '+choice+'此處未加地獄套裝。</p>'+
      '<p>'+profiles[id].update+'</p><p>七個核心孔各一張，其他孔自由。一般卡改⁵，副本卡地獄 IV。比較本職 '+jobs[id].skills.length+' 個可估算的三轉主攻技，各看左右線。兩套目標不同，玩家使用率待確認。</p></div>';
    const notes='<p class="job-method">共同條件為單王全中，攻擊或魔攻 300、DEX 150、暴擊率 40%、暴擊傷害 180%、急速 30%、雙重 100%，再加天賦與插卡。只看主攻技，無鍛造、普攻及隊友。A 比較 6 組核心卡在對應顏色階段 30 秒內已結算的傷害。地獄 IV 指副本卡等。'+(id==='royal_guard'?'加農矛忽略飛行時間。':'')+'難度額外修正、其他卡片特效與實戰排名待確認。</p>';
    const limits='<p class="job-method">採現職與當前模式的可估算增幅，未計多技能連動。地獄 V 部件僅供後續換裝比較，需由地獄 V 首領掉落或兌換。增幅以同一組無地獄套裝的 DPS 為基準，排除單件屬性和詞綴。修煉場木樁維持滿血，沒有傭兵和無際相剋，適合測試命中頻率。請勿直接拿木樁傷害推算遠征傷害。</p>';
    return [id,intro+'<div class="myth-grid">'+article(rows,id,raid,p,data)+article(rows,id,chapter,p,data)+'</div>'+notes+limits];
  }));
}
