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
  const options={
    job:[['','全部'],...display.map(name=>[name,name])],
    lap:grades.map((name,i)=>[String(i+1),lapName(i+1)+'（'+name+'）']),
    difficulty:[['','未指定'],...Object.entries(difficulties).map(([value,label])=>[value,gradeName(label)])]
  };
  function bindSelect(select,items,current,apply,update){
    select.innerHTML=items.map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join('');
    select.value=current;
    select.onchange=()=>{apply(select.value,true);update()};
  }
  function bind(select,update){bindSelect(select,options.job,job,choose,update)}
  function setLap(value,save=false){
    if(!validLap(value))return;
    lap=Number(value);
    if(save)try{localStorage.setItem(lapKey,String(lap))}catch{}
  }
  function bindLap(select,update){bindSelect(select,options.lap,String(lap),setLap,update)}
  function setDifficulty(value,save=false){
    if(value!==''&&!Object.hasOwn(difficulties,value))return;
    difficulty=value;
    if(save)try{localStorage.setItem(difficultyKey,value)}catch{}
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
  return {label,format,picker,detail,bind,choose,setJob,restore,bindLap,setLap,level,preview,score,order,hint,options,
    category:createCardGS.cardCategory,effectTags:createCardGS.effectTags,
    get params(){return {lap:String(lap),difficulty:difficulty||'none',job:job||'all'}},
    gradeName,lapName,bindDifficulty,setDifficulty,get difficulty(){return difficulty},
    get difficultyTitle(){return difficulty?'副本 '+gradeName(difficulties[difficulty]):''},
    get summary(){return [this.lapTitle,this.difficultyTitle].filter(Boolean).join(' · ')},
    get lap(){return lap},get lapTitle(){return lapName(lap)+'（'+grades[lap-1]+'）'},get job(){return job}};
}
const cardEffects=[
  ['生存',/閃避|減傷|護甲|最大 HP|無敵|復活|護盾|致命傷害|受到傷害 -|受到的傷害 -|擋下/],
  ['回復',/回復|恢復|吸血/],['暴擊',/暴擊/],['反擊',/反擊|反彈|被打破|受到傷害時/],
  ['範圍',/範圍|公尺|濺射/],['控制',/暈眩|魅惑|凍結|冰凍|減速|緩速|定身/],
  ['傷害',/傷害 \+|造成|該次傷害|單次傷害|對頭目|傷害 ×/],
  ['技能',/急速|冷卻|詠唱|施放/],['移動',/移速|移動速度/],
  ['穿透',/穿透/],['六圍',/STR|AGI|DEX|VIT|INT|LUK/],['資源',/拾取|Zeny|尋寶率/],['屬性',/屬性傷害|鎧甲為/]
];

createCardGS.effectTags=function(c){
  const text=c.stats.join('、')+' '+c.effect;
  const tags=cardEffects.filter(([,rule])=>rule.test(text)).map(([tag])=>tag);
  return tags.length?tags:['其他'];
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
createCardGS.checks=function(root,title,names,onChange){
  const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  root.innerHTML='<strong>'+title+'</strong><div class="filter-options"><button type="button" aria-label="全部'+title+'" aria-pressed="true">全部</button>'+
    names.map(option=>{
      const [value,name]=Array.isArray(option)?option:[option,option];
      return '<label><input type="checkbox" value="'+escape(value)+'">'+escape(name)+'</label>';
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
  const tags=ordered(cards.flatMap(c=>c.tags||createCardGS.effectTags(c)),cardEffects.map(([name])=>name));
  return {
    chapter:createCardGS.checks(roots.chapter,'章節',chapters,onChange),
    categories:createCardGS.checks(roots.categories,'分類',categories,onChange),
    slot:createCardGS.checks(roots.slot,'部位',slots,onChange),
    tag:createCardGS.checks(roots.tag,'效果',tags,onChange)
  };
};
if(typeof module==='object'&&module.exports)module.exports=createCardGS;
