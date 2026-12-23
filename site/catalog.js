'use strict';
const catalogUI=typeof module==='object'&&module.exports?require('./card-ui.js'):CardUI;
const {defaultSort:defaultBossSort,atGrade:bossAtGrade,stats}=catalogUI;
const bossSearch=typeof module==='object'&&module.exports?require('./search.js'):HansSearch;
// A grade change creates fresh card objects, invalidating only the old search index.
const bossKeywords=new WeakMap();
const exactTags=(typeof module==='object'&&module.exports?require('./gs.js'):createCardGS).effectTags;
function findCards(cards, {q='',chapter='',region='',rarity='',slot='',tag='',sort=defaultBossSort,saved=null,categories=''}={},gs) {
  const [types,chapters,ranks,slots,tags]=[categories,chapter,rarity,slot,tag].map(v=>v?new Set(v.split(',')):null);
  const terms=bossSearch.terms(q);
  const regions=region?new Set(region.split(',')):null;
  const result=cards.filter(c=>{
    if(regions&&!regions.has(c.region))return false;
    if ((saved && !saved.has(c.id)) || (chapters && !c.chapters.some(x=>chapters.has(x))) ||
        (ranks && !ranks.has(c.rarity) && !(ranks.has('副本')&&c.chapters.includes('遠征副本'))) ||
        (slots && !slots.has(c.slot)) || (tags && !exactTags(c).some(x=>tags.has(x)))) return false;
    if(types&&!types.has(c.category))return false;
    if(!terms.length)return true;
    if(!bossKeywords.has(c))bossKeywords.set(c,bossSearch.normalize([c.id,c.name,c.boss,c.region,...c.chapters,c.rarity,c.category,c.slot,c.grade,c.stage,c.skill,c.effect,c.monsterId,c.note,...c.stats,...exactTags(c)].join(' ')));
    return bossSearch.matches(terms,bossKeywords.get(c),c.id);
  });
  if(sort==='id') return result.sort((a,b)=>a.id-b.id);
  if(sort==='slot'||sort==='name') return result.sort((a,b)=>a[sort].localeCompare(b[sort],'zh-Hant-TW'));
  if(gs)return gs.order(result,sort);
  return result;
}
if(typeof module!=='undefined') module.exports={findCards,bossAtGrade};
function launch(){
 const listen=typeof window!=='undefined'&&window.HansApp?.listen||((type,fn)=>window.addEventListener(type,fn));
 const by=id=>document.getElementById(id);
 const {cards:base,version,verified,source,groups}=JSON.parse(by('catalog').textContent);
 const records=catalogUI.historyData();
 const gs=createCardGS(groups,JSON.parse(by('boss-levels').textContent));
 const url=new URL(location.href);
 let cards=base,appliedGrade='';
 const filters=by('filters'),results=by('results'),panel=by('panel');
 const icon=n=>'<svg aria-hidden="true" class="ic"><use href="#i-'+n+'"/></svg>';
 const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const saved=catalogUI.favorites();
 const limit=18;
 let page=Math.max(1,parseInt(url.searchParams.get('page'),10)||1);
 const canDisplay=HansPortraits.supported();
 let starred=url.searchParams.get('saved')==='1',list=url.searchParams.get('view')!=='grid',toastTimer;
 function notify(text){
   const notice=by('notice');notice.textContent=text;
   clearTimeout(toastTimer);
   toastTimer=setTimeout(()=>{notice.textContent=''},2400);
 }
 const pressed=(id,on)=>by(id).setAttribute('aria-pressed',String(on));
 by('version').textContent='HANS V'+version;
 by('date').textContent=verified+' 核對';
 const ui=catalogUI.mount(by,base,gs,['第一章','第二章','第三章','第四章','第五章','無際篇章','遠征副本'],()=>refresh());
 const prior=window.HansApp?.saved?.('boss');
 ui.setFolded(prior?.folded);
 const {controls,job}=ui,active=Object.keys(controls);
 const params=url.searchParams;
 if(params.get('rarity')==='副本'){
   params.set('categories','副本卡');params.delete('rarity');
 }
 ui.load(params);
 const gradeQuery=()=>new URLSearchParams(gs.params).toString();
 function setURL(hash=''){
   const clean=new URL('boss.html',location.href);
   clean.search=gradeQuery();
   if(page>1)clean.searchParams.set('page',String(page));
   if(starred)clean.searchParams.set('saved','1');
   clean.searchParams.set('view',list?'list':'grid');
   for(const key of active){
     const v=controls[key].value.trim();
     if(v && !(key==='sort' && v===defaultBossSort))clean.searchParams.set(key,v);
   }
   clean.hash=hash;
   try{history.replaceState(null,'',window.HansApp?.address?.(clean)??clean);window.HansApp?.remember()}catch{}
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
 const labels=c=>'<div class="labels"><span>'+escape(c.region||c.chapter)+'</span><span>'+escape(c.slot)+'</span><span class="rank'+(c.rarity==='小王'?' mini':'')+'">'+escape(c.rarity)+'</span><span>'+escape(c.category)+'</span><span>'+escape(c.grade)+'</span>'+scoreBadge(c)+'</div>';
 function updateScores(){
   for(const badge of document.querySelectorAll('[data-score]')){
     badge.textContent=gs.label(cards.find(c=>c.id===Number(badge.dataset.score))?.gs);
   }
 }
 function render(){
   const summary=ui.sync(),stars=saved.stars;
   by('region-tip').hidden=by('card-regions').hidden;
   const query=Object.fromEntries(active.map(k=>[k,controls[k].value]));
   if(appliedGrade!==gs.summary){
     cards=base.map(c=>bossAtGrade(c,gs));
     appliedGrade=gs.summary;
   }
   const all=findCards(cards,query,gs),liked=all.filter(c=>stars.has(c.id)),shown=starred?liked:all;
   const pageCount=Math.max(1,Math.ceil(shown.length/limit));
   page=Math.min(page,pageCount);
   const start=(page-1)*limit,visible=shown.slice(start,start+limit);
   by('total').textContent=all.length;
   ui.updateCount(shown.length);
   by('saved').textContent=liked.length;
   pressed('starred',starred);pressed('all',!starred);
   pressed('grid',!list);pressed('list',list);
   results.classList.toggle('compact',list);
   by('status').textContent=(shown.length?'顯示 '+(start+1)+'–'+(start+visible.length)+' 張，共 '+shown.length+' 張':'沒有符合條件的王卡')+
     (shown.length?' · '+summary+' · GS 推算值。'+gs.hint(query.sort):'')+(!canDisplay?'　此瀏覽器不支援無憑證圖像。':'');
   catalogUI.replaceRows(results,visible.map(c=>catalogUI.card(c,{art:art(c),gs,list,stars,history:records})).join(''));
   images(results);
   by('pager').innerHTML=pageCount>1?'<button class="btn" data-step="-1" '+(page===1?'disabled':'')+'>上一頁</button><span>'+page+' / '+pageCount+'</span><button class="btn" data-step="1" '+(page===pageCount?'disabled':'')+'>下一頁</button>':'';
   by('empty').hidden=!!shown.length;
   const none=starred&&!base.some(c=>stars.has(c.id));
   by('empty').querySelector('h2').textContent=none?'還沒有收藏卡片':'找不到符合條件的卡片';
   by('empty').querySelector('p').textContent=none?'點選卡片右上角的星星，即可加入收藏。':'試試看其他關鍵字，或清除篩選條件。';
   by('clear').textContent=none?'查看全部卡片':'清除篩選';
 }
 function toggle(id){
   const message=saved.toggle(id);
   render();
   const btn=results.querySelector('[data-star="'+id+'"]');
   (btn||by('starred')).focus({preventScroll:true});
   notify(message);
 }
 function show(html){
   by('body').innerHTML=html;
   if(!panel.open)panel.showModal();
   panel.scrollTop=0;
 }
 function showCard(c){
   if(!c)return;
   setURL('card-'+c.id);
   const preview=gs.preview(c);
   const atlasCard=()=>'./atlas.html#cards/'+c.id+'?'+gradeQuery();
   const rows=[['關聯怪物',c.boss],['取得來源',c.stage],['個人掉率',c.dropRate]];
   show('<div class="identity">'+art(c)+'<div class="heading"><small>卡片 #'+c.id+'</small><h2 id="title">'+escape(c.name)+'</h2>'+labels(c)+'</div></div>'+
   gs.picker+'<div id="gs-power" aria-live="polite">'+gs.detail(c.gs,c.original)+'</div>'+
   '<h3>'+escape(c.grade)+'屬性</h3>'+stats(c)+
   '<p class="note">尋寶率影響掉落品質，卡片間只取最高值。掉卡機率另列。</p>'+
   (!c.hasEffect?'':'<div class="ability"><h3>'+icon('spark')+escape(c.skill)+'</h3><p>'+escape(c.effect)+'</p></div>')+
   catalogUI.mythLink(c.id)+catalogUI.cardHistory(records,c.id,preview.labels[preview.i])+
   '<dl>'+rows.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+escape(b)+'</dd></div>').join('')+'</dl>'+
   (c.note?'<p class="note">'+escape(c.note)+'</p>':'')+
   (c.combos.length?'<h3>卡片套裝</h3>'+c.combos.map(s=>'<a class="btn" href="./sets.html#sets/'+escape(s.id)+'">'+escape(s.name)+' →</a>').join(''):'')+
   '<a class="btn" id="atlas-card" href="'+escape(atlasCard())+'">比較卡片等級、查看原圖與關卡 →</a>'+
   '<div class="actions"><small>HANS V'+escape(version)+' · '+escape(c.grade)+'</small><button id="copy" class="btn">'+icon('link')+(location.protocol==='file:'?'複製卡片資料':'複製連結')+'</button></div>');
   window.HansGuide?.item(by('body'),'card',c,()=>({...preview,grade:preview.labels[preview.i],score:gs.label(preview.scores)}));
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
     const share=new URL('boss.html',location.href);share.search=gradeQuery();share.hash='card-'+c.id;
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
   '<h3>如何看效果</h3><p>點卡片查看原卡屬性和特效，再從詳情連到冒險圖鑑比較改造與副本等級。效果分類方便查詢，並非官方評級。</p>'+
   '<h3>掉落與限制</h3><p>依卡片登錄的頭目與關卡名單交叉核對。闖入王可能不會出現，雙頭目需注意同組擊破條件。實際掉率待確認，未進行擊殺測試。</p>'+
   '<h3>一般周目與副本難度</h3><p>分類可複選。「一般周目」適用於有周目等級的卡片，六周目對應改⁵。勾選「副本卡」後可選惡夢或地獄 I～V，未指定時從惡夢開始。混選時兩個分支分別套用，屬性、效果與 GS 同步更新。獸人英雄同時有兩種版本，指定副本難度時優先顯示副本數值。</p>'+
   '<h3>單卡 GS</h3><p>依遊戲公開公式推算。選「近戰」「魔法」或「遠程」可按對應分數排序。選「全部」時顯示三類的最低至最高分，依最高分排序。下載的 CSV 和 JSON 列出原卡資料。實際裝備後的角色戰力待確認。</p>'+
   '<h3>圖像與隱私</h3><p>清單與詳情共用 HANS 原卡圖。首次顯示時匿名讀取，支援的瀏覽器會依可用空間保留圖片。可在「本機進度」查看或清除圖片快取，收藏、篩選、閱讀位置與試算設定會保留。遊戲名稱與圖片權利歸各權利人。</p>');
 }
 results.addEventListener('click',e=>{
   const el=e.target.closest('button');
   if(!el)return;
   if(el.dataset.star)toggle(Number(el.dataset.star));
   if(el.dataset.card)showCard(cards.find(c=>c.id===Number(el.dataset.card)));
 });
 by('all').onclick=()=>{starred=false;refresh()};
 by('starred').onclick=()=>{starred=true;refresh()};
 listen('pageshow',e=>{
   if(e.persisted){
     gs.restore();ui.restore();saved.restore();
     render();fromLink();
   }
 });
 by('pager').onclick=e=>{
   const b=e.target.closest('button');if(!b||b.disabled)return;
   page+=Number(b.dataset.step);render();setURL();
   catalogUI.showResults(results);
 };
 by('grid').onclick=()=>{list=false;render();setURL()};
 by('list').onclick=()=>{list=true;render();setURL()};
 const refresh=()=>{page=1;render();setURL()};
 filters.addEventListener('submit',e=>{
   e.preventDefault();refresh();by('q').blur();
   if(window.matchMedia?.('(max-width: 720px)').matches)catalogUI.showResults(results);
 });
 by('q').addEventListener('input',event=>{if(!event?.isComposing)refresh()});
 by('q').addEventListener('compositionend',refresh);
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
 listen('hashchange',e=>{
   if(e?.oldURL&&new URL(e.oldURL).search!==location.search){
     const query=new URL(location.href).searchParams;
     starred=query.get('saved')==='1';list=query.get('view')!=='grid';
     ui.load(query);page=Math.max(1,parseInt(query.get('page'),10)||1);
     render();
   }
   fromLink();
   if(e?.restoring)catalogUI.restoreDetail(panel,prior?.detail);
 });
 listen('activate',()=>{
   const stars=[...saved.stars].join(',');
   saved.restore();
   if(stars!==[...saved.stars].join(','))render();
 });
 render();fromLink();
 window.HansApp?.persist?.('boss',()=>({folded:ui.folded,detail:catalogUI.detailState(panel)}));
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('boss',launch);
else if(typeof document!=='undefined')launch();
