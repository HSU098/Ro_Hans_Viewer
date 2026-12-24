// Standalone offline calculator. Damage, including the unlisted remainder, stays exact until display.
function mountCalculator(){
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
function compute({mode,amounts,total,seconds,gains,costs,talentGains=[]}){
  const percent=mode==='percent';
  let sum=read(total,'總傷害');
  const time=read(seconds,'經過秒數',1n);
  let base=percent?full:sum;
  const known=amounts.map((v,i)=>read(v,'第 '+(i+1)+' 項'+(percent?'占比':'傷害'),0n,percent?full:null));
  const listed=known.reduce((n,v)=>n+(v??0n),0n);
  if(percent&&sum===0n)throw Error('總傷為零無法計算占比。只有百分比時請把總傷留空。');
  if(base!=null&&listed>base)throw Error(percent?'占比合計超過 100%，請檢查取整誤差或重複來源。':'已列傷害超過總傷害，請核對目標、時間與傷害來源。');
  const values=known.concat(base==null?null:base-listed);
  const original=base;
  const initial=values.map(v=>v==null||!base?null:ratio(v*100n,base));
  const rawTotal=sum;
  for(let i=0;i<known.length;i++){
    const rate=read(talentGains[i],'天賦增幅',-full);
    if(rate==null||known[i]==null)continue;
    const delta=round(known[i]*rate,full);
    values[i]=known[i]+=delta;
    if(base!=null)base+=delta;
  }
  if(percent&&!base)throw Error('調整後的占比基準不可為零。');
  if(sum!=null)sum=percent?round(sum*base,full):base;
  const talentOverall=original?ratio((base-original)*100n,original):null;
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
    const scale=percent?base*full:full;
    const newTotal=sum==null?null:round(sum*scale+increment,scale);
    const newDps=time==null||sum==null?null:ratio(sum*scale+increment,scale*time);
    const extraDps=time==null||increment==null?null:ratio(increment,scale*time);
    const perPoint=!cost||extraDps==null?null:ratio(increment*unit,scale*time*cost);
    const percentPerPoint=!cost||!base?null:round(extra*unit,base*cost);
    return {newTotal,newDps,extraDps,overall,perPoint,percentPerPoint,afterShares,diff};
  });
  return {sum,dps,shares,options,values,initial,rawTotal,talentOverall};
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
// Preserve the exact decimal strings from the report. Never deserialize a
// calculated result or pass arbitrary saved parameters to the skill model.
const formulaKeys=['before','after','oldCd','newCd'];
function readReport(raw,jobId,canLink){
  if(!Array.isArray(raw?.sets)||raw.sets.length!==2)return null;
  const index=x=>x===1?1:0;
  const decimal=value=>{
    if(typeof value!=='string'||value.length>48)return '';
    try{parse(value);return value}catch{return ''}
  };
  function linkTo(link){
    if(link?.jobId!==jobId||typeof link.skillId!=='string'||!canLink(jobId,link.skillId))return null;
    const params={};
    for(const [key,min,max] of [['aspect',0,1],['rarity',0,3],['bonus',-99.999,1000000],['shots',1,1000000]]){
      const value=link.params?.[key];
      if(Number.isFinite(value)&&value>=min&&value<=max&&(key==='bonus'||Number.isInteger(value)))params[key]=value;
    }
    return {jobId,skillId:link.skillId,params};
  }
  const sets=raw.sets.map(set=>{
    const values={total:decimal(set?.total),seconds:decimal(set?.seconds)};
    for(const key of ['damage','percent'])if(Array.isArray(set?.[key]))values[key]=set[key].slice(0,5).map(decimal);
    return values;
  });
  const labels=Array.from({length:5},(_,i)=>{
    const label=raw.labels?.[i];
    return {name:typeof label?.name==='string'?label.name.slice(0,50):'',link:linkTo(label?.link)};
  });
  const changes=letters.map((_,i)=>{
    const o=raw.changes?.[i]||{};
    const source=['plan','card','cycle','ratio'].includes(o.source)?o.source:'';
    return {source,manual:o.manual===true,manualCost:o.manualCost===true,
      gain:source?'':decimal(o.gain),cost:decimal(o.cost),existing:decimal(o.existing),
      plus:['20','25','30','40'].includes(o.plus)?o.plus:'20',delay:o.delay===true,
      fields:Object.fromEntries(formulaKeys.map(k=>[k,decimal(o.fields?.[k])])),
      card:o.card===true,details:o.details===true};
  });
  return {sets,labels,changes,mode:index(raw.mode),scope:index(raw.scope),selectedPlan:index(raw.selectedPlan),
    selected:index(raw.selected),nextSlot:index(raw.nextSlot),edited:raw.edited===true,
    autoFilled:raw.autoFilled===true,demo:raw.demo===true};
}
if(typeof module!=='undefined')module.exports={compute,estimate,plain,fmt,boost,readReport};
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
add(titleLine,'h2','','戰報占比與升級效益');
const tools=add(titleLine,'div','tools');
const status=add(tools,'small','status');
button(tools,'載入示範',()=>reset(true));
button(tools,'清空',()=>reset(false));
const modes=add(root,'div','modes');
const showMode=tabs(modes,['輸入占比','輸入傷害'],i=>switchView(i,scope));
const showScope=tabs(modes,['所有目標','只計對王'],i=>switchView(mode,i));
let api,options=[],selectedPlan=0,autoFilled=false;
const asText=value=>Number.isFinite(value)?String(Number(value.toFixed(6))):'';
const build=add(root,'div','build');
root.prepend(build);
const setup=add(build,'div','setup');
const buildTitle=add(setup,'div','head');
add(buildTitle,'h2','','單次技能傷害');
const jobControl=add(buildTitle,'select');
jobControl.setAttribute('aria-label','試算職業');
const battleRow=add(setup,'div','battle');
const battleSelect=add(add(battleRow,'label','','戰鬥模式'),'select');
battleSelect.setAttribute('aria-label','戰鬥模式');
for(const m of HansGear.modes)battleSelect.append(new Option(m.name,m.id));
const battleNote=add(battleRow,'small','note');
const battle=(boss=false)=>HansGear.battle({mode:battleSelect.value,boss});
const talentBox=add(setup,'div','talents');
const talentLine=add(talentBox,'div','line');
const talentHeading=add(talentLine,'strong');
const editTree=add(talentLine,'a','','調整配點 →');editTree.href='#talents';
editTree.onclick=()=>window.HansTalents.useJob(jobControl.value);
const pickers=add(setup,'div','fields');
const picks=letters.map((letter,i)=>{
  const row=add(pickers,'label','field');
  add(row,'span','','連動技能 '+letter);
  const select=add(row,'select');
  select.onchange=()=>{
    const entry=options.find(x=>x.s.id===select.value);
    if(entry)selectSkill({name:entry.s.name,job:entry.c.name,slot:letter,...entry.link});
    else {bind(i,{});markEdit();draw()}
  };
  return select;
});
const forecast=add(setup,'div','forecast');
const manual=add(root,'div','talents');
const modeLine=add(manual,'div','line');
const showPlan=tabs(modeLine,['配點前數據','已含天賦'],i=>{selectedPlan=i;markEdit();draw()});
const talentSummary=add(modeLine,'strong');
const talentHint=note(manual,'');
const talentNote=note(manual,'');
let projection,lastJob;
const saved=new Map();
function connect(source){
  api=source;
  api.battle=battle;
  battleSelect.onchange=()=>refresh();
  for(const j of api.jobs)jobControl.append(new Option(j.name+' · '+['','基礎與擴充','二轉','三轉'][j.stage],j.id));
  jobControl.onchange=()=>{window.HansTalents.useJob(jobControl.value);refresh(true)};
  const gearPanel=add(setup,'div','cards');
  gearPanel.id='gear';gearPanel.hidden=true;
  const cardPanel=add(setup,'div','cards');
  if(api.dungeonsOnly){
    battleRow.hidden=false;
    cardPanel.id='sockets';cardPanel.hidden=true;
    const gearHeading=add(gearPanel,'div','head');
    add(gearHeading,'h2','','裝備與強化');
    add(gearHeading,'a','','← 天賦').href='#talents';
    add(gearHeading,'a','next','插卡 →').href='#sockets';
    const heading=add(cardPanel,'div','head');
    add(heading,'h2','','依部位插卡');
    add(heading,'a','','← 裝備').href='#gear';
    const next=add(heading,'a','next','能力值 →');next.href='#abilities';
    add(talentLine,'a','','調整裝備 →').href='#gear';
    const cards=add(talentLine,'a','','查看插卡 →');cards.href='#sockets';
    const edit=add(talentLine,'a','','調整能力值 →');edit.href='#abilities';
  }
  const abilityPanel=add(setup,'div','abilities');
  abilityPanel.id='abilities';abilityPanel.hidden=true;
  const base=add(abilityPanel,'details','base');
  add(base,'summary','','基礎面板、額外加成與溢出設定');
  api.mountAttributes(base);
  const {basic,advanced}=api.makeStats(true);
  base.append(basic,advanced);
  api.panel=api.mountPanel(abilityPanel,base);
  const catalog=JSON.parse(document.getElementById('encounter-data').textContent);
  api.outfit=api.mountLoadout(cardPanel,catalog,gearPanel);
  if(api.dungeonsOnly){
    add(gearPanel,'a','next','完成裝備，選擇卡片 →').href='#sockets';
    const more=add(cardPanel,'a','next','完成插卡，確認能力值 →');more.href='#abilities';
  }
  api.outfit.sync(window.HansTalents.job(),battle().id);
  forecast.before(cardPanel);
  projection=HansProjection.mount(forecast,api,build);
  window.HansApp?.persist?.('calculator',snapshot,restore);
  if(typeof HansLab!=='undefined'&&window.HansApp?.capture)HansLab.mount({api,projection,catalog,setup,buildTitle});
  if(api.dungeonsOnly){
    const helpers=setup.querySelectorAll('.lab,.hs');
    setup.append(...helpers);
  }
}
function focusSlot(letter){
  report.open=true;
  pickers.scrollIntoView({block:'center'});
  picks[letters.indexOf(letter)].focus({preventScroll:true});
}
function captureReport(){
  const current={...sets[scope],total:totalField.input.value,seconds:secondsField.input.value,
    [mode?'damage':'percent']:points.map(p=>p.amount.value)};
  const labels=points.map(p=>({name:p.label.value,link:p.link}));
  const changes=offers.map(o=>({
    gain:o.gain.dataset.source?'':o.gain.value,source:o.gain.dataset.source||'',cost:o.cost.value,
    manual:o.manual,manualCost:o.manualCost,existing:o.existing.value,plus:o.plus.value,delay:o.delay.checked,
    fields:Object.fromEntries(formulaKeys.map(k=>[k,o.fields[k].value])),card:o.card.open,details:o.details.open
  }));
  return {sets:sets.map((s,i)=>i===scope?current:s),mode,scope,selectedPlan,selected,nextSlot,
    labels,changes,edited,autoFilled,demo};
}
function snapshot(){
  const reports=Object.fromEntries(saved);
  if(lastJob)reports[lastJob]=captureReport();
  return {job:window.HansTalents.job(),battle:battleSelect.value,report:report.open,caveat:caveat.open,
    reports,projection:projection.snapshot(),outfit:api.outfit.snapshot()};
}
function restore(state){
  if(!state||typeof state!=='object')return;
  if(api.jobs.some(j=>j.id===state.job))window.HansTalents.useJob(state.job);
  if(HansGear.modes.some(m=>m.id===state.battle))battleSelect.value=state.battle;
  // The shared stat editor may have requested a preview during setup. Do not
  // save that temporary report over a real report for the same job.
  saved.clear();lastJob=undefined;
  for(const {id} of api.jobs){
    const previous=readReport(state.reports?.[id],id,api.canLink);
    if(previous)saved.set(id,previous);
  }
  report.open=state.report===true;caveat.open=state.caveat===true;
  projection.restore(state.projection);
  api.outfit.sync(window.HansTalents.job(),battle().id);
  api.outfit.restore(state.outfit,false);
  refresh();
}
function switchJob(id){
  if(lastJob===id)return;
  if(lastJob)saved.set(lastJob,captureReport());
  lastJob=id;
  const previous=saved.get(id);
  if(!previous){reset(false);autoFilled=true;return}
  ({sets,mode,scope,selectedPlan,selected,nextSlot,edited,autoFilled,demo}=previous);
  points.forEach((p,i)=>{p.label.value=previous.labels[i].name;p.link=previous.labels[i].link});
  offers.forEach((o,i)=>{
    resetFormula(o);
    const item=previous.changes[i];
    o.manual=item.manual;o.manualCost=item.manualCost;o.gain.value=item.gain;o.cost.value=item.cost;
    o.existing.value=item.existing;o.plus.value=item.plus;o.delay.checked=item.delay;
    o.card.open=item.card;o.details.open=item.details;
    for(const key of formulaKeys)o.fields[key].value=item.fields[key];
    if(item.source)o.gain.dataset.source=item.source;
    try{
      if(item.source==='card')o.gain.value=plain(boost(item.existing,item.plus));
      if(item.source==='cycle'||item.source==='ratio'){
        o.gain.value=plain(estimate({...item.fields,seconds:sets[scope].seconds,delayed:item.delay}).gain);
      }
    }catch{invalidate(o)}
  });
  loadView();
}
function refresh(enter=false){
  if(!api)return;
  const combat=battle();
  api.outfit?.sync(window.HansTalents.job(),combat.id);
  battleNote.textContent=combat.limited?
    (combat.boss?'按頭目計算，溢出全額。':'按對人計算，溢出加成減半，不套用對王增傷。')+
    '無際裝備的周目額外加成減半，套裝能力值保留，四件區域機制停用。地獄套裝百分比減半，六圍保留。'+(combat.boss?'世界王每秒傷害上限已放寬，實際上限待確認。':'場次與目標減傷待確認。'):
    '可在下方選擇一般單體、指定頭目、自訂無際目標或修煉場。指定頭目後依關卡判斷套裝效果。';
  options=api.linksForJob();
  const job=options[0]?.c;
  const spent=options[0]?.t.spent||0;
  if(!job)return;
  jobControl.value=job.id;
  switchJob(job.id);
  const candidates=options.filter(x=>x.t.learned&&x.result?.gain!=null)
    .sort((a,b)=>b.t.specific-a.t.specific||Number(!!b.result.planGain)-Number(!!a.result.planGain));
  if(enter&&!edited&&autoFilled&&candidates.length){
    reset(false);
    candidates.slice(0,2).forEach((x,i)=>bind(i,{...x.link,job:x.c.name,name:x.s.name}));
    selected=0;autoFilled=true;
  }
  talentHeading.textContent='天賦連動 · '+(job?.name||'')+'職業線 '+spent+' 點'+(spent?'':' · 尚未配點');
  projection?.refresh(job,options);
  for(const select of picks){
    select.replaceChildren(new Option('選擇技能或從圖鑑帶入',''));
    for(const x of options){
      const tag=!x.t.learned?'尚未點技能':!x.enabled||x.result?.gain==null?'效益待確認':x.t.specific+' 點';
      const item=new Option(x.s.name+' · '+tag,x.s.id);
      select.append(item);
    }
  }
  draw();
}
function syncRows(){
  const tracked=[];
  for(const [i,row] of points.entries()){
    const name=row.label.value.trim();
    const o=offers[i];
    const matches=options.filter(x=>x.s.name===name||x.s.id===name);
    const link=row.link||(matches.length===1?matches[0].link:null);
    const x=link?api.calculate(link,!!scope):null;
    tracked.push(x);
    if(picks[i])picks[i].value=x&&x.c.id===options[0]?.c.id?x.s.id:'';
    if(!x){
      row.talent.textContent='';
      if(o){o.method.textContent='';o.relink.hidden=true}
      if(o?.gain.dataset.source==='plan')invalidate(o);
      continue;
    }
    const v=x.result,valid=v?.gain!=null&&x.t.learned;
    const info=valid?' 直擊 '+pct(read(asText(v.planGain),'天賦增幅',-full),true)+'。':' 升級效益待確認。';
    row.talent.textContent=api.summaryOf(x)+info;
    if(valid)row.talent.textContent+=' '+api.oddsText(x.s,v);
    if(!o)continue;
    if(o.gain.dataset.source==='plan'||!o.gain.dataset.source&&!o.gain.value&&!o.manual){
      o.gain.value=valid?asText(v.gain):'';
      if(valid&&!o.cost.value&&!o.manualCost)o.cost.value='1';
      o.gain.dataset.source='plan';
      if(valid){
        if(!o.details.open){
          o.fields.before.value=asText(x.s.value);
          o.fields.oldCd.value=asText(v.before+v.cast);
        }
        if(!o.card.open)o.existing.value=asText((v.pool-1)*100);
      }else{
        o.fields.before.value=o.fields.oldCd.value=o.existing.value='';
      }
    }
    const p=x.link.params||{};
    const label=['普通','優良','稀有','史詩'][p.rarity||0]+(p.aspect?'急速':'傷害')+'牌';
    o.method.textContent=o.gain.dataset.source==='plan'?(valid?'自動 · '+label+' · 週期 '+fmt(read(asText(v.before+v.cast),'週期'))+' 秒':'自動 · 待確認'):'自訂增幅 · 天賦仍用於基準占比';
    o.relink.hidden=!valid||o.gain.dataset.source==='plan';
  }
  return tracked;
}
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
const shareLabel=add(captions,'small','','原占比 → 升級後');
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
  const talent=note(area,'');
  rows.push({label,amount,old,next,fill,marker,talent,link:null});
}
const right=add(layout,'div','panel');
const rightTitle=add(right,'div','line');
add(rightTitle,'h3','','升級方案');
add(rightTitle,'small','','兩項都從原配置起算');
const offers=letters.map((letter,i)=>{
  const box=add(right,'div','option');
  const select=button(box,'',()=>{selected=i;markEdit();draw()});
  const top=add(select,'div','line');
  const name=add(top,'strong');
  const overall=add(top,'b');
  const summary=add(select,'span','summary');
  const method=note(box,'');
  const relink=button(box,'恢復自動試算',()=>{const o=offers[i];o.manual=false;invalidate(o);draw()});
  relink.hidden=true;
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
  return {box,method,relink,select,name,overall,summary,gain,cost,fields,delay,explanation,existing,plus,cardNote,details,card};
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
 '這是固定條件下的敏感度試算，不含遊戲內個人統計、觸發模擬或生存效益。試算在本機完成，瀏覽器可保留輸入，重新開啟時會用目前資料重算。'
])note(caveat,msg);

