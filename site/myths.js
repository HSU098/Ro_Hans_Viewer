'use strict';

function mythTopic(hash){
  const name=hash.split('/')[1];
  return ['arch_bishop','royal_guard','warlock','sorcerer','guillotine_cross','skill','judex','ambush','firebolt','mammoth','gemini','overflow','kiel','aberrant','forge','gear','build','world','frontier','blood','iron'].includes(name)&&hash==='#myths/'+name?name:'burn';
}
// Replay the same simulated hits. HP scales the stomp, never its trigger
// count, the skill hits or the staff. Only a pinned right side can be crossed.
function mammothCurve(data,{scene,metric,left,right,pin}){
  const rows=data.scenes[scene];
  const scale=hp=>100+hp*data.k;
  function score(row,hp){
    const stomp=row.stomp*scale(hp)/scale(data.hp);
    if(metric==='hit')return stomp*data.seconds/row.count;
    return metric==='total'?stomp+row.direct:stomp;
  }
  const a=hp=>score(rows.left,hp),b=hp=>score(rows.right,pin?right:hp);
  const target=b(left);
  const tie=100*(target-a(0))/(a(100)-a(0));
  return {a,b,left:a(left),right:target,tie,pass:Math.floor(tie)+1};
}
if(typeof module==='object'&&module.exports){
  module.exports=mythTopic;
  module.exports.mammothCurve=mammothCurve;
}

