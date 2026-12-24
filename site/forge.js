'use strict';

// Local sandbox for one piece of equipment. The game never receives the input or a roll.
const HansForge=(()=>{
  const labels={atk:'物理攻擊',matk:'魔法攻擊',def:'防禦 DEF',armor:'護甲',hp:'最大 HP',hpPct:'最大 HP 加成',dr:'原始減傷',
    regen:'每秒回復 HP',potion:'肉類回復量',move:'移動速度',flee:'閃避',general:'傷害',
    elite:'對頭目與菁英傷害',undead:'對頭目與不死系傷害',crit:'暴擊率',critical:'暴擊傷害',
    haste:'急速',castHaste:'詠唱急速',repeat:'雙重施放率',sockets:'卡槽上限'};
  const flat=new Set(['atk','matk','str','agi','vit','int','dex','luk','sockets','def','hp','armor','regen']);
  const levelOK=n=>Number.isInteger(n)&&n>=0&&n<=10;
  const round=n=>Number(n.toFixed(8));
  const fee=n=>Number.isSafeInteger(n)&&n>=0?n:null;
  function priceOf(price){
    const rate=price?.rate;
    if(!Number.isFinite(rate)||rate<=0||rate>100)return null;
    return {p:rate/100,stones:fee(price.stones),kafra:fee(price.kafra)};
  }
  // Failure consumes one attempt but preserves the current grade. There is
  // no assumed fee, pity rate or interpolation between unknown levels.
  function cost(start,target,prices={}){
    const missing=[];
    if(!levelOK(start)||!levelOK(target)||target<start)return {attempts:null,stones:null,kafra:null,missing};
    let attempts=0,stones=0,kafra=0;
    for(let n=start+1;n<=target;n++){
      const price=priceOf(prices?.[n]);
      if(!price||price.stones===null||price.kafra===null)missing.push(n);
      if(!price){attempts=stones=kafra=null;continue;}
      if(attempts!==null)attempts+=1/price.p;
      stones=stones===null||price.stones===null?null:stones+price.stones/price.p;
      kafra=kafra===null||price.kafra===null?null:kafra+price.kafra/price.p;
    }
    const total=n=>Number.isFinite(n)?round(n):null;
    return {attempts:total(attempts),stones:total(stones),kafra:total(kafra),missing};
  }
  // Each upgrade waits a geometric number of trials. Convolve the CDFs on
  // the common price grid, independently for attempts, fees and stones.
  function distribution(start,target,prices={},budget=0){
    if(!levelOK(start)||!levelOK(target)||target<start||fee(budget)===null)return null;
    const rows=Array.from({length:target-start},(_,i)=>priceOf(prices[start+i+1]));
    if(rows.some(r=>!r||r.stones===null||r.kafra===null))return null;
    const gcd=(a,b)=>b?gcd(b,a%b):a;
    function curve(key){
      const unit=r=>key==='attempts'?1:r[key];
      const step=rows.reduce((v,r)=>gcd(v,unit(r)),0)||1;
      const bound=Math.ceil(rows.reduce((v,r)=>v+unit(r)/step*(r.p===1?1:Math.ceil(Math.log(1e-10)/Math.log1p(-r.p))),0));
      // Reject unbounded custom grids on small phones. Never report a partial CDF as exact.
      if(bound>50000)return null;
      let cdf=new Float64Array(bound+1).fill(1);
      const levels=[1],at=Math.min(bound,Math.floor(budget/step));
      for(const r of rows){
        const cost=unit(r)/step;
        if(cost){
          const next=new Float64Array(bound+1);
          for(let i=cost;i<=bound;i++)next[i]=r.p*cdf[i-cost]+(1-r.p)*next[i-cost];
          cdf=next;
        }
        levels.push(cdf[at]);
      }
      const q=p=>cdf.findIndex(n=>n>=p-1e-12)*step;
      return {median:q(.5),p90:q(.9),p95:q(.95),chance:cdf[at],levels};
    }
    return {attempts:curve('attempts'),kafra:curve('kafra'),stones:curve('stones')};
  }
  function tryForge(level,price,random=Math.random){
    const row=priceOf(price);
    if(!levelOK(level)||level===10||!row)return null;
    const success=random()<row.p;
    return {success,level:level+Number(success),stones:row.stones,kafra:row.kafra};
  }
  // Ma rounds after all item factors. Each reading therefore supplies an
  // interval, not an exact multiplier. Intersect before choosing any estimate.
  function inferRate(fields,readings={},reference){
    const used=[];
    let low=1,high=3;
    for(const field of fields){
      const input=String(readings[field.key]??'').normalize('NFKC').trim();
      if(!input)continue;
      const raw=(field.unit==='%'?input.replace(/%$/,''):input).trim().replace(/^\+/,'');
      const value=Number(raw),step=10**field.precision;
      if(!/^\d+(?:\.\d*)?$/.test(raw)||!Number.isFinite(value)||value<=0||value>1e8||
          Math.abs(value*step-Math.round(value*step))>1e-7)
        return {status:'invalid',field};
      const left=(value-.5/step)/field.base,right=(value+.5/step)/field.base;
      if(left>3+1e-12||right<=1+1e-12)return {status:'outside',field};
      used.push({...field,value,left,right});
      low=Math.max(low,left);high=Math.min(high,right);
    }
    if(!used.length)return {status:'empty'};
    const fits=n=>used.every(f=>n+1e-12>=f.left&&n+1e-12<f.right);
    const inclusive=fits(3);
    if(low>high+1e-12||high-low<1e-12&&!inclusive)return {status:'conflict',used};
    if(low>3)low=3;
    const first=Math.ceil((low-1e-12)*100),last=Math.min(300,Math.ceil((high-1e-12)*100)-1+Number(inclusive));
    const center=(low+high)/2;
    // Prefer a simple decimal only when it reconstructs every observed stat.
    const suggestion=first<=last?Math.min(last,Math.max(first,Math.round(center*100)))/100:
      [4,6,8,10,12,14].map(n=>Number(center.toFixed(n))).find(fits)??center;
    return {status:'ok',low,high,inclusive,suggestion,used,referenceMatch:Number.isFinite(reference)?fits(reference):null};
  }
  function create(data){
    const local=typeof module==='object'&&module.exports;
    const gearModel=local?require('./gear-bonus.js'):HansGear;
    const gear=gearModel.create(data);
    const model=local?require('./skill-model.js'):HansModel;
    const defenseModel=local?require('./forge-defense.js'):HansDefense;
    const {elements}=data;
    const {levels,recipes}=elements.forge;
    const materials=new Map(data.frontier.forge.materials.map(m=>[m.id,m.name]));
    // The guide quotes stones per ingredient. Existing custom cost rows use the total.
    function supplies(kind){
      if(!Object.hasOwn(recipes,kind))return null;
      const names=recipes[kind].map(id=>materials.get(id));
      const prices=Object.fromEntries(Object.entries(levels).map(([n,row])=>
        [n,{rate:row.rate,kafra:row.kafra,stones:row.stones*names.length}]));
      return {names,prices};
    }
    const weaponSkill={id:'weapon_attack',element:'neutral'};
    const offhands=new Set(gear.options('盾牌','assassin').filter(x=>x.slot==='武器'&&!x.starter).map(x=>x.id));
    const canDual=item=>offhands.has(item.id);
    function evaluate(item,state,{otherForge='',otherLevel=0,mode='normal',forgeSlot='main',converter='',defense='fire',level=3}){
      const {tier=item.hellSet?10:1,quality=0,star=0,refine=0,lap=0,forge='',forgeLevel=0}=state;
      const row={id:item.id,tier,quality,refine,star,lap,difficulty:state.difficulty,hellMultiplier:state.hellMultiplier};
      const equipment=gear.compute([row],undefined,{mode});
      const {stats,sockets,notes,reason,raid}=equipment.entries[0];
      const element=equipment.element;
      const result={stats,sockets,notes,reason,element,hit:null,raid};
      if(reason)return result;
      if(item.starter){
        notes.push('新手裝備的強化數值待確認，不納入比較。');
        return result;
      }
      const defensive=defenseModel.stats(item,{...row,raid},data.frontier,mode);
      Object.assign(stats,defensive.stats);
      for(const note of defensive.notes){
        // The common equipment model already describes lap and refinement restrictions.
        if(!notes.includes(note)&&!(note.includes('周目')&&notes.some(x=>x.includes('周目'))))notes.push(note);
      }
      if(item.slot!=='武器'){
        notes.push('屬性鍛造僅適用武器。');
        return result;
      }
      const chapter=mode==='chapter';
      if(!chapter&&mode!=='normal'){
        notes.push('此模式不套用本次鍛造增傷。');
        return result;
      }
      const swap=forgeSlot==='offhand',dual=swap||forgeSlot==='dual',two=gear.isTwoHanded(item);
      if(!['main','shield','dual','offhand'].includes(forgeSlot)||dual&&!canDual(item)||two&&forgeSlot!=='main'){
        notes.push('此武器無法使用指定持武方式。');
        return result;
      }
      if(!levelOK(forgeLevel)||forgeLevel>0&&!Object.hasOwn(recipes,forge)||
           dual&&(!levelOK(otherLevel)||otherLevel>0&&!Object.hasOwn(recipes,otherForge))){
        notes.push('鍛造屬性或等級待確認。');
        return result;
      }
      const grip=dual?'dual':two?'two':forgeSlot==='shield'?'shield':'single';
      const primary=swap?otherForge:forge,secondary=swap?forge:otherForge;
      const first=swap?otherLevel:forgeLevel,second=swap?forgeLevel:otherLevel;
      if(swap&&!first)notes.push('未指定主手鍛造，暫用無屬性主手作為比較基準。');
      result.hit=model.elementHit(elements,weaponSkill,{weapon:swap?'neutral':element,
        forge:first?primary:'',forgeLevel:first,grip,offForge:second?secondary:'',offLevel:second,
        converter,defense,level,chapter,region:!chapter});
      if(!result.hit)notes.push('此級鍛造增傷待確認。');
      else if(result.hit.pending)notes.push('雙刀異屬或僅單邊鍛造的增傷待確認，顯示未加算鍛造的倍率。');
      else if(first&&result.hit.attack!==primary)notes.push('轉換後攻擊與鍛造屬性不同，不計鍛造增傷。');
      notes.push(chapter?'第一至五章不套用相剋與轉換器。':'無際篇章倍率上限按 ×3 推估，實際上限待確認。');
      notes.push(dual?'雙刀同屬時合計兩把的基礎增傷。':'同屬攻擊的基礎鍛造增傷 ×'+elements.forge.combat.singleRate+'。');
      return result;
    }
    function panelProfile(item,state,{mode='normal'}={}){
      const {tier,quality=0,star=0,refine=0,lap=0,difficulty}=state;
      const hell=difficulty==='hell5',enhanced=tier===12;
      if(item.starter||item.hellSet)return {error:'新手裝與專屬地獄套裝不適用一般擲骰公式。'};
      if(hell?lap||!data.raidTiers[item.id]?.includes(tier):difficulty||![9,10,12].includes(tier)||!Number.isInteger(lap)||lap<1||lap>6)
        return {error:'請選地獄 V，或選無際 T9、T10、T10・無際及第 1～6 階。'};
      if(!levelOK(refine)||!levelOK(star)||!Number.isInteger(quality)||quality<0||quality>4)
        return {error:'請核對品質、精煉與升星。'};
      const grade=enhanced?11:tier+Number(hell);
      const fixed=(enhanced?1.08:1)*1.05**star*defenseModel.refineFactor(gear.canRefine(item)?refine:0);
      const fields=[];
      function add(key,label,base,precision,unit=''){
        if(Number.isFinite(base)&&base>0)fields.push({key,label,base:base*fixed,precision,unit});
      }
      if(item.slot==='武器'){
        const weapon=gearModel.weaponBase(item,grade,quality,hell);
        if(weapon)for(const [key,base] of Object.entries(weapon))add(key,key.toUpperCase(),base,0);
      }else add('def','DEF',defenseModel.defenseBase(item,tier,grade,enhanced,hell),1);
      (item.stars||[]).forEach(({name,value,unit},i)=>{
        const digits=/^(STR|AGI|VIT|INT|DEX|LUK)$/.test(name)?0:unit==='%'?1:2;
        add('star'+i,'★ '+name,value*grade,digits,unit);
      });
      if(!fields.length)return {error:'只有卡槽或未收錄可反推的主屬性，無法從這件裝備推算倍率。'};
      const limited=gearModel.battle({mode}).limited;
      const references=hell?[]:data.frontier.gradeFactors.map(n=>limited?1+(n-1)/2:n);
      return {fields,hell,enhanced,limited,references,grade};
    }
    function compare(item,before={},after={},settings={}){
      const a=evaluate(item,before,settings),b=evaluate(item,after,settings);
      const keys=new Set([...Object.keys(a.stats),...Object.keys(b.stats),'sockets']);
      const rows=[];
      if(!a.reason&&!b.reason)for(const key of keys){
        const value=side=>key==='sockets'?side.sockets:side.stats[key]??0;
        const previous=value(a),next=value(b);
        rows.push({key,label:labels[key]||key.toUpperCase(),unit:flat.has(key)?'':'%',
          before:previous,after:next,delta:previous===null||next===null?null:round(next-previous)});
      }
      const gain=a.hit?.multiplier>0&&b.hit&&!a.hit.pending&&!b.hit.pending?round((b.hit.multiplier/a.hit.multiplier-1)*100):null;
      // Hold the other column fixed even when comparing two Hell V pieces.
      function threshold(side,state,target){
        if(side.raid?.id!=='hell5'||side.reason||target.reason)return null;
        const cache=new Map();
        const at=rate=>{
          if(!cache.has(rate))cache.set(rate,evaluate(item,{...state,hellMultiplier:rate},settings).stats);
          return cache.get(rate);
        };
        const stats=rows.filter(r=>r.key!=='sockets'&&target.stats[r.key]>0).map(({key,label})=>{
          const rate=gearModel.catchUpRate(n=>(at(n)[key]??0)>=target.stats[key]);
          return {key,label,rate};
        });
        if(!stats.length)return null;
        return {stats,rate:stats.every(s=>s.rate!=null)?Math.max(...stats.map(s=>s.rate)):null};
      }
      return {before:a,after:b,rows,gain,catchUp:[threshold(a,before,b),threshold(b,after,a)]};
    }
    return {gear,canDual,names:elements.names,levels,recipes,supplies,evaluate,compare,panelProfile,inferRate,cost,distribution,tryForge};
  }
  return {create,cost,distribution,tryForge};
})();
if(typeof module==='object'&&module.exports)module.exports=HansForge;
