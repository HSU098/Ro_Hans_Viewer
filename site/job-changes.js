'use strict';
// Distinguish explicit parameter pairs from on/off projections. No old
// coefficient can be inferred just from a new limit or a registration.
const HansJobChanges=(()=>{
 const node=typeof module==='object'&&module.exports;
 const model=node?require('./skill-model.js'):HansModel;
 const search=node?require('./search.js'):HansSearch;
 const modes={stage:'一般',hero:'英雄',bd:'無際',solo:'個人副本',raid:'遠征',wb:'世界王'};
 const standard=['stage','hero','bd','solo'];
 const kinds={hit:'段數',cd:'冷卻',direct:'直擊倍率',effect:'範圍與效果',trigger:'觸發與上限',forge:'魔法鍛造',other:'其他設定'};
 const stages=['','一轉與擴充','二轉','三轉'];
 const judex={
   use:'審判庭的聖屬性魔法。鎖定視野內最強的敵人，連打 3 發，每發間隔 0.18 秒。周圍敵人受到一半傷害，對不死系傷害加倍。',
   limit:'「審判之光」屬於審判庭，「讚美詩」屬於讚美詩班。三轉只能專精一棵樹，同一套配點無法兼學。公告 3 → 7 道指主目標的等值傷害。自身增益的實際取得途徑待確認。',
   party:'「讚美詩」是輔助技，基礎效果為施放者急速 +15、暴擊率 +8%，持續 10 秒。附近隊友獲得急速 +15、傷害 +8%，遊戲把這份增益記為「天使之賜福」，因此隊友唱詩也無法觸發三倍。「讚頌」則是另一招範圍攻擊。',
   rule:'第一發造成正傷害的審判直擊會檢查自身是否有「讚美詩」增益。若有，從首批命中的存活敵人中鎖定累積受傷最高的一隻。鎖定後 1.2 秒內，只有打中牠的後續審判之光能套用三倍。首發照常，卡片追擊不參與鎖定。',
   example:'假設每發原本打 100，三發全中是 300。只有在上述條件成立、後兩發都打中鎖定目標時，才是 100、300、300，共 700。一般配點的試算不加這筆傷害。'
 };
 function mechanic(e){
   const more=e('details',null,'jc-mechanic');
   more.append(e('summary','為什麼審判庭會提到「讚美詩」？'));
   for(const [label,text] of [['技能差異',judex.party],['觸發條件',judex.rule],['三發範例',judex.example]]){
     const p=e('p');p.append(e('strong',label),e('span',text));more.append(p);
   }
   const link=e('a','如何區分卡片追加傷害與審判三倍？ →','myth-ref');
   link.href='./myths.html#myths/judex';more.append(link);
   return more;
 }
 const weapons={bow:'弓',sword:'單手劍',twohand:'雙手劍',spear:'單手槍',lance:'雙手槍',axe:'單手斧',axe2:'雙手斧',blunt:'鈍器'};
 const num=(x,n=4)=>String(+x.toFixed(n));
 function source(id){
   if(id.startsWith('atk_'))return (weapons[id.slice(4)]||id)+'普攻';
   return '陷阱 · '+id;
 }
 function diff(kind,label,from,to,unit,scope,note='',basis='設定'){
   const change=to-from;
   const sign=change>0?'+':change<0?'−':'';
   const amount=unit==='×'?Math.abs(change)*100:Math.abs(change);
   const suffix=unit==='%'?' 個百分點':unit==='×'?'%':unit;
   let delta=change?sign+num(amount,unit==='秒'?4:2)+suffix:'不變';
   if(change&&from>0&&unit!=='%'&&unit!=='×')delta+='（'+sign+num(amount/from*100,2)+'%）';
   const display=n=>unit==='×'?'×'+num(n):num(n)+unit;
   return {kind,label,from,to,before:display(from),after:display(to),delta,scope,note,basis};
 }
 function effect(id,[key,a,b],i,m){
   if(key==='prob'){
     const name={reproduce:['暈眩','冰凍'],warg_strike:['暈眩']}[id]?.[i]||'觸發';
     return diff('effect',name+'機率',a*100,b*100,'%',m);
   }
   const [label,unit,note]={
     duration:['持續時間','秒'],radius:['技能範圍半徑','',id==='holy_light'?'HANS 公告指濺射範圍，距離單位待確認。':'距離單位待確認。'],
     count:id==='holy_smite'?['附加熱忱','層','HANS 公告記載聖擊增加 1 層熱忱，未列出攻擊段數變動。']:['次數','','對應效果待確認。'],num:[id==='esma'?'每目標連數倍率':'爆發參數','']
   }[key]||['效果參數','','作用待確認。'];
   return diff('effect',label,a,b,unit,m,note);
 }
 // Collect identical comparisons across modes, keeping the target and the
 // actual mode mask. World bosses never generate a second mob comparison.
 // A registered ceiling is a bound on the mode-specific extra factor.
 // The encounter itself can still scale or cap the resulting damage.
 const gain=factor=>num((factor-1)*100,2)+'%';
 // These percentages are relative to the same hit without the condition.
 // Keep scene scaling and always-on multipliers out of the raw ceiling.
 function conditionText(job,item,l){
   const id=item.id,top=gain(l.ceiling);
   const max='這招傷害最多增加 '+top+'。';
   switch(job.id){
     case 'swordsman':return '施放怒爆後 10 秒內，'+item.name+'傷害最多增加 '+top+'。';
     case 'mage':return '鎖定世界王後 1 秒內，對王傷害最多增加 '+top+'，附近小怪不受影響。';
     case 'merchant':return '遠征每 0.5 秒檢查一次，生效後 1.2 秒內，'+max;
     case 'hunter':return '遠征定時刷新加成，每次持續 1 秒。'+max;
     case 'alchemist':return '遠征定時刷新加成，每次持續 2 秒。'+max;
     case 'monk':return '遠征打小怪時，傷害最多增加 '+top+'。打頭目沒有這項加成。';
     case 'sage':return '站在火元素領域內時，崩裂術傷害最多增加 '+top+'。';
     case 'mechanic':return '世界王戰裝備臂砲、熱度達 12 且有目標時，7 秒內傷害最多增加 '+top+'。';
     case 'genetic':return (id==='cart_cannon'?'腐蝕每 2 層多一份傷害，最多 4 份。':'')+'指定目標在印記內再增加 15% 傷害。';
     case 'ranger':return id==='aimed_bolt'?'世界王戰施放後 30 秒內傷害增加 41%，鎖定本體時最多增加 '+top+'。':'世界王戰施放後 30 秒內，'+max;
     case 'royal_guard':if(id==='earth_drive')return '每 0.5 秒檢查一次，生效後 1.2 秒內，'+max;
     case 'crusader':return '受傷扣血時疊層，施放時消耗。每層增加 10% 傷害，10 層最多增加 '+top+'。';
     case 'bard':case 'minstrel':return '不諧和音命中後，每層增加 5% 傷害，最多 4 層，持續 2 秒。'+(job.id==='bard'&&id==='dissonance'?'遠征再加成，合計最多增加 '+top+'。':'');
     case 'star_emperor':case 'star_gladiator':return '日、月、星招式換系施放時，'+max+'連用同系不觸發。';
     case 'soul_linker':case 'soul_reaper':return '同一目標每層靈魂增加 '+(job.id==='soul_linker'?6:21)+'% 傷害，5 層最多增加 '+top+'，持續 8 秒。';
     case 'sura':return '蓄氣時每顆氣球增加 5% 傷害，3 顆最多增加 '+top+'。';
     case 'super_novice':return '交替施放不同職業的技能，每層增加 10% 傷害。6 層後回到 3 層，70 級起含等級加成最多增加約 '+num((l.ceiling-1)*100,1)+'%。';
     case 'knight':return '一般場次傷害增加 2.2%，遠征再加 13%，合計約增加 15.49%。';
     case 'sorcerer':return (l.scope.includes('stage')?'一般、英雄與個人副本中，共鳴的 12 秒內對應元素傷害增加 3%。':'')+'遠征只對小怪增加 50% 傷害。';
     case 'rune_knight':{
       if(id==='ignition_break')return '無際裝備這招時傷害加倍，已包含在上方傷害係數。';
       const raid={pierce:1.18,bowling_bash:1.317,dragon_breath:1.444}[id];
       return (raid?'遠征最多增加 '+gain(raid)+' 傷害，':'')+'世界王最多增加 '+top+' 傷害。';
     }
     case 'wizard':return '雷鳴術命中 1 發後補上 5 發傷害，遠征頭目補傷會降低。世界王改為定時刷新加成。';
     default:return '觸發條件待確認，未計入固定傷害。';
   }
 }
 function trigger(job,id,r){
   const all=r.modes,raid=['raid'],world=['wb'],both=['raid','wb'];
   const rule=(label,scope,note)=>({kind:'trigger',label,scope:scope.filter(m=>all.includes(m)),basis:'機制',
     ceiling:r.dynamic,after:'傷害最多增加 '+gain(r.dynamic),note:note+' 場景與目標會影響加成，實際結算待確認。'});
   switch(job){
     case 'rune_knight':{
       if(id==='ignition_break')return {...rule('無際專屬增傷',['bd'],'無際篇章裝有點火爆破時啟用。'),
         after:'額外 ×2 · 已計入直擊',note:'無際篇章裝有這招就生效。額外 ×2 已計入直擊列，不再乘第二次。個人副本沒有這項加成，改版前的額外倍率待確認。'};
       const k={pierce:1.18,bowling_bash:1.317,dragon_breath:1.444}[id];
       return rule('依場次額外增幅',k?both:world,(k?'遠征 ×'+k+'，':'')+'世界王 ×'+num(r.dynamic)+'。一般關卡不觸發。');
     }
     case 'alchemist':return rule('遠征傷害加成',raid,'遠征定時刷新這招的額外倍率，每次維持 2 秒。');
     case 'hunter':return rule('遠征傷害加成',raid,'遠征期間定時刷新 1 秒的額外倍率，約增加 8.7%。');
     case 'merchant':return rule('遠征傷害加成',raid,'遠征每 0.5 秒檢查一次，效果持續 1.2 秒。');
     case 'monk':return rule('遠征小怪加成',raid,'遠征額外增幅作用於小怪。頭目的場次縮放為 0。');
     case 'knight':return {...rule('現職與遠征增幅',all,'一般 ×1.022，遠征再乘 1.13。'),after:'一般 ×1.022 · 遠征約 ×1.1549'};
     case 'wizard':return rule('雷鳴術合併傷害',all,'直擊 1 發，另補相當於 5 發的傷害，世界王改為刷新增幅。遠征頭目補傷按 73% 估計，合計約 4.65 倍。卡片不多算 5 次命中。');
     case 'mage':return rule('鎖定世界王',world,'只對鎖定的世界王生效，每次維持 1 秒，不擴及附近小怪。');
     case 'genetic':return rule('推車命中指定目標',world,(id==='cart_cannon'?'腐蝕每 2 層多一份，最多 4 份。':'')+'目標位於印記內再乘 1.15，限選中的目標。');
     case 'mechanic':return rule('熱度達標',world,'熱度至少 12，裝有這招並找到目標時，世界王場次可維持 7 秒。');
     case 'ranger':return rule('世界王強化',world,id==='aimed_bolt'?'施放後 ×1.41，鎖定世界王本體時最高 ×2.29，持續 30 秒。':'世界王場次施放後可獲得 30 秒增幅。');
     case 'royal_guard':if(id==='earth_drive')return rule('遠征與世界王加成',both,'每 0.5 秒檢查一次，生效 1.2 秒。');
       // Both classes consume accumulated stacks on Grand Cross.
     case 'crusader':return rule('受傷後累積層數',all,'受到傷害導致 HP 下降時疊層，間隔至少 0.3 秒。施放時消耗，每層 +10%，最多 10 層，維持 0.6 秒。'+(job==='crusader'?'遠征與世界王另有限定目標。':''));
     case 'bard':case 'minstrel':return rule('不諧和音疊層',all,'不諧和音有效命中可疊層，間隔至少 0.4 秒。每層 +5%，最多 4 層，疊層維持 2 秒。'+(job==='bard'&&id==='dissonance'?'僅遠征再乘 1.12，其他場次最多 ×1.2。':''));
     case 'sage':return rule('站在火元素領域內',all,'人物在火元素領域內時，崩裂術可獲得額外增幅。離開後不再刷新。');
     case 'sorcerer':{
       const resonance=!['elemental_spirit','psychic_wave','vacuum_extreme','napalm','soul_strike','fire_wall','sight'].includes(id);
       return rule('元素共鳴與遠征',resonance?['stage','hero','solo','raid']:raid,
         (resonance?'一般、英雄、個人副本在 12 秒共鳴期間使用對應元素 ×1.03。':'')+'遠征另外採 ×1.5，頭目縮放為 0，只對小怪有收益。');
     }
     case 'soul_linker':case 'soul_reaper':return rule('指定目標的靈魂層數',job==='soul_linker'?all.filter(m=>m!=='raid'):all,'靈魂加成綁定目標，持續 8 秒，每層 +'+(job==='soul_linker'?6:21)+'%，最多 5 層。換目標不沿用原目標倍率。');
     case 'star_emperor':case 'star_gladiator':return rule('切換日月星招式',all,'本次技能須與上一招屬於不同系別。連用同系技能不觸發。'+(job==='star_gladiator'?'另受觸發間隔限制，朔月腳附近有頭目時不套用。':''));
     case 'super_novice':return rule('切換技能來源職業',all,'連續施放不同來源職業的技能可累積層數，每層 +10%。達 6 層回落到 3 層。有效等級達 70 另乘 1.098726，不能當作全程滿層。');
     case 'sura':return rule('蓄氣中的氣球數',all,'蓄氣有效期間每顆 +5%，最多採計 3 顆。沒有氣球時不增加。');
     case 'swordsman':return rule('怒爆後的物理增幅',all,'怒爆本身不會再加成。10 秒結束後，這項傷害加成也會結束。');
     default:return rule('額外倍率待核對',all,'尚未確認啟用方式，不計入固定直擊。');
   }
 }
 // Keep the relative multiplier for DPS calculations. Display the original
 // boss coefficient times this factor only when the target is a boss.
 function summaryText(job,item,l){
   if(l.ceiling)return conditionText(job,item,l);
   let {label,before,after}=l;
   if(l.kind==='direct'){
     const boss=label.startsWith('頭目');
     const base=boss?job.factors[item.id]?.[2]||1:1;
     label=boss?'對頭目傷害係數':label.startsWith('小怪')?'對小怪傷害係數':'全目標傷害係數';
     before='×'+num(base*l.from);after='×'+num(base*l.to);
   }
   if(l.kind==='forge')return '單持武器鍛造 +10 時，傷害倍率最高 '+after+'。';
   if(item.id==='judex'&&l.kind==='trigger')return '自身有讚美詩時，首發後 1.2 秒內命中同一存活主目標的後兩發可達 ×3。正常配點無法兼學，觸發途徑待確認。';
   if(!before)return label+' · '+after;
   if(l.from===l.to)return label+'維持 '+after+'。';
   const verb=l.to<l.from?(l.kind==='cd'||after.endsWith('秒')?'縮短至':'降低至'):'提升至';
   return label+'由 '+before+' '+verb+' '+after+'。';
 }
 function example(l){
   if(l.kind==='direct')return (l.label.includes('係數')?'同一係數基準':'同一次命中')+'原為 1,000，套用這一列後約 '+num(l.to*1000,2)+'。';
   if(l.kind==='hit'&&l.label==='日月連動')return '10 秒內日、月技能各放過一次，下一記閃光踢才有額外兩腳。';
   if(l.kind==='hit')return '全中時 '+l.before+' → '+l.after+'。目標分散或移動時，單體命中可能更少。';
   if(l.kind==='cd')return '從第 0 秒施放，忽略詠唱與急速，下次可用時間從 '+l.before+' 改為 '+l.after+'。';
   if(l.kind==='forge')return '符合條件的 1,000 傷害，套用此鍛造倍率後為 1,750。';
   if(l.label==='最多目標')return '場上只有一隻王時，新增目標不會多打一輪。';
   if(l.kind==='effect'&&l.label.includes('機率'))return '每 100 次有效判定，平均觸發次數由 '+num(l.from)+' 變為 '+num(l.to)+'。';
   if(l.kind==='effect'&&l.to!=null)return '同一次施放的'+l.label+'由 '+l.before+' 改成 '+l.after+'，不能直接換算成增傷。';
   if(l.label==='無際專屬增傷')return '頭目基準 1,000，個人副本為 1,186，無際為 2,372。';
   if(l.label==='增幅縮放')return '假設額外增幅為 10%，乘上縮放係數 '+(l.scale??1)+' 後，'+(l.scale!=null?'對頭目':'這項')+'增幅為 '+num((l.scale??1)*10)+'%。';
   if(l.label==='消耗係數')return '若原本消耗 100 單位，'+(l.after.includes('0.6667')?'手動約消耗 66.67，自動消耗 100。':'手動消耗 50，自動消耗 0。');
   if(l.label==='目標上限')return '場上有 30 隻敵人時，這一項最多選取 24 隻，單王不會因此多打 24 段。';
   if(l.label.startsWith('讚美詩連動'))return '一般三發各 100 合計 300。若符合條件，首發仍是 100，後兩發才可能各 300。';
   if(l.label==='技能連動')return '盾壓正在冷卻時，加農矛可每秒重置一次。裝備大地衝擊時落點另追 3 震，每震 35%。沒有觸發就照原冷卻。';
   if(l.label==='延遲補傷')return '目標在 1 秒時已被擊倒，就沒有 1.3 秒後的補傷。';
   if(l.label==='下次詠唱')return '觸發後第一次詠唱由 '+l.before+' 降到 '+l.after+'，下一次需重新觸發。';
   if(l.ceiling)return ({
     '怒爆後的物理增幅':'一般場次原本打 200，怒爆後 10 秒內可打 220。增幅只影響期間內符合條件的攻擊。',
     '受傷後累積層數':'累積 3 層時傷害增加 30%，沒有累積就沒有加成。',
     '不諧和音疊層':'2 層時傷害增加 10%。',
     '切換技能來源職業':'未達 70 級時，2 層增加 20% 傷害。',
     '蓄氣中的氣球數':'2 顆氣球增加 10% 傷害。'
   })[l.label]||'若一擊原本打 100，且完整取得這項加成，最多可打 '+num(l.ceiling*100,2)+'。這是單次上限，整場 DPS 另計。';
   return '';
 }
 function project(data,job,id,skill,r){
   const lines=[],totals=new Map();
   function add(label,scope,values){
     const key=label+'/'+JSON.stringify(values);
     if(!totals.has(key))totals.set(key,{label,scope:[],values});
     totals.get(key).scope.push(scope);
   }
   const back=['round_trip','axe_boomerang'].includes(id);
   const base=skill?.model&&r.hits?model.hits[id]??1:null;
   if(id==='warg_strike'){
     lines.push(diff('cd','冷卻重置',9,6,'秒',standard,'滿 6 秒可重置，急速已縮短至 6 秒內則照原冷卻。','條件'));
     lines.push(diff('hit','含延後補傷',2,3,'口',standard,'同次施放第 2 口後 0.45 秒補第 3 口，目標須存活。世界王不補第三口，補傷能否觸發卡片待確認。','條件'));
   }
   if(id==='esma'){
     lines.push(diff('effect','最多目標',1,2,'隻',standard,'目標數不等於單體連數。'));
   }else if(id==='flash_kick'){
     lines.push(diff('hit','日月連動',1,3,'腳',standard,'10 秒內須放過日、月技能。星之印記另計。','條件'));
   }else if(r.hits&&(base===null||id==='arrow_rain'||back)){
     const unscaled=r.modes.filter(mode=>mode!=='raid'&&mode!=='wb');
     lines.push(diff('hit',id==='round_trip'?'滿 6 彈 · 單向段數':back?'單向段數':id==='arrow_rain'?'可變箭數':'段數參數',...r.hits,'段',unscaled,
       base===null?'單一目標實際命中段數待確認。':'場次縮放前的設定。'));
   }
   for(const mode of r.modes){
     const boss=model.jobBoost(data,job.id,id,{mode,boss:true});
     const mob=mode==='wb'?null:model.jobBoost(data,job.id,id,{mode});
     if(base!==null&&id!=='esma')add(boss.magazineHits?'滿 6 彈 · 往返合計':back?'往返合計':id==='arrow_rain'?'含固定 2 箭':'全中段數',mode,
       ['hit',base,base+boss.hits+(boss.magazineHits||0),'段']);
     if(r.cd)add('基礎冷卻',mode,['cd',skill.cd,skill.cd*(1-boss.cdCut),'秒']);
     if(mob&&mob.factor===boss.factor){
       if(boss.factor!==1)add('全目標直擊',mode,['direct',1,boss.factor,'×']);
     }else{
       if(mob&&mob.factor!==1)add('小怪直擊',mode,['direct',1,mob.factor,'×']);
       if(boss.factor!==1)add('頭目直擊',mode,['direct',1,boss.factor,'×']);
     }
   }
   for(const {label,scope,values:[kind,a,b,unit]} of totals.values()){
     const initial=job.factors[id]?.[2];
     let note=label==='頭目直擊'&&initial&&initial!==1?
       (id==='judex'?'打頭目時直接生效，不需要「讚美詩」。':'')+
       '含原有對王係數 ×'+num(initial)+' → ×'+num(initial*b)+'。':'';
     if(job.id==='rune_knight'&&id==='ignition_break'&&kind==='direct'){
       if(scope.includes('bd'))note+='已包含無際限定的兩倍效果。';
       else note+='無際限定的兩倍效果不適用此列。';
     }
     const exact=kind==='hit'&&r.hits[0]===a&&r.hits[1]===b;
     lines.push(diff(kind,label,a,b,unit,scope,note,exact?'設定':'試算'));
   }
   for(const [i,x] of (r.changes||[]).entries())lines.push(effect(id,x,i,r.modes));
   if(job.id==='arch_bishop'&&id==='judex'){
     // The game tests a buff source, not learned talent ranks. A cap is not
     // a confirmed before/after pair, so do not show a +200% upgrade badge.
     lines.push({kind:'trigger',label:'讚美詩連動 · 後續命中',scope:standard,basis:'待確認',
       to:r.dynamic,after:'上限 ×'+num(r.dynamic),note:judex.limit});
   }else if(r.dynamic){
     lines.push(trigger(job.id,id,r));
   }
   if(id==='tetra_vortex'&&job.id==='warlock'){
     lines.push({kind:'trigger',label:'延遲補傷',after:'1.3 秒後判定',scope:standard,basis:'條件',
       note:'公告 4 → 5 段指傷害等值。目標仍存活且未達 ×1.25 時才可能補足差額。額外卡片判定待確認。'});
   }
   if(id==='cannon_spear'&&job.id==='royal_guard'){
     lines.push({kind:'trigger',label:'技能連動',after:'盾壓、大地衝擊',scope:standard,basis:'條件',
       note:'加農矛每秒最多觸發 1 次盾壓減冷卻。一般、無際與世界王重置，遠征未進階時縮短剩餘冷卻的 88.6%。若同時裝備大地衝擊，落點追加 3 震，每震取近期大地衝擊傷害的 35%。遠征與世界王不計震波補傷。實際命中與卡片觸發待確認。'});
   }
   if(id==='grand_cross'){
     const royal=job.id==='royal_guard';
     lines.push({kind:'other',label:'消耗係數',scope:r.modes,basis:'設定',
       after:royal?'手動 0.6667、自動 1':'手動 0.5、自動 0',note:'舊值與實際消耗待確認。'});
     if(!royal)lines.push({kind:'other',label:'目標上限',scope:['raid'],basis:'設定',after:'24 個',note:'舊值待確認。'});
   }
   if(!lines.length){
     const scale=r.boundless?.scale;
     lines.push({kind:'other',label:'增幅縮放',basis:'設定',scope:scale?['bd']:['wb'],
       scale:scale?.boss,after:scale?'小怪 '+num(scale.mob)+'、頭目 '+num(scale.boss):Number.isFinite(r.scale?.wb)?num(r.scale.wb):'待確認',
       note:'只調整額外增幅。舊值及實際影響待確認。'});
   }
   if(skill&&!skill.model)for(const l of lines)if(l.kind==='direct')l.label=l.label.replace('直擊','係數');
   return lines;
 }
 // Announced mechanics can reference a prerequisite or a follow-up that has
 // no entry of its own in the direct multiplier table.
 const related={
   swordsman:[['magnum','施放後 10 秒內強化狂擊、劍刃之舞、盾擊與指定普攻，短劍除外。怒爆本身不多乘一次。']],
   rogue:[['raid','背刺落地時要裝備潛擊，才會追加一次潛擊單下 50% 的範圍傷害。']],
   arch_bishop:[['lauda_ramus','只檢查自身的讚美詩增益。和審判之光分屬兩棵互斥天賦樹，正常配點不計三倍。']],
   warlock:[['summon_spheres','啟動元素法球後，下一次彗星術的詠唱時間減半。不是冷卻減半。']],
   star_gladiator:[['tornado_kick','普攻有 25% 機率接踢，第 5 次成功時追加迴旋踢。']],
   star_emperor:[
     ['star_emperor_advent','日、月、星各施放過一次，最多每 7.5 秒觸發一次。一般、無際重置剩餘冷卻。未進階時遠征不減，世界王縮短剩餘冷卻 45%。'],
     ['tornado_kick','普攻有 25% 機率接踢，第 5 次成功時追加迴旋踢。']
   ]
 };
 function connections(data,job){
   return (related[job]||[]).map(([id,note])=>({id,note,skill:data.skills.find(s=>s.id===id)}));
 }
 function catalog(data){
   const skills=new Map(data.skills.map(s=>[s.id,s]));
   const jobNames=new Map(data.jobs.map(j=>[j.id,j.name]));
   const seen=new Set(),duplicate=new Set();
   for(const s of data.skills){
     if(seen.has(s.name))duplicate.add(s.name);
     seen.add(s.name);
   }
   return data.jobs.map(job=>{
     const list=new Map();
     const get=id=>{
       if(!list.has(id)){
         const skill=skills.get(id);
         const name=skill?skill.name+(duplicate.has(skill.name)?'（'+jobNames.get(skill.job)+'）':''):source(id);
         list.set(id,{id,skill,name,lines:[]});
       }
       return list.get(id);
     };
     const entries=data.jobUpdates[job.id]?.entries||{};
     for(const [id,row] of Object.entries(entries)){
       const item=get(id);
       item.lines.push(...project(data,job,id,item.skill,row));
     }
     for(const id of data.elements.forge.spells[job.id]||[]){
       const item=get(id);
       const hit=model.elementHit(data.elements,item.skill,{jobId:job.id,chapter:true,forge:'water',forgeLevel:10});
       item.lines.push(diff('forge','魔法鍛造',1,1+hit.forgeBonus/100,'×',standard,
         '單持 +10 範例，單持 +9 已達上限。不限鍛造屬性。遠征、世界王不適用。','試算'));
     }
     if(job.id==='warlock'){
       const comet=get('comet'),time=comet.skill.cast;
       comet.lines.push(diff('trigger','下次詠唱',time,time*model.timedCast(job.id,'comet','stage',1).cast,'秒',
         standard,'元素法球觸發後僅下一次彗星術生效。已瞬發時沒有收益。','條件'));
     }
     const items=[...list.values()];
     for(const item of items){
       for(const l of item.lines)l.example=example(l);
       item.keywords=search.normalize([job.name,...job.aliases,job.id,item.name,item.id,search.spellAliases[item.id],
         item.id==='comet'?'元素法球':item.id==='judex'?'審判庭 讚美詩班':'',...item.lines.map(l=>kinds[l.kind]+l.label+(l.ceiling?l.note:''))].join(' '));
     }
     return {job,items,links:connections(data,job.id),count:Object.keys(entries).length};
   });
 }
 function select(groups,{job='',mode='',kind='',q=''}={}){
   const words=search.terms(q);
   const result=[];
   for(const g of groups){
     if(job&&job!==g.job.id&&job!==String(g.job.stage))continue;
     const items=[];
     for(const item of g.items){
       if(!search.matches(words,item.keywords))continue;
       const lines=item.lines.filter(l=>(!mode||l.scope.includes(mode))&&(!kind||kind===l.kind));
       if(lines.length)items.push({...item,lines});
     }
     const empty=!g.count&&!kind&&!mode&&search.matches(words,search.normalize([g.job.name,g.job.id,...g.job.aliases].join(' ')));
     const links=kind&&kind!=='trigger'?[]:(g.links||[]).filter(l=>search.matches(words,search.normalize([g.job.name,l.skill?.name,l.id,l.note].join(' '))));
     if(items.length||empty||links.length)result.push({...g,items,links});
   }
   return result;
 }
 function elementExample(data){
   const bash=data.skills.find(s=>s.id==='bash');
   return [true,false].map(previous=>model.elementHit(data.elements,bash,{region:true,defense:'fire',level:3,
     forge:'water',forgeLevel:10,grip:'single',converter:'fire',previous}));
 }
 // Conditionals enter the raw coefficient before the boss/mob scale and cap.
 function ranges(data,job,item){
   const id=item.id,r=data.jobUpdates[job]?.entries[id];
   const all=!r?.dynamic?[]:id==='judex'?standard:trigger(job,id,r).scope;
   return ['stage','bd','raid','wb'].map(mode=>{
     let peak=all.includes(mode)?r.dynamic:1;
     if(peak>1){
       if(job==='sorcerer'&&mode!=='raid')peak=1.03;
       if(job==='knight')peak=1.022*(mode==='raid'?1.13:1);
       if(job==='bard'&&id==='dissonance'&&mode!=='raid')peak=1.2;
       if(job==='rune_knight'&&mode==='raid')peak=({pierce:1.18,bowling_bash:1.317,dragon_breath:1.444})[id]||1;
       if(job==='wizard'&&mode!=='wb')peak=1; // Separate supplemental damage
     }
     const pair=boss=>[job==='knight'?peak:1,peak].map(triggerFactor=>model.jobBoost(data,job,id,{mode,boss,triggerFactor}).factor);
     return {mode,boss:pair(true),mob:mode==='wb'?null:pair(false)};
   });
 }
 function compactRates(columns){
   const groups=new Map();
   const rate=pair=>{
     if(!pair)return '';
     const [low,high]=pair;
     if(low===1&&high===1)return '';
     return '×'+num(low)+(high>low+1e-7?' → ×'+num(high):'');
   };
   for(const col of columns){
     const boss=rate(col.boss),mob=rate(col.mob);
     const text=!col.mob||boss===mob?boss:[boss&&'頭目 '+boss,mob&&'小怪 '+mob].filter(Boolean).join('、');
     if(!text)continue;
     if(!groups.has(text))groups.set(text,[]);
     groups.get(text).push(modes[col.mode]);
   }
   return [...groups].map(([rate,places])=>places.join('、')+' '+rate).join(' ｜ ');
 }
 function familyGroups(groups){
   const jobs=new Map(groups.map(g=>[g.job.id,g.job]));
   const families=new Map(groups.filter(g=>!g.job.parent).map(({job})=>[job.id,{
     id:job.id,name:job.name+(job.id==='super_novice'?'':'系'),members:[]
   }]));
   for(const g of groups){
     let root=g.job;
     while(root.parent)root=jobs.get(root.parent);
     families.get(root.id).members.push(g);
   }
   for(const f of families.values())f.members.sort((a,b)=>a.job.stage-b.job.stage);
   return [...families.values()];
 }
 function mount(data,e,$,kindsBySkill){
   const get=id=>$('jc-'+id);
   const results=get('results'),jobs=new Set(data.jobs.map(j=>j.id));
   let families,inspection,dirty=true,opened=new Set(),jump;
   const edition=get('version');
   function showEdition(version){
     const previous=version==='0.33.2';
     edition.selectedIndex=previous?1:0;
     get('current').hidden=previous;
     get('previous').hidden=!previous;
   }
   edition.onchange=()=>{showEdition(edition.value);window.HansApp?.remember()};
   function snapshot(){
     return {inspection,help:get('help').open,version:edition.value,opened:[...opened]};
   }
   function restore(state={}){
     get('help').open=state.help===true;
     showEdition(state.version??(state.archive?'0.33.2':data.version));
     const last=state.inspection;
     inspection=jobs.has(last?.job)&&data.skills.some(x=>x.id===last.skill)?{job:last.job,skill:last.skill}:null;
     opened=new Set(Array.isArray(state.opened)?state.opened.filter(id=>jobs.has(id)):[]);
     jump=null;dirty=true;
   }
   // Context links open matching entries without removing any other jobs.
   function locate(target){
     showEdition(data.version);
     jump=target;dirty=true;
   }
   function row(l){
     const el=e('div',null,'jc-line');
     if(l.ceiling){
       el.append(e('p',l.note,'mini'));
       if(l.example&&!l.example.startsWith('若一擊'))el.append(e('p','例 · '+l.example,'jc-example'));
       return el;
     }
     const place=l.scope.length===6?'全部六種場次':l.scope.map(key=>modes[key]).join('、');
     const label=e('div',null,'jc-label');
     label.append(e('small',l.basis),e('strong',l.label),e('span',place));
     const values=e('div',null,'jc-values');
     if(l.before)values.append(e('span',l.before),e('span','→'));
     values.append(e('strong',l.after));
     if(l.delta)values.append(e('b',l.delta,l.to===l.from?'jc-same':''));
     el.append(label,values);
     if(l.note)el.append(e('p',l.note,'mini'));
     if(l.example)el.append(e('p','例 · '+l.example,'jc-example'));
     return el;
   }
   function detail(g){
     const node=e('div',null,'jc-list');
     if(data.balance?.[g.job.id]){
       const news=e('div',null,'jc-bulletin');
       news.append(e('strong','HANS 職業平衡 · '+g.job.name));
       for(const paragraph of data.balance[g.job.id])news.append(e('p',paragraph));
       if(g.count)news.append(e('small','公告為強化後示例。下方依場次分列試算，數值不重複累加。'));
       node.append(news);
     }else if(!g.count)node.append(e('p','V0.34.0 公告列為維持原設定，本批沒有新增現職增幅。','mini'));
     for(const l of g.links){
       const block=e('div',null,'jc-connected'),link=e('a',l.skill.name+' ↗');
       link.href='#skill-'+l.id;
       block.dataset.jcSkill=l.id;
       block.append(e('small','技能連動'),link,e('span',l.note));
       node.append(block);
     }
     if(data.jobUpdates[g.job.id]?.combinations)node.append(e('p','以下按未進階顯示。遠征與世界王可能依進階技能組合改變，實際倍率待確認。','mini'));
     for(const item of g.items){
       const part=e('div',null,'jc-item');
       part.dataset.jcSkill=item.id;
       if(item.skill){
         const link=e('a',null,'jc-name');
         link.href='#skill-'+item.id;
         link.append(window.HansTalents.skillIcon(item.id,24),e('strong',item.name+' ↗'));
         link.onclick=()=>{inspection={job:g.job.id,skill:item.id}};
         part.append(link);
       }else part.append(e('strong',item.name,'jc-name'));
       const changes=e('div');
       if(item.skill){
         const use=e('p',null,'jc-function');
         const base=item.skill;
         const purpose=item.id==='judex'?judex.use:item.id==='ignition_break'?'火屬性範圍近戰物理攻擊。對同一頭目按每輪實際命中的爆破次數計算。':
           /^初始 .*逐段判定命中/.test(base.note)?base.stat+'，'+base.unit+'基值 '+num(base.value)+'。多段要逐次命中才有完整傷害。':base.note;
         use.append(e('b',kindsBySkill[base.type]),e('span',purpose));
         changes.append(use);
         const hit=window.HansTalents.hitGuide(item.skill);
         changes.append(e('p',[hit.title,hit.talent,'基礎冷卻 '+num(item.skill.cd)+' 秒'].join(' · '),'jc-hit'));
       }
       const scopes=new Map();
       for(const l of item.lines){
         const key=l.scope.join('/');
         if(!scopes.has(key))scopes.set(key,[]);
         scopes.get(key).push(l);
       }
       for(const lines of scopes.values()){
         const group=e('div',null,'jc-brief');
         for(const l of lines){
           const sentence=e('p');
           const badge=l.basis==='試算'||l.ceiling?'試算':l.basis==='待確認'?'待確認':'';
           if(badge)sentence.append(e('small',badge));
           sentence.append(e('span',summaryText(g.job,item,l)));
           group.append(sentence);
         }
         const tags=e('div',null,'jc-tags');
         tags.setAttribute('aria-label','適用場景');
         for(const mode of lines[0].scope)tags.append(e('span',modes[mode]));
         if(!tags.childElementCount)tags.append(e('span','適用場景待確認'));
         group.append(tags);part.append(group);
       }
       for(const l of item.lines){
         if(l.kind==='direct')continue;
         if(['技能範圍半徑','附加熱忱'].includes(l.label)){
           changes.append(e('p',l.note,'mini'));continue;
         }
         changes.append(row(l));
       }
       if(g.job.id==='swordsman'&&item.lines.some(l=>l.ceiling)){
         const stageRates=ranges(data,g.job.id,item);
         const extra=([a,b])=>b>a?'增加 '+gain(b/a):'沒有加成';
         const bd=stageRates.find(x=>x.mode==='bd'),raid=stageRates.find(x=>x.mode==='raid');
         changes.append(e('p','怒爆試算 · 無際打頭目'+extra(bd.boss)+'，打小怪'+extra(bd.mob)+'。遠征打頭目'+extra(raid.boss)+'，打小怪'+extra(raid.mob)+'。','mini'));
       }
       if(item.id==='ignition_break')changes.append(e('p','無際的傷害係數已含兩倍加成。','mini'));
       if(item.id==='judex')changes.append(e('p','對頭目係數提升約 8.35%，不需要讚美詩。下表只顯示額外倍率，已計入前述係數。','mini'));
       if(item.id==='judex'&&item.lines.some(l=>l.kind==='trigger'))changes.append(mechanic(e));
       if(!item.skill)changes.append(e('p','獨立傷害公式及遊戲內名稱待確認。','mini'));
       else if(!item.skill.model&&item.lines.some(l=>l.kind==='direct')){
         changes.append(e('p','只比較技能係數，實際傷害或輔助效果待確認。','mini'));
       }
       if(!item.skill||!item.skill.model)part.append(e('p','實際效果待確認。','jc-condition'));
       if(!item.skill&&!item.id.startsWith('atk_'))part.querySelector('.jc-name').append(e('small',' · 名稱待確認'));
       const info=e('details');
       const rates=compactRates(ranges(data,g.job.id,item));
       info.append(e('summary',rates?'技能說明與倍率':'技能說明'),changes);
       if(rates)info.append(e('p','現職增幅 · '+rates,'jc-rates'));
       part.append(info);node.append(part);
     }
     return node;
   }
   function group(g){
     const d=e('details',null,'jc-group'),summary=e('summary');
     d.dataset.job=g.job.id;
     const phrase=data.balance?.[g.job.id]?.[0]?.split(/[。；]/)[0];
     const desc=g.count?(phrase||g.items.map(i=>i.name).slice(0,3).join('、')):'本次維持原設定';
     summary.append(e('strong',g.job.name),e('small',stages[g.job.stage]),e('span',desc));
     d.append(summary);
     function reveal(){
       if(d.open&&d.childElementCount===1)d.append(detail(g));
     }
     d.open=opened.has(g.job.id);
     reveal();
     d.ontoggle=()=>{
       if(!results.contains(d))return;
       if(d.open)opened.add(g.job.id);else opened.delete(g.job.id);
       reveal();
     };
     return d;
   }
   function render(){
     if(!dirty)return;
     dirty=false;
     if(!families){
       const groups=catalog(data);
       families=familyGroups(groups);
       const changed=groups.filter(g=>g.count);
       const records=changed.reduce((n,g)=>n+g.count,0);
       const spells=Object.values(data.elements.forge.spells).flat().length;
       get('summary').append(e('strong',families.length+' 系 · '+groups.length+' 職'),
         e('span',changed.length+' 職有調整'),e('span',records+' 筆現職增幅'),e('span',spells+' 組魔法鍛造'));
       get('example').textContent=elementExample(data).map(h=>h?data.elements.names[h.attack]+'屬性 ×'+num(h.multiplier):'待確認').join(' → ');
     }
     const target=jump;
     jump=null;
     let first;
     results.replaceChildren();
     for(const family of families){
       const block=e('section',null,'jc-series');
       const title=e('h3',family.name);
       title.id='jc-series-'+family.id;
       title.append(e('small',family.members.length+' 職'));
       block.setAttribute('aria-labelledby',title.id);
       block.append(title);
       for(const g of family.members){
         const match=target&&(target.job===g.job.id||target.skill&&[...g.items,...g.links].some(i=>i.id===target.skill));
         if(match)opened.add(g.job.id);
         const d=group(g);
         block.append(d);
         if(match){
           const skill=target.skill&&[...d.querySelectorAll('[data-jc-skill]')].find(n=>n.dataset.jcSkill===target.skill);
           first??=skill||d;
         }
       }
       results.append(block);
     }
     if(first)requestAnimationFrame(()=>{
       if(first.isConnected&&first.getClientRects().length)first.scrollIntoView({block:'center',behavior:'instant'});
     });
   }
   for(const [key,expand] of [['expand',true],['collapse',false]])get(key).onclick=()=>{
     for(const d of results.querySelectorAll('.jc-group')){
       if(expand)opened.add(d.dataset.job);else opened.delete(d.dataset.job);
       d.open=expand;
     }
   };
   return {render,restore,locate,snapshot,context:id=>inspection?.skill===id?inspection.job:''};
 }
 return {compactRates,summaryText,familyGroups,ranges,catalog,select,elementExample,mount,judex,mechanic,project,modes};
})();
if(typeof module==='object'&&module.exports)module.exports=HansJobChanges;
