'use strict';
// One catalogue layout and grade selector for both the full album and the boss subset.
const CardUI=(()=>{
 const defaultSort='gs-desc';
 const icon=n=>'<svg aria-hidden="true" class="ic"><use href="#i-'+n+'"/></svg>';
 const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const splitStats=text=>text.split(/(?<=[%\d次])、/u);
 function atGrade(c,gs){
   const v=gs.preview(c);
   const special=v.effect.match(/^【([^】]+)】(.+)$/u);
   const skill=special?.[1]??(v.effect?'特殊效果':v.tag+'屬性');
   // An attribute name can itself contain 、 as in 中毒、燃燒與流血傷害.
   return {...c,category:c.category||gs.category(c),gs:v.scores,original:v.original,grade:v.tag,stats:splitStats(v.stats),skill,
     hasEffect:!!v.effect,effect:special?.[2]||v.effect||v.stats};
 }
 // Keep conditional effects separate from the card's signed attribute values.
 function stats(c){
   const items=c.stats.map(text=>{
     const parts=text.match(/^(.+?) ([+−-]\d+(?:\.\d+)?%?|\d+ 次)$/u);
     if(!parts)return {priority:2,html:'<li>'+escape(text)+'</li>'};
     const [,label,value]=parts;
     const priority=label==='傷害'?0:label.endsWith('傷害')?1:2;
     const kind=/^[−-]/.test(value)?'penalty':priority<2?'damage':'gain';
     return {priority,html:'<li class="'+kind+'"><span>'+escape(label)+'</span> <b>'+escape(value)+'</b></li>'};
   });
   return '<ul class="card-values">'+items.sort((a,b)=>a.priority-b.priority).map(x=>x.html).join('')+'</ul>';
 }
 function heading(title,hint=''){
   return '<div class="cd-heading"><h3>'+escape(title)+'</h3>'+(hint?'<small>'+escape(hint)+'</small>':'')+'</div>';
 }
 const highlight=text=>escape(text).replace(/[×+−-]?\d+(?:\.\d+)?(?:%|倍|秒|層|擊|公尺|次)?/gu,'<b>$&</b>');
 // Presentation only. Read the selected grade on every render, including mixed raid albums.
 // Order matches the numeric fields in the compact HANS descriptions (tested across grades).
 function readable(id,body){
   // The constant in (1 + bonus) is not a grade coefficient.
   const n=body.replace(/（1\s*＋/gu,'（').match(/\d+(?:\.\d+)?/g)||[];
   const [a,b,c,d,e,f]=n;
   switch(id){
     case 4305:return '每次命中有 '+a+'% 機率爆炸，對自身周圍 2.5 公尺內敵人造成該次傷害的 '+b+' 倍。每 0.8 秒最多一次。';
     case 4352:case 4651:case 4679:return '每命中 '+a+' 次，對目標周圍 3 公尺內的敵人造成平均單次傷害的 '+b+' 倍。再乘上（1 ＋ 最大 HP 加成比例 × '+c+'）。';
     case 4392:case 4640:return '每張卡提供 '+a+' 座跟隨你的砲台，依你的攻速攻擊 6 公尺內最近的敵人。每發波及 2 公尺內最多 '+d+' 隻，傷害為普攻的 '+b+'% ×（1 ＋ 急速 × '+c+'）。';
     case 4457:return '受傷時對 3 公尺內最多 5 名敵人疊加夢魘，最多 6 層，5 秒未續疊就消失。每層以近 3 秒平均秒傷的 '+a+'% 為基礎，再乘（1 ＋ 持續傷害加成 × '+b+'）。';
     case 4509:return '閃避時放蜂，間隔 2 秒，最多 4 隻。每隻存活 8 秒，每秒攻擊 8 公尺內一名敵人。每隻以近 3 秒平均秒傷的 '+a+'% 為基礎，再乘（1 ＋ 閃避加成 × '+b+'）。';
     case 27298:return '每命中 '+a+' 次，對該目標追加平均單次傷害的 '+b+' 倍，再乘（1 ＋ 護甲 ÷ '+c+' × '+d+'）。';
     case 27304:return '對主攻擊命中的敵人追加傷害，持續 1 秒。以近 3 秒平均秒傷的 '+a+'% 為基礎，再乘（1 ＋ 穿透機率 × '+b+'）。';
     case 27310:return '每 '+a+' 秒攻擊 12 公尺內最強的敵人，頭目優先。傷害為近 3 秒平均秒傷的 '+b+' 倍 ×（1 ＋ 最大 HP 加成比例 × '+c+'）。';
     case 27329:return '每秒攻擊 8 公尺內最近的 '+a+' 名敵人。傷害為近 3 秒平均秒傷的 '+b+'% ×（1 ＋ 急速 × '+c+'）。';
     case 300009:return '施放技能後 1 秒內，攻擊 8 公尺內最近的 '+a+' 名敵人。傷害為近 3 秒平均秒傷的 '+b+'% ×（1 ＋ 雙重施放機率 × '+c+'）。';
     case 300148:return '每命中 '+a+' 次，波及目標周圍 2 公尺內最多 '+b+' 名敵人。各造成平均單次傷害的 '+c+' 倍 ×（1 ＋ 技能範圍加成 × '+d+'）。';
     case 300244:return '移動時留下蛛網，每張網每秒最多攻擊 5 名敵人。傷害為近 3 秒平均秒傷的 '+a+'% ×（1 ＋ 移速加成 × '+b+'）。對頭目減半。';
     case 300249:return '受傷時攻擊 3 公尺內最多 '+a+' 名敵人，間隔至少 2 秒。傷害為近 3 秒平均秒傷的 '+b+'% ×（1 ＋ 最大 HP 加成比例 × '+c+'）。';
     case 4458:return '累積 '+a+' 次命中後，下一擊造成平均單次傷害的 '+b+' 倍。每點護甲再增加 '+c+'%，最多增加 '+d+'%。';
     case 4472:return '每 '+a+' 擊對 '+b+' 公尺內的敵人造成平均單次傷害的 '+c+' 倍。非頭目額外暈眩 '+d+' 秒。';
     case 4508:return '每 '+a+' 秒召喚 '+b+' 隻金甲蜂，最多並存 '+c+' 隻。每隻存活 '+d+' 秒，每 '+e+' 秒叮咬一次，造成平均單次傷害的 '+f+' 倍。';
     case 4510:return '閃避後，移動速度提高 '+b+'%，持續 '+a+' 秒。下一擊造成平均單次傷害的 '+c+' 倍。冷卻 '+d+' 秒。';
     case 4516:case 4529:return (id===4516?'閃避':'命中')+'時有 '+a+'% 機率'+(id===4516?'降下香蕉雨':'向前衝撞')+'，對 '+c+' 公尺內的敵人造成平均單次傷害的 '+d+' 倍。冷卻 '+b+' 秒。';
     case 4526:return '每命中 '+a+' 次掀起潮湧，對 '+b+' 公尺內的敵人造成平均單次傷害的 '+c+' 倍。';
     case 4582:return '每命中 '+a+' 次震地，對 3 公尺內敵人造成平均單次傷害的 '+b+' 倍。非頭目暈眩 1 秒。自身攻速提高 '+c+'%，持續 4 秒。';
     case 4590:return '每次命中疊 1 層夢魘，6 秒沒再命中就清空。滿 '+a+' 層後，目標在 5 秒內受到的傷害增加 '+b+'%，非頭目另沉睡 1.5 秒。';
     case 4591:return '每 '+a+' 秒攻擊前方 5 公尺、70 度扇形內的敵人，各造成平均單次傷害的 '+b+' 倍。';
     case 4592:return '每命中 '+a+' 次，對目標連咬 '+b+' 下，間隔 0.2 秒。每下造成平均單次傷害的 '+c+' 倍。冷卻 1 秒。';
     case 4607:return '擊殺敵人時引爆屍體。對 '+b+' 公尺內的敵人造成平均單次傷害的 '+c+' 倍，並回復最大 HP 的 '+d+'%。冷卻 '+a+' 秒。';
     case 4638:return '施放符合條件的技能時，先獨立判定雙重機率，通過後再以 '+a+'% 機率追加迴響。傷害為同技能近期每輪加權傷害的 '+b+' 倍，由存活目標分攤。';
     case 4698:return '每命中 '+a+' 次射出鑽頭，貫穿前方 '+b+' 公尺內最多 '+c+' 個敵人。每個敵人受到平均單次傷害的 '+d+' 倍。';
     case 27025:return '擊殺敵人時有 '+a+'% 機率召喚骷髏，最多 '+b+' 隻。每隻存活 10 秒，每 '+c+' 秒攻擊一次，造成平均單次傷害的 '+d+' 倍。';
     case 27125:return '被擊中時有 '+a+'% 機率噴火。'+c+' 公尺內敵人受到相當於最大 HP '+d+'% 的傷害。冷卻 '+b+' 秒。';
     case 27209:return '命中時疊加 1 層毒針，最多 '+a+' 層。每層每秒造成 '+c+' 倍平均單次傷害，'+b+' 秒內未續疊就清空。';
     case 27224:return '受擊時獲得相當於最大 HP '+b+'% 的護盾，每 '+a+' 秒最多一次。護盾破裂時，對 3 公尺內的敵人造成平均單次傷害的 '+c+' 倍。';
     case 27225:return '每 '+a+' 秒斬擊前方 '+b+' 公尺、'+c+' 度扇形內的敵人，各造成平均單次傷害的 '+d+' 倍。';
     case 27306:return '每 '+a+' 秒攻擊最強的敵人，傷害為最近 '+b+' 秒總輸出的 '+c+'%。';
     case 27308:return '受到致命傷害時保留 '+a+' HP。與「不死之心」及改良型天使套裝的免死效果共用 '+b+' 秒冷卻。';
     case 27328:return '每 '+a+' 秒切換型態。接下來 '+b+' 秒傷害增加 '+c+'%，命中時對 2 公尺內其他敵人造成該次傷害的 '+d+'%。';
     case 27360:return '命中時有 '+a+'% 機率揮出鐮刃，對 3 公尺內敵人造成平均單次傷害的 '+c+' 倍。每 '+b+' 秒最多一次。';
     case 300019:return '每 '+a+' 秒朝前方 '+b+' 公尺噴吐龍息，最多命中 '+c+' 個敵人，各造成平均單次傷害的 '+d+' 倍。';
     case 300145:return '每 '+a+' 秒射出詛咒彈，在 '+b+' 秒內分次造成傷害，總量為最近 '+c+' 秒總輸出的 '+d+'%。';
     case 300195:return '每 '+a+' 秒發動一輪，共 '+b+' 次，間隔 '+c+' 秒。每次對 '+d+' 公尺內的敵人造成平均單次傷害的 '+e+' 倍。';
     case 300199:return '每 '+a+' 秒張開半徑 3 公尺的蛛網，持續 4 秒。網內敵人受到的傷害增加 '+c+'%，非頭目另減速 '+b+'%。';
     case 300272:return '每命中 '+a+' 次，對目標造成平均單次傷害的 '+b+' 倍。'+c+' 公尺內其他敵人各受到這次審判傷害的 '+d+'%。';
   }
   if(/^鎧甲為/.test(body))return body.replace('鎧甲為','將防具屬性改為')+'。此效果不改變武器的攻擊屬性。';
   if(/屬性傷害 −/.test(body))return body.replace(/([地火念無水暗不死]+)屬性傷害 −/g,'受到的$1屬性傷害減少 ');
   return body;
 }
 function explanation(id,body){
   switch(id){
     case 4354:case 4641:return '閃避與命中共用冷卻。閃避啟動會保留命中次數。齊爾五件超頻期間改為 5 次命中，新冷卻為 2.5 秒。';
     case 4462:return '看最大 HP 的百分比加成，固定增加的 HP 不計。齊爾套裝超頻時仍需命中 8 次。';
     case 4352:case 4651:case 4679:case 4242:case 4643:return '可累積巨獸之血。4 件滿 10 層後，下一次震擊才追加餘震。齊爾套裝超頻時門檻降為 5 次。';
     case 4276:return '先讓敵人燃燒，再命中才有這項增傷。這張卡本身不負責點燃。';
     case 4403:case 4973:return '擊殺退還的是職業技能冷卻。要縮短部分小王卡的冷卻，需另湊齊齊爾工廠協定 5 件。';
     case 4638:return '只追溯 3 秒內有命中的同一技能。首次取上一輪合計，之後新一輪占 30%。普攻、增益、環繞及禁止重複的技能不適用。';
     case 4510:return '閃避後只保留一次追擊。2 秒是加速時間，追擊在下一次命中時消耗。';
     case 4508:return '召喚後滿 1 秒才攻擊，存活到期時不再攻擊。';
     case 4607:case 27025:return '只打單王且沒有擊殺小怪時，這項特效沒有額外傷害。';
     case 27125:return '採用面板最大 HP 數字。只填最大 HP 加成百分比無法換算。';
     case 27224:return '先由舊護盾吸收這次傷害，破盾才爆炸。冷卻結束後受擊可再補盾，護盾不相加。';
     case 27306:case 300145:return '取前 3 個完整秒的命中總傷害，不含卡片追加傷害。';
     case 27328:return '前 15 秒沒有這項增傷。套裝會放大增傷百分比及濺射倍率，單王只算增傷。';
     case 300195:return '每輪立即打第一下，之後每半秒一次。每次還要檢查可用的傷害上限。';
     case 4458:return '第 11 下才觸發。另一張同名能力「古代伍坦防禦者」在第 10 下就追加傷害。';
     case 27298:return '第 10 下就追加傷害，護甲最多採計 120 點。另一張同名能力「杜尼爾」在第 11 下才觸發。';
     case 4534:return '觸手反擊每 1 秒最多觸發一次。';
     case 4690:return '冷卻期間不累積受擊。齊爾五件超頻時需受擊 7 次，新冷卻為 17.5 秒。';
     case 4592:return '倍率按每一下計算。目標若提前死亡或離開範圍，實際命中次數可能較少。';
   }
   if([4081,4087,4109,4113,4133,4195,4311].includes(id))return '同一屬性的卡片抗性合計最多 50%。';
   if(body.includes('平均單次傷害'))return '平均單次傷害會隨主攻擊更新，最近一擊占 3%，先前平均占 97%。';
   return '';
 }
 function ability(id,text,pending,limit=''){
   if(!text)return heading('特殊能力','卡面未列出獨立特效。套裝加成另列。');
   const [,name,body]=text.match(/^【([^】]+)】(.+)$/u)||[null,'',text];
   const description=readable(id,body);
   const hint=explanation(id,body);
   const trigger=description.match(/^((?:閃避或)?每(?:命中|被擊中|被攻擊|施放|受擊)?\s*\d+(?:\.\d+)?\s*(?:次命中|次技能|次|擊|秒)|(?:範圍技能|普通攻擊|普攻)?(?:暴擊|命中)時|每次命中|成功閃避後|(?:受到致命傷害|受到傷害|受傷|被擊中|受擊|閃避|進場|擊殺敵人|擊殺|雙重施放)時)/u)?.[1];
   const caption=
     (name?'<strong>'+escape(name)+'</strong>':'')+
     (trigger?'<small>觸發 · '+escape(trigger)+'</small>':'')+
     (pending?'<small class="cd-pending">啟用待確認</small>':'');
   return '<section>'+heading('特殊能力',limit)+'<div class="cd-ability">'+
     (caption?'<div class="cd-caption">'+caption+'</div>':'')+
     `<p>${highlight(description)}</p>`+
     (hint?'<p class="cd-explain">'+escape(hint)+'</p>':'')+
     (description!==body?'<details class="cd-original"><summary>查看圖鑑原文</summary>'+escape(body)+'</details>':'')+'</div></section>';
 }
 // Only show definitions relevant to this card, without changing the filter labels.
 function attributeHelp(attributes){
   const terms=new Set();
   for(const line of attributes){
     if(line.startsWith('最大 HP '))terms.add(line.endsWith('%')?'最大 HP 百分比可提高猛瑪踐踏傷害。':'固定增加生命值，不計入猛瑪的最大 HP 百分比。');
     if(line.startsWith('暴擊率 '))terms.add('暴擊率影響打出暴擊的機會。');
     if(line.startsWith('暴擊傷害 '))terms.add('暴擊傷害影響暴擊時的倍率。');
     if(line.startsWith('急速 '))terms.add('急速影響技能冷卻時間。');
     if(line.startsWith('詠唱速度 '))terms.add('詠唱速度影響施放前的等待時間。');
     if(line.startsWith('投射物速度 '))terms.add('投射物速度影響飛行快慢。');
     if(line.startsWith('雙重施放機率 '))terms.add('支援雙重施放的技能有機會再施放一次。');
     if(line.startsWith('中毒、燃燒與流血傷害 '))terms.add('只提高這三種持續傷害，需另有施加效果的來源。');
     if(line.startsWith('閃避 '))terms.add('閃避是屬性加成，實際成功閃避次數還取決於敵人攻擊。');
     if(line.startsWith('技能範圍 '))terms.add('技能範圍影響覆蓋區域，不能直接換算成攻擊段數。');
     if(line.startsWith('對頭目與菁英傷害 '))terms.add('頭目、菁英都是適用目標。');
     if(line.startsWith('對頭目與不死系傷害 '))terms.add('打頭目或不死系敵人時適用。');
   }
   return terms.size?'<details class="cd-original cd-glossary"><summary>這些素質有什麼用？</summary>'+[...terms].map(t=>'<div>'+t+'</div>').join('')+'</details>':'';
 }
 // A flat HP value and an HP percentage can occur on the same card.
 function statChanges(stats,base,label){
   const entries=text=>splitStats(text).map(s=>s.match(/^(.+?) ([+−-]\d+(?:\.\d+)?)(%?)$/u)).filter(Boolean);
   const key=m=>m[1]+m[3],value=m=>Number(m[2].replace('−','-'));
   const before=new Map(entries(base).map(m=>[key(m),value(m)]));
   const change=[];
   for(const m of entries(stats)){
     if(!before.has(key(m)))continue;
     const delta=Number((value(m)-before.get(key(m))).toFixed(4));
     if(!delta)continue;
     const unit=m[3]?' 個百分點':'';
     change.push('<span>'+escape(m[1])+' <b>'+(delta>0?'+':'')+delta+unit+'</b></span>');
   }
   return change.length?'<div class="cd-delta"><strong>較'+escape(label)+'</strong>'+change.join('')+'</div>':'';
 }
 // Use only this card's recorded tiers. A raid upgrade and a difficulty
 // may be adjacent in the source table, but are separate choices.
 function gradeButtons(gs,v){
   if(v.labels.length<2)return '';
   const rows=new Map(),current=v.labels[v.i];
   const levels=v.raid?gs.raidGrades.filter(d=>v.labels.includes(d.grade)):[];
   const button=(grade,text)=>'<button type="button" data-card-grade="'+escape(grade)+'" aria-pressed="'+
     (grade===current)+'">'+text+'</button>';
   for(const label of v.labels){
     if(levels.some(d=>d.grade===label))continue;
     const group=label.startsWith('副本+')?'副本強化':
       label.includes('+')?'改⁵ 強化':'原卡與改造';
     if(!rows.has(group))rows.set(group,[]);
     rows.get(group).push(button(label,escape(gs.gradeName(label))));
   }
   const picker=levels.length?'<div class="cd-raid-picker" role="group" aria-label="切換副本卡難度">'+
     levels.map(d=>button(d.grade,escape(d.label).replace(/ (I+|IV|V)$/,' <span>$1</span>'))).join('')+'</div>':'';
   return '<div class="cd-grades" role="group" aria-label="切換卡片等級">'+
     picker+[...rows].map(([name,buttons])=>'<div role="group" aria-label="'+name+'"'+
       (name==='副本強化'?' class="cd-raid-row"':'')+'>'+buttons.join('')+'</div>').join('')+'</div>';
 }
 // V0.35.0. Classify the effect separately from the printed, grade-specific stats.
 const direct={
   4123:'連續移動達標後，只放大下一次主命中。移速可縮短準備時間。',
   4137:'擊殺菁英或頭目後才生效，擊殺當下不回算。',4263:'看自己目前缺血比例，每缺完整 10% 才加一階。',
   4276:'只放大命中前已在燃燒的目標。首次點燃的那一下不加。',4318:'只放大冰凍中的目標。這次若先成功冰凍，當擊也算。',
   4357:'斬殺非頭目後，依有效嗜血層數放大後續命中。',4365:'依尚未消失的魔力層數增傷，過載後歸零。',
   4367:'只計超過 1 公尺的距離，魔弓改變上限。',4376:'撿供品後依層數放大，讓特只加倍供品的加成。',
   4407:'英靈之槍發動後才有一段增傷時間。',4456:'自己剩餘 HP 必須高於 80%。',
   4485:'只放大對永夜標記目標的命中，夢魘套裝改用強化值。',4490:'成功閃避且冷卻結束才開始，九尾改用強化值。',
   4590:'疊滿後才放大後續命中，和馬來亞夜話共用一次增傷。',4601:'頭目或不死系被命中後疊層，下一擊才吃到新層數。',
   4678:'距上次受擊和上次伏擊都滿 2.5 秒才放大下一次主命中，多段不整招翻倍。',
   4684:'變身時增傷，結束後有短暫代價。',4690:'受擊累計達標後短暫增傷，冷卻中不累積。',
   4700:'依最大 HP 加成每滿 10% 算一階。同卡按張數相加後乘一次。',
   4705:'看最近 5 秒實際損血占最大 HP 的比例，包含血祭。不同於目前缺血量。',
   4985:'比較敵人命中前剩餘 HP。低於 15% 才生效，頭目與非頭目分開。',
   4989:'看自己的 HP，低於 30% 才生效。',4992:'只計這一擊之前的霜咬層數，狼嚎觸發後歸零。',
   4993:'從開場每滿 60 秒增加一階。',4994:'擊倒菁英或頭目後，大爆竹帶來短暫增傷。',
   4995:'只有增傷包或下一擊強化包會放大命中。回血包不加。'
 };
 const linked={4122:4989,4136:4357,4438:4985,4974:4357,4975:4365,4979:4989};
 const extra={
   4462:'每 8 次主命中，用移動平均單次傷害及最大 HP 加成另算踐踏。',
   4148:'詛咒滿層時，以引爆那一擊的傷害另算爆炸。',4354:'殘影複製命中傷害，另受閃避與上限影響。',
   4592:'每 6 次主命中連咬 4 下。南海三王只可能在最後再追加一口。',4591:'每 10 秒向前方扇形攻擊，以平均單次傷害計算。',
   4582:'每 8 次主命中額外造成範圍傷害。',4305:'怒爆另計一筆範圍傷害，不放大原本那一擊。',4430:'暴擊點燃，依該次傷害計算後續燃燒。',
   4487:'範圍暴擊觸發火柱並點燃，焰王改變指定係數。',4123:'震盪只打周圍其他敵人。',4678:'伏擊的濺射另算。',
   4318:'擊殺冰凍目標後碎裂。',4365:'過載爆炸另計。',4367:'獵鷹另計。',4407:'英靈之槍另計。',4485:'擴散與回打另計。',
   4490:'狐火彈跳另計。',4684:'普攻濺射另計。',4690:'普攻濺射另計。',4992:'狼嚎波及其他敵人。',
   4993:'冰暴另計。',4994:'爆竹另計。',27328:'只對 2 公尺內其他敵人濺射，以扣除英靈交替與蛛網增傷後的命中值計。'
 };
 const copies={4074:4462,4124:4148,4641:4354,4978:4148,4975:4365};
 const otherHits=new Set([4019,4023,4072,4089,4106,4113,4121,4128,4134,4144,4146,4147,4168,4236,4238,4242,4243,4230,4299,4330,4342,4352,4359,4372,4374,4386,4392,4399,4419,4457,4458,4472,4488,4508,4509,4510,4516,4526,4529,4534,4582,4591,4592,4607,4638,4640,4643,4644,4651,4669,4672,4673,4675,4676,4677,4679,4681,4682,4683,4685,4686,4687,4689,4691,4695,4698,4702,4704,4707,4968,4970,4971,4972,4976,4977,4980,4990,4991,4996,4997,27025,27125,27209,27224,27225,27298,27304,27306,27310,27329,27360,300009,300019,300145,300148,300195,300244,300249,300272]);
 const panelLine=/^(傷害|對頭目與菁英傷害|對頭目與不死系傷害|中毒、燃燒與流血傷害|暴擊傷害) /u;
 function damageTypes(c){
   const id=c.id,types=[];
   if(direct[id]||linked[id])types.push('獨立倍率');
   if(id===27328||id===300199)types.push('倍率待確認');
   if((c.stats||[]).some(t=>panelLine.test(t))||[4441,94441].includes(id))types.push('面板增傷');
   if(extra[id]||copies[id]||otherHits.has(id))types.push('追加傷害');
   return types;
 }
 function damageDetail(c,attributes,effect){
   const id=c.id,base=linked[id],labels=damageTypes({...c,stats:attributes});
   const panel=attributes.filter(t=>panelLine.test(t));
   const low=[4441,94441].includes(id);
   const parts=[];
   const line=(title,body,kind)=>parts.push('<div class="'+kind+'"><b>'+title+'</b><span>'+escape(body)+'</span></div>');
   if(panel.length||low)line('面板增傷',(panel.length?panel.join('、')+'。同欄相加。':'')+(low?'HP 低於 40% 或狂暴時，墮落大神官與漢斯先生的禮物只取較高值。':''),'cd-pool');
   const rate=effect&&({
     4276:/燃燒中的敵人傷害\s*\+([\d.]+)%/,4601:/每層受到的傷害\s*\+([\d.]+)%/,
     4678:/下一擊傷害\s*×([\d.]+)/,4318:/冰凍中的敵人傷害\s*×([\d.]+)/
   })[id]?.exec(effect);
   const value=rate?(id===4601?'每層 +'+rate[1]+'%，5 層最高 ×'+Number((1+Number(rate[1])/20).toFixed(5)):'×'+(id===4276?Number((1+Number(rate[1])/100).toFixed(5)):rate[1]))+' · ':'';
   if(direct[id]||base)line('獨立倍率',value+(direct[id]||direct[base])+(base?' 與 #'+base+' 共用，'+(id>=4974?'取較強效果。':'指定加成併入計算。'):''),'cd-multiply');
   if(labels.includes('倍率待確認'))line('獨立倍率',id===27328?'英靈交替期間增傷，啟用待確認。':'網心 3 公尺內含頭目增傷。重疊只算一次，頭目不減速。啟用待確認。','cd-multiply');
   if(labels.includes('追加傷害'))line('追加傷害',(extra[copies[id]||id]||'由卡片另外造成傷害，不直接放大主擊。')+(c.mechanismPending?' 啟用待確認。':''),'cd-proc');
   if(id===4708)line('限定增傷','召喚物、砲台、亡魂及蟻群等指定來源增傷。技能直擊、伏擊濺射和亡魂共鳴不套用。','cd-proc');
   return parts.length?'<div class="cd-factors" aria-label="傷害計算方式">'+parts.join('')+'</div>':'';
 }
 function profile(c,gs,v,art,meta,raidName){
   const attributes=splitStats(v.stats).filter(Boolean);
   const treasure=attributes.some(s=>s.startsWith('尋寶率 '));
   const grade=v.labels[v.i],tier=v.raid&&gs.raidGrades.find(d=>d.grade===grade);
   const levels=tier?gs.raidProgress(c):[],i=levels.findIndex(d=>d.grade===grade);
   const previous=i>0?levels[i-1]:null;
   const baseline=previous?.label||'原卡';
   const cap=levels[i]?.cap;
   const limit=!cap?'':cap==='普通'?'七種難度的效果相同':
     cap==='地獄 V'?'最高收錄等級為地獄 V':(i>=levels.findIndex(d=>d.label===cap)?'已達卡面上限 · ':'')+cap+' 起效果相同';
   const badge=tier?'副本 · '+tier.label:gs.gradeName(grade);
   const info=raidName&&(tier||grade.startsWith('副本+'))?[c.rarity,c.slot,raidName]:meta;
   return '<section class="cd-profile"><div class="cd-head"><div class="cd-art">'+art+'</div>'+
     '<div class="cd-name"><div class="cd-id" aria-live="polite"><strong>'+escape(badge)+'</strong> #'+c.id+'</div>'+
     '<h2 id="title">'+escape(c.name)+'</h2><div class="cd-meta">'+info.filter(Boolean).map(escape).join(' · ')+'</div></div>'+
     gradeButtons(gs,v)+gs.detail(v.scores,previous?.scores||v.original,baseline)+'</div>'+
     '<section>'+heading('卡片素質',treasure?'尋寶率影響裝備品質，多張卡只取最高值。':'')+
     (attributes.length?stats({stats:attributes}):'')+
     (tier?statChanges(v.stats,previous?.stats||gs.level(c).stats,baseline):'')+attributeHelp(attributes)+'</section>'+
     damageDetail(c,attributes,v.effect)+ability(c.id,v.effect,c.mechanismPending,limit)+mythLink(c.id)+'</section>';
 }
 // Keep the original image (including a credentialless iframe), the focused
 // button and the list behind the dialog mounted throughout a grade change.
 function bindGrades(root,panel,c,gs,render,remember,bar){
   // The atlas has a sticky toolbar. The standalone album keeps this row inline.
   const picker=bar&&root.querySelector('.cd-raid-picker');
   if(picker){
     bar.className='raid-switch';
     bar.setAttribute('aria-label','切換副本卡難度');
     bar.replaceChildren(...picker.children);
     picker.remove();
     bar.hidden=false;
     bar.onclick=change;
   }
   root.onclick=change;
   function change(event){
     const button=event.target.closest('button[data-card-grade]');
     if(!button||!panel.open||button.getAttribute('aria-pressed')==='true')return;
     const grade=button.dataset.cardGrade;
     const v=gs.preview(c,grade);
     if(v.labels[v.i]!==grade)return;
     const opened=['.cd-glossary','.cd-ability .cd-original'].filter(key=>root.querySelector(key)?.open);
     const state=detailState(panel),top=panel.scrollTop;
     const atEnd=top>0&&panel.scrollHeight-top-panel.clientHeight<=1;
     const anchor=top&&!atEnd&&picker&&['.cd-supplement[open] .card-history','.cd-supplement','.drop-areas','.cd-sets'].find(selector=>
       root.querySelector(selector)?.getBoundingClientRect().top<=bar.parentElement.getBoundingClientRect().bottom+16);
     const before=anchor&&root.querySelector(anchor).getBoundingClientRect().top;
     const html=render(v);
     if(root.firstElementChild){
       const next=root.ownerDocument.createElement('div');
       next.innerHTML=html;
       root.querySelector('.cd-id strong').textContent=next.querySelector('.cd-id strong').textContent;
       root.querySelector('.cd-meta').textContent=next.querySelector('.cd-meta').textContent;
       root.querySelector('.gs-breakdown').replaceWith(next.querySelector('.gs-breakdown'));
       // Refresh the profile body, then the sets, sources and history below it.
       for(const selector of ['.cd-head','.cd-profile']){
         const keep=root.querySelector(selector),source=next.querySelector(selector);
         while(keep.nextSibling)keep.nextSibling.remove();
         while(source.nextSibling)keep.parentNode.append(source.nextSibling);
       }
     }else root.innerHTML=html;
     for(const control of panel.querySelectorAll('[data-card-grade]'))
       control.setAttribute('aria-pressed',String(control.dataset.cardGrade===grade));
     for(const key of opened){const fold=root.querySelector(key);if(fold)fold.open=true}
     restoreDetail(panel,state);
     panel.scrollTop=atEnd?panel.scrollHeight:anchor?top+root.querySelector(anchor).getBoundingClientRect().top-before:top;
     remember(grade);
   }
 }
 // Resolve a pair from the lead card's grade. A deep link may specify the
 // partner's exact grade, which must never change the lead card's values.
 function setEffects(c,gs,v,sets,cardName){
   const combos=sets.filter(s=>s.cards.includes(c.id));
   const title=heading('套裝效果',combos.length?combos.length+' 組':'未收錄套裝');
   const query=combos.length?'?'+escape(new URLSearchParams(gs.params)):'';
   const member=id=>{
     const name=escape(cardName(id)||'#'+id);
     return id===c.id?'<span class="cd-self">'+name+' · 本卡</span>':
       '<a href="./atlas.html#cards/'+id+query+'">'+name+'</a>';
   };
   return '<section class="cd-sets">'+title+combos.map(s=>{
     const pair=s.kind==='雙卡組合',main=s.cards[0];
     const lead=pair?(c.id===main?v:gs.preview({id:main})):null;
     const grade=lead?.labels[lead.i];
     const effect=pair?s.levels?.find(row=>row.level===grade)?.effect:null;
     const tiers=s.tiers.map(t=>'<div class="cd-tier"><dt>'+t.count+' '+escape(s.unit||'張')+'</dt>'+
       '<dd>'+highlight(pair?effect||'待確認':t.effect)+'</dd></div>').join('');
     const members='<div class="cd-members">'+s.cards.map(member).join('')+'</div>';
     return '<section class="cd-set"><div class="cd-set-name"><span>'+(pair?'雙卡套裝':'套裝')+'</span>'+
       '<h4>'+escape(s.name)+'</h4><a href="./sets.html#sets/'+escape(s.id)+'">套裝詳情 →</a></div>'+
       (pair?'<div class="cd-lead">主卡 · '+escape(cardName(main))+' · 預覽 '+escape(gs.gradeName(grade))+'</div>':'')+
       '<dl>'+tiers+'</dl>'+
       (s.note?'<div class="cd-set-note"><strong>備註</strong><span>'+escape(s.note)+'</span></div>':'')+
       (s.cards.length>5?'<details class="cd-fold"><summary>成員卡片（'+s.cards.length+' 張）</summary>'+members+'</details>':members)+
       '</section>';
   }).join('')+'</section>';
 }
 // Both the atlas and the legacy offline album use the same confirmed source rows.
 function dropAreas({monster,rows,methods},gs,v,base=''){
   const link=(kind,id)=>base+'#'+kind+'/'+encodeURIComponent(id);
   const target=(suffix='',label=monster?.label)=>monster?.id?'<a href="'+link('monsters',monster.id)+suffix+'">'+escape(label)+'</a>':
     '<strong>'+escape(monster?.label||'待確認')+'</strong>';
   const grade=v.labels[v.i],upgraded=grade.startsWith('副本+');
   const tier=v.raid&&gs.raidGrades.find(d=>d.grade===(upgraded?'副本':grade));
   function raidDrop({boss,room}){
     const selected=tier?'<span aria-current="true">'+escape(tier.label)+'</span>':'普通、惡夢、地獄 I～V';
     const rule=boss?'王卡團隊掉率 20～35%。':'精英專屬卡的團隊掉率為每隻 8%。';
     const clear=!boss&&tier&&tier.id!=='normal'?'此難度須通關後才擲骰。':'';
     return '<div class="cd-raid-grades"><small>'+(upgraded?'強化前來源':'副本難度')+'</small>'+selected+
       '<b>'+escape(room)+'</b></div><div class="cd-note">'+rule+clear+'團隊擲骰分配，個人取得率待確認。</div>';
   }
   let html='';
   if(rows.length){
     const ordered=tier?[...rows].sort((a,b)=>Number(!!b.raid)-Number(!!a.raid)):rows;
     html+=heading('掉落區域',monster?.id?'點選怪物或關卡查看詳情':'點選關卡查看詳情')+'<ul class="drop-routes">'+ordered.map(row=>{
       const raid=row.raid&&tier?.id;
       const links=row.stages.map(({id,title,difficulty},i)=>{
         const name=[title,raid?tier.label:difficulty].filter(Boolean).join(' · ');
         return '<a class="pill" href="'+link('stages',id)+(raid?'?difficulty='+raid:'')+'" aria-label="'+escape(name)+'">'+
           escape(raid?title:i&&difficulty&&row.stages[i-1].title===title?difficulty:name)+'</a>';
       });
       return '<li><div class="drop-head"><h4><span>'+escape(row.chapter)+(tier&&!row.raid?' · 原卡來源':'')+'</span>'+
         escape(row.raidId?'副本卡 #'+row.raidId:row.area)+'</h4>'+
         '<div class="drop-residents">'+target(raid?'?raid='+encodeURIComponent(row.stages[0].id)+'&amp;difficulty='+raid:'',row.raid?.monster)+'</div></div>'+
         '<div class="drop-places"><small>關卡</small><div class="pills">'+links.join('')+'</div></div>'+
         (row.raid?raidDrop(row.raid):'')+(row.note?'<div class="cd-note">'+escape(row.note)+'</div>':'')+'</li>';
     }).join('')+'</ul>';
   }
   if(methods.length||!rows.length){
     html+=heading('取得方式');
     if(!rows.length&&monster)html+='<div class="drop-residents"><small>關聯怪物</small>'+target()+'</div>';
     html+=(methods.length?methods:['待確認']).map(t=>'<p class="sub">'+escape(t)+'</p>').join('');
   }
   return '<section class="drop-areas">'+html+'</section>';
 }
 function badge(history,id){
   for(const event of history?.events.slice(0,2)||[]){
     const item=event.entries.find(e=>e.ids.includes(id));if(!item)continue;
     const kinds=new Set(item.changes.map(c=>direction(c)[0]));
     const text=item.rule?'規則':kinds.has('up')&&kinds.has('down')?'有升有降':
       kinds.has('up')?'↑ 提升':kinds.has('down')?'↓ 下降':kinds.has('new')?'新增':'調整';
     return '<small class="hg-change">'+escape(event.version)+' '+text+'</small>';
   }
   return '';
 }
 function card(c,{art,gs,list=false,stars=new Set(),href,history}){
   function star(c){
     const on=stars.has(c.id),text=(on?'取消收藏':'收藏')+c.name;
     return '<button class="favorite" data-star="'+c.id+'" aria-pressed="'+on+'" aria-label="'+escape(text)+'" title="'+escape(text)+'">'+icon('star')+'</button>';
   }
   const scoreBadge=c=>'<b class="gs-badge" data-score="'+c.id+'">'+gs.label(c.gs)+'</b>';
   const description=c.hasEffect?'<div class="ability"><h3>'+icon('spark')+escape(c.skill)+(c.mechanismPending?' · 啟用待確認':'')+'</h3>'+
     (list?'<p>'+escape(readable(c.id,c.effect))+'</p>':'')+'</div>':'';
   const source=list?'<div class="location"><span>'+icon('crown')+escape(c.boss)+'</span><span>'+icon('pin')+escape(c.stage)+'</span></div>':'';
   const title=href?'<h2><a href="'+href+'" aria-haspopup="dialog">'+escape(c.name)+'</a></h2>':'<h2><button data-card="'+c.id+'" aria-haspopup="dialog">'+escape(c.name)+'</button></h2>';
   const meta='<div class="card-meta">'+[c.slot,c.category,c.grade.replace(/^副本 · /,'')].map(s=>'<span>'+escape(s)+'</span>').join('')+badge(history,c.id)+'</div>';
   return '<article><div class="card-head">'+art+title+scoreBadge(c)+meta+'</div>'+star(c)+stats(c)+
     (description||source?'<div class="card-extra">'+description+source+'</div>':'')+'</article>';
 }
 // A search can keep many of the same cards or monsters on screen.
 // Retain their existing images, including in-flight decodes. Rebuild links
 // and stats from the new query and leave any parked atlas tab untouched.
 function replaceRows(root,html){
   if(!root.firstElementChild){root.innerHTML=html;return}
   const selector='[data-photo],[data-image][data-mini="1"]';
   const key=el=>el.dataset.photo||el.dataset.image;
   const existing=new Map();
   for(const holder of root.querySelectorAll(selector)){
     if(!holder.querySelector?.('img'))continue;
     const id=key(holder);
     if(!existing.has(id))existing.set(id,[]);
     existing.get(id).push(holder);
   }
   if(!existing.size){root.innerHTML=html;return}
   const next=root.ownerDocument.createElement('div');
   next.innerHTML=html;
   for(const holder of next.querySelectorAll(selector)){
     const previous=existing.get(key(holder))?.pop();
     if(previous)holder.replaceWith(previous);
   }
   root.replaceChildren(...next.childNodes);
 }
 function showResults(results){
   results.scrollIntoView({block:'start',behavior:'instant'});
   results.querySelector('[data-card], h2 a, article a, #clear')?.focus({preventScroll:true});
 }
 function mount(by,base,gs,chapters,refresh){
   const filters=by('filters'),job=by('gs-job'),lap=by('lap'),difficulty=by('difficulty');
   let preferred=gs.difficulty;
   gs.bind(job,refresh);
   gs.bindLap(lap,refresh);
   gs.bindDifficulty(difficulty,()=>{preferred=gs.difficulty;refresh()});
   const regions=['馬來亞區','熔岩谷','風暴沼澤','聖骸遺跡','幽冥幻境'];
   const controls={
     region:createCardGS.checks(by('card-regions'),'無際分區',regions,refresh),
     ...createCardGS.cardFilters({
       chapter:by('chapter'),categories:by('card-groups'),slot:by('slot'),tag:by('tag')
     },base,chapters,refresh),
     rarity:createCardGS.checks(by('rarity'),'卡冊',
       ['一般','MVP','小王','隱藏王','補償卡'].filter(r=>base.some(c=>c.rarity===r)),refresh),
     ...(by('card-damage')?{damage:createCardGS.checks(by('card-damage'),'傷害',['獨立倍率','面板增傷','追加傷害','倍率待確認'],refresh)}:{}),
     q:by('q'),sort:by('sort')
   };
   const sorts={'gs-desc':'GS 高到低','gs-asc':'GS 低到高',chapter:'依章節',id:'依編號',name:'依卡名',slot:'依部位'};
   controls.sort.innerHTML=Object.entries(sorts).map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('');
   controls.sort.onchange=refresh;
   function restore(){
     job.value=gs.job;lap.value=String(gs.lap);preferred=gs.difficulty;difficulty.value=preferred;
   }
   function load(params){
     const value=params.get('difficulty');
     gs.setJob(params.get('job'));
     gs.setLap(params.get('lap'));
     gs.setDifficulty(value==='none'?'':value??preferred);
     restore();
     for(const [key,control] of Object.entries(controls)){
       const raw=(params.get(key)||'').slice(0,key==='tag'?512:100);
       control.value=key==='sort'&&!Object.hasOwn(sorts,raw)?defaultSort:raw;
     }
   }
   function sync(){
     const chapters=controls.chapter.value.split(',');
     const regional=chapters.includes('6')||chapters.includes('無際篇章');
     by('card-regions').hidden=!regional;
     if(!regional&&controls.region.value)controls.region.value='';
     const categories=controls.categories.value;
     const selected=categories?categories.split(','):[];
     const raid=selected.includes('副本卡');
     const showLap=!selected.length||selected.some(name=>name!=='副本卡'&&name!=='補償卡');
     const onlyFrontier=regional&&(chapters.length===1||controls.region.value);
     const showDifficulty=!onlyFrontier&&(!selected.length||raid);
     by('lap-field').hidden=!showLap;
     by('difficulty-field').hidden=!showDifficulty;
     const empty=difficulty.options[0];
     if(empty){empty.hidden=raid;empty.disabled=raid}
     gs.setDifficulty(preferred||(raid?'nightmare':''));
     difficulty.value=gs.difficulty;
     updateChips();
     return [showLap&&gs.lapTitle,showDifficulty&&gs.difficultyTitle].filter(Boolean).join(' · ');
   }
   const fold=by('fold-filters');
   const chips=by('filter-chips'),jump=by('card-shortcuts'),matches=by('view-matches');
   const labels=new Map(chapters.map(value=>Array.isArray(value)?value:[value,value]));
   let folded=false;
   function updateChips(){
     const selected=[];
     for(const key of ['rarity','chapter','region','categories','slot','tag','damage']){
       if(!controls[key])continue;
       for(const value of controls[key].value.split(',').filter(Boolean)){
         const label=escape(key==='chapter'?labels.get(value)||value:value);
         selected.push('<button type="button" data-filter="'+key+'" value="'+escape(value)+'" aria-label="移除'+label+'">'+label+' <span aria-hidden="true">×</span></button>');
       }
     }
     if(by('positive')?.checked)selected.push('<button type="button" data-filter="positive" aria-label="移除只看加成">只看加成 ×</button>');
     const phrase=by('proc-text')?.value.trim();
     if(phrase)selected.push('<button type="button" data-filter="proc-text" aria-label="移除特效搜尋">特效「'+escape(phrase)+'」 ×</button>');
     chips.hidden=!folded||!selected.length;
     chips.innerHTML=selected.join('');
   }
   chips.onclick=event=>{
     const button=event.target.closest('button[data-filter]');
     if(!button)return;
     const key=button.dataset.filter;
     if(key==='positive')by(key).checked=false;
     else if(key==='proc-text')by(key).value='';
     else{
       const control=controls[key];
       control.value=control.value.split(',').filter(v=>v!==button.value).join(',');
     }
     refresh();
     (chips.querySelector('button')||fold).focus({preventScroll:true});
   };
   // Keep navigational shortcuts outside the results grid, which is recycled on each page.
   if(typeof IntersectionObserver==='function'){
     new IntersectionObserver(([entry])=>{
       jump.hidden=entry.isIntersecting||entry.boundingClientRect.bottom>=0||filters.hidden;
     }).observe(filters);
   }
   by('jump-filters').onclick=()=>{
     setFolded(false);
     if(window.HansGuide?.sheet(filters,()=>setFolded(true)))return;
     filters.scrollIntoView({block:'start',behavior:'instant'});
     fold.focus({preventScroll:true});
   };
   by('jump-top').onclick=()=>window.scrollTo({top:0,behavior:'instant'});
   matches.onclick=()=>{window.HansGuide?.closeSheet();showResults(by('results'))};
   function updateCount(count){
     matches.textContent=count?'查看 '+count+' 張卡片':'沒有符合的卡片';
     matches.disabled=!count;
   }
   function setFolded(value){
     folded=typeof value==='boolean'?value:!!window.matchMedia?.('(max-width: 720px)').matches;
     filters.classList.toggle('folded',folded);
     fold.setAttribute('aria-expanded',String(!folded));
     fold.textContent=folded?'展開篩選':'收合篩選';
     updateChips();
   }
   fold.onclick=()=>{
     if(window.HansGuide?.closeSheet())return;
     setFolded(!folded);
     if(!folded)window.HansGuide?.sheet(filters,()=>setFolded(true));
   };
   return {controls,sync,load,restore,job,setFolded,updateCount,get folded(){return folded}};
 }
 function favorites(){
   const key='hans-boss-cards-v1';
   let stars=new Set(),temporary=false;
   function restore(){
     try{
       const prior=JSON.parse(localStorage.getItem(key)||'[]');
       if(Array.isArray(prior))stars=new Set(prior.filter(Number.isSafeInteger));
     }catch{temporary=true}
   }
   restore();
   return {
     get stars(){return stars},restore,
     toggle(id){
       if(stars.has(id))stars.delete(id);else stars.add(id);
       try{localStorage.setItem(key,JSON.stringify([...stars]))}catch{temporary=true}
       return (stars.has(id)?'已加入收藏':'已取消收藏')+(temporary?'（僅此分頁）':'');
     }
   };
 }
 // The same dated entries are embedded in both pages to support file:// browsing.
 function historyData(){
   const text=document.getElementById('card-history')?.textContent;
   return text?JSON.parse(text):null;
 }
 const decimal=n=>Number(n.toFixed(6)).toLocaleString('zh-TW',{maximumFractionDigits:6});
 function direction(c){
   if(c.type==='formula')return ['formula','公式變更'];
   if(c.type==='add')return ['new','新增'];
   if(c.type==='remove')return ['down','移除'];
   if(Number.isFinite(c.from)&&Number.isFinite(c.to))
     return c.to>c.from?['up','↑ 提升']:c.to<c.from?['down','↓ 下降']:['same','持平'];
   return ['edit',c.from!=null||c.to!=null?'待確認':'變更'];
 }
 function changeLine(c){
   const [tone,label]=direction(c);
   const {from,to,unit=''}=c;
   const amount=n=>Number.isFinite(n)?decimal(n)+escape(unit):'待確認';
   const known=Number.isFinite(from)&&Number.isFinite(to);
   const delta=known?Number((to-from).toFixed(6)):0;
   const diff=delta?(delta>0?'+':'−')+decimal(Math.abs(delta))+(unit==='%'?' 個百分點':escape(unit)):'';
   const values=from!=null||to!=null?'<span class="ch-values">'+
     (c.type==='add'?'':amount(from)+' → ')+'<strong>'+amount(to)+'</strong></span>':'';
   return '<div class="ch-line ch-'+tone+'"><div class="ch-row"><span class="ch-label">'+escape(c.label)+
     (c.scope?' <small>'+escape(c.scope)+'</small>':'')+'</span>'+values+
     '<span class="ch-diff">'+label+(diff?' '+diff:'')+'</span></div>'+
     (c.note?'<div class="ch-note">'+escape(c.note)+'</div>':'')+'</div>';
 }
 const kielLink='<a class="myth-ref" href="./myths.html#myths/kiel">齊爾能縮短卡片冷卻嗎？ →</a>';
 function mythLink(id){
   if([4458,27298,4995].includes(id))return '<a class="myth-ref" href="./myths.html#myths/judex">這次三倍來自卡片還是審判之光？ →</a>';
   if(id===4354||id===4148){
     const twin='<a class="myth-ref" href="./myths.html#myths/gemini">雙子星能複製哪些傷害？ →</a>';
     return id===4354?twin+' '+kielLink:twin;
   }
   if(id===4462)return '<a class="myth-ref" href="./myths.html#myths/mammoth">第 8 擊能觸發冰原踐踏嗎？ →</a>';
   if([4276,4430,4487].includes(id))return '<a class="myth-ref" href="./myths.html#myths/burn">雙伊夫能燒多少？ →</a>';
   if([4403,4973,4672,4690,4980].includes(id))return kielLink;
   return '';
 }
 function cardHistory(data,id,grade){
   if(!data)return '';
   const changes=[],rules=[];
   for(const event of data.events){
     for(const entry of event.entries){
       if(!entry.ids.includes(id))continue;
       (entry.rule?rules:changes).push({...event,added:entry.added,changes:entry.changes});
     }
   }
   const nice=s=>s==='地獄'?'地獄 I':s.startsWith('地獄')?'地獄 '+s.slice(2).normalize('NFKC'):s;
   function section(event,index){
     const other=new Map(),common=[],current=[];
     for(const c of event.changes){
       if(!c.grade)common.push(c);
       else if(c.grade===grade)current.push(c);
       else{
         if(!other.has(c.grade))other.set(c.grade,[]);
         other.get(c.grade).push(c);
       }
     }
     const block=(name,list)=>'<div class="ch-grade">'+escape(nice(name))+'</div>'+list.map(changeLine).join('');
     const visible=[...common,...current];
     const items=visible.length?visible:event.changes;
     const kinds=new Set(items.map(c=>direction(c)[0]));
     const numbers=items.filter(c=>Number.isFinite(c.from)&&Number.isFinite(c.to)&&c.from!==c.to);
     const prefix=numbers.length&&numbers.every(c=>c.label.includes('GS'))?'GS ':'';
     const trend=kinds.has('up')&&kinds.has('down')?'mixed':kinds.has('up')?'up':kinds.has('down')?'down':
       kinds.has('formula')?'formula':kinds.has('new')?'new':'edit';
     const badge={up:prefix+'↑ 提升',down:!numbers.length&&items.some(c=>c.type==='remove')?'移除':prefix+'↓ 下降',
       mixed:'有升有降',formula:'公式變更',new:'新增',edit:event.type==='同版修正'?'同版修正':'調整'}[trend];
     const info=event.type==='同版修正'?' · 核對日':'';
     return '<details class="ch-event"'+(index===0?' open':'')+'><summary><span>'+escape(event.date)+info+'</span>'+
       '<b>'+escape(event.version)+'</b><span class="ch-flag ch-'+trend+'">'+badge+'</span></summary>'+
       '<div class="ch-body">'+common.map(changeLine).join('')+(current.length?block(grade,current):'')+
       (other.size?'<details class="ch-more"'+(visible.length?'':' open')+'><summary>'+
         (current.length?'其他等級':'有異動的等級')+'（'+other.size+'）</summary>'+
         [...other].map(([name,list])=>block(name,list)).join('')+'</details>':'')+
       '<a class="ch-link" href="./updates.html#news/'+encodeURIComponent(event.id)+'">查看 '+escape(event.version)+' 版本記錄 →</a></div></details>';
   }
   const added=changes.some(e=>e.added);
   return '<section class="card-history" aria-label="卡片改版紀錄"><div class="ch-head"><h3>改版紀錄</h3>'+
     (changes.length?'<span>'+changes.length+' 筆</span>':'')+'</div>'+
     (changes.length?changes.map(section).join(''):'<div class="ch-note">尚無可確認的單卡異動。</div>')+
     (rules.length?'<details class="ch-rules"><summary>適用的共通規則（'+rules.length+'）</summary>'+
       '<div class="ch-note">依目前卡片類型列出。日期指規則調整日，個別卡片的推出時間可能較晚。</div>'+
       rules.map(section).join('')+'</details>':'')+
     '<div class="ch-foot">'+(added?'':'逐階比對從 '+escape(data.baseline)+' 起。')+
     '日期依遊戲公告或標示的核對日。升降表示同項數值變化，公式改動不直接比較強弱。</div></section>';
 }
 function cardSupplement(data,id,grade,notes){
   return '<details class="cd-fold cd-supplement"><summary>掉落說明與改版紀錄</summary>'+
     notes+cardHistory(data,id,grade)+
     '<div class="cd-note">GS 依遊戲公開公式推算，未計角色、裝備與套裝修正。</div></details>';
 }
 // Restore disclosures before the app restores the dialog's scroll position.
 function detailState(panel){
   if(!panel.open)return;
   return {folds:Array.from(panel.querySelectorAll('.cd-fold'),section=>section.open),
     expanded:Array.from(panel.querySelectorAll('.card-history details'),section=>section.open)};
 }
 function restoreDetail(panel,state){
   if(!panel.open||!state)return;
   const folds=panel.querySelectorAll('.cd-fold');
   if(Array.isArray(state.folds)&&state.folds.length===folds.length)
     folds.forEach((section,i)=>{if(typeof state.folds[i]==='boolean')section.open=state.folds[i]});
   const sections=panel.querySelectorAll('.card-history details');
   if(!Array.isArray(state.expanded)||state.expanded.length!==sections.length)return;
   sections.forEach((section,i)=>{if(typeof state.expanded[i]==='boolean')section.open=state.expanded[i]});
 }
 return {damageTypes,readable,explanation,defaultSort,atGrade,splitStats,stats,profile,bindGrades,setEffects,dropAreas,card,mount,replaceRows,showResults,favorites,historyData,cardHistory,cardSupplement,mythLink,detailState,restoreDetail};
})();
if(typeof module==='object'&&module.exports)module.exports=CardUI;
