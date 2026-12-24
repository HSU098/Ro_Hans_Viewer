'use strict';

// HANS V0.29.0. Input levels describe a hypothetical item, never a player save.
// Percentages returned here are percentage points, as in the skill form.
const HansGear=(()=>{
  // World bosses use the limited equipment and set rules, but they are not players.
  const modes=[
    {id:'normal',name:'一般',limited:false,pvp:false},
    {id:'battlefield',name:'主戰場',limited:true,pvp:true,boss:false},
    {id:'worldBoss',name:'世界王',limited:true,pvp:false,boss:true},
    {id:'pvp',name:'PvP',limited:true,pvp:true,boss:false}
  ];
  function battle({pvp=false,mode=pvp?'pvp':'normal',boss=false}={}){
    if(mode==='guildWar')return {id:mode,name:'公會戰',limited:true,pvp:true,boss:false};
    return {boss,...(modes.find(m=>m.id===mode)||modes[0])};
  }
  const slots=['武器','盾牌','頭飾（上）','頭飾（中）','頭飾（下）','盔甲','披肩','鞋子','飾品1','飾品2'];
  const elements={無:'neutral',水:'water',火:'fire',風:'wind',地:'earth',暗:'shadow',聖:'holy',毒:'poison',念:'ghost',不死:'undead'};
  const bases=['swordsman','mage','archer','acolyte','merchant','thief'];
  const parents={
    knight:'swordsman',crusader:'swordsman',wizard:'mage',sage:'mage',hunter:'archer',bard:'archer',
    priest:'acolyte',monk:'acolyte',assassin:'thief',rogue:'thief',blacksmith:'merchant',
    alchemist:'merchant',star_gladiator:'taekwon',soul_linker:'taekwon',arch_bishop:'priest',
    genetic:'alchemist',guillotine_cross:'assassin',kagerou:'ninja',mechanic:'blacksmith',
    minstrel:'bard',ranger:'hunter',rebellion:'gunslinger',royal_guard:'crusader',rune_knight:'knight',
    shadow_chaser:'rogue',sorcerer:'sage',soul_reaper:'soul_linker',star_emperor:'star_gladiator',
    sura:'monk',warlock:'wizard'
  };
  const lineage=job=>[job,parents[job],parents[parents[job]]].filter(Boolean);

  // Combat weapon class, T1 attack and normal job restrictions. The atlas
  // base.atk is an item description. It is not added to this combat value.
  const weapons={
    單手劍:[32,'merchant swordsman thief'],雙手劍:[43,'swordsman'],短劍:[25,'archer mage merchant ninja swordsman thief'],
    拳刃:[40,'assassin'],單手斧:[34,'merchant swordsman'],雙手斧:[45,'merchant'],單手矛:[33,'swordsman'],
    雙手矛:[44,'swordsman'],法杖:[31,'mage acolyte'],鈍器:[31,'acolyte merchant'],書:[30,'sage priest star_gladiator'],
    弓:[36,'archer thief'],拳套:[28,'monk'],跆拳:[41,'taekwon'],樂器:[29,'bard'],鞭子:[28,'bard'],
    手槍:[36,'gunslinger'],步槍:[39,'gunslinger'],霰彈槍:[42,'gunslinger'],風魔飛鏢:[40,'ninja']
  };
  const classNames={單手杖:'法杖',雙手杖:'法杖',左輪手槍:'手槍',榴彈槍:'霰彈槍','拳套（跆拳）':'跆拳'};
  function weaponType(item){
    if(item?.slot!=='武器')return '';
    if([1250,1253,1261,1265].includes(item.id))return '短劍';
    if([1801,1806].includes(item.id))return '跆拳';
    return classNames[item.type]||item.type;
  }
  const twoHanded=new Set(['雙手劍','雙手矛','雙手斧','拳刃','弓','手槍','步槍','霰彈槍','風魔飛鏢','樂器','鞭子']);
  const isTwoHanded=item=>twoHanded.has(weaponType(item));
  const canRefine=item=>!!item&&!item.starter&&!['飾品','頭飾（中）','頭飾（下）'].includes(item.slot);
  const jobOverrides=new Map();
  for(const [jobs,ids] of [
    ['swordsman',[1101,1107,1124,1126,1131,1133,1138]],['swordsman thief',[1110]],
    ['thief ninja',[1201,1222,1228,1234,2336,2337]],['thief',[1210,1250,1253,1261,1265,13046,39003]],
    ['ninja',[13001,13007,13011]],['merchant',[1301,1304]],['swordsman merchant',[2329]],
    ['acolyte merchant swordsman',[1502,1505,1530]],['acolyte',[1524,1525,2277,2324]],
    ['sage priest',[1550,1553,1555,1557,1558,39014]],['mage',[1616,1648,2333,39016]],['acolyte mage',[1602]],
    ['archer',[1701,1704,1711,1718,1722,1734,39018]],['swordsman archer thief merchant taekwon gunslinger',[2406]]
  ])for(const id of ids)jobOverrides.set(id,jobs);
  // Preserve the item table's display order before applying inheritance and exceptions.
  function listedJobs(item,type=weaponType(item)){
    const jobs=item.type==='雙手杖'?'mage':jobOverrides.get(item.id)||weapons[type]?.[1];
    return jobs?jobs.split(' '):[];
  }
  function allowed(item,job){
    if(!job)return true;
    const type=weaponType(item);
    const permitted=listedJobs(item,type);
    if(!permitted.length)return true;
    const line=lineage(job);
    if(job==='super_novice')return (!type||['短劍','單手劍','單手斧','鈍器','法杖'].includes(type))&&permitted.some(j=>bases.includes(j));
    if(type==='弓'&&(job==='thief'||line.includes('rogue')))return true;
    if(type==='法杖'&&line.includes('soul_linker'))return true;
    return line.some(j=>permitted.includes(j));
  }
  function fits(item,slot,job){
    if(!item||!allowed(item,job))return false;
    if(slot==='盾牌'&&item.slot==='武器')return lineage(job).includes('assassin')&&['短劍','單手劍'].includes(weaponType(item));
    if(slot==='飾品1'||slot==='飾品2')return item.slot==='飾品';
    return slots.includes(slot)&&slot===item.slot;
  }

  // Fixed non-star bonuses remaining after the game's item and loot tables
  // are combined. Range, projectile count and low HP effects are not damage%.
  const innate={
    5038:{general:8,crit:3},5017:{undead:6},5013:{general:6},2252:{haste:5},2234:{haste:4,crit:2},
    2367:{crit:5,general:3},2614:{crit:3,general:4},2678:{general:8},2679:{haste:4},22847:{general:5},
    1107:{general:8},1126:{general:6,crit:2},1131:{general:10,haste:5},1138:{general:15,undead:10},
    1722:{general:14},1504:{general:6},1528:{general:10,undead:12},1228:{general:10,undead:8},
    1250:{general:7,crit:5},1253:{general:8,crit:6},1265:{general:16,crit:5},13001:{general:10,undead:8},
    13160:{general:16},1252:{general:8,crit:4},1256:{general:10,haste:4},1803:{general:7,haste:3},
    1805:{general:8,crit:3},1812:{general:13,undead:8},1550:{general:6,haste:4},1553:{general:8,castHaste:5},
    1558:{general:10},1901:{general:6,haste:4},1905:{general:8},1950:{general:6},1954:{general:8,crit:3}
  };
  const flat=new Set(['str','agi','vit','int','dex','luk']);
  const starKeys={STR:'str',AGI:'agi',VIT:'vit',INT:'int',DEX:'dex',LUK:'luk',
    暴擊率:'crit',暴擊傷害:'critical',急速:'haste',詠唱急速:'castHaste',對頭目與不死系傷害:'undead'};
  const refineSteps=[.04,.04,.04,.04,.06,.06,.06,.12,.12,.12];
  const qualityFactors=[1,1.05,1.1,1.15,1.2];
  const secret=new Set([1413,1530]);
  function add(stats,key,value){
    if(value)stats[key]=Number(((stats[key]||0)+value).toFixed(10));
  }
  function merge(stats,source){
    for(const [key,value] of Object.entries(source))add(stats,key,value);
  }
  // Attack is rounded once, after the weapon, quality and item multipliers.
  // Applying raid difficulty to an already rounded ATK gives different results.
  function weaponBase(item,grade,quality,raid=false){
    const type=weaponType(item),attack=weapons[type]?.[0];
    if(!attack)return null;
    const level=!raid&&secret.has(item.id)&&grade<=10?Math.min(grade+1,grade<=3?3:grade<=8?8:10):grade;
    const power=attack*(1.1**(level-1))*qualityFactors[quality];
    const magic=type==='法杖'||type==='書';
    const stats={atk:magic?power*.4:power};
    if(magic||item.base?.matk)stats.matk=power;
    return stats;
  }
  function weaponStats(item,grade,quality,factor,raid=false){
    const stats=weaponBase(item,grade,quality,raid);
    if(!stats)return null;
    for(const key of Object.keys(stats))stats[key]=Math.round(stats[key]*factor);
    return stats;
  }
  // Save choices, never totals. The same affix must be recomputed for each
  // tier, enhancement and battle mode. A null extra value means automatic.
  const sources={imprint:'遠征刻印',difficulty:'難度／章節強化',hero:'英雄詞綴',other:'其他／待確認'};
  const functions={crit:'暴擊',haste:'急速',radius:'技能範圍',pierce:'穿透機率',hpFlat:'最大 HP',armor:'護甲',move:'移動速度',flee:'閃避'};
  // HANS Qy rolls at the effective tier. Percent stats use percentage points here.
  const functionalBase={crit:1,haste:1,radius:1,pierce:1,hpFlat:5,armor:.4,move:1,flee:1};
  const limits=q=>({secondary:[0,1,1,2,2][q],functions:[0,0,1,2,2][q],skill:q===4});
  const numeric=x=>typeof x==='number'&&x>=0&&x<=1000000?x:null;
  function normalizeRolls(raw,skillIds){
    const secondary=[],extra=[],effects=[];
    for(let i=0;i<2;i++){
      const k=raw?.secondary?.[i],r=raw?.effects?.[i];
      secondary.push(flat.has(k)&&!secondary.includes(k)?k:'');
      effects.push(typeof r?.key==='string'&&Object.hasOwn(functions,r.key)?{key:r.key,value:numeric(r.value)}:{key:'',value:null});
    }
    for(const x of Array.isArray(raw?.extra)?raw.extra.slice(0,4):[]){
      if(typeof x?.source!=='string'||!Object.hasOwn(sources,x.source)||extra.some(r=>r.source===x.source))continue;
      extra.push({source:x.source,key:flat.has(x.key)?x.key:'',base:numeric(x.base)});
    }
    const skill=raw?.skill;
    return {secondary,extra,effects,skill:skillIds.has(skill?.key)?{key:skill.key,value:numeric(skill.value)}:{key:'',value:null}};
  }
  function applyRolls(entry,grade,factor,affix){
    const {rolls:r,quality:q,stats}=entry,slots=limits(q);
    const groups=new Map(),utility={},pending=[];
    const defaults={imprint:q===4?grade:null,difficulty:affix?Math.max(1,Math.round(grade*affix)):null,
      hero:entry.chapter4?null:undefined,other:null};
    if(q!==4)delete defaults.imprint;
    if(!affix)delete defaults.difficulty;
    if(!entry.chapter4)delete defaults.hero;
    function include(key,base,label){
      if(!key)return;
      if(!base){pending.push(label+'原值待確認');return}
      if(!groups.has(key))groups.set(key,{key,raw:0,panel:0,lines:[]});
      const g=groups.get(key),value=base*factor;
      g.raw+=value;
      g.panel+=Math.round(value);
      g.lines.push({label,value});
    }
    for(const key of r.secondary.slice(0,slots.secondary))include(key,grade,'一般');
    for(const {key,source,base} of r.extra){
      if(!Object.hasOwn(defaults,source)){
        if(key)pending.push(sources[source]+'不適用目前版本或品質');
      }else include(key,base??defaults[source],sources[source]);
    }
    // The tooltip groups like rolls before rounding. The combat callback
    // rounds each contribution separately. Starred bonuses have their own row.
    for(const g of groups.values()){
      g.display=Math.round(g.raw);
      add(stats,g.key,g.panel);
    }
    const automatic=r.effects.slice(0,slots.functions).map(({key,value})=>{
      if(!key)return null;
      const base=functionalBase[key]*grade*factor;
      add(['crit','pierce','haste'].includes(key)?stats:utility,key,value??base);
      return Number(base.toFixed(['armor','hpFlat'].includes(key)?2:1));
    });
    if(slots.skill&&r.skill.key){
      if(r.skill.value===null)pending.push('技能增傷未填值');
      else entry.skillRoll={...r.skill};
    }
    if(r.secondary.slice(slots.secondary).some(Boolean)||r.effects.slice(slots.functions).some(x=>x.key)||!slots.skill&&r.skill.key)
      pending.push('超出品質的詞綴已保留');
    entry.rollInfo={grade,factor,defaults,automatic,groups:[...groups.values()],utility,pending};
  }
  // h5pack.dgm5 is server-configured. An observed effective value applies
  // only to this piece and scenario, never to the shared raid definition.
  // Examples for comparison only. Never infer the live server setting.
  const rateChoices=[['','基礎 ×1'],...[1.5,2,2.5,3].map(n=>[String(n),'假設 ×'+n])];
  // Search displayed values (rounding can differ per stat), in 0.01 increments.
  function catchUpRate(meets){
    let lo=100,hi=300;
    if(!meets(3))return null;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(meets(mid/100))hi=mid;else lo=mid+1;
    }
    return lo/100;
  }
  function difficultyLevel(level,rate){
    return level?.id==='hell5'&&level.gear==null&&Number.isFinite(rate)&&rate>=1&&rate<=3?
      {...level,gear:rate,manual:true}:level;
  }
  function statsOf(entry,frontier,combat){
    const {item,tier,quality,refine,star,lap,stats,notes}=entry;
    if(item.starter)return;
    const type=weaponType(item);
    const enhanced=tier>10||entry.chapter4;
    const grade=enhanced?11:entry.raid?tier+1:tier;
    const refineFactor=canRefine(item)?1+refineSteps.slice(0,refine).reduce((a,b)=>a+b,0):1;
    if(refine&&!canRefine(item))notes.push('此部位不可精煉，已忽略精煉值。');
    // Raid difficulty excludes chapter upgrades and Boundless acquisition laps.
    // The affix multiplier only describes one random roll, never the whole piece.
    const difficulty=entry.raid;
    const whole=enhanced?1.08:difficulty?.gear??1;
    let factor=1.05**star*whole;
    const details=[];
    if(difficulty)details.push('副本品級 · T'+tier+' 按 '+grade+' 階計算。');
    if(difficulty?.gear===null)notes.push('地獄 V 整件倍率待確認，顯示基礎值 ×1。×2.3 僅用於一條難度詞綴。');
    else if(difficulty?.manual)notes.push('地獄 V 整件 ×'+whole+' 為手填試算。切換戰鬥模式後請確認面板倍率。');
    else if(difficulty||enhanced)details.push('整件 ×'+whole+'，已計入。');
    const affix=enhanced?1.3:difficulty?.affix;
    if(affix){
      const roll=(Math.min(10,tier)+1)*affix;
      details.push('難度詞綴 ×'+affix+'，隨機一條，例如主屬性 +'+Math.round(roll)+' 或暴擊率 +'+Number(roll.toFixed(1))+'%。範例為強化前數字，僅計入下方已選詞綴。');
    }
    if(details.length)entry.editionNote=details.join(' ');
    if(lap){
      const extra=frontier?.gradeFactors?.[lap-1];
      if([9,10,12].includes(tier)&&Number.isFinite(extra)){
        const rate=combat.limited?1+(extra-1)/2:extra;
        factor*=rate;
        notes.push('無際第 '+lap+' 周目參考 ×'+Number(rate.toFixed(4))+(combat.limited?'（'+combat.name+'只減半周目額外加成）':'')+'。實際開放與倍率待確認。');
      }else notes.push('周目倍率限無際 T9、T10，已忽略該設定。');
    }
    factor*=refineFactor;
    if(type){
      const attack=weaponStats(item,grade,quality,factor,!!difficulty);
      if(!attack){entry.reason='武器類型待確認';return;}
      merge(stats,attack);
      if(item.type==='拳刃'&&type==='短劍')notes.push('戰鬥登錄為短劍，依短劍計算。');
      if(item.type==='雙手杖')notes.push('戰鬥登錄為法杖，可搭配盾牌。');
      if(type==='樂器'||type==='鞭子')notes.push((type==='樂器'?'男性':'女性')+'角色限定。雙手武器強化開關待確認，採原始攻擊係數。');
      if([1722,13160].includes(item.id))notes.push('額外投射物的命中段數待確認，未計入。');
    }
    for(const [key,value] of Object.entries(innate[item.id]||{}))add(stats,key,value*factor);
    entry.mainLines=(item.stars||[]).map(line=>{
      const key=starKeys[line.name],value=line.value*grade*factor;
      if(key)add(stats,key,flat.has(key)?Math.round(value):value);
      return {...line,value:line.unit==='%'?Number(value.toFixed(1)):Math.round(value)};
    });
    applyRolls(entry,grade,factor,affix);
    if(item.id===2291||item.stars?.some(line=>line.name==='低血量傷害'))notes.push('低血量增傷未計入。');
  }

  // Each array inside a piece list describes alternatives for ONE piece.
  // Thresholds are cumulative. No conversion of HP or defense into damage.
  const classic=[
    ['angel','天使',1,[2355,2420,2116,5125],{luk:3,hp:5},{dr:3,flee:2},{general:5,hp:5,exp:5}],
    ['goibne','哥夫內',1,[5128,2354,2520,2419],{vit:5,hp:6},{dr:4},{hp:8,general:6,str:3}],
    ['valkyrie','女武神',1,[5171,2524,2421],{str:2,agi:2,vit:2,int:2,dex:2,luk:2},{general:8,crit:3,flee:3}],
    ['morpheus','摩菲斯',1,[5126,2648,2649],{int:5,dex:3},{general:8,elite:5}],
    ['diabolus','魔王',1,[5808,[2374,2375],2537,2433,2729],{general:4},{hp:6,dr:3},{crit:4,critical:10},{general:8,elite:8}],
    ['thanatos','冥府',8,[[5502,5371,5482,2290],15000,2425,[2732,2728,2638],18505],{crit:3},{critical:10},{general:6},{general:4,elite:8}],
    ['tsukuyomi','月詠',8,[5142,2327,2645,2747],{agi:4,luk:4},{flee:4,crit:3},{general:10}],
    ['sabbath','魔宴',8,[[5072,5066],5068,2536,2647,2432],{int:4,dex:3},{general:5},{elite:6},{general:5}],
    ['ifrit','炎魔',8,[5420,5421,2344,2554,2683],{str:4,vit:3},{hp:6},{general:6},{general:4,critical:8}],
    ['nightlord','夜之貴族',8,[5141,2331,2542,2407,2621],{hp:5},{dr:3,flee:2},{general:6},{general:4,hp:5}],
    ['hunter','獵魔人',8,[2258,2317,2426],{str:4,vit:4},{general:10,elite:6}],
    ['clocktower','時計塔',8,[5045,2342,2519,2788,2790],{dex:4,int:3},{crit:3},{general:6,exp:5},{general:4,elite:6}],
    ['fallenknight','墮落騎士團',9,[5162,[2319,2315],2266,2408],{str:5,vit:5},{hp:8,general:4},{general:10,elite:8}],
    ['cathedral','聖堂',9,[[5093,2206],[2318,2334],2508,2125],{int:5,dex:5},{dr:4,general:4},{general:10,elite:6,hp:6}],
    ['ankou','死神',10,[5170,2364,2529,2423,2718],{crit:4},{critical:12},{general:10,elite:6},{general:8,elite:6}],
    ['sealed','封印聖域',10,[[2366,2365],2286,2546,2422,2109],{hp:8},{dr:5},{general:10,int:5},{general:8,elite:10}],
    ['sand_dynasty','沙之王朝',11,[5166,2388,2577,2459,2675],{crit:5},{critical:15},{general:12,elite:8},{general:10,elite:8}],
    ['frostbound','冰原長夜',10,[2283,15036,2574,2475,2883],{hp:6,vit:4},{dr:4},{general:10,elite:6},{general:8,critical:10}],
    ['lunarfair','新春聚會',10,[5271,15039,2578,2478,2887],{crit:4,luk:4},{critical:12},{general:10,elite:6},{general:8,exp:5}]
  ];
  const label={general:'傷害',elite:'對頭目與菁英傷害',crit:'暴擊率',critical:'暴擊傷害',hp:'最大 HP',dr:'減傷',hpPct:'最大 HP',reduction:'減傷',exp:'經驗值',flee:'閃避'};
  function describe(bonus){
    return Object.entries(bonus).map(([k,v])=>flat.has(k)?k.toUpperCase()+' +'+v:label[k]+' +'+v+'%').join('、');
  }
  const boundless={
    south_sea:{3:{critical:12},4:{general:13,elite:16.5},5:{general:11,elite:16.5}},
    b1_lava:{4:{general:16,elite:32}},b1_marsh:{4:{general:16,elite:32,crit:3}},
    b1_relic:{4:{general:16,elite:32}},
    b1_phantom:{2:{int:4,dex:4,haste:100*5/95},3:{repeat:8},4:{general:16,elite:32}}
  };
  function makeSets(frontier){
    const sets=classic.map(([id,name,min,groups,...bonus])=>({id,name:name+'套裝',min,
      pieces:groups.map(g=>[g].flat()),tiers:bonus.map((b,i)=>({pieces:i+2,effect:describe(b),
        stats:Object.fromEntries(Object.entries(b).filter(([key])=>!['hp','dr','flee','exp'].includes(key)))}))}));
    for(const {id,name,pieces,bonus,region,stages} of frontier?.sets||[]){
      sets.push({id,name,min:12,pieces,region,stages,tiers:bonus.map(b=>({...b,stats:boundless[id]?.[b.pieces]||{}}))});
    }
    return sets;
  }
  function evaluateSets(all,entries,stats){
    const worn=new Map();
    for(const {id,tier,reason} of entries)if(!reason)worn.set(id,Math.max(tier,worn.get(id)||0));
    const sets=[];
    for(const {id,name,min,pieces,tiers,region,stages} of all){
      if(!pieces.some(group=>group.some(i=>worn.has(i))))continue;
      const eligible=i=>worn.get(i)>=min&&(min!==11||worn.get(i)===11);
      const count=pieces.filter(group=>group.some(eligible)).length;
      const requirement=min===12?'限 T10・無際':min===11?'限 T10・第五章':min===1?'不限階級':'T'+min+' 以上';
      const bonus={};
      const progress=tiers.map(t=>{
        const active=count>=t.pieces;
        if(active)merge(bonus,t.stats);
        return {...t,active};
      });
      merge(stats,bonus);
      sets.push({id,name,count,requirement,tiers:progress,stats:bonus,pieces,region,stages});
    }
    return sets;
  }
  // Only specific T10 drops and exchanges qualify. The base item templates
  // shared with other equipment must never grant membership by themselves.
  const hellSources={drop:'地獄 V 首領掉落',exchange:'地獄 V 兌換',other:'其他來源（不計件）'};
  function hellSets(frontier){
    return (frontier?.hellSets||[]).map(({id,name,pieces,bonus})=>({
      id,name,hell:true,min:10,pieces:pieces.map(id=>[id]),tiers:bonus
    }));
  }
  function hellBonus(frontier,ids,settings={},all=hellSets(frontier)){
    const worn=new Set(ids),sets=[],stats={},raw={};
    const combat=battle(settings);
    const limited=combat.limited;
    for(const {id,name,pieces,tiers} of all){
      const count=pieces.filter(group=>group.some(k=>worn.has(k))).length;
      if(!count)continue;
      const bonus={};
      const progress=tiers.map(t=>{
        const active=count>=t.pieces;
        if(active)for(const [key,value] of Object.entries(t.stats)){
          // Cap the total from all three sets only. Credit each active
          // threshold with its marginal contribution to avoid double HP.
          const cap=frontier.hellCap[key],before=raw[key]||0;
          add(raw,key,value);
          const delta=Math.min(raw[key],cap)-Math.min(before,cap);
          add(bonus,key,limited&&!flat.has(key)?delta/2:delta);
        }
        return {...t,active};
      });
      merge(stats,bonus);
      sets.push({id,name,hell:true,pieces,count,tiers:progress,stats:bonus,requirement:'限地獄 V 首領掉落或兌換的 T10 部件'});
    }
    const capped=Object.keys(raw).filter(k=>raw[k]>frontier.hellCap[k]);
    return {sets,stats,capped,limited};
  }
  function create({items,frontier,raidTiers={},raidLevels=[],skills=[]}){
    const skillIds=new Set(skills.map(s=>s.id).filter(id=>id&&id!=='frost_diver'));
    const cleanRolls=raw=>normalizeRolls(raw,skillIds);
    function versionName(piece){
      const raid=piece.raid||raidLevels.find(level=>level.id===piece.difficulty);
      return piece.chapter4?'T10・第四章':piece.tier===12?'T10・無際':piece.tier===11?'T10・第五章':
        'T'+piece.tier+(raid?'・'+raid.label:'');
    }
    const byId=new Map(items.map(i=>[i.id,i])),all=makeSets(frontier),hell=hellSets(frontier);
    function options(slot,job,selected=[]){
      if(slot==='盾牌'&&selected.some(r=>{
        const item=byId.get(Number(r.id));
        return (r.slot||item?.slot)==='武器'&&isTwoHanded(item)&&allowed(item,job);
      }))return [];
      return items.filter(item=>fits(item,slot,job));
    }
    const within=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
    function compute(selected=[],job,settings={}){
      const combat=battle(settings);
      const entries=[],stats={},notes=[],used=new Set();
      for(const row of selected){
        const id=Number(row.id),item=byId.get(id);
        const slot=row.slot||(item?.slot==='飾品'?(used.has('飾品1')?'飾品2':'飾品1'):item?.slot);
        const tier=Number(row.tier??(item?.hellSet?10:1)),quality=Number(row.quality??0),star=Number(row.star??0),
          refine=Number(row.refine??0),lap=Number(row.lap??0);
        const entry={id,item,slot,tier,quality,refine,star,lap,stats:{},notes:[],reason:'',sockets:0};
        entry.rolls=cleanRolls(row.rolls);
        if(row.chapter4===true)entry.chapter4=true;
        if(row.difficulty)entry.raid=difficultyLevel(raidLevels.find(level=>level.id===row.difficulty),row.hellMultiplier);
        if(item?.hellSet)entry.hellSource=row.hellSource??'drop';
        if(Number.isInteger(row.holes))entry.holes=row.holes;
        entries.push(entry);
        if(!item)entry.reason='裝備資料待確認';
        else if(!fits(item,slot,job))entry.reason='目前的職業或部位無法使用此裝備';
        else if(used.has(slot))entry.reason='此部位已有裝備';
        else if(entry.chapter4&&(tier!==10||lap||row.difficulty||item.starter||item.hellSet))entry.reason='第四章強化限 T10，不能疊加副本難度或無際周目';
        else if(row.difficulty&&(!entry.raid||!raidTiers[id]?.includes(tier)||lap||item.hellSet||item.starter))entry.reason='副本難度限對應擲骰階級，不能疊加無際周目';
        else if(item.hellSet&&(tier!==10||lap!==0||typeof entry.hellSource!=='string'||!Object.hasOwn(hellSources,entry.hellSource)))entry.reason='地獄套裝限 T10，不套用無際周目。請確認裝備來源。';
        else if(!within(tier,1,12)||!within(quality,0,4)||!within(refine,0,10)||!within(star,0,10)||!within(lap,0,6))entry.reason='裝備階級、品質或強化數值無效';
        else used.add(slot);
      }
      const main=entries.find(e=>!e.reason&&e.slot==='武器')?.item;
      for(const entry of entries){
        const {slot,item,quality}=entry;
        if(!entry.reason&&slot==='盾牌'&&isTwoHanded(main))entry.reason='雙手武器已佔用副手';
        if(!entry.reason){
          statsOf(entry,frontier,combat);
          if(!entry.reason){
            if(entry.hellSource==='other')entry.notes.push('其他來源僅模擬同外觀，未計入地獄套裝。');
            entry.sockets=item.starter?0:item.slot==='武器'?quality:[0,0,1,1,2][quality];
            merge(stats,entry.stats);
          }
        }
        for(const message of entry.notes)notes.push(item.name+' · '+message);
      }
      const sets=evaluateSets(all,entries,stats);
      const ids=entries.filter(e=>!e.reason&&e.hellSource&&e.hellSource!=='other').map(e=>e.id);
      if(ids.length){
        const result=hellBonus(frontier,ids,settings,hell);
        sets.push(...result.sets);
        merge(stats,result.stats);
        if(result.capped.length)notes.push('地獄套裝合計已封頂 · '+result.capped.map(k=>label[k]||k.toUpperCase()).join('、')+'。');
        if(result.sets.some(s=>s.count>=2)&&combat.limited)notes.push(combat.name+'中地獄套裝百分比加成減半，六圍全額計入。');
      }
      const validMain=entries.find(e=>!e.reason&&e.slot==='武器')?.item;
      const off=entries.find(e=>!e.reason&&e.slot==='盾牌')?.item;
      const grip=isTwoHanded(validMain)?'two':off?.slot==='武器'?'dual':off?'shield':'single';
      const blocked=validMain?.starter?'初始武器不能鍛造':off&&!validMain?'缺少主手武器':
        grip==='dual'&&off?.starter?'副手為初始武器，雙刀增傷待確認':'';
      const hands=validMain||off?{grip,blocked}:null;
      const pieces=entries.filter(e=>!e.reason&&e.raid?.id==='hell5');
      const raidNote=[pieces.some(e=>e.raid.gear===null)?'推估 · 地獄 V 整件倍率待確認，未填的裝備以基礎值 ×1 計算輸出。':'',
        pieces.some(e=>e.raid.manual)?'手填試算 · 地獄 V '+pieces.filter(e=>e.raid.manual).map(e=>e.slot+' ×'+e.raid.gear).join('、')+'。':''].filter(Boolean).join(' ');
      return {stats,sets,entries,notes,hands,...(raidNote?{raidNote}:{}),element:validMain?elements[validMain.element]||'neutral':''};
    }
    return {slots,options,compute,cleanRolls,isTwoHanded,canRefine,weaponType,versionName,difficultyLevel,sets:all.concat(hell)};
  }
  const fixedBonuses=id=>({...innate[id]});
  return {create,battle,modes,sources,functions,limits,listedJobs,canEquip:allowed,weaponBase,weaponStats,hellBonus,hellSources,fixedBonuses,isTwoHanded,difficultyLevel,rateChoices,catchUpRate};
})();
if(typeof module==='object'&&module.exports)module.exports=HansGear;
