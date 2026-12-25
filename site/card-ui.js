'use strict';
// One catalogue layout and grade selector for both the full album and the boss subset.
const CardUI=(()=>{
 const searchRules=typeof module==='object'&&module.exports?require('./search.js'):HansSearch;
 const defaultSort='gs-desc';
 const icon=n=>'<svg aria-hidden="true" class="ic"><use href="#i-'+n+'"/></svg>';
 const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const splitStats=text=>text.split(/(?<=[%\d次])、/u);
 function atGrade(c,gs){
   const v=gs.preview(c);
   const record=cardText(c,v);
   const special=v.effect.match(/^【([^】]+)】(.+)$/u);
   const skill=record.text.match(/^【([^】]+)】/)?.[1]??special?.[1]??(v.effect?'特殊效果':v.tag+'屬性');
   // An attribute name can itself contain 、 as in 中毒、燃燒與流血傷害.
   return {...c,category:c.category||gs.category(c),gs:v.scores,original:v.original,grade:v.tag,stats:splitStats(v.stats),skill,
     official:record.search,hasEffect:!!v.effect,effect:special?.[2]||v.effect||v.stats};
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
 // Plain-language notes belong to the viewer. Never use them as game text or formulas.
 const tips={
   月蝕夢魘:'挨打後讓附近敵人持續扣血，短時間內再挨打可以疊層。',
   蜂群:'閃避會放蜂。蜂會自動找附近敵人攻擊，閃避加成也能提高傷害。',
   岩甲重擊:'第 10 下就追加傷害，護甲越高，追加傷害越高，最多算到 120 點。',
   守護者之鑰:'主攻擊命中後短暫追加傷害，穿透加成越高，追加傷害越高。',
   祈願聖光:'定時攻擊附近的強敵，優先打頭目。最大 HP 的百分比加成能提高傷害。',
   亡者軍勢:'每秒自動打最近的敵人，急速加成越高，打得越痛。',
   時間支配:'施放技能後會短暫攻擊附近敵人，雙重施放加成也會提高這次傷害。',
   潮汐召喚:'命中累積到門檻就波及附近敵人，技能範圍加成也會提高傷害。',
   蛛網陷阱:'走動時留下蛛網，踩在網上的敵人持續受傷，頭目只受一半傷害。',
   熔岩外殼:'挨打後傷害周圍敵人，最大 HP 的百分比加成越高，傷害越高。',
   血祭:'只看這張卡的效果，第一張讓技能冷卻縮短 30%。再插一張，冷卻變成原本的 63%，每次施放改扣當下 HP 的 2.5%。血量越低，扣掉的 HP 就越少。',
   血流:'每次算傷害時，回看最近 5 秒累積損失的 HP。回滿血仍有加成，每筆損血滿 5 秒才各自失效。',
   鬼牌:'暴擊有機會讓這一招立刻轉好。重置冷卻後仍需再次施放。',
   鐵血:'最大 HP 的百分比加成越高，增傷越多。固定增加幾點 HP 不算在這一項。',
   冰原踐踏:'看命中次數，同一招多段命中也能累積。踩地傷害看平均單次傷害與最大 HP 百分比加成。',
   蟻群:'需要先擊殺，兵蟻才有機會出現。只有一隻王時較難發揮。',
   狼群:'沙狼會定時咬人。你的近期輸出和暴擊率會影響每一口的傷害。',
   守衛反擊:'挨打時反傷並取得護盾。同一名敵人連打時有觸發間隔。',
   鑽地突刺:'累積命中後朝目標刺出直線攻擊，敵人排成一列時可同時打中。',
   太陽審判:'光柱優先落在怪物最密集的地方。',
   操線人偶:'普攻命中才有機會額外施放本局已學會的技能。',
   魔王之血:'低血量時提高傷害，命中還能回血。',
   猛虎撲擊:'先持續移動，再用下一擊打出額外傷害。',
   法老詛咒:'連續打同一個敵人疊詛咒，停手太久要重新累積。',
   金甲:'定時擋下一次傷害並反彈，連續受擊時只擋其中一下。',
   九命:'累積的是技能施放次數，一次施放打中多段仍是一次施放。',
   蝙蝠群:'吸血有每秒上限，蝙蝠則靠普攻命中觸發。',
   斬殺:'先處決殘血小怪來疊嗜血，無法用這個效果直接處決頭目。',
   掠奪:'擊殺菁英或頭目後才有短時間的增傷。',
   英雄的意志:'血量降到門檻以下時，短時間減傷並持續回血。',
   重生之怒:'每局第一次復活才有無敵和周圍傷害，這張卡本身不提供復活。',
   蠅王之觸:'時間到了，只縮短接下來那一招的冷卻。',
   惡魔之鐮:'暴擊會帶出額外攻擊，強度也受到暴擊率影響。',
   隕石:'定時攻擊密集的怪群，一顆隕石可以打中多隻。',
   果凍彈跳:'擋下致命一擊後短暫無敵，記得趁這段時間回血。',
   超頻:'擊殺才會縮短正在冷卻的技能。沒有小怪可殺時，打王途中不易受益。',
   幻影分身:'分身存在時，你命中敵人才會跟著追擊。',
   雷鳴:'要持續打同一隻敵人累積次數，才會放出連鎖閃電。',
   機甲反震:'靠挨打累積次數，護甲也會影響反震傷害。',
   聖誕襪:'定時回血，同時對附近敵人投擲炸彈。',
   無念無想:'血量越低，傷害加成越高，達到上限後就不再增加。',
   死之烙印:'先靠其他效果點燃，才能享受對燃燒目標的增傷。',
   能量線:'同時連結身邊多隻敵人，實際連上的數量取決於附近的目標。',
   怒爆:'命中時有機會爆炸，觸發後要等一段時間才能再炸。',
   聖母之祈:'受傷後短時間內減傷和回血。',
   冰封:'先把敵人凍住，後續攻擊才能吃到增傷。這張卡無法冰凍頭目。',
   蛇咒:'要用範圍技能命中，才會額外造成持續傷害。',
   裝甲蓄能:'挨打會累積能量，存滿才會反擊。',
   變異之軀:'命中累積到門檻就震地，最大 HP 百分比加成也能提高震地傷害。',
   雙子同步:'閃避和累積命中都能叫出殘影，兩種方式共用冷卻。',
   魔力過載:'持續施放技能才能維持增傷層數。',
   鷹眼:'跟目標拉開距離會提高傷害，超過加成上限就不用再退。',
   水漫金山:'血量低於門檻才會觸發護盾。',
   豐收供品:'擊倒菁英或頭目後還要撿到供品，才能得到增傷。',
   龍息反擊:'挨打累積到門檻後向附近敵人噴火。',
   監視哨:'每張卡會增加砲台數量，到上限後不再增加。',
   亡魂共鳴:'先命中留下印記，敵人帶著印記死亡才會波及周圍。',
   英靈審判:'需要累積擊殺數。單獨打王時很難靠這招追加傷害。',
   冰晶護甲:'先取得護盾，護盾被打破才會爆開。',
   烈焰之魂:'先暴擊點燃，再分段造成燃燒傷害。暴擊率也會影響燃燒強度。',
   收割:'敵人殘血時才有增傷，頭目和小怪的倍率不同。',
   墮落祈禱:'看你自己的剩餘 HP，血量回到門檻以上就沒有這項增傷。',
   龍鱗:'維持高血量才能同時享有減傷和增傷。',
   鈽鐳震擊:'累積命中次數後打出範圍傷害。',
   永夜:'定時標記附近頭目或菁英，集中打被標記的敵人才有加成。',
   地獄火柱:'要用範圍技能打出暴擊，才會噴火柱並點燃敵人。',
   冥王的僕從:'亡魂會逐個出現，在身邊環繞攻擊。',
   九尾解放:'成功閃避後有短時間增傷，後續幾次攻擊還有額外效果。',
   金甲蜂衛:'定時召喚金甲蜂，每隻都有存在時間。',
   獅鷲俯衝:'閃避後跑得更快，下一次攻擊會追加傷害。',
   香蕉雨:'成功閃避才有機會引發範圍攻擊。',
   墨汁:'被打中才有機會噴墨，暈眩只對非頭目有效。',
   深淵潮湧:'命中次數累積到門檻後，潮湧會打到周圍的敵人。',
   蠻牛衝撞:'命中有機會往前衝撞，觸發後有冷卻時間。',
   八爪纏繞:'被擊中才有機會用觸手反擊。',
   狂笑震地:'累積足夠命中次數後對周圍造成傷害。',
   夢魘標記:'持續攻擊同一個敵人疊層，停手太久印記就會消失。',
   吞月:'定時掃過前方扇形範圍，身後的敵人不在範圍內。',
   死亡翻滾:'累積命中後連咬多下，倍率按每一下分開看。',
   詛咒刻印:'持續命中頭目或不死系就能疊加刻印，讓目標承受更多傷害。',
   屍爆:'需要先擊殺，才能靠屍體爆炸傷害附近敵人。',
   願望迴響:'先觸發雙重施放，才有機會額外再放一次。',
   熔岩地面:'擊殺才有機會留下熔岩，敵人在上面停留越久，受到的傷害次數越多。',
   原型殘影:'閃避後留下殘影，殘影消失時還會爆炸。',
   女僕長的命令:'命中有機會讓非頭目敵人被魅惑。',
   變異連射:'命中累積到門檻後，在附近的敵人間彈跳。',
   變異祝福:'把部分受傷量存起來，存滿轉成護盾。',
   伏擊:'一段時間沒受傷，下一擊會變強並波及附近敵人。',
   巨像踐踏:'靠命中累積踐踏，最大 HP 百分比加成也會影響傷害。',
   兵蟻隊:'擊殺後有機會叫出兵蟻，場上數量有限制。',
   孵化:'敵人攻擊你就能累積次數，閃避或護盾擋下也算。',
   蛇髮反噬:'能反彈頭目的攻擊，但你自己也會承受更多傷害。',
   狂牛化:'擊殺數達標才會變身，變身期間普攻能波及其他敵人。',
   亡者軍團:'擊殺後有機會召喚僕從。每成功召出一隻，預設扣目前 HP 的 2%，最低保留 1 HP。這筆扣血不會累積卡浩的血流。',
   假寶箱:'擊殺菁英或頭目留下的寶箱會延遲爆炸。',
   狐火足跡:'靠移動留下狐火，原地站著不會累積移動距離。',
   繃帶汲取:'命中疊滿後同時回血和獲得護盾。',
   冥犬:'定時召喚冥犬，牠會持續撕咬敵人。',
   憤怒化身:'挨打累積次數後短暫變身，普攻可波及周圍敵人。',
   暗影領域:'先凍住非頭目敵人，解凍時再結算額外傷害。',
   不死之身:'受到致命傷害會暫時保命，趁效果結束前把 HP 補回來。',
   果凍緩衝:'把部分傷害延後承受，仍要留意後續扣血。',
   光速:'持續普攻會越打越快，中斷太久就失去加成。',
   骸骨鏡像:'免死、復活或本局第一次跌破指定血量都能叫出鏡像。',
   屍僵:'血量跌破門檻才會進入屍僵，多插可延長時間。',
   血之滿溢:'補血超過最大 HP 的部分會變成護盾。',
   鑽頭:'命中累積到門檻就向前貫穿，敵人排成一列時能打中更多隻。',
   夢境回溯:'定時記住血量，之後短時間內血量過低才會回溯。',
   反轉祈禱:'把收到的治療拿來攻擊，補過頭的部分也計入。',
   幽體化:'閃避後短時間免受接觸傷害，其他傷害仍要避開。',
   替身人偶:'放下人偶吸引附近敵人，多插會放下更多人偶。',
   疾風連擊:'普攻有機會追加連打，提高機率可以增加連打次數。',
   群魔母體:'強化召喚物、砲台和寵物，沒有這些攻擊來源就吃不到這部分加成。',
   蟲后:'成功閃避就能回血，連續閃避仍受冷卻限制。',
   開場庇護:'只在開場短時間無敵，多插不會延長。',
   化身:'受傷和閃避都能累積層數，短時間內連續觸發仍有間隔。',
   魔王降臨:'普攻命中有機會自動放出隨機技能。',
   長夜狼嚎:'反覆命中同一個敵人可以累積霜咬。',
   '冬至・晝長':'這一局打得越久，累積的增傷越多，直到上限。',
   爆竹驅年:'擊倒敵人才有機會引爆爆竹。',
   賀歲紅包:'定時隨機取得一種效果，不會同時拿到全部。',
   不死之心:'扛住致命一擊後只剩一點 HP，冰霜新星會打到附近敵人。',
   火山爆竹:'暴擊觸發後會彈向附近的敵人。',
   亡者召喚:'擊殺後有機會召喚骷髏，場上數量和存活時間都有限制。',
   無頭烈焰:'被擊中有機會噴火，傷害看最大 HP 的實際數字。',
   女王之針:'對同一個敵人反覆命中可以疊毒，停手太久毒層會消失。',
   卡德斯之盾:'被打中時取得護盾，破盾後才會爆炸。',
   時之裂斬:'定時斬向前方，敵人要在扇形範圍內才會被打中。',
   聖光:'定時攻擊最強的敵人，傷害看最近幾秒的總輸出。',
   最後的恩典:'擋住一次致命傷害，和卡面列出的其他保命效果共用冷卻。',
   英靈交替:'定時切換型態，增傷與波及其他敵人的效果只在指定期間生效。',
   煉獄鐮刃:'命中有機會向周圍揮出火焰鐮刃。',
   龍息:'朝前方吐出龍息，一次可以打中多個敵人。',
   詛咒彈:'向目標發射詛咒彈，傷害分一段時間結算。',
   火蛇纏繞:'火蛇會圍繞目標多次攻擊，附近其他敵人也可能被打中。',
   蛛網纏縛:'蛛網內的敵人受到更多傷害，頭目不受減速影響。',
   墮天審判:'命中達標後追加審判，周圍敵人也會受傷。'
 };
 const books=new WeakMap();
 function textBook(){
   if(typeof module==='object'&&module.exports&&typeof require==='function')return require('../docs/card-descriptions.json');
   if(typeof document==='undefined')return null;
   const el=document.getElementById('card-descriptions');
   if(!el?.textContent)return null;
   if(!books.has(el))books.set(el,JSON.parse(el.textContent));
   return books.get(el);
 }
 // Keep display text separate from the structured values used by GS and combat.
 function cardText(c,v){
   const entry=textBook()?.rows?.[c.id];
   const read=field=>{
     if(!Array.isArray(field))return field||'';
     let n=0;
     return field[0].replaceAll('#',()=>field[++n]?.[v.i]??'待確認');
   };
   const base=v.i===0&&entry?.baseText;
   const source=base?'drop':entry?.source||'unknown';
   const text=base||read(entry?.text);
   const setText=read(entry?.set);
   const more=[...(entry?.extras||[]),entry?.rule?'關卡掉落表 · 原卡'+entry.rule:''].filter(Boolean);
   return {source,text,more,setText,search:[text,...more,setText].filter(Boolean).join(' ')};
 }
 function plainNote(c,record,v){
   const name=record.text.match(/^【([^】]+)】/)?.[1];
   const body=v.effect.replace(/^【[^】]+】/,'');
   if(c.id===4001)return '進場多一次選技能的機會，多插波利卡不會再增加。';
   if(c.id===4458)return '前十次命中用來累積次數，第十一次才打出重擊。';
   if(record.source==='armor')return readable(c.id,body);
   if(tips[name])return tips[name];
   if(record.source==='member')return '這張卡可湊套裝，還要符合下方的件數和條件才會生效。';
   if(record.source==='stats'){
     return v.stats?v.stats+'。以上為卡片素質，未另列特殊能力。':'卡面未列出獨立特殊能力。';
   }
   return body?readable(c.id,body):'特殊能力待確認。';
 }
 // Keep exact fragments of the selected HANS wording, including units and limits.
 function highlights(text){
   const body=text.replace(/^【[^】]+】/,'');
   const fields=[
     ['觸發',/每\s*(?:命中\s*\d+\s*次|\d+\s*次命中|\d+\s*擊)|(?:範圍技能)?暴擊時|每次施放|擊殺時|成功閃避時|受擊時|HP 低於 [\d.]+% 時|最近 5 秒每損失 1% 最大 HP|最大 HP 加成每 \+10%/],
     ['倍率',/(?:平均單次傷害|該次傷害|本次傷害|攻擊力|單次傷害|該次命中傷害)(?:的)?\s*[\d.]+\s*倍/],
     ['冷卻',/冷卻\s*[\d.]+\s*秒|所有技能冷卻 ×[\d.]+|每\s*[\d.]+\s*秒最多(?:一次|[0-9]+ 次)/],
     ['範圍',/(?:長 )?[\d.]+\s*公尺(?:內)?/],
     ['限制',/最多\s*\d+\s*(?:隻|層|個)|不適用傭兵/]
   ];
   const list=fields.flatMap(([k,re])=>{
     const found=body.match(re)?.[0];
     return found?['<span>'+k+' <b>'+escape(found)+'</b></span>']:[];
   });
   return list.length?'<div class="cd-facts">'+list.join('')+'</div>':'';
 }
 // Viewer-only notes. Keep the HANS text and its search index unchanged.
 function abilityNotes(note,facts,example){
   return '<div class="cd-stack"><div class="cd-caption"><small>事實 · HANS V0.36.0</small></div>'+
     '<p>'+escape(note)+'</p>'+facts.map(([label,body])=>'<p><b>'+label+'</b>　'+escape(body)+'</p>').join('')+
     '<div class="cd-caption"><small>推估 · 一般模式</small></div><p>'+example+'</p></div>';
 }
 function stackedAbility(c,v,record,note){
   if(c.id===4699)return abilityNotes(note,[
     ['多段與雙重','讚頌每段對每隻敵人分別判定暴擊。每次暴擊都能判定鬼牌，雙重追加也算。'],
     ['搭配血祭','同時插入異●惡魔女僕時，重置冷卻不扣血，重新施放才再扣一次。'],
     ['適用限制','鬼牌在 PvP、公會戰、主戰場及攻城不生效。']
   ],'插 1 張異●裘卡，假設讚頌打同一隻王，12 段全中且全暴擊。若每次獨立判定 12%，至少重置一次冷卻的機率約 <b>78.43%</b>。實際重施次數待確認。');
   const flow=c.id===4705;
   const rate=record.text.match(/傷害 \+([\d.]+)% × 插的張數/u)?.[1];
   const value=n=>'+'+Number((Number(rate)*n).toFixed(4))+'%';
   const facts=[
     ['同卡混插',direct[c.id]+'卡片素質按各張卡等分別計入。']
   ];
   if(flow)facts.push(
     ['哪些算損血','受傷與異●惡魔女僕「血祭」的實際扣血都算。瘋●狂暴木乃伊（#4685）召喚扣血不算。一般版（#4248）和英雄版（#4661）都不會召喚或扣血。'],
     ['剩 1 HP','血祭停扣，先前的加成仍保留到各筆到期。若連續 5 秒沒有新損血，血流增傷歸零。回血後可再扣血。'],
     ['多段與雙重','血祭按施放扣目前 HP。一次讚頌打出多段，含雙重追加也只扣一次。普攻、增益技能不扣。']
   );
   const compare=rate?(v.i===0?'兩張原卡':escape(v.tag)+'＋原卡')+'，'+
     (flow?'每損失 1% 最大 HP，血流增傷 ':'每滿 10% 最大 HP 加成，鐵血增傷 ')+
     '<b>'+value(2)+'</b>。'+(flow?'近 5 秒累計損失 10%，即使已回滿，血流仍有 ':'最大 HP 加成 50% 可達 5 階，合計 ')+
     '<b>'+value(flow?20:10)+'</b>。':'此卡等倍率待確認。';
   return abilityNotes(note,facts,compare);
 }
 function ability(c,v,pending,limit=''){
   const record=cardText(c,v);
   const {source,text,more}=record;
   const body=v.effect.replace(/^【[^】]+】/,'');
   const note=plainNote(c,record,v);
   const hint=explanation(c.id,body);
   const labels={full:'HANS 詳情',drop:'HANS 原卡詳情',fixed:'HANS 卡面',armor:'HANS 屬性',member:'HANS 套裝成員',short:'HANS 短文 · 完整敘述待確認',unknown:'HANS 原文待確認'};

   const title=heading('特殊能力');
   if(source==='stats'&&!text&&!more.length)return '<section class="cd-special cd-empty">'+title+'<span>無</span></section>';
   const origin=[labels[source],limit].filter(Boolean).join(' · ');
   const original=text?'<p class="cd-hans">'+highlight(text)+'</p>':'';
   const extra=more.map(line=>'<p class="cd-hans-note">'+highlight(line)+'</p>').join('');
   const stacked=c.id===4705||c.id===4700||c.id===4699;
   const notes=[hint&&hint!==note?hint:'',!stacked&&damageHint(c,v.effect)].filter(Boolean);
   const link=mythLink(c.id);
   return '<section class="cd-special">'+title+
     '<div class="cd-ability"><div class="cd-caption"><strong>'+escape(origin)+'</strong></div>'+highlights(text)+original+extra+'</div>'+
     '<div class="cd-simple"><div class="cd-caption"><strong>白話補充</strong><small>圖鑑整理</small>'+
     (pending?'<small class="cd-pending">啟用待確認</small>':'')+'</div>'+
     (stacked?stackedAbility(c,v,record,note):'<p>'+escape(note)+'</p>')+
     (notes.length?'<details class="cd-original"><summary>機制補充</summary>'+notes.map(n=>'<div>'+escape(n)+'</div>').join('')+'</details>':'')+
     (link?'<div class="cd-links">'+link+'</div>':'')+'</div></section>';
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
 // One selectable line per recorded grade. Only actual raid difficulties
 // belong to the sticky picker, separate from the 副本+ enhancement track.
 // Only format comparison cells. Keep HANS text and the numeric inputs untouched.
 const damagePercent=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2,useGrouping:false});
 // Only label changes when both HANS descriptions contain the same named quantity.
 const abilityFields={
   4976:[['突刺',/該次傷害 ([\d.]+ 倍)/]],
   4462:[['踐踏',/平均單次傷害 ([\d.]+ 倍)/],['最大 HP 係數',/最大 HP 加成 × ([\d.]+)/]],
   4705:[['每損失 1% 最大 HP，每張增傷',/傷害 (\+[\d.]+%) × 插的張數/]],
   4700:[['每 10% 最大 HP 加成，每張增傷',/所有傷害 (\+[\d.]+%) × 插的張數/]],
   4143:[['受到傷害',/受到的傷害 ([-−][\d.]+%)/],['每秒回復',/每秒回復 ([\d.]+%)/]],
   4685:[['僕從',/平均單次傷害 ([\d.]+ 倍)/]],
   4699:[['每張重置機率',/暴擊時有 ([\d.]+%) ×/]]
 };
 function abilityDelta(c,v,after){
   if(!v.effect&&!after.effect)return '';
   const from=cardText(c,v),to=cardText(c,after);
   if(!from.text||!to.text||[from.source,to.source].some(k=>k==='unknown'||k==='short'))return ' · 特效差異待確認';
   if(from.text===to.text&&v.effect===after.effect)return ' · 特效不變';
   const changes=[];
   for(const [label,re] of abilityFields[c.id]||[]){
     const a=from.text.match(re)?.[1],b=to.text.match(re)?.[1];
     if(a&&b&&a!==b)changes.push(escape(label+' '+a+' → '+b));
   }
   if(changes.length)return '<span>'+changes.join(' · ')+'</span>';
   if(from.text===to.text)return ' · 卡面相同，特效差異待確認';
   return '<details class="cd-next"><summary>對照下一級卡面</summary>'+highlight(to.text)+'</details>';
 }
 function gradeTable(c,gs,v){
   const current=v.labels[v.i],series=gs.series(v.scores);
   const raid=v.raid?gs.raidGrades.filter(d=>v.labels.includes(d.grade)):[];
   const attrs=grade=>'data-card-grade="'+escape(grade)+'" aria-pressed="'+(grade===current)+'"';
   const picker=raid.length?'<div class="cd-raid-picker" role="group" aria-label="切換副本卡難度">'+
     raid.map(d=>'<button type="button" '+attrs(d.grade)+'>'+escape(d.label).replace(/ (I+|IV|V)$/,' <span>$1</span>')+'</button>').join('')+'</div>':'';
   const regular=v.labels.filter(g=>!raid.some(d=>g===d.grade));
   const high=regular.filter(g=>g.startsWith('改⁵'));
   const lower=regular.filter(g=>!high.includes(g)&&!g.startsWith('副本+'));
   const enhanced=regular.filter(g=>g.startsWith('副本+'));
   const levels=new Map(),columns=new Map();
   for(const grade of v.labels){
     const item=gs.preview(c,grade),cells=new Map();
     for(const s of splitStats(item.stats)){
       if(!s)continue;
       const [,name,num,unit='']=s.match(/^(.+?) ([+−-]?\d+(?:\.\d+)?)(%| 次)?$/u)||[,s,''];
       const key=name+unit;
       columns.set(key,name);
       cells.set(key,{name,num,unit});
     }
     levels.set(grade,{item,cells});
   }
   const keys=[...columns.keys()].sort((a,b)=>Number(b==='傷害%')-Number(a==='傷害%'));
   const title=k=>columns.get(k)+(columns.has(columns.get(k))&&k.endsWith('%')?' %':'');
   const groups=keys.length>2?'<div class="cd-groups" role="group" aria-label="切換能力欄">'+
     keys.map((k,i)=>i%2?'':'<button type="button" data-pair="'+i/2+'" aria-pressed="'+(i===0)+'">'+
       keys.slice(i,i+2).map(t=>escape(title(t))).join(' / ')+'</button>').join('')+'</div>':'';
   const head='<div class="cd-columns"><span>等級</span><span class="cd-attrs">'+keys.map(k=>'<span>'+escape(title(k))+'</span>').join('')+
     '</span><span><span data-series-name>'+series+'</span> GS</span></div>';
   function row(grade){
     const {item,cells}=levels.get(grade),isActive=grade===current;
     const difficulty=raid.find(d=>d.grade===grade);
     const control=v.labels.length>1&&!(difficulty&&isActive);
     const label=difficulty?.label||grade;
     const parts=keys.map(key=>{
       if(!cells.has(key))return '<span><b>—</b></span>';
       const {name,num,unit}=cells.get(key);
       const color=/^[−-]/.test(num)?'penalty':name.endsWith('傷害')?'damage':'gain';
       const shown=(name.endsWith('傷害')&&unit==='%'?num.replace(/\d+(?:\.\d+)?/,n=>damagePercent.format(n)):num)+unit;
       const original=shown!==num+unit&&/\.\d{3,}$/.test(num)?' title="原值 '+escape(num+unit)+'"':'';
       return '<span class="'+color+'">'+escape(name)+' <b'+original+'>'+escape(shown||'待確認')+'</b></span>';
     });
     const score=item.scores?.[gs.seriesIndex(series)]??'待確認';
     const action=difficulty?'data-raid-row="'+escape(grade)+'"':attrs(grade);
     return (control?'<button type="button" '+action:'<div')+' class="cd-step'+(isActive?' active':'')+'">'+
       '<strong>'+escape(label)+'</strong><span class="cd-attrs">'+parts.join('')+'</span>'+
       '<b data-scores="'+escape(item.scores?.join(',')||'')+'">'+score+'</b>'+(control?'</button>':'</div>');
   }
   const fold=(key,title,labels)=>labels.length?'<details class="cd-range '+key+'"'+(labels.includes(current)?' open':'')+'><summary>'+title+'</summary>'+labels.map(row).join('')+'</details>':'';
   const difficulties=raid.map(d=>d.grade),inRaid=difficulties.includes(current);
   const track=inRaid?difficulties:enhanced.includes(current)?enhanced:regular.filter(g=>!enhanced.includes(g));
   const next=track[track.indexOf(current)+1],after=levels.get(next)?.item;
   const label=g=>raid.find(d=>d.grade===g)?.label||g;
   let delta='';
   if(after){
     const diff=after.scores?.map((s,i)=>s-v.scores[i]).map(n=>Number.isFinite(n)?(n>0?'+':'')+n:'待確認');
     const gsChange=diff?' · GS <b data-score-change="'+escape(diff.join(','))+'">'+diff[gs.seriesIndex(series)]+'</b>':'';
     const abilityChange=abilityDelta(c,v,after);
     delta='<div class="cd-upgrade"><strong>'+escape(label(current))+' → '+escape(label(next))+gsChange+'</strong>'+abilityChange+
       statChanges(after.stats,v.stats,label(current))+'</div>';
   }else if(track.length>1)delta='<div class="cd-upgrade">已達此系列最高收錄等級</div>';
   return picker+groups+'<div class="cd-levels" data-pair="0">'+head+
     (inRaid?difficulties.map(row).join(''):fold('cd-difficulties','普通至地獄 V',difficulties))+
     (inRaid?fold('cd-standard','一般卡 · 改⁵ 以上',high):high.map(row).join(''))+
     (high.length?fold('cd-low','原卡至改⁴',lower):lower.map(row).join(''))+
     fold('cd-boost','副本強化',enhanced)+'</div>'+delta;
 }
 function choosePair(root,pair){
   const levels=root.querySelector('.cd-levels');
   if(!levels)return;
   levels.dataset.pair=pair;
   for(const b of root.querySelectorAll('button[data-pair]'))b.setAttribute('aria-pressed',String(b.dataset.pair===pair));
 }
 function chooseSeries(root,button){
   const {series,column}=button.dataset;
   for(const b of root.querySelectorAll('button[data-series]'))b.setAttribute('aria-pressed',String(b===button));
   root.querySelector('[data-series-name]').textContent=series;
   const delta=root.querySelector('[data-score-change]');
   if(delta)delta.textContent=delta.dataset.scoreChange.split(',')[column];
   for(const score of root.querySelectorAll('[data-scores]'))score.textContent=score.dataset.scores.split(',')[column]||'待確認';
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
   4700:'最大 HP 加成每滿 10% 算一階。鐵血取最高卡等的每階增傷 × 有效張數。',
   4705:'血流取最高卡等的增傷係數 × 有效張數。',
   4985:'比較敵人命中前剩餘 HP。低於 15% 才生效，頭目與非頭目分開。',
   4989:'看自己的 HP，低於 30% 才生效。',4992:'只計這一擊之前的霜咬層數，狼嚎觸發後歸零。',
   4993:'從開場每滿 60 秒增加一階。',4994:'擊倒菁英或頭目後，大爆竹帶來短暫增傷。',
   4995:'只有增傷包或下一擊強化包會放大命中。回血包不加。'
 };
 const linked={4122:4989,4136:4357,4438:4985,4974:4357,4975:4365,4979:4989};
 const otherHits=new Set([4019,4023,4072,4074,4089,4106,4113,4121,4123,4124,4128,4134,4144,4146,4147,4148,4168,4230,4236,4238,4242,4243,4299,4305,4318,4330,4342,4352,4354,4359,4365,4367,4372,4374,4386,4392,4399,4407,4419,4430,4457,4458,4462,4472,4485,4487,4488,4490,4508,4509,4510,4516,4526,4529,4534,4582,4591,4592,4607,4638,4640,4641,4643,4644,4651,4669,4672,4673,4675,4676,4677,4678,4679,4681,4682,4683,4684,4685,4686,4687,4689,4690,4691,4695,4698,4702,4704,4707,4968,4970,4971,4972,4975,4976,4977,4978,4980,4990,4991,4992,4993,4994,4996,4997,27025,27125,27209,27224,27225,27298,27304,27306,27310,27328,27329,27360,300009,300019,300145,300148,300195,300244,300249,300272]);
 const panelLine=/^(傷害|對頭目與菁英傷害|對頭目與不死系傷害|中毒、燃燒與流血傷害|暴擊傷害) /u;
 function damageTypes(c){
   const id=c.id,types=[];
   if(direct[id]||linked[id])types.push('獨立倍率');
   if(id===27328||id===300199)types.push('倍率待確認');
   if((c.stats||[]).some(t=>panelLine.test(t))||[4441,94441].includes(id))types.push('面板增傷');
   if(otherHits.has(id))types.push('追加傷害');
   return types;
 }
 function damageBadges(c,attributes){
   const classes={'獨立倍率':'multiply','倍率待確認':'pending','面板增傷':'pool','追加傷害':'proc','限定增傷':'proc'};
   const tags=damageTypes({...c,stats:attributes});
   if(c.id===4708)tags.push('限定增傷');
   return '<span class="cd-tags">'+searchRules.cardBuilds(c.id).map(t=>'<b class="cd-build" title="圖鑑推薦">'+t+'</b>').join('')+tags.map(t=>'<b class="cd-'+classes[t]+'">'+t+'</b>').join('')+'</span>';
 }
 function damageHint(c,effect){
   const id=c.id,base=linked[id];
   if([4441,94441].includes(id))return 'HP 低於 40% 或狂暴時，墮落大神官與漢斯先生的禮物只取較高值。';
   if(id===27328)return '英靈交替期間增傷，啟用待確認。';
   if(id===300199)return '網心 3 公尺內含頭目增傷。重疊只算一次，頭目不減速。啟用待確認。';
   if(id===4708)return '召喚物、砲台、亡魂及蟻群等指定來源增傷。技能直擊、伏擊濺射和亡魂共鳴不套用。';
   if(!direct[id]&&!base)return '';
   const rate=effect&&({
     4276:/燃燒中的敵人傷害\s*\+([\d.]+)%/,4601:/每層受到的傷害\s*\+([\d.]+)%/,
     4678:/下一擊傷害\s*×([\d.]+)/,4318:/冰凍中的敵人傷害\s*×([\d.]+)/
   })[id]?.exec(effect);
   const value=rate?(id===4601?'每層 +'+rate[1]+'%，5 層最高 ×'+Number((1+Number(rate[1])/20).toFixed(5)):'×'+(id===4276?Number((1+Number(rate[1])/100).toFixed(5)):rate[1]))+' · ':'';
   return value+(direct[id]||direct[base])+(base?' 與 #'+base+' 共用，'+(id>=4974?'取較強效果。':'指定加成併入計算。'):'');
 }
 function profile(c,gs,v,art,meta,raidName){
   const attributes=splitStats(v.stats).filter(Boolean);
   const treasure=attributes.some(s=>s.startsWith('尋寶率 '));
   const grade=v.labels[v.i],tier=v.raid&&gs.raidGrades.find(d=>d.grade===grade);
   const levels=tier?gs.raidProgress(c):[],i=levels.findIndex(d=>d.grade===grade);
   const previous=i>0?levels[i-1]:null;
   const baseline=previous?.label||'原卡';
   const cap=levels[i]?.cap;
   const limit=tier&&cap==='地獄 IV'?(i>=5?'地獄 IV、V 特效相同':'地獄 IV 起特殊效果相同')+' · 地獄 V 仍提高基礎素質':!cap?'':cap==='普通'?'七種難度的效果相同':
     cap==='地獄 V'?'最高收錄等級為地獄 V':(i>=levels.findIndex(d=>d.label===cap)?'已達卡面上限 · ':'')+cap+' 起效果相同';
   const badge=tier?'副本 · '+tier.label:gs.gradeName(grade);
   const variant={
     4248:'一般版 · 回復 HP、最大 HP，不會召喚或扣血',
     4661:'英雄版 · 回復 HP、最大 HP、減傷，不會召喚或扣血',
     4685:'瘋●版 · 亡者軍團，成功召喚才有扣血代價'
   }[c.id];
   const info=raidName&&(tier||grade.startsWith('副本+'))?[c.rarity,c.slot,raidName]:meta;
   return '<section class="cd-profile"><div class="cd-head"><div class="cd-art">'+art+'</div>'+
     '<div class="cd-name"><div class="cd-id" aria-live="polite"><strong>'+escape(badge)+'</strong> #'+c.id+damageBadges(c,attributes)+'</div>'+
     '<h2 id="title">'+escape(c.name)+'</h2><div class="cd-meta">'+info.filter(Boolean).map(escape).join(' · ')+'</div>'+(variant?'<div class="cd-meta">'+variant+'</div>':'')+'</div>'+
     gs.detail(v.scores,previous?.scores||v.original,baseline)+'</div>'+
     '<section class="cd-stats">'+heading('卡片素質',treasure?'尋寶率影響裝備品質，多張卡只取最高值。':'')+
     gradeTable(c,gs,v)+
     (tier?'<small>V0.36.0 玩家副本卡 · 傭兵沿用舊版。GS 為推估，已依難度換算。'+(c.id===4143?'最大 HP 百分比另乘 1.5，固定 HP 與護甲維持原倍率。':'')+'</small>':'')+
     (tier?statChanges(v.stats,previous?.stats||gs.level(c).stats,baseline):'')+'</section>'+
     ability(c,v,c.mechanismPending,[gs.capNote?.(c.id,v.i)?'本階'+gs.capNote(c.id,v.i):'',limit].filter(Boolean).join(' · '))+'</section>';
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
     const button=event.target.closest('button[data-card-grade],button[data-series],button[data-pair],button[data-raid-row]');
     if(button?.dataset.pair!=null&&panel.open){choosePair(root,button.dataset.pair);return}
     if(button?.dataset.series&&panel.open){chooseSeries(root,button);return}
     if(!button||!panel.open||button.getAttribute('aria-pressed')==='true')return;
     const pair=root.querySelector('.cd-levels')?.dataset?.pair;
     const grade=button.dataset.cardGrade??button.dataset.raidRow;
     const v=gs.preview(c,grade);
     if(v.labels[v.i]!==grade)return;
     const selected=root.querySelector('button[data-series][aria-pressed=true]')?.dataset?.series;
     const opened=['.cd-simple .cd-original','.cd-low','.cd-boost','.cd-next'].filter(key=>root.querySelector(key)?.open);
     const state=detailState(panel),top=panel.scrollTop;
     const atEnd=top>0&&panel.scrollHeight-top-panel.clientHeight<=1;
     const anchor=top&&!atEnd&&picker&&['.cd-supplement[open] .card-history','.cd-supplement','.drop-areas','.cd-sets'].find(selector=>
       root.querySelector(selector)?.getBoundingClientRect().top<=bar.parentElement.getBoundingClientRect().bottom+16);
     const before=anchor&&root.querySelector(anchor).getBoundingClientRect().top;
     const html=render(v);
     if(root.firstElementChild){
       const next=root.ownerDocument.createElement('div');
       next.innerHTML=html;
       if(picker)next.querySelector('.cd-raid-picker')?.remove();
       root.querySelector('.cd-id strong').textContent=next.querySelector('.cd-id strong').textContent;
       root.querySelector('.cd-tags').replaceWith(next.querySelector('.cd-tags'));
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
     if(pair)choosePair(root,pair);
     if(selected){
       const active=root.querySelector('button[data-series="'+selected+'"]');
       if(active)chooseSeries(root,active);
     }
     if(!button.isConnected&&root.firstElementChild)(bar?.querySelector?.('[data-card-grade][aria-pressed=true]')||root.querySelector('[data-card-grade][aria-pressed=true]'))?.focus({preventScroll:true});
     restoreDetail(panel,state);
     panel.scrollTop=atEnd?panel.scrollHeight:anchor?top+root.querySelector(anchor).getBoundingClientRect().top-before:top;
     remember(grade);
   }
 }
 // Resolve a pair from the lead card's grade. A deep link may specify the
 // partner's exact grade, which must never change the lead card's values.
 function setEffects(c,gs,v,sets,cardName){
   const combos=sets.filter(s=>s.cards.includes(c.id));
   const title=heading('套裝效果',combos.length?combos.length+' 組':'');
   if(!combos.length)return '<section class="cd-sets"><div class="cd-empty">'+title+'<span>無</span></div></section>';
   const query='?'+escape(new URLSearchParams(gs.params));
   const member=id=>{
     const name=escape(cardName(id)||'#'+id);
     return id===c.id?'<span class="cd-self">'+name+' · 本卡</span>':
       '<a href="./atlas.html#cards/'+id+query+'">'+name+'</a>';
   };
   return '<section class="cd-sets">'+title+combos.map(s=>{
     const pair=s.kind==='雙卡組合',main=s.cards[0];
     const lead=pair?(c.id===main?v:gs.preview({id:main})):null;
     const grade=lead?.labels[lead.i];
     const hans=pair?cardText({id:main},lead).setText:'';
     const effect=pair?s.levels?.find(row=>row.level===grade)?.effect:null;
     const tiers=s.tiers.map(t=>'<div class="cd-tier"><dt>'+t.count+' '+escape(s.unit||'張')+'</dt>'+
       '<dd>'+highlight(pair?effect||'待確認':t.effect)+'</dd></div>').join('');
     const members='<div class="cd-members">'+s.cards.map(member).join('')+'</div>';
     return '<section class="cd-set"><div class="cd-set-name"><span>'+(pair?'雙卡套裝':'套裝')+'</span>'+
       '<h4>'+escape(s.name)+'</h4><a href="./sets.html#sets/'+escape(s.id)+'">套裝詳情 →</a></div>'+
       (hans?'<div class="cd-set-hans"><strong>HANS 詳情</strong><div>'+highlight(hans)+'</div></div>':'')+
       '<div class="cd-caption"><strong>套裝條件</strong><small>圖鑑整理</small></div>'+
       (pair?'<div class="cd-lead">主卡 · '+escape(cardName(main))+' · 預覽 '+escape(gs.gradeName(grade))+'</div>':'')+
       '<dl>'+tiers+'</dl>'+
       '<div class="cd-set-note"><strong>白話補充</strong><span>'+escape(s.note||'兩張都裝上才會生效，效果依主卡等級顯示。')+'</span></div>'+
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
     (list?'<p>'+escape((c.official||c.effect).replace(/^【[^】]+】/,''))+'</p>':'')+'</div>':'';
   const source=list?'<div class="location"><span>'+icon('crown')+escape(c.boss)+'</span><span>'+icon('pin')+escape(c.stage)+'</span></div>':'';
   const title=href?'<h2><a href="'+href+'" aria-haspopup="dialog">'+escape(c.name)+'</a></h2>':'<h2><button data-card="'+c.id+'" aria-haspopup="dialog">'+escape(c.name)+'</button></h2>';
   const meta='<div class="card-meta">'+[c.slot,c.category,c.grade.replace(/^副本 · /,'')].map(s=>'<span>'+escape(s)+'</span>').join('')+badge(history,c.id)+searchRules.cardBuilds(c.id).map(t=>'<b class="build-tag" title="圖鑑推薦">'+t+'</b>').join('')+'</div>';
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
     // Old links can span several categories. Keep their exact matches as removable chips only.
     rarity:{value:''},
     ...(by('card-build')?{build:createCardGS.checks(by('card-build'),'流派',searchRules.buildNames,refresh)}:{}),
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
       if(key==='rarity'){
         control.value=[...new Set(raw.split(',').filter(v=>v&&base.some(c=>c.rarity===v)))].join(',');
         continue;
       }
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
     for(const key of ['rarity','chapter','region','categories','slot','tag','damage','build']){
       if(!controls[key]||(!folded&&key!=='rarity'))continue;
       for(const value of controls[key].value.split(',').filter(Boolean)){
         const label=escape(key==='chapter'?labels.get(value)||value:key==='rarity'?'舊篩選 · '+value:value);
         selected.push('<button type="button" data-filter="'+key+'" value="'+escape(value)+'" aria-label="移除'+label+'">'+label+' <span aria-hidden="true">×</span></button>');
       }
     }
     if(folded&&by('positive')?.checked)selected.push('<button type="button" data-filter="positive" aria-label="移除只看加成">只看加成 ×</button>');
     const phrase=by('proc-text')?.value.trim();
     if(folded&&phrase)selected.push('<button type="button" data-filter="proc-text" aria-label="移除特效搜尋">特效「'+escape(phrase)+'」 ×</button>');
     chips.hidden=!selected.length;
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
     folded=typeof value==='boolean'?value:!!by('card-build')||!!window.matchMedia?.('(max-width: 720px)').matches;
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
   const ironLink='<a class="myth-ref" href="./myths.html#myths/iron">猛瑪流派 · 最大 HP 怎麼撐？ →</a>';
   if([4700,300272,27025,300019].includes(id))return ironLink;
   if([4685,4699,4705,4706].includes(id))return '<a class="myth-ref" href="./myths.html#myths/blood">卡浩流派 · 哪些扣血能觸發血流？ →</a>';
   if([4458,27298,4995].includes(id))return '<a class="myth-ref" href="./myths.html#myths/judex">這次三倍來自卡片還是審判之光？ →</a>';
   if(id===4354||id===4148){
     const twin='<a class="myth-ref" href="./myths.html#myths/gemini">雙子星能複製哪些傷害？ →</a>';
     return id===4354?twin+' '+kielLink:twin;
   }
   if(id===4462)return '<a class="myth-ref" href="./myths.html#myths/mammoth">第 8 擊能觸發冰原踐踏嗎？ →</a> '+ironLink;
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
       '<a class="ch-link" href="./updates.html#news/'+encodeURIComponent(event.id)+'">查看 '+escape(event.version)+' 版本記錄 →</a> '+
       '<a class="ch-link" href="./updates.html#card-log/'+encodeURIComponent(event.id)+'?q=%23'+id+'">同版卡片異動 →</a></div></details>';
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
 return {cardText,plainNote,damageTypes,readable,explanation,defaultSort,atGrade,splitStats,stats,profile,bindGrades,setEffects,dropAreas,card,mount,replaceRows,showResults,favorites,changeLine,historyData,cardHistory,cardSupplement,mythLink,detailState,restoreDetail};
})();
if(typeof module==='object'&&module.exports)module.exports=CardUI;
