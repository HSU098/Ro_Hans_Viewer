'use strict';
function mountEquipment(){
 const listen=typeof window!=='undefined'&&window.HansApp?.listen||((type,fn)=>window.addEventListener(type,fn));
 const by=id=>document.getElementById(id);
 const data=JSON.parse(by('equipment-data').textContent);
 const {item,monster,stage,sets,find}=createEquipmentIndex(data);
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const chapter=n=>n===6?'無際篇章':n?'第'+'一二三四五'[n-1]+'章':'跨章／其他';
 const chapters=[1,2,3,4,5,6,0].map(n=>[String(n),chapter(n)]);
 const slots=['武器','盾牌','頭飾（上）','頭飾（中）','頭飾（下）','盔甲','披肩','鞋子','飾品'];
 const origins=['一般怪物','BOSS','遠征副本','區域套裝','世界王限定','新手裝備','怪物不掉落','來源待確認'];
 const elements=['水','地','火','風','毒','聖','暗','念','不死','無'];
 const areas=[...sets.values()].map(s=>s.region);
 const types=[...new Set(data.items.map(x=>x.type))];
 const panel=by('panel'),results=by('results'),pictures=by('pictures');
 const prior=window.HansApp?.saved?.('equipment');
 const guideBox=document.querySelector?.('.gear-guide'),help=document.querySelector?.('main details.help');
 if(guideBox)guideBox.open=prior?.guide===true;
 if(help)help.open=prior?.help===true;
 if(typeof prior?.pictures==='boolean')pictures.checked=prior.pictures;
 let lastTier;
 if(item.get(prior?.tier?.id)?.stars&&Number.isInteger(prior.tier.value)&&prior.tier.value>=1&&prior.tier.value<=12)
   lastTier={id:prior.tier.id,value:prior.tier.value};
 by('stamp').textContent='HANS   V'+data.version+'　·　'+data.verified+' 核對';
 by('type').innerHTML='<option value="">全部類型</option>'+types.map(t=>'<option>'+esc(t)+'</option>').join('');
 by('set').innerHTML='<option value="">不限套裝</option>'+[...sets.values()].map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');
 const guide=data.frontier;
 let mode=guide&&equipmentMode(guide,typeof prior?.mode==='string'?prior.mode:'normal');
 function modePicker(id){
   return '<label class="gear-mode">適用模式<select id="'+id+'">'+Object.entries(equipmentModes).map(([key,name])=>
     '<option value="'+key+'"'+(key===mode.key?' selected':'')+'>'+name+'</option>').join('')+'</select></label>';
 }
 function gradeList(){
   return mode.factors.map((f,i)=>'<span>第 '+(i+1)+' 階<b>×'+f.toFixed(3).replace(/0$/,'')+'</b></span>').join('');
 }
 function switchMode(value){
   mode=equipmentMode(guide,value);
   by('guide-mode').value=mode.key;
   by('gear-grades').innerHTML=gradeList();
 }
 if(guide){
   by('guide').innerHTML='<h3>周目與裝備階級</h3><p>'+esc(guide.gradeNote)+'</p>'+
     modePicker('guide-mode')+'<div class="gear-grades" id="gear-grades" aria-live="polite">'+gradeList()+'</div>'+
     '<p>'+esc(guide.modeNote)+'例如六周目的一般倍率為 ×2.00，改用世界王時為 ×1.50。</p>'+
     '<p>階級依取得周目判定，與裝備的 T 值分開。上述倍率不計入圖鑑數值。</p>'+
     '<h3>武器屬性與鐵匠鍛造</h3><p>無際武器共 24 把，23 把有明列屬性。船錨扳手沿用遊戲的預設無屬性。</p><p>'+esc(guide.forgeNote)+'</p>'+
     '<h3>五區套裝</h3><p>'+esc(guide.setNote)+'</p><div class="pills">'+[...sets.values()].map(s=>
       '<a class="pill" href="#equipment?set='+encodeURIComponent(s.id)+'">'+esc(s.region+' · '+s.name)+'</a>').join('')+'</div>';
   by('guide-mode').onchange=event=>switchMode(event.target.value);
 }
 const controls={
   q:by('q'),type:by('type'),sort:by('sort'),set:by('set'),group:by('group'),
   chapter:createCardGS.checks(by('chapter'),'章節',chapters,refresh),
   slot:createCardGS.checks(by('slot'),'部位',slots,refresh),
   source:createCardGS.checks(by('source'),'來源',origins,refresh),
   region:createCardGS.checks(by('region'),'區域',areas,refresh),
   element:createCardGS.checks(by('element'),'屬性',elements,refresh)
 };
 const pageSize=24;
 let page=1,query='',lastList=null;
 function load(params){
   for(const [key,field] of Object.entries(controls))field.value=(params.get(key)||'').slice(0,100);
   if(!controls.sort.value)controls.sort.value='id';
   page=Math.max(1,parseInt(params.get('page'),10)||1);
 }
 function stats(x){
   if(!x.base)return '<small>基礎能力待確認</small>';
   const labels={atk:'物理攻擊',matk:'魔法攻擊',def:'防禦'};
   return '<div class="gear-stats">'+Object.entries(labels).map(([key,label])=>
     '<span title="'+label+'">'+key.toUpperCase()+' <b>'+esc(x.base[key]??'待確認')+'</b></span>').join('')+'</div>';
 }
 const category=x=>x.slot==='武器'?x.slot+' · '+x.type:x.slot;
 const origin=x=>x.worldBoss?esc(x.worldBoss)+'限定頭飾':x.set?esc(sets.get(x.set).name):x.starter?'新手裝備':x.unavailableDrop?'怪物不掉落':'來源待確認';
 const image=x=>!pictures.checked?'':x.icon?'<span class="gear-icon" data-gear="'+x.id+'"></span>':'<span class="gear-icon gear-missing">圖示<br>待確認</span>';
 const badges=x=>x.region?'<div class="gear-badges"><span>'+esc(x.region)+'</span>'+
   (x.element?'<strong>'+esc(x.element)+'屬性</strong>':x.set?'<strong>套裝部件</strong>':'')+'</div>':'';
 function draw(root,mini){
   for(const holder of root.querySelectorAll('[data-gear]')){
     const x=item.get(Number(holder.dataset.gear));
     const path=mini?x.icon:x.art||x.icon;
     const size=mini?40:120;
     if(!HansPortraits.mount(holder,{path,alt:x.name,item:true},size,size,mini))holder.textContent='無圖';
   }
 }
 function tile(x){
   const names=(ids,map,unit)=>esc(map.get(ids[0]).name)+(ids.length>1?' 等 '+ids.length+unit:'');
   const sources=[x.monsters.length&&names(x.monsters,monster,' 種怪物'),x.direct.length&&names(x.direct,stage,' 個副本')].filter(Boolean);
   return '<a class="tile" href="#equipment/'+x.id+query+'" aria-haspopup="dialog">'+
     '<div class="lead">'+image(x)+'<div><small>'+esc(category(x))+'　#'+x.id+'</small><h2>'+esc(x.name)+'</h2></div></div>'+
     badges(x)+stats(x)+'<div class="gear-source">'+(sources.join(' · ')||origin(x))+'</div></a>';
 }
 function starInfo(x){
   if(!x.stars)return '<p class="sub">★ 固有加成待確認</p>';
   return '<div class="gear-star"><label>★ 固有加成 <select id="star-tier" aria-label="固有加成的有效裝備等級">'+
     Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'">T'+(i+1)+'</option>').join('')+'</select></label>'+
     '<div id="star-values" aria-live="polite">'+esc(equipmentStars(x).join('、'))+'</div></div>'+
     '<p class="sub">選擇有效 T 值查看基礎加成，不含精煉、升星、無際周目倍率與套裝效果。</p>';
 }
 function setPerks(s){
   return s.bonus.map(b=>{
     let text=esc(b.statsText||b.effect);
     if(b.mechanism){
       const title=b.mechanism.match(/^【.+?】/)?.[0]||'區域機制';
       text+='<span class="gear-trigger'+(mode.limited?' inactive':'')+'">'+
         esc(mode.limited?title+'在'+mode.name+'不觸發。':b.mechanism)+'</span>';
     }
     if(b.cooldownNote)text+='<span class="gear-trigger">'+esc(b.cooldownNote)+'</span>';
     return '<div><b>'+b.pieces+' 件</b><span>'+text+'</span></div>';
   }).join('');
 }
 function setInfo(x,s,stages){
   const parts=s.pieces.map(group=>'<div class="gear-parts">'+group.map(id=>{
     const label=esc(item.get(id).name);
     return id===x.id?'<b aria-current="true">'+label+'</b>':'<a href="#equipment/'+id+query+'">'+label+'</a>';
   }).join('<small>或</small>')+'</div>').join('');
   return '<h3>'+esc(s.name)+' · '+s.pieces.length+' 個部位</h3><p>'+esc(guide.setNote)+'</p>'+parts+
     modePicker('gear-set-mode')+'<p class="sub">'+esc(guide.modeNote)+'</p>'+
     '<div class="gear-perks" id="gear-perks" aria-live="polite">'+setPerks(s)+'</div><h3>'+esc(s.region)+' · 套裝取得</h3><p>'+esc(s.drop)+'</p>'+
     '<p class="sub">機率按套裝部件計算。指定部位與個人取得率待確認。</p>'+stages(s.stages.filter(id=>stage.has(id)));
 }
 function detail(x){
   const link=(kind,id,text)=>'<a class="pill" href="./atlas.html#'+kind+'/'+encodeURIComponent(id)+'">'+esc(text)+'</a>';
   const stages=ids=>'<div class="pills">'+ids.map(id=>{
     const s=stage.get(id);
     const noDrop=['劇情','無限之塔'].includes(s.mode);
     return link('stages',id,s.name+' · '+s.mode+(noDrop?'（不掉落裝備）':''));
   }).join('')+'</div>';
   let html='<div class="lead">'+image(x)+'<div><small>'+esc(category(x))+'　#'+x.id+'</small><h2 id="title">'+esc(x.name)+'</h2>'+
     badges(x)+stats(x)+'</div></div>'+starInfo(x);
   if(x.element){
     html+='<h3>武器原始屬性 · '+esc(x.element)+'屬性</h3><p>'+
       (x.defaultElement?'遊戲的固定屬性表未列此武器，未鍛造時按預設無屬性處理。':'遊戲的固定屬性表列為'+esc(x.element)+'屬性。')+
       '</p><p class="sub">'+esc(guide.forgeNote)+'</p>';
   }
   if(x.set)html+=setInfo(x,sets.get(x.set),stages);
   if(x.worldBoss)html+='<h3>世界王限定頭飾</h3><p><a href="./atlas.html#monsters/wb_lost_dragon">'+esc(x.worldBoss)+'</a> · 每週四、週日出現。實際取得條件與機率待確認。</p>';
   if(x.direct.length)html+='<h3>遠征副本裝備池</h3>'+stages(x.direct);
   if(x.monsters.length){
     html+='<h3>掉落候選怪物與出現關卡</h3><p class="sub">關卡僅供尋找怪物，實際掉率待確認。副本獎勵依各自的裝備池分配。</p>';
     for(const id of x.monsters){
       const m=monster.get(id);
       html+='<section class="gear-route">'+link('monsters',id,m.name+' · '+m.type)+
         (m.stages.length?stages(m.stages):'<small>出現關卡待確認</small>')+'</section>';
     }
   }else if(!x.direct.length&&!x.set&&!x.worldBoss){
     html+='<h3>取得來源</h3><p>'+origin(x)+(x.unavailableDrop?'，取得方式待確認':'')+'</p>';
   }
   by('detail').innerHTML=html;
   if(x.set)by('gear-set-mode').onchange=event=>{
     switchMode(event.target.value);
     by('gear-perks').innerHTML=setPerks(sets.get(x.set));
   };
   const tier=by('star-tier');
   if(tier){
     tier.onchange=()=>{
       lastTier={id:x.id,value:Number(tier.value)};
       by('star-values').textContent=equipmentStars(x,lastTier.value).join('、');
     };
     if(lastTier?.id===x.id){tier.value=String(lastTier.value);tier.onchange()}
   }
   by('return').href='#equipment'+query;
   if(!panel.open)panel.showModal();
   panel.scrollTop=0;
   draw(by('detail'),false);
 }
 function render(){
   const params=new URLSearchParams();
   for(const [key,{value}] of Object.entries(controls)){
     if(value&&!(key==='sort'&&value==='id'))params.set(key,value);
   }
   const rows=find(Object.fromEntries(params));
   const pages=Math.max(1,Math.ceil(rows.length/pageSize));
   page=Math.min(pages,page);
   if(page>1)params.set('page',page);
   query=params.size?'?'+params:'';
   const key=query+':'+pictures.checked;
   if(lastList===key)return;
   lastList=key;
   const offset=(page-1)*pageSize,visible=rows.slice(offset,offset+pageSize);
   by('count').textContent=rows.length?'顯示 '+(offset+1)+'–'+(offset+visible.length)+' 件，共 '+rows.length+' 件':'找不到符合條件的裝備';
   results.innerHTML=visible.map(tile).join('')||'<div class="empty">請試試其他關鍵字或放寬篩選條件。<button id="clear">清除篩選</button></div>';
   if(!rows.length)by('clear').onclick=reset;
   draw(results,true);
   by('pager').innerHTML=pages>1?'<button id="prev" '+(page===1?'disabled':'')+'>上一頁</button><span>'+page+' / '+pages+'</span><button id="next" '+(page===pages?'disabled':'')+'>下一頁</button>':'';
   if(pages>1){
     by('prev').onclick=()=>turn(-1);
     by('next').onclick=()=>turn(1);
   }
 }
 function update(){
   render();
   const hash='#equipment'+query;
   try{history.replaceState(null,'',hash);window.HansApp?.remember()}catch{location.replace(hash)}
 }
 function refresh(){page=1;update()}
 function turn(delta){page+=delta;update();by('count').scrollIntoView({block:'start'})}
 function reset(){load(new URLSearchParams());refresh();by('q').focus()}
 function visit({resumeList=false}={}){
   if(location.hash==='#search'){by('q').focus();if(lastList!==null)return}
   const [key,search]=location.hash.slice(1).split('?');
   const id=key.match(/^equipment\/(\d+)$/)?.[1];
   const target=id&&item.get(Number(id));
   if(!target||!resumeList){
     load(new URLSearchParams(search??location.search));
     render();
   }
   if(target)detail(target);
   else if(panel.open)panel.close();
 }
 function close(){location.replace('#equipment'+query)}
 by('search').onsubmit=e=>{e.preventDefault();refresh()};
 by('search').onreset=e=>{e.preventDefault();reset()};
 controls.q.oninput=refresh;
 controls.sort.onchange=controls.type.onchange=controls.group.onchange=controls.set.onchange=refresh;
 pictures.onchange=update;
 by('close').onclick=close;
 panel.oncancel=e=>{e.preventDefault();close()};
 listen('hashchange',visit);
 visit();
 window.HansApp?.persist?.('equipment',()=>({
   pictures:pictures.checked,mode:mode?.key,tier:lastTier,guide:guideBox?.open,help:help?.open
 }));
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('equipment',mountEquipment);
else mountEquipment();