function mountMammoth(){
  const root=document.getElementById('myth-branch-chart');
  const data=JSON.parse(document.getElementById('mammoth-curves').textContent);
  const get=s=>root.querySelector(s);
  const scene=get('#mc-scene'),pin=get('#mc-pin'),range=get('#mc-range'),snap=get('#mc-snap');
  const metrics=[...root.querySelectorAll('[data-metric]')];
  const plot=get('.mc-plot'),cursor=get('.mc-cursor'),tie=get('.mc-tie');
  const min=data.hp,limit=5000;
  let max=0;
  const pct=hp=>'+'+hp+'%';
  const fmt=new Intl.NumberFormat('zh-TW',{maximumFractionDigits:1});
  const axis=new Intl.NumberFormat('zh-TW',{maximumFractionDigits:0});
  const state={scene:'full',metric:'stomp',left:min,right:min,pin:false};
  const clamp=hp=>Math.max(min,Math.min(limit,Math.round(hp*10)/10));
  const pos=hp=>100*(hp-min)/(max-min)+'%';
  const sides=['left','right'].map(name=>{
    const box=get('.mc-pair .mc-'+name);
    return {name,input:box.querySelector('input'),count:box.querySelector('span'),value:box.querySelector('strong'),
      line:get('line.mc-'+name),dot:get('.mc-cursor .mc-'+name)};
  });
  range.min=min;
  for(const {input} of sides){
    input.min=min;input.max=limit;
    input.title='總加成範圍 '+pct(min)+' ～ '+pct(limit);
  }
  // A high right-hand target can put the crossing beyond the default
  // +500% viewport. Keep the viewport stable throughout a drag.
  function fit(curve){
    const target=Math.max(state.left,state.right,state.pin?curve.pass:0);
    const end=Math.min(limit,500*Math.ceil(target/500));
    if(end<=max)return;
    max=end;range.max=max;
    const ticks=[min,max===500?150:max/4,max/2,max*0.75,max];
    root.querySelectorAll('.mc-axis span').forEach((tick,i)=>{
      tick.textContent=pct(ticks[i]);tick.style.left=pos(ticks[i]);
    });
  }

  function draw(editing){
    if(!state.pin)state.right=state.left;
    const {left,right,metric}=state;
    const curve=mammothCurve(data,state);
    fit(curve);
    const unit=metric==='hit'?' 傷害':' DPS';
    const peak=Math.max(curve.a(max),curve.b(max));
    const step=peak>20000?5000:peak>8000?2000:1000;
    const top=Math.ceil(peak*1.04/step)*step;
    const y=value=>100-100*value/top+'%';
    for(const button of metrics)button.setAttribute('aria-pressed',String(button.dataset.metric===metric));
    scene.value=state.scene;pin.checked=state.pin;
    range.value=left;
    range.setAttribute('aria-valuetext',(state.pin?'左線 ':'兩線 ')+pct(left));
    get('figcaption').textContent=(state.pin?'左線':'兩線')+'最大 HP 總加成 · 左右拖曳查看傷害';
    get('.mc-high').textContent=axis.format(top);
    get('.mc-mid').textContent=axis.format(top/2);
    cursor.style.left=pos(left);
    for(const {name,input,count,value,line,dot} of sides){
      const score=name==='left'?curve.a:curve.b;
      if(input!==editing)input.value=state[name];
      count.textContent=data.scenes[state.scene][name].count;
      value.textContent=fmt.format(curve[name])+unit;
      line.setAttribute('y1',y(score(min)));
      line.setAttribute('y2',y(score(max)));
      dot.style.top=y(curve[name]);
    }
    tie.hidden=!state.pin||curve.tie<min||curve.tie>max;
    if(!tie.hidden){tie.style.left=pos(curve.tie);tie.style.top=y(curve.right)}
    const diff=curve.left-curve.right;
    const label=metrics.find(button=>button.dataset.metric===metric).textContent;
    get('.mc-result strong').textContent=label+' · '+(Math.abs(diff)<0.05?'兩線相近':
      (diff>0?'左線':'右線')+'多 '+fmt.format(Math.abs(diff))+unit+'（'+fmt.format(100*Math.abs(diff)/Math.min(curve.left,curve.right))+'%）');
    get('.mc-result p').textContent=(state.pin?'右線固定 ':'若把右線固定在 ')+pct(right)+'，左線從 '+pct(curve.pass)+' 起反超（整數比較）。';
    snap.disabled=curve.pass>limit;
    snap.textContent=snap.disabled?'超出圖表範圍':state.pin?'移到反超點':'固定右線看反超點';
  }
  for(const button of metrics)button.onclick=()=>{state.metric=button.dataset.metric;draw()};
  scene.onchange=()=>{state.scene=scene.value;draw()};
  pin.onchange=()=>{state.pin=pin.checked;draw()};
  get('#mc-reset').onclick=()=>{
    state.pin=false;state.left=min;max=0;draw();
  };
  snap.onclick=()=>{
    const {pass}=mammothCurve(data,state);
    state.pin=true;state.left=clamp(pass);draw();
  };
  for(const {name,input} of sides){
    input.oninput=()=>{
      const hp=input.valueAsNumber;
      if(!Number.isFinite(hp)||hp<min||hp>limit)return;
      if(name==='right')state.pin=true;
      state[name]=clamp(hp);draw(input);
    };
    input.onblur=()=>draw();
  }
  range.oninput=()=>{state.left=range.valueAsNumber;draw()};
  function drag(e){
    const bounds=plot.getBoundingClientRect();
    if(!bounds.width)return;
    const hp=Math.min(max,clamp(min+(max-min)*(e.clientX-bounds.left)/bounds.width));
    if(hp===state.left)return;
    range.value=hp;
    range.dispatchEvent(new Event('input',{bubbles:true}));
  }
  // Keep vertical scrolling possible on a phone.
  let start=null;
  plot.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    plot.setPointerCapture(e.pointerId);
    start=e.pointerType==='touch'?e.clientX:null;
    if(start===null)drag(e);
  };
  plot.onpointermove=e=>{
    if(!plot.hasPointerCapture(e.pointerId)||start!==null&&Math.abs(e.clientX-start)<5)return;
    start=null;drag(e);
  };
  plot.onpointerup=e=>{
    if(!plot.hasPointerCapture(e.pointerId))return;
    drag(e);plot.releasePointerCapture(e.pointerId);
  };
  draw();root.hidden=false;
  return {state,restore(saved){
    if(!saved)return;
    if([...scene.options].some(o=>o.value===saved.scene))state.scene=saved.scene;
    if(metrics.some(b=>b.dataset.metric===saved.metric))state.metric=saved.metric;
    state.pin=saved.pin===true;
    for(const name of ['left','right'])if(Number.isFinite(saved[name]))state[name]=clamp(saved[name]);
    draw();
  }};
}

