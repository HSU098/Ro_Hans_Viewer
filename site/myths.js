'use strict';

function mythTopic(hash){
  const name=hash.split('/')[1];
  return ['skill','mammoth','overflow','kiel','forge','gear','build','world'].includes(name)&&hash==='#myths/'+name?name:'burn';
}
if(typeof module==='object'&&module.exports)module.exports=mythTopic;

function mountMyths(){
  const app=window.HansApp;
  const tabs=[...document.querySelectorAll('#myth-topics a')];
  const sections=[...document.querySelectorAll('[data-myth]')];
  const icons={
    burn:{path:'cards/4430.png',size:[300,400],card:true},
    kiel:{path:'cards/4403.png',size:[300,400],card:true},
    overflow:{path:'icons/wz_jupitel.png',size:[24,24],icon:true},
    skill:{path:'icons/ab_adoramus.png',size:[24,24],icon:true},
    mammoth:{path:'cards/4462.png',size:[300,400],card:true}
  };
  function show(){
    const name=mythTopic(location.hash);
    for(const a of tabs){
      if(a.hash==='#myths/'+name)a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    for(const section of sections){
      section.hidden=section.dataset.myth!==name;
      if(section.hidden)continue;
      const holder=section.querySelector('.myth-image');
      if(holder&&!HansPortraits.mount(holder,{...icons[name],alt:''},48,60,false))holder.hidden=true;
      if(name==='skill'){
        const bolt=section.querySelector('.myth-firebolt');
        if(!HansPortraits.mount(bolt,{...icons.skill,path:'icons/mg_firebolt.png',alt:''},48,60,false))bolt.hidden=true;
      }
      if(name==='burn'){
        const sealed=section.querySelector('.myth-sealed');
        if(!HansPortraits.mount(sealed,{...icons.burn,path:'cards/4487.png',alt:''},48,60,false))sealed.hidden=true;
      }
    }
  }
  if(app){
    // Navigation and scroll restoration use the hash. There are no editable fields.
    app.persist('myths',()=>({}));
    app.listen('hashchange',show);
  }else window.addEventListener('hashchange',show);
  show();
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('myths',mountMyths);
else if(typeof document!=='undefined')mountMyths();
