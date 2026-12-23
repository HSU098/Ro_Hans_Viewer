'use strict';

// Local sandbox for one piece of equipment. The game never receives the input or a roll.
const HansForge=(()=>{
  const labels={atk:'物理攻擊',matk:'魔法攻擊',def:'防禦 DEF',armor:'護甲',hp:'最大 HP',hpPct:'最大 HP 加成',dr:'原始減傷',
    regen:'每秒回復 HP',potion:'肉類回復量',move:'移動速度',flee:'閃避',general:'傷害',
    elite:'對頭目與菁英傷害',undead:'對頭目與不死系傷害',crit:'暴擊率',critical:'暴擊傷害',
    haste:'急速',castHaste:'詠唱急速',repeat:'雙重施放率',sockets:'卡槽上限'};
  const flat=new Set(['atk','matk','str','agi','vit','int','dex','luk','sockets','def','hp','armor','regen']);
  const forgeTypes=new Set(['water','earth','fire','wind','holy','shadow','ghost']);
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
  function tryForge(level,price,random=Math.random){
    const row=priceOf(price);
    if(!levelOK(level)||level===10||!row)return null;
    const success=random()<row.p;
    return {success,level:level+Number(success),stones:row.stones,kafra:row.kafra};
  }
  function create(data){
    const local=typeof module==='object'&&module.exports;
    const gear=(local?require('./gear-bonus.js'):HansGear).create(data);
    const model=local?require('./skill-model.js'):HansModel;
    const defenseModel=local?require('./forge-defense.js'):HansDefense;
    const {elements}=data;
    const weaponSkill={id:'weapon_attack',element:'neutral'};
    function evaluate(item,state,{mode='normal',forgeSlot='main',converter='',defense='fire',level=3}){
      const {tier=1,quality=0,star=0,refine=0,lap=0,forge='',forgeLevel=0,forgeBonus=null}=state;
      const row={id:item.id,tier,quality,refine,star,lap};
      const equipment=gear.compute([row],undefined,{mode});
      const {stats,sockets,notes,reason}=equipment.entries[0];
      const element=equipment.element;
      const result={stats,sockets,notes,reason,element,hit:null};
      if(reason)return result;
      if(item.starter){
        notes.push('新手裝備的強化數值待確認，不納入比較。');
        return result;
      }
      const defensive=defenseModel.stats(item,row,data.frontier,mode);
      Object.assign(stats,defensive.stats);
      for(const note of defensive.notes){
        // The common equipment model already describes lap and refinement restrictions.
        if(!notes.includes(note)&&!(note.includes('周目')&&notes.some(x=>x.includes('周目'))))notes.push(note);
      }
      if(item.slot!=='武器'){
        notes.push('屬性鍛造僅適用武器。');
        return result;
      }
      if(mode!=='normal'){
        notes.push('無際篇章外不計鍛造屬性傷害加成。');
        return result;
      }
      if(forgeSlot==='offhand'){
        notes.push('副手鍛造不增傷，攻擊倍率需由主手判定。');
        return result;
      }
      if(!levelOK(forgeLevel)||forgeLevel>0&&!forgeTypes.has(forge)){
        notes.push('鍛造屬性或等級待確認。');
        return result;
      }
      result.hit=model.elementHit(elements,weaponSkill,{weapon:element,forge:forgeLevel?forge:'',
        forgeLevel,forgeSlot,forgeBonus,converter,defense,level,region:true});
      if(!result.hit)notes.push('此級鍛造增傷待確認，請填入武器標示的百分比。');
      else if(forgeLevel&&result.hit.attack!==forge)notes.push('轉換後攻擊與鍛造屬性不同，不計鍛造增傷。');
      return result;
    }
    function compare(item,before={},after={},settings={}){
      const a=evaluate(item,before,settings),b=evaluate(item,after,settings);
      const keys=new Set([...Object.keys(a.stats),...Object.keys(b.stats),'sockets']);
      const rows=[];
      if(!a.reason&&!b.reason)for(const key of keys){
        const previous=key==='sockets'?a.sockets:a.stats[key]??0;
        const next=key==='sockets'?b.sockets:b.stats[key]??0;
        rows.push({key,label:labels[key]||key.toUpperCase(),unit:flat.has(key)?'':'%',
          before:previous,after:next,delta:round(next-previous)});
      }
      const gain=a.hit?.multiplier>0&&b.hit?round((b.hit.multiplier/a.hit.multiplier-1)*100):null;
      return {before:a,after:b,rows,gain};
    }
    return {gear,names:elements.names,compare,cost,tryForge};
  }
  return {create,cost,tryForge};
})();
if(typeof module==='object'&&module.exports)module.exports=HansForge;
