'use strict';
const words = v => String(v).normalize('NFKC').toLowerCase().replace(/[\s・·●．，、]/gu, '');
function findCards(cards, {q='',chapter='',slot='',tag='',sort='chapter',saved=null}={}) {
  const terms=q.trim().split(/\s+/u).map(words).filter(Boolean);
  const result=cards.filter(c=>{
    if ((saved && !saved.has(c.id)) || (chapter && c.chapter!==chapter) ||
        (slot && c.slot!==slot) || (tag && !c.tags.includes(tag))) return false;
    const haystack=words([c.id,c.name,c.boss,c.chapter,c.slot,c.stage,c.skill,c.effect,c.monsterId,...c.stats,...c.tags].join(' '));
    return terms.every(t=>haystack.includes(t));
  });
  if(sort==='id') return result.sort((a,b)=>a.id-b.id);
  if(sort==='slot'||sort==='name') return result.sort((a,b)=>a[sort].localeCompare(b[sort],'zh-Hant-TW'));
  return result;
}
if(typeof module!=='undefined') module.exports={findCards};
if(typeof document!=='undefined') launch();
function launch(){
 const by=id=>document.getElementById(id);
 const {cards,version,verified,source}=JSON.parse(by('catalog').textContent);
 const filters=by('filters'),results=by('results'),panel=by('panel');
 const icon=n=>'<svg aria-hidden="true" class="ic"><use href="#i-'+n+'"/></svg>';
 const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const url=new URL(location.href);
 const storageKey='hans-boss-cards-v1';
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
 by('date').textContent=verified.replaceAll('-','.')+' 核對';
 for(const key of ['chapter','slot','tag']){
   const choices=new Set(cards.flatMap(c=>key==='tag'?c.tags:[c[key]]));
   for(const v of choices) by(key).add(new Option(v,v));
 }
 const active=['q','chapter','slot','tag','sort'];
 for(const k of active){
   const v=url.searchParams.get(k);
   if(v && (k==='q'||Array.from(by(k).options).some(o=>o.value===v))) by(k).value=v.slice(0,100);
 }
 function setURL(hash=''){
   const clean=new URL(location.href);
   clean.search='';
   for(const key of active){
     const v=by(key).value.trim();
     if(v && !(key==='sort' && v==='chapter'))clean.searchParams.set(key,v);
   }
   clean.hash=hash;
   try{history.replaceState(null,'',clean)}catch{}
 }
 const art=c=>'<span aria-hidden="true" class="picture art'+c.art+'"></span>';
 const labels=c=>'<div class="labels"><span>'+escape(c.chapter)+'</span><span>'+escape(c.slot)+'</span></div>';
 function star(c){
   const on=stars.has(c.id),text=(on?'取消收藏':'收藏')+c.name;
   return '<button class="favorite" data-star="'+c.id+'" aria-pressed="'+on+'" aria-label="'+escape(text)+'" title="'+escape(text)+'">'+icon('star')+'</button>';
 }
 function render(){
   const query=Object.fromEntries(active.map(k=>[k,by(k).value]));
   const all=findCards(cards,query),liked=all.filter(c=>stars.has(c.id)),shown=starred?liked:all;
   by('total').textContent=all.length;
   by('saved').textContent=liked.length;
   pressed('starred',starred);pressed('all',!starred);
   pressed('grid',!list);pressed('list',list);
   results.classList.toggle('compact',list);
   by('status').textContent='顯示 '+shown.length+' 張'+(starred?'收藏':'卡片');
   results.innerHTML=shown.map(c=>
     '<article><div class="identity">'+art(c)+'<div class="heading"><h2><button data-card="'+c.id+'" aria-haspopup="dialog">'+escape(c.name)+'</button></h2>'+labels(c)+'</div></div>'+star(c)+
     '<div class="ability"><h3>'+icon('spark')+escape(c.skill)+'</h3><p>'+escape(c.effect)+'</p></div>'+
     '<div class="location"><span>'+icon('crown')+escape(c.boss)+'</span><span>'+icon('pin')+escape(c.stage)+'</span></div></article>'
   ).join('');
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
   const rows=[['掉落 BOSS',c.boss],['關卡',c.stage],['實際掉率',c.dropRate]];
   show('<div class="identity">'+art(c)+'<div class="heading"><small>MVP · #'+c.id+'</small><h2 id="title">'+escape(c.name)+'</h2>'+labels(c)+'</div></div>'+
   '<h3>原卡屬性</h3><ul class="stats">'+c.stats.map(s=>'<li>'+escape(s)+'</li>').join('')+'</ul>'+
   '<p class="note">尋寶率影響掉落品質，卡片間只取最高值。掉卡機率另列。</p>'+
   '<div class="ability"><h3>'+icon('spark')+escape(c.skill)+'</h3><p>'+escape(c.effect)+'</p></div>'+
   '<dl>'+rows.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+escape(b)+'</dd></div>').join('')+'</dl>'+
   (c.note?'<p class="note">'+escape(c.note)+'</p>':'')+
   '<a class="btn" href="./atlas.html#cards/'+c.id+'">查看卡圖、怪物與關卡 →</a>'+
   '<div class="actions"><small>HANS V'+escape(version)+' · 一周目原卡</small><button id="copy" class="btn">'+icon('link')+(location.protocol==='file:'?'複製卡片資料':'複製連結')+'</button></div>');
   by('copy').onclick=async()=>{
     const share=new URL(location.href);share.search='';share.hash='card-'+c.id;
     const value=location.protocol==='file:'?[c.name,c.chapter,c.slot,c.boss,c.stage,...c.stats,c.skill,c.effect].join(' · '):share.href;
     try{await navigator.clipboard.writeText(value);by('copy').textContent='已複製'}
     catch{
       let box=by('copyFallback');
       if(!box){box=document.createElement('textarea');box.id='copyFallback';box.readOnly=true;box.setAttribute('aria-label','選取後複製');by('body').append(box)}
       box.value=value;box.focus();box.select();by('copy').textContent='請手動複製';
     }
   };
 }
 by('about').onclick=()=>show('<h2 id="title">資料說明</h2>'+
   '<p>本頁依 <a href="'+escape(source)+'" target="_blank" rel="noopener noreferrer">HANS 遊戲</a> V'+escape(version)+' 的公開用戶端資料與遊戲公告整理，核對日期為 '+escape(verified)+'。共 '+cards.length+' 張 MVP 卡，按一般遠征章節排列。</p>'+
   '<h3>如何看效果</h3><p>點選卡片可看一周目原卡屬性及特殊效果。第四章的原卡屬性已乘上該章倍率。英雄、改造、副本與套裝加成另計。效果篩選是為查詢整理的分類。</p>'+
   '<h3>掉落與限制</h3><p>依卡片登錄的頭目與關卡名單交叉核對。闖入王可能不會出現，雙頭目需注意同組擊破條件。實際掉率待確認，未進行擊殺測試。</p>'+
   '<h3>資料與隱私</h3><p>本圖鑑不連接遊戲帳號。搜尋在本機完成，收藏只在這台裝置的瀏覽器儲存卡片編號。插畫與圖示為 AI 生成的示意圖。遊戲相關名稱及權利歸各自權利人所有。</p>'+
   '<div class="actions"><a href="./cards.json" download>下載 JSON</a><a class="btn" href="./cards.csv" download>下載全部 CSV</a></div>');
 results.addEventListener('click',e=>{
   const el=e.target.closest('button');
   if(!el)return;
   if(el.dataset.star)toggle(Number(el.dataset.star));
   if(el.dataset.card)showCard(cards.find(c=>c.id===Number(el.dataset.card)));
 });
 by('all').onclick=()=>{starred=false;render()};
 by('starred').onclick=()=>{starred=true;render()};
 by('grid').onclick=()=>{list=false;render()};
 by('list').onclick=()=>{list=true;render()};
 const refresh=()=>{render();setURL()};
 filters.addEventListener('submit',e=>{e.preventDefault();refresh();by('q').blur()});
 filters.addEventListener('input',refresh);
 by('sort').onchange=refresh;
 filters.onreset=e=>{
   e.preventDefault();
   starred=false;
   for (const key of active) by(key).value=key==='sort'?'chapter':'';
   refresh();
 };
 by('clear').onclick=()=>filters.reset();
 panel.querySelector('.close').onclick=()=>panel.close();
 panel.onclick=e=>{if(e.target===panel)panel.close()};
 panel.onclose=()=>setURL();
 function fromLink(){
   const target=cards.find(c=>location.hash==='#card-'+c.id);
   if(target)showCard(target);else if(panel.open)panel.close();
 }
 window.addEventListener('hashchange',fromLink);
 render();fromLink();
}