function mountMyths(){
  const app=window.HansApp;
  const tabs=[...document.querySelectorAll('#myth-topics a')];
  const groups=[...document.querySelectorAll('.myth-subjects')].map(n=>({nav:n,links:[...n.querySelectorAll('a')]}));
  const sections=[...document.querySelectorAll('[data-myth]')];
  const switches=[...document.querySelectorAll('.rank-controls button')];
  const tables=[...document.querySelectorAll('.rank-results [data-rank]')];
  const mammoth=mountMammoth();
  let fixed='fire',plus='0';
  function pickRank(state){
    if(!['fire','seal'].includes(state?.fixed)||!['0','1','2','3','4','5'].includes(state.plus))return;
    fixed=state.fixed;plus=String(state.plus);
    for(const button of switches){
      const selected=button.dataset.fixed?button.dataset.fixed===fixed:button.dataset.plus===plus;
      button.setAttribute('aria-pressed',String(selected));
    }
    for(const table of tables)table.hidden=table.dataset.rank!==fixed+'-'+plus;
  }
  for(const button of switches)button.addEventListener('click',()=>pickRank({
    fixed:button.dataset.fixed||fixed,plus:button.dataset.plus||plus
  }));
  const icons={
    arch_bishop:{path:'icons/ab_adoramus.png',size:[24,24],icon:true},
    royal_guard:{path:'icons/lg_shieldpress.png',size:[24,24],icon:true},
    warlock:{path:'icons/wl_jackfrost.png',size:[24,24],icon:true},
    sorcerer:{path:'icons/so_diamonddust.png',size:[24,24],icon:true},
    guillotine_cross:{path:'icons/gc_crossimpact.png',size:[24,24],icon:true},
    burn:{path:'cards/4430.png',size:[300,400],card:true},
    aberrant:{path:'cards/4699.png',size:[300,400],card:true},
    kiel:{path:'cards/4403.png',size:[300,400],card:true},
    overflow:{path:'icons/wz_jupitel.png',size:[24,24],icon:true},
    skill:{path:'icons/ab_adoramus.png',size:[24,24],icon:true},
    ambush:{path:'icons/gc_crossripperslasher.png',size:[24,24],icon:true},
    judex:{path:'icons/ab_judex.png',size:[24,24],icon:true},
    firebolt:{path:'icons/mg_firebolt.png',size:[24,24],icon:true},
    mammoth:{path:'cards/4462.png',size:[300,400],card:true},
    gemini:{path:'cards/4354.png',size:[300,400],card:true}
  };
  if(app&&window.HansGuide?.transfer){
    for(const link of document.querySelectorAll('a[data-apply-plan]')){
      const {job,skill,cards,stage,enemy,phase}=link.dataset,hash=link.hash;
      const label=stage==='raid_r5'?'套用配點與七張卡 →':'帶入第五章章節王 →';
      const action=window.HansGuide.transfer(link.parentElement,label,()=>({guide:{job,skill,cards,stage,enemy,phase,hash}}));
      action.title='沿用自己的能力與裝備，替換配點與插卡，可復原';
      link.replaceWith(action);
    }
  }
  function show(){
    const name=mythTopic(location.hash);
    const compare=document.getElementById('job-compare');
    if(compare)compare.hidden=!compare.querySelector('[data-job-row="'+name+'"]');
    const hash='#myths/'+name;
    let category=hash;
    for(const {nav,links} of groups){
      nav.hidden=!links.some(a=>a.hash===hash);
      if(!nav.hidden)category=links[0].hash;
      for(const a of links)mark(a,hash);
    }
    for(const a of tabs)mark(a,category);
    for(const section of sections){
      section.hidden=section.dataset.myth!==name;
      if(section.hidden)continue;
      const holder=section.querySelector('.myth-image');
      if(holder&&!HansPortraits.mount(holder,{...icons[name],alt:''},48,60,false))holder.hidden=true;
      if(name==='blood'||name==='iron'){
        for(const node of section.querySelectorAll('[data-portrait]')){
          const info={path:'cards/'+node.dataset.portrait+'.png',size:[300,400],card:true,alt:''};
          node.hidden=!HansPortraits.mount(node,info,42,56,false);
        }
      }
      if(name==='burn'){
        const sealed=section.querySelector('.myth-sealed');
        if(!HansPortraits.mount(sealed,{...icons.burn,path:'cards/4487.png',alt:''},48,60,false))sealed.hidden=true;
      }
    }
  }
  for(const link of document.querySelectorAll('#job-compare a')){
    link.addEventListener('click',event=>{
      if(!event.button&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey)document.getElementById('job-compare').open=false;
    });
  }
  function mark(a,active){
    if(a.hash===active)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  }
  // Follow in-article links from the new heading. Restoring a saved view
  // or travelling through history must leave the reader's position alone.
  for(const link of document.querySelectorAll('[data-myth] a[href*="#myths/"]')){
    link.addEventListener('click',event=>{
      if(event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
      const target=sections.find(section=>link.hash==='#myths/'+section.dataset.myth);
      requestAnimationFrame(()=>{
        if(!target?.isConnected||target.hidden||location.hash!==link.hash)return;
        const title=target.querySelector('h2');
        title.tabIndex=-1;
        title.focus({preventScroll:true});
        target.scrollIntoView({block:'start',behavior:'instant'});
      });
    });
  }
  if(app){
    // Keep the reader's comparison without changing skill or equipment inputs.
    app.persist('myths',()=>({fixed,plus,mammoth:{...mammoth.state}}),saved=>{
      pickRank(saved);
      mammoth.restore(saved.mammoth);
    });
    app.listen('hashchange',show);
  }else window.addEventListener('hashchange',show);
  show();
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('myths',mountMyths);
else if(typeof document!=='undefined')mountMyths();
