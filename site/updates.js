'use strict';

function createUpdates(news){
  const pageSize=18; // Retain page numbers from links to the former atlas tab.
  const seriesOf=x=>x.version.slice(0,x.version.lastIndexOf('.'));
  const series=[...new Set(news.map(seriesOf))];
  const types=[...new Set(news.map(x=>x.type))];
  const search=typeof module==='object'&&module.exports?require('./search.js'):HansSearch;
  const norm=search.normalize;
  const index=new Map(news.map(x=>[x,norm([x.version,x.date,x.type,x.name,x.summary].join(' '))]));
  const find=({q='',type='',series:group=''})=>{
    const terms=search.terms(q);
    return news.filter(x=>(!type||x.type===type)&&(!group||seriesOf(x)===group)&&search.matches(terms,index.get(x)));
  };
  function parse(hash){
    const [path,...tail]=hash.split('?');
    const params=new URLSearchParams(tail.join('?'));
    const id=path.startsWith('#news/')?path.slice(6):'';
    const item=news.find(x=>x.id===id);
    const q=(params.get('q')||'').slice(0,100);
    const type=types.includes(params.get('type'))?params.get('type'):'';
    const group=series.includes(params.get('series'))?params.get('series'):'';
    const page=Math.max(1,parseInt(params.get('page'),10)||1);
    return {q,type,series:group,page,item};
  }
  function link({q='',type='',series='',page=1}={},id=''){
    const params=new URLSearchParams();
    for(const [key,value] of Object.entries({q,type,series}))if(value)params.set(key,value);
    if(page>1)params.set('page',String(page));
    return '#news'+(id?'/'+id:'')+(params.size?'?'+params:'');
  }
  function list(state){
    const matches=find(state);
    const pages=Math.max(1,Math.ceil(matches.length/pageSize));
    const position=state.item?matches.indexOf(state.item):-1;
    const page=position<0?Math.min(state.page||1,pages):1+Math.floor(position/pageSize);
    return {page,pages,total:matches.length,rows:matches.slice((page-1)*pageSize,page*pageSize)};
  }
  const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const tag=x=>'<span class="tag '+(x.type==='預告'?'rare':'special')+'">'+esc(x.type)+'</span>';
  function entry(x,state){
    return '<article class="entry'+(x.type==='預告'?' preview':'')+'">'+
      '<div class="entry-meta"><strong>'+esc(x.version)+'</strong><small>'+esc(x.date)+'</small></div>'+
      '<a class="tile" href="'+esc(link(state,x.id))+'" aria-haspopup="dialog">'+
      '<div class="entry-title">'+tag(x)+'<h2>'+esc(x.name)+'</h2>'+
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg></div>'+
      '<p>'+esc(x.summary)+'</p></a></article>';
  }
  return {types,series,find,parse,link,list,entry,tag};
}
if(typeof module==='object'&&module.exports)module.exports=createUpdates;
function mountUpdates(){
 const listen=typeof window!=='undefined'&&window.HansApp?.listen||((type,fn)=>window.addEventListener(type,fn));
  const by=id=>document.getElementById(id);
  const {version,verified,news}=JSON.parse(by('updates-data').textContent);
  const app=createUpdates(news);
  if(typeof window!=='undefined')window.HansGuide?.historyPanel(by('search'),version,news);
  const fields=['q','series','type'];
  const panel=by('panel');
  let page=1,active='';
  by('stamp').textContent='HANS V'+version+'　·　'+verified+' 核對';
  by('range').textContent='收錄 '+new Set(news.map(x=>x.version)).size+' 個版本';
  for(const series of app.series)by('series').add(new Option(series+'.x',series));
  for(const type of app.types)by('type').add(new Option(type,type));

  const filters=()=>({q:by('q').value,type:by('type').value,series:by('series').value,page});
  function render(sync,item){
    const result=app.list({...filters(),item});
    page=result.page;
    const state=filters();
    by('count').textContent='記錄　'+result.total+' / '+news.length+' 筆';
    by('results').innerHTML=result.rows.map(x=>app.entry(x,state)).join('')||
      '<div class="empty">找不到符合的記錄。<button type="button" id="clear">清除篩選</button></div>';
    if(by('clear'))by('clear').onclick=()=>by('search').reset();
    by('pager').hidden=result.pages===1;
    by('page').textContent=page+' / '+result.pages;
    by('prev').disabled=page===1;
    by('next').disabled=page===result.pages;
    by('return').href=app.link(state);
    if(sync){
      try{history.replaceState(null,'',app.link(state));window.HansApp?.remember()}catch{ /* Local file access may restrict history. */ }
    }
  }
  function visit({resumeList=false}={}){
    if(location.hash==='#search'&&!panel.open&&by('results').childElementCount){by('q').focus();return}
    const state=app.parse(location.hash),item=state.item;
    if(!item||!resumeList){
      for(const field of fields)by(field).value=state[field];
      page=state.page;
      render(false,item);
    }
    if(!item){
      if(panel.open)panel.close();
      if(active){
        const target=Array.from(by('results').querySelectorAll('a')).find(a=>app.parse(a.hash).item?.id===active);
        target?.focus({preventScroll:true});
        if(target&&(target.getBoundingClientRect().bottom<0||target.getBoundingClientRect().top>innerHeight))target.scrollIntoView({block:'center'});
        active='';
      }
      if(location.hash==='#search')by('q').focus();
      return;
    }
    active=resumeList?'':item.id;
    window.HansGuide?.recent('news',item);
    by('meta').innerHTML=app.tag(item);
    by('meta').append(item.version+'　·　'+item.date);
    by('title').textContent=item.name;
    by('description').textContent=item.summary;
    by('forge-links').hidden=!['0.30.0','0.30.1','0.31.0','0.31.1','0.31.2','0.31.3','0.32.0','0.33.0','0.33.1','0.33.2','0.34.0'].includes(item.id);
    by('v34-links').hidden=item.version!=='V0.34.0';
    by('crit-links').hidden=item.id!=='0.30.0';
    by('card-audit').hidden=item.id!=='0.29.0';
    by('revision-links').hidden=item.id!=='0.29.0-revision-1222';
    by('origin-note').textContent=item.type==='同版修正'?'圖鑑依同版遊戲公開資料比對整理，日期為核對日。實際生效時間待確認。':'歷史公告摘要，後續版本可能另有調整。';
    by('message').textContent='';
    by('share-link').hidden=true;
    by('copy').textContent=location.protocol==='file:'?'複製記錄摘要':'複製連結';
    by('copy').onclick=async()=>{
      const text=location.protocol==='file:'?[item.version,item.type,item.name,item.summary].join(' · '):
        new URL(app.link({},item.id),new URL('updates.html',location.href)).href;
      try{await navigator.clipboard.writeText(text);by('message').textContent='已複製'}
      catch{
        const input=by('share-link');
        input.value=text;input.hidden=false;input.focus();input.select();
        by('message').textContent='請手動複製以下內容';
      }
    };
    if(!panel.open)panel.showModal();
    panel.scrollTop=0;
    by('close').focus({preventScroll:true});
  }
  function close(e){e.preventDefault();location.replace(app.link(filters()))}
  panel.oncancel=by('close').onclick=by('return').onclick=close;
  by('search').oninput=()=>{page=1;render(true)};
  by('search').onsubmit=e=>{e.preventDefault();by('q').blur()};
  by('search').onreset=e=>{
    e.preventDefault();
    for(const field of fields)by(field).value='';
    page=1;render(true);by('q').focus();
  };
  function turn(delta){page+=delta;render(true);by('search').scrollIntoView({block:'start'})}
  by('prev').onclick=()=>turn(-1);
  by('next').onclick=()=>turn(1);
  listen('hashchange',visit);
  visit();
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('updates',mountUpdates);
else if(typeof document!=='undefined')mountUpdates();
