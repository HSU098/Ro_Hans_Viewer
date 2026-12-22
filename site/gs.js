'use strict';
// Scores are per card and grade. Compare each job to its own original card.
function createCardGS(groups){
  const key='hans-card-job-v1';
  const index=new Map(groups.flatMap(({jobs},i)=>jobs.map(name=>[name,i])));
  const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  let job='';
  function restore(){
    try{
      const previous=localStorage.getItem(key);
      job=index.has(previous)?previous:'';
    }catch{ /* Use only this page if preference storage is unavailable. */ }
  }
  restore();
  function choose(name){
    job=index.has(name)?name:'';
    try{localStorage.setItem(key,job)}catch{}
  }
  function bind(select,update){
    select.innerHTML='<option value="">全部職業</option>'+groups.map(g=>
      '<optgroup label="'+escape(g.name)+'">'+g.jobs.map(j=>'<option>'+escape(j)+'</option>').join('')+'</optgroup>'
    ).join('');
    select.value=job;
    select.onchange=()=>{choose(select.value);update()};
  }
  function format(scores){
    const values=job?[scores?.[index.get(job)]]:scores;
    if(!values||values.length!==(job?1:groups.length)||!values.every(Number.isInteger))return '待確認';
    const lo=Math.min(...values),hi=Math.max(...values);
    return lo===hi?String(lo):lo+'–'+hi;
  }
  const label=scores=>'GS '+format(scores);
  const picker='<label class="gs-choice">GS 職業<select id="detail-job" aria-label="卡片 GS 職業"></select></label>';
  function detail(scores,original){
    const row=groups.map(({name},i)=>{
      const value=scores?.[i],base=original?.[i];
      const delta=Number.isInteger(value)&&Number.isInteger(base)?value-base:null;
      return '<div'+(index.get(job)===i?' class="chosen"':'')+'>'+escape(name)+'<b>'+(value??'待確認')+'</b>'+
       (original?'<small>'+(delta===null?'待確認':(delta>=0?'+':'')+delta)+'</small>':'')+'</div>';
    }).join('');
    return '<div class="gs-box"><div class="gs-total"><strong>單卡 '+label(scores)+'</strong><span>'+escape(job||'全部職業')+'</span></div>'+
      '<div class="gs-breakdown">'+row+'</div><small>'+(original?'增減值與同職業原卡比較。':'')+'依 HANS 公開公式推算，未計整件裝備加成。</small></div>';
  }
  return {label,format,picker,detail,bind,choose,restore,get job(){return job}};
}
if(typeof module==='object'&&module.exports)module.exports=createCardGS;
