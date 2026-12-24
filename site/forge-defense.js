'use strict';

// HANS V0.31.1. Per-item contributions only. Do not count the catalogue's
// descriptive base.def, class stats, set bonuses, card effects or unselected random affixes.
const HansDefense=(()=>{
  const baseDef={'盔甲':4,'盾牌':3,'頭飾（上）':2,'披肩':2,'鞋子':2,
    '頭飾（中）':0,'頭飾（下）':0,'飾品':0,'武器':0};
  const perTier={'護甲':'armor','最大 HP':'hp','減傷':'dr','每秒回復 HP':'regen',
    '閃避':'flee','移動速度':'move','肉類回復量':'potion'};
  // hp is flat HP, armor is flat damage absorption and regen is HP/sec.
  // hpPct, dr, flee, move and potion are percentage points.
  // Only bonuses surviving the game's item and drop-table overrides remain.
  const fixed={
    5017:{armor:2},2251:{regen:.5,potion:20},2280:{armor:1,flee:3},2214:{move:5},
    2311:{hp:60,dr:4},2320:{hp:20},2353:{hp:50,regen:.6,armor:1},
    2335:{flee:4,move:3},2307:{armor:1,hp:40},2515:{move:5,flee:3},
    2418:{hp:70,move:3},2115:{armor:2,dr:4},2614:{hp:40},2679:{hp:50},
    22847:{hpPct:8,armor:3,dr:5},1558:{regen:.6},1950:{move:3}
  };
  const steps=[.04,.04,.04,.04,.06,.06,.06,.12,.12,.12];
  const canRefineSlot=slot=>baseDef[slot]>0||slot==='武器';
  const refineFactor=level=>1+steps.slice(0,level).reduce((a,b)=>a+b,0);
  const limited=new Set(['pvp','worldBoss','battlefield']);
  const valid=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  function defenseBase(item,tier,grade,enhanced,raid){
    const secret=item.id===2357||item.id===2410;
    const defGrade=secret&&!enhanced&&!raid?Math.min(tier+1,tier<=3?3:tier<=8?8:10):grade;
    return baseDef[item.slot]*defGrade;
  }
  function stats(item,row={},frontier,mode='normal',raidFactor=1){
    const stats={},notes=[];
    const result={stats,notes};
    if(!item||!Object.hasOwn(baseDef,item.slot)){
      notes.push('裝備部位待確認，未計入防具數值。');
      return result;
    }
    if(item.starter)return result;
    const tier=Number(row.tier??1),star=Number(row.star??0),refine=Number(row.refine??0),
      quality=Number(row.quality??0),lap=Number(row.lap??0);
    if(!valid(tier,1,12)||!valid(star,0,10)||!valid(refine,0,10)||!valid(quality,0,4)||!valid(lap,0,6)){
      notes.push('裝備階級、品質或強化數值無效，未計入防具數值。');
      return result;
    }
    // The viewer's tier codes 11 and 12 denote the enhanced Chapter 5 and
    // Boundless T10 variants, with an active difficulty affix. Quality scales
    // weapon attack only. The secret-item grade increase affects base DEF only.
    const enhanced=tier===11||tier===12||row.chapter4;
    const raid=!!row.raid;
    const grade=enhanced?11:raid?tier+1:tier;
    const refinable=canRefineSlot(item.slot);
    if(refine&&!refinable)notes.push('此部位不可精煉，已忽略精煉值。');
    const enhance=refinable?refineFactor(refine):1;
    let scale=1.05**star*(enhanced?1.08:(row.raid?.gear??raidFactor));
    if(lap){
      const rate=frontier?.gradeFactors?.[lap-1];
      if(![9,10,12].includes(tier))notes.push('周目倍率限無際 T9、T10，未套用。');
      else if(!Number.isFinite(rate)||rate<1||rate>3||mode!=='normal'&&!limited.has(mode)){
        notes.push('無際周目倍率或戰鬥模式待確認，未套用周目加成。');
      }else{
        scale*=limited.has(mode)?1+(rate-1)/2:rate;
        notes.push('採用無際周目參考倍率，伺服器實際開放與倍率待確認。');
      }
    }
    scale*=enhance;
    const def=Math.round(defenseBase(item,tier,grade,enhanced,raid)*scale*10)/10;
    if(def)stats.def=def;
    const raw={...fixed[item.id]};
    // ★ lines are present at zero stars. Their base grows with grade. The
    // selected star count increases both these lines and fixed bonuses.
    for(const line of item.stars||[]){
      if(!Object.hasOwn(perTier,line.name))continue;
      if(!Number.isFinite(line.value)){
        notes.push(line.name+'數值待確認，未計入該項加成。');
        continue;
      }
      const key=perTier[line.name];
      raw[key]=(raw[key]||0)+grade*line.value;
    }
    for(const [key,value] of Object.entries(raw))if(value)stats[key]=Number((value*scale).toFixed(10));
    // Typed affixes are final item values, not pre-enhancement rolls.
    for(const key of ['armor','flee','move','hpFlat']){
      const n=row.rollInfo?.utility[key],stat=key==='hpFlat'?'hp':key;
      if(n)stats[stat]=(stats[stat]||0)+n;
    }
    return result;
  }
  const fixedBonuses=id=>({...fixed[id]});
  return {stats,fixedBonuses,canRefineSlot,refineFactor,defenseBase};
})();
if(typeof module==='object'&&module.exports)module.exports=HansDefense;
