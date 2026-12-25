'use strict';

// Only include announcements with an identified balance change. Keep the
// original wording for older entries without a per-job data snapshot.
function recordBooks({news,details,jobs,names},history){
  const rules={
    '0.34.0':['全職業增幅與魔法鍛造',/全職業技能增幅|魔法鍛造/],
    '0.33.2':['無際篇章的攻擊屬性擇優',/轉換器|武器屬性/],
    '0.28.25':['隱身技能共用等待時間',/隱身類技能/],
    '0.28.11':['阿修羅霸凰拳傷害調整',/阿修羅霸凰拳/],
    '0.26.0':['全職業傷害平衡',/全職業平衡|屬性平衡/],
    '0.18.0':['副本與單人遠征增傷',/職業平衡/],
    '0.16.0':['三轉技能對頭目與菁英增傷',null,'職業平衡'],
    '0.14.5':['職業整體傷害調整',/最強的職業/],
    '0.14.3':['二轉、三轉倍率與職業平衡',/二轉、三轉技能倍率|各職業後期強度|流氓線/],
    '0.14.1':['增益、治療與賢者技能',/同類型的增益|戰鼓震天|治癒術|光耀之堂|賢者「/],
    '0.13.4':['弓箭手神射手天賦調整',null,'神射手（普攻流）'],
    '0.8.0':['忍者與三轉技能調整',/忍者一轉加強|各職業三轉技能/]
  };
  const balance=[];
  for(const x of news){
    if(!rules[x.id])continue;
    const [name,pattern,heading]=rules[x.id];
    let section='';
    const lines=(details[x.id].official?.lines||[]).filter(t=>{
      if(t.startsWith('### ')){section=t.slice(4);return false}
      return heading?section===heading:pattern.test(t);
    });
    const full=x.id==='0.34.0',previous=x.id==='0.33.2';
    const keywords=full?[...jobs.jobs.flatMap(j=>[j.name,...j.aliases]),...jobs.skills.map(s=>s.name),...Object.values(jobs.balance).flat()]:[];
    balance.push({...x,name,lines,type:full?'職業增幅':previous?'共通機制':'技能調整',
      status:full?'依系別查看 40 職':previous?'規則與試算範例':'HANS 公告節錄',
      summary:full?'依職業系別查閱技能前後值、觸發條件及適用場景。':lines[0]||x.summary,
      keywords:[...keywords,...lines].join(' ')});
  }
  const cards=history.events.map(event=>{
    const ids=[...new Set(event.entries.flatMap(row=>row.ids))];
    const labels=[...new Set(event.entries.flatMap(row=>row.changes.map(c=>c.label)))];
    const entries=event.entries.map(row=>({...row,keywords:[
      ...row.ids.map(id=>names[id]+' #'+id),...row.changes.flatMap(c=>[c.label,c.grade,c.scope,c.note,c.from,c.to])
    ].join(' ')}));
    const rule=entries.every(row=>row.rule);
    const type=event.type==='同版修正'?event.type:rule?'共通規則':entries.every(row=>row.added)?'新增卡片':'卡片調整';
    const name=rule?labels[0]:ids.slice(0,2).map(id=>names[id]).join('、')+(ids.length>2?'等 '+ids.length+' 張':'');
    return {...event,ids,entries,type,name,status:'涉及 '+ids.length+' 張卡片',
      summary:labels.slice(0,4).join('、')+(labels.length>4?'等': '')+'。'+(entries[0].changes[0].note||''),
      keywords:entries.map(row=>row.keywords).join(' ')};
  });
  return {news,balance,'card-log':cards};
}

