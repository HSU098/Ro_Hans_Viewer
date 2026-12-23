'use strict';

function createMyths(data,model){
  // Raw card coefficients for 4462. The game displays only two decimals.
  // The raid entry between 改⁵ and 改⁵+1 is not a playable tier of this card.
  const factors=[
    [3.266,.8165],[3.45,.8625],[3.611,.9028],[3.749,.9373],[3.887,.9718],[3.979,.9948],
    [7.958,1.9896],[13.5286,3.3823],[20.2929,5.0735],[26.3808,6.5955],[31.6728,7.9186]
  ];
  // Both ignites use the triggering critical hit. Only the pillar consumes the cooldown bank.
  function burn({damage,ifrit,sealed,event,dot=0,remaining=0,burnCrit=0,rate=100,mult=160,mode=0,bank=0,age=0}){
    const pair=ifrit>=0&&sealed>=0;
    const pillarReady=sealed>=0&&event===1;
    const legacy=mode===2;
    const weight=mode===1?.5:1;
    const chance=legacy?0:Math.min(20,Math.max(0,rate/100*weight));
    const soulRate=ifrit<0||event===3?0:pair?data.pairFlame[sealed]:data.flame[ifrit];
    const fireRate=pillarReady?data.ignite[sealed]:0;
    const pillarRate=pillarReady?(pair?data.pairPillar:data.pillar)[sealed]:0;
    const soulLink=ifrit<0?1:Math.max(1,weight*(1+chance*data.flameK[ifrit]/100));
    const activeBank=sealed>=0&&!legacy&&age<=2?bank:0;
    const nextBank=pillarReady?0:activeBank+(sealed>=0&&!legacy&&event===2?damage:0);
    const carry=pillarReady?activeBank*Math.min(1,data.bankRate[sealed]/100):0;
    const pillarLink=pillarReady?weight*(1+chance*data.pillarK[sealed]/100):1;
    const base=pillarReady?Math.max(damage,(damage+carry)*pillarLink):0;
    const pillar=pillarReady?Math.max(1,Math.round(base*(pillarRate/100))):0;
    const soul=damage*(soulRate/100)*soulLink*(1+dot/100);
    const fire=base*(fireRate/100)*(1+dot/100);
    const added=soul+fire;
    // A missed trigger leaves the old timer alone.
    const total=added>0?remaining+added:null;
    const tick=total===null?null:total/20;
    const critical=burnCrit?mult/100+model.critOverflow(rate/100,mode===1):1;
    const expected=total===null?null:total*(1+Math.min(1,rate/100)*(critical-1));
    return {pair,pillarReady,soulRate,fireRate,pillarRate,pillar,soul,fire,added,total,tick,
      chance,soulLink,activeBank,nextBank,carry,pillarLink,base,second:total===null?null:total/10,critical,expected};
  }
  function overflow(x){
    const skill=data.skills.find(s=>s.id===x.skillId);
    const a=model.chance(skill,x);
    const weights={d:a.d*x.kd,p:a.x*x.kp,c:a.c*x.kc};
    const sum=weights.d+weights.p+weights.c;
    const capped=x.cap>0&&sum>x.cap/100+1e-12;
    const normal=x.base*a.normal,critical=x.base*a.critical;
    const before=x.base*a.mult;
    return {skill,a,weights,sum,capped,normal,critical,before,gain:(a.critical/a.mult-1)*100};
  }
  // Per normal kill, normal kill cap per game second, elite/boss refund.
  // Card descriptions round these parameters, so retain four places here.
  const refunds=[
    [[.0568,.284,1.42],[.06,.3,1.5],[.0628,.314,1.57],[.0652,.326,1.63],[.0676,.338,1.69],
     [.0692,.346,1.73],[.1384,.5,3],[.2353,.5,3],[.3529,.5,3],[.4588,.5,3],[.5508,.5,3]],
    [[.1137,.5,2.8414],[.1201,.5,3],[.1257,.5,3],[.1305,.5,3],[.1353,.5,3],
     [.1385,.5,3],[.277,.5,3],[.4709,.5,3],[.7064,.5,3],[.9183,.5,3],[1.1025,.5,3]]
  ];
  function kiel({hero,tier,restricted,minor,big,jobLeft,cardLeft}){
    const [per,cap,elite]=refunds[restricted?0:hero][tier];
    const regular=Math.min(per*minor,cap);
    const refund=regular+big*elite;
    return {per,cap,elite,regular,refund,job:Math.max(0,jobLeft-refund),card:cardLeft};
  }
  function skill({matk,bonus,global,shots,crit,element}){
    const power=model.attackPower(matk,1);
    const hit=data.firebolt*power*(1+bonus/100)*(1+global/100)*element;
    const critical=hit*crit/100;
    return {power,hit,critical,all:hit*shots,allCritical:critical*shots};
  }
  // Each branch spends 12 points after learning the skill. Adoramus uses one
  // shared repeat roll. The repeat fires after 0.2 s without starting another CD.
  function adoramus({adBase=1000,adRepeat=7.5,adCrit=8,adCritical=190,adHaste=10,
    adBonus=0,adHits=0,adMark=1,adOv=0,adK=1,adCap=0}={}){
    const common={crit:adCrit,critical:adCritical,haste:adHaste,bonus:adBonus,
      shots:model.hits.adoramus+adHits,ov:!!adOv,kd:adOv?adK:1,cap:adOv?adCap:0};
    const rain={hits:2,cd:.18,echo:1},radiant={dmg:1.34,critical:.3,cd:.12};
    function branch(talent,repeat){
      const s=model.simulate(data.adoramus,{...common,repeat},talent);
      const {twice,hit,extra}=s.odds;
      const unit=adBase*s.basePerHit*hit;
      // Damage resolves before the mark is applied. If the first burst starts
      // unmarked, only that first hit is excluded, even when volleys overlap.
      const marked=talent===radiant&&adMark!==0;
      const second=unit*s.count*(marked?1.15:1);
      const first=second-(marked&&adMark===1?unit*.15:0);
      const total=first+twice*second;
      return {count:s.count,hits:s.count*(1+twice),twice,extra,cd:s.before,
        first,second,total,dps:total/s.before};
    }
    const left=branch(rain,adRepeat),right=branch(radiant,adRepeat);
    // On [0,100] the left side is constant, and only the right repeat can vary.
    // Above 100% overflow may change the result, so never extrapolate this line.
    const min=branch(radiant,0),target=branch(rain,0).dps;
    const cross=100*(target*min.cd-min.first)/min.second;
    const winner=Math.abs(left.dps-right.dps)<1e-10*Math.max(left.dps,right.dps)?'tie':
      left.dps>right.dps?'left':'right';
    const lead=(Math.max(left.dps,right.dps)/Math.min(left.dps,right.dps)-1)*100;
    return {left,right,cross,winner,lead};
  }
  function stomp({bursts,casts,targets,prior,actual}){
    const hits=casts===0?actual:bursts*casts*targets;
    const carry=(prior+hits)%8;
    return {hits,triggers:Math.floor((prior+hits)/8),carry,next:8-carry};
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
    return ['skill','mammoth','overflow','kiel'].includes(name)&&hash==='#myths/'+name?name:'burn';
  }
  return {burn,skill,adoramus,mammoth,stomp,overflow,kiel,topic,factors};
}
if(typeof module==='object'&&module.exports)module.exports=createMyths;

