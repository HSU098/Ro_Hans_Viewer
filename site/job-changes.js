'use strict';
// Distinguish explicit parameter pairs from on/off projections. No old
// coefficient can be inferred just from a new limit or a registration.
const HansJobChanges=(()=>{
 const node=typeof module==='object'&&module.exports;
 const model=node?require('./skill-model.js'):HansModel;
 const search=node?require('./search.js'):HansSearch;
 const modes={stage:'一般',hero:'英雄',bd:'無際',solo:'個人副本',raid:'遠征',wb:'世界王'};
 const standard=['stage','hero','bd','solo'];
 const kinds={hit:'段數',cd:'冷卻',direct:'直擊倍率',effect:'範圍與效果',trigger:'觸發與上限',forge:'魔法鍛造',other:'其他設定'};
 const stages=['','一轉與擴充','二轉','三轉'];
 const judex={
   use:'審判庭的聖屬性魔法。鎖定視野內最強的敵人，連打 3 發，每發間隔 0.18 秒。周圍敵人受到一半傷害，對不死系傷害加倍。',
   limit:'「審判之光」屬於審判庭，「讚美詩」屬於讚美詩班。三轉只能專精一棵樹，同一套配點無法兼學。後續命中三倍的實際觸發方式待確認。',
   party:'「讚美詩」是輔助技，基礎效果為施放者急速 +15、暴擊率 +8%，持續 10 秒。附近隊友獲得急速 +15、傷害 +8%，遊戲把這份增益記為「天使之賜福」，因此隊友唱詩也無法觸發三倍。「讚頌」則是另一招範圍攻擊。',
   rule:'第一發造成正傷害的審判直擊會檢查自身是否有「讚美詩」增益。若有，從首批命中的存活敵人中鎖定累積受傷最高的一隻。鎖定後 1.2 秒內，只有打中牠的後續審判之光能套用三倍。首發照常，卡片追擊不參與鎖定。',
   example:'假設每發原本打 100，三發全中是 300。只有在上述條件成立、後兩發都打中鎖定目標時，才是 100、300、300，共 700。一般配點的試算不加這筆傷害。'
 };
 function mechanic(e){
   const more=e('details',null,'jc-mechanic');
   more.append(e('summary','為什麼審判庭會提到「讚美詩」？'));
   for(const [label,text] of [['技能差異',judex.party],['觸發條件',judex.rule],['三發範例',judex.example]]){
     const p=e('p');p.append(e('strong',label),e('span',text));more.append(p);
   }
   const link=e('a','如何區分卡片追加傷害與審判三倍？ →','myth-ref');
   link.href='./myths.html#myths/judex';more.append(link);
   return more;
 }
 const weapons={bow:'弓',sword:'單手劍',twohand:'雙手劍',spear:'單手槍',lance:'雙手槍',axe:'單手斧',axe2:'雙手斧',blunt:'鈍器'};
 const num=(x,n=4)=>String(+x.toFixed(n));
 function source(id){
   if(id.startsWith('atk_'))return (weapons[id.slice(4)]||id)+'普攻';
   return '陷阱 · '+id;
 }
 function diff(kind,label,from,to,unit,scope,note='',basis='設定'){
   const change=to-from;
   const sign=change>0?'+':change<0?'−':'';
   const amount=unit==='×'?Math.abs(change)*100:Math.abs(change);
   const suffix=unit==='%'?' 個百分點':unit==='×'?'%':unit;
   let delta=change?sign+num(amount,unit==='秒'?4:2)+suffix:'不變';
   if(change&&from>0&&unit!=='%'&&unit!=='×')delta+='（'+sign+num(amount/from*100,2)+'%）';
   const display=n=>unit==='×'?'×'+num(n):num(n)+unit;
   return {kind,label,from,to,before:display(from),after:display(to),delta,scope,note,basis};
 }
 function effect(id,[key,a,b],i,m){
   if(key==='prob'){
     const name={reproduce:['暈眩','冰凍'],warg_strike:['暈眩']}[id]?.[i]||'觸發';
     return diff('effect',name+'機率',a*100,b*100,'%',m);
   }
   const [label,unit,note]={
     duration:['持續時間','秒'],radius:['半徑參數','','距離單位待確認。'],
     count:['次數參數','','對應效果待確認。'],num:['爆發參數','']
   }[key]||['效果參數','','作用待確認。'];
   return diff('effect',label,a,b,unit,m,note);
 }
 // Collect identical comparisons across modes, keeping the target and the
 // actual mode mask. World bosses never generate a second mob comparison.
 function project(data,job,id,skill,r){
   const lines=[],totals=new Map();
   function add(label,scope,values){
     const key=label+'/'+JSON.stringify(values);
     if(!totals.has(key))totals.set(key,{label,scope:[],values});
     totals.get(key).scope.push(scope);
   }
   const back=['round_trip','axe_boomerang'].includes(id);
   const base=skill?.model&&r.hits?model.hits[id]??1:null;
   if(r.hits&&(base===null||id==='arrow_rain'||back)){
     const unscaled=r.modes.filter(mode=>mode!=='raid'&&mode!=='wb');
     lines.push(diff('hit',back?'單向段數':id==='arrow_rain'?'可變箭數':'段數參數',...r.hits,'段',unscaled,
       base===null?'單一目標實際命中段數待確認。':'場次縮放前的設定。'));
   }
   for(const mode of r.modes){
     const boss=model.jobBoost(data,job.id,id,{mode,boss:true});
     const mob=mode==='wb'?null:model.jobBoost(data,job.id,id,{mode});
     if(base!==null)add(back?'往返合計':id==='arrow_rain'?'含固定 2 箭':'全中段數',mode,
       ['hit',base,base+boss.hits,'段']);
     if(r.cd)add('基礎冷卻',mode,['cd',skill.cd,skill.cd*(1-boss.cdCut),'秒']);
     if(mob&&mob.factor===boss.factor){
       if(boss.factor!==1)add('全目標直擊',mode,['direct',1,boss.factor,'×']);
     }else{
       if(mob&&mob.factor!==1)add('小怪直擊',mode,['direct',1,mob.factor,'×']);
       if(boss.factor!==1)add('頭目直擊',mode,['direct',1,boss.factor,'×']);
     }
   }
   for(const {label,scope,values:[kind,a,b,unit]} of totals.values()){
     const initial=job.factors[id]?.[2];
     const note=label==='頭目直擊'&&initial&&initial!==1?
       (id==='judex'?'打頭目時直接生效，不需要「讚美詩」。':'')+
       '含原有對王係數 ×'+num(initial)+' → ×'+num(initial*b)+'。':'';
     const exact=kind==='hit'&&r.hits[0]===a&&r.hits[1]===b;
     lines.push(diff(kind,label,a,b,unit,scope,note,exact?'設定':'試算'));
   }
   for(const [i,x] of (r.changes||[]).entries())lines.push(effect(id,x,i,r.modes));
   if(job.id==='arch_bishop'&&id==='judex'){
     // The game tests a buff source, not learned talent ranks. A cap is not
     // a confirmed before/after pair, so do not show a +200% upgrade badge.
     lines.push({kind:'trigger',label:'讚美詩連動 · 後續命中',scope:standard,basis:'待確認',
       to:r.dynamic,after:'上限 ×'+num(r.dynamic),note:judex.limit});
   }else if(r.dynamic){
     lines.push({kind:'trigger',label:'條件上限',scope:r.modes,after:'×'+num(r.dynamic),basis:'條件',
       note:'舊值、觸發時機及各場次實際增幅待確認。'});
   }
   if(id==='tetra_vortex'&&job.id==='warlock'){
     lines.push({kind:'trigger',label:'延遲補傷',after:'1.3 秒後判定',scope:standard,basis:'條件',
       note:'目標仍存活且傷害未達標時才可能追加。前後傷害待確認。'});
   }
   if(id==='cannon_spear'&&job.id==='royal_guard'){
     lines.push({kind:'trigger',label:'技能連動',after:'盾壓、大地衝擊',scope:standard,basis:'條件',
       note:'加農矛可在特定條件下重置盾壓，並連動大地衝擊。觸發頻率與追加傷害待確認。'});
   }
   if(id==='grand_cross'){
     const royal=job.id==='royal_guard';
     lines.push({kind:'other',label:'消耗係數',scope:r.modes,basis:'設定',
       after:royal?'手動 0.6667、自動 1':'手動 0.5、自動 0',note:'舊值與實際消耗待確認。'});
     if(!royal)lines.push({kind:'other',label:'目標上限',scope:['raid'],basis:'設定',after:'24 個',note:'舊值待確認。'});
   }
   if(!lines.length){
     const scale=r.boundless?.scale;
     lines.push({kind:'other',label:'增幅縮放',basis:'設定',scope:scale?['bd']:['wb'],
       after:scale?'小怪 '+num(scale.mob)+'、頭目 '+num(scale.boss):Number.isFinite(r.scale?.wb)?num(r.scale.wb):'待確認',
       note:'只調整額外增幅。舊值及實際影響待確認。'});
   }
   if(skill&&!skill.model)for(const l of lines)if(l.kind==='direct')l.label=l.label.replace('直擊','係數');
   return lines;
 }
 function catalog(data){
   const skills=new Map(data.skills.map(s=>[s.id,s]));
   const jobNames=new Map(data.jobs.map(j=>[j.id,j.name]));
   const seen=new Set(),duplicate=new Set();
   for(const s of data.skills){
     if(seen.has(s.name))duplicate.add(s.name);
     seen.add(s.name);
   }
   return data.jobs.map(job=>{
     const list=new Map();
     const get=id=>{
       if(!list.has(id)){
         const skill=skills.get(id);
         const name=skill?skill.name+(duplicate.has(skill.name)?'（'+jobNames.get(skill.job)+'）':''):source(id);
         list.set(id,{id,skill,name,lines:[]});
       }
       return list.get(id);
     };
     const entries=data.jobUpdates[job.id]?.entries||{};
     for(const [id,row] of Object.entries(entries)){
       const item=get(id);
       item.lines.push(...project(data,job,id,item.skill,row));
     }
     for(const id of data.elements.forge.spells[job.id]||[]){
       const item=get(id);
       const hit=model.elementHit(data.elements,item.skill,{jobId:job.id,chapter:true,forge:'water',forgeLevel:10});
       item.lines.push(diff('forge','魔法鍛造',1,1+hit.forgeBonus/100,'×',standard,
         '單持 +10 範例，單持 +9 已達上限。不限鍛造屬性。遠征、世界王不適用。','試算'));
     }
     if(job.id==='warlock'){
       const comet=get('comet'),time=comet.skill.cast;
       comet.lines.push(diff('trigger','下次詠唱',time,time*model.timedCast(job.id,'comet','stage',1).cast,'秒',
         standard,'元素法球觸發後僅下一次彗星術生效。已瞬發時沒有收益。','條件'));
     }
     const items=[...list.values()];
     for(const item of items){
       item.keywords=search.normalize([job.name,...job.aliases,job.id,item.name,item.id,search.spellAliases[item.id],
         item.id==='comet'?'元素法球':item.id==='judex'?'審判庭 讚美詩班':'',...item.lines.map(l=>kinds[l.kind]+l.label)].join(' '));
     }
     return {job,items,count:Object.keys(entries).length};
   });
 }
 function select(groups,{job='',mode='',kind='',q=''}={}){
   const words=search.terms(q);
   const result=[];
   for(const g of groups){
     if(job&&job!==g.job.id&&job!==String(g.job.stage))continue;
     const items=[];
     for(const item of g.items){
       if(!search.matches(words,item.keywords))continue;
       const lines=item.lines.filter(l=>(!mode||l.scope.includes(mode))&&(!kind||kind===l.kind));
       if(lines.length)items.push({...item,lines});
     }
     const empty=!g.count&&!kind&&!mode&&search.matches(words,search.normalize([g.job.name,g.job.id,...g.job.aliases].join(' ')));
     if(items.length||empty)result.push({...g,items});
   }
   return result;
 }
 function elementExample(data){
   const bash=data.skills.find(s=>s.id==='bash');
   return [true,false].map(previous=>model.elementHit(data.elements,bash,{region:true,defense:'fire',level:3,
     forge:'water',forgeLevel:10,grip:'single',converter:'fire',previous}));
 }
 function mount(data,e,$,kindsBySkill){
   const get=id=>$('jc-'+id);
   const results=get('results'),query=get('query'),version=get('version');
   const controls=['job','kind','mode'];
   const jobs=new Map(data.jobs.map(j=>[j.id,j]));
   for(const stage of [3,2,1]){
     const group=e('optgroup');group.label=stages[stage];
     group.append(new Option(stages[stage]+'全部',String(stage)));
     for(const j of data.jobs.filter(j=>j.stage===stage)){
       group.append(new Option([j.name,...j.aliases].join('／'),j.id));
     }
     get('job').append(group);
   }
   for(const [key,name] of Object.entries(modes))get('mode').append(new Option(name,key));
   for(const [key,name] of Object.entries(kinds))get('kind').append(new Option(name,key));
   let catalogued,inspection,dirty=true,opened;
   function snapshot(){
     return {version:version.value,q:query.value.slice(0,100),job:get('job').value,mode:get('mode').value,
       kind:get('kind').value,inspection,help:get('help').open,opened:opened&&[...opened]};
   }
   function restore(state={}){
     for(const key of [...controls,'version']){
       const field=get(key);
       field.selectedIndex=0;
       if([...field.options].some(o=>o.value===state[key]))field.value=state[key];
     }
     query.value=typeof state.q==='string'?state.q.slice(0,100):'';
     get('help').open=state.help===true;
     const last=state.inspection;
     inspection=jobs.has(last?.job)&&data.skills.some(x=>x.id===last.skill)?{job:last.job,skill:last.skill}:null;
     opened=Array.isArray(state.opened)?new Set(state.opened.filter(id=>jobs.has(id))):null;
     dirty=true;
   }
   function row(l,mode){
     const el=e('div',null,'jc-line');
     const place=mode?modes[mode]:l.scope.length===6?'全部六種場次':l.scope.map(key=>modes[key]).join('、');
     const label=e('div',null,'jc-label');
     label.append(e('small',l.basis),e('strong',l.label),e('span',place));
     const values=e('div',null,'jc-values');
     if(l.before)values.append(e('span',l.before),e('span','→'));
     values.append(e('strong',l.after));
     if(l.delta)values.append(e('b',l.delta,l.to===l.from?'jc-same':''));
     el.append(label,values);
     if(l.note)el.append(e('p',l.note,'mini'));
     return el;
   }
   function detail(g,mode){
     const node=e('div',null,'jc-list');
     if(!g.count)node.append(e('p','V0.34.0 公告列為維持原設定，本批沒有新增現職增幅。','mini'));
     for(const item of g.items){
       const part=e('div',null,'jc-item');
       if(item.skill){
         const link=e('a',null,'jc-name');
         link.href='#skill-'+item.id;
         link.append(window.HansTalents.skillIcon(item.id,24),e('strong',item.name+' ↗'));
         link.onclick=()=>{inspection={job:g.job.id,skill:item.id}};
         part.append(link);
       }else part.append(e('strong',item.name,'jc-name'));
       const changes=e('div');
       if(item.skill){
         const use=e('p',null,'jc-function');
         use.append(e('b',kindsBySkill[item.skill.type]),e('span',item.id==='judex'?judex.use:item.skill.note));
         changes.append(use);
       }
       for(const l of item.lines)changes.append(row(l,mode));
       if(item.id==='judex'&&item.lines.some(l=>l.kind==='trigger'))changes.append(mechanic(e));
       if(!item.skill)changes.append(e('p','獨立傷害公式及遊戲內名稱待確認。','mini'));
       else if(!item.skill.model&&item.lines.some(l=>l.kind==='direct')){
         changes.append(e('p','只比較技能係數，實際傷害或輔助效果待確認。','mini'));
       }
       part.append(changes);node.append(part);
     }
     return node;
   }
   function group(g,mode){
     const d=e('details',null,'jc-group'),summary=e('summary');
     d.dataset.job=g.job.id;
     const labels=new Set(g.items.flatMap(i=>i.lines.map(l=>l.kind)));
     const tags=Object.keys(kinds).filter(k=>labels.has(k)).map(k=>kinds[k]);
     const description=e('span',g.count?tags.join(' · '):'本批無新增');
     const sample=g.items.flatMap(i=>i.lines.map(line=>({i,line}))).find(x=>x.line.before&&x.line.basis==='設定');
     if(sample){
       const {i,line}=sample;
       description.append(e('span',i.name+' · '+line.label+' '+line.before+' → '+line.after,'jc-preview'));
     }
     summary.append(e('strong',g.job.name),description,
       e('b',g.count?g.items.length+' 項':'維持'));
     d.append(summary);
     function reveal(){
       if(d.open&&d.childElementCount===1)d.append(detail(g,mode));
     }
     d.open=opened.has(g.job.id);
     reveal();
     d.ontoggle=()=>{
       if(!results.contains(d))return;
       if(d.open)opened.add(g.job.id);else opened.delete(g.job.id);
       reveal();
     };
     return d;
   }
   function render(){
     if(!dirty)return;
     dirty=false;
     const current=version.value==='0.34.0';
     get('current').hidden=!current;get('previous').hidden=current;
     if(!current){
       const hits=elementExample(data);
       get('example').textContent=hits.map(h=>h?data.elements.names[h.attack]+'屬性 ×'+num(h.multiplier):'待確認').join(' → ');
       return;
     }
     if(!catalogued){
       catalogued=catalog(data);
       const changed=catalogued.filter(g=>g.count);
       const records=changed.reduce((n,g)=>n+g.count,0);
       const spells=Object.values(data.elements.forge.spells).flat().length;
       get('summary').append(e('strong',changed.length+' / '+data.jobs.length+' 職有調整'),
         e('span',records+' 筆現職增幅'),e('span',spells+' 組魔法鍛造'));
     }
     const state=snapshot(),found=select(catalogued,state).sort((a,b)=>b.job.stage-a.job.stage);
     if(!opened)opened=new Set(found.slice(0,found.length<=4?4:1).map(g=>g.job.id));
     const changed=found.filter(g=>g.count).length;
     const total=found.reduce((n,g)=>n+g.items.length,0);
     const unchanged=found.filter(g=>!g.count).map(g=>g.job.name);
     get('count').textContent=unchanged.length?'維持原設定 · '+unchanged.join('、'):
       '符合篩選 · '+changed+' 職，'+total+' 項';
     results.replaceChildren();
     if(!found.length){
       const job=jobs.get(state.job);
       const keyword=search.normalize(state.q);
       const skill=keyword&&data.skills.find(s=>[s.id,s.name].some(k=>search.normalize(k)===keyword));
       const msg=job&&!data.jobUpdates[job.id]?job.name+'本批維持原設定。':
         skill&&!state.kind&&!state.mode?'「'+skill.name+'」未列入'+(job?.name||'這次')+'的改動。技能基值可至技能圖鑑查閱。':
         '這組條件沒有對應的改動。可切換到全部場次或清除搜尋條件。';
       results.append(e('p',msg,'callout'));
     }
     for(const stage of [3,2,1]){
       const groupList=found.filter(g=>g.job.stage===stage);
       if(!groupList.length)continue;
       results.append(e('h3',stages[stage]+' · '+groupList.length+' 職'));
       for(const g of groupList)results.append(group(g,state.mode));
     }
   }
   function refresh(){dirty=true;opened=null;render()}
   for(const key of controls)get(key).onchange=refresh;
   version.onchange=()=>{dirty=true;render()};
   query.oninput=refresh;
   get('reset').onclick=()=>{restore();render()};
   get('mine').onclick=()=>{restore({job:window.HansTalents.job()});render()};
   return {render,restore,snapshot,context:id=>inspection?.skill===id?inspection.job:get('job').value};
 }
 return {catalog,select,elementExample,mount,judex,mechanic};
})();
if(typeof module==='object'&&module.exports)module.exports=HansJobChanges;
