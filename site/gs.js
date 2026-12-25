'use strict';
// Each score belongs to a card, grade and job group.
function createCardGS(groups,data,remember=true,defaultLap=1){
  const key='hans-card-job-v1';
  const lapKey='hans-card-lap-v1';
  const difficultyKey='hans-card-difficulty-v1';
  const difficulties={normal:'副本',nightmare:'惡夢',hell1:'地獄',hell2:'地獄Ⅱ',hell3:'地獄Ⅲ',hell4:'地獄Ⅳ',hell5:'地獄Ⅴ'};
  const gradeName=label=>label==='地獄'?'地獄 I':label.startsWith('地獄')?'地獄 '+label.slice(2).normalize('NFKC'):label;
  // Normal is a real card grade. An empty list filter still means 未指定.
  const raidGrades=Object.entries(difficulties).map(([id,grade])=>({
    id,grade,label:id==='normal'?'普通':gradeName(grade)
  }));
  const raidLabel=id=>raidGrades.find(d=>d.id===id)?.label;
  const grades=['原卡','改','改²','改³','改⁴','改⁵'];
  const lapName=n=>'一二三四五六'[n-1]+'周目';
  // Display order differs from the score columns in JSON and CSV.
  const display=['近戰','魔法','遠程'];
  const index=new Map(groups.map(({name},i)=>[name,i]));
  const aliases=new Map(groups.flatMap(({name,jobs})=>[name,...jobs].map(job=>[job,name])));
  for(const all of ['','all','全部','全部職業'])aliases.set(all,'');
  const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  let job='',lap=defaultLap,difficulty='';
  const caps=new Map(createCardGS.gradeCaps(data?.levels?.tiers||[]).map(cap=>[cap.value,cap]));
  const parseLap=n=>caps.has(n)?n:/^[1-6]$/.test(String(n))?Number(n):null;
  function restore(){
    if(!remember){job='';lap=defaultLap;difficulty='';return}
    try{
      const previous=localStorage.getItem(key);
      job=aliases.get(previous)??'';
      const saved=localStorage.getItem(lapKey);
      lap=parseLap(saved)??defaultLap;
      const selected=localStorage.getItem(difficultyKey);
      difficulty=Object.hasOwn(difficulties,selected)?selected:'';
    }catch{ /* Use only this page if preference storage is unavailable. */ }
  }
  restore();
  function setJob(name){job=aliases.get(name)??job}
  function choose(name){
    job=aliases.get(name)??'';
    if(remember)try{localStorage.setItem(key,job)}catch{}
  }
  const options={
    job:[['','全部'],...display.map(name=>[name,name])],
    lap:[...grades.map((name,i)=>[String(i+1),lapName(i+1)+'（'+name+'）']),
      ...Array.from(caps.values(),cap=>[cap.value,cap.label])],
    difficulty:[['','未指定'],...raidGrades.map(d=>[d.id,d.label])]
  };
  function bindSelect(select,items,current,apply,update){
    select.innerHTML=items.map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join('');
    select.value=current;
    select.onchange=()=>{apply(select.value,true);update()};
  }
  function bind(select,update){bindSelect(select,options.job,job,choose,update)}
  function setLap(value,save=false){
    const next=parseLap(value);
    if(next===null)return;
    lap=next;
    if(remember&&save)try{localStorage.setItem(lapKey,String(lap))}catch{}
  }
  function bindLap(select,update){bindSelect(select,options.lap,String(lap),setLap,update)}
  function setDifficulty(value,save=false){
    if(value!==''&&!Object.hasOwn(difficulties,value))return;
    difficulty=value;
    if(remember&&save)try{localStorage.setItem(difficultyKey,value)}catch{}
  }
  function bindDifficulty(select,update){bindSelect(select,options.difficulty,difficulty,setDifficulty,update)}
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
  function preview(c,requestedGrade){
    const r=data.levels.rows[c.id];
    const labels=r?data.levels.tiers[r.levels]:[];
    const raid=labels.includes('副本');
    const applyDifficulty=raid&&!!difficulty;
    const cap=caps.get(lap);
    const at=applyDifficulty?labels.indexOf(difficulties[difficulty]):
      cap?(cap.indices[r?.levels]??-1):labels.indexOf(grades[lap-1]);
    // A card link can pin one exact grade without changing the list filter.
    const exact=labels.indexOf(requestedGrade);
    const i=exact>=0?exact:Math.max(0,at);
    const value=level(c,i);
    const fallback=exact<0&&lap!==1&&at<0;
    const tag=exact>=0?gradeName(value.labels[i]):applyDifficulty?'副本 · '+raidLabel(difficulty):fallback&&raid?'副本 · 原卡':value.labels[i];
    const scores=data.gs.rows[c.id];
    return {...value,i,tag,fallback,raid,scores:scores?.[i],original:i?scores?.[0]:null};
  }
  // Compare only actual difficulty records, never adjacent upgrade rows.
  const progress=new Map();
  function raidProgress(c){
    if(progress.has(c.id))return progress.get(c.id);
    const r=data.levels.rows[c.id],labels=r&&data.levels.tiers[r.levels];
    if(!labels?.includes('副本'))return [];
    const rows=raidGrades.filter(d=>labels.includes(d.grade)).map(d=>{
      const {stats,effect,scores}=preview(c,d.grade);
      return {...d,stats,effect,scores};
    });
    const last=rows.at(-1).effect;
    const cap=last&&rows.length===raidGrades.length?
      rows.find((_,i)=>rows.slice(i).every(x=>x.effect===last)).label:'';
    for(const row of rows)row.cap=cap;
    progress.set(c.id,rows);
    return rows;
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
  // With 全部 selected, start with the series used for the list's best score.
  function series(scores){
    return job||display.find(name=>scores?.[index.get(name)]===score(scores))||display[0];
  }
  function detail(scores,original,baseline='原卡'){
    const row=display.map(name=>{
      const i=index.get(name);
      const value=scores?.[i],base=original?.[i];
      const delta=Number.isInteger(value)&&Number.isInteger(base)?value-base:null;
      return '<button type="button" data-series="'+name+'" data-column="'+i+'" aria-pressed="'+(series(scores)===name)+'">'+escape(name)+' GS <b>'+(value??'待確認')+'</b>'+
       (original?'<small>較'+escape(baseline)+' '+(delta===null?'待確認':(delta>=0?'+':'')+delta)+'</small>':'')+'</button>';
    }).join('');
    return '<div class="gs-breakdown" role="group" aria-label="選擇系列，查看各階 GS 推估值">'+row+'</div>';
  }
  return {label,format,detail,series,seriesIndex:name=>index.get(name),bind,choose,setJob,restore,bindLap,setLap,level,preview,score,order,hint,options,
    category:createCardGS.cardCategory,effectTags:createCardGS.effectTags,
    get params(){return {lap:String(lap),difficulty:difficulty||'none',job:job||'all'}},
    capNote:(id,i)=>data.levels.limits?.[id]?.[i]||'',gradeName,raidGrades,raidProgress,lapName,bindDifficulty,setDifficulty,get difficulty(){return difficulty},
    get difficultyTitle(){return difficulty?'副本 '+raidLabel(difficulty):''},
    get summary(){return [this.lapTitle,this.difficultyTitle].filter(Boolean).join(' · ')},
    get lap(){return lap},get job(){return job},
    get lapTitle(){return caps.has(lap)?caps.get(lap).label+'，各卡取最高等級':lapName(lap)+'（'+grades[lap-1]+'）'}};
}
// Resolve each ordinary enhancement by its label. A tier may also contain
// unrelated 副本+N rows and raid difficulties, or skip an enhancement.
createCardGS.gradeCaps=function(tiers){
  const indices=tiers.map(labels=>labels.indexOf('改⁵'));
  return Array.from({length:5},(_,i)=>{
    const n=i+1,grade='改⁵+'+n;
    tiers.forEach((labels,t)=>{
      const at=labels.indexOf(grade);
      if(at>=0)indices[t]=at;
    });
    return {value:'plus'+n,label:grade+' 以下',indices:[...indices]};
  });
};
// Only the labels printed on the card belong to the attribute filter.
// Keep conditions and skill names in the separate effect text search.
const commonEffects=new Set(['傷害','詠唱速度','最大 HP','閃避','暴擊率','暴擊傷害','雙重施放機率',
 '對頭目與菁英傷害','對頭目與不死系傷害','中毒、燃燒與流血傷害']);
const cardEffects=[...commonEffects,'急速','穿透機率','技能範圍','投射物速度','命中暈眩機率',
 '減傷','護甲','移動速度','每秒回復 HP','移動時每秒回復 HP',
 '站定時每秒回復 HP','每局滿血復活','肉的回復量','STR','AGI','VIT','INT','DEX','LUK','尋寶率','拾取範圍','Zeny','經驗值'];
createCardGS.effectTags=function(c,positive=false){
  const tags=new Set();
  for(const text of c.stats){
    const m=text.match(/^(.+?) ([+−-]?)(\d+(?:\.\d+)?)(?:%| 次)?$/u);
    if(m&&(!positive||!['−','-'].includes(m[2])&&Number(m[3])>0))tags.add(m[1]);
  }
  return [...tags];
};
// A card has one display group. Explicit sources override the album rarity.
createCardGS.cardCategories=['一般 BOSS 卡','英雄卡','副本卡','小王卡','特殊機制卡','世界王卡','隱藏王卡','節慶卡','一般卡','補償卡'];
createCardGS.cardCategory=function({sources=[],rarity,raidStage}){
  if(sources.includes('特殊機制'))return '特殊機制卡';
  if(raidStage||sources.includes('副本'))return '副本卡';
  if(sources.includes('英雄'))return '英雄卡';
  if(sources.includes('世界王'))return '世界王卡';
  if(sources.some(v=>v.startsWith('節慶')))return '節慶卡';
  if(sources.includes('隱藏王')||rarity==='隱藏王')return '隱藏王卡';
  if(rarity==='MVP')return '一般 BOSS 卡';
  if(rarity==='小王')return '小王卡';
  if(rarity==='補償卡')return '補償卡';
  return '一般卡';
};
// Render album values only. Shared URLs can select existing options, never add new ones.
createCardGS.checks=function(root,title,names,onChange,common){
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  root.innerHTML='<strong>'+title+'</strong><div class="filter-options"><button type="button" aria-label="全部'+title+'" aria-pressed="true">全部</button>'+
    names.map(option=>{
      const [value,name]=Array.isArray(option)?option:[option,option];
      const extra=common&&!common.has(value)?' class="extra-effect"':'';
      return '<label'+extra+'><input type="checkbox" value="'+escape(value)+'">'+escape(name)+'</label>';
    }).join('')+'</div>';
  const boxes=Array.from(root.querySelectorAll('input'));
  const clear=root.querySelector('button');
  const update=()=>clear?.setAttribute('aria-pressed',String(!boxes.some(b=>b.checked)));
  const filter={
    get value(){return boxes.filter(b=>b.checked).map(b=>b.value).join(',')},
    set value(raw){
      const selected=new Set((raw||'').split(','));
      for(const box of boxes)box.checked=selected.has(box.value);
      update();
    }
  };
  if(clear)clear.onclick=()=>{filter.value='';onChange()};
  root.onchange=()=>{update();onChange()};
  return filter;
};
// Both catalogues place shared options in the same order. Keep any new album values at the end.
createCardGS.cardFilters=function(roots,cards,chapters,onChange){
  const ordered=(values,order)=>{
    const present=new Set(values);
    return [...new Set([...order,...present])].filter(name=>present.has(name));
  };
  const categories=ordered(cards.map(c=>c.category||createCardGS.cardCategory(c)),createCardGS.cardCategories);
  const slots=ordered(cards.map(c=>c.slot),['武器','盾','頭飾','盔甲','披風','鞋','飾品','任何部位']);
  const tags=ordered(cards.flatMap(c=>createCardGS.effectTags(c)),cardEffects);
  return {
    chapter:createCardGS.checks(roots.chapter,'章節',chapters,onChange),
    categories:createCardGS.checks(roots.categories,'分類',categories,onChange),
    slot:createCardGS.checks(roots.slot,'部位',slots,onChange),
    tag:createCardGS.checks(roots.tag,'效果',tags,onChange,commonEffects)
  };
};
if(typeof module==='object'&&module.exports)module.exports=createCardGS;
