'use strict';

function createMyths(data,model){
  // Raw card coefficients for 4462. The game displays only two decimals.
  // The raid entry between 改⁵ and 改⁵+1 is not a playable tier of this card.
  const factors=[
    [3.266,.8165],[3.45,.8625],[3.611,.9028],[3.749,.9373],[3.887,.9718],[3.979,.9948],
    [7.958,1.9896],[13.5286,3.3823],[20.2929,5.0735],[26.3808,6.5955],[31.6728,7.9186]
  ];
  function burn({hit,points,dot,left}){
    const added=hit*(points/10)*(1+dot/100);
    const carry=added*left/10;
    const total=carry+added;
    return {added,carry,total,second:total/10,tick:total/20};
  }
  function skill({matk,bonus,global,shots,crit,element}){
    const power=model.attackPower(matk,1);
    const hit=data.firebolt*power*(1+bonus/100)*(1+global/100)*element;
    const critical=hit*crit/100;
    return {power,hit,critical,all:hit*shots,allCritical:critical*shots};
  }
  function mammoth({avg,last,hp,tier}){
    const [multiple,scaling]=factors[tier];
    const average=(avg*97+last*3)/100;
    const card=data.cardHP[tier];
    const hpFactor=1+Math.max(0,card+hp)/100*scaling;
    const raw=average*multiple*hpFactor;
    return {average,card,multiple,scaling,hpFactor,normal:Math.max(1,Math.round(raw)),
      reduced:Math.max(1,Math.round(raw*.5))};
  }
  function topic(hash){
    const name=hash.split('/')[1];
    return ['skill','mammoth'].includes(name)&&hash==='#myths/'+name?name:'burn';
  }
  return {burn,skill,mammoth,topic,factors};
}
if(typeof module==='object'&&module.exports)module.exports=createMyths;

function mountMyths(){
  const data=JSON.parse(document.getElementById('myth-data').textContent);
  const calc=createMyths(data,HansModel);
  const app=window.HansApp;
  const tabs=[...document.querySelectorAll('#myth-topics a')];
  const sections=[...document.querySelectorAll('[data-myth]')];
  const tier=document.querySelector('[data-myth] select[name="tier"]');
  data.tiers.forEach((label,i)=>tier.add(new Option(label,String(i),!i,!i)));
  const fields=section=>Array.from(section.querySelectorAll('input,select'));
  const values=section=>Object.fromEntries(fields(section).map(f=>[f.name,Number(f.value)]));
  const valid=f=>f.value!==''&&Number.isFinite(Number(f.value))&&f.validity.valid;
  const num=(n,places=2)=>n.toLocaleString('zh-TW',{maximumFractionDigits:places});
  const metric=(label,n)=>'<div><dt>'+label+'</dt><dd>'+num(n)+'</dd></div>';
  const step=(label,value)=>'<p><span>'+label+'</span><b>'+value+'</b></p>';
  function explain(name,x){
    if(name==='burn'){
      if(!x.points)return '<p>尚未點出「燃燒」，這項天賦不會新增燃燒傷害。</p>';
      const y=calc.burn(x);
      return step('本次新增',num(x.hit)+' × '+x.points*10+'% × '+num(1+x.dot/100,5)+' ＝ '+num(y.added))+
        step('上次剩餘',num(y.added/10)+' × '+num(x.left)+' 秒 ＝ '+num(y.carry))+
        '<dl>'+metric('接下來 10 秒總計',y.total)+metric('每秒傷害',y.second)+metric('平均每跳',y.tick)+'</dl>';
    }
    if(name==='skill'){
      const y=calc.skill(x);
      return step('攻擊倍率','× '+num(y.power,5))+
        step('單發一般',data.firebolt+' × '+num(y.power,5)+' × '+num(1+x.bonus/100,4)+' × '+num(1+x.global/100,4)+' × '+x.element)+
        '<dl class="myth-pairs">'+metric('單發一般',y.hit)+metric('單發暴擊',y.critical)+
        metric(x.shots+' 發全一般',y.all)+metric(x.shots+' 發全暴擊',y.allCritical)+'</dl>';
    }
    const y=calc.mammoth(x);
    return step('更新後平均',num(x.avg)+' × 97% ＋ '+num(x.last)+' × 3% ＝ '+num(y.average))+
      step('最大 HP 加成','本卡 '+num(y.card)+'% ＋ 其他 '+num(x.hp)+'% ＝ '+num(y.card+x.hp)+'%')+
      step('每隻目標',num(y.average)+' × '+y.multiple+' × (1 ＋ '+num((y.card+x.hp)/100,6)+' × '+y.scaling+')')+
      '<dl class="myth-pairs">'+metric('一般踐踏',y.normal)+metric('減半情境',y.reduced)+'</dl>';
  }
  function render(section){
    const invalid=fields(section).find(f=>!valid(f));
    const result=section.querySelector('.myth-output');
    if(invalid){
      result.textContent='請檢查「'+invalid.parentElement.firstChild.textContent+'」'+
        (invalid.type==='number'?'，請輸入 '+invalid.min+' 至 '+invalid.max+(invalid.step==='any'?' 的數字。':' 的整數。'):'。');
      return;
    }
    // The template contains only fixed captions and validated numeric values.
    result.innerHTML=explain(section.dataset.myth,values(section));
  }
  const icons={
    burn:{path:'icons/mg_fireball.png',size:[24,24],icon:true},
    skill:{path:'icons/mg_firebolt.png',size:[24,24],icon:true},
    mammoth:{path:'cards/4462.png',size:[300,400],card:true}
  };
  function show(){
    const name=calc.topic(location.hash);
    for(const a of tabs){
      if(a.hash==='#myths/'+name)a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    for(const section of sections){
      section.hidden=section.dataset.myth!==name;
      if(section.hidden)continue;
      const holder=section.querySelector('.myth-image');
      if(!HansPortraits.mount(holder,{...icons[name],alt:''},48,60,false))holder.hidden=true;
      render(section);
    }
  }
  for(const section of sections){
    section.addEventListener('input',()=>render(section));
    section.addEventListener('change',()=>render(section));
    section.querySelector('[data-reset]').onclick=()=>{
      for(const f of fields(section)){
        if(f.tagName==='SELECT')f.selectedIndex=Math.max(0,Array.from(f.options).findIndex(o=>o.defaultSelected));
        else f.value=f.defaultValue;
      }
      render(section);
    };
  }
  function snapshot(){
    return Object.fromEntries(sections.map(section=>[section.dataset.myth,{
      inputs:Object.fromEntries(fields(section).filter(valid).map(f=>[f.name,Number(f.value)])),
      expanded:Array.from(section.querySelectorAll('details'),el=>el.open)
    }]));
  }
  function restore(saved){
    for(const section of sections){
      const state=saved[section.dataset.myth];
      for(const f of fields(section)){
        const n=state?.inputs?.[f.name];
        if(!Number.isFinite(n))continue;
        const previous=f.value;
        f.value=String(n);
        if(!valid(f))f.value=previous;
      }
      section.querySelectorAll('details').forEach((el,i)=>{el.open=state?.expanded?.[i]===true});
      if(!section.hidden)render(section);
    }
  }
  if(app){
    app.persist('myths',snapshot,restore);
    app.listen('hashchange',show);
  }else window.addEventListener('hashchange',show);
  show();
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('myths',mountMyths);
else if(typeof document!=='undefined')mountMyths();
