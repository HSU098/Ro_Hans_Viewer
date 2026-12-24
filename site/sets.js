'use strict';
// A local checklist. Meeting a card requirement does not simulate a hit or a server event.
function createSets({sets=[],cards=[]}={}){
  const members=new Map(cards.map(c=>[c.id,c]));
  const byId=new Map(sets.map(s=>[s.id,s]));
  const search=typeof module==='object'&&module.exports?require('./search.js'):HansSearch;
  const normalize=search.normalize;
  const indexes=sets.map(s=>{
    const group=s.cards.map(id=>members.get(id));
    const text=[s.name,s.id,s.kind,s.effect,s.note,...s.tiers.map(t=>t.effect),...(s.levels||[]).map(l=>l.effect),
      ...group.flatMap(c=>[c.name,'#'+c.id,c.slot,c.source,c.region])].filter(Boolean).map(normalize).join(' ');
    const recent=group.some(c=>c.region);
    return {s,group,text,recent,photos:group.filter(c=>c.image).length};
  }).sort((a,b)=>Number(b.recent)-Number(a.recent)||Number(!a.photos)-Number(!b.photos));
  function find({q='',slot='',scope='',kind=''}={}){
    const terms=search.terms(q);
    return indexes.filter(({s,group,recent,text})=>
      (!kind||kind===s.kind)&&(!slot||group.some(c=>c.slot===slot))&&
      (!scope||recent===(scope==='new'))&&search.matches(terms,text,s.cards)).map(r=>r.s);
  }
  const pairs=s=>s.cards.reduce((rows,id,i)=>{if(i%2===0)rows.push([id]);else rows.at(-1).push(id);return rows},[]);
  function check(s,selection){
    const ids=s.cards.filter(id=>selection.has(id)),picked=new Set(ids);
    let count=picked.size,unit=s.unit||'張',hint='';
    if(s.id==='S1'){
      const base={4352:4346,4675:4351,4676:4349};
      count=new Set(ids.map(id=>base[id]||id)).size;
      if(count<ids.length)hint='同職業的原卡與變異卡只計 1 張。';
    }
    if(s.id==='S4'){
      count=pairs(s).filter(pair=>pair.every(id=>picked.has(id))).length;
      unit='對';
      if(ids.length>count*2)hint='只計算已湊齊的原卡與強化版。';
    }
    const matched=(s.regionPairs||[]).filter(rule=>rule.cards.every(group=>group.some(id=>picked.has(id))));
    if(s.id==='S17'){
      hint=matched.length?'已配對的減傷屬性為'+[...new Set(matched.flatMap(r=>r.elements))].join('、')+'。':'需各選一張指定配對區域的特殊機制卡。';
    }
    const tiers=s.tiers.map(t=>{
      const missing=Math.max(0,t.count-count);
      const needed=s.id==='S5'&&t.count===7&&!picked.has(4146);
      const active=!missing&&!needed&&(s.id!=='S17'||matched.length>0);
      const status=active?'已湊齊':needed&&!missing?'需 #4146':s.id==='S17'?'需跨區配對':'差 '+missing+' '+unit;
      return {...t,active,status};
    });
    return {count,unit,hint,tiers,matched};
  }
  return {members,byId,find,check,pairs};
}
if(typeof module==='object'&&module.exports)module.exports=createSets;
function mountSetList(){
 const listen=typeof window!=='undefined'&&window.HansApp?.listen||((type,fn)=>window.addEventListener(type,fn));
  const by=id=>document.getElementById(id);
  const data=JSON.parse(by('set-data').textContent),app=createSets(data);
  const esc=v=>String(v??'待確認').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const fmt=v=>esc(v).replace(/([+−-]?\d+(?:\.\d+)?%|×\s*\d+(?:\.\d+)?)/gu,'<strong>$1</strong>');
  const grid=by('sets-grid'),panel=by('panel'),detail=by('detail');
  const kinds=['','卡片套裝','雙卡組合'],picks=new Map(),grades=new Map();
  const slots=[...new Set(data.cards.map(c=>c.slot))];
  const prior=window.HansApp?.saved?.('sets'),help=document.querySelector?.('main details.help');
  if(help)help.open=prior?.help===true;
  // Keep the trial, but recompute its effects from the current catalogue.
  for(const set of data.sets){
    const trial=prior?.trials?.[set.id];
    if(!Array.isArray(trial?.cards))continue;
    picks.set(set.id,new Set(set.cards.filter(id=>trial.cards.includes(id))));
    if(Number.isInteger(trial.grade)&&trial.grade>=0&&trial.grade<set.levels?.length)
      grades.set(set.id,trial.grade);
  }
  let kind='',current=null,previous=null;
  by('stamp').textContent='HANS V'+data.version+'　·　'+data.verified+' 核對';
  by('slot').innerHTML+=slots.map(slot=>'<option>'+esc(slot)+'</option>').join('');
  by('categories').innerHTML=kinds.map((name,i)=>'<button type="button" data-kind="'+i+'">'+(name||'全部')+' <small></small></button>').join('');
  const state=()=>({q:by('q').value.slice(0,100),slot:by('slot').value,scope:by('scope').value,kind});
  function hash(id=''){
    const p=new URLSearchParams(Object.entries(state()).filter(([,v])=>v));
    return '#sets'+(id?'/'+id:'')+(p.size?'?'+p:'');
  }
  const art=c=>'<span class="set-art" title="'+esc(c.name)+'" '+(c.image?'data-art="'+c.id+'"':'')+'>'+(c.image?'':'原卡圖待確認')+'</span>';
  function mountArt(parent){
    for(const box of parent.querySelectorAll('[data-art]')){
      const c=app.members.get(Number(box.dataset.art));
      const info={card:true,path:'cards/'+c.id+'.png',size:c.image,alt:c.name};
      if(!HansPortraits.mount(box,info,box.clientWidth,box.clientHeight,true))box.textContent='圖片暫無法顯示';
    }
  }
  function tile(s){
    const members=s.cards.map(id=>app.members.get(id)),pair=s.kind==='雙卡組合';
    const n=5,visible=members.filter(c=>c.image).slice(0,n);
    const images=visible.length?visible.map(art).join('')+(members.length>visible.length?'<span class="more">+'+(members.length-visible.length)+'</span>':''):'<small class="set-missing">原卡圖待確認 · '+esc(members.slice(0,2).map(c=>c.name).join('、'))+(members.length>2?' 等':'')+'</small>';
    const where=pair?members.map(c=>esc(c.name)).join(' ＋ '):'';
    const levels=s.tiers.map(t=>'<li><b>'+t.count+' '+esc(s.unit||'張')+'</b><span>'+fmt(t.effect)+'</span></li>').join('');
    const type=pair?'雙卡組合':members.length+' 張成員卡';
    return '<a class="set-tile" aria-haspopup="dialog" href="'+esc(hash(s.id))+'"><div class="set-title"><h2>'+esc(s.name)+'</h2><small>'+type+'</small></div>'+
      '<div class="set-preview">'+images+'</div>'+(pair?'<p class="pair-names">'+where+'</p>':'')+
      '<ul class="thresholds">'+levels+'</ul><div class="set-link">'+(pair?'主卡原卡效果':'查看成員')+' · 試配 →</div></a>';
  }
  function draw(sync=false){
    const params=state(),items=app.find(params);
    for(const button of by('categories').querySelectorAll('[data-kind]')){
      const label=kinds[Number(button.dataset.kind)];
      button.setAttribute('aria-pressed',String(kind===label));
      button.querySelector('small').textContent=app.find({...params,kind:label}).length;
    }
    by('counter').textContent='顯示 '+items.length+' / '+data.sets.length+' 組';
    grid.innerHTML=items.map(tile).join('')||'<div class="empty">沒有符合的套裝。<button type="button" id="clear">清除篩選</button></div>';
    if(by('clear'))by('clear').onclick=reset;
    mountArt(grid);
    if(sync)try{history.replaceState(null,'',hash());window.HansApp?.remember()}catch{}
  }
  function progress(s){
    const p=app.check(s,picks.get(s.id)),level=s.levels?.[grades.get(s.id)||0];
    by('set-progress').textContent='已選 '+picks.get(s.id).size+' 張 · '+(s.id==='S4'?'湊齊 '+p.count+' 對':s.id==='S1'?'有效 '+p.count+' 張':'達成 '+p.tiers.filter(t=>t.active).length+' / '+p.tiers.length+' 項門檻');
    by('set-hint').textContent=p.hint;
    by('conditions').innerHTML=p.tiers.map(t=>'<li class="'+(t.active?'achieved':'')+'"><b>'+t.count+' '+esc(p.unit)+'</b><span>'+fmt(level?.effect||t.effect)+'</span><em>'+esc(t.status)+'</em></li>').join('');
  }
  function show(s){
    current=s;
    if(!picks.has(s.id))picks.set(s.id,new Set());
    const active=picks.get(s.id);
    const member=id=>{
      const c=app.members.get(id),lead=s.levels&&id===s.cards[0]?'主卡 · ':'';
      return '<div class="set-member"><label><input type="checkbox" value="'+id+'" aria-label="試配'+esc(c.name)+' #'+id+'"'+(active.has(id)?' checked':'')+'>'+art(c)+'</label>'+
        '<div><a href="./atlas.html#cards/'+id+'">'+esc(c.name)+' ↗</a><small>'+lead+(c.region?esc(c.region)+' · ':'')+esc(c.slot)+' · #'+id+'</small><small class="from" title="'+esc(c.source)+'">'+esc(c.source)+'</small></div></div>';
    };
    const rows=s.id==='S4'?app.pairs(s).map((pair,i)=>'<div class="member-pair"><b>第 '+(i+1)+' 對</b>'+pair.map(member).join('')+'</div>').join(''):s.cards.map(member).join('');
    const select=s.levels?'<label class="set-grade">主卡等級 <select id="grade">'+s.levels.map((level,i)=>'<option value="'+i+'"'+(i===(grades.get(s.id)||0)?' selected':'')+'>'+esc(level.level)+'</option>').join('')+'</select></label>':'';
    const pairs=(s.regionPairs||[]).map(r=>'<p class="pair-rule">'+esc(r.regions.join(' ＋ '))+' → '+esc(r.elements.join('、'))+'屬性減傷</p>').join('');
    by('return').href=hash();
    detail.innerHTML='<small>'+esc(s.kind)+' · '+s.cards.length+' 張成員卡</small><h2 id="title">'+esc(s.name)+'</h2>'+select+
      '<ul id="conditions" class="thresholds"></ul>'+pairs+(s.note?'<p class="set-note">'+esc(s.note)+'</p>':'')+
      (s.id==='pair-4487'?'<p class="set-note">主卡等級指封印伊夫。兩張可不同級，伊夫的爆率係數另看本身卡等。 <a href="./myths.html#myths/burn">雙伊夫配卡與升級比較 →</a></p>':'')+
      (s.id==='pair-4487'?'<a class="myth-ref" href="./myths.html#myths/burn">查看焰王燃燒範例 →</a>':
       s.id==='S2'?'<a class="myth-ref" href="./myths.html#myths/kiel">比較套裝與齊爾卡片的超頻 →</a>':'')+
      '<div class="pick-bar"><strong id="set-progress" aria-live="polite"></strong><button type="button" id="reset-set">清除試配</button></div>'+
      '<p id="set-hint"></p><p class="sub">勾選卡片檢查門檻，點卡名查看效果及來源。未檢查裝備插槽與實戰觸發條件。</p>'+
      '<div id="members" class="members">'+rows+'</div>';
    window.HansGuide?.bundle(detail,s,active,app);
    progress(s);
    if(by('grade'))by('grade').onchange=e=>{grades.set(s.id,Number(e.target.value));progress(s)};
    by('members').onchange=e=>{
      const id=Number(e.target.value);
      if(!s.cards.includes(id))return;
      if(e.target.checked)active.add(id);else active.delete(id);
      progress(s);
    };
    by('reset-set').onclick=()=>{active.clear();for(const box of by('members').querySelectorAll('input'))box.checked=false;progress(s)};
    if(!panel.open)panel.showModal();
    panel.scrollTop=0;
    by('close').focus({preventScroll:true});
    mountArt(detail);
  }
  function visit({resumeList=false}={}){
    const raw=location.hash.slice(1),split=raw.indexOf('?');
    const [base,id]=(split<0?raw:raw.slice(0,split)).split('/');
    const params=new URLSearchParams(split<0?'':raw.slice(split+1));
    const target=base==='sets'&&app.byId.get(id);
    if(target&&resumeList){show(target);return}
    by('q').value=(params.get('q')||'').slice(0,100);
    by('slot').value=slots.includes(params.get('slot'))?params.get('slot'):'';
    by('scope').value=['new','prior'].includes(params.get('scope'))?params.get('scope'):'';
    kind=kinds.includes(params.get('kind'))?params.get('kind'):'';
    if(target){
      if(!grid.childElementCount||!previous)draw();
      show(target);
    }else{
      if(panel.open)panel.close();
      if(!previous||!current)draw();
      detail.replaceChildren();
      previous?.focus({preventScroll:true});previous=current=null;
    }
  }
  function reset(e){
    e?.preventDefault();kind='';
    for(const id of ['q','scope','slot'])by(id).value='';
    draw(true);by('q').focus();
  }
  grid.onclick=e=>{previous=e.target.closest('.set-tile')};
  by('categories').onclick=e=>{const b=e.target.closest('[data-kind]');if(b){kind=kinds[Number(b.dataset.kind)];draw(true)}};
  by('search').onreset=reset;
  by('search').onsubmit=e=>{e.preventDefault();by('q').blur()};
  by('search').oninput=()=>draw(true);
  by('close').onclick=()=>{location.hash=hash()};
  panel.oncancel=e=>{e.preventDefault();location.hash=hash()};
  listen('resetBrowse',()=>{
    picks.clear();grades.clear();current=previous=null;
    if(help)help.open=false;
  });
  listen('hashchange',visit);
  visit();
  window.HansApp?.persist?.('sets',()=>({
    help:help?.open,
    trials:Object.fromEntries([...picks].filter(([id,ids])=>ids.size||grades.get(id)).map(([id,ids])=>
      [id,{cards:[...ids],grade:grades.get(id)}]))
  }));
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('sets',mountSetList);
else if(typeof document!=='undefined'&&document.getElementById('set-data'))mountSetList();
