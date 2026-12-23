'use strict';
const HansStrategy=(()=>{
 const clone=x=>JSON.parse(JSON.stringify(x));
 const num=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:d}):'待確認';
 const signed=n=>(n>0?'+':'')+num(n,2);
 const pct=(n,base)=>base>0?signed(100*(n/base-1))+'%':'待確認';
 const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
 // Keep the scale stable throughout a drag. Typed values and a pinned
 // break-even point can extend it beyond the selected preset.
 const plotLimits=[50,100,300,500,1000,2000,5000,10000,20000,50000,100000];
 function plotLimit(preset,amount,equal){
   const needed=Math.max(preset,amount,Number.isFinite(equal)?Math.min(100000,equal):0);
   return plotLimits.find(n=>n>=needed)??100000;
 }
 function pickPoint(ratio,limit){
   const scale=limit<=100?10:1;
   return Math.round(Math.max(0,Math.min(1,ratio))*limit*scale)/scale;
 }
 // Only search a monotone stat interval, and verify the first integer that reaches the goal.
 function needed(value,target,max=1000000){
   const now=value(0);
   if(!Number.isFinite(now)||!Number.isFinite(target)||target<=0)return null;
   if(now>=target)return 0;
   let lo=0,hi=1;
   while(hi<max&&value(hi)<target){lo=hi;hi=Math.min(max,hi*2)}
   if(!(value(hi)>=target))return null;
   while(hi-lo>1){
     const mid=Math.floor((lo+hi)/2);
     if(value(mid)>=target)hi=mid;else lo=mid;
   }
   return hi;
 }
 // Enumerate compatible subsets for a small user-priced shortlist. Each subset
 // is projected from its own panel, so multiplying percentage pools is preserved.
 function portfolios(offers,budget,score){
   const rows=offers.filter(x=>Number.isFinite(x.cost)&&x.cost>0).slice(0,12);
   let best={list:[],cost:0,score:score([])};
   function visit(i,list,cost){
     for(let j=i;j<rows.length;j++){
       const row=rows[j],spent=cost+row.cost;
       if(spent>budget)continue;
       const next=list.concat(row),value=score(next);
       if(value>best.score||value===best.score&&spent<best.cost)best={list:next,cost:spent,score:value};
       visit(j+1,next,spent);
     }
   }
   visit(0,[],0);
   const order=[],rest=best.list.slice();
   while(rest.length){
     const prior=score(order);
     rest.sort((a,b)=>(score(order.concat(b))-prior)/b.cost-(score(order.concat(a))-prior)/a.cost);
     order.push(rest.shift());
   }
   return {...best,order};
 }
 function mount({api,projection,catalog,lab,apply,capture,save,gear}){
   const g=window.HansGuide,{el,btn,select}=g,app=window.HansApp;
   const data=catalog.cards,rules=catalog.combat;
   const byId=new Map(data.cards.map(c=>[c.id,c]));
   const wrap=document.createElement('div');wrap.className='hg hs';lab.after(wrap);
   const fields=new Map(),panels=new Map();
   function panel(id,title){
     const p=el(wrap,'details');panels.set(id,p);el(p,'summary',title);
     return p;
   }
   const line=p=>el(p,'div',null,'hg-row');
   const note=(p,t)=>el(p,'p',t,'hg-note');
   function control(p,key,title,values,initial){
     const label=el(p,'label',title);
     const n=Array.isArray(values)?select(label,title,values):el(label,'input');
     if(!Array.isArray(values)){
       n.type='number';n.inputMode='decimal';n.min=0;n.max=values;n.step='any';n.setAttribute('aria-label',title);
     }
     if(initial!==undefined)n.value=initial;
     fields.set(key,n);return n;
   }
   const report=(p,key,value,cls)=>{
     const item=el(p,'div',null,'hs-pair');el(item,'span',key);el(item,'strong',value,cls);return item;
   };
   function meter(p,title,n,maximum,label,tone){
     const row=el(p,'div',null,'hs-metric');
     report(row,title,label);
     const rail=el(row,'div',null,'hs-rail');
     el(rail,'div',null,tone).style.width=(maximum>0?Math.min(100,Math.max(0,100*n/maximum)):0)+'%';
   }
   function valid(p){return [...p.querySelectorAll('input[type=number]')].every(n=>n.disabled||n.closest('.hs-compare')||n.value!==''&&n.validity.valid)}
   const battle=panel('combat','實戰模擬 · 卡片觸發與傷害占比');
   if(api.dungeonsOnly)battle.open=true;
   const live=document.querySelector('#calculator .hp-live-output');
   const total=live?el(live.parentElement,'div',null,'hs-total'):null;
   const intro=note(battle,'依照技能、目標與目前插卡試算。');
   const config=line(battle);
   const duration=control(config,'duration','戰鬥時間',[[30,'30 秒'],[60,'60 秒'],[180,'180 秒']],60);
   const between=control(config,'gap','其他多段技能間隔 ms',5000,0);
   const delay=control(config,'delay','其他技能首擊延遲 ms',5000,0);
   const extra=line(battle);
   const dot=control(extra,'dot','卡片外持續傷害 %',100000,0);
   const hp=control(extra,'hp','額外最大 HP 加成 %',100000,0);
   const flee=control(extra,'flee','裝備詞綴閃避 %',100000,0);
   const burnCrit=control(extra,'burnCrit','縱火魔',[[0,'未啟用'],[1,'啟用燃燒爆擊']]);
   const rodBox=el(battle,'div',null,'hs-rod');
   const rodLine=line(rodBox);
   const rodMode=control(rodLine,'rod','法杖普攻',[['auto','依主手自動判斷'],['panel','假設持杖 · 依面板'],['fixed','自訂每發實傷'],['off','不計普攻']]);
   const rodFirst=control(rodLine,'rodFirst','首次命中 ms',30000,500);
   const rodDamage=control(rodLine,'rodDamage','每發實傷（已含增傷）',1e24,100);
   const rodInterval=control(rodLine,'rodInterval','間隔 ms（0 依急速）',180000,0);
   const rodDouble=control(rodLine,'rodDouble','法杖雙重',[['role','依角色雙重'],['single','固定每次一發']]);
   const rodNote=note(rodBox,'');
   const plotControls=document.createElement('div');
   plotControls.className='hs-plot-controls';
   const plotMode=control(plotControls,'hpMode','比較方式',[['same','等量比較'],['pin','固定全域傷害']]);
   const step=control(plotControls,'hpStep','比較加成（百分點）',100000,10);
   const target=control(plotControls,'hpTarget','全域傷害（百分點）',100000,10);
   const scale=control(plotControls,'hpRange','拖曳範圍',plotLimits.map(n=>[n,'0 – '+num(n)]));
   function showField(n,show){
     n.parentElement.hidden=n.disabled=!show;
   }
   const rodJobs=new Map();
   function staffState(s){
     const weapon=s.item.setup?.weapon,held=gear.weaponType(weapon)==='法杖';
     const job=s.link.jobId;
     if(!rodJobs.has(job))rodJobs.set(job,gear.options('武器',job).some(w=>gear.weaponType(w)==='法杖'));
     const eligible=held||!weapon&&rodJobs.get(job);
     if(!eligible)return {hidden:true};
     if(rodMode.value==='off')return {hint:'僅計所選技能和卡片觸發，保留裝備屬性。'};
     if(!held&&rodMode.value==='auto')return {hint:'尚未裝備法杖。可選「假設持杖」使用目前面板，或填入每發實傷。'};
     const t=window.HansTalents.profile(s.link.jobId,HansProjection.rod);
     if(t.infused)return {hint:'元素附魔已取代普通魔法彈，附魔攻擊待確認，未列入。'};
     const shot=HansProjection.staffAttack(s,t,HansModel,HansRaid,api.elements);
     if(!shot)return {hint:'法杖的目標倍率或面板待確認，未列入。'};
     const fixed=rodMode.value==='fixed';
     const staff={...shot,first:+rodFirst.value};
     if(fixed){
       staff.damage=+rodDamage.value;staff.crit=0;
       if(+rodInterval.value>0)staff.interval=+rodInterval.value;
       if(rodDouble.value==='single')staff.repeat=0;
     }
     return {staff,fixed,held};
   }
   function syncStaff(s){
     const state=s?.long?staffState(s):{hidden:true},a=state.staff;
     rodBox.hidden=!!state.hidden;
     showField(rodFirst,!!a);
     for(const field of [rodDamage,rodInterval,rodDouble])showField(field,!!state.fixed);
     rodNote.textContent=!a?state.hint||'':
       (state.held?s.item.setup.weapon.name:'未裝主手，假設持法杖')+' · '+
       (state.fixed?'固定實傷，不另擲爆擊或套增傷':'一般 '+num(a.damage)+' / 爆擊 '+num(a.critical))+
       ' · 間隔 '+num(a.interval,2)+' ms · 雙重 '+num(a.repeat*100)+'%。首擊時間含飛行，請按距離調整。';
   }
   const trigger=btn(config,'重新模擬',renderBattle);
   const outcome=el(battle,'div');outcome.setAttribute('aria-live','polite');
   const modeOf=s=>s.mode||api.battle(s.boss).id;
   function scenario(s){
     return HansBattle.inputs(s,rules,modeOf(s),{dot:+dot.value,hp:+hp.value,flee:+flee.value,mark:s.item.t.mark||0,staff:staffState(s).staff,
       gearHP:HansBattle.equipmentHP(s.item.setup,HansDefense,catalog.gear.frontier,modeOf(s)),
       burnCrit:burnCrit.value==='1',seconds:+duration.value,interval:+between.value,delay:+delay.value,...HansBattle.timing(s.item.s.id)});
   }
   const labels={direct:'技能直擊',staff:'法杖普攻',burn:'已結算燃燒',pillar:'地獄火柱',stomp:'冰原踐踏',pharaoh:'法老詛咒',gemini:'雙子殘影'};
   function staffReport(p,x){
     const raw=HansBattle.simulate({...p,staff:null},rules,HansModel);
     if(!raw)return;
     const box=el(outcome,'div',null,'hs-insight');
     const delta=x.dps-raw.dps;
     report(box,'計入法杖後的總 DPS',signed(delta)+(raw.dps>0?'（'+pct(x.dps,raw.dps)+'）':''),delta<0?'hg-down':'hg-up');
     note(box,'法杖命中 '+num(x.events.staffHits)+' 次，含雙重追加 '+num(x.events.staffRepeats)+' 發。比較時只切換普攻，裝備和技能維持相同。');
     const row=(label,a,b)=>report(box,label,(Number.isFinite(a)?num(a):'—')+' → '+(Number.isFinite(b)?num(b):'—'));
     if(p.stomp>=0){
       row('踐踏次數',raw.events.stomps,x.events.stomps);
       row('平均每踩傷害',raw.sources.stomp/raw.events.stomps,x.sources.stomp/x.events.stomps);
       row('猛瑪 DPS',raw.sources.stomp/x.seconds,x.sources.stomp/x.seconds);
     }
     row('總 DPS',raw.dps,x.dps);
   }
   let settlePlot;
   function balanceReport(s,p,x){
     const box=el(outcome,'div',null,'hs-insight hs-compare');
     el(box,'strong','目前配裝 · 最大 HP 與全域傷害');
     el(box,'a','看改⁵猛瑪的讚頌左右線 HP 曲線 →','hs-branch-link').href='./myths.html#myths/mammoth';
     const share=HansBattle.hpTradeoff(p,x)?.share;
     note(box,'目前最大 HP 加成 '+signed(p.hp)+'% · 踐踏占總傷 '+num(100*(share||0),2)+'%。');
     if(!share){note(box,'這段時間內沒有踐踏傷害，提高 HP 暫時沒有輸出收益。');return}
     box.append(plotControls);
     const legend=el(box,'div',null,'hs-legend');
     function series(kind,title){
       const cell=el(legend,'div',null,kind);
       const name=el(cell,'span',title);
       const value=el(cell,'b'),gain=el(cell,'small');
       return (amount,dps)=>{
         name.textContent=title+' +'+num(amount,2);
         value.textContent=num(dps)+' DPS';
         gain.textContent=pct(dps,x.dps);
       };
     }
     const hpValue=series('hs-maxhp','最大 HP'),dmgValue=series('hs-dmg','全域傷害');
     const plot=el(box,'div',null,'hs-plot');
     plot.setAttribute('aria-hidden','true');
     const ymax=el(plot,'span',null,'hs-ymax'),ymid=el(plot,'span',null,'hs-ymid');
     el(plot,'span','0%','hs-yzero');
     const graph=document.createElementNS('http://www.w3.org/2000/svg','svg');
     plot.append(graph);
     function segment(cls){
       const path=document.createElementNS(graph.namespaceURI,'line');
       path.setAttribute('class',cls);graph.append(path);
       return (start,y1,y2,end=100)=>{
         path.setAttribute('x1',start+'%');path.setAttribute('x2',end+'%');
         path.setAttribute('y1',y1+'%');path.setAttribute('y2',y2+'%');
       };
     }
     const drawFlat=p.hp<0?segment('hs-maxhp'):null;
     const drawHp=segment('hs-maxhp'),drawDmg=segment('hs-dmg');
     const crossing=el(plot,'i',null,'hs-cross');
     const cursor=el(plot,'div',null,'hs-cursor');
     const hpDot=el(cursor,'i',null,'hs-maxhp'),dmgDot=el(cursor,'i',null,'hs-dmg');
     const slider=el(box,'input',null,'hs-range');
     slider.type='range';slider.min=0;slider.step='any';
     const axis=el(box,'div',null,'hs-xaxis');
     el(axis,'span','0');
     const xLabel=el(axis,'span'),xMax=el(axis,'span');
     const verdict=el(box,'div',null,'hs-verdict'),summary=note(box,'');
     const snap=btn(box,'移到平衡點',()=>{
       if(!(equal>0&&equal<=+step.max))return;
       if(!pinned()){target.value=step.value;plotMode.value='pin'}
       choose(+equal.toFixed(2));
     });
     const hint=note(box,'');
     const error=note(box,'');
     // The general damage pool is additive, but custom staff damage is fixed.
     // Sample the actual loadout at the far end rather than scaling all hits.
     let limit,edge,anchor,top,equal;
     const globalDps=amount=>{
       if(!amount)return x.dps;
       const next=forecast(s,{delta:{general:amount}});
       return next&&HansBattle.simulate(scenario(next),rules,HansModel)?.dps;
     };
     const gain=dps=>100*(dps/x.dps-1);
     const y=dps=>100-Math.max(0,Math.min(100,100*gain(dps)/top));
     const pinned=()=>plotMode.value==='pin';
     function draw(fast){
       clearTimeout(settlePlot);
       const pin=pinned(),amount=+step.value,other=pin?+target.value:amount;
       showField(target,pin);
       const label=pin?'最大 HP（百分點）':'比較加成（百分點）';
       step.parentNode.firstChild.data=label;step.setAttribute('aria-label',label);
       slider.setAttribute('aria-label','拖曳調整'+label);
       if([step,target].some(n=>!n.disabled&&(!n.value||!n.validity.valid))){
         error.textContent='請輸入 0 到 100,000 的加成。圖表保留上次有效數值。';return;
       }
       error.textContent='';
       const fixed=pin?(anchor?.amount===other?anchor.dps:globalDps(other)):null;
       if(pin)anchor={amount:other,dps:fixed};
       const match=pin?HansBattle.hpToMatch(p,x,fixed):null;
       const max=plotLimit(+scale.value,amount,match);
       scale.value=max;
       if(max!==limit||pin!==box.classList.contains('hs-pinned')){
         limit=max;edge=pin?null:globalDps(max);
         box.classList.toggle('hs-pinned',pin);
       }
       const ceiling=pin?fixed:edge;
       const high=HansBattle.hpTradeoff(p,x,max).dps;
       if(!Number.isFinite(ceiling)){error.textContent='加成後的傷害待確認。';return}
       const estimate=HansBattle.hpTradeoff(p,x,amount);
       // Keep the live DOM and the pointer capture intact. At rest both
       // readouts are re-simulated with the same trials and integer procs.
       const a=fast?estimate.dps:amount?HansBattle.simulate({...p,hp:p.hp+amount},rules,HansModel)?.dps:x.dps;
       const b=pin?fixed:fast?x.dps+(edge-x.dps)*amount/max:globalDps(other);
       if(!Number.isFinite(a+b)){error.textContent='加成後的傷害待確認。';return}
       hpValue(amount,a);dmgValue(other,b);
       const peak=Math.max(.02,gain(high),gain(ceiling));
       const tick=10**Math.floor(Math.log10(peak));
       top=Math.ceil(peak*1.05/tick)*tick;
       ymax.textContent='+'+num(top,2)+'%';ymid.textContent='+'+num(top/2,2)+'%';
       const floor=100*Math.min(1,Math.max(0,-p.hp/max));
       if(drawFlat)drawFlat(0,100,100,floor);
       drawHp(floor,100,y(high));
       drawDmg(0,pin?y(fixed):100,y(ceiling));
       cursor.style.left=100*amount/max+'%';
       hpDot.style.top=y(a)+'%';dmgDot.style.top=y(b)+'%';
       slider.max=max;slider.value=amount;
       slider.setAttribute('aria-valuetext',num(amount,2)+' 個百分點');
       xLabel.textContent=pin?'拖曳調整最大 HP（百分點）':'拖曳調整兩項加成（百分點）';
       xMax.textContent=num(max,0);
       equal=pin?match:HansBattle.hpToMatch(p,x,b);
       const visible=equal>0&&equal<=max;
       crossing.hidden=!pin||!visible;
       if(!crossing.hidden){crossing.style.left=100*equal/max+'%';crossing.style.top=y(fixed)+'%'}
       snap.hidden=!(equal>0&&equal<=+step.max);
       snap.textContent=pin?'移到平衡點':'固定全域傷害，查看平衡點';
       const diff=Math.abs(a-b);
       const same=diff<.005||pin&&equal>0&&Math.abs(amount-equal)<.0051;
       verdict.textContent=(fast?'預估 · ':'')+(same?'兩者輸出相近':(a>b?'最大 HP':'全域傷害')+'方案多 '+num(diff,2)+' DPS');
       summary.textContent='踐踏傷害約 '+signed(estimate.stompPct)+'%。'+(equal>0?
         '全域傷害 +'+num(other,2)+' 個百分點 ≈ 最大 HP +'+num(equal,2)+' 個百分點。':'');
       hint.textContent=pin?'金色虛線固定全域傷害。沿綠線拖曳，交點代表兩者的總 DPS 相同。':'兩種方案各加相同百分點。縱軸為總 DPS 增幅，未計生存收益。';
       if(fast)settlePlot=setTimeout(()=>draw(false),130);
     }
     function choose(value){
       step.value=value;
       step.dispatchEvent(new Event('input',{bubbles:true}));
     }
     box.oninput=e=>{
       e.stopPropagation();
       if(e.target===slider)step.value=pickPoint(+slider.value/limit,limit);
       if(e.target===scale&&+step.value>+scale.value)step.value=scale.value;
       if(e.target===plotMode&&pinned())target.value=step.value||0;
       draw(true);
     };
     slider.onchange=()=>draw(false);
     slider.onkeydown=e=>{
       const direction={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];
       if(!direction)return;
       e.preventDefault();
       choose(+Math.max(0,Math.min(limit,+step.value+direction*(e.shiftKey?.1:1))).toFixed(2));
     };
     function drag(e){
       const rect=plot.getBoundingClientRect();
       if(rect.width)choose(pickPoint((e.clientX-rect.left)/rect.width,limit));
     }
     // Delay touch selection so a vertical scroll does not change the build.
     let touchStart=null;
     plot.onpointerdown=e=>{
       if(!e.isPrimary||e.button!==0||!limit)return;
       plot.setPointerCapture(e.pointerId);
       touchStart=e.pointerType==='touch'?e.clientX:null;
       if(touchStart==null)drag(e);
     };
     plot.onpointermove=e=>{
       if(!plot.hasPointerCapture(e.pointerId)||touchStart!=null&&Math.abs(e.clientX-touchStart)<5)return;
       touchStart=null;drag(e);
     };
     plot.onpointerup=e=>{
       if(!plot.hasPointerCapture(e.pointerId))return;
       if(touchStart!=null)drag(e);
       plot.releasePointerCapture(e.pointerId);draw(false);
     };
     draw(false);
   }
   function renderBattle(){
     clearTimeout(settlePlot);
     if(total)total.textContent='';
     const s=projection.current();
     outcome.replaceChildren();
     if(!s?.long){note(outcome,'請先學習技能並確認輸出目標。若此招尚無傷害模型，實戰數字待確認。');return}
     if(!valid(battle)){note(outcome,'請檢查數字範圍，沒有額外加成時填 0。');return}
     const p=scenario(s);
     const x=HansBattle.simulate(p,rules,HansModel);
     if(!x){note(outcome,'這組段數或循環超出可模擬範圍，結果待確認。');return}
     if(total){
       const sources=x.damage-(x.sources.direct+x.sources.staff);
       total.textContent=num(x.seconds)+' 秒 · '+num(x.dps)+' DPS'+(sources>0?' · 卡片 '+num(100*sources/x.damage)+'%':' · 直擊');
     }
     const head=el(outcome,'div',null,'hs-head');
     for(const [k,v] of [['期間平均 DPS',x.dps],['期間總傷害',x.damage],['有效命中',x.events.hits+x.events.staffHits]]){
       const box=el(head,'div');el(box,'small',k);el(box,'b',num(v));
     }
     for(const [k,name] of Object.entries(labels)){
       if(!x.sources[k]&&k!=='direct'&&!(k==='pharaoh'&&p.pharaoh>=0||k==='gemini'&&p.gemini>=0||k==='stomp'&&p.stomp>=0||k==='burn'&&(p.ifrit>=0||p.sealed>=0)||k==='pillar'&&p.sealed>=0))continue;
       meter(outcome,name,x.sources[k],x.damage,num(x.sources[k])+' · '+num(x.damage>0?100*x.sources[k]/x.damage:0)+'%','hs-'+k);
     }
     const ev=x.events;
     note(outcome,'技能施放 '+num(ev.casts)+' 次 · 技能雙重 '+num(ev.repeat)+' 輪 · 直擊爆擊 '+num(ev.crits+ev.staffCrits)+' 下 · 火柱 '+num(ev.pillars)+' 次 · 踐踏 '+num(ev.stomps)+' 次');
     if(p.staff)staffReport(p,x);
     if(p.stomp>=0)balanceReport(s,p,x);
     if(p.pharaoh>=0)note(outcome,(p.pharaohHero?'英雄・':'')+'法老王 · '+rules.tiers[p.pharaoh]+' · 詛咒引爆 '+num(ev.explosions)+' 次。單一目標 5 層引爆，僅計王本身受到的傷害。');
     if(p.gemini>=0)note(outcome,(p.geminiHero?'英雄・':'')+'雙子星 · '+rules.tiers[p.gemini]+' · 啟動 '+num(ev.shadows)+' 次，複製 '+num(ev.copies)+' 下。閃避加成 '+num(p.flee)+'%，只計命中觸發，不假設成功閃避或套裝超頻。');
     if(x.trials>1)note(outcome,'固定亂數取樣 '+x.trials+' 場。單場總傷害第 10 至 90 百分位約 '+num(x.low)+' 至 '+num(x.high)+'。');
     const branches=window.HansTalents.alternatives(s.link.jobId,s.item.s);
     if(branches.length>1){
       const comparison=el(outcome,'details');
       el(comparison,'summary','比較左右分支 · 含目前卡片觸發');
       comparison.ontoggle=()=>{
         if(!comparison.open||comparison.childElementCount>1)return;
         const rows=[];
         for(const {t,path,label,points} of branches){
           const other=forecast(s,{talent:t});
           const x=other&&HansBattle.simulate(scenario(other),rules,HansModel);
           if(!x)continue;
           const side=path.endsWith('.a')?'左線':path.endsWith('.b')?'右線':'分支';
           const title=side+'「'+label+'」';
           rows.push({title,side,x});report(comparison,title+' · '+points+' 點',num(x.dps)+' DPS');
           note(comparison,'技能直擊 '+num(x.sources.direct)+(p.staff?' · 法杖 '+num(x.sources.staff):'')+' · 燃燒與火柱 '+num(x.sources.burn+x.sources.pillar)+
             ' · 踐踏 '+num(x.sources.stomp)+'（'+num(x.events.stomps)+' 次） · 法老 '+num(x.sources.pharaoh)+' · 雙子 '+num(x.sources.gemini));
         }
         rows.sort((a,b)=>b.x.dps-a.x.dps);
         if(rows.length<2)note(comparison,'可用分支不足，效果待確認。');
         else{
           const [a,b]=rows;
           note(comparison,a.x.dps===b.x.dps?'這組條件下輸出相同。':'這組條件優先選 '+a.title+'，期間 DPS '+pct(a.x.dps,b.x.dps)+'。');
           if(p.stomp>=0&&a.x.dps>b.x.dps){
             const hp=HansBattle.hpToMatch(p,b.x,a.x.dps);
             if(hp>0)note(comparison,'固定'+a.side+'，只提高'+b.side+'的最大 HP，總加成約需達到 '+signed(p.hp+hp)+'% 才能追平總 DPS。換卡若影響其他屬性，請重新試算。');
           }
         }
         note(comparison,'兩線沿用目前角色雙重及其餘配裝，各自假設專屬分支點滿。請另確認前置限制，取樣結果接近時建議延長模擬。');
       };
     }
     if(p.ifrit>=0||p.sealed>=0){
       const tags=[p.ifrit>=0?'伊夫 '+rules.tiers[p.ifrit]:'',p.sealed>=0?'封印伊夫 '+rules.tiers[p.sealed]:'',p.ifrit>=0&&p.sealed>=0?'焰王已啟用':''].filter(Boolean);
       report(outcome,tags.join(' / '),'持續傷害 +'+num(p.dot,2)+'%');
       note(outcome,'結束時未燒完約 '+num(x.unpaid)+'，尚未併入火柱的爆擊基數約 '+num(x.unspent)+'，均未列入期間總傷。'+
         (p.burnCrit?'燃燒逐跳以角色爆擊期望計入。':'')+
         (p.sealed>=0&&!p.area?'技能不屬於範圍攻擊，無法觸發火柱。':'')+
         (p.mode==='worldBoss'?'世界王不計火柱累積及爆率連動。':''));
     }
     if(p.stomp>=0)note(outcome,'猛瑪 '+rules.tiers[p.stomp]+' · 最大 HP 加成 '+num(p.hp,2)+'%（含裝備與套裝 '+signed(p.gearHP)+'%）。只填未計入的額外百分比。每 8 次正傷害直擊觸發，跨輪保留計數。'+(p.mode!=='normal'?'本模式踐踏減半。':''));
     const chart=el(outcome,'details');el(chart,'summary','傷害時間軸 · 每格 '+num(x.seconds/12)+' 秒');
     const totals=x.bins.map(b=>Object.values(b).reduce((a,b)=>a+b,0)),max=Math.max(...totals);
     x.bins.forEach((bin,i)=>{
       const row=el(chart,'details');const title=el(row,'summary',num(i*x.seconds/12)+'–'+num((i+1)*x.seconds/12)+' 秒　'+num(totals[i]));
       const rail=el(title,'div',null,'hs-rail');
       for(const [key,label] of Object.entries(labels)){
         el(rail,'div',null,'hs-'+key).style.width=(max?100*bin[key]/max:0)+'%';
         report(row,label,num(bin[key]));
       }
     });
     const warnings=[];
     if(s.item.setup.plan.extras.length)warnings.push('檢查孔位。'+(s.item.setup.plan.strict?'超過容量的卡片已排除。':'目前為自由試配，可能無法實際穿戴。'));
     if(![p.ifrit,p.sealed,p.stomp,p.pharaoh,p.gemini].some(n=>n>=0))warnings.push('未插可模擬觸發的卡片，目前顯示直擊傷害。');
     if(p.duplicates.length)warnings.push(p.duplicates.join('、')+'同種效果只保留一份，常駐加成按實際張數計入。');
     if(s.match?.conditional||s.match?.pending)warnings.push('鍛造適用性待確認，沿用上方直擊設定。');
     if(s.match?.forgeBonus)warnings.push('直擊已計鍛造，卡片觸發依該次傷害推估，沒有再加一次鍛造。');
     if(p.pending.length)warnings.push('其他機制待確認或未計入，包括 '+p.pending.join('、')+'。保留可核對的常駐及已勾選條件。');
     if(p.mode!=='normal'||s.context.region)warnings.push('場次特有減傷、其他機制及無際特殊縮放待確認。');
     if(p.ifrit>=0||p.sealed>=0)warnings.push('燃燒依公開流程採 10 秒，每 0.5 秒一跳。伊夫卡面寫 3 秒，實際時長與續燒跳點待確認。');
     for(const warning of warnings)note(outcome,warning);
     note(outcome,'假設單一目標存活、全段命中、冷卻與詠唱結束後立即再放。'+
        (p.staff?'普通法杖每發一枚，與技能同毫秒命中時假設技能先結算。未計額外投射物。':'未計普攻。')+
        (p.skill==='adoramus'?'讚頌首擊約 0.35 秒，之後每 0.25 秒一道。'+(p.mark?'首擊後套用烙印，命中刷新 4 秒。':''):
        p.field?'法陣每秒一次，實際首尾跳點待確認。':HansBattle.timing(p.skill)?'首擊延遲 '+p.delay+' ms，段距 '+p.interval+' ms。':'無逐段時序時預設同時命中，可自行輸入延遲，時序待確認。')+
        '雙重追加假設延後 0.2 秒。未計齊爾擊殺退還、猛瑪餘震與其他獨立追擊。');
   }
   // Re-evaluate candidates without touching the shared stat controls or the skill tree.
   function forecast(s,{outfit,delta,level,offLevel,old,talent}={}){
     const {link,boss}=s;
     const context={...s.context,delta,talent};
     const opts={...s.opts};
     let matchInput=s.matchInput;
     if(outfit){
       const preview=api.outfit.preview(link.jobId,{...s.context,boss,mode:modeOf(s)},outfit,old?.cards);
       if(preview.parts.entries.some(e=>e.reason)||preview.plan.extras.length&&outfit.strict)return;
       context.preview=preview;
     }
     if(s.matchInput){
       const input=outfit?HansModel.withHands(s.matchInput,context.preview.parts):{...s.matchInput};
       if(level!==undefined)input.forgeLevel=level;
       if(offLevel!==undefined)input.offLevel=offLevel;
       if(old){
         input.legacy=!old.version.startsWith('0.33.');
         if(/^0\.2\d\./.test(old.version)){input.forge='';input.forgeLevel=0}
       }
       const hit=HansModel.elementHit(api.elements,s.item.s,input);
       if(!hit)return;
       matchInput=input;
       opts.affinity=hit.multiplier;
     }
     const item=api.calculate(link,boss,context);
     if(old){
       const {skill,job}=old;
       item.s={...item.s,value:skill[0],cd:skill[1],cast:skill[2],castKind:skill[3]};
       item.c={...item.c,normal:job[0],raid:job[1],factors:job[2]};
       item.result=HansModel.project(item.s,item.stat,item.t);
     }
     const long=HansProjection.predict(item,opts);
     if(!long)return;
     return {...s,item,opts,long,x:long,matchInput};
   }
   const smart=panel('smart','配裝推薦 · 組合、替代卡與換裝順序');
   const filters=line(smart);
   const goal=control(filters,'goal','目標',[['live','期間 DPS（含觸發）'],['burst','全中爆擊'],['hit','單段一般'],['crit','單段爆擊']]);
   const scope=control(filters,'owned','來源',[[0,'全部圖鑑'],[1,'只用已擁有']]);
   const strict=control(filters,'strict','孔位',[['follow','沿用試算'],['yes','符合實際孔位']]);
   const wanted=control(smart,'replace','缺卡找替代',[['','比較所有配置']]);
   function loadChoices(){
     if(wanted.options.length>1)return;
     const list=document.createDocumentFragment();
     for(const c of data.cards)list.append(new Option(c.name,c.id));
     wanted.append(list);
   }
   smart.ontoggle=()=>{if(smart.open)loadChoices()};
   const run=btn(smart,'搜尋推薦',recommend);
   const ranking=el(smart,'div');ranking.setAttribute('aria-live','polite');
   const itemNames=new Map(catalog.gear.items.map(x=>[x.id,x.name]));
   let generation=0;
   async function recommend(){
     const s=projection.current(),stamp=++generation;
     ranking.replaceChildren();
     if(!s?.long||!valid(battle)){note(ranking,'請先選定已學會的技能，並檢查實戰欄位。');return}
     const base=api.outfit.snapshot();
     base.cards.picks=base.cards.picks.filter(p=>p.copies);
     if(strict.value==='yes'){base.strict=true;base.maxSockets=false}
     const live=goal.value==='live',target=byId.get(+wanted.value);
     const allowed=(kind,id)=>scope.value==='0'||g.has(kind,id);
     const selected=base.cards.picks,ids=new Set(selected.map(v=>v.id));
     const marks=new Set([4430,4487,4462,4276,4148,4978,4354,4641]);
     const jobs=[],seen=new Set(),top=[];
     const slot=id=>byId.get(id)?.slot;
     const direct=s=>s.x[({burst:'criticalFull',hit:'normalHit',crit:'criticalHit'})[goal.value]]??s.long.dps;
     const evaluate=(o,trials=0)=>{
       const next=forecast(s,{outfit:o});
       if(!next)return;
       const value=live&&trials?HansBattle.simulate(scenario(next),rules,HansModel,trials)?.dps:direct(next);
       if(!Number.isFinite(value))return;
       return {value,free:next.item.setup.plan.extras.length,sets:next.item.setup.set.rows.filter(r=>r.active).map(r=>r.name)};
     };
     const prior=evaluate(base,live?96:0);
     if(!prior){note(ranking,'目前配裝不相容、孔位不足或循環待確認。請先檢查裝備與插卡。');return}
     function plus(o,id){
       const c=byId.get(id),labels=data.tiers[c.tier];
       const grade=g.grade(id);
       if(grade&&!labels.includes(grade))return false;
       HansLab.addCard(o,data,id,grade||labels[0]);return true;
     }
     const add=(category,title,edit,trigger=false)=>jobs.push({category,title,edit,trigger});
     for(const c of data.cards){
       if(ids.has(c.id)||!allowed('card',c.id)||target&&(c.slot!==target.slot||c.id===target.id))continue;
       const grade=g.grade(c.id)||data.tiers[c.tier][0];
       const name=c.name+' · '+grade;
       if(!target||!ids.has(target.id))add('加卡',name,o=>plus(o,c.id),marks.has(c.id));
       for(const p of selected){
         if(target&&target.id!==p.id||slot(p.id)!==c.slot)continue;
         add('換卡',byId.get(p.id).name+' → '+name,o=>{
           const old=o.cards.picks.find(x=>x.id===p.id&&x.copies);
           if(!old)return false;
           old.copies--;
           return plus(o,c.id);
         },marks.has(c.id));
       }
     }
     if(!target){
       // Fill one compatible item per set group. Never move a two-hander or
       // overwrite a chosen set piece to fabricate an additional threshold.
       const available=new Map();
       for(const slot of gear.slots)for(const item of gear.options(slot,s.link.jobId,base.gear)){
         if(!allowed('gear',item.id))continue;
         if(!available.has(item.id))available.set(item.id,[]);
         available.get(item.id).push({slot,item});
       }
       for(const set of gear.sets){
         const worn=base.gear.filter(e=>set.pieces.some(group=>group.includes(e.id))&&e.tier>=set.min&&(set.min!==11||e.tier===11));
         const used=new Set(worn.map(e=>e.slot));
         const missing=set.pieces.filter(group=>!worn.some(e=>group.includes(e.id)));
         const edits=[];
         for(const group of missing){
           const found=group.flatMap(id=>available.get(id)||[]).filter(e=>!used.has(e.slot));
           const pick=found.find(e=>!base.gear.some(x=>x.slot===e.slot))||found[0];
           if(!pick)continue;
           edits.push(pick);used.add(pick.slot);
           const count=set.pieces.length-missing.length+edits.length;
           if(!set.tiers.some(t=>t.pieces===count))continue;
           const plan=edits.slice();
           add('裝備套裝',set.name+' · '+count+' 件',o=>{
             for(const {item,slot} of plan)HansLab.equip(o,gear,s.link.jobId,item,{tier:set.min},slot);
             return true;
           });
         }
       }
       for(const set of data.sets){
         const missing=set.cards.filter(id=>!ids.has(id));
         if(!missing.length||!missing.every(id=>allowed('card',id)))continue;
         add('套裝',set.name+' · 補 '+missing.length+' 種',o=>{
           for(const id of missing){
             if(!plus(o,id))return false;
             if(!o.strict)continue;
             const preview=api.outfit.preview(s.link.jobId,{...s.context,boss:s.boss,mode:modeOf(s)},o);
             if(preview.plan.extras.length){
               const old=o.cards.picks.find(x=>x.copies&&slot(x.id)===slot(id)&&!set.cards.includes(x.id));
               if(!old)return false;
               old.copies--;
             }
           }
           return true;
         },set.cards.some(id=>marks.has(id)));
       }
       for(const where of gear.slots)for(const item of gear.options(where,s.link.jobId,base.gear)){
         if(!allowed('gear',item.id)||base.gear.some(x=>x.id===item.id&&x.slot===where))continue;
         add('換裝',where+' → '+item.name,o=>{HansLab.equip(o,gear,s.link.jobId,item,{},where);return true});
       }
     }
     const status=note(ranking,'準備比較…');
     run.disabled=true;
     function check(job,source=base,category=job.category){
       const o=clone(source);
       try{if(!job.edit(o))return}catch{return}
       o.cards.picks=o.cards.picks.filter(p=>p.copies);
       const key=JSON.stringify([o.gear.map(x=>[x.id,x.slot]),o.cards.picks.map(p=>[p.id,p.copies])]);
       if(seen.has(category+key))return;seen.add(category+key);
       const result=evaluate(o);
       if(result)top.push({...job,...result,category,o});
     }
     try{
       for(let i=0;i<jobs.length;i++){
         if(i%28===0){
           status.textContent='檢查職業、部位與套裝 '+i+' / '+jobs.length;
           await pause();if(stamp!==generation)return;
         }
         check(jobs[i]);
       }
       function best(list,n){
         return list.sort((a,b)=>b.value-a.value).slice(0,n);
       }
       const pool=[];
       for(const category of ['加卡','換卡','套裝','裝備套裝','換裝']){
         const entries=top.filter(x=>x.category===category);
         pool.push(...new Set([...best(entries,12),...best(entries.filter(x=>x.trigger),12)]));
       }
       async function score(list){
         if(!live)return;
         for(const [i,row] of list.entries()){
           if(i%3===0){
             status.textContent='複核觸發與期間傷害 '+i+' / '+list.length;
             await pause();if(stamp!==generation)return;
           }
           const sample=evaluate(row.o,96);row.value=sample?.value??-1;
         }
       }
       await score(pool);if(stamp!==generation)return;
       if(!target){
         const proposals=best(pool.filter(x=>x.category==='加卡'||x.category==='換卡'),5);
         const starters=['套裝','裝備套裝','換裝'].flatMap(k=>best(pool.filter(x=>x.category===k),3));
         const start=top.length;
         for(const first of starters)for(const second of proposals){
           check({...second,title:first.title+' ＋ '+second.title},first.o,'組合');
         }
         const combos=top.slice(start);
         await score(combos);if(stamp!==generation)return;
         pool.push(...combos);
       }
       const useful=pool.filter(r=>r.value>=0),winner=best(useful,1)[0];
       status.textContent=s.item.s.name+' · '+s.target+' · 目前 '+num(prior.value)+'。已檢查 '+jobs.length+' 種單項候選。'+
         (live?'依直擊與觸發卡分組初選，再用 '+duration.value+' 秒實戰情境複核 '+useful.length+' 組。':'沿用目前目標，爆發以一輪全段爆擊比較。')+
         ' 只列候選中的前段結果，未窮舉所有組合。';
       if(target)note(ranking,'找「'+target.name+'」的同部位替代卡。若已裝備，先換下一張再比。');
       if(!winner){note(ranking,'查無可用配置。請確認已登記的收藏、實際孔位與職業。');return}
       el(ranking,'strong',winner.value>prior.value?'優先比較 '+winner.title+' · '+pct(winner.value,prior.value):'這批候選沒有提升，建議保留原配裝。','hg-up');
       note(ranking,'換裝以基礎未強化品比較，裝備套裝採最低適用階級。武器沿用目前鍛造條件。已擁有限制只套用至新增項目。超過所選孔數的方案已排除。');
       for(const category of ['換卡','套裝','裝備套裝','組合','加卡','換裝']){
         const list=best(useful.filter(x=>x.category===category),3);
         if(!list.length)continue;
         el(ranking,'h3',category==='換卡'?'同部位替換候選':category+'候選');
         for(const r of list){
           const row=el(ranking,'div',null,'hg-item'),text=el(row,'div');
           el(text,'b',r.title);el(text,'small',num(r.value)+' · '+pct(r.value,prior.value)+(r.free?' · 缺孔，僅供試配':'')+(r.sets.length?' · '+r.sets.join('、'):''));
           const diff=el(text,'details');el(diff,'summary','查看配裝');
           note(diff,r.o.gear.map(x=>itemNames.get(x.id)+' '+(x.tier===12?'T10・無際':x.tier===11?'T10・第五章':'T'+x.tier)).join('、')||'未穿裝備');
           note(diff,r.o.cards.picks.map(x=>byId.get(x.id).name+' '+x.grade+' ×'+x.copies).join('、')||'未裝卡片');
           btn(row,'試用',()=>{
             const b=capture();b.calculator.outfit=r.o;
             apply(b,'已試用「'+r.title+'」，可在方案區復原。');
           });
         }
       }
     }finally{if(stamp===generation)run.disabled=false}
   }
   const invest=panel('invest','投資順序 · 預算、目標傷害與溢出曲線');
   const money=line(invest);
   const budget=control(money,'money','總預算',1e12,0);
   const aim=control(money,'aim','目標傷害',1e30,0);
   const focus=control(money,'focus','指標',[['dps','直擊 DPS'],['normalHit','單段一般'],['criticalHit','單段爆擊'],['criticalFull','全中爆擊']]);
   const choices=[['atk',100,'物攻'],['matk',100,'魔攻'],['general',10,'全域傷害'],['crit',5,'爆率'],['critical',10,'爆傷'],['repeat',5,'雙重'],['castHaste',5,'詠唱加速'],['haste',5,'急速'],['forge',1,'主手鍛造'],['offForge',1,'副手鍛造']];
   note(invest,'每種升級最多選一次。請填入相同單位的成本，0 表示不比較。鍛造填下一級成功所需的預期總成本。此區比較職業技能本身，未加獨立追擊。');
   const prices=el(invest,'div',null,'hs-prices');
   const offers=choices.map(([key,n,label])=>{
     const title=label+' +'+n+(['atk','matk','forge','offForge'].includes(key)?'':'%');
     const input=control(prices,'price-'+key,title,1e12,0);
     return {key,n,title,input};
   });
   const forgeNote=note(invest,'');
   const useFee=btn(invest,'帶入鍛造預期點數',()=>{
     const s=projection.current();
     for(const [key,n] of [['forge',s?.next],['offForge',s?.nextOff]]){
       const price=api.elements.forge.levels[n];
       if(price?.rate)offers.find(x=>x.key===key).input.value=Number((price.kafra*100/price.rate).toFixed(2));
     }
     advice.replaceChildren();
   });
   const calc=btn(invest,'分析投資',analyse);
   const advice=el(invest,'div');
   function analyse(){
     advice.replaceChildren();
     const s=projection.current();if(!s?.long||!valid(invest)){note(advice,'請確認技能、預算與面板。');return}
     const value=x=>x?.long?.[focus.value];
     const start=value(s);
     const score=list=>{
       const delta={},opts={delta};
       for(const {key,n} of list)if(key==='forge')opts.level=s.next;else if(key==='offForge')opts.offLevel=s.nextOff;else delta[key]=n;
       return value(forecast(s,opts));
     };
     const items=offers.filter(r=>r.key==='forge'?s.next:r.key==='offForge'?s.nextOff:true).map(r=>({...r,cost:+r.input.value}));
     const best=portfolios(items,+budget.value,score);
     report(advice,'目前 '+focus.selectedOptions[0].textContent,num(start));
     if(best.list.length){
       report(advice,'建議順序',best.order.map(x=>x.title).join(' → '),'hg-up');
       report(advice,'預估合計成本 '+num(best.cost),num(best.score)+' · '+pct(best.score,start));
       note(advice,'以預算內整組重算後的最高輸出選案，再按每一步的邊際效益排序。');
     }else note(advice,'預算內沒有可提升的已定價項目。');
     const priced=items.filter(x=>x.cost>0).map(x=>({...x,after:score([x])})).sort((a,b)=>(b.after-start)/b.cost-(a.after-start)/a.cost);
     for(const i of priced)report(advice,i.title+' · '+pct(i.after,start),'每百成本 '+signed(100*(i.after-start)/i.cost));
     if(priced.length&&valid(battle)){
       const baseline=HansBattle.simulate(scenario(s),rules,HansModel,96)?.dps;
       const rows=[];
       for(const {key,n,title,cost} of priced){
         const next=forecast(s,key==='forge'?{level:s.next}:key==='offForge'?{offLevel:s.nextOff}:{delta:{[key]:n}});
         if(!next)continue;
         const dps=HansBattle.simulate(scenario(next),rules,HansModel,96)?.dps;
         if(dps>baseline)rows.push({title,cost,dps,gain:(dps-baseline)/cost});
       }
       rows.sort((a,b)=>b.gain-a.gain);
       const pick=rows.find(r=>r.cost<=+budget.value);
       el(advice,'h3','含卡片觸發 · 單項投資');
       note(advice,'沿用 '+duration.value+' 秒戰鬥設定，分別比較一次升級。上方整組預算以所選直擊指標為準。');
       if(pick)report(advice,'預算內每點成本效果最佳',pick.title+' · '+pct(pick.dps,baseline),'hg-up');
       else note(advice,baseline==null?'此情境的戰鬥結果待確認。':'預算內沒有提升期間 DPS 的單項。');
       for(const row of rows.slice(0,3))report(advice,row.title+' · '+num(row.dps)+' DPS','每百成本 '+signed(row.gain*100)+' DPS');
     }
     if(+aim.value>0){
       el(advice,'h3','達標還缺多少？');
       if(start>=+aim.value)note(advice,'目前已達標。');
       else for(const [key,,label] of choices.slice(0,3)){
         const n=needed(i=>score([{key,n:i}]),+aim.value);
         report(advice,'只提高'+label,n==null?'不適用或超出範圍，待確認':'+'+num(n)+(key==='general'?'%':''));
       }
       note(advice,'分別反推最少整數增量，其他條件不變。未檢查裝備是否能提供此數值。');
     }
     el(advice,'h3','溢出與門檻');
     note(advice,s.item.stat.ov?'套用目前填入的溢出係數與上限，伺服器設定待確認。':'只計爆率溢出，雙重、詠唱與穿透的額外溢出未開啟。');
     for(const [key,label] of [['crit','爆率'],['repeat','雙重'],['pierce','穿透'],['castHaste','詠唱加速']]){
       const values=[0,5,10,15,20,25,30,40,50].map(n=>({n,y:score([{key,n}])}));
       const top=Math.max(...values.map(x=>x.y));
       const d=el(advice,'details');el(d,'summary',label+'　+10% 時 '+pct(values[2].y,start)+' · +50% 時 '+pct(top,start));
       for(const {n,y} of values)meter(d,label+' +'+n+'%',y,top,num(y)+' · '+pct(y,start),'hs-direct');
     }
   }
   const history=panel('history','改版前後 · 同配裝傷害對照');
   const historical=control(history,'historical','起始快照',[['','前一次核對']]);
   const compare=btn(history,'比較改版影響',compareEdition),changed=el(history,'div');
   let versions,restoreEdition;
   async function loadEditions(){
     const info=await g.editions();
     if(versions)return;
     if(info.versions.at(-1).version!==api.version)throw Error('版本不同');
     versions=info.versions;
     historical.replaceChildren();
     for(const v of versions.slice(0,-1).reverse())historical.add(new Option(v.label,v.hash));
     if(versions.slice(0,-1).some(x=>x.hash===restoreEdition))historical.value=restoreEdition;
   }
   history.ontoggle=()=>{
     if(history.open)loadEditions().catch(()=>note(changed,'快照待確認，請檢查連線或更新離線版本。'));
   };
   async function compareEdition(){
     changed.replaceChildren();compare.disabled=true;
     try{
       await loadEditions();
       const s=projection.current();
       if(!s?.long||!valid(battle))return note(changed,'請先選定已學習的技能，並確認實戰模擬條件。');
       const i=versions.findIndex(v=>v.hash===historical.value),v=versions[i];
       const skill=v.skills[s.item.s.id],job=v.jobs[s.item.c.id],current=s.item.s;
       if(!job||!skill||!Number.isFinite(skill[0])||skill[4]!==current.stat||skill[5]!==current.area||
          skill[6]!==current.model||skill[7]!==current.job)throw Error();
       const cards=new Map();
       for(const ver of versions.slice(i+1).reverse())for(const [id,row] of ver.reverse)cards.set(id,row);
       const outfit=api.outfit.snapshot(),prev=forecast(s,{outfit,old:{skill,job,cards,version:v.version}});
       if(!prev)throw Error();
       el(changed,'h3',v.label+' → '+versions.at(-1).label+' · '+s.item.s.name);
       for(const [k,title] of [['normalHit','單段一般'],['criticalFull','全中爆擊'],['dps','直擊 DPS']]){
         const a=prev.long[k],b=s.long[k];report(changed,title,num(a)+' → '+num(b)+' · '+pct(b,a));
       }
       if(v.fire){
         const a=HansBattle.simulate(scenario(prev),{...rules,...v.fire},HansModel);
         const b=HansBattle.simulate(scenario(s),rules,HansModel);
         if(a&&b)for(const [title,aa,bb] of [['期間 DPS',a.dps,b.dps],['燃燒與火柱',a.sources.burn+a.sources.pillar,b.sources.burn+b.sources.pillar]]){
           report(changed,title,num(aa)+' → '+num(bb)+(aa>0?' · '+pct(bb,aa):''));
         }
       }else note(changed,'舊版卡片觸發待確認。');
       note(changed,'比較技能、職業、卡片及焰王係數。V0.31.x 僅無際篇章的隨武器攻擊計主手基礎鍛造，V0.29.x 以前不加算鍛造。其餘沿用現行天賦、配裝與目標，舊版完整實戰待確認。');
     }catch{note(changed,'舊版技能、卡片等級或相容性待確認。請檢查快照版本與配裝。')}
     finally{compare.disabled=false}
   }
   let timer;
   function invalidate(){
     generation++;run.disabled=false;ranking.replaceChildren();advice.replaceChildren();changed.replaceChildren();
     const s=projection.current();
     syncStaff(s);
     intro.textContent=s?s.item.c.name+' · '+s.item.s.name+' · '+s.target+' · 採用目前天賦與配裝。':'請先選擇技能。';
     const fees=[];
     for(const [key,hand,n] of [['forge','主手',s?.next],['offForge','副手',s?.nextOff]]){
       const input=offers.find(x=>x.key===key).input;
       const fee=api.elements.forge.levels[n];
       input.disabled=!fee;
       if(key==='offForge')input.parentElement.hidden=!fee;
       if(fee)fees.push(hand+'下一級 +'+n+' · 成功率 '+fee.rate+'% · 平均 '+num(fee.kafra*100/fee.rate)+' 卡普拉點數');
     }
     useFee.hidden=!fees.length;
     forgeNote.textContent=fees.length?fees.join('。')+'。未含屬性石成本，可另填含材料的總成本。':'此目標沒有可算的下一級鍛造，已排除鍛造投資。';
     between.parentElement.hidden=delay.parentElement.hidden=s?.item.s.id==='signum_crucis'||!!HansBattle.timing(s?.item.s.id);
     clearTimeout(timer);clearTimeout(settlePlot);outcome.replaceChildren();
     if(total)total.textContent='';
     if(battle.open||total)timer=setTimeout(renderBattle,160);
   }
   battle.ontoggle=()=>{clearTimeout(timer);if(battle.open||total)renderBattle()};
   projection.observe(invalidate);invalidate();
   wrap.addEventListener('input',e=>{
     if(invest.contains(e.target))advice.replaceChildren();
     else if(smart.contains(e.target)){generation++;run.disabled=false;ranking.replaceChildren()}
     else if(history.contains(e.target))changed.replaceChildren();
     else invalidate();
   });
   app.listen('deactivate',()=>{clearTimeout(timer);clearTimeout(settlePlot);generation++;run.disabled=false});
   app.listen('activate',()=>{if(battle.open||total)renderBattle()});
   app.persist('strategy',()=>({values:Object.fromEntries([...fields].map(([k,n])=>[k,k==='historical'&&!versions?restoreEdition||'':n.value])),
     opened:[...panels].filter(([,d])=>d.open).map(([id])=>id)}),saved=>{
     restoreEdition=saved.values?.historical;
     if(saved.values?.replace)loadChoices();
     for(const [k,n] of fields){
       const v=saved.values?.[k];
       if(typeof v!=='string')continue;
       if(n.options?[...n.options].some(o=>o.value===v):v!==''&&Number.isFinite(+v)&&+v>=0&&+v<=+n.max)n.value=v;
     }
     if(Array.isArray(saved.opened))for(const [id,d] of panels)d.open=saved.opened.includes(id);
     invalidate();
   });
 }
 return {needed,portfolios,plotLimit,pickPoint,mount};
})();
if(typeof module==='object'&&module.exports)module.exports=HansStrategy;
