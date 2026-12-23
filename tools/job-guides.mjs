// Build-time comparison only. Keep the published page static and derive the
// examples from the same character, card and encounter models as the planner.
import Planner from '../site/talents.js';
import Model from '../site/skill-model.js';
import Cards from '../site/loadout.js';
import Outfit from '../site/outfit.js';
import Projection from '../site/projection.js';
import Raid from '../site/raid.js';
import Battle from '../site/combat.js';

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
export function jobGuideDependencies(){
  return Object.fromEntries(Object.entries(jobs).map(([id,row])=>[id,{
    jobs:[...row.family,id],skills:[...row.skills],stages:[chapter,raid],
    cards:[...new Set([...cardsFor(raid),...cardsFor(chapter)].flat())]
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

function evaluate({s,c,t,plans,branch,route,path},deck,combat,stage){
  const isRaid=stage===raid,baseJob=jobs[c.id].family[0];
  const phase=['swordsman','thief'].includes(baseJob)?'red':'blue';
  const lane=isRaid?Raid.factor(raid,phase,s.id,c.id):1;
  const opts={boss:true,raid:isRaid,lane,enemyId:isRaid?'faceworm_queen':'morocc_incarnation_true'};
  const result=Model.simulate(s,deck.inputs,t);
  const item={s,c,t,baseJob,result,setup:deck.setup};
  const x=Projection.singleCast(item,opts),long=Projection.predict(item,opts);
  check(x&&long&&result.odds.twice===1&&result.odds.rate>=1,s.id+' 命中');
  const input=Battle.inputs({item,x,long},combat,'normal',{seconds,...Battle.timing(s.id),mark:t.mark||0});
  const sample=Battle.simulate(input,combat,Model);
  check(sample?.trials===1&&sample.dps>0,s.id+' 模擬');
  return {s,c,plans,branch,route,path,stage,phase,deck,x,long,sample,opts,input,
    proc:sample.damage-sample.sources.direct};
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
        const meta={s,c,t,plans,branch,route,path};
        for(const [stage,picks] of decks)for(const deck of picks)rows.push(evaluate(meta,deck,combat,stage));
      }
    }
    out[id]=rows;
  }
  return out;
}

const profiles={
  arch_bishop:{
    goal:'dps',skillA:'adoramus',skillB:'judex',
    a:'讚頌右線把傷害集中在每段聖光，命中後的烙印能強化後續段數。先等王停下，再讓兩輪落在同一處。',
    b:'審判之光右線適合追著單王打。以第一個目標為準，周圍敵人的基值較低。想靠火柱清群就回到讚頌。'
  },
  royal_guard:{
    goal:'burst',skillA:'shield_press',skillB:'genesis_ray',
    a:'帶盾貼王。盾壓優先找強敵，重擊有利於點燃。盾壓屬單體，封印伊夫在此提供焰王與面板，沒有火柱。',
    b:'先把怪群引進光區再開創世之光。王一移動就可能漏段，只有一隻高速目標時優先盾壓。'
  },
  warlock:{
    goal:'burst',skillA:'jack_frost',skillB:'comet',
    a:'對王取右線的單段威力，靠反覆冰霜暴擊疊燃燒。不要把凍結當成能控住首領的前提。',
    b:'彗星術左線適合抓一波密集怪群。三顆都落在同一隻才有這份傷害，落點分散或下一波來得快就選冰霜。'
  },
  sorcerer:{
    goal:'hits',skillA:'diamond_dust',skillB:'psychic_wave',
    a:'頭目免疫凍結。鑽石星塵右線靠每段實傷推高點燃，王停下後才出手，別為了控場選冰凍。',
    b:'念力波左線適合守定點。雙子星從第 10 下啟動，殘影只收進有效直擊。怪群離開波動範圍就會漏段，單王持續輸出優先鑽石星塵。'
  },
  guillotine_cross:{
    goal:'areaDps',skillA:'cross_impact',skillB:'rolling_cutter',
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

function article(rows,id,stage,p,trees){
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
  return '<article class="myth-case job-guide"><h3>'+title+' · '+s.name+'</h3>'+
    '<h4>範例</h4><p>'+where+'。'+path+'，主攻 <b>'+s.name+' · '+side(r)+'「'+r.path+'」</b>。</p>'+
    '<p class="job-cards">'+links(entries)+'</p>'+
    '<h4>結果</h4><dl>'+rowsOut.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'+
    '<div class="myth-choice"><h4>推薦</h4><p>'+(isA?cfg.a:cfg.b)+'</p>'+
    (isA?'<p>死靈騎士讓燃燒也能暴擊。盾留邪惡章魚，靠常駐增傷比換節慶猛瑪高 '+fmt(100*(sample.damage/alt.sample.damage-1))+'%，未計受擊反擊。</p>':
      '<p>不帶焰王、猛瑪或法老。'+(goal==='hits'?'以一次施放打出的段數為優先。':'只比技能本身，排除卡片觸發與擊殺重置。')+'</p>')+
    '</div><div class="myth-links"><a href="./skills.html'+text(hash)+'" data-apply-plan '+meta+'>套用天賦配點 →</a>'+
    '<a href="./skills.html#skill-'+s.id+'">技能說明 →</a></div></article>';
}

export function renderJobGuides(data){
  const p=Planner(data.talents,data.skills.jobs,data.skills.version);
  const sets=compareJobGuides(data);
  return Object.fromEntries(Object.entries(sets).map(([id,rows])=>{
    const a=rankJobGuide(rows,id,raid).best,b=rankJobGuide(rows,id,chapter).best;
    const intro='<div class="job-guide-intro"><strong>打森靈皇后選'+a.s.name+side(a)+'。第五章若重視'+labels[profiles[id].goal]+'，選'+b.s.name+side(b)+'。</strong>'+
      '<p>單手配盾，七個核心孔各一張，其他孔自由。一般卡改⁵，副本卡地獄 IV。比較本職 '+jobs[id].skills.length+' 個可估算的三轉主攻技，各看左右線。兩套目標不同，玩家使用率待確認。</p></div>';
    const notes='<p class="job-method">共同條件為單王全中，攻擊或魔攻 300、DEX 150、暴擊率 40%、暴擊傷害 180%、急速 30%、雙重 100%，再加天賦與插卡。只看主攻技，無鍛造、普攻及隊友。A 比較 6 組核心卡在對應顏色階段 30 秒內已結算的傷害。地獄 IV 指副本卡等。'+(id==='royal_guard'?'加農矛忽略飛行時間。':'')+'難度額外修正、其他卡片特效與實戰排名待確認。</p>';
    return [id,intro+'<div class="myth-grid">'+article(rows,id,raid,p,data.talents)+article(rows,id,chapter,p,data.talents)+'</div>'+notes];
  }));
}
