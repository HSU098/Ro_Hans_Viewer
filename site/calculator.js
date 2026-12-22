// Standalone offline calculator. Damage, including the unlisted remainder, stays exact until display.
(function(){
'use strict';
const pending='待確認';
const unit=1000000n, full=100n*unit;
const letters=['A','B'];
const empty=value=>value==null || String(value).trim()==='';
function parse(value,field){
  if(empty(value))return null;
  const s=String(value).normalize('NFKC').trim();
  if(!/^[+-]?(?:\d{1,30}|\d{1,3}(?:,\d{3}){1,9}|)(?:\.\d{0,6})?$/.test(s)||!/\d/.test(s)){
    throw Error(field+'請輸入數字，整數最多 30 位，小數最多 6 位。');
  }
  const [whole,decimal='']=s.replace(/[+,-]/g,'').split('.');
  return (s.startsWith('-')?-1n:1n)*BigInt(whole+decimal.padEnd(6,'0'));
}
function read(value,field,min=0n,max=null){
  const n=parse(value,field);
  if(n!=null&&(n<min||(max!=null&&n>max)))throw Error(field+'超出範圍，請檢查正負號與數值。');
  return n;
}
function round(n,d){
  return n<0n?-round(-n,d):(n+d/2n)/d;
}
// Return a decimal in millionths. Divide at the last step for each metric independently.
function ratio(n,d){
  return d===0n?null:round(n*unit,d);
}
function plain(n){
  if(n==null)return '';
  const a=n<0n?-n:n;
  const dec=String(a%unit).padStart(6,'0').replace(/0+$/,'');
  return (n<0n?'-':'')+String(a/unit)+(dec?'.'+dec:'');
}
function fmt(n,plus=false){
  if(n==null)return pending;
  const abs=n<0n?-n:n;
  if(abs!==0n&&abs<5000n)return n<0n?'−<0.01':'<0.01';
  const rounded=round(abs,10000n);
  const decimal=(rounded%100n).toString().padStart(2,'0').replace(/0+$/,'');
  return (n<0n?'−':plus&&n>0n?'+':'')+(rounded/100n).toLocaleString('zh-TW')+(decimal?'.'+decimal:'');
}
const pct=(n,sign=false)=>n==null?pending:fmt(n,sign)+'%';
function compute({mode,amounts,total,seconds,gains,costs}){
  const percent=mode==='percent';
  const sum=read(total,'總傷害');
  const time=read(seconds,'經過秒數',1n);
  const base=percent?full:sum;
  const known=amounts.map((v,i)=>read(v,'第 '+(i+1)+' 項'+(percent?'占比':'傷害'),0n,percent?full:null));
  const listed=known.reduce((n,v)=>n+(v??0n),0n);
  if(percent&&sum===0n)throw Error('總傷為零無法計算占比。只有百分比時請把總傷留空。');
  if(base!=null&&listed>base)throw Error(percent?'占比合計超過 100%，請檢查取整誤差或重複來源。':'已列傷害超過總傷害，請核對目標、時間與傷害來源。');
  const values=known.concat(base==null?null:base-listed);
  const shares=values.map(v=>v==null||!base?null:ratio(v*100n,base));
  const dps=sum==null||time==null?null:ratio(sum,time);
  const options=letters.map((label,i)=>{
    const gain=read(gains[i],'方案 '+label+' 增幅',-full);
    const cost=read(costs[i],'方案 '+label+' 成本');
    if(cost!=null&&cost%unit!==0n)throw Error('消耗點數請填整數。');
    if(gain==null||known[i]==null)return null;
    const extra=known[i]*gain;
    const denominator=base==null?null:base*full;
    const afterShares=values.map((v,k)=>v==null||!denominator?null:ratio((v*full+(k===i?extra:0n))*100n,denominator+extra));
    const overall=base?round(extra,base):null;
    const diff=shares[i]==null||afterShares[i]==null?null:afterShares[i]-shares[i];
    // Terms are kept as integer fractions, even if the game reports amounts above 2^53.
    const increment=percent?(sum==null?null:sum*extra):extra;
    const scale=percent?full*full:full;
    const newTotal=sum==null?null:round(sum*scale+increment,scale);
    const newDps=time==null||sum==null?null:ratio(sum*scale+increment,scale*time);
    const extraDps=time==null||increment==null?null:ratio(increment,scale*time);
    const perPoint=!cost||extraDps==null?null:ratio(increment*unit,scale*time*cost);
    const percentPerPoint=!cost||!base?null:round(extra*unit,base*cost);
    return {newTotal,newDps,extraDps,overall,perPoint,percentPerPoint,afterShares,diff};
  });
  return {sum,dps,shares,options,values};
}
// Repeating casts in [0, seconds). Readiness at t=0 is a choice, not a game rule.
function estimate({before,after,oldCd,newCd,seconds,delayed=false}){
  const start=read(before,'原倍率',1n),end=read(after,'新倍率');
  const old=read(oldCd,'原冷卻',1n),next=read(newCd,'新冷卻',1n);
  if((start==null)!==(end==null)||(old==null)!==(next==null))throw Error('倍率與冷卻各自成對填寫。不變的項目可整組留空。');
  if(!start&&!old)throw Error('請至少填入一組升級前後的數值。');
  let first=1n,last=1n;
  if(old){
    const t=read(seconds,'經過秒數',1n);
    if(!t)throw Error('請先填寫經過秒數。');
    const casts=cd=>(t-1n)/cd+(delayed?0n:1n);
    first=casts(old);last=casts(next);
    if(!first)throw Error('基準期間尚未施放，無法換算相對增幅。');
  }
  const a=(start??unit)*first,b=(end??unit)*last;
  return {gain:round((b-a)*full,a),counts:old?[first,last]:null};
}
function boost(existing,added){
  const base=read(existing,'已有同池加成',1n-full);
  const roll=read(added,'新增傷害',0n);
  if(base==null||roll==null)throw Error('請填已有同池加成，沒有加成請填 0。');
  return round(roll*full,full+base);
}
if(typeof module!=='undefined')module.exports={compute,estimate,plain,fmt,boost};
if(typeof document==='undefined')return;
const root=document.getElementById('calculator');
if(!root)return;

// All variable labels and user values are rendered as text or input values.
const el=(tag,cls='',text='')=>{
  const e=document.createElement(tag);
  if(cls)e.className='hc-'+cls;
  if(text)e.textContent=text;
  return e;
};
function add(parent,tag,cls='',text=''){
  const e=el(tag,cls,text);
  parent.append(e);
  return e;
}
function button(parent,label,handler){
  const b=add(parent,'button','',label);
  b.type='button';b.onclick=handler;
  return b;
}
function field(parent,title,placeholder='',kind='decimal'){
  const label=add(parent,'label','field');
  const caption=add(label,'span','',title);
  const input=add(label,'input');
  input.type='text';input.inputMode=kind;input.maxLength=48;
  input.autocomplete='off';input.spellcheck=false;
  input.placeholder=placeholder;
  return {input,caption};
}
function tabs(parent,options,change){
  const group=add(parent,'div','tabs');
  const buttons=options.map((s,i)=>button(group,s,()=>change(i)));
  return i=>buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
}
function note(parent,text){
  return add(parent,'p','note',text);
}
const titleLine=add(root,'div','head');
add(titleLine,'h2','','技能輸出與升級效益');
const tools=add(titleLine,'div','tools');
const status=add(tools,'small','status');
button(tools,'載入示範',()=>reset(true));
button(tools,'清空',()=>reset(false));
const modes=add(root,'div','modes');
const showMode=tabs(modes,['輸入占比','輸入傷害'],i=>switchView(i,scope));
const showScope=tabs(modes,['所有目標','只計對王'],i=>switchView(mode,i));
const warn=add(root,'p','warning');
warn.setAttribute('role','alert');
const metrics=add(root,'div','metrics');
metrics.setAttribute('aria-live','polite');
const layout=add(root,'div','layout');
const left=add(layout,'div','panel');
const leftTitle=add(left,'div','line');
add(leftTitle,'h3','','傷害來源');
const legend=add(leftTitle,'small','');
const amountsBox=add(left,'div','amounts');
const totalField=field(amountsBox,'總傷害','選填');
const secondsField=field(amountsBox,'經過秒數','選填');
const help=note(left,'');
const captions=add(left,'div','row');
add(captions,'small','','來源名稱');
const unitLabel=add(captions,'small');
add(captions,'small','','原占比 → 升級後');
const rows=[];
for(let i=0;i<6;i++){
  const area=add(left,'div','source');
  const line=add(area,'div','row');
  let label,amount;
  if(i<5){
    const name='來源 '+(i+1);
    const nameBox=add(line,'div','name');
    add(nameBox,'b','',letters[i]||String(i+1));
    label=add(nameBox,'input');
    label.type='text';label.maxLength=50;label.autocomplete='off';
    label.placeholder=i<2?'技能名稱':'選填';
    label.setAttribute('aria-label',name+'名稱');
    amount=add(line,'input');
    amount.type='text';amount.inputMode='decimal';amount.maxLength=48;
    amount.autocomplete='off';amount.placeholder=i<2?pending:'選填';
  }else{
    label=add(line,'b','','其他／未列出');
    amount=add(line,'span');
  }
  const values=add(line,'div','shares');
  const old=add(values,'span'),next=add(values,'b');
  const track=add(area,'div','track');
  track.setAttribute('aria-hidden','true');
  const fill=add(track,'div'),marker=add(track,'i');
  rows.push({label,amount,old,next,fill,marker});
}
const right=add(layout,'div','panel');
const rightTitle=add(right,'div','line');
add(rightTitle,'h3','','升級方案');
add(rightTitle,'small','','兩項都從原配置起算');
const offers=letters.map((letter,i)=>{
  const box=add(right,'div','option');
  const select=button(box,'',()=>{selected=i;draw()});
  const top=add(select,'div','line');
  const name=add(top,'strong');
  const overall=add(top,'b');
  const summary=add(select,'span','summary');
  const controls=add(box,'div','fields');
  const gain=field(controls,'該招增幅（%）',pending).input;
  const cost=field(controls,'消耗點數',pending,'numeric').input;
  gain.setAttribute('aria-label','方案 '+letter+' 該招增幅百分比');
  cost.setAttribute('aria-label','方案 '+letter+' 消耗點數');
  const card=add(box,'details','more');
  add(card,'summary','','傷害強化牌換算');
  const setup=add(card,'div','fields');
  const existing=field(setup,'已有同池加成 %',pending).input;
  existing.setAttribute('aria-label','方案 '+letter+' 已有同池加成百分比');
  const addLabel=add(setup,'label','field');
  add(addLabel,'span','','本次增加');
  const plus=add(addLabel,'select');
  plus.setAttribute('aria-label','方案 '+letter+' 本次增加');
  for(const rate of [20,25,30,40]){
    add(plus,'option','','+'+rate+'%').value=String(rate);
  }
  note(card,'該招相對增幅 ＝ 新增傷害 ÷（1 ＋ 已有同池加成）。這裡只算單段。火箭術、冰箭術、雷擊術、地震術、艾斯麻、聖靈召喚會增加發數，請從圖鑑帶入完整增幅。');
  button(card,'換算並套用至 '+letter,()=>{
    try{
      const rate=boost(existing.value,plus.value);
      gain.value=plain(rate);
      gain.dataset.source='card';
      selected=i;markEdit();
      explanation.textContent='';
      cardNote.textContent='已套用 '+pct(rate,true)+'。';
      draw();
    }catch(err){cardNote.textContent=err.message}
  }).className='hc-apply';
  const cardNote=note(card,'');
  cardNote.setAttribute('role','status');
  const details=add(box,'details','more');
  add(details,'summary','','依倍率或冷卻估算增幅');
  const grid=add(details,'div','fields');
  const fields={};
  for(const [key,text] of [['before','原倍率'],['after','新倍率'],['oldCd','原冷卻（秒）'],['newCd','新冷卻（秒）']]){
    fields[key]=field(grid,text,'可整組留空').input;
    fields[key].setAttribute('aria-label','方案 '+letter+' '+text);
  }
  const checkLabel=add(details,'label','check');
  const delay=add(checkLabel,'input');
  delay.type='checkbox';checkLabel.append('首次施放須等待一次冷卻');
  note(details,'倍率請用相同基準與單位。預設開場即放，冷卻一到就用，結束瞬間不計。有詠唱時請填含詠唱的完整週期。段數、目標、命中與其餘效果固定。');
  const run=button(details,'換算並套用至 '+letter,()=>{
    try{
      const params=Object.fromEntries(Object.entries(fields).map(([k,e])=>[k,e.value]));
      const result=estimate({...params,seconds:secondsField.input.value,delayed:delay.checked});
      gain.value=plain(result.gain);
      gain.dataset.source=result.counts?'cycle':'ratio';
      cardNote.textContent='';
      selected=i;markEdit();
      explanation.textContent=(result.counts?'施放 '+result.counts.join(' → ')+' 次，':'')+'已套用 '+pct(result.gain,true)+'。';
      draw();
    }catch(err){explanation.textContent=err.message}
  });
  run.className='hc-apply';
  const explanation=note(details,'');
  explanation.setAttribute('role','status');
  return {box,select,name,overall,summary,gain,cost,fields,delay,explanation,existing,plus,cardNote,details,card};
});
const advice=add(right,'p','advice');
const changeNote=note(right,'');
const caveat=add(root,'details','explain');
add(caveat,'summary','','怎麼看占比與效益？');
for(const msg of [
 '在同一段時間內，來源占比 ＝ 該來源傷害 ÷ 同一範圍的總傷害。只計對王時，所有欄位都只填打到王的部分。兩種範圍分開輸入，切換不會推測對王比例。',
 '整體增幅 ＝ 原占比 × 該招最終相對增幅。平均 DPS ＝ 總傷害 ÷ 經過秒數。每點效益 ＝ 整體增加的 DPS 或整體增幅 ÷ 額外點數。成本為零或未知時，每點效益待確認。',
 '只有前五名時保留其他來源，不會把它們重新分配。每項傷害只列一次。占比可輸入小數，結果四捨五入至小數點後兩位。',
 '換算時以新舊倍率及施放次數的乘積相比。手動輸入增幅時可填負數，最低 −100%。若多段、暴擊、觸發連動、敵人血量或傷害上限改變，請改用同條件的實際傷害增幅。',
 '這是固定條件下的敏感度試算，不含遊戲內個人統計、觸發模擬或生存效益。只在本頁計算，離開後不儲存。'
])note(caveat,msg);

let mode=0,scope=0,selected=0,nextSlot=0,demo=true,edited=false,sets;
const points=rows.slice(0,5);
function markEdit(){edited=true}
function reset(example){
  demo=example;edited=false;selected=nextSlot=scope=mode=0;
  sets=example?[
    {total:'60000',seconds:'60',percent:['40','30','10','4','2']},
    {total:'30000',seconds:'60',percent:['30','40','10','4','2']}
  ]:[{},{}];
  points.forEach((row,i)=>row.label.value=demo?['技能甲','技能乙','普通攻擊','卡片追加','召喚'][i]:'');
  offers.forEach((o,i)=>{
    o.gain.value=demo?[25,20][i]:'';
    o.cost.value=demo?[2,1][i]:'';
    resetFormula(o);
  });
  loadView();
}
function resetFormula(o){
  delete o.gain.dataset.source;
  Object.values(o.fields).forEach(input=>input.value='');
  o.delay.checked=false;o.existing.value='';o.plus.value='20';
  o.explanation.textContent=o.cardNote.textContent='';
  o.box.querySelectorAll('details').forEach(e=>e.open=false);
}
function loadView(){
  const set=sets[scope];
  const destination=mode?'damage':'percent',source=mode?'percent':'damage';
  // Keep the first set of entries while no total is available for conversion.
  // An empty destination should not erase its counterpart when switching back.
  if(set[destination]?.every(empty)&&set[source]?.some(v=>!empty(v)))delete set[destination];
  if(!set[destination]&&set[source]){
    try{
      const total=read(set.total,'總傷害');
      if(total)set[destination]=set[source].map(v=>{
        const n=read(v,'傷害');
        return n==null?'':plain(mode?round(total*n,full):ratio(100n*n,total));
      });
    }catch{
      // Invalid fields remain available in the original view for correction.
    }
  }
  totalField.input.value=set.total??'';
  secondsField.input.value=set.seconds??'';
  points.forEach(({amount},i)=>{
    amount.value=(mode?set.damage:set.percent)?.[i]??'';
    amount.setAttribute('aria-label','來源 '+(i+1)+(mode?' 傷害':' 占比百分比'));
  });
  totalField.input.placeholder=mode?'請填總傷':'選填';
  totalField.caption.textContent=scope?'對王總傷害':'總傷害';
  help.textContent=(scope?'只填打到王的部分。':'使用同一段時間內的有效傷害，不計溢傷。')+
    (mode?'填入總傷與各來源傷害，留空項目併入其他。':'可只填占比。加填總傷和秒數，就能估算 DPS。');
  unitLabel.textContent=mode?'傷害量':'占比 %';
  showMode(mode);showScope(scope);
  draw();
}
function invalidate(o){
  o.gain.value='';
  delete o.gain.dataset.source;
  o.explanation.textContent=o.cardNote.textContent='';
}
function switchView(newMode,newScope){
  if(newMode===mode&&newScope===scope)return;
  const set=sets[scope];
  const type=mode?'damage':'percent';
  const current=points.map(row=>row.amount.value);
  if(current.some(v=>!empty(v)))set[type]=current;
  else delete set[type];
  set.seconds=secondsField.input.value;
  set.total=totalField.input.value;
  if(set.seconds!==sets[newScope].seconds)for(const o of offers){
    if(o.gain.dataset.source==='cycle')invalidate(o);
  }
  mode=newMode;scope=newScope;
  loadView();
}
function nameOf(i){return rows[i].label.value.trim()||'技能 '+letters[i]}
function draw(){
  status.textContent=demo?(edited?'含示範數值 · 非實測':'教學示範 · 非實測'):'手動試算 · 僅限本頁';
  legend.textContent='白線為原占比 · 選定 '+letters[selected];
  let data;
  warn.textContent='';
  try{
    const keys=points.map(r=>r.label.value.trim().normalize('NFKC')).filter(Boolean);
    if(new Set(keys).size!==keys.length)throw Error('來源名稱重複，請確認每筆傷害只計算一次。');
    data=compute({mode:mode?'damage':'percent',amounts:points.map(r=>r.amount.value),
      total:totalField.input.value,seconds:secondsField.input.value,
      gains:offers.map(o=>o.gain.value),costs:offers.map(o=>o.cost.value)});
    if(mode&&data.sum==null)warn.textContent='請輸入同一目標範圍的總傷害，以計算占比和整體提升。';
    if(data.sum===0n)warn.textContent='總傷害為零，無法計算占比或相對提升。';
  }catch(err){warn.textContent=err.message}
  const current=data?.options[selected];
  function metric(label,value,sub){
    const item=add(metrics,'div');
    add(item,'small','',label);
    add(item,'strong','',value);
    add(item,'small','',sub);
  }
  metrics.replaceChildren();
  metric('平均 DPS',current?.newDps==null?fmt(data?.dps):fmt(data.dps)+' → '+fmt(current.newDps),
    current?.newTotal==null?'基準總傷 '+fmt(data?.sum):'總傷 '+fmt(data.sum)+' → '+fmt(current.newTotal));
  metric('整體輸出提升 · '+letters[selected],pct(current?.overall,true),'增加 DPS　'+fmt(current?.extraDps,true));
  metric('每點增加 DPS',fmt(current?.perPoint,true),'每點整體提升　'+pct(current?.percentPerPoint,true));
  rows.forEach(({amount,old,next,fill,marker},i)=>{
    const original=data?.shares[i],after=current?.afterShares[i];
    if(i===5)amount.textContent=mode?fmt(data?.values[i]):pct(original);
    old.textContent=pct(original)+' →';
    next.textContent=pct(after);
    fill.style.width=plain(after??original??0n)+'%';
    marker.hidden=original==null;
    marker.style.left=plain(original??0n)+'%';
  });
  offers.forEach((o,i)=>{
    const option=data?.options[i];
    o.select.setAttribute('aria-pressed',String(selected===i));
    o.name.textContent=letters[i]+'　'+nameOf(i);
    o.overall.textContent=pct(option?.overall,true);
    o.summary.textContent='增加 DPS '+fmt(option?.extraDps,true)+'　·　每點 '+
      (option?.extraDps==null?pct(option?.percentPerPoint,true):fmt(option?.perPoint,true)+' DPS');
  });
  const [a,b]=data?.options??[];
  const compare=key=>{
    if(a?.[key]==null||b?.[key]==null)return pending;
    return a[key]===b[key]?'相同':(a[key]>b[key]?'A':'B')+' 較高';
  };
  advice.textContent='單次提升　'+compare('overall')+'　｜　每點效益　'+compare('percentPerPoint');
  changeNote.textContent=current?.diff==null?'請填技能的基準占比或傷害，以及預期增幅。點選 A、B 切換比較結果。':
    nameOf(selected)+'的占比變化為 '+fmt(current.diff,true)+' 個百分點。僅改這一招的最終傷害，其餘輸出與時間固定。';
}
root.addEventListener('input',event=>{
  const input=event.target;
  if(points.some(row=>row.amount===input)||
     input===totalField.input&&points.some(row=>!empty(row.amount.value)))delete sets[scope][mode?'percent':'damage'];
  offers.forEach((o,i)=>{
    if(input===o.gain||input===o.cost||input===rows[i].amount)selected=i;
    const method=o.gain.dataset.source;
    if(method==='card'&&o.card.contains(input)||
       (method==='cycle'||method==='ratio')&&o.details.contains(input)||
       method==='cycle'&&input===secondsField.input)invalidate(o);
    if(input===o.gain){
      delete o.gain.dataset.source;
      o.explanation.textContent=o.cardNote.textContent='';
    }
  });
  markEdit();draw();
});
totalField.input.addEventListener('change',()=>{
  if(points.some(row=>!empty(row.amount.value)))return;
  const set=sets[scope];
  if(!set[mode?'percent':'damage'])return;
  set.total=totalField.input.value;set.seconds=secondsField.input.value;
  loadView();
});
function selectSkill({name,job,slot,gainPct,cost,mult,cd}={}){
  if(!name)return;
  if(demo&&!edited)reset(false);
  const label=[job,name].filter(Boolean).join('・');
  const previous=points.slice(0,2).findIndex(r=>r.label.value===label);
  const i=slot==='A'?0:slot==='B'?1:previous>=0?previous:nextSlot;
  const offer=offers[i];
  nextSlot=1-i;selected=i;
  const asText=value=>Number.isFinite(value)?String(Number(value.toFixed(6))):'';
  if(points[i].label.value&&points[i].label.value!==label){
    for(const s of sets)for(const k of ['damage','percent'])if(s[k])s[k][i]='';
    points[i].amount.value='';
  }
  points[i].label.value=label;
  resetFormula(offer);
  offer.gain.value=asText(gainPct);
  offer.cost.value=asText(cost);
  if(mult>0)offer.fields.before.value=asText(mult);
  if(cd>0)offer.fields.oldCd.value=asText(cd);
  draw();
  root.scrollIntoView({block:'start'});
  points[i].amount.focus({preventScroll:true});
}
window.HansCalc={selectSkill};
reset(true);
})();
