'use strict';
const HansOutfit=(()=>{
  const node=typeof module==='object'&&module.exports;
  const cards=node?require('./loadout.js'):HansCards;
  const sets=node?require('./set-bonus.js'):HansSetBonus;
  const Gear=node?require('./gear-bonus.js'):HansGear;
  const attributes=['str','agi','vit','int','dex','luk'];
  const labels={atk:'ATK',matk:'MATK',crit:'爆擊率',critical:'爆傷',general:'全域傷害',elite:'頭目與菁英',undead:'頭目與不死系',
    hpPct:'最大 HP',reduction:'減傷',
    haste:'急速',castHaste:'詠唱加速',repeat:'雙重',pierce:'穿透',melee:'近戰攻擊',area:'範圍增傷',hybrid:'混合增傷',
    ...Object.fromEntries(attributes.map(k=>[k,k.toUpperCase()]))};
  const decimal=x=>Number(x.toFixed(10));
  const fmt=n=>decimal(n).toLocaleString('zh-TW',{maximumFractionDigits:4});
  function cardEffectStatus(id,index,rules){
    if(rules?.conditional?.[id])return id===27308?'致命傷保命，啟用待確認，無直接傷害。':
      rules.conditional[id].name+' · 啟用待確認。預設不計，可在輸出試算選「假設已啟用」。';
    switch(id){
      case 4430:return '實戰計入暴擊點燃，搭配封印伊夫時套用焰王。';
      case 4487:return '實戰計入範圍暴擊火柱及燃燒，搭配伊夫時套用焰王。';
      case 4462:return '每 8 次命中計入踐踏，依卡等與最大 HP 加成換算。';
      case 4276:{
        const pct=rules?.burningBonus?.[index];
        return '燃燒可暴擊。燃燒中的後續直擊 '+(Number.isFinite(pct)?'+'+fmt(pct)+'%':'待確認')+'，首次點燃不加成。僅模擬伊夫及封印伊夫的燃燒。';
      }
      case 4148:case 4978:return '實戰計入五層詛咒引爆，同系列取較強效果。';
      case 4354:case 4641:return '每 10 次命中或成功閃避啟動殘影 3 秒，共用冷卻 5 秒。可在輸出試算設定閃避間隔。';
      case 4352:case 4651:return '每 10 次命中觸發變異之軀，依最大 HP 加成計算，能疊巨獸。';
      case 4679:return '每 10 次命中觸發巨像踐踏，依最大 HP 加成計算，能疊巨獸。';
      case 4242:case 4643:return '每受擊 10 次觸發機甲反震，依護甲加成。請在輸出試算設定受擊間隔。';
      case 4690:return '每受擊 15 次進入憤怒 6 秒，冷卻 35 秒。依卡等計算直擊增傷，憤怒期間普攻額外濺射周圍小怪。';
      case 4392:case 4640:return '依普攻輸出及角色急速估算砲台。未持杖時，請提供普攻 DPS。';
      case 4708:return '只放大指定召喚物與砲台等輸出。傭兵加成未計。';
      case 4677:return '每 10 秒召狼，依近期主命中輸出與角色暴擊率估算。';
      case 4689:return '每 10 秒召喚木乃伊犬，攻擊依平均單擊估算。最大生命代價另計。';
      case 4682:return '每 10 次受擊或閃避孵化，依近期輸出及最大 HP 加成。超頻中門檻減半。';
      case 4681:case 4685:case 4146:return '請在實戰設定周圍擊殺間隔，依卡等估算召喚機率及傷害。';
      case 4488:return '亡魂在 3 公尺內輪流攻擊，搭配黑暗之王提高上限。';
      case 4399:return '實戰需設定擊殺與印記，印記擴散造成的連鎖擊殺待確認。';
      case 4490:return '成功閃避後前 3 擊可追加狐火，第一跳打原目標。';
      case 4672:return '成功閃避後複製命中 3 秒，消失時爆炸。請在輸出試算設定閃避間隔。';
      case 4145:return '每 8 秒由一招共用減冷卻，依所選卡等推估。';
      case 4534:return '實際受擊才有機會反擊，每秒最多一次。';
      case 4980:return '法杖普攻命中才抽技能，免費施放的連鎖效果待確認。';
      case 4143:case 4983:return '保命與回復效果不直接加到 DPS，實際血線待確認。';
      case 4456:return '自身 HP 高於 80% 時增傷。';
      case 4601:return '命中頭目或不死系後疊印，下一擊起生效，最多五層。';
      case 4985:return '敵人 HP 低於 15% 才套用，頭目與非頭目分計。';
      case 4458:return '岩甲重擊僅預覽，實際觸發待確認，未納入 DPS。';
      case 27298:return '限指定區域且無共用上限衝突時估算，其他情況待確認。';
      case 4995:return '實戰估算紅包增傷及強化命中，抽取機率待確認。';
      case 4994:return '擊殺菁英或頭目後計入暫時增傷。搭配賀歲紅包可縮短間隔，爆竹輸出待確認。';
      case 4592:return '每 6 次命中連咬 4 下，冷卻 1 秒。用觸發時的平均單次傷害估算。';
      case 4591:return '每 10 秒吞月，假設目標在前方 5 公尺以內。';
      case 4582:return '每 8 次命中觸發震地，攻速連動待確認。';
      case 4305:return '模擬命中時的怒爆機率及冷卻，另計範圍傷害。';
      case 4122:case 4136:case 4438:return '實戰共用來源卡的倍率，加成合併後只乘一次。';
      case 4700:case 4705:return '實戰依最大 HP 加成或近 5 秒損血計算，每張加成合併後只乘一次。';
      case 4441:case 94441:return 'HP 低於 40% 或狂暴時生效。墮落大神官和漢斯先生的禮物只取較高值。';
      default:if(rules?.hitRates?.[id]&&id!==4708)return '實戰按卡等與觸發條件計算倍率。其他未納入的追加傷害見輸出試算。';
        return '特殊效果待確認，僅計可核對的數值及符合條件的套裝加成。';
    }
  }
  const describe=stats=>Object.entries(stats||{}).filter(([k,n])=>labels[k]&&n).map(([k,n])=>
    labels[k]+' '+(n>0?'+':'')+fmt(n)+(attributes.includes(k)||k==='atk'||k==='matk'?'':'%')).join(' · ');
  function add(target,source,n=1){
    for(const [k,x] of Object.entries(source||{})){
      if(labels[k]&&Number.isFinite(x)&&x)target[k]=decimal((target[k]||0)+n*x);
    }
    return target;
  }
  const asSlot=slot=>slot.startsWith('頭飾')?'頭飾':slot.startsWith('飾品')?'飾品':
    ({盾牌:'盾',披肩:'披風',鞋子:'鞋'})[slot]||slot;
  function slotOf(e){return e.item.slot==='武器'?'武器':asSlot(e.slot)}
  function maxHoles(e,gear){
    if(e.item.starter)return 0;
    return slotOf(e)==='武器'?(gear.isTwoHanded(e.item)?8:6):slotOf(e)==='盾'?5:4;
  }
  function sockets(e,gear){
    return Math.min(maxHoles(e,gear),Math.max(e.sockets||0,e.holes||0));
  }
  // HANS punch caps. A blank equipment row can represent a fully punched
  // compatible item in this preview, but a worn starter still has no holes.
  const handProfiles=new WeakMap();
  function maxSlots(gear,parts,job,hand='auto'){
    const equipped=(parts?.entries||[]).filter(e=>e.item&&!e.reason);
    const main=equipped.find(e=>e.slot==='武器'),off=equipped.find(e=>e.slot==='盾牌');
    let profiles=handProfiles.get(gear);
    if(!profiles)handProfiles.set(gear,profiles=new Map());
    if(!profiles.has(job)){
      const weapons=gear.options('武器',job).filter(x=>!x.starter);
      const dual=gear.options('盾牌',job).some(x=>x.slot==='武器'&&!x.starter);
      profiles.set(job,{single:weapons.some(x=>!gear.isTwoHanded(x)),two:weapons.some(gear.isTwoHanded),dual});
    }
    const profile=profiles.get(job);
    const single=main?!gear.isTwoHanded(main.item):profile.single;
    const allowedHands=[];
    if(single&&off?.item.slot!=='武器')allowedHands.push('single');
    if(single&&!off)allowedHands.push('bare');
    if(!off&&(main?gear.isTwoHanded(main.item):profile.two))allowedHands.push('two');
    if(single&&profile.dual&&(!off||off.item.slot==='武器'))allowedHands.push('dual');
    if(!allowedHands.length)allowedHands.push(off?.item.slot==='武器'?'dual':'single');
    // A blank form models a full build. With a chosen weapon and empty
    // off-hand, a virtual shield requires an explicit "single" selection.
    if(!allowedHands.includes(hand))hand=main&&allowedHands.includes('bare')?'bare':allowedHands[0];
    const weapon=main?maxHoles(main,gear):hand==='two'?8:profile.single?6:0;
    const capacity={'武器':weapon,'盾':0,'頭飾':12,'盔甲':4,'披風':4,'鞋':4,'飾品':8};
    if(hand==='dual')capacity['武器']+=off?maxHoles(off,gear):6;
    if(hand==='single')capacity['盾']=off?maxHoles(off,gear):5;
    for(const e of equipped){
      if(e.item.starter&&e.slot!=='武器'&&e.slot!=='盾牌')capacity[slotOf(e)]-=4;
    }
    const boost=hand==='single'||hand==='bare'?['武器','盾'].filter(slot=>capacity[slot]>0):[];
    return {capacity,hand,allowedHands,boost,assumedShield:hand==='single'&&!off};
  }
  function socketPlan(gear,parts,entries,{strict=false,enhance=true,giftSlot='',maxSockets=false,job,hand}={}){
    const equipped=parts.entries.filter(e=>e.item&&!e.reason);
    const main=equipped.find(e=>e.slot==='武器'),off=equipped.find(e=>e.slot==='盾牌');
    const single=main&&!gear.isTwoHanded(main.item)&&off?.item.slot!=='武器';
    const full=maxSockets?maxSlots(gear,parts,job,hand):null;
    if(full)strict=true;
    const boosted=slot=>enhance&&(full?full.boost.includes(slot):
      (slot==='武器'&&single)||(slot==='盾'&&off?.item.slot==='盾牌'));
    const capacity=full?.capacity||{},used={},extras=[],applied=[],stats={},boost=new Set();
    if(!full)for(const e of equipped){
      const slot=slotOf(e);
      capacity[slot]=(capacity[slot]||0)+sockets(e,gear);
    }
    // Fill fixed slots first so the compensation card never takes another card's only socket.
    const order=[...entries].sort((a,b)=>Number(a.card.slot==='任何部位')-Number(b.card.slot==='任何部位'));
    for(const entry of order){
      const {card,index,copies=1}=entry;
      const slot=card.slot!=='任何部位'?card.slot:giftSlot||Object.keys(capacity).find(k=>capacity[k]>(used[k]||0))||'任何部位';
      const free=Math.max(0,(capacity[slot]||0)-(used[slot]||0));
      const eligible=entry.holes?entry.holes.filter(n=>n<=(capacity[slot]||0)).length:copies;
      const fits=Math.min(eligible,free);
      if(copies>fits)extras.push(card.name+'（'+slot+'缺 '+(copies-fits)+' 孔）');
      // Shield cards never work in a vacant off hand or on another weapon,
      // even in the legacy card-only preview that relaxes other slot limits.
      const n=strict||slot==='盾'?fits:copies;
      if(!n)continue;
      used[slot]=(used[slot]||0)+n;
      const factor=boosted(slot)?1.3:1;
      if(factor!==1)boost.add(slot);
      const bonus=cards.bonuses(card,index);
      // These two raw attributes scale with the same grade coefficient as damage.
      // Round only after the hand bonus, not once per intermediate display value.
      if(card.id===4202)bonus.luk=bonus.general*3/5;
      if(card.id===4680)bonus.str=bonus.general*3/4;
      for(const k of Object.keys(bonus)){
        const value=bonus[k]*factor;
        bonus[k]=attributes.includes(k)?Math.round(value+1e-8):value;
      }
      add(stats,bonus,n);
      applied.push({card,index,copies:n,slot,bonus,factor});
    }
    return {capacity,used,extras,applied,stats,boost:[...boost],strict,maxSockets,giftSlot,hand:full?.hand,
      allowedHands:full?.allowedHands,assumedShield:!!full?.assumedShield};
  }
  function evaluate(gear,parts,entries,catalog,settings={}){
    const plan=socketPlan(gear,parts,entries,settings);
    const set=sets.evaluate(catalog,plan.applied,settings);
    const stats=add(add(add({},parts.stats),plan.stats),set.stats);
    const weapon=parts.entries.find(e=>e.slot==='武器'&&!e.reason)?.item;
    const combat=Gear.battle(settings),mechanisms={};
    let gearMultiplier=1;
    for(const r of parts.sets){
      if(!r.tiers.some(t=>t.active&&t.mechanism))continue;
      const effect=mechanisms[r.id]={};
      if(combat.limited)effect.note=combat.name+'不觸發四件區域機制，套裝能力值仍全額計入。';
      else if(!r.stages.includes(settings.stageId))effect.note='僅限'+r.region+'。請在「輸出目標」指定該區頭目。';
      else if(r.id==='b1_marsh'){
        const checked=settings.toggles?.marshHunter===true;
        effect.control={key:'marshHunter',label:'閃避後 2 秒內，疾風獵人傷害 +10%',checked};
        effect.note='實際開放狀態待確認。勾選後假設增傷已觸發，DPS 顯示增傷期間的估值。';
        if(checked)gearMultiplier=1.1;
      }else effect.note='符合區域條件。此機制不直接增加單段傷害，未計入 DPS。';
    }
    return {parts,plan,set,stats,weapon,mechanisms,gearMultiplier,enabled:!!(entries.length||parts.entries.length),
      multiplier:set.multiplier*gearMultiplier,cooldownMultiplier:set.cooldownMultiplier};
  }
  // Keep input values untouched. Re-selecting a grade recalculates from the same baseline.
  function apply(panel,outfit,skillId){
    if(!outfit?.enabled)return panel;
    const p={...panel},s=outfit.stats;
    for(const [key,n] of Object.entries(s)){
      if(!attributes.includes(key))p[key]=(p[key]||0)+n;
    }
    p.extraAttributes=Object.fromEntries(attributes.map(k=>[k,s[k]||0]));
    const {dex,agi,luk}=p.extraAttributes;
    p.dex=(p.dex||0)+dex;
    if(p.derive){
      p.agi+=agi;p.luk+=luk;
    }else{
      p.crit+=luk*.3;
      p.repeat+=dex*.1+luk*.05;
      p.haste+=agi*(1/.6-1)*100/99;
    }
    if(skillId){
      const extra=outfit.parts?.entries?.reduce((n,e)=>n+(!e.reason&&e.skillRoll?.key===skillId?e.skillRoll.value:0),0)||0;
      if(extra){p.gearSkillBonus=decimal(extra);p.bonus=decimal((p.bonus??0)+extra)}
    }
    p.loadoutFactor=outfit.multiplier;
    p.loadoutCooldown=outfit.cooldownMultiplier;
    return p;
  }

  // Validate against today's equipment and slot rules. An item currently
  // disabled by the chosen job can still be used when switching jobs back.
  function restoreEntries(gear,saved){
    const worn=new Map();
    for(const row of saved.slice(0,gear.slots.length)){
      if(!gear.slots.includes(row?.slot)||worn.has(row.slot)||!Number.isInteger(row.id))continue;
      const {slot,id,tier,quality,star,refine,lap=0}=row;
      if(![tier,quality,star,refine,lap].every(Number.isInteger))continue;
      const piece={slot,id,tier,quality,star,refine,lap};
      if(row.rolls&&typeof row.rolls==='object')piece.rolls=gear.cleanRolls(row.rolls);
      if(row.chapter4===true)piece.chapter4=true;
      if(row.difficulty)piece.difficulty=row.difficulty;
      if(row.difficulty==='hell5'&&Number.isFinite(row.hellMultiplier)&&row.hellMultiplier>=1&&row.hellMultiplier<=3)piece.hellMultiplier=row.hellMultiplier;
      if(row.hellSource!=null)piece.hellSource=row.hellSource;
      let [entry]=gear.compute([piece],'').entries;
      if(entry.reason&&slot==='盾牌'&&entry.item?.slot==='武器'){
        // A dagger or sword in the off hand requires the assassin lineage.
        [entry]=gear.compute([piece],'assassin').entries;
      }
      if(entry.reason||refine&&!gear.canRefine(entry.item))continue;
      if(entry.item.hellSet)piece.hellSource=entry.hellSource;
      else delete piece.hellSource;
      if(entry.item.starter&&(tier!==1||quality||star||lap))continue;
      worn.set(slot,piece);
    }
    return [...worn.values()];
  }

  function mount(root,data,refresh,gearPanel=root){
    const gear=Gear.create({...data.gear,skills:data.skills});
    const skillNames=new Map((data.skills||[]).map(s=>[s.id,s.name]));
    const jobNames=new Map((data.jobs||[]).map(j=>[j.id,j.name]));
    const defense=node?require('./forge-defense.js'):typeof HansDefense==='object'?HansDefense:null;
    const hellSets=data.gear.frontier?.hellSets||[];
    const gearById=new Map(data.gear.items.map(i=>[i.id,i]));
    const setNames=new Map(hellSets.map(s=>[s.id,s.name]));
    const freshPiece=(item,slot)=>({slot,id:item.id,tier:item.hellSet?10:item.region?12:1,
      quality:0,refine:0,star:0,lap:0,...(item.hellSet?{hellSource:'drop'}:{})});
    const el=(parent,tag,cls,text)=>{
      const n=document.createElement(tag);
      if(cls)n.className=cls;
      if(text!=null)n.textContent=text;
      parent.append(n);return n;
    };
    const opt=(field,key,label)=>field.append(new Option(label,String(key)));
    const select=(parent,title)=>{
      const x=el(parent,'select');x.setAttribute('aria-label',title);return x;
    };
    function button(parent,title,fn){
      const x=el(parent,'button',null,title);x.type='button';x.onclick=fn;return x;
    }
    function check(parent,title,checked,fn){
      const line=el(parent,'label','ho-check');
      const x=el(line,'input');x.type='checkbox';x.checked=checked;
      line.append(title);x.onchange=()=>fn(x.checked);
      return x;
    }
    const link=(parent,href,title)=>{
      const local=typeof window!=='undefined'&&window.HansApp?.standalone;
      const a=el(parent,'a',null,title+(local?' →':' ↗'));a.href=href;
      if(!local){a.target='_blank';a.rel='noopener noreferrer'}
      return a;
    };
    let job='',mode='normal',entries=[],selected=[],parts,cache=new Map(),lastKey='',toggles={};
    const settings={strict:true,maxSockets:true,hand:'auto',enhance:true,giftSlot:''};
    const request=()=>{cache.clear();lastKey='';if(!syncing)refresh()};
    const hpBox=el(root,'section','ho-hp');
    hpBox.setAttribute('aria-label','最大 HP 加成合計與增傷效益');
    const hpTop=el(hpBox,'div','ho-hp-top');
    el(hpTop,'b',null,'最大 HP 加成合計');
    const hpTotal=el(hpTop,'strong');
    hpTotal.setAttribute('aria-live','polite');
    const hpStatus=el(hpTop,'span');
    const hpSources=el(hpBox,'div','ho-hp-sources');
    const hpEffects=el(hpBox,'div','ho-hp-effects');
    const hpInfo=el(hpBox,'details');
    el(hpInfo,'summary',null,'來源明細與計算依據');
    const hpDetail=el(hpInfo,'div','ho-hp-detail');
    const formatHP=n=>Number(n.toFixed(4)).toLocaleString('zh-TW',{maximumFractionDigits:4});
    const percent=n=>(n>0?'+':'')+formatHP(n)+'%';
    const gainText=ratio=>percent(Number((100*ratio).toFixed(2)));
    function showHP(lines,totals,cards,fx,setup,target){
      const applied=setup.plan.applied;
      const grade=(card,i)=>data.cards.tiers[card.tier][i];
      const tier=(id,i)=>grade(applied.find(r=>r.card.id===id).card,i);
      const measured=totals.actual!=null;
      hpTotal.textContent=percent(totals.estimate);
      hpStatus.textContent=measured?'效益採用實填 '+percent(totals.used)+'，取代合計':
        totals.used<0?'增傷以 0% 計':'配裝推估';
      hpSources.replaceChildren();hpEffects.replaceChildren();hpDetail.replaceChildren();
      for(const [key,label] of Object.entries({cards:'卡片',talents:'天賦',sets:'套裝',gear:'裝備',extra:'額外'})){
        const list=lines.filter(r=>r.source===key);
        if(!list.length&&(key==='gear'||key==='extra'))continue;
        const chip=el(hpSources,'span',null,label);
        el(chip,'b',null,percent(list.reduce((sum,r)=>sum+r.value,0)));
        for(const r of list){
          const line=el(hpDetail,'div');
          const suffix=r.card?' '+grade(r.card,r.index)+(r.copies>1?' ×'+r.copies+' 張':'')+(r.factor!==1?'（持武 ×'+r.factor+'）':''):'';
          el(line,'span',null,label+' · '+r.name+suffix);
          el(line,'b',null,percent(r.value));
        }
      }
      function effect(title,gain,description){
        const block=el(hpEffects,'div');
        el(block,'b',null,title);
        el(block,'strong',null,gain);
        el(block,'small',null,description);
      }
      const bear=cards.effects035?.[4074],iron=cards.effects035?.[4700];
      if(fx.stompBase){
        const from=[];
        if(cards.stomp>=0)from.push('猛瑪 '+tier(4462,cards.stomp));
        if(bear)from.push('大腳熊 '+tier(4074,bear.grade)+' ×'+bear.nCards);
        effect('冰原踐踏',gainText(fx.stompGain),from.join('＋')+' · 每 8 擊一次，平均單次傷害 ×'+formatHP(fx.stompBase)+' → ×'+formatHP(fx.stompFactor));
      }else effect('猛瑪踐踏','未啟用',setup.plan.capacity['盾']?'盾牌插入硬石猛瑪卡片':'目前持武方式沒有可用盾孔');
      if(iron){
        effect('鐵血',gainText(fx.hpDamage-1),'異●幽靈劍士 '+tier(4700,iron.grade)+' ×'+iron.nCards+' 張 · '+fx.stacks+' 階，再加 '+formatHP(fx.needed)+' 個百分點可升一階（'+gainText(fx.per)+'）');
      }else effect('鐵血','未啟用','盔甲插入異●幽靈劍士卡片');
      if(target)el(hpDetail,'p',null,'輸出目標 · '+target);
      for(const set of setup.set.rows)if(set.id==='S14'&&set.active&&!set.hpPct)el(hpDetail,'p',null,set.name+'限聖骸遺跡，本次未計入。');
      el(hpDetail,'p',null,'只加總生效的最大 HP 百分比，含負值、卡片與裝備套裝。固定 HP、VIT、回血不計。區域套裝依輸出目標判定。');
      el(hpDetail,'p',null,'HANS V0.36.0 · 鐵血每滿 10% 最大 HP 加成提升一階，同卡取最高等級乘張數。踐踏顯示平均單次傷害固定時，相較 0% 加成的單次增幅。兩項不能直接相加當作 DPS 提升。');
      if(fx.stompBase)el(hpDetail,'p',null,'踐踏 HP 係數 '+formatHP(fx.scale)+'。平均單次傷害已反映鐵血時，踐踏不再乘一次鐵血。');
      if(measured)el(hpDetail,'a',null,'前往能力值修改實填百分比 →').href='#abilities';
    }
    const rack=el(root,'div','ho-rack');
    const top=el(rack,'div','ho-heading');
    const title=el(top,'b'),hands=select(top,'插卡持武方式');
    const handNames={single:'單手配盾',bare:'單手無盾',dual:'雙刀',two:'雙手武器'};
    hands.onchange=()=>{settings.hand=hands.value;request()};
    const partsBar=el(rack,'div','ho-capacity');
    const tabs=new Map();
    for(const part of ['武器','盾','頭飾','盔甲','披風','鞋','飾品']){
      const b=button(partsBar,'',()=>cardUI.filterSlot(part));
      const tag=el(b,'b',null,part),number=el(b,'small');
      tabs.set(part,{b,number});
    }
    const ruleText=el(rack,'p','hl-note');
    const sheet=el(gearPanel,'section','hl-sheet ho-gear');
    const overview=el(sheet,'div','ho-heading');
    const count=el(overview,'b');
    const positions=el(sheet,'div','ho-positions');
    positions.setAttribute('role','group');positions.setAttribute('aria-label','選擇要調整的裝備部位');
    const positionButtons=new Map();
    for(const k of gear.slots){
      const b=button(positions,'',()=>{
        slot.value=k;slot.onchange();
        if(choose.getBoundingClientRect?.().bottom>window.innerHeight-40)searchRow.scrollIntoView({block:'center'});
      });
      el(b,'small',null,k==='盾牌'?'盾牌／副手':k);
      const icon=el(b,'span','ho-symbol','＋');icon.setAttribute('aria-hidden','true');
      positionButtons.set(k,{b,icon,name:el(b,'b'),info:el(b,'small')});
    }
    let quickPanel;
    if(hellSets.length){
      const quick=el(sheet,'details','ho-hell');
      el(quick,'summary',null,'地獄 V 套裝快選 · 2／4／6 件混搭');
      el(quick,'p','hl-note','只替換指定部位，保留武器與插卡。新部件採 T10 普通品質、未強化的首領掉落品。升星、品質與來源可在下方調整。');
      const fields=el(quick,'div','ho-hell-fields');
      const selects=['頭飾與盔甲','披肩與鞋子','兩件飾品'].map(label=>{
        const field=select(el(fields,'label',null,label),'地獄套裝 '+label);
        opt(field,'','保留原裝');
        for(const s of hellSets)opt(field,s.id,s.name+' · '+s.target);
        return field;
      });
      const buttons=el(quick,'div','ho-actions');
      let previous;
      function applyQuick(){
        const next=new Map(entries.map(e=>[e.slot,e]));
        selects.forEach((field,i)=>{
          const set=hellSets.find(s=>s.id===field.value);
          if(!set)return;
          set.pieces.slice(i*2,i*2+2).forEach((id,j)=>{
            const item=gearById.get(id);
            const slot=i===2?'飾品'+(j+1):item.slot;
            const old=next.get(slot);
            if(old?.id!==id||old.hellSource==='other')next.set(slot,freshPiece(item,slot));
          });
        });
        if(next.size===entries.length&&entries.every(e=>next.get(e.slot)===e))return;
        const before=entries;
        entries=[...next.values()];
        redraw();
        previous=before;undo.hidden=false;
      }
      const change=button(buttons,'套用選取部位',applyQuick);
      for(const s of hellSets)button(buttons,s.name+' 6 件',()=>{
        for(const field of selects)field.value=s.id;
        applyQuick();
      });
      const undo=button(buttons,'復原上次快選',()=>{if(previous){entries=previous;redraw()}});
      const reset=()=>{
        previous=null;undo.hidden=true;change.disabled=true;
        for(const field of selects)field.value='';
      };
      const changed=()=>{change.disabled=selects.every(x=>!x.value)};
      for(const field of selects)field.onchange=changed;
      quickPanel={reset,snapshot:()=>({open:quick.open,groups:selects.map(x=>x.value)}),restore:state=>{
        quick.open=state?.open===true;
        selects.forEach((x,i)=>{
          const id=state?.groups?.[i];
          x.value=setNames.has(id)?id:'';
        });
        changed();
      }};
      reset();
    }
    const searchRow=el(sheet,'div','ho-search');
    const slot=select(searchRow,'裝備部位');
    for(const k of gear.slots)opt(slot,k,k==='盾牌'?'盾牌／副手':k);
    const query=el(searchRow,'input');query.type='search';query.maxLength=100;query.placeholder='裝備名稱、類型或編號';
    query.setAttribute('aria-label','搜尋裝備');
    const choose=select(searchRow,'選擇裝備名稱');
    const message=el(sheet,'p','hl-matches');
    const worn=el(sheet,'div','ho-worn');
    const removeAll=button(overview,'卸下全部裝備',()=>{if(confirm('卸下全部裝備？已選卡片會保留。')){entries=[];redraw()}});
    el(sheet,'p','hl-note','自動滿孔。選擇傳說可設定全部詞綴。六圍依強化重算，功能與技能請填遊戲顯示的最終值。持武額外詞綴倍率待確認，未另乘。');
    const gearPreview=el(gearPanel,'section','ho-preview');
    gearPreview.setAttribute('aria-label','裝備與套裝加成');
    const cardPanel=el(root,'div');
    const cardUI=cards.mount(cardPanel,data.cards,picks=>{
      selected=picks;
      request();
    },slot=>{settings.giftSlot=gift.value=slot});
    const rules=el(rack,'div','ho-rules');
    const enhance=check(rules,'單手武器與盾牌卡 ×1.3',true,v=>{settings.enhance=v;request()});
    const gift=select(rules,'補償卡插入部位');
    opt(gift,'','補償卡自動選位');
    const giftSlots=new Set(gear.slots.map(asSlot));
    for(const k of giftSlots)opt(gift,k,'補償卡 · '+k);
    gift.onchange=()=>{settings.giftSlot=gift.value;request()};
    const panel=el(root,'section','ho-preview');
    function slotsView(plan){
      const sum=v=>Object.values(v).reduce((a,b)=>a+b,0);
      title.textContent='最大孔數 · 已插 '+sum(plan.used)+' / '+sum(plan.capacity);
      hands.replaceChildren();
      for(const type of plan.allowedHands)opt(hands,type,handNames[type]);
      hands.value=plan.hand;hands.disabled=plan.allowedHands.length===1;
      for(const [slot,{b,number}] of tabs){
        const left=plan.used[slot]||0,cap=plan.capacity[slot]||0;
        number.textContent=left+' / '+cap;
        b.setAttribute('aria-label',slot+'，已插 '+left+'，上限 '+cap);
        b.setAttribute('data-fill',!cap?'none':left===cap?'full':'some');
      }
      const shield=plan.assumedShield?'目前假設配戴滿孔盾牌。未配盾請改選「單手無盾」。':
        !plan.capacity['盾']?'無有效盾孔，盾牌卡與猛瑪踐踏不生效。':'';
      ruleText.textContent='依職業與持武方式自動滿孔。'+shield+'點部位可快速選卡。';
      cardUI.setCapacity(plan,slot=>{
        for(const [key,{b}] of tabs)b.setAttribute('aria-pressed',String(key===slot));
      });
    }
    panel.setAttribute('aria-label','已套用的裝備、卡片與套裝');
    const searchRules=typeof module==='object'&&module.exports?require('./search.js'):HansSearch;
    function options(){
      const words=searchRules.terms(query.value);
      const all=gear.options(slot.value,job,entries);
      const available=all.filter(i=>searchRules.matches(words,searchRules.normalize([i.id,i.name,i.type,i.region,
        i.hellSet?'地獄 V 套裝 '+setNames.get(i.hellSet):''].join(' ')),i.id));
      choose.replaceChildren();
      opt(choose,'',available.length?'選擇裝備（'+available.length+' 件）':'無符合裝備');
      for(const i of available)opt(choose,i.id,i.name+' · '+(setNames.get(i.hellSet)||i.type)+' #'+i.id);
      choose.disabled=!available.length;
      message.textContent=!all.length?'目前職業或主手武器不適用此部位。':!available.length?'未找到裝備，請檢查部位及關鍵字。':'選擇名稱即可裝備或替換。切換職業時，不相容的裝備會暫停計算。';
    }
    function property(row,e,key,label,choices,offset=0){
      const field=select(el(row,'label',null,label),e.slot+' '+label);
      choices.forEach((text,i)=>opt(field,offset+i,text));
      field.value=String(e[key]??offset);
      field.onchange=()=>{
        e[key]=Number(field.value);
        redraw(field.getAttribute('aria-label'));
      };
    }
    function editionFields(grid,e){
      const tiers=data.gear.raidTiers?.[e.id]||[];
      const tier=select(el(grid,'label',null,'階級'),e.slot+' 階級');
      for(const t of e.difficulty?tiers:[1,2,3,4,5,6,7,8,9,10])opt(tier,t,'T'+t);
      if(!e.difficulty){
        opt(tier,'chapter4','T10・第四章');opt(tier,11,'T10・第五章');opt(tier,12,'T10・無際');
      }
      tier.value=e.chapter4?'chapter4':String(e.tier);
      tier.onchange=()=>{
        if(tier.value==='chapter4'){e.tier=10;e.chapter4=true;e.lap=0}
        else{delete e.chapter4;e.tier=Number(tier.value);if(![9,10,12].includes(e.tier))e.lap=0}
        redraw(tier.getAttribute('aria-label'));
      };
      if(!tiers.length)return;
      const difficulty=select(el(grid,'label',null,'副本難度'),e.slot+' 副本難度');
      opt(difficulty,'','非副本');
      for(const level of data.gear.raidLevels)opt(difficulty,level.id,level.label);
      difficulty.value=e.difficulty||'';
      difficulty.onchange=()=>{
        delete e.hellMultiplier;
        if(difficulty.value){
          e.difficulty=difficulty.value;
          if(!tiers.includes(e.tier))e.tier=tiers.at(-1);
          delete e.chapter4;e.lap=0;
        }else delete e.difficulty;
        redraw(difficulty.getAttribute('aria-label'));
      };
      if(e.difficulty==='hell5'){
        const box=el(grid,'div','ho-h5');
        const field=el(el(box,'label',null,'整件倍率 ×'),'input');
        field.type='number';field.inputMode='decimal';field.step='any';field.min='1';field.max='3';
        field.placeholder='基礎 ×1';field.value=e.hellMultiplier??'';
        field.setAttribute('aria-label',e.slot+' 地獄 V 整件倍率');
        field.title='填目前戰鬥模式的難度加成，不含詞綴倍率';
        const quick=select(el(box,'label',null,'倍率快選'),e.slot+' 地獄 V 倍率快選');
        opt(quick,'choose','選擇倍率');quick.value='choose';
        for(const [value,label] of Gear.rateChoices)opt(quick,value,label);
        quick.onchange=()=>{if(quick.value!=='choose'){field.value=quick.value;field.onchange()}};
        el(box,'small',e.hellMultiplier?'rate-manual':'rate-estimate',e.hellMultiplier?
          '手填／快選 ×'+fmt(e.hellMultiplier)+' · 輸出推估':'推估 · 基礎 ×1，未含整件加成');
        el(box,'small','rate-fact','已核對 · ×2.3 只用於單條難度詞綴');
        field.onchange=()=>{
          const v=Number(field.value);
          if(v>=1&&v<=3)e.hellMultiplier=v;else delete e.hellMultiplier;
          redraw(field.getAttribute('aria-label'));
        };
      }
    }
    function picture(holder,path,item,size){
      if(path&&typeof HansPortraits==='object'){
        const info=item?{path,item:true,alt:''}:{path:'icons/'+path+'.png',icon:true,alt:'',size:[24,24]};
        if(HansPortraits.mount(holder,info,size,size,true))return;
      }
      holder.textContent='—';
    }
    const sectionOpen=new Set();
    function affixView(box,entry,e){
      const slots=Gear.limits(e.quality),r=gear.cleanRolls(e.rolls);
      const panel=el(box,'div','ho-rolls');
      const heading=(text,hint,cls)=>{
        const h=el(panel,'div','ho-rowtitle '+cls);
        el(h,'strong',null,text);el(h,'small',null,hint);
      };
      const tag=(key,v)=>key.toUpperCase()+' +'+fmt(v);
      const label=s=>e.slot+' '+s;
      function commit(focus){
        e.rolls=gear.cleanRolls(r);
        redraw(focus);
      }
      // Keep the focused input mounted while updating every view and snapshot.
      function type(){
        e.rolls=gear.cleanRolls(r);
        quickPanel?.reset();
        parts=gear.compute(entries,job,{mode});
        cache.clear();lastKey='';
        update(parts.entries.find(p=>p.slot===e.slot));
        if(!syncing)refresh();
      }
      function number(parent,name,value,set,placeholder='數值'){
        const input=el(parent,'input');
        input.setAttribute('aria-label',label(name));input.type='number';input.inputMode='decimal';
        input.placeholder=placeholder;input.min='0';input.max='1000000';input.step='any';
        input.value=value??'';
        input.oninput=()=>{
          const v=Number(input.value);
          set(input.value!==''&&Number.isFinite(v)&&v>=0&&v<=1000000?v:null);type();
        };
        return input;
      }
      function attribute(parent,name,key,skip,choose){
        const f=select(parent,label(name));opt(f,'','未設定');
        for(const k of attributes)if(k!==skip)opt(f,k,k.toUpperCase());
        f.value=key;f.onchange=()=>{choose(f.value);commit(label(name))};
      }
      heading('主屬性','★ 固有 · 自動帶入','ho-primary');
      const fixed=el(panel,'div','ho-fixed');
      for(const l of entry.mainLines)el(fixed,'b',null,'★ '+(l.name==='詠唱急速'?'詠唱速度':l.name)+' +'+fmt(l.value)+(l.unit||''));
      if(!entry.mainLines.length)el(fixed,'small',null,'圖鑑未列 ★ 固有屬性');
      const outputs=[];
      heading('副屬性',slots.secondary?'六圍自動帶值 · 同屬性合併':'優良以上開放','ho-secondary');
      const row=el(panel,'div','ho-edit');
      for(let i=0;i<slots.secondary;i++){
        const line=el(row,'div','ho-roll');
        attribute(line,'副屬性 '+(i+1),r.secondary[i],slots.secondary===2?r.secondary[1-i]:'',k=>{r.secondary[i]=k});
        const o=el(line,'output');o.setAttribute('aria-label',label('副屬性 '+(i+1)+' 合計'));outputs.push(o);
      }
      const breakdown=el(panel,'small','ho-breakdown');
      const drawer=el(panel,'details','ho-extra'),summary=el(drawer,'summary');
      const token=e.slot+'/'+e.id;
      drawer.open=sectionOpen.has(token);
      drawer.ontoggle=()=>{if(drawer.isConnected)drawer.open?sectionOpen.add(token):sectionOpen.delete(token)};
      el(drawer,'small',null,'選擇額外六圍。數字填強化前原值，留白使用提示值。其他來源須填原值，同一條只登記一次。');
      const defaults=entry.rollInfo.defaults;
      for(const source of Object.keys(defaults)){
        const name=Gear.sources[source],line=el(drawer,'div','ho-extrarow');
        const x=r.extra.find(t=>t.source===source)||{source,key:'',base:null};
        el(line,'span',null,name);
        attribute(line,name,x.key,'',key=>{
          sectionOpen.add(token);
          r.extra=r.extra.filter(t=>t.source!==source);
          if(key)r.extra.push({...x,key});
        });
        const n=number(line,name+'原值',x.base,v=>{x.base=v},defaults[source]?'自動 '+defaults[source]:'請填原值');
        n.disabled=!x.key;
        const remove=button(line,'×',()=>{sectionOpen.add(token);r.extra=r.extra.filter(t=>t.source!==source);commit(label(name))});
        remove.disabled=!x.key;remove.setAttribute('aria-label',label('移除'+name));
      }
      el(drawer,'small',null,'刻印先用同階基準，難度詞綴採階級表推估。英雄與其他原值待確認。★ 固有屬性另計。');
      if(slots.functions){
        heading('功能屬性','自動帶值 · 可改填實際值','ho-functional');
        const fields=el(panel,'div','ho-edit');
        for(let i=0;i<slots.functions;i++){
          const x=r.effects[i],line=el(fields,'div','ho-roll'),name='功能屬性 '+(i+1);
          const f=select(line,label(name));opt(f,'','未設定');
          for(const [k,title] of Object.entries(Gear.functions))opt(f,k,title+(['armor','hpFlat'].includes(k)?'':' %'));
          f.value=x.key;
          f.onchange=()=>{r.effects[i]={key:f.value,value:null};commit(label(name))};
          const auto=entry.rollInfo.automatic[i];
          const input=number(line,name+'數值',x.value??auto,v=>{
            x.value=v;syncLabel();
          },auto===null?'數值':'自動 '+auto);
          input.disabled=!x.key;
          if(!x.key)continue;
          const reset=button(line,'',()=>{x.value=null;commit(label(name+'數值'))});
          reset.className='ho-auto';
          reset.setAttribute('aria-label',label(name+'回復自動'));
          function syncLabel(){
            reset.disabled=x.value===null;
            reset.textContent=reset.disabled?'自動':'回復自動 '+auto;
            input.dataset.automatic=String(reset.disabled);
          }
          input.onblur=()=>{if(x.value===null)input.value=String(auto)};
          input.onfocus=()=>{if(x.value===null)input.select()};
          syncLabel();
        }
        const groups=r.effects.slice(0,slots.functions).filter(x=>x.key).map(x=>['crit','haste','radius','pierce'].includes(x.key));
        const atypical=groups.length===2&&groups[0]===groups[1]||slots.functions===1&&groups[0]===false;
        el(panel,'small',atypical?'ho-warning':null,atypical?'此為自由試算。一般史詩與傳說各有一條攻擊與防禦功能，額外來源待確認。':'自動值隨強化調整，試算保留小數。手填採用裝備最終值，清空可回復自動。');
      }
      if(slots.skill){
        heading('技能屬性','傳說 · 指定技能傷害 %','ho-skilltitle');
        const line=el(panel,'div','ho-roll ho-skillrow'),x=r.skill;
        const icon=el(line,'span','tal-icon');picture(icon,data.icons?.[x.key],false,28);
        const f=select(line,label('技能屬性'));opt(f,'','未設定');
        const related=new Set();
        for(let j=(data.jobs||[]).find(t=>t.id===job);j&&!related.has(j.id);j=data.jobs.find(t=>t.id===j.parent))related.add(j.id);
        const all=(data.skills||[]).filter(s=>s.id!=='frost_diver');
        for(const s of all.sort((a,b)=>Number(related.has(b.job))-Number(related.has(a.job))))
          opt(f,s.id,s.name+' · '+jobNames.get(s.job));
        f.value=x.key;f.onchange=()=>{r.skill={key:f.value,value:null};commit(label('技能屬性'))};
        number(line,'技能增傷 %',x.value,v=>{x.value=v},'傷害 %').disabled=!x.key;
        el(panel,'small',null,'本職優先，清單供登錄既有詞綴。只套用到指定招式的可試算傷害。');
      }else el(panel,'small',null,'史詩可設兩條副屬性與兩條功能屬性。傳說另可設技能與刻印。');
      const feedback=el(panel,'small','ho-warning');
      const subtotal=el(box,'div','ho-subtotal');
      function update(current){
        const info=current.rollInfo,lines=[];
        outputs.forEach((output,i)=>{
          const g=info.groups.find(t=>t.key===r.secondary[i]);
          output.textContent=g?'+'+g.display:'—';
        });
        for(const g of info.groups){
          if(g.lines.length>1||!r.secondary.slice(0,slots.secondary).includes(g.key)){
            const text=g.lines.map(l=>l.label+' '+fmt(Number(l.value.toFixed(2)))).join(' ＋ ');
            lines.push(tag(g.key,g.display)+'（'+text+'）'+(g.panel!==g.display?'　面板逐條取整 +'+g.panel:''));
          }
        }
        breakdown.textContent=lines.join(' · ')||(slots.secondary?'每條一般六圍 +'+Math.round(info.grade*info.factor):'');
        summary.textContent='額外六圍 · '+r.extra.filter(x=>x.key).length+' 條（刻印與其他詞綴）';
        feedback.textContent=info.pending.length?'未計入 · '+info.pending.join('、'):'';
        const utility=Object.entries(info.utility).map(([k,v])=>Gear.functions[k]+' +'+fmt(v)+(['armor','hpFlat'].includes(k)?'':'%'));
        if(info.utility.radius||info.utility.hpFlat||info.utility.move)utility.push('範圍、固定 HP 與移速不直接換算增傷');
        const skill=current.skillRoll;
        const summaryText=[describe(current.stats),...utility,skill&&skillNames.get(skill.key)+' +'+fmt(skill.value)+'%'].filter(Boolean);
        subtotal.textContent='單件試算 · '+(summaryText.join(' · ')||'未提供常駐輸出加成');
      }
      update(entry);
    }
    function pieceView(entry){
      const e=entries.find(x=>x.slot===entry.slot);
      const box=el(worn,'div','ho-item'),title=el(box,'div','ho-heading');
      el(title,'b',null,e.slot+' · '+(entry.item?.name||'')+' #'+e.id);
      button(title,'卸下',()=>{entries=entries.filter(x=>x!==e);redraw()}).setAttribute('aria-label','卸下'+e.slot);
      if(entry.reason){el(box,'p','ho-warning','未套用 · '+entry.reason);return}
      const layout=el(box,'div','ho-layout'),base=el(layout,'div','ho-base');
      const lead=el(base,'div','ho-identity');
      picture(el(lead,'span','ho-symbol'),entry.item.icon,true,48);
      const description=el(lead,'div');
      el(description,'b',null,entry.item.type+' · '+gear.versionName(entry));
      const def=defense?.stats(entry.item,entry,data.gear.frontier,mode).stats.def;
      el(description,'small',null,[describe({atk:entry.stats.atk,matk:entry.stats.matk}),def?'DEF +'+fmt(def):''].filter(Boolean).join(' · '));
      const grid=el(base,'div','ho-fields');
      if(!entry.item.starter){
        if(entry.item.hellSet){
          const source=select(el(grid,'label','ho-origin',setNames.get(entry.item.hellSet)+' · T10'),e.slot+' 地獄套裝來源');
          for(const [key,name] of Object.entries(Gear.hellSources))opt(source,key,name);
          source.value=entry.hellSource;
          source.onchange=()=>{e.hellSource=source.value;redraw(source.getAttribute('aria-label'))};
        }else editionFields(grid,e);
        property(grid,e,'quality','品質',['普通','優良','稀有','史詩','傳說']);
        const plus=Array.from({length:11},(_,i)=>'+'+i);
        if(gear.canRefine(entry.item))property(grid,e,'refine','精煉',plus);
        property(grid,e,'star','升星',plus);
        if(!entry.item.hellSet&&!e.difficulty&&!e.chapter4&&[9,10,12].includes(e.tier))property(grid,e,'lap','無際階級',['不計',...data.gear.frontier.gradeFactors.map((_,i)=>'第 '+(i+1)+' 階')]);
      }
      const tiers=data.gear.raidTiers?.[e.id];
      el(base,'small',null,'自動滿孔 · '+maxHoles(entry,gear)+' 孔'+(tiers?'　副本擲骰 '+tiers.map(t=>'T'+t).join('、'):''));
      if(!entry.item.starter)affixView(layout,entry,e);
      else el(base,'small',null,'初始裝備沒有可設定的隨機詞綴。');
      if(entry.editionNote)el(base,'small',null,entry.editionNote);
      if(entry.notes?.length)el(base,'small',null,entry.notes.join(' '));
    }
    function displaySlot(){
      worn.replaceChildren();
      for(const [key,{b,name,info,icon}] of positionButtons){
        const piece=parts.entries.find(e=>e.slot===key);
        b.setAttribute('aria-pressed',String(slot.value===key));
        name.textContent=piece?.item?.name||'未裝備';
        if(icon.dataset.item!==String(piece?.id||'')){
          icon.dataset.item=String(piece?.id||'');
          icon.replaceChildren();
          if(piece?.item?.icon)picture(icon,piece.item.icon,true,32);
          else icon.textContent=piece?'—':'＋';
        }
        info.hidden=!piece;
        if(!piece)continue;
        const tier=gear.versionName(piece);
        info.textContent=piece.reason?'未套用':tier+' · 精煉 +'+piece.refine+' · ★'+piece.star;
        info.className=piece.reason?'ho-warning':'';
        if(slot.value===key)pieceView(piece);
      }
      options();
    }
    function redraw(focus){
      quickPanel?.reset();
      for(const e of entries)if(![9,10,12].includes(e.tier))e.lap=0;
      parts=gear.compute(entries,job,{mode});cache.clear();lastKey='';
      count.textContent='已裝備 '+parts.entries.filter(e=>!e.reason).length+' / '+gear.slots.length+' 件';
      removeAll.hidden=!entries.length;
      displaySlot();
      if(focus)Array.from(worn.querySelectorAll('select')).find(x=>x.getAttribute('aria-label')===focus)?.focus({preventScroll:true});
      if(!syncing)refresh();
    }
    slot.onchange=()=>{query.value='';displaySlot()};
    query.oninput=options;
    choose.onchange=()=>{
      if(!choose.value)return;
      const item=gearById.get(Number(choose.value));
      if(entries.some(e=>e.slot===slot.value&&e.id===item.id)){options();return}
      entries=entries.filter(e=>e.slot!==slot.value);
      entries.push(freshPiece(item,slot.value));
      query.value='';redraw();
    };
    let syncing=false;
    function sync(id,battleMode='normal'){
      if(id===job&&mode===battleMode)return;
      job=id;mode=battleMode;syncing=true;try{redraw()}finally{syncing=false}
    }
    function read(id,ctx={}){
      const key=JSON.stringify([id,ctx]);
      if(!cache.has(key)){
        const gearResult=id===job&&mode===Gear.battle(ctx).id?parts:gear.compute(entries,id,ctx);
        const x=evaluate(gear,gearResult,selected,data.cards.sets,{...settings,...ctx,job:id,toggles});
        cache.set(key,x);
      }
      return cache.get(key);
    }
    const details=new Map();
    let reopen=null;
    const expanded=()=>reopen??[...details].filter(([,d])=>d.open).map(([key])=>key);
    function show(o){
      if(!o||lastKey===o)return;
      lastKey=o;
      panel.hidden=!o.enabled;
      slotsView(o.plan);
      gift.hidden=!selected.some(x=>x.card.id===94441);
      const focus=document.activeElement?.dataset?.condition;
      const open=expanded();
      reopen=null;
      details.clear();
      function disclosure(parent,key,cls){
        const detail=el(parent,'details',cls);
        detail.open=open.includes(key);
        details.set(key,detail);
        return detail;
      }
      panel.replaceChildren();gearPreview.replaceChildren();
      gearPreview.hidden=!o.parts.entries.length;
      if(!o.enabled){toggles={};return}
      const {parts:out,plan,set,mechanisms}=o;
      const enabled=set.rows.filter(r=>r.active);
      const active=out.sets.filter(s=>s.tiers.some(t=>t.active));
      const total=plan.applied.reduce((n,x)=>n+x.copies,0);
      const head=el(panel,'div','ho-heading');
      el(head,'b',null,'加成明細');
      el(head,'small',null,'最大孔數 · '+total+' 張卡 · '+enabled.length+' 組卡片套裝 · '+active.length+' 組裝備套裝');
      const line=(label,value,parent=panel)=>{
        if(!value)return;
        const p=el(parent,'div','ho-source');el(p,'span',null,label);el(p,'strong',null,value);
      };
      line('裝備含套裝',describe(out.stats)||'尚無已套用的輸出加成',gearPreview);
      const skills=new Map();
      for(const {skillRoll:r} of out.entries)if(r)skills.set(r.key,(skills.get(r.key)||0)+r.value);
      line('指定技能',[...skills].map(([k,v])=>skillNames.get(k)+' +'+fmt(v)+'%').join(' · '),gearPreview);
      if(out.sets.some(s=>s.hell)){
        const hell=out.sets.filter(s=>s.hell);
        const bonus=hell.reduce((total,s)=>add(total,s.stats),{});
        const summary=el(gearPreview,'div','ho-hell-summary');
        el(summary,'b',null,'地獄 V · '+hell.map(s=>s.name+' '+s.count+' 件').join('、'));
        el(summary,'p','ho-stat',describe(bonus)||'單套須達 2 件才有加成');
        el(summary,'small',null,'已含在上方裝備數值。套裝按 2、4、6 件逐階累加，混搭按各屬性封頂。HP 加成會影響實戰模擬的猛瑪踐踏。');
      }
      line('卡片常駐',describe(plan.stats));
      const effects=new Map();
      for(const {card,index} of plan.applied){
        if(card.special&&(!effects.has(card.id)||effects.get(card.id).index<index))effects.set(card.id,{card,index});
      }
      for(const {card,index} of effects.values()){
        const status=cardEffectStatus(card.id,index,data.combat);
        el(panel,'p',status.includes('待確認')?'ho-warning':'hl-note',card.name+' · '+data.cards.tiers[card.tier][index]+'　'+status);
      }
      line('套裝與狀態',[describe(set.stats),o.multiplier!==1?'技能傷害 ×'+fmt(o.multiplier):'',
        set.cooldownMultiplier!==1?'冷卻 ×'+fmt(set.cooldownMultiplier):''].filter(Boolean).join(' · '));
      if(plan.boost.length)el(panel,'p','hl-note',plan.boost.join('、')+'卡的常駐數值已含 ×1.3。');
      if(plan.extras.length)el(panel,'p','ho-warning','超出上限的卡片保留原位，暫停生效。'+plan.extras.join('、'));
      if(!plan.capacity['盾']&&selected.some(x=>x.card.slot==='盾'))
        el(panel,'p','ho-warning','V0.34.0 盾牌卡只在盾牌上生效。已保留選擇，配戴有孔盾牌後才會計算。');
      if(out.entries.some(e=>e.reason))el(panel,'a','ho-warning','部分裝備不適用，請回裝備頁查看 →').href='#gear';
      if(out.notes?.length)el(gearPreview,'p','hl-note',out.notes.join(' '));
      if(plan.applied.length){
        const detail=disclosure(panel,'cards','ho-detail');
        el(detail,'summary',null,'查看每張卡的部位、等級及加成');
        for(const {card,index,copies,slot,bonus,factor} of plan.applied){
          const row=el(detail,'div','ho-source');
          link(row,'./atlas.html#cards/'+card.id,card.name);
          el(row,'span',null,slot+' · '+data.cards.tiers[card.tier][index]+' · '+copies+' 張'+(factor!==1?' · ×1.3':'')+'　每張 '+(describe(bonus)||'無常駐輸出加成'));
        }
      }
      if(plan.applied.some(x=>[4403,4973,4229].includes(x.card.id))){
        el(panel,'p','hl-note','齊爾【超頻】只退還非普攻、非環繞職業技能的剩餘冷卻。卡片獨立冷卻不變。面板不預扣秒數。一般齊爾與鐘塔守護者可在實戰模擬設定小怪擊殺間隔，英雄版退還待確認。');
        el(panel,'a','myth-ref','比較齊爾擊殺退還與套裝超頻 →').href='./myths.html#myths/kiel';
      }
      const rows=el(panel,'div','ho-sets');
      const all=set.rows.flatMap(r=>r.controls);
      for(const effect of Object.values(mechanisms))if(effect.control)all.push(effect.control);
      for(const k of Object.keys(toggles))if(!all.some(c=>c.key===k&&c.checked)){
        delete toggles[k];cache.clear();
      }
      function condition(card,c){
        const input=check(card,c.label,c.checked,on=>{
          if(c.group)for(const other of all)if(other.group===c.group)delete toggles[other.key];
          toggles[c.key]=on;request();
        });
        input.dataset.condition=c.key;
        if(focus===c.key)input.focus({preventScroll:true});
      }
      function box(name,status,hit,parent=rows){
        const box=el(parent,'div','ho-set'+(hit?' ho-active':''));
        const title=el(box,'div','ho-heading');
        el(title,'b',null,name);
        el(title,'strong',null,status);
        return box;
      }
      for(const r of [...set.rows].sort((a,b)=>Number(b.active)-Number(a.active))){
        const card=box(r.name,r.count+' '+r.unit+' · '+(r.active?'已湊齊':r.tiers[0].status),r.active);
        if(r.active&&r.coverage)el(card,'p','hl-note',r.coverage);
        const desc=disclosure(card,r.id);
        el(desc,'summary',null,'門檻與效果'+(r.hint?' · '+r.hint:''));
        for(const t of r.tiers)el(desc,'p',t.active?'ho-stat':'hl-note',t.count+' '+r.unit+'（'+t.status+'）'+t.effect);
        const links=el(desc,'div','ho-actions');
        button(links,'挑選成員卡',()=>cardUI.filterSet(r.id));
        link(links,'./sets.html#sets/'+r.id,'套裝詳情');
        if(r.note)el(card,'p','hl-note',r.note);
        if(r.controls.length)el(card,'small',null,'勾選會假設該狀態全程生效，取代同一效果的自動判斷。');
        for(const c of r.controls)condition(card,c);
      }
      const gearRows=el(gearPreview,'div','ho-sets');
      for(const r of out.sets){
        const hit=r.tiers.some(t=>t.active);
        const card=box(r.name,r.count+' 件 · '+(hit?'已達門檻':'尚未達標'),hit,gearRows);
        if(r.requirement)el(card,'small',null,r.requirement);
        if(r.hell)el(card,'small',null,'以下為各階新增的原值。實際合計請看上方地獄 V 摘要。');
        for(const t of r.tiers){
          el(card,'p',t.active?'ho-stat':'hl-note',t.pieces+' 件 · '+(t.statsText||t.effect));
          if(t.mechanism)el(card,'p','hl-note',t.mechanism);
          if(t.cooldownNote)el(card,'p','hl-note',t.cooldownNote+'未計入 DPS。');
        }
        const effect=mechanisms[r.id];
        if(effect?.note)el(card,'p','hl-note',effect.note);
        if(effect?.control)condition(card,effect.control);
      }
      rows.hidden=!rows.childElementCount;
    }
    function snapshot(){
      return {
        gear:entries.map(piece=>({...piece,...(piece.rolls?{rolls:gear.cleanRolls(piece.rolls)}:{})})),slot:slot.value,q:query.value,open:true,quick:quickPanel?.snapshot(),
        ...settings,conditions:Object.keys(toggles).filter(k=>toggles[k]),expanded:expanded(),cards:cardUI.snapshot()
      };
    }
    function restore(state,notify=true){
      if(!Array.isArray(state?.gear))return;
      syncing=true;
      try{
        entries=restoreEntries(gear,state.gear);
        slot.value=gear.slots.includes(state.slot)?state.slot:gear.slots[0];
        query.value=typeof state.q==='string'?state.q.slice(0,100):'';
        settings.hand=['auto','single','bare','two','dual'].includes(state.hand)?state.hand:'auto';
        settings.enhance=enhance.checked=state.enhance!==false;
        settings.giftSlot=gift.value=giftSlots.has(state.giftSlot)?state.giftSlot:'';
        const keys=list=>Array.isArray(list)?list.slice(0,64).filter(k=>typeof k==='string'&&/^[a-zA-Z0-9-]{1,48}$/.test(k)):[];
        // The current target and set evaluator decide which switches still apply.
        toggles=Object.fromEntries(keys(state.conditions).map(k=>[k,true]));
        reopen=keys(state.expanded);
        cardUI.restore(state.cards);
        redraw();
        quickPanel?.restore(state.quick);
      }finally{syncing=false}
      if(notify)refresh();
    }
    const byId=new Map(data.cards.cards.map(c=>[c.id,c]));
    function preview(id,ctx,state,prior){
      const picks=cards.entriesFor(state.cards.picks,key=>prior?.has(key)?prior.get(key):byId.get(key),data.cards.tiers);
      return evaluate(gear,gear.compute(state.gear,id,ctx),picks,data.cards.sets,{...settings,
        hand:state.hand??settings.hand,
        enhance:state.enhance??settings.enhance,giftSlot:state.giftSlot??settings.giftSlot,...ctx,job:id,toggles:{...toggles}});
    }
    return {sync,read,show,showHP,snapshot,restore,preview,gear,openCards:cardUI.open,restorePanels:cardUI.restorePanels,setRaidGrades:cardUI.setRaidGrades,
      element:()=>parts?.element||'',hands:()=>({...parts?.hands,grip:({single:'shield',bare:'single',two:'two',dual:'dual'})[maxSlots(gear,parts,job,settings.hand).hand]})};
  }
  return {apply,evaluate,mount,describe,socketPlan,maxSlots,cardEffectStatus};
})();
if(typeof module==='object'&&module.exports)module.exports=HansOutfit;
