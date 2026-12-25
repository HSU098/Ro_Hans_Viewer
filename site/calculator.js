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
let api,projection;
const build=add(root,'div','build');
root.prepend(build);
const setup=add(build,'div','setup');
const buildTitle=add(setup,'div','head');
add(buildTitle,'h2','','預估DPS');
add(setup,'p','mini','暫停更新，原有設定與功能保留。實際 DPS 請以遊戲內測試為準。');
let battleMode='normal';
const battle=(boss=false)=>HansGear.battle({mode:battleMode,boss});
const talentBox=add(setup,'div','talents');
const talentLine=add(talentBox,'div','line');
const talentHeading=add(talentLine,'strong');
const editTree=add(talentLine,'a','','調整配點 →');editTree.href='#talents';
editTree.onclick=()=>window.HansTalents.useJob(window.HansTalents.job());
const forecast=add(setup,'div','forecast');
function connect(source){
  api=source;
  api.battle=battle;
  api.setBattle=mode=>{battleMode=mode;refresh()};
  const gearPanel=add(setup,'div','cards');
  gearPanel.id='gear';gearPanel.hidden=true;
  const cardPanel=add(setup,'div','cards');
  if(api.dungeonsOnly){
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
    const helpers=setup.querySelectorAll('.hs');
    setup.append(...helpers);
  }
}
function snapshot(){
  return {job:window.HansTalents.job(),battle:battleMode,
    projection:projection.snapshot(),outfit:api.outfit.snapshot()};
}
function restore(state){
  if(!state||typeof state!=='object')return;
  if(api.jobs.some(j=>j.id===state.job))window.HansTalents.useJob(state.job);
  battleMode=HansGear.modes.some(m=>m.id===state.battle)?state.battle:'normal';
  projection.restore(state.projection);
  api.outfit.sync(window.HansTalents.job(),battle().id);
  api.outfit.restore(state.outfit,false);
  refresh();
}
function refresh(){
  if(!api)return;
  api.outfit?.sync(window.HansTalents.job(),battleMode);
  const options=api.linksForJob(),job=options[0]?.c,spent=options[0]?.t.spent||0;
  if(!job)return;
  talentHeading.textContent='天賦連動 · '+(job?.name||'')+'職業線 '+spent+' 點'+(spent?'':' · 尚未配點');
  projection?.refresh(job,options);
}
function requestStrike(jobId,skillId,params){projection?.request(jobId,skillId,params)}
window.HansCalc={connect,refresh,quick:()=>api?.quick,requestStrike,battle,boss:()=>projection?.current()?.boss??battle().boss};
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('skills',mountCalculator);
else mountCalculator();