function mountMyths(){
  const data=JSON.parse(document.getElementById('myth-data').textContent);
  const calc=createMyths(data,HansModel);
  const app=window.HansApp;
  const tabs=[...document.querySelectorAll('#myth-topics a')];
  const sections=[...document.querySelectorAll('[data-myth]')];
  for(const tier of document.querySelectorAll('[data-myth] select[data-tier]')){
    data.tiers.forEach((label,i)=>tier.add(new Option(label,String(i),!i,!i)));
  }
  const choose=document.querySelector('[data-myth] select[name="skillId"]');
  const groups=new Map();
  for(const s of data.skills){
    if(!groups.has(s.job)){
      const group=document.createElement('optgroup');
      group.label=s.job;groups.set(s.job,group);choose.append(group);
    }
    const selected=s.id==='jupitel_thunder';
    groups.get(s.job).append(new Option(s.name,s.id,selected,selected));
  }
  const fields=section=>Array.from(section.querySelectorAll('input,select'));
  const value=f=>f.name==='skillId'?f.value:Number(f.value);
  const values=section=>Object.fromEntries(fields(section).map(f=>[f.name,value(f)]));
  const valid=f=>f.name==='skillId'?data.skills.some(s=>s.id===f.value):
    f.value!==''&&Number.isFinite(Number(f.value))&&f.validity.valid;
  const num=(n,places=2)=>n.toLocaleString('zh-TW',{maximumFractionDigits:places});
  const metric=(label,n,unit='',places=2)=>'<div><dt>'+label+'</dt><dd>'+num(n,places)+unit+'</dd></div>';
  const step=(label,value)=>'<p><span>'+label+'</span><b>'+value+'</b></p>';
  const hint=text=>'<p class="myth-hint">'+text+'</p>';
  function explain(name,x){
    if(name==='burn'){
      const y=calc.burn(x);
      const bank=x.sealed<0||x.mode===2?'':(x.bank>0&&x.age>2?hint('距首筆累積已超過 2 秒，舊累積失效。'):'')+
        (y.pillarReady?step('冷卻併入',num(y.activeBank)+' × '+num(data.bankRate[x.sealed])+'% ＝ '+num(y.carry)):
          step('留待下次火柱',num(y.nextBank)+' 點範圍爆擊傷害'));
      if(!y.added){
        const why=x.ifrit<0&&x.sealed<0?'兩張卡都未裝備。':x.event===3?'這次未爆擊。':
          x.event===2?'地獄火柱還在冷卻。':'封印伊夫需要範圍技能爆擊。';
        return bank+hint(why+'這次新增燃燒 0，原有的 '+num(x.remaining)+' 點仍按原時間結算。');
      }
      const part=(base,rate,n)=>num(base)+' × '+num(rate)+'% × '+num(1+x.dot/100,5)+' ＝ '+num(n);
      return step('裝備效果',y.pair?'雙伊夫 · 焰王':x.ifrit>=0?'伊夫利特單卡':'封印伊夫單卡')+
        step('連動爆率',x.mode===2?'世界王不套用強化及累積':num(y.chance*100)+'%'+(x.mode===1?' · 增強後折半，保留原傷下限':''))+
        (y.soulRate?step('伊夫爆率加成','係數 '+num(data.flameK[x.ifrit])+'% → ×'+num(y.soulLink,5)):'')+
        step('烈焰之魂',y.soulRate?part(x.damage*y.soulLink,y.soulRate,y.soul):'未裝備伊夫利特')+bank+
        (y.pillarReady?step('火柱基數','('+num(x.damage)+' ＋ '+num(y.carry)+') × '+num(y.pillarLink,5)+
          (y.pillarLink<1?'（保底 '+num(x.damage)+'）':'')+' → '+num(y.base)):'')+
        step('火柱燃燒',y.pillarReady?part(y.base,y.fireRate,y.fire):x.sealed<0?'未裝備封印伊夫':x.event===2?'冷卻中':'非範圍技能')+
        (y.pillarReady?step('火柱直傷',num(y.base)+' × '+num(y.pillarRate)+'% ＝ '+num(y.pillar)+'（另計）'):'')+
        step('剩餘 ＋ 新增',num(x.remaining)+' ＋ '+num(y.added)+' ＝ '+num(y.total))+
        '<dl class="myth-pairs">'+metric('本次新增燃燒',y.added)+metric('10 秒燃燒總量',y.total)+
        metric('每秒燃燒',y.second)+metric('每 0.5 秒平均',y.tick)+'</dl>'+
        (x.burnCrit?'<dl class="myth-pairs">'+metric('單跳爆擊 ×'+num(y.critical,4),y.tick*y.critical)+
          metric('含爆擊期望總量',y.expected)+'</dl>':'');
    }
    if(name==='overflow'){
      const {skill,a,sum,capped,normal,critical,before,gain}=calc.overflow(x);
      const dex=skill.castKind==='area'?150:100;
      const weight=(v,k)=>num(v*100,4)+'% × '+num(k,4)+' ＝ '+num(v*k*100,4)+'%';
      const mode=x.pvp?' × 0.5':'';
      const adjusted=x.ov?step('雙重',a.canRepeat?weight(a.d,x.kd):'此技能不適用')+
        step('穿透',a.canPierce?weight(a.x,x.kp):'此技能不適用')+
        step('詠唱',!skill.cast?'無詠唱':x.dex<dex?'DEX 未達 '+dex:weight(a.c,x.kc))+
        step('三項合計',num(sum*100,4)+'%'+(capped?' → 上限 '+num(x.cap,4)+'%':'')+' × 5'+mode+' ＝ ＋'+num(a.extra,5)+' 倍'):
        step('三項換算','關閉，僅計爆率溢出');
      return step('爆率溢出',num(Math.max(0,x.crit-100),4)+'% × 5'+mode+' ＝ ＋'+num(a.critOver,5)+' 倍')+
        adjusted+step('爆擊倍率',num(a.mult,5)+' ＋ '+num(a.critOver,5)+' ＋ '+num(a.extra,5)+' ＝ ×'+num(a.critical,5))+
        '<dl class="myth-pairs">'+metric('一般單段 ×'+num(a.normal,5),normal)+metric('爆擊單段 ×'+num(a.critical,5),critical)+
        metric('未計溢出的爆擊',before)+metric('爆擊傷害增幅',gain,'%')+'</dl>'+
        hint((a.rate>=1?'已達必爆，一般欄只供比較。':a.rate<=0?'爆率為 0，爆擊欄只供比較。':'')+
          (!a.canRepeat?'此技能不會雙重施放。':x.ov?'角色雙重觸發率 '+num(a.twice*100)+'%，追加施放另計。':'追加施放另計。'));
    }
    if(name==='kiel'){
      const y=calc.kiel(x);
      return (x.hero&&x.restricted?hint('此模式的英雄卡使用同級一般卡參數。'):'')+
        step('普通擊殺',num(x.minor)+' × '+num(y.per,4)+' 秒，上限 '+num(y.cap,4)+' 秒')+
        step('菁英及頭目',num(x.big)+' × '+num(y.elite,4)+' 秒')+
        step('可退還',num(y.regular,4)+' ＋ '+num(x.big*y.elite,4)+' ＝ '+num(y.refund,4)+' 秒')+
        '<dl class="myth-pairs">'+metric('職業技能剩餘',y.job,' 秒',4)+metric('卡片效果剩餘',y.card,' 秒',4)+'</dl>'+
        hint('本次職業技能實際扣除 '+num(x.jobLeft-y.job,4)+' 秒，卡片獨立冷卻扣除 0 秒。');
    }
    if(name==='adoramus'){
      const {left,right,cross,winner,lead}=calc.adoramus(x);
      const verdict=winner==='tie'?'兩線的預估 DPS 相同':
        (winner==='left'?'左線「讚頌之雨」':'右線「輝煌讚頌」')+'的預估 DPS 高 '+(lead<.01?'不到 0.01':num(lead))+'%';
      const edge=cross<-1e-8?'右線全程較高。':
        cross>100+1e-8?'左線全程較高。':
        Math.abs(cross)<1e-8?'0% 時兩線持平，有雙重時右線較高。':
        Math.abs(cross-100)<1e-8?'100% 時兩線持平，未滿時左線較高。':
        '約 '+num(cross,3)+'% 時持平，低於此值左線較高，高於此值右線較高。';
      const row=(label,show)=>'<tr><th scope="row">'+label+'</th><td>'+show(left)+'</td><td>'+show(right)+'</td></tr>';
      return '<strong class="ad-verdict">'+verdict+'</strong>'+
        '<table class="myth-table ad-compare" aria-label="左右線全段命中單一目標比較">'+
        '<thead><tr><th scope="col">每次施放</th><th scope="col">左 · 讚頌之雨</th><th scope="col">右 · 輝煌讚頌</th></tr></thead><tbody>'+
        row('持續 DPS',b=>num(b.dps))+row('含雙重期望傷害',b=>num(b.total))+
        row('首輪全中傷害',b=>num(b.first))+row('每輪段數',b=>b.count)+
        row('雙重機率',b=>num(b.twice*100)+'%')+row('期望命中段數',b=>num(b.hits,3))+
        row('冷卻時間',b=>num(b.cd,3)+' 秒')+'</tbody></table>'+
        hint('面板雙重 0% 至 100% · '+edge)+
        (x.adRepeat>100?hint('兩線都只追加一次。'+(x.adOv?'本次雙重溢出讓兩線單段倍率各加 '+num(left.extra,4)+'，上方分界只適用於未溢出時。':'目前未計雙重溢出增傷。')):'');
    }
    if(name==='skill'){
      const y=calc.skill(x);
      return step('攻擊倍率','× '+num(y.power,5))+
        step('單發一般',data.firebolt+' × '+num(y.power,5)+' × '+num(1+x.bonus/100,4)+' × '+num(1+x.global/100,4)+' × '+x.element)+
        '<dl class="myth-pairs">'+metric('單發一般',y.hit)+metric('單發暴擊',y.critical)+
        metric(x.shots+' 發全一般',y.all)+metric(x.shots+' 發全暴擊',y.allCritical)+'</dl>';
    }
    if(name==='stomp'){
      const y=calc.stomp(x);
      return step('本次命中',(x.casts?x.bursts+' 道 × '+x.casts+' 輪 × '+num(x.targets)+' 隻 ＝ ':'')+num(y.hits)+' 下')+
        step('加上先前',x.prior+' ＋ '+num(y.hits)+' ＝ '+num(x.prior+y.hits)+' 下')+
        '<dl>'+metric('踐踏觸發',y.triggers,' 次')+metric('保留命中',y.carry,' 下')+metric('下次還差',y.next,' 下')+'</dl>';
    }
    const y=calc.mammoth(x);
    return step('更新後平均',num(x.avg)+' × 97% ＋ '+num(x.last)+' × 3% ＝ '+num(y.average))+
      step('最大 HP 加成','本卡 '+num(y.card)+'% ＋ 其他 '+num(x.hp)+'% ＝ '+num(y.card+x.hp)+'%')+
      step('每隻目標',num(y.average)+' × '+y.multiple+' × (1 ＋ '+num((y.card+x.hp)/100,6)+' × '+y.scaling+')')+
      '<dl class="myth-pairs">'+metric('一般踐踏',y.normal)+metric('減半情境',y.reduced)+'</dl>';
  }
  function render(section){
    const bank=section.querySelector('[data-bank]');
    if(bank){
      bank.hidden=section.querySelector('[name="sealed"]').value==='-1'||section.querySelector('[name="mode"]').value==='2';
      for(const f of fields(bank))f.disabled=bank.hidden;
    }
    for(const block of section.querySelectorAll('[data-gate]')){
      const enabled=section.querySelector('[name="'+block.dataset.gate+'"]').value!=='0';
      const on=block.hasAttribute('data-inverse')?!enabled:enabled;
      block.hidden=!on;
      for(const f of fields(block))f.disabled=!on;
    }
    for(const panel of section.querySelectorAll('.myth-sim')){
      renderPanel(panel,panel.dataset.case||section.dataset.myth);
    }
  }
  function renderPanel(panel,name){
    const invalid=fields(panel).find(f=>!f.disabled&&!valid(f));
    const result=panel.querySelector('.myth-output');
    if(invalid){
      const details=invalid.closest('details');
      if(details)details.open=true;
      result.textContent='請檢查「'+invalid.parentElement.firstChild.textContent+'」'+
        (invalid.type==='number'?'，請輸入 '+invalid.min+' 至 '+invalid.max+(invalid.step==='any'?' 的數字。':' 的整數。'):'。');
      return;
    }
    // All HTML captions are fixed and interpolated inputs are validated numbers.
    result.innerHTML=explain(name,values(panel));
  }
  const icons={
    burn:{path:'cards/4430.png',size:[300,400],card:true},
    kiel:{path:'cards/4403.png',size:[300,400],card:true},
    overflow:{path:'icons/wz_jupitel.png',size:[24,24],icon:true},
    skill:{path:'icons/ab_adoramus.png',size:[24,24],icon:true},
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
      if(name==='skill'){
        const bolt=section.querySelector('.myth-firebolt');
        if(!HansPortraits.mount(bolt,{...icons.skill,path:'icons/mg_firebolt.png',alt:''},48,60,false))bolt.hidden=true;
      }
      if(name==='burn'){
        const sealed=section.querySelector('.myth-sealed');
        if(!HansPortraits.mount(sealed,{...icons.burn,path:'cards/4487.png',alt:''},48,60,false))sealed.hidden=true;
      }
      render(section);
    }
  }
  for(const section of sections){
    for(const jump of section.querySelectorAll('[data-myth-jump]'))jump.onclick=()=>{
      const target=section.querySelector('#'+jump.getAttribute('aria-controls'));
      target.focus({preventScroll:true});target.scrollIntoView({block:'start'});
    };
    section.addEventListener('input',()=>render(section));
    section.addEventListener('change',()=>render(section));
    for(const panel of section.querySelectorAll('.myth-sim'))panel.querySelector('[data-reset]').onclick=()=>{
      for(const f of fields(panel)){
        if(f.tagName==='SELECT')f.selectedIndex=Math.max(0,Array.from(f.options).findIndex(o=>o.defaultSelected));
        else f.value=f.defaultValue;
      }
      render(section);
    };
  }
  function snapshot(){
    return Object.fromEntries(sections.map(section=>[section.dataset.myth,{
      inputs:Object.fromEntries(fields(section).filter(valid).map(f=>[f.name,value(f)])),
      expanded:Array.from(section.querySelectorAll('details'),el=>el.open)
    }]));
  }
  function restore(saved){
    for(const section of sections){
      const state=saved[section.dataset.myth];
      // Previous releases stored a mage talent here; never reuse it as a card loadout.
      if(section.dataset.myth==='burn'&&state?.inputs?.points!=null)continue;
      let inputs=state?.inputs;
      if(section.dataset.myth==='burn'&&inputs&&inputs.mode==null){
        // Former burnCrit=2 combined the toggle with PvP, and rate was hidden when off.
        inputs={...inputs,mode:inputs.burnCrit===2?1:0,burnCrit:inputs.burnCrit?1:0,rate:inputs.burnCrit?inputs.rate:100};
      }
      for(const f of fields(section)){
        const n=inputs?.[f.name];
        if(f.name==='skillId'?!data.skills.some(s=>s.id===n):!Number.isFinite(n))continue;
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
