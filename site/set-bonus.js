'use strict';
// Only effects that change the selected skill's own hit or cooldown belong here.
// Tiers report membership independently of a stage restriction or a temporary buff.
const HansSetBonus=(()=>{
  const catalog=typeof module==='object'&&module.exports?require('./sets.js'):createSets;
  const gear=typeof module==='object'&&module.exports?require('./gear-bonus.js'):HansGear;
  const {check}=catalog();
  const regions={S12:'熔岩谷',S13:'風暴沼澤',S14:'聖骸遺跡',S15:'幽冥幻境'};
  const stageRegions={lava:'熔岩谷',marsh:'風暴沼澤',relic:'聖骸遺跡',phant:'幽冥幻境'};
  const noStrike='僅影響卡片機制，未計入本次技能傷害。';
  const fmt=n=>Number(n.toFixed(4));

  function evaluate(sets,entries,settings={}){
    const {toggles={},region=false,stageId='',regionName=''}=settings;
    const {id:mode,limited,boss,name:modeName}=gear.battle(settings);
    const selected=new Map();
    for(const {card,index=0} of entries){
      if(!selected.has(card.id)||index>selected.get(card.id).index)selected.set(card.id,{card,index});
    }
    // Hero aliases occupy the same mechanism slot as their base card.
    const members=new Map(selected);
    for(const [hero,base] of [[4640,4392],[4641,4354],[4643,4242],[4644,4342],[4651,4352]]){
      if(selected.has(hero))members.set(base,selected.get(hero));
    }
    const value=id=>{
      const entry=selected.get(id);
      return entry?.card.setValues?.[entry.index];
    };
    const stage=stageId?stageRegions[/^(?:dboss_)?bd1_(lava|marsh|relic|phant)_(?:f1|b)$/.exec(stageId)?.[1]]:regionName;
    const stats={},rows=[];
    let multiplier=1,cooldownMultiplier=1;
    const k=limited?0.5:1;
    for(const s of sets){
      const counted=s.id==='S2'||s.id==='S7'?members:selected;
      if(!s.cards.some(id=>counted.has(id)))continue;
      const {id,name}=s;
      const {count,unit,hint,tiers}=check(s,counted);
      const active=tiers.some(t=>t.active);
      const controls=[],notes=[],groups=new Set();
      const row={id,name,count,unit,active,tiers,hint,controls,multiplier:1};
      // Grouped checkboxes model mutually exclusive moments in time. Ignore stale
      // toggles if a set was removed or the target has changed.
      function condition(key,label,percent,group){
        if(!Number.isFinite(percent)){
          notes.push(label+'的數值待確認，未計入。');
          return;
        }
        const checked=toggles[key]===true&&(!group||!groups.has(group));
        const rate=(percent>=0?'+':'−')+fmt(Math.abs(percent))+'%';
        controls.push({key,label:label+'　傷害 '+rate,checked,...(group?{group}:{})});
        if(checked){
          if(group)groups.add(group);
          row.multiplier*=1+percent/100;
        }
      }
      if(s.levels){
        const main=s.cards[0],entry=selected.get(main),level=s.levels[entry?.index??0];
        row.hint=entry?'主卡 '+(level?.level||'等級待確認'):'尚缺主卡 #'+main+'，顯示原卡效果。';
        tiers[0].effect=level?.effect||'等級效果待確認';
        if(active){
          switch(main){
            case 4367:
              condition(id,'鷹眼已達距離上限（相距 10 公尺以上）',value(main));
              break;
            case 4485:
              if(boss)condition(id,'頭目帶有永夜標記（7 秒）',value(main));
              else notes.push('永夜僅標記頭目或菁英。請選擇指定頭目。');
              notes.push('永夜擴散與回打屬於卡片傷害，未計入技能傷害。');
              if(mode==='worldBoss')notes.push('世界王沿用原擴散效果，不累積暴擊傷害或回打。');
              break;
            case 4487:
              notes.push('焰王可跨卡等啟動。封印伊夫決定套裝基礎比例，伊夫提供烈焰之魂的爆率係數。');
              notes.push('地獄火柱直傷與兩筆燃燒另計，未計入技能傷害。');
              if(mode==='worldBoss')notes.push('世界王保留焰王的基礎比例，不套用暴擊率加成與冷卻累積。');
              else if(s.note)notes.push(s.note);
              break;
            case 4490:
              condition(id,'閃避後 4 秒內',value(main));
              break;
            case 4993:
              condition(id,'晝長已累積至上限',value(main)*k);
              if(limited)notes.push(modeName+'的晝長增傷上限減半。');
              notes.push(mode==='worldBoss'?'世界王須晝長疊滿才能觸發冰暴。':'開場即可觸發冰暴，威力從 80% 起，第 5 層達 100%。');
              notes.push('冰暴屬於卡片傷害，未計入技能傷害。');
              break;
            case 4995:
              notes.push('實戰紅包間隔由 20 秒縮為 15 秒，增傷及強化命中依主卡等級。');
              break;
            case 4997:
              for(let n=1;n<=3;n++)condition(id+'-'+n,'大吉供品 '+n+' 層（8 秒）',value(4376)*n*2*k,id);
              notes.push('依嗒妮小姐卡片的等級計算，供品增傷加倍。'+(limited?modeName+'再減半。':''));
              notes.push('火山爆竹屬於卡片傷害，未計入技能傷害。');
              if(mode==='worldBoss')notes.push('世界王爆竹傷害減半，不套用暴擊率加成、累積或回打。');
              break;
            case 27328:
              condition(id,'假設英靈交替已開放且在 6 秒增傷期',value(main)*1.3*k);
              notes.push('實際開放狀態待確認。僅計本次增傷，濺射另計。'+(limited?modeName+'增傷減半。':''));
              break;
            default:
              notes.push(noStrike);
              if(s.note)notes.push(s.note);
          }
        }
      }else if(id==='S8'){
        // Mad card costs scale separately from the permanent stat lines.
        const cost=count>=5?0:count>=3?0.5:1;
        if(count>=5)row.hpPct=-15;
        if(selected.has(4686)&&cost){
          cooldownMultiplier=1+0.08*cost;
          notes.push('瘋●邪惡箱使技能最終冷卻 +'+8*cost+'%，不改變單段傷害。');
        }
        if(selected.has(4684)){
          condition('bull','瘋●牛頭人變身中（7 秒）',value(4684),'bull');
          if(cost)condition('bull-end','瘋●牛頭人變身結束後 3 秒內',-20*cost,'bull');
        }
        if(selected.has(4687)&&cost)condition('standing','瘋●黑狐站定至少 0.5 秒',-15*cost);
        if(count>=7){
          condition('rage','狂氣達 100 點後狂暴中（8 秒）',50*k,'rage');
          condition('rage-end','狂暴結束後虛弱中（3 秒）',-30,'rage');
          if(limited)notes.push(modeName+'狂暴增傷減半。');
        }
        if(active)notes.push(cost?'瘋●卡的代價減半，卡片基礎屬性不變。':'取消瘋●卡原有代價，最大 HP −15%。');
      }else if(id==='S2'){
        notes.push('齊爾-D-01 卡片不列入此套裝。擊殺退還的冷卻僅適用於非普攻、非環繞的職業技能，卡片內部冷卻不變。');
        if(count>=5)notes.push(limited?modeName+'不觸發套裝超頻。':'每 60 秒超頻 10 秒。雙子同步、變異之軀、巨像踐踏與機甲反震由 10 次降為 5 次。新啟動的殘影冷卻由 5 秒縮至 2.5 秒，憤怒化身需受擊 7 次，冷卻 17.5 秒。猛瑪仍需 8 次命中。');
      }else if(active){
        if(regions[id]){
          const allowed=!limited&&stage===regions[id];
          if(!allowed)notes.push('僅限'+regions[id]+'，目前未套用。');
          else if(id==='S14'){
            row.hpPct=count>=6?10:6;
            notes.push('最大 HP +'+row.hpPct+'%，影響實戰模擬中的猛瑪踐踏。');
          }else if(id==='S15'){
            // HANS converts this reduction to an additive haste contribution.
            stats.haste=4/0.96;
            notes.push('幽冥幻境內急速 +'+fmt(stats.haste)+'%，只影響冷卻。時間停滯期間的動態變化未計入。');
          }else notes.push('防禦與生存效果不改變本次傷害。');
        }else if(id==='S16'||id==='S17'){
          notes.push(region&&!limited?'鑰匙、獎勵與減傷未折算為技能增傷。':'僅限無際篇章，當前未套用。');
          if(id==='S17')notes.push('減傷另須啟用屬性系統。');
        }else if(id==='S1'){
          condition('S1-break','目標受到實驗技碎甲（6 秒）',10*k);
          if(count>=6)condition(id,'六招實驗技施放完畢後 10 秒內',20*k);
        }else if(id==='S3'&&count>=5){
          condition(id,'沙暴期間（8 秒）',15*k);
        }else if(id==='S6'&&count>=4){
          condition(id,'魔王形態（10 秒）',25*k);
        }else if(id==='S10'){
          const own=selected.has(4590);
          condition(id,'目標夢魘已滿 6 層且仍在增傷期',(own?value(4590):10)*k);
          if(own)notes.push('依噩夢死神卡片的等級取代套裝增傷，兩者不疊加。');
        }else if(id==='S7'){
          notes.push('猛瑪、變異之軀、巨像踐踏、機甲反震共用巨獸層數。每次刷新 8 秒，滿層不消耗。');
        }else if(id==='S9'){
          notes.push('減傷、護盾、回血或餘震不改變本次技能傷害。');
        }else notes.push(noStrike);
        if(limited&&controls.length)notes.push(modeName+'套裝增傷減半。');
      }
      if(active){
        const context={
          S1:'實驗技直接傷害',S3:'流沙傷害',S4:'尚未建模的強化卡攻擊',
          S8:'其他敵人受到的傷害',
          S10:'傳播距離與多目標傷害',S15:'時間停滯期間的變化',
          'pair-4367':'獵鷹追擊', 'pair-4485':'永夜擴散及回打',
          'pair-4993':'冰暴','pair-4995':'額外爆竹',
          'pair-4997':'火山爆竹'
        }[id];
        if(id==='S2')row.coverage=count<5?'僅達 3 件，尚未啟動超頻。指定召喚物與砲台上限已加 1。':limited?'本模式停用超頻。':'已計可模擬的小王卡超頻，其他小王卡待確認。';
        else if(id==='pair-4488')row.coverage='提高亡魂上限。若假設被擊殺的小怪有印記，死亡時增補亡魂並估算首輪共鳴。';
        else if(id==='S5')row.coverage='實戰每 15 秒孵一隻兵蟻。7 件須含蟻后，才套用額外上限與蟻群機率。';
        else if(id==='pair-4490')row.coverage='閃避後 4 秒內前三次命中追加狐火。第一跳打原目標，其他跳只打不同敵人。';
        else if(id==='pair-27328')row.coverage='啟用待確認。假設啟用時，英靈交替的增傷與濺射係數各乘 1.3，濺射只打周圍。';
        else if(id==='pair-4996')row.coverage='踐踏半徑由 3 增至 4.5 公尺，冰霜新星連鎖傷害待確認。';
        else if(id==='S7')row.coverage=count<4?'3 件僅疊層，4 件才能觸發餘震。':'滿 10 層後的下一次震擊追加 50% 傷害，冷卻 8 秒。'+(limited?'此模式餘震比例減半。':'');
        else if(id==='pair-4487')row.coverage='實戰依兩張卡各自等級計算火柱與燃燒。';
        else if(['pair-4516','pair-4526','pair-27360','pair-300019'].includes(id))row.coverage='啟用待確認。選「假設已啟用」時，主卡指定效果按 1.3 倍計，不計其他目標濺射。';
        else if(id==='S11')row.coverage='實戰依 2／3 張估算 25%／50% 追加機率。死亡翻滾只在最後一口後追加一次，按單口傷害計。';
        else if(id==='S6'&&count>=4)row.coverage='實戰從第 90 秒起，每 90 秒估算 10 秒魔王形態。';
        else if(context)row.coverage=context+'待確認，未自動計入。';
        else if(s.levels)row.coverage='套裝追加輸出待確認，未計入 DPS。';
        else if(['S9','S12','S13','S16','S17'].includes(id))row.coverage='未折算為直擊增傷。';
        else if(id==='S14')row.coverage='符合區域限制時依件數計入最大 HP 加成。';
      }
      row.note=notes.join('');
      rows.push(row);
      multiplier*=row.multiplier;
    }
    return {rows,stats,multiplier,cooldownMultiplier};
  }
  return {evaluate};
})();
if(typeof module==='object'&&module.exports)module.exports=HansSetBonus;
