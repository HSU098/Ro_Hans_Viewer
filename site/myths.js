'use strict';

function mythTopic(hash){
  const name=hash.split('/')[1];
  return ['skill','firebolt','mammoth','overflow','kiel','forge','gear','build','world'].includes(name)&&hash==='#myths/'+name?name:'burn';
}
if(typeof module==='object'&&module.exports)module.exports=mythTopic;

function mountMyths(){
  const app=window.HansApp;
  const tabs=[...document.querySelectorAll('#myth-topics a')];
  const groups=[...document.querySelectorAll('.myth-subjects')].map(n=>({nav:n,links:[...n.querySelectorAll('a')]}));
  const sections=[...document.querySelectorAll('[data-myth]')];
  const switches=[...document.querySelectorAll('.rank-controls button')];
  const tables=[...document.querySelectorAll('.rank-results [data-rank]')];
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
    burn:{path:'cards/4430.png',size:[300,400],card:true},
    kiel:{path:'cards/4403.png',size:[300,400],card:true},
    overflow:{path:'icons/wz_jupitel.png',size:[24,24],icon:true},
    skill:{path:'icons/ab_adoramus.png',size:[24,24],icon:true},
    firebolt:{path:'icons/mg_firebolt.png',size:[24,24],icon:true},
    mammoth:{path:'cards/4462.png',size:[300,400],card:true}
  };
  function show(){
    const name=mythTopic(location.hash);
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
      if(name==='burn'){
        const sealed=section.querySelector('.myth-sealed');
        if(!HansPortraits.mount(sealed,{...icons.burn,path:'cards/4487.png',alt:''},48,60,false))sealed.hidden=true;
      }
    }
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
    app.persist('myths',()=>({fixed,plus}),pickRank);
    app.listen('hashchange',show);
  }else window.addEventListener('hashchange',show);
  show();
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('myths',mountMyths);
else if(typeof document!=='undefined')mountMyths();
