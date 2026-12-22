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
   return {...c,category:c.category||gs.category(c),gs:v.scores,original:v.i?c.gs:null,grade:v.tag,stats:splitStats(v.stats),skill,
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
 function card(c,{art,gs,list=false,stars=new Set(),href}){
   function star(c){
     const on=stars.has(c.id),text=(on?'取消收藏':'收藏')+c.name;
     return '<button class="favorite" data-star="'+c.id+'" aria-pressed="'+on+'" aria-label="'+escape(text)+'" title="'+escape(text)+'">'+icon('star')+'</button>';
   }
   const scoreBadge=c=>'<b class="gs-badge" data-score="'+c.id+'">'+gs.label(c.gs)+'</b>';
   const description=c.hasEffect?'<div class="ability"><h3>'+icon('spark')+escape(c.skill)+(c.mechanismPending?' · 啟用待確認':'')+'</h3>'+
     (list?'<p>'+escape(c.effect)+'</p>':'')+'</div>':'';
   const source=list?'<div class="location"><span>'+icon('crown')+escape(c.boss)+'</span><span>'+icon('pin')+escape(c.stage)+'</span></div>':'';
   const title=href?'<h2><a href="'+href+'" aria-haspopup="dialog">'+escape(c.name)+'</a></h2>':'<h2><button data-card="'+c.id+'" aria-haspopup="dialog">'+escape(c.name)+'</button></h2>';
   const meta='<div class="card-meta">'+[c.slot,c.category,c.grade.replace(/^副本 · /,'')].map(s=>'<span>'+escape(s)+'</span>').join('')+'</div>';
   return '<article><div class="card-head">'+art+title+scoreBadge(c)+meta+'</div>'+star(c)+stats(c)+
     (description||source?'<div class="card-extra">'+description+source+'</div>':'')+'</article>';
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
       const raw=(params.get(key)||'').slice(0,100);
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
     return [showLap&&gs.lapTitle,showDifficulty&&gs.difficultyTitle].filter(Boolean).join(' · ');
   }
   const fold=by('fold-filters');
   fold.onclick=()=>{
     const collapsed=filters.classList.toggle('folded');
     fold.setAttribute('aria-expanded',String(!collapsed));
     fold.textContent=collapsed?'展開篩選':'收合篩選';
   };
   return {controls,sync,load,restore,job};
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
 return {defaultSort,atGrade,splitStats,stats,card,mount,favorites};
})();
if(typeof module==='object'&&module.exports)module.exports=CardUI;