function createUpdates(news,details={},section='news'){
  const pageSize=18; // Retain page numbers from links to the former atlas tab.
  const seriesOf=x=>x.version.slice(0,x.version.lastIndexOf('.'));
  const series=[...new Set(news.map(seriesOf))];
  const types=[...new Set(news.map(x=>x.type))];
  const search=typeof module==='object'&&module.exports?require('./search.js'):HansSearch;
  const norm=search.normalize;
  const index=new Map(news.map(x=>[x,norm([x.version,x.date,x.type,x.name,x.summary,x.keywords,details[x.id]?.official?.title,...(details[x.id]?.official?.lines||[]),
    ...(details[x.id]?.notes||[]).flatMap(n=>n.changes)].join(' '))]));
  const find=({q='',type='',series:group=''})=>{
    const terms=search.terms(q);
    return news.filter(x=>(!type||x.type===type)&&(!group||seriesOf(x)===group)&&search.matches(terms,index.get(x),x.ids));
  };
  function parse(hash){
    const [path,...tail]=hash.split('?');
    const params=new URLSearchParams(tail.join('?'));
    const id=path.startsWith('#'+section+'/')?path.slice(section.length+2):'';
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
    return '#'+section+(id?'/'+id:'')+(params.size?'?'+params:'');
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
    const detail=details[x.id],original=detail?.official;
    const first=original?.lines.find(l=>!l.startsWith('###'));
    const status=x.status?esc(x.status):original?'HANS 公告':x.type==='同版修正'?'圖鑑比對':'歷史摘要';
    return '<article class="entry'+(x.type==='預告'?' preview':'')+'">'+
      '<div class="entry-meta"><strong>'+esc(x.version)+'</strong><small>'+esc(x.date)+'</small></div>'+
      '<a class="tile" href="'+esc(link(state,x.id))+'" aria-haspopup="dialog">'+
      '<div class="entry-title">'+tag(x)+'<h2>'+esc(x.name)+'</h2>'+
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg></div>'+
      '<p>'+esc(first||x.summary)+'</p><small>'+status+(detail?.notes.length?' · '+detail.notes.length+' 組核對項目':'')+'</small></a></article>';
  }
  return {types,series,find,parse,link,list,entry,tag};
}
if(typeof module==='object'&&module.exports)module.exports=Object.assign(createUpdates,{recordBooks});
function mountUpdates(){
 const listen=typeof window!=='undefined'&&window.HansApp?.listen||((type,fn)=>window.addEventListener(type,fn));
  const by=id=>document.getElementById(id);
  const data=JSON.parse(by('updates-data').textContent);
  const {version,verified,news,details,names,jobs}=data;
  const historyData=CardUI.historyData();
  const books=recordBooks(data,historyData);
  // Keep HANS search able to find card effects without embedding the same notes twice.
  books.news=news.map(row=>({...row,keywords:books['card-log'].find(c=>c.id===row.id)?.keywords}));
  const tabs=[...by('tabs').querySelectorAll('a')];
  const mainTip=by('tip').textContent;
  const tips={news:mainTip,balance:'點選版本查看職業與技能調整。僅有公告的版本保留原文，缺少的前後值標示待確認。',
    'card-log':'依版本查閱卡片的新增、數值變動與共通規則。自 '+historyData.baseline+' 起逐階比對，較早版本以公告為準。'};
  const prompts={news:by('q').placeholder,balance:'搜尋版號、職業或技能','card-log':'搜尋版號、卡名、卡號或效果'};
  const indices={};
  let section,app,balanceView;
  window.HansGuide?.historyPanel(by('search'),version,news);
  function switchBook(next){
    if(next===section)return;
    section=next;
    app=indices[next]??=createUpdates(books[next],next==='news'?details:{},next);
    for(const tab of tabs){
      if(tab.hash==='#'+section)tab.setAttribute('aria-current','page');
      else tab.removeAttribute('aria-current');
    }
    by('pinned').hidden=section!=='news';
    const notice=document.querySelector('#search + .hg.hs');
    if(notice)notice.hidden=section!=='news';
    by('q').placeholder=prompts[next];
    by('tip').textContent=tips[next];
    by('range').textContent='收錄 '+new Set(books[next].map(x=>x.version)).size+' 個版本';
    for(const id of ['series','type'])by(id).options.length=1;
    for(const series of app.series)by('series').add(new Option(series+'.x',series));
    for(const type of app.types)by('type').add(new Option(type,type));
  }
  const fields=['q','series','type'];
  const panel=by('panel');
  let page=1,active='';
  by('stamp').textContent='HANS V'+version+'　·　'+verified+' 核對';
  const filters=()=>({q:by('q').value,type:by('type').value,series:by('series').value,page});
  function render(sync,item){
    const result=app.list({...filters(),item});
    page=result.page;
    const state=filters();
    by('count').textContent='記錄　'+result.total+' / '+books[section].length+' 筆';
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
  function renderLog(item){
    const {official,notes}=details[item.id],revision=item.type==='同版修正';
    const original=by('official'),audit=by('description'),list=by('audit-list');
    original.replaceChildren();audit.replaceChildren();list.replaceChildren();
    function append(parent,tag,text){
      const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;
    }
    append(original,'h3',official?'HANS 公告原文':revision?'對應公告':'HANS 公告 · 原文待確認');
    if(official){
      append(original,'h4',official.title);
      let ul,section=original;
      for(const line of official.lines){
        if(line.startsWith('### ')){
          if(line.startsWith('### 職業平衡')){
            section=append(original,'details','');
            append(section,'summary',line.slice(4));
            section.open=!!filters().q.trim();
          }else append(original,'h5',line.slice(4));
          ul=null;continue;
        }
        if(!ul)ul=append(section,'ul','');
        append(ul,'li',line);
      }
      const feed=official.source==='news';
      const source=append(original,'a',feed?'來源 · HANS 最新消息 ↗':'來源 · HANS 遊戲內歷史公告 ↗');
      source.href='https://ro.hans-webgametw.com/'+(feed?'hans-news.json':'');source.target='_blank';source.rel='noreferrer';
    }else if(revision){
      append(original,'p','這筆為同版資料差異，未另見獨立公告。');
      append(original,'a','查看 '+item.version+' 更新公告 →').href=app.link({},item.version.slice(1));
    }else{
      append(original,'p','目前公開清單沒有這一版的獨立原文。以下保留先前整理的摘要。');
    }
    append(audit,'h4',revision?'同版變更':item.type==='預告'?'預告摘要 · 上線內容待確認':'圖鑑整理摘要');
    const points=append(audit,'ul','');
    for(const sentence of item.summary.split(/(?<=。)\s*/).filter(Boolean))append(points,'li',sentence);
    const cardLog=books['card-log'].find(x=>x.id===item.id);
    if(cardLog){
      const link=append(list,'a','查看卡片改版紀錄 · '+cardLog.status+' →');
      link.href='#card-log/'+item.id;
    }
    if(notes.length){
      append(list,'h4','可查到的資料差異');
      append(list,'p','核對間隔可能跨版。項目含圖鑑補錄與文字修正，實際生效日以 HANS 為準。');
      for(const group of notes){
        const box=append(list,'details','');append(box,'summary',group.name+' · '+group.changes.length+' 項');
        const ul=append(box,'ul','');
        for(const line of group.changes)append(ul,'li',line);
      }
    }else if(!revision&&!cardLog)append(list,'p','缺少這一版的獨立前後資料，公告以外的變更待確認。');
    if(!revision&&item.type!=='預告')for(const rev of news.filter(x=>x.version===item.version&&x.type==='同版修正')){
      append(list,'h4','同版修正 · '+rev.date);append(list,'p',rev.summary);
      append(list,'a','查看核對明細 →').href=app.link({},rev.id);
    }
  }
  function make(tag,text,cls){
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    if(cls)el.className=cls;
    return el;
  }
  function renderCards(item,q){
    const root=by('card-changes');
    root.replaceChildren();
    const terms=HansSearch.terms(q).filter(term=>!HansSearch.matches([term],HansSearch.normalize([item.date,item.version,item.type].join(' '))));
    const matches=item.entries.filter(row=>terms.length&&HansSearch.matches(terms,HansSearch.normalize(row.keywords),row.ids));
    for(const row of [...matches,...item.entries.filter(r=>!matches.includes(r))]){
      const box=make('details'),title=make('summary');
      const label=row.rule?'共通規則':row.added?'新增':'調整';
      const text=row.ids.length===1?names[row.ids[0]]+' #'+row.ids[0]:row.changes[0].label+' · '+row.ids.length+' 張';
      title.append(make('small',label,'tag special'),make('strong',text));
      box.append(title);
      const list=make('div',null,'record-cards');
      for(const id of row.ids){
        const link=make('a',names[id]+' #'+id+' ↗');
        link.href='./atlas.html#cards/'+id;
        list.append(link);
      }
      box.append(list);
      let last;
      for(const c of row.changes){
        if(c.grade&&c.grade!==last)box.append(make('div',c.grade==='地獄'?'地獄 I':c.grade.replace(/^地獄/,'地獄 ').normalize('NFC'),'ch-grade'));
        last=c.grade;
        box.insertAdjacentHTML('beforeend',CardUI.changeLine(c));
      }
      box.open=item.entries.length===1||matches.length===1&&matches[0]===row;
      root.append(box);
    }
  }
  function showRecord(item,q){
    const main=section==='news',jobsPage=section==='balance';
    const rich=jobsPage&&['0.34.0','0.33.2'].includes(item.id);
    by('official').hidden=!main&&(!jobsPage||rich);
    by('job-changes').hidden=!rich;
    by('card-changes').hidden=section!=='card-log';
    by('audit').hidden=!main;
    if(main)renderLog(item);
    else if(rich){
      const kinds={single:'單體',multi:'多目標',aoe:'範圍',projectile:'投射物',orbit:'環繞',buff:'增益',zone:'持續區域',control:'控制'};
      balanceView??=HansJobChanges.mount(jobs,make,by,kinds);
      const params=new URLSearchParams(location.hash.split('?')[1]);
      balanceView.render(item.id,{job:params.get('job'),skill:params.get('skill'),q});
    }else if(jobsPage){
      const original=by('official');
      original.replaceChildren(make('h3','HANS 公告節錄'));
      for(const line of item.lines)original.append(make('p',line));
      original.append(make('small','未列出的逐職倍率及前後值待確認。'));
    }else renderCards(item,q);
    const nav=by('related-logs');
    nav.replaceChildren();
    for(const tab of tabs){
      const key=tab.hash.slice(1);
      if(key===section||!books[key].some(x=>x.id===item.id))continue;
      const link=make('a',tab.textContent+' →');
      link.href=tab.hash+'/'+item.id;
      nav.append(link);
    }
    nav.hidden=!nav.childElementCount;
  }
  function visit({resumeList=false}={}){
    if(location.hash==='#search'&&!panel.open&&by('results').childElementCount){by('q').focus();return}
    const key=location.hash.slice(1).split(/[/?]/)[0];
    const next=key==='balance'||key==='card-log'?key:'news';
    if(section!==next){resumeList=false;active=''}
    switchBook(next);
    const state=app.parse(location.hash),item=state.item;
    if(!item||!resumeList||state.q||state.type||state.series||state.page>1){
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
    if(section==='news')window.HansGuide?.recent('news',item);
    by('meta').innerHTML=app.tag(item);
    by('meta').append(item.version+'　·　'+item.date);
    by('title').textContent=item.name;
    showRecord(item,state.q);
    by('forge-links').hidden=section!=='news'||!['0.30.0','0.30.1','0.31.0','0.31.1','0.31.2','0.31.3','0.32.0','0.33.0','0.33.1','0.33.2','0.34.0'].includes(item.id);
    by('v34-links').hidden=section!=='news'||item.version!=='V0.34.0';
    by('crit-links').hidden=section!=='news'||item.id!=='0.30.0';
    by('card-audit').hidden=section!=='news'||item.id!=='0.29.0';
    by('revision-links').hidden=section!=='news'||item.id!=='0.29.0-revision-1222';
    by('origin-note').textContent=item.type==='同版修正'?'圖鑑依同版遊戲公開資料比對整理，日期為核對日。實際生效時間待確認。':'歷史資料僅代表當時版本，後續可能另有調整。';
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
