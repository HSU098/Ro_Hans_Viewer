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
   return {...c,category:c.category||gs.category(c),gs:v.scores,original:v.original,grade:v.tag,stats:splitStats(v.stats),skill,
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
 function heading(title,hint=''){
   return '<div class="cd-heading"><h3>'+escape(title)+'</h3>'+(hint?'<small>'+escape(hint)+'</small>':'')+'</div>';
 }
 const highlight=text=>escape(text).replace(/[×+−-]?\d+(?:\.\d+)?(?:%|倍|秒|層|擊|公尺|次)?/gu,'<b>$&</b>');
 // Keep the full effect text. Only label triggers that the card states explicitly.
 function ability(text,pending,limit=''){
   if(!text)return heading('特殊能力','卡面未列出');
   const [,name,body]=text.match(/^【([^】]+)】(.+)$/u)||[null,'',text];
   const trigger=body.match(/^((?:閃避或)?每(?:命中|被擊中|被攻擊|施放)?\s*\d+(?:\.\d+)?\s*(?:次命中|次|擊|秒)|(?:範圍技能|普通攻擊|普攻)?(?:暴擊|命中)時|命中(?=疊|[0-9])|成功閃避後|(?:受到致命傷害|受到傷害|被擊中|受擊|閃避|進場|擊殺敵人|擊殺|雙重施放)時)/u)?.[1];
   const description=body
     .replace(/^每(\d+)擊([\d.]+)公尺([\d.]+)倍，非頭目暈([\d.]+)秒$/u,
       '每 $1 擊對 $2 公尺內的敵人造成 $3 倍傷害。非頭目額外暈眩 $4 秒。')
     .replace(/^命中疊毒（最多(\d+)層、(\d+)秒），每層每秒([\d.]+)倍$/u,
       '命中時疊加中毒，最多 $1 層。每層每秒造成 $3 倍傷害，$2 秒內未續疊就會清空。');
   const caption=
     (name?'<strong>'+escape(name)+'</strong>':'')+
     (trigger?'<small>觸發 · '+escape(trigger)+'</small>':'')+
     (pending?'<small class="cd-pending">啟用待確認</small>':'');
   return '<section>'+heading('特殊能力',limit)+'<div class="cd-ability">'+
     (caption?'<div class="cd-caption">'+caption+'</div>':'')+
     '<p>'+highlight(description)+'</p></div></section>';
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
 // Use only this card's recorded tiers. A raid upgrade and a difficulty
 // may be adjacent in the source table, but are separate choices.
 function gradeButtons(gs,v){
   if(v.labels.length<2)return '';
   const rows=new Map(),current=v.labels[v.i];
   const levels=v.raid?gs.raidGrades.filter(d=>v.labels.includes(d.grade)):[];
   const button=(grade,text)=>'<button type="button" data-card-grade="'+escape(grade)+'" aria-pressed="'+
     (grade===current)+'">'+text+'</button>';
   for(const label of v.labels){
     if(levels.some(d=>d.grade===label))continue;
     const group=label.startsWith('副本+')?'副本強化':
       label.includes('+')?'改⁵ 強化':'原卡與改造';
     if(!rows.has(group))rows.set(group,[]);
     rows.get(group).push(button(label,escape(gs.gradeName(label))));
   }
   const picker=levels.length?'<div class="cd-raid-picker" role="group" aria-label="切換副本卡難度">'+
     levels.map(d=>button(d.grade,escape(d.label).replace(/ (I+|IV|V)$/,' <span>$1</span>'))).join('')+'</div>':'';
   return '<div class="cd-grades" role="group" aria-label="切換卡片等級">'+
     picker+[...rows].map(([name,buttons])=>'<div role="group" aria-label="'+name+'"'+
       (name==='副本強化'?' class="cd-raid-row"':'')+'>'+buttons.join('')+'</div>').join('')+'</div>';
 }
 function profile(c,gs,v,art,meta,raidName){
   const attributes=splitStats(v.stats).filter(Boolean);
   const treasure=attributes.some(s=>s.startsWith('尋寶率 '));
   const grade=v.labels[v.i],tier=v.raid&&gs.raidGrades.find(d=>d.grade===grade);
   const levels=tier?gs.raidProgress(c):[],i=levels.findIndex(d=>d.grade===grade);
   const previous=i>0?levels[i-1]:null;
   const baseline=previous?.label||'原卡';
   const cap=levels[i]?.cap;
   const limit=!cap?'':cap==='普通'?'七種難度的效果相同':
     cap==='地獄 V'?'最高收錄等級為地獄 V':(i>=levels.findIndex(d=>d.label===cap)?'已達卡面上限 · ':'')+cap+' 起效果相同';
   const badge=tier?'副本 · '+tier.label:gs.gradeName(grade);
   const info=raidName&&(tier||grade.startsWith('副本+'))?[c.rarity,c.slot,raidName]:meta;
   return '<section class="cd-profile"><div class="cd-head"><div class="cd-art">'+art+'</div>'+
     '<div class="cd-name"><div class="cd-id" aria-live="polite"><strong>'+escape(badge)+'</strong> #'+c.id+'</div>'+
     '<h2 id="title">'+escape(c.name)+'</h2><div class="cd-meta">'+info.filter(Boolean).map(escape).join(' · ')+'</div></div>'+
     gradeButtons(gs,v)+gs.detail(v.scores,previous?.scores||v.original,baseline)+'</div>'+
     '<section>'+heading('卡片素質',treasure?'尋寶率影響裝備品質，多張卡只取最高值。':'')+
     (attributes.length?stats({stats:attributes}):'')+
     (tier?statChanges(v.stats,previous?.stats||gs.level(c).stats,baseline):'')+'</section>'+
     ability(v.effect,c.mechanismPending,limit)+mythLink(c.id)+'</section>';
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
     const button=event.target.closest('button[data-card-grade]');
     if(!button||!panel.open||button.getAttribute('aria-pressed')==='true')return;
     const grade=button.dataset.cardGrade;
     const v=gs.preview(c,grade);
     if(v.labels[v.i]!==grade)return;
     const state=detailState(panel),top=panel.scrollTop;
     const atEnd=top>0&&panel.scrollHeight-top-panel.clientHeight<=1;
     const anchor=top&&!atEnd&&picker&&['.cd-supplement[open] .card-history','.cd-supplement','.drop-areas','.cd-sets'].find(selector=>
       root.querySelector(selector)?.getBoundingClientRect().top<=bar.parentElement.getBoundingClientRect().bottom+16);
     const before=anchor&&root.querySelector(anchor).getBoundingClientRect().top;
     const html=render(v);
     if(root.firstElementChild){
       const next=root.ownerDocument.createElement('div');
       next.innerHTML=html;
       root.querySelector('.cd-id strong').textContent=next.querySelector('.cd-id strong').textContent;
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
     restoreDetail(panel,state);
     panel.scrollTop=atEnd?panel.scrollHeight:anchor?top+root.querySelector(anchor).getBoundingClientRect().top-before:top;
     remember(grade);
   }
 }
 // Resolve a pair from the lead card's grade. A deep link may specify the
 // partner's exact grade, which must never change the lead card's values.
 function setEffects(c,gs,v,sets,cardName){
   const combos=sets.filter(s=>s.cards.includes(c.id));
   const title=heading('套裝效果',combos.length?combos.length+' 組':'未收錄套裝');
   const query=combos.length?'?'+escape(new URLSearchParams(gs.params)):'';
   const member=id=>{
     const name=escape(cardName(id)||'#'+id);
     return id===c.id?'<span class="cd-self">'+name+' · 本卡</span>':
       '<a href="./atlas.html#cards/'+id+query+'">'+name+'</a>';
   };
   return '<section class="cd-sets">'+title+combos.map(s=>{
     const pair=s.kind==='雙卡組合',main=s.cards[0];
     const lead=pair?(c.id===main?v:gs.preview({id:main})):null;
     const grade=lead?.labels[lead.i];
     const effect=pair?s.levels?.find(row=>row.level===grade)?.effect:null;
     const tiers=s.tiers.map(t=>'<div class="cd-tier"><dt>'+t.count+' '+escape(s.unit||'張')+'</dt>'+
       '<dd>'+highlight(pair?effect||'待確認':t.effect)+'</dd></div>').join('');
     const members='<div class="cd-members">'+s.cards.map(member).join('')+'</div>';
     return '<section class="cd-set"><div class="cd-set-name"><span>'+(pair?'雙卡套裝':'套裝')+'</span>'+
       '<h4>'+escape(s.name)+'</h4><a href="./sets.html#sets/'+escape(s.id)+'">套裝詳情 →</a></div>'+
       (pair?'<div class="cd-lead">主卡 · '+escape(cardName(main))+' · 預覽 '+escape(gs.gradeName(grade))+'</div>':'')+
       '<dl>'+tiers+'</dl>'+
       (s.note?'<div class="cd-set-note"><strong>備註</strong><span>'+escape(s.note)+'</span></div>':'')+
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
     (list?'<p>'+escape(c.effect)+'</p>':'')+'</div>':'';
   const source=list?'<div class="location"><span>'+icon('crown')+escape(c.boss)+'</span><span>'+icon('pin')+escape(c.stage)+'</span></div>':'';
   const title=href?'<h2><a href="'+href+'" aria-haspopup="dialog">'+escape(c.name)+'</a></h2>':'<h2><button data-card="'+c.id+'" aria-haspopup="dialog">'+escape(c.name)+'</button></h2>';
   const meta='<div class="card-meta">'+[c.slot,c.category,c.grade.replace(/^副本 · /,'')].map(s=>'<span>'+escape(s)+'</span>').join('')+badge(history,c.id)+'</div>';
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
       const raw=(params.get(key)||'').slice(0,key==='tag'?512:100);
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
     for(const key of ['rarity','chapter','region','categories','slot','tag']){
       for(const value of controls[key].value.split(',').filter(Boolean)){
         const label=escape(key==='chapter'?labels.get(value)||value:value);
         selected.push('<button type="button" data-filter="'+key+'" value="'+escape(value)+'" aria-label="移除'+label+'">'+label+' <span aria-hidden="true">×</span></button>');
       }
     }
     if(by('positive')?.checked)selected.push('<button type="button" data-filter="positive" aria-label="移除只看加成">只看加成 ×</button>');
     const phrase=by('proc-text')?.value.trim();
     if(phrase)selected.push('<button type="button" data-filter="proc-text" aria-label="移除特效搜尋">特效「'+escape(phrase)+'」 ×</button>');
     chips.hidden=!folded||!selected.length;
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
     folded=typeof value==='boolean'?value:!!window.matchMedia?.('(max-width: 720px)').matches;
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
   if([4458,27298,4995].includes(id))return '<a class="myth-ref" href="./myths.html#myths/judex">這次三倍來自卡片還是審判之光？ →</a>';
   if(id===4354||id===4148){
     const twin='<a class="myth-ref" href="./myths.html#myths/gemini">雙子星能複製哪些傷害？ →</a>';
     return id===4354?twin+' '+kielLink:twin;
   }
   if(id===4462)return '<a class="myth-ref" href="./myths.html#myths/mammoth">第 8 擊能觸發冰原踐踏嗎？ →</a>';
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
       '<a class="ch-link" href="./updates.html#news/'+encodeURIComponent(event.id)+'">查看 '+escape(event.version)+' 版本記錄 →</a></div></details>';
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
 return {defaultSort,atGrade,splitStats,stats,profile,bindGrades,setEffects,dropAreas,card,mount,replaceRows,showResults,favorites,historyData,cardHistory,cardSupplement,mythLink,detailState,restoreDetail};
})();
if(typeof module==='object'&&module.exports)module.exports=CardUI;
