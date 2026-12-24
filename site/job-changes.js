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
     duration:['持續時間','秒'],radius:['半徑參數','','距離單位待確認。'],
     count:['次數參數','','對應效果待確認。'],num:[id==='esma'?'每目標連數倍率':'爆發參數','']
   }[key]||['效果參數','','作用待確認。'];
   return diff('effect',label,a,b,unit,m,note);
 }
 // Collect identical comparisons across modes, keeping the target and the
 // actual mode mask. World bosses never generate a second mob comparison.
 // A registered ceiling is a bound on the mode-specific extra factor.
 // The encounter itself can still scale or cap the resulting damage.
 function trigger(job,id,r){
   const all=r.modes,raid=['raid'],world=['wb'],both=['raid','wb'];
   const rule=(label,scope,note)=>({kind:'trigger',label,scope:scope.filter(m=>all.includes(m)),basis:'機制',
     ceiling:r.dynamic,after:'額外倍率最高 ×'+num(r.dynamic),note:note+' 場次縮放前的倍率，實際結算待確認。'});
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
     case 'swordsman':return rule('怒爆後的物理增幅',all,'施放怒爆後，指定物理攻擊在 10 秒內可獲得 +10% 增幅。');
     default:return rule('額外倍率待核對',all,'尚未確認啟用方式，不計入固定直擊。');
   }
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
     '受傷後累積層數':'累積 3 層時為 ×1.3，沒有累積時為 ×1。',
     '不諧和音疊層':'2 層時的疊層倍率是 ×1.1。',
     '切換技能來源職業':'未達 70 級時，2 層提供 ×1.2。',
     '蓄氣中的氣球數':'2 顆氣球提供 ×1.1。'
   })[l.label]||'單看這項額外倍率，基準 100 的上界為 '+num(l.ceiling*100,2)+'，不能視為全場 DPS。';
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
 function mount(data,e,$,kindsBySkill){
   const get=id=>$('jc-'+id);
   const results=get('results'),query=get('query'),version=get('version');
   const controls=['job','kind','mode'];
   const jobs=new Map(data.jobs.map(j=>[j.id,j]));
   function root(id){while(jobs.get(id)?.parent)id=jobs.get(id).parent;return id}
   const families=data.jobs.filter(j=>j.stage===1);
   let family='swordsman';
   for(const j of [...families,{id:'',name:'全部系別'}]){
     const button=e('button',j.name+(j.id&&j.id!=='super_novice'?'系':''));
     button.type='button';button.dataset.family=j.id;
     button.onclick=()=>{family=j.id;get('job').value='';refresh()};
     get('family').append(button);
   }
   for(const stage of [3,2,1]){
     const group=e('optgroup');group.label=stages[stage];
     group.append(new Option(stages[stage]+'全部',String(stage)));
     for(const j of data.jobs.filter(j=>j.stage===stage)){
       group.append(new Option([j.name,...j.aliases].join('／'),j.id));
     }
     get('job').append(group);
   }
   for(const [key,name] of Object.entries(modes))get('mode').append(new Option(name,key));
   for(const [key,name] of Object.entries(kinds))get('kind').append(new Option(name,key));
   let catalogued,inspection,dirty=true,opened;
   function snapshot(){
     return {family,filters:get('filters').open,version:version.value,q:query.value.slice(0,100),job:get('job').value,mode:get('mode').value,
       kind:get('kind').value,inspection,help:get('help').open,opened:opened&&[...opened]};
   }
   function restore(state={}){
     for(const key of [...controls,'version']){
       const field=get(key);
       field.selectedIndex=0;
       if([...field.options].some(o=>o.value===state[key]))field.value=state[key];
     }
     query.value=typeof state.q==='string'?state.q.slice(0,100):'';
     get('help').open=state.help===true;
     family=jobs.has(state.job)?root(state.job):state.family===''||families.some(j=>j.id===state.family)?state.family:
       (query.value||state.job||state.mode||state.kind?'':'swordsman');
     get('filters').open=!!(state.filters||query.value||state.job||state.mode||state.kind);
     const last=state.inspection;
     inspection=jobs.has(last?.job)&&data.skills.some(x=>x.id===last.skill)?{job:last.job,skill:last.skill}:null;
     opened=Array.isArray(state.opened)?new Set(state.opened.filter(id=>jobs.has(id))):null;
     dirty=true;
   }
   function row(l,mode){
     const el=e('div',null,'jc-line');
     const place=mode?modes[mode]:l.scope.length===6?'全部六種場次':l.scope.map(key=>modes[key]).join('、');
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
   function detail(g,mode){
     const node=e('div',null,'jc-list');
     if(data.balance?.[g.job.id]){
       const news=e('details',null,'jc-bulletin');
       news.append(e('summary','HANS 職業平衡 · '+g.job.name));
       for(const paragraph of data.balance[g.job.id])news.append(e('p',paragraph));
       if(g.count)news.append(e('small','公告為強化後示例。下方依場次分列試算，數值不重複累加。'));
       node.append(news);
     }else if(!g.count)node.append(e('p','V0.34.0 公告列為維持原設定，本批沒有新增現職增幅。','mini'));
     for(const l of g.links){
       const block=e('div',null,'jc-connected'),link=e('a',l.skill.name+' ↗');
       link.href='#skill-'+l.id;
       block.append(e('small','技能連動'),link,e('span',l.note));
       node.append(block);
     }
     if(data.jobUpdates[g.job.id]?.combinations)node.append(e('p','以下按未進階顯示。遠征與世界王可能依進階技能組合改變，實際倍率待確認。','mini'));
     for(const item of g.items){
       const part=e('div',null,'jc-item');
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
       for(const l of item.lines)changes.append(row(l,mode));
       if(item.id==='judex'&&item.lines.some(l=>l.kind==='trigger'))changes.append(mechanic(e));
       if(!item.skill)changes.append(e('p','獨立傷害公式及遊戲內名稱待確認。','mini'));
       else if(!item.skill.model&&item.lines.some(l=>l.kind==='direct')){
         changes.append(e('p','只比較技能係數，實際傷害或輔助效果待確認。','mini'));
       }
       const matrix=e('div',null,'jc-matrix');
       const range=([a,b])=>'×'+num(a,4)+(b>a+1e-7?' → ×'+num(b,4):'');
       for(const col of ranges(data,g.job.id,item)){
         const cell=e('div'),a=range(col.boss),b=col.mob&&range(col.mob);
         cell.append(e('small',({stage:'一般',bd:'無際',raid:'副本 · 遠征',wb:'世界王'})[col.mode]));
         if(!b||a===b)cell.append(e('strong',a));
         else cell.append(e('strong','首領 '+a),e('strong','小怪 '+b));
         matrix.append(cell);
       }
       part.append(matrix);
       const notes=new Set();
       const bulletin=data.balance?.[g.job.id]?.flatMap(p=>p.split('。')).find(line=>item.skill&&line.includes(item.skill.name)&&/[：；]/.test(line));
       if(bulletin&&!['judex','cannon_spear'].includes(item.id)&&!item.lines.some(l=>l.label==='怒爆後的物理增幅'))notes.add('公告 · '+bulletin+'。');
       for(const l of item.lines){
         if(l.kind==='trigger')notes.add(l.label+' · '+(l.note||l.after));
         else if(['cd','hit','effect','forge'].includes(l.kind)){
           const field=l.scope.length<6?l.scope.map(m=>modes[m]).join('、')+' · ':'';
           notes.add(field+l.label+' '+(l.before?l.before+' → ':'')+l.after);
         }
       }
       if(item.id==='judex')notes.add('只限自己有讚美詩時，首發後 1.2 秒內命中同一存活主目標的後兩發。首發與卡片追加照常。');
       if(!item.skill)notes.add('僅有來源登錄。技能對應與獨立傷害待確認。');
       else if(!item.skill.model)notes.add('只列登錄係數。輔助效果或實際傷害待確認。');
       if(!notes.size)notes.add('使用這招，依場次與目標套用。');
       if(!item.skill&&!item.id.startsWith('atk_'))part.querySelector('.jc-name').append(e('small',' · 名稱待確認'));
       for(const note of notes)part.append(e('p',note,'jc-condition'));
       const info=e('details');
       info.append(e('summary','前後值、個人副本與範例'),changes);
       part.append(info);node.append(part);
     }
     return node;
   }
   function group(g,mode){
     const d=e('details',null,'jc-group'),summary=e('summary');
     d.dataset.job=g.job.id;
     const phrase=data.balance?.[g.job.id]?.[0]?.split(/[。；]/)[0];
     const desc=g.count?(phrase||g.items.map(i=>i.name).slice(0,3).join('、')):'本次維持原設定';
     summary.append(e('strong',g.job.name),e('small',stages[g.job.stage]),e('span',desc));
     d.append(summary);
     function reveal(){
       if(d.open&&d.childElementCount===1)d.append(detail(g,mode));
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
     const current=version.value==='0.34.0';
     get('current').hidden=!current;get('previous').hidden=current;
     for(const b of get('family').children)b.setAttribute('aria-pressed',String(b.dataset.family===family));
     if(!current){
       const archive=get('archive');
       archive.replaceChildren();
       for(const j of jobs.values())if(!family||root(j.id)===family){
         const d=e('details',null,'jc-group'),h=e('summary');
         h.append(e('strong',j.name),e('small',stages[j.stage]),e('span','屬性擇優 · 全職共通'));
         d.append(h,e('p','無際篇章調整攻擊屬性判定，詳見下方範例。此版各技能分場次倍率待確認。','mini'));
         archive.append(d);
       }
       const hits=elementExample(data);
       get('example').textContent=hits.map(h=>h?data.elements.names[h.attack]+'屬性 ×'+num(h.multiplier):'待確認').join(' → ');
       return;
     }
     if(!catalogued){
       catalogued=catalog(data);
       const changed=catalogued.filter(g=>g.count);
       const records=changed.reduce((n,g)=>n+g.count,0);
       const spells=Object.values(data.elements.forge.spells).flat().length;
       get('summary').append(e('strong',changed.length+' / '+data.jobs.length+' 職有調整'),
         e('span',records+' 筆現職增幅'),e('span',spells+' 組魔法鍛造'));
     }
     const state=snapshot(),found=select(catalogued,state).filter(g=>!family||root(g.job.id)===family).sort((a,b)=>a.job.stage-b.job.stage);
     if(!opened)opened=new Set(state.job||state.q?found.slice(0,4).map(g=>g.job.id):[]);
     const changed=found.filter(g=>g.count).length;
     const total=found.reduce((n,g)=>n+g.items.length+g.links.length,0);
     const unchanged=found.filter(g=>!g.count).map(g=>g.job.name);
     get('count').textContent=unchanged.length&&!changed?'維持原設定 · '+unchanged.join('、'):
       '符合篩選 · '+changed+' 職，'+total+' 項';
     results.replaceChildren();
     if(!found.length){
       const job=jobs.get(state.job);
       const keyword=search.normalize(state.q);
       const skill=keyword&&data.skills.find(s=>[s.id,s.name].some(k=>search.normalize(k)===keyword));
       const msg=job&&!data.jobUpdates[job.id]?job.name+'本批維持原設定。':
         skill&&!state.kind&&!state.mode?'「'+skill.name+'」未列入'+(job?.name||'這次')+'的改動。技能基值可至技能圖鑑查閱。':
         '這組條件沒有對應的改動。可切換到全部場次或清除搜尋條件。';
       results.append(e('p',msg,'callout'));
     }
     for(const g of found)results.append(group(g,state.mode));
   }
   function refresh(){dirty=true;opened=null;render()}
   for(const key of controls)get(key).onchange=refresh;
   version.onchange=()=>{dirty=true;render()};
   get('job').onchange=()=>{family=jobs.has(get('job').value)?root(get('job').value):'';refresh()};
   query.oninput=()=>{if(!get('job').value)family='';refresh()};
   for(const [key,expand] of [['expand',true],['collapse',false]])get(key).onclick=()=>{
     for(const d of results.querySelectorAll('.jc-group')){
       if(expand)opened.add(d.dataset.job);else opened.delete(d.dataset.job);
       d.open=expand;
     }
   };
   get('reset').onclick=()=>{restore();render()};
   get('mine').onclick=()=>{restore({job:window.HansTalents.job()});render()};
   return {render,restore,snapshot,context:id=>inspection?.skill===id?inspection.job:get('job').value};
 }
 return {ranges,catalog,select,elementExample,mount,judex,mechanic,project,modes};
})();
if(typeof module==='object'&&module.exports)module.exports=HansJobChanges;
