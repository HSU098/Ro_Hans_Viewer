'use strict';

// HANS V0.29.0。限遠征首領的一般直擊，未計補師、護盾、機關和伺服器臨時修正。
const HansRaid=(()=>{
  const stages=new Map();
  function phase(stage,id,name,rule){
    if(!stages.has(stage))stages.set(stage,new Map());
    stages.get(stage).set(id,{name,rule});
  }
  // 同一擊可符合多項特性。只有驚駭森靈皇后的三系判定互斥。
  phase('raid_r1','base','魔法 −80%',a=>a.magic?0.2:1);
  phase('raid_r2','base','近戰 −80% · 遠程 ×1.5',a=>(a.melee?0.2:1)*(a.ranged?1.5:1));
  phase('raid_r3','base','單體 −85% · 範圍 ×1.3',a=>(a.single?0.15:1)*(a.area?1.3:1));
  function resistance(physical,holy){
    return a=>a.shadow?0:(a.magic?1:physical)*(a.holy?Math.min(holy,a.cap):1);
  }
  phase('raid_r4','base','暗免疫 · 物理 −50% · 聖 ×1.6',resistance(.5,1.6));
  phase('raid_r5','red','紅色 · 近戰以外 −90%',a=>a.lane==='melee'?1:.1);
  phase('raid_r5','yellow','黃色 · 遠程以外 −90%',a=>a.lane==='ranged'?1:.1);
  phase('raid_r5','blue','藍色 · 魔法以外 −90%',a=>a.lane==='magic'?1:.1);
  phase('raid_r5','green','綠色 · 全部 −50%',()=>.5);
  phase('raid_r6','base','暗免疫 · 物理 −90% · 聖 ×1.5',resistance(.1,1.5));
  const reaper=a=>(a.ranged?0.5:1)*(a.magic?0.5:1)*(a.melee?1.3:1);
  phase('raid_r7','normal','一般階段',reaper);
  phase('raid_r7','ethereal','虛化 · 物理再減 95%',a=>reaper(a)*(a.magic?1:.05));
  for(const half of [false,true]){
    for(const magic of [false,true]){
      const id=(magic?'magic':'physical')+(half?'_half':'');
      const name=(magic?'魔法':'物理')+' −95% · '+(half?'HP ≤ 50% · 遠程 ×1.3':'HP > 50%');
      phase('raid_r8',id,name,a=>(a.magic===magic?0.05:1)*(half&&a.ranged?1.3:1));
    }
  }

  // 依首領特性實際使用的分類整理。同時有近戰和遠程標記、無單體或範圍標記都可能發生。
  const skills=new Map(),jobs=new Map();
  function group(tags,ids){
    const profile=Object.fromEntries(tags.split(' ').map(tag=>[tag,true]));
    for(const id of ids.split(' '))skills.set(id,profile);
  }
  group('melee single','bash envenom heel_drop pierce chain_combo sonic_blow intimidate steal_coin');
  group('melee area','magnum sword_dance sand_attack fan_of_knives cart_revolution zeny_rain tornado_kick roundhouse spread_attack desperado brandish_spear dissonance combo_finish grimtooth raid axe_tornado rush_quake greed ore_discovery solar_burst full_moon_kick');
  group('melee ranged','shield_bash spear_boomerang shield_boomerang axe_boomerang');
  group('magic ranged','firebolt coldbolt lightning soul_strike earth_spike esma');
  group('magic ranged area','napalm thunderstorm flaming_petals meteor_storm fire_pillar storm_gust lord_of_vermilion heavens_drive estin');
  group('magic ranged single','frost_diver jupitel_thunder estun atk_rod');
  group('ranged single','double_strafe retreat arcane_shot shuriken kunai triple_action rapid_shower tracking beast_strafing arrow_vulcan');
  group('ranged area','arrow_shower fire_arrow ground_drift');
  group('area','arrow_rain');
  group('ranged','arrow_repel huuma phantasmic_arrow');
  group('magic ranged holy','holy_light');
  group('melee single holy','holy_smite holy_cross');
  group('melee ranged single','throw_stone finger_offensive venom_knife acid_terror');
  group('magic melee area','lightning_strike frost_nova');
  group('melee area holy','grand_cross');
  group('magic melee area holy','benedictio');
  group('magic ranged area holy','magnus_exorcismus');
  // 天使之光每跳沿用法陣的技能分類。首領把持續型計入近戰，地面詠唱另計遠程。
  group('magic melee ranged area holy','signum_crucis');
  group('melee','falling_star');
  group('melee area','poison_bomb');
  // 鐵蒺藜是地面持續型，沒有詠唱標記，首領沿用近戰與範圍。
  group('melee area','caltrops');
  group('third','dark_claw');
  group('third','auto_shadow_spell');
  group('physical','hindsight');
  // V0.34.0 expedition flags. A persistent zone also carries the legacy aura bit.
  group('melee area','demoralizing_shout cart_rush vending counter_kick auto_counter shield_charge claymore_trap graffiti demonstration summon_flora warmth_sun');
  group('magic melee ranged area','fire_wall volcano deluge');
  group('magic','sight');
  group('magic holy','ruwach');
  group('magic melee area holy','heal decrease_agi sanctuary');
  group('magic melee ranged area holy','aqua_benedicta');
  group('melee single','mammonite charge_attack bowling_bash asura_strike back_stab new_moon_kick sn_breakthrough');
  group('ranged','blitz_beat');
  group('melee','call_spirits call_homunculus');
  group('third','epiclesis oratio highness_heal hells_plant mandragora_howl spirit_charm shadow_warrior flame_launcher silver_sniper cold_slower reverberation warg_strike electric_shocker dragon_tail dragon_breath dragon_howling fatal_menace feint_bomb reproduce masquerade elemental_spirit vacuum_extreme fire_walk soul_curse curse_explosion soul_explosion flash_kick nova_explosion gravity_control howling_of_lion summon_spheres frost_misty');

  // 三轉技能對首領按當前職業歸為單體。封印神殿的蠅巢屬機關，另有判定。
  group('third','adoramus judex cart_cannon cart_tornado spore_explosion acid_demonstration rolling_cutter cross_ripper_slasher cross_impact swirling_petal kunai_explosion kunai_splash cross_slash arms_cannon vulcan_arm severe_rainstorm metallic_sound great_echo arrow_storm cluster_bomb aimed_bolt fire_dance round_trip crimson_marker hammer_of_god howling_mine cannon_spear earth_drive shield_press genesis_ray ignition_break wind_cutter hundred_spear triangle_shot varetyr_spear psychic_wave diamond_dust espa eswhoo prominence_kick star_emperor_advent skynet_blow rampage_blaster tiger_cannon knuckle_arrow comet crimson_rock jack_frost tetra_vortex');
  for(const [category,ids] of [
    ['melee','swordsman thief merchant taekwon knight crusader monk assassin rogue blacksmith alchemist star_gladiator genetic guillotine_cross mechanic royal_guard rune_knight shadow_chaser star_emperor sura'],
    ['magic','mage acolyte wizard sage priest soul_linker arch_bishop sorcerer soul_reaper warlock'],
    ['ranged','archer ninja gunslinger hunter bard kagerou minstrel ranger rebellion']
  ])for(const id of ids.split(' '))jobs.set(id,category);
  jobs.set('super_novice','melee');

  function phases(stageId){
    return Array.from(stages.get(stageId)??[],([id,{name}])=>({id,name}));
  }
  const elements=new Set('neutral fire water wind earth holy shadow dark poison ghost undead'.split(' '));
  // 啟用屬性系統時，可傳入該擊的實際攻擊屬性及元素倍率上限。靜態值不推測武器或轉換器。
  function factor(stageId,phaseId,skillId,jobId,options){
    const {element,cap=3}=options??{};
    const stage=stages.get(stageId);
    const state=stage?.get(phaseId===''||phaseId==null?'base':phaseId);
    const profile=skills.get(skillId),job=jobs.get(jobId);
    if(!state||!profile||(!job&&(profile.third||jobId!=null)))return null;
    if(element!=null&&(!elements.has(element)||!Number.isFinite(cap)||cap<1||cap>3))return null;
    const attack=profile.third?{single:true,magic:job==='magic',melee:job==='melee',ranged:job!=='melee'}:{...profile};
    attack.magic=!!attack.magic;
    attack.lane=attack.magic?'magic':attack.melee?'melee':'ranged';
    attack.cap=element==null?3:cap;
    if(element!=null)attack.holy=element==='holy';
    attack.shadow=element==='shadow'||element==='dark';
    return state.rule(attack);
  }
  return {phases,factor};
})();
if(typeof module==='object'&&module.exports)module.exports=HansRaid;
