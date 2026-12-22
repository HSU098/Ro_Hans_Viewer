'use strict';
// Each score belongs to a card, grade and job group.
function createCardGS(groups,data){
  const key='hans-card-job-v1';
  const lapKey='hans-card-lap-v1';
  const difficultyKey='hans-card-difficulty-v1';
  const difficulties={nightmare:'惡夢',hell1:'地獄',hell2:'地獄Ⅱ',hell3:'地獄Ⅲ',hell4:'地獄Ⅳ',hell5:'地獄Ⅴ'};
  const gradeName=label=>label==='地獄'?'地獄 I':label.startsWith('地獄')?'地獄 '+label.slice(2).normalize('NFKC'):label;
  const grades=['原卡','改','改²','改³','改⁴','改⁵'];
  const lapName=n=>'一二三四五六'[n-1]+'周目';
  // Display order differs from the score columns in JSON and CSV.
  const display=['近戰','魔法','遠程'];
  const index=new Map(groups.map(({name},i)=>[name,i]));
  const aliases=new Map(groups.flatMap(({name,jobs})=>[name,...jobs].map(job=>[job,name])));
  for(const all of ['','all','全部','全部職業'])aliases.set(all,'');
  const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  let job='',lap=1,difficulty='';
  const validLap=n=>/^[1-6]$/.test(String(n));
  function restore(){
    try{
      const previous=localStorage.getItem(key);
      job=aliases.get(previous)??'';
      const saved=localStorage.getItem(lapKey);
      lap=validLap(saved)?Number(saved):1;
      const selected=localStorage.getItem(difficultyKey);
      difficulty=Object.hasOwn(difficulties,selected)?selected:'';
    }catch{ /* Use only this page if preference storage is unavailable. */ }
  }
  restore();
  function setJob(name){job=aliases.get(name)??job}
  function choose(name){
    job=aliases.get(name)??'';
    try{localStorage.setItem(key,job)}catch{}
  }
  function bind(select,update){
    select.innerHTML='<option value="">全部</option>'+display.map(name=>
      '<option value="'+name+'">'+name+'</option>').join('');
    select.value=job;
    select.onchange=()=>{choose(select.value);update()};
  }
  function setLap(value,save=false){
    if(!validLap(value))return;
    lap=Number(value);
    if(save)try{localStorage.setItem(lapKey,String(lap))}catch{}
  }
  function bindLap(select,update){
    select.innerHTML=grades.map((name,i)=>'<option value="'+(i+1)+'">'+lapName(i+1)+'（'+name+'）</option>').join('');
    select.value=String(lap);
    select.onchange=()=>{setLap(select.value,true);update()};
  }
  function setDifficulty(value,save=false){
    if(value!==''&&!Object.hasOwn(difficulties,value))return;
    difficulty=value;
    if(save)try{localStorage.setItem(difficultyKey,value)}catch{}
  }
  function bindDifficulty(select,update){
    select.innerHTML='<option value="">未指定</option>'+Object.entries(difficulties).map(([value,label])=>
      '<option value="'+value+'">'+gradeName(label)+'</option>').join('');
    select.value=difficulty;
    select.onchange=()=>{setDifficulty(select.value,true);update()};
  }
  function level(c,i=0){
    const r=data.levels.rows[c.id];
    if(!r)return {labels:['補償卡'],stats:c.stats.join('、'),effect:c.effect};
    function read(v){
      let j=1;
      return typeof v==='string'?v:v[0].replaceAll('#',()=>v[j++][i]??'待確認');
    }
    return {labels:data.levels.tiers[r.levels],stats:read(r.stats),effect:read(r.effect)};
  }
  // Some cards have dungeon grades immediately after their original. Never equate an array offset with a lap.
  function preview(c){
    const r=data.levels.rows[c.id];
    const labels=r?data.levels.tiers[r.levels]:[];
    const raid=labels.includes('副本');
    const applyDifficulty=raid&&!!difficulty;
    const at=labels.indexOf(applyDifficulty?difficulties[difficulty]:grades[lap-1]);
    const i=Math.max(0,at);
    const value=level(c,i);
    const fallback=lap>1&&at<0;
    const tag=applyDifficulty?'副本 · '+gradeName(value.labels[i]):fallback&&raid?'副本 · 原卡':value.labels[i];
    return {...value,i,tag,fallback,raid,scores:data.gs.rows[c.id]?.[i]};
  }
  function score(scores){
    if(job)return scores?.[index.get(job)]??null;
    return scores?.length===groups.length&&scores.every(Number.isInteger)?Math.max(...scores):null;
  }
  function order(list,sort,getScores=c=>c.gs){
    if(sort!=='gs-asc'&&sort!=='gs-desc')return list;
    const values=new Map(list.map(c=>[c,score(getScores(c))]));
    return list.sort((a,b)=>{
      const x=values.get(a),y=values.get(b);
      if(x==null||y==null)return (x==null)-(y==null)||a.id-b.id;
      return (sort==='gs-desc'?y-x:x-y)||a.id-b.id;
    });
  }
  const hint=sort=>!job&&['gs-asc','gs-desc'].includes(sort)?'選「全部」時依三類中的最高 GS 排序。':'';
  function format(scores){
    const values=job?[scores?.[index.get(job)]]:scores;
    if(!values||values.length!==(job?1:groups.length)||!values.every(Number.isInteger))return '待確認';
    const lo=Math.min(...values),hi=Math.max(...values);
    return lo===hi?String(lo):lo+'–'+hi;
  }
  const label=scores=>'GS '+format(scores);
  const picker='<label class="gs-choice">GS 類型<select id="detail-job" aria-label="卡片 GS 類型"></select></label>';
  function detail(scores,original){
    const row=display.map(name=>{
      const i=index.get(name);
      const value=scores?.[i],base=original?.[i];
      const delta=Number.isInteger(value)&&Number.isInteger(base)?value-base:null;
      return '<div'+(job===name?' class="chosen"':'')+'>'+escape(name)+'<b>'+(value??'待確認')+'</b>'+
       (original?'<small>'+(delta===null?'待確認':(delta>=0?'+':'')+delta)+'</small>':'')+'</div>';
    }).join('');
    return '<div class="gs-box"><div class="gs-total"><strong>單卡 '+label(scores)+'</strong><span>'+escape(job||'全部')+'</span></div>'+
      '<div class="gs-breakdown">'+row+'</div><small>'+(original?'增減值與同類型原卡比較。':'')+'依 HANS 公開公式推算，未計整件裝備加成。</small></div>';
  }
  return {label,format,picker,detail,bind,choose,setJob,restore,bindLap,setLap,level,preview,score,order,hint,
    get params(){return {lap:String(lap),difficulty:difficulty||'none',job:job||'all'}},
    gradeName,bindDifficulty,setDifficulty,get difficulty(){return difficulty},
    get summary(){return this.lapTitle+(difficulty?' · 副本 '+gradeName(difficulties[difficulty]):'')},
    get lap(){return lap},get lapTitle(){return lapName(lap)+'（'+grades[lap-1]+'）'},get job(){return job}};
}
if(typeof module==='object'&&module.exports)module.exports=createCardGS;