let mode=0,scope=0,selected=0,nextSlot=0,demo=true,edited=false,sets;
const points=rows.slice(0,5);
function markEdit(){edited=true}
function reset(example){
  autoFilled=false;
  points.forEach(r=>r.link=null);
  selectedPlan=0;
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
  o.manual=false;o.manualCost=false;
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
  markEdit();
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
  status.textContent=demo?(edited?'含示範數值 · 非實測':'教學示範 · 非實測'):'手動試算';
  legend.textContent='白線為原占比 · 選定 '+letters[selected];
  const tracked=syncRows();
  const linked=tracked.some(x=>x);
  const apply=linked&&!selectedPlan;
  const projected=tracked.map(x=>apply&&x?.t.learned?asText(x.result?.planGain):'');
  showPlan(selectedPlan);
  shareLabel.textContent=apply?'配點後 → 升級後':'原占比 → 升級後';
  legend.textContent=(apply?'白線為配點後占比':'白線為原占比')+' · 選定 '+letters[selected];
  talentHint.textContent=apply?'請填配點前傷害或占比。先調整已連動的技能，再選 A 或 B 比較一張強化牌。其餘來源固定。':'已含天賦的戰報維持原占比，選牌增幅仍使用目前配點。';
  if(!linked)talentHint.textContent='先到天賦樹配點，再選擇 A、B 或輸入技能全名。技能的學習節點尚未點選時，僅能預覽。';
  talentSummary.textContent='';
  talentNote.textContent='';
  let data;
  warn.textContent='';
  try{
    const keys=points.map(r=>r.label.value.trim().normalize('NFKC')).filter(Boolean);
    if(new Set(keys).size!==keys.length)throw Error('來源名稱重複，請確認每筆傷害只計算一次。');
    const ids=tracked.filter(Boolean).map(x=>x.s.id);
    if(new Set(ids).size<ids.length)throw Error('已重複連動同一招，請保留一筆。');
    if(tracked.some(x=>x&&!x.result))throw Error('請檢查共用能力值設定。');
    if(tracked.some((x,i)=>x&&!x.t.learned&&!empty(points[i].amount.value)))throw Error('有技能尚未點選學習節點，請先配點。');
    data=compute({talentGains:projected,mode:mode?'damage':'percent',amounts:points.map(r=>r.amount.value),
      total:totalField.input.value,seconds:secondsField.input.value,
      gains:offers.map(o=>o.gain.value),costs:offers.map(o=>o.cost.value)});
    if(mode&&data.sum==null)warn.textContent='請輸入同一目標範圍的總傷害，以計算占比和整體提升。';
    if(data.sum===0n)warn.textContent='總傷害為零，無法計算占比或相對提升。';
  }catch(err){warn.textContent=err.message}
  if(apply){
    const entered=tracked.some((x,i)=>x?.t.learned&&x.result?.factor!=null&&!empty(points[i].amount.value));
    talentSummary.textContent='配點整體 '+(entered?pct(data?.talentOverall,true):pending);
    if(entered&&data){
      const changes=tracked.flatMap((x,i)=>x?.t.learned&&data.initial[i]!=null&&x.result?.factor!=null?[x.s.name+' '+pct(data.initial[i])+' → '+pct(data.shares[i])]:[]);
      const delta=data.sum==null?'':' · 總傷 '+fmt(data.rawTotal)+' → '+fmt(data.sum);
      talentNote.textContent=changes.join(' · ')+delta;
      const jobs=new Set(tracked.filter(Boolean).map(x=>x.c.id)),spent=tracked.find(Boolean)?.t.spent;
      if(jobs.size===1&&spent&&data.talentOverall!=null)talentNote.textContent+=' · 平均每點天賦 '+pct(round(data.talentOverall,BigInt(spent)),true);
    }
  }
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
  if(input.closest('.hc-setup, .hc-talents'))return;
  points.forEach((row,i)=>{
    if(input!==row.label)return;
    row.link=null;
    if(offers[i]?.gain.dataset.source==='plan'){invalidate(offers[i]);resetFormula(offers[i]);offers[i].cost.value=''}
  });
  if(points.some(row=>row.amount===input)||
     input===totalField.input&&points.some(row=>!empty(row.amount.value)))delete sets[scope][mode?'percent':'damage'];
  offers.forEach((o,i)=>{
    if(input===o.gain||input===o.cost||input===rows[i].amount)selected=i;
    const method=o.gain.dataset.source;
    if(method==='card'&&o.card.contains(input)||
       (method==='cycle'||method==='ratio')&&o.details.contains(input)||
       method==='cycle'&&input===secondsField.input)invalidate(o);
    if(input===o.cost)o.manualCost=true;
    if(input===o.gain){
      o.manual=true;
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
function selectSkill(payload={}){
  const {name,job,slot}=payload;
  if(!name)return;
  if(demo&&!edited)reset(false);
  const label=[job,name].filter(Boolean).join('・');
  const previous=points.slice(0,2).findIndex(r=>r.label.value===label);
  const i=slot==='A'?0:slot==='B'?1:previous>=0?previous:nextSlot;
  nextSlot=1-i;selected=i;
  if(autoFilled&&!edited&&payload.skillId&&points[1-i].link?.skillId===payload.skillId)bind(1-i,{});
  bind(i,payload);markEdit();draw();
}
function bind(i,{name,job,jobId,skillId,params,gainPct,cost,mult,cd}){
  const label=[job,name].filter(Boolean).join('・');
  const offer=offers[i];
  points[i].link=jobId&&skillId?{jobId,skillId,params}:null;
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
  if(skillId)offer.gain.dataset.source='plan';
}
const report=el('details','report');
add(report,'summary','','進階試算 · 戰報占比與升級比較');
titleLine.after(pickers);
for(const child of [...root.children])if(child!==build)report.append(child);
root.append(report);
function requestStrike(jobId,skillId,params){projection?.request(jobId,skillId,params)}
window.HansCalc={selectSkill,focusSlot,connect,refresh,requestStrike,battle,boss:()=>battle(!!scope).boss};
reset(true);
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('skills',mountCalculator);
else mountCalculator();
