'use strict';
const defaultBossSort='gs-desc';
const words = v => String(v).normalize('NFKC').toLowerCase().replace(/[\s・·●．，、]/gu, '');
function findCards(cards, {q='',chapter='',rarity='',slot='',tag='',sort=defaultBossSort,saved=null,categories=''}={},gs) {
  const [types,chapters,ranks,slots,tags]=[categories,chapter,rarity,slot,tag].map(v=>v?new Set(v.split(',')):null);
  const terms=q.trim().split(/\s+/u).map(words).filter(Boolean);
  const result=cards.filter(c=>{
    if ((saved && !saved.has(c.id)) || (chapters && !c.chapters.some(x=>chapters.has(x))) ||
        (ranks && !ranks.has(c.rarity) && !(ranks.has('副本')&&c.chapters.includes('遠征副本'))) ||
        (slots && !slots.has(c.slot)) || (tags && !c.tags.some(x=>tags.has(x)))) return false;
    if(types&&!types.has(c.category))return false;
    const haystack=words([c.id,c.name,c.boss,...c.chapters,c.rarity,c.category,c.slot,c.grade,c.stage,c.skill,c.effect,c.monsterId,c.note,...c.stats,...c.tags].join(' '));
    return terms.every(t=>haystack.includes(t));
  });
  if(sort==='id') return result.sort((a,b)=>a.id-b.id);
  if(sort==='slot'||sort==='name') return result.sort((a,b)=>a[sort].localeCompare(b[sort],'zh-Hant-TW'));
  if(gs)return gs.order(result,sort);
  return result;
}
function bossAtGrade(c,gs){
 const v=gs.preview(c);
 const special=v.effect.match(/^【([^】]+)】(.+)$/u);
 const skill=special?.[1]??(v.effect?'特殊效果':v.tag+'屬性');
 // An attribute name can itself contain 、 as in 中毒、燃燒與流血傷害.
 return {...c,gs:v.scores,original:v.i?c.gs:null,grade:v.tag,stats:v.stats.split(/(?<=[%\d次])、/u),skill,
   hasEffect:!!v.effect,effect:special?.[2]||v.effect||v.stats};
}
if(typeof module!=='undefined') module.exports={findCards,bossAtGrade};
if(typeof document!=='undefined') launch();
function launch(){
 const by=id=>document.getElementById(id);
 const {cards:base,version,verified,source,groups}=JSON.parse(by('catalog').textContent);
 const gs=createCardGS(groups,JSON.parse(by('boss-levels').textContent));
 const url=new URL(location.href);
 gs.setJob(url.searchParams.get('job'));
 gs.setLap(url.searchParams.get('lap'));
 gs.setDifficulty(url.searchParams.get('difficulty')==='none'?'':url.searchParams.get('difficulty'));
 let cards=base,appliedGrade='',preferredDifficulty=gs.difficulty;
 const filters=by('filters'),results=by('results'),panel=by('panel');
 const icon=n=>'<svg aria-hidden="true" class="ic"><use href="#i-'+n+'"/></svg>';
 const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const storageKey='hans-boss-cards-v1';
 const limit=18;
 let page=Math.max(1,parseInt(url.searchParams.get('page'),10)||1);
 const canDisplay=HansPortraits.supported();
 let stars=new Set(),temporary=false,starred=false,list=false,toastTimer;
 try{
   const prior=JSON.parse(localStorage.getItem(storageKey)||'[]');
   if(Array.isArray(prior))stars=new Set(prior.filter(id=>cards.some(c=>c.id===id)));
 }catch{temporary=true}
 function notify(text){
   by('notice').textContent=text;
   clearTimeout(toastTimer);
   toastTimer=setTimeout(()=>{by('notice').textContent=''},2400);
 }
 const pressed=(id,on)=>by(id).setAttribute('aria-pressed',String(on));
 by('version').textContent='HANS V'+version;
 by('date').textContent=verified+' 核對';
 function choices(id,title,options,initial,apply){
   const root=by(id);
   root.innerHTML='<strong>'+title+'</strong><div class="filter-options">'+options.map(([value,label])=>
     '<label><input type="radio" name="'+id+'" value="'+escape(value)+'">'+escape(label)+'</label>'
   ).join('')+'</div>';
   const radios=Array.from(root.querySelectorAll('input'));
   const group={
     get value(){return radios.find(r=>r.checked)?.value??''},
     set value(value){
       const radio=radios.find(r=>r.value===String(value));
       if(radio)radio.checked=true;
     }
   };
   group.value=initial;
   root.onchange=()=>{apply?.(group.value);refresh()};
   return group;
 }
 const lap=choices('lap','一般周目',gs.options.lap.map(([value])=>[value,gs.lapName(value)]),
   gs.lap,value=>gs.setLap(value,true));
 const difficulty=choices('difficulty','副本難度',gs.options.difficulty,gs.difficulty,value=>{
   preferredDifficulty=value;
   gs.setDifficulty(value,true);
 });
 const job=choices('gs-job','GS 類型',gs.options.job,gs.job,gs.choose);
 const controls={
   ...createCardGS.cardFilters({
     chapter:by('chapter'),categories:by('card-groups'),slot:by('slot'),tag:by('tag')
   },base,['第一章','第二章','第三章','第四章','第五章','遠征副本'],()=>refresh()),
   rarity:createCardGS.checks(by('rarity'),'卡冊',['MVP','小王','隱藏王'],()=>refresh()),
   q:by('q'),sort:choices('sort','排序',[
     ['gs-desc','GS 高到低'],['gs-asc','GS 低到高'],['chapter','依章節'],['id','依編號'],['name','依卡名'],['slot','依部位']
   ],defaultBossSort)
 };
 const active=Object.keys(controls);
 const params=url.searchParams;
 if(params.get('rarity')==='副本'){
   params.set('categories','副本卡');params.delete('rarity');
 }
 for(const k of active){
   const v=params.get(k);
   if(v)controls[k].value=v.slice(0,100);
 }
 function syncBranches(categories){
   const selected=categories?categories.split(','):[];
   const raid=selected.includes('副本卡');
   const showLap=!selected.length||selected.some(name=>name!=='副本卡');
   const showDifficulty=!selected.length||raid;
   by('lap').hidden=!showLap;
   by('difficulty').hidden=!showDifficulty;
   by('difficulty').querySelector('label').hidden=raid;
   // Use the first dungeon tier for an explicit raid filter without overwriting the shared preference.
   gs.setDifficulty(preferredDifficulty||(raid?'nightmare':''));
   difficulty.value=gs.difficulty;
   if(appliedGrade!==gs.summary){
     cards=base.map(c=>bossAtGrade(c,gs));
     appliedGrade=gs.summary;
   }
   return [showLap&&gs.lapTitle,showDifficulty&&gs.difficultyTitle].filter(Boolean).join(' · ');
 }
 const gradeQuery=()=>new URLSearchParams(gs.params).toString();
 function setURL(hash=''){
   const clean=new URL(location.href);
   clean.search=gradeQuery();
   if(page>1)clean.searchParams.set('page',String(page));
   for(const key of active){
     const v=controls[key].value.trim();
     if(v && !(key==='sort' && v===defaultBossSort))clean.searchParams.set(key,v);
   }
   clean.hash=hash;
   try{history.replaceState(null,'',clean)}catch{}
 }
 const art=c=>!canDisplay?'':c.image?'<span class="picture card" data-photo="'+c.id+'"></span>':'<span class="picture card">原卡圖待確認</span>';
 function images(root,detail=false){
   if(!canDisplay)return;
   for(const holder of root.querySelectorAll('[data-photo]')){
     const c=cards.find(t=>t.id===Number(holder.dataset.photo));
     const info={path:'cards/'+c.id+'.png',size:c.image,card:true,alt:c.name};
     HansPortraits.mount(holder,info,holder.clientWidth,holder.clientHeight,!detail);
   }
 }
 const scoreBadge=c=>'<b class="gs-badge" data-score="'+c.id+'">'+gs.label(c.gs)+'</b>';
 const labels=c=>'<div class="labels"><span>'+escape(c.chapter)+'</span><span>'+escape(c.slot)+'</span><span class="rank'+(c.rarity==='小王'?' mini':'')+'">'+escape(c.rarity)+'</span><span>'+escape(c.category)+'</span><span>'+escape(c.grade)+'</span>'+scoreBadge(c)+'</div>';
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
 function resultCard(c){
   const description=c.hasEffect?'<div class="ability"><h3>'+icon('spark')+escape(c.skill)+'</h3>'+
     (list?'<p>'+escape(c.effect)+'</p>':'')+'</div>':'';
   const source=list?'<div class="location"><span>'+icon('crown')+escape(c.boss)+'</span><span>'+icon('pin')+escape(c.stage)+'</span></div>':'';
   const title='<h2><button data-card="'+c.id+'" aria-haspopup="dialog">'+escape(c.name)+'</button></h2>';
   const meta='<div class="card-meta">'+[c.slot,c.category,c.grade.replace(/^副本 · /,'')].map(s=>'<span>'+escape(s)+'</span>').join('')+'</div>';
   return '<article><div class="card-head">'+art(c)+title+scoreBadge(c)+meta+'</div>'+star(c)+stats(c)+
     (description||source?'<div class="card-extra">'+description+source+'</div>':'')+'</article>';
 }
 function updateScores(){
   for(const badge of document.querySelectorAll('[data-score]')){
     badge.textContent=gs.label(cards.find(c=>c.id===Number(badge.dataset.score))?.gs);
   }
 }
 function star(c){
   const on=stars.has(c.id),text=(on?'取消收藏':'收藏')+c.name;
   return '<button class="favorite" data-star="'+c.id+'" aria-pressed="'+on+'" aria-label="'+escape(text)+'" title="'+escape(text)+'">'+icon('star')+'</button>';
 }
 function render(){
   const query=Object.fromEntries(active.map(k=>[k,controls[k].value]));
   const summary=syncBranches(query.categories);
   const all=findCards(cards,query,gs),liked=all.filter(c=>stars.has(c.id)),shown=starred?liked:all;
   const pageCount=Math.max(1,Math.ceil(shown.length/limit));
   page=Math.min(page,pageCount);
   const start=(page-1)*limit,visible=shown.slice(start,start+limit);
   by('total').textContent=all.length;
   by('saved').textContent=liked.length;
   pressed('starred',starred);pressed('all',!starred);
   pressed('grid',!list);pressed('list',list);
   results.classList.toggle('compact',list);
   by('status').textContent=(shown.length?'顯示 '+(start+1)+'–'+(start+visible.length)+' 張，共 '+shown.length+' 張':'沒有符合條件的王卡')+
     (shown.length?' · '+summary+' · GS 推算值。'+gs.hint(query.sort):'')+(!canDisplay?'　此瀏覽器不支援無憑證圖像。':'');
   results.innerHTML=visible.map(resultCard).join('');
   images(results);
   by('pager').innerHTML=pageCount>1?'<button class="btn" data-step="-1" '+(page===1?'disabled':'')+'>上一頁</button><span>'+page+' / '+pageCount+'</span><button class="btn" data-step="1" '+(page===pageCount?'disabled':'')+'>下一頁</button>':'';
   by('empty').hidden=!!shown.length;
   const none=starred&&!stars.size;
   by('empty').querySelector('h2').textContent=none?'還沒有收藏卡片':'找不到符合條件的卡片';
   by('empty').querySelector('p').textContent=none?'點選卡片右上角的星星，即可加入收藏。':'試試看其他關鍵字，或清除篩選條件。';
   by('clear').textContent=none?'查看全部卡片':'清除篩選';
 }
 function toggle(id){
   if(stars.has(id))stars.delete(id);else stars.add(id);
   try{localStorage.setItem(storageKey,JSON.stringify([...stars]))}catch{temporary=true}
   render();
   const btn=results.querySelector('[data-star="'+id+'"]');
   (btn||by('starred')).focus({preventScroll:true});
   notify((stars.has(id)?'已加入收藏':'已取消收藏')+(temporary?'（僅此分頁）':''));
 }
 function show(html){
   by('body').innerHTML=html;
   if(!panel.open)panel.showModal();
   panel.scrollTop=0;
 }
 function showCard(c){
   if(!c)return;
   setURL('card-'+c.id);
   const atlasCard=()=>'./atlas.html#cards/'+c.id+'?'+gradeQuery();
   const rows=[['關聯怪物',c.boss],['取得來源',c.stage],['個人掉率',c.dropRate]];
   show('<div class="identity">'+art(c)+'<div class="heading"><small>卡片 #'+c.id+'</small><h2 id="title">'+escape(c.name)+'</h2>'+labels(c)+'</div></div>'+
   gs.picker+'<div id="gs-power" aria-live="polite">'+gs.detail(c.gs,c.original)+'</div>'+
   '<h3>'+escape(c.grade)+'屬性</h3>'+stats(c)+
   '<p class="note">尋寶率影響掉落品質，卡片間只取最高值。掉卡機率另列。</p>'+
   (!c.hasEffect?'':'<div class="ability"><h3>'+icon('spark')+escape(c.skill)+'</h3><p>'+escape(c.effect)+'</p></div>')+
   '<dl>'+rows.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+escape(b)+'</dd></div>').join('')+'</dl>'+
   (c.note?'<p class="note">'+escape(c.note)+'</p>':'')+
   '<a class="btn" id="atlas-card" href="'+escape(atlasCard())+'">比較卡片等級、查看原圖與關卡 →</a>'+
   '<div class="actions"><small>HANS V'+escape(version)+' · '+escape(c.grade)+'</small><button id="copy" class="btn">'+icon('link')+(location.protocol==='file:'?'複製卡片資料':'複製連結')+'</button></div>');
   images(by('body'),true);
   gs.bind(by('detail-job'),()=>{
     job.value=gs.job;
     by('gs-power').innerHTML=gs.detail(c.gs,c.original);
     by('atlas-card').href=atlasCard();
     if(controls.sort.value.startsWith('gs-')){page=1;render()}
     updateScores();
     setURL('card-'+c.id);
   });
   by('copy').onclick=async()=>{
     const share=new URL(location.href);share.search=gradeQuery();share.hash='card-'+c.id;
     const value=location.protocol==='file:'?[c.name,c.grade,c.chapter,c.slot,gs.job||'全部',gs.label(c.gs)+'（推算）',c.boss,c.stage,...c.stats,c.skill,c.effect].join(' · '):share.href;
     try{await navigator.clipboard.writeText(value);by('copy').textContent='已複製'}
     catch{
       let box=by('copyFallback');
       if(!box){box=document.createElement('textarea');box.id='copyFallback';box.readOnly=true;box.setAttribute('aria-label','選取後複製');by('body').append(box)}
       box.value=value;box.focus();box.select();by('copy').textContent='請手動複製';
     }
   };
 }
 const help=by('catalog-help');
 if(help){
   help.hidden=false;
   help.onclick=()=>show('<h2 id="title">資料說明</h2>'+
   '<p>本頁依 <a href="'+escape(source)+'" target="_blank" rel="noopener noreferrer">HANS 遊戲</a> V'+escape(version)+' 公開卡冊分類整理，核對日期為 '+escape(verified)+'。共 '+cards.length+' 張 MVP、隱藏王及小王卡，包含英雄、節慶與副本來源。</p>'+
   '<h3>如何看效果</h3><p>點卡片查看原卡屬性和特效，再從詳情連到世界圖鑑比較改造與副本等級。效果分類方便查詢，並非官方評級。</p>'+
   '<h3>掉落與限制</h3><p>依卡片登錄的頭目與關卡名單交叉核對。闖入王可能不會出現，雙頭目需注意同組擊破條件。實際掉率待確認，未進行擊殺測試。</p>'+
   '<h3>一般周目與副本難度</h3><p>分類可複選。「一般周目」適用於有周目等級的卡片，六周目對應改⁵。勾選「副本卡」後可選惡夢或地獄 I～V，未指定時從惡夢開始。混選時兩個分支分別套用，屬性、效果與 GS 同步更新。獸人英雄同時有兩種版本，指定副本難度時優先顯示副本數值。</p>'+
   '<h3>單卡 GS</h3><p>依遊戲公開公式推算。選「近戰」「魔法」或「遠程」可按對應分數排序。選「全部」時顯示三類的最低至最高分，依最高分排序。下載的 CSV 和 JSON 列出原卡資料。實際裝備後的角色戰力待確認。</p>'+
   '<h3>圖像與隱私</h3><p>清單與詳情均使用 HANS 原卡圖。首次顯示時匿名讀取，支援的瀏覽器可在裝置上快取最多 48 張。本機儲存收藏卡號、GS 類型及背景偏好，不連接遊戲帳號。遊戲名稱與圖片權利歸各權利人。</p>');
 }
 results.addEventListener('click',e=>{
   const el=e.target.closest('button');
   if(!el)return;
   if(el.dataset.star)toggle(Number(el.dataset.star));
   if(el.dataset.card)showCard(cards.find(c=>c.id===Number(el.dataset.card)));
 });
 by('all').onclick=()=>{starred=false;refresh()};
 by('starred').onclick=()=>{starred=true;refresh()};
 window.addEventListener('pageshow',e=>{
   if(e.persisted){
     gs.restore();job.value=gs.job;lap.value=gs.lap;preferredDifficulty=gs.difficulty;
     render();fromLink();
   }
 });
 by('pager').onclick=e=>{
   const b=e.target.closest('button');if(!b||b.disabled)return;
   page+=Number(b.dataset.step);render();setURL();
   by('filters').scrollIntoView({block:'start'});
   results.querySelector('[data-card]')?.focus({preventScroll:true});
 };
 by('grid').onclick=()=>{list=false;render()};
 by('list').onclick=()=>{list=true;render()};
 const fold=by('fold-filters');
 fold.onclick=()=>{
   const collapsed=filters.classList.toggle('folded');
   fold.setAttribute('aria-expanded',String(!collapsed));
   fold.textContent=collapsed?'展開篩選':'收合篩選';
 };
 const refresh=()=>{page=1;render();setURL()};
 filters.addEventListener('submit',e=>{e.preventDefault();refresh();by('q').blur()});
 by('q').addEventListener('input',refresh);
 filters.onreset=e=>{
   e.preventDefault();
   starred=false;
   for(const key of active)controls[key].value=key==='sort'?defaultBossSort:'';
   refresh();
 };
 by('clear').onclick=()=>filters.reset();
 panel.querySelector('.close').onclick=()=>panel.close();
 panel.onclick=e=>{if(e.target===panel)panel.close()};
 panel.onclose=()=>{by('body').replaceChildren();setURL()};
 function fromLink(){
   const target=cards.find(c=>location.hash==='#card-'+c.id);
   if(target)showCard(target);else if(panel.open)panel.close();
 }
 window.addEventListener('hashchange',fromLink);
 render();fromLink();
}
