'use strict';
function mountSkills(){
 const listen=typeof window!=='undefined'&&window.HansApp?.listen||((type,fn)=>window.addEventListener(type,fn));
const pending='待確認';
const kinds={single:'單體',multi:'多目標',aoe:'範圍',projectile:'投射物',orbit:'環繞',buff:'增益',zone:'持續區域',control:'控制'};
function elementLabel(data,s){
 const kind=model.elementType(data.elements,s);
 return kind==='weapon'?'隨武器屬性':kind?data.elements.names[kind]+'屬性':'';
}
const quality=['普通','優良','稀有','史詩'];
const model=typeof module==='object'&&module.exports?require('./skill-model.js'):HansModel;
const {cards,simulate}=model;
const num=(v,n=4)=>Number.isFinite(v)?v.toLocaleString('zh-TW',{maximumFractionDigits:n}):pending;
const sec=v=>num(v)+' 秒';
const own=(o,key)=>Object.prototype.hasOwnProperty.call(o,key);
function eligibleJobs(jobs,job,includePrevious){
 const ids=new Set();
 let now=jobs.find(j=>j.id===job);
 while(now&&!ids.has(now.id)){
  ids.add(now.id);
  if(!includePrevious)break;
  now=jobs.find(j=>j.id===now.parent);
 }
 return ids;
}
function canUse(skill,job,chain){
 return chain.has(skill.job)||job==='super_novice'&&chain.has(job)&&['swordsman','mage','archer','acolyte','merchant','thief'].includes(skill.job);
}
function restoreStats(data,defaults){
 const values={...defaults};
 for(const [key,base] of Object.entries(defaults)){
   const val=data?.[key];
   if(typeof base==='boolean'){
     if(typeof val==='boolean')values[key]=val;
   }else{
     const min=['haste','castHaste'].includes(key)?-1000:0;
     const max=['kd','kp','kc'].includes(key)?10:1000000;
     if(Number.isFinite(val)&&val>=min&&val<=max)values[key]=val;
   }
 }
 return values;
}
function rowNames(j){return [j.name,...j.aliases].join('／')}
const skillSearch=typeof module==='object'&&module.exports?require('./search.js'):HansSearch;
function find(data,{q='',job='',type='',model:calculable=false,casting=false,lineage=false,sort='job'}={}){
 const chain=eligibleJobs(data.jobs,job,lineage);
 const terms=skillSearch.terms(q);
 const order=new Map(data.jobs.map((j,i)=>[j.id,i]));
 const list=data.skills.filter(s=>{
  if(job&&!canUse(s,job,chain)||type&&s.type!==type||calculable&&!model.direct(s)||casting&&!s.cast)return false;
  if(!terms.length)return true;
  const hay=skillSearch.normalize([s.name,s.id,s.job,rowNames(data.jobs[order.get(s.job)]),kinds[s.type],s.stat,elementLabel(data,s),s.note,skillSearch.spellAliases[s.id],Object.values(data.elements.forge?.spells||{}).some(ids=>ids.includes(s.id))?'魔法鍛造 指定法術':''].join(' '));
  return skillSearch.matches(terms,hay);
 });
 return list.sort((a,b)=>sort==='cd'||sort==='cast'?a[sort]-b[sort]:sort==='name'?a.name.localeCompare(b.name,'zh-Hant'):order.get(a.job)-order.get(b.job));
}
if(typeof module!=='undefined')module.exports={find,simulate,eligibleJobs,restoreStats};
if(typeof document==='undefined')return;
const $=id=>document.getElementById(id);
const data=JSON.parse($('skill-data').textContent);
data.balance=JSON.parse($('balance-data')?.textContent||'{}');
const jobs=new Map(data.jobs.map(j=>[j.id,j]));
const byID=new Map(data.skills.map(s=>[s.id,s]));
const e=(tag,text,cl='')=>{
 const node=document.createElement(tag);
 if(text!=null)node.textContent=text;
 if(cl)node.className=cl;
 return node;
};
const option=(name,value)=>new Option(name,value);
function changesLink(text,target){
 const a=e('a',text,'myth-ref');
 a.href='./updates.html#balance/0.34.0?'+new URLSearchParams(target);
 return a;
}
const message=s=>s.support?'輔助／控制':s.value!=null?num(s.value):pending;
const sectionNames=['','基礎與擴充','二轉','三轉'];
$('version').textContent='HANS V'+data.version+'　·　'+data.verified+' 核對';
const modelCount=data.skills.filter(model.direct).length;
$('coverage').textContent=data.verified+' 核對。依技能 ID 統計 '+byID.size+' 招，含 '+data.skills.filter(s=>s.cast).length+' 招有詠唱設定，'+modelCount+' 招可試算直接傷害或指定情境。每招的適用條件請看技能詳情。';
for(let i=1;i<4;i++){
 const group=e('optgroup');group.label=sectionNames[i];
 for(const j of data.jobs.filter(j=>j.stage===i))group.append(option(rowNames(j),j.id));
 $('job').append(group);
}
for(const [k,v] of Object.entries(kinds))$('type').append(option(v,k));
let page=0,active=null,context=null,computed=null;
const size=18;
const hitGuides=new Map();
function guideFor(s){
 if(!hitGuides.has(s.id))hitGuides.set(s.id,window.HansTalents.hitGuide(s));
 return hitGuides.get(s.id);
}
function render(reset=true){
 if(reset)page=0;
 const job=$('job').value,j=jobs.get(job);
 $('lineage').disabled=!j?.parent;
 const results=find(data,{q:$('query').value,job,type:$('type').value,model:$('model').checked,casting:$('casting').checked,lineage:j?.parent&&$('lineage').checked,sort:$('sort').value});
 const list=$('hit-growth').checked?results.filter(s=>{
   const {add,more}=guideFor(s);
   return add||more;
 }):results;
 const pages=Math.ceil(list.length/size);
 page=Math.min(page,Math.max(0,pages-1));
 $('scope').hidden=!j;
 if(j){
  $('scope').textContent=rowNames(j)+'　·　職業基礎倍率　一般 ×'+num(j.normal)+'　遠征副本 ×'+num(j.raid)+(j.parent?'　·　前置職業 '+jobs.get(j.parent).name:'')+(j.id==='super_novice'?'　·　含六個基礎職業共用的 48 招與 2 招專屬技能。特殊強化另計。':'')+'　·　天賦技能需要解鎖。';
  const config=data.jobUpdates?.[job];
  if(config){
   const entries=Object.entries(config.entries),extra=entries.filter(([id])=>!byID.has(id));
   const note=e('details');
   note.append(e('summary','V0.34.0 · 現職增幅 '+entries.length+' 筆'));
   note.append(e('p','職業增幅只適用符合條件的招式。無際另有 '+entries.filter(([,r])=>r.boundless).length+' 筆設定。各招請查看技能詳情。'));
   if(extra.length)note.append(e('p','另含普攻或陷阱 '+extra.length+' 筆（'+extra.map(([id])=>id).join('、')+'）。獨立傷害公式待確認，未列入單招輸出。'));
   if(data.elements.forge.spells[job])note.append(e('p','指定鍛造法術 · '+data.elements.forge.spells[job].map(id=>byID.get(id).name).join('、')));
   $('scope').append(note);
  }else $('scope').append(e('span',' V0.34.0 未列此職業的額外增幅。'));
  $('scope').append(changesLink('查看'+j.name+'的職業平衡 →',{job}));
 }
 $('count').textContent='找到 '+list.length+' 個技能';
 $('list').replaceChildren();
 if(!list.length)$('list').append(e('p','找不到符合條件的技能。可放寬篩選，或改用職業、舊譯名或技能 ID。','callout'));
 const cell=(v,caption,cl='')=>{const span=e('span');span.append(e('b',v,cl),e('small',caption));return span};
 for(const s of list.slice(page*size,(page+1)*size)){
  const b=e('button',null,'skill');
  const main=e('span',null,'skill-caption'),copy=e('span');
  main.append(window.HansTalents.skillIcon(s.id),copy);
  copy.append(e('strong',s.name),e('small',jobs.get(s.job).name+(s.rankStep?' · 升階加發':s.model?' · 可試算':model.direct(s)?' · 情境試算':'')));
  const guide=guideFor(s);
  copy.append(e('small',guide.title+' · '+guide.talent,'skill-hits'));
  const kind=e('span');kind.append(e('span',kinds[s.type],'kind'),e('small',[s.stat,elementLabel(data,s)].filter(Boolean).join(' · ')));
  b.append(main,kind,cell(message(s),s.support?'效果見詳情':(s.unit||'基值')+(s.unit?'基值':''),'num'),cell(sec(s.cd),'基礎冷卻'),cell(sec(s.cast),'基礎詠唱'),e('span','›','gold'));
  b.onclick=()=>{location.hash='skill-'+s.id};
  $('list').append(b);
 }
 $('page').textContent=pages?(page+1)+' / '+pages:'0 / 0';
 $('prev').disabled=!page;$('next').disabled=page+1>=pages;
}
$('query').oninput=()=>render();
for(const k of ['job','type','sort','model','casting','lineage','hit-growth'])$(k).onchange=()=>render();
$('clear').onclick=()=>{
 for(const key of ['query','job','type'])$(key).value='';
 for(const key of ['model','casting','lineage','hit-growth'])$(key).checked=false;
 $('sort').value='job';render();
};
function goPage(step){page+=step;render(false);$('report').scrollIntoView()}
$('next').onclick=()=>goPage(1);$('prev').onclick=()=>goPage(-1);
function choice(parent,label,items){
 const l=e('label',label),c=e('select');items.forEach((v,i)=>c.append(option(v,String(i))));l.append(c);parent.append(l);return c;
}
function input(parent,label,start,minimum,step='any'){
 const l=e('label',label),c=e('input');Object.assign(c,{type:'number',inputMode:step==='any'?'decimal':'numeric',required:true,step,min:String(minimum),max:'1000000',value:String(start)});
 l.append(c);parent.append(l);return c;
}
const values={...model.defaults,bow:false};
let attributes=null;
let otherAttack={atk:0,matk:0};
let outfit,attrs,advancedStats;
function mountLoadout(panel,catalog,gearPanel){
 outfit=HansOutfit.mount(panel,{...catalog,skills:data.skills,jobs:data.jobs,icons:JSON.parse($('skill-icons').textContent).skills},()=>{window.HansCalc.refresh();refreshSheet?.()},gearPanel);
 return outfit;
}
function activeStats(){
 if(!attributes)return {...values};
 const {dex,agi,luk}=attributes;
 return {...values,dex,agi,luk,derive:true,attributes};
}
function mountAttributes(root){
 const panel=e('div');panel.id='attribute-panel';root.before(panel);
 const text=e('p',null,'attr-output');panel.after(text);
 attrs=HansAttributes.mount(panel,value=>{
   if(!!value!==!!attributes){
     const previous={atk:values.atk,matk:values.matk};
     Object.assign(values,otherAttack);otherAttack=previous;
   }
   attributes=value;
   for(const update of statsForms)update();
   window.HansCalc.refresh();
 });
 statsForms.push(()=>{
   text.hidden=!attributes;
   if(!attributes)return;
   const v=model.attackStats(attributes,values);
   text.textContent='已帶入 '+attributes.rebirth+' 轉生 · Lv. '+attributes.level+'　近戰 ATK '+num(v.melee)+' · 遠程 ATK '+num(v.ranged)+' · MATK '+num(v.magic)+' · 混合 '+num(v.hybrid)+'。DEX、AGI、LUK 自動換算，面板欄請排除六圍已提供的加成。';
 });
 text.hidden=true;
}
const statsForms=[];
const signed=(value,n=2)=>(value>0?'+':'')+num(value,n)+'%';
function makeStats(quick=false){
 const box=e('details',null,'battle-stats');
 if(quick)advancedStats=box;
 box.append(e('summary',quick?'雙重、增傷、溢出與進階設定':'能力值、爆擊與溢出設定'));
 const wrap=e('div',null,'hp-stats'),panel=e('div',null,'hp-primary');
 const hint=e('small',null,'hc-note');
 if(quick)wrap.append(panel,hint);
 const note=t=>box.append(e('p',t,'sub'));
 const group=()=>{const a=e('div',null,'fields');box.append(a);return a};
 const widgets={};
 function number(row,id,label,min=0,max=1000000){
   const c=input(row,label,values[id],min);c.max=String(max);
   widgets[id]=c;
 }
 function toggle(id,label){
   const l=e('label',null,'stat-toggle'),c=e('input');
   c.type='checkbox';c.checked=values[id];widgets[id]=c;l.append(c,label);box.append(l);
 }
 note('本頁共用，填配點前的百分比，爆傷 160 代表 ×1.6。裝備技能詞綴僅對指定技能生效。初始值為範例。');
 const weapon=quick?panel:group();
 number(weapon,'atk','面板 ATK');number(weapon,'matk','面板 MATK');
 const base=group();
 for(const [k,label] of [['crit','爆擊率 %'],['critical','爆傷倍率 %'],['haste','急速 %'],['dex','DEX 靈巧'],['repeat','雙重施放 %'],['pierce','角色穿透 %'],['castHaste','詠唱加速 %']])number(quick&&['crit','critical','haste','dex'].includes(k)?panel:base,k,label,['haste','castHaste'].includes(k)?-1000:0);
 toggle('derive','另計能力值帶來的爆率、雙重與急速');
 const stats=group();
 number(stats,'agi','AGI 敏捷');number(stats,'luk','LUK 幸運');
 toggle('stat2','套用六圍時試算 VIT 每點增傷 0.2%、LUK 每點爆傷 +0.15%（開關待確認）');
 note('已輸入面板總值時保持關閉。開啟後，每點 DEX 加雙重 0.1%，LUK 加爆率 0.3% 與雙重 0.05%，AGI 加約 0.6734% 急速。DEX 另用於詠唱門檻。');
 toggle('bow','未選主手時假設弓箭手系持弓，另加 20% 角色穿透');
 const pools=group();
 for(const [k,label] of [['general','全域傷害 %'],['melee','近戰攻擊力 %'],['area','範圍技能傷害 %'],['hybrid','混合傷害 %'],['elite','頭目與菁英 %'],['undead','頭目與不死系 %']])number(pools,k,label);
 toggle('ov','試算雙重、穿透與詠唱溢出');
 const over=group();
 for(const [k,label] of [['kd','雙重係數'],['kp','穿透係數'],['kc','詠唱係數'],['cap','加權上限 %']])number(over,k,label,0,k==='cap'?1000000:10);
 note('伺服器開關、係數與上限待確認。預設關閉，開啟後用公開預設係數示範，填 0 表示無上限。爆率溢出獨立計算。');
 const guide=e('a','查看溢出增傷範例與推薦 →','myth-ref');
 guide.href='./myths.html#myths/overflow';box.append(guide);
 const reset=e('button','還原共用範例','btn');reset.type='button';box.append(reset);
 const warn=e('p','','stat-alert');warn.setAttribute('role','alert');box.append(warn);
 function update(){
   const active=activeStats();
   for(const [k,c] of Object.entries(widgets)){
     c.disabled=!!attributes&&['derive','agi','dex','luk'].includes(k)||k==='stat2'&&!attributes;
     if(c.type==='checkbox')c.checked=active[k];
     else if(c!==document.activeElement)c.value=Number.isFinite(active[k])?active[k]:'';
   }
   stats.hidden=!active.derive;over.hidden=!values.ov;
   for(const k of ['atk','matk'])widgets[k].parentElement.firstChild.textContent=(attributes?'外加 ':'面板 ')+k.toUpperCase();
   hint.textContent=(attributes?'六圍已套用。外加 ATK、MATK 請排除六圍。':'請填配點前的基礎值。')+'此處不含裝備、插卡及天賦。遊戲內的最終數值請填入「實際」欄。';
   warn.textContent=validStats()?'':'請檢查數值。係數限 0 至 10，欄位不得空白。';
 }
 statsForms.push(update);update();
 function commit(){
   for(const update of statsForms)update();
   refreshSheet?.();
   window.HansCalc.refresh();
 }
 reset.onclick=()=>{Object.assign(values,model.defaults,{bow:false});commit()};
 panel.oninput=box.oninput=event=>{
   const c=event.target,k=Object.keys(widgets).find(k=>widgets[k]===c);
   if(k)values[k]=c.type==='checkbox'?c.checked:c.validity.valid?c.valueAsNumber:NaN;
   if(!values.derive)Object.assign(values,{agi:0,luk:0});
   if(!values.ov)for(const name of ['kd','kp','kc','cap'])if(!Number.isFinite(values[name]))values[name]=model.defaults[name];
   commit();
 };
 return quick?{basic:wrap,advanced:box}:box;
}
const actualByJob=new Map();
const groups=[
 ['攻擊與速度',{atk:'近戰 ATK',rangedAtk:'遠程 ATK',matk:'MATK',crit:'爆擊率 %',critical:'爆傷倍率 %',repeat:'雙重 %',haste:'急速 %',castHaste:'詠唱加速 %',pierce:'角色穿透 %'}],
 ['六圍總值',{str:'STR 力量',agi:'AGI 敏捷',vit:'VIT 體質',int:'INT 智力',dex:'DEX 靈巧',luk:'LUK 幸運'}],
 ['傷害加成',{general:'全域 %',area:'範圍 %',melee:'近戰 %',hybrid:'混合 %',elite:'頭目與菁英 %',undead:'頭目與不死 %'}],
 ['卡片觸發用數值',{hp:'最大 HP 加成 %',dot:'持續傷害 %',flee:'裝備閃避 %',armor:'護甲'}]
];
const limits=k=>['haste','castHaste'].includes(k)?-1000:0;
function restoreActual(saved){
 actualByJob.clear();
 for(const {id} of data.jobs){
   const values={};
   for(const [,group] of groups)for(const k of Object.keys(group)){
     const v=saved?.[id]?.[k];
     if(Number.isFinite(v)&&v>=limits(k)&&v<=1000000)values[k]=v;
   }
   if(Object.keys(values).length)actualByJob.set(id,values);
 }
}
function commonTalents(job){
 return window.HansTalents.profile(job,{id:'__panel__',stat:'近戰物理',area:true});
}
function mountPanel(panel,base){
 const header=e('div',null,'hc-head'),title=e('h2'),next=e('a','預估DPS →','hc-next');
 next.href='#calculator';header.append(title,next);panel.prepend(header);
 const summary=e('p',null,'hc-note'),guide=e('p','實際欄填入遊戲面板總值，留白自動估算，填 0 也會採用。技能專屬加成與卡片觸發另算。','hc-note');
 const excluded=e('p',null,'stat-alert');
 header.after(summary,excluded,guide);
 const bar=e('div',null,'hc-head'),count=e('strong'),clear=e('button','清除本職實際值');
 clear.type='button';bar.append(count,clear);panel.append(bar);
 const grid=e('div',null,'ability-grid'),rows=new Map();
 panel.append(grid);
 let job;
 function refresh(){
   window.HansCalc.refresh();refreshSheet?.();window.HansApp?.remember();
 }
 clear.onclick=()=>{actualByJob.delete(job);refresh()};
 for(const [label,group] of groups){
   const box=e('section'),line=e('div',null,'ability-row ability-heading');
   for(const text of [label,'預估','實際','採用'])line.append(e('strong',text));
   box.append(line);grid.append(box);
   for(const [key,name] of Object.entries(group)){
     const row=e('label',null,'ability-row'),estimate=e('span'),input=e('input'),used=e('strong');
     input.type='number';input.step='any';input.inputMode='decimal';input.min=limits(key);input.max=1000000;
     input.placeholder='自動';input.setAttribute('aria-label','實際'+name);input.dataset.stat=key;
     row.append(e('span',name),estimate,input,used);box.append(row);
     rows.set(key,{estimate,input,used,row});
     input.oninput=()=>{
       const next={...actualByJob.get(job)};
       if(input.value===''||!input.validity.valid)delete next[key];
       else next[key]=input.valueAsNumber;
       actualByJob.set(job,next);refresh();
     };
   }
 }
 const note=e('p','預估包含已套用六圍、有效裝備、孔位內卡片、已啟動套裝及共通天賦。六圍有填實際值時會重算相關能力，最終攻擊或百分比有填則優先採用。未提供的基礎能力使用試算預設值。','hc-note');
 const footer=e('div',null,'hc-head'),back=e('a','← 調整插卡'),go=e('a','確認能力值，查看預估DPS →','hc-next');
 back.href='#sockets';go.href='#calculator';footer.append(back,go);panel.append(note,footer);
 function show(s,extra){
   if(!s)return;
   const {item}=s;
   const changed=job!==item.c.id;job=item.c.id;
   const actual=actualByJob.get(job)||{},n=Object.keys(actual).length;
   title.textContent=item.c.name+' · 能力值';
   const setup=item.setup;
   summary.textContent='裝備 '+(setup?.parts.entries.filter(r=>!r.reason).length||0)+' 件 · 有效插卡 '+(setup?.plan.applied.reduce((sum,x)=>sum+x.copies,0)||0)+' 張 · '+s.target;
   const boosts=(setup?.parts.entries||[]).filter(e=>e.skillRoll).map(e=>byID.get(e.skillRoll.key)?.name+' +'+num(e.skillRoll.value)+'%');
   if(boosts.length)summary.textContent+=' · 裝備技能 '+boosts.join('、');
   const skips=[...(setup?.parts.entries||[]).filter(r=>r.reason).map(r=>(r.item?.name||r.slot)+'（'+r.reason+'）'),...(setup?.plan.extras||[])];
   if(setup?.parts.entries.some(r=>!r.reason&&r.raid?.gear===null))summary.textContent+=' · 地獄 V 整件倍率待確認，暫用普通副本基準';
   excluded.hidden=!skips.length;
   excluded.textContent=skips.length?'裝備資格或孔位不符，未計入 '+skips.join('、')+'。請到裝備或插卡頁調整。':'';
   const shared=commonTalents(job);
   const estimated={...model.panelValues(item.estimated,shared),...extra};
   const applied={...model.panelValues(item.stat,shared),...extra,...actual};
   let invalid=false;
   for(const [key,{estimate,input,used,row}] of rows){
     if(changed||input!==document.activeElement)input.value=actual[key]??'';
     invalid||=!input.validity.valid;
     row.classList.toggle('measured',own(actual,key));
     estimate.textContent=num(estimated[key],2);
     used.textContent=num(applied[key],2);
   }
   count.textContent=invalid?'超出範圍的欄位暫用預估值':!validStats()?'請檢查基礎面板欄位':n?'已採用 '+n+' 項實際值':'全部採用預估值';
   clear.disabled=!n&&!invalid;
 }
 return {show,base};
}
const validStats=()=>Object.entries(activeStats()).every(([k,x])=>k==='attributes'||typeof x==='boolean'||Number.isFinite(x));
const fieldNames={dmg:'技能傷害',cd:'急速',general:'全域傷害',cast:'詠唱加速',skillCast:'技能詠唱',crit:'爆擊率',critical:'爆傷',repeat:'雙重',echo:'技能雙重',pierce:'角色穿透',skillPierce:'技能穿透',melee:'近戰攻擊力',elite:'對王與菁英',undead:'對王與不死系',area:'範圍技能傷害',hybrid:'混合傷害',bolts:'每目標發數',hits:'段數'};
function bonuses(t,count=1){
 const entries=Object.entries(fieldNames).filter(([key])=>t[key]).map(([key,label])=>label+' '+(['hits','bolts'].includes(key)?'+'+t[key]*count:signed(100*t[key]*count)));
 if(t.direct!=null&&t.direct!==1)entries.push('直擊 ×'+num(t.direct));
 if(t.int)entries.push('INT +'+t.int+'（需套用六圍）');
 return entries.join('、');
}
function calculate(link,boss=false,context={}){
 const {jobId,skillId,params={}}=link,s=byID.get(skillId);
 const t=context.talent??window.HansTalents.profile(jobId,s),c=jobs.get(jobId);
 const combat=window.HansCalc.battle(boss);
 const {delta,talent,preview,panelTalent,...encounter}=context;
 const setup=context.without?null:preview??outfit?.read(jobId,{...encounter,boss:combat.boss,mode:combat.id});
 const estimated=HansOutfit.apply({...activeStats(),...params,boss:combat.boss,pvp:combat.pvp,stage:c.stage},setup,s.id);
 const bow=setup?.weapon?setup.weapon.type==='弓':values.bow;
 if(bow&&eligibleJobs(data.jobs,jobId,true).has('archer'))estimated.pierce+=20;
 const actual=actualByJob.get(jobId);
 const stat=actual?model.applyPanel(estimated,actual,panelTalent??commonTalents(jobId)):estimated;
 for(const [key,n] of Object.entries(delta||{}))if(Number.isFinite(stat[key])&&Number.isFinite(n))stat[key]+=n;
 stat.eliteTarget=!!context.elite;
 const boostMode=combat.limited?(combat.id==='worldBoss'?'wb':'excluded'):
   context.boostMode||(context.region?'bd':context.stageId?.startsWith('raid_')?'raid':'stage');
 stat.jobBoost=model.jobBoost(data,c.id,s.id,{mode:boostMode,boss:combat.boss,elite:stat.eliteTarget,
   advance:context.advance,active:context.boostActive});
 Object.assign(stat,context.conditions);
 if(jobId==='super_novice'){
   const build=attrs?.snapshot?.()||{level:99},level=build.rebirth>0?99:Math.max(1,Math.min(99,build.level||1));
   stat.noviceLevel=level;stat.stage=level>=70?3:level>=40?2:1;
   stat.noviceKinds=s.job==='super_novice'?0:1;
 }
 stat.fieldEstimate=s.id==='signum_crucis';
 const enabled=model.direct(s);
 const result=validStats()?model.project(enabled?s:{...s,model:false},stat,t):null;
 const warning=!t.learned?'尚未點選「'+s.name+'」學習節點，僅供預覽。':!t.spent?'尚未配點。':!t.specific?'未點此技能專屬天賦。':'';
 return {s,c,t,enabled,result,warning,link,setup,stat,estimated,baseJob:[...eligibleJobs(data.jobs,c.id,true)].at(-1)};
}
function summaryOf({s,c,t,warning,result}){
 const text=c.name+' · '+s.name+'專屬 '+t.specific+' 點 · 職業線共 '+t.spent+' 點。'+warning;
 const detail=bonuses(t);
 return text+(detail?' '+detail+'。':'')+(t.blocked?' '+t.blocked+'。':'')+(!result?' 請檢查能力值。':'');
}
function oddsText(s,v){
 const a=v.odds,pct=x=>num(100*x,2)+'%';
 return '爆擊 '+pct(a.rate)+' · 爆傷 ×'+num(a.mult+a.critOver)+' · 雙重 '+(a.canRepeat?pct(a.twice):'不適用')+
   (a.canPierce?' · 角色穿透 '+pct(a.pierce):'')+'。爆率溢出 +'+num(a.critOver)+' 倍，三項溢出 '+(values.ov?'+'+num(a.extra)+' 倍':'未開啟')+'。每段期望 ×'+num(a.hit)+'，含雙重 ×'+num(a.expected)+'。'+(attributes?'攻擊倍率 ×'+num(v.power)+'。':'')+' 每段基值期望 '+num(s.value*v.raw.perHit,2)+' → '+num(s.value*v.perHit,2)+'（含雙重及適用的現職增幅，未計關卡相剋和副本階段倍率）。';
}
function linksForJob(){
 const jobId=window.HansTalents.job(),line=eligibleJobs(data.jobs,jobId,true);
 return data.skills.filter(s=>canUse(s,jobId,line)).map(s=>calculate({skillId:s.id,jobId}));
}
function preview(plan,n){
 const target=$('tal-preview');
 target.replaceChildren();
 const link=n.skill&&byID.has(n.skill)?{jobId:plan.job,skillId:n.skill}:null;
 const hit=link?calculate(link):null;
 if(!hit)return;
 const {s,t,warning,result:v}=hit;
 if(s.id==='signum_crucis'){
   target.append(e('b','天使之光 · 每跳基值 '+num(s.value)+' → '+num(s.value*(1+(t.dmg||0)),3)),
     e('div','每秒判定一次，依敵人留在法陣內的時間估算。'),
     e('small','只計同技天賦增傷，未套用魔攻和目標修正。'));
   return;
 }
 target.append(e('b',s.name+' · 專屬 '+t.specific+' 點'));
 if(warning)target.append(e('div',warning));
 if(v?.planGain!=null&&v.gain==null&&t.learned){
   target.append(e('div','配點後情境輸出 '+signed(v.planGain)),e('small',v.pattern?.note||'指定條件下全段命中。'));
 }else if(v?.gain!=null&&t.learned){
   target.append(e('div','配點後直擊輸出 '+signed(v.planGain)+' · 普通傷害牌再 '+signed(v.gain)));
   target.append(e('small','單一目標、全段命中，使用共用設定。'));
 }else target.append(e('div','配點後輸出待確認'));
}
let refreshSheet=null,lastParams={};
window.HansSkills={preview,bonuses};
const canLink=(jobId,skillId)=>jobs.has(jobId)&&byID.has(skillId)&&canUse(byID.get(skillId),jobId,eligibleJobs(data.jobs,jobId,true));
window.HansCalc.connect({dungeonsOnly:true,skills:data.skills,jobs:data.jobs,version:data.version,elements:data.elements,linksForJob,calculate,canLink,summaryOf,oddsText,makeStats,mountAttributes,mountLoadout,mountPanel});
// Keep comparisons independent of the user's saved points and combat setup.
let hitOptions;
function branchPreview(s,c,prior){
 const root=e('section',null,'hit-preview'),saved=prior?.id===s.id?prior.hits:null;
 const opts=hitOptions={amount:Number.isInteger(saved?.amount)&&saved.amount>=0&&saved.amount<=11?saved.amount:10,
   double:saved?.double===true,rank:Number.isSafeInteger(saved?.rank)&&saved.rank>0?saved.rank:1};
 const read=()=>window.HansTalents.hitPaths(s,data,c.id,opts);
 const initial=read();
 if(!initial.rows.length){
   root.append(e('strong',initial.note),e('p',s.note||guideFor(s).talent),e('small',model.hitPolicy(s).note,'hit-context'));
   return root;
 }
 const {base,cap,unit,rankStep,canRepeat}=initial;
 const head=e('div',null,'hit-heading');
 head.append(e('strong',initial.scenario?'單體命中估計':'單一目標 · 每輪段數'),e('span',c.name,'mini'));
 const controls=e('div',null,'hit-controls'),table=e('table',null,'hit-table');
 table.setAttribute('aria-label','基本、支線點滿與遠征選牌段數');
 table.setAttribute('aria-live','polite');
 function control(label,input){
   const field=e('label');field.append(input,e('span',label));controls.append(field);
 }
 if(cap){
   const select=e('select');select.setAttribute('aria-label','遠征數量牌加成');
   for(let i=0;i<=cap;i++)select.append(option('+'+i+(i===cap?' 選滿':''),String(i)));
   if(cap===10)select.append(option('+11 假設','11'));
   select.value=String(initial.qty);
   select.onchange=()=>{opts.amount=Number(select.value);draw()};
   control('數量牌',select);
 }else if(rankStep){
   const input=e('input');input.type='number';input.min='1';input.step='1';input.value=String(opts.rank);
   input.setAttribute('aria-label','遠征有效階級');
   input.oninput=()=>{opts.rank=input.validity.valid&&input.value?input.valueAsNumber:1;draw()};
   control('有效階級',input);
 }
 if(canRepeat){
   const check=e('input');check.type='checkbox';check.checked=opts.double;
   check.onchange=()=>{opts.double=check.checked;draw()};
   control('雙重 100%',check);
 }
 const caveat=e('small',null,'hit-uncertain');
 function draw(){
   const {qty,rows,basic}=read();
   table.replaceChildren();
   const titles=table.createTHead().insertRow();
   const label=qty>cap?'遠征假設':cap&&qty===cap?(initial.scenario?'遠征估計':'遠征選滿'):cap?'遠征 +'+qty:rankStep?'遠征升階':'遠征';
   for(const text of ['配點','一般全中',label]){
     const cell=e('th',text);cell.scope='col';titles.append(cell);
   }
   const body=table.createTBody();
   for(const row of [basic,...rows.filter(r=>r.side||r.names.length)]){
     const line=body.insertRow(),name=e('th');
     name.scope='row';
     name.append(e('b',row.side||row.label));
     if(row.side)name.append(e('span',row.label));
     if(row.names.length)name.append(e('small',row.names.join('、')));
     line.append(name);
     for(const raid of [false,true]){
       const item=line.insertCell(),count=raid?row.raid:row.stage;
       item.append(e('strong',count+' 段'));
       if(row.rounds===2)item.append(e('small','2 輪 '+(raid?row.raidTotal:row.stageTotal)+' 下'));
       if(!raid&&row.stage!==row.normal)item.append(e('small','增幅前 '+row.normal+' 段'));
       if(raid&&cap&&!row.conditional&&row.panel)item.append(e('small','+'+row.panel+' '+unit));
     }
   }
   caveat.hidden=qty<=cap;
   caveat.textContent=qty>cap?'傳說雙數量超過 +10 的實戰結果待確認。':'';
 }
 root.append(head,table,e('small',model.hitPolicy(s).note,'hit-context'));
 if(controls.childElementCount)root.append(controls);
 root.append(caveat);
 if(rankStep||initial.scenario)root.append(e('small',rankStep?initial.note:'依全程命中估計，實戰上限待確認。','hit-context'));
 if(initial.bonus&&s.id!=='flash_kick')root.append(e('small','含現職遠征加成 +'+initial.bonus+' 段。','hit-context'));
 const help=e('details',null,'hit-help');
 help.append(e('summary','段數、連放與選牌上限'));
 if(initial.note&&!rankStep)help.append(e('p',initial.note));
 for(const r of initial.rows){
   if(r.side)help.append(e('p',r.side+'「'+r.label+'」點滿 '+r.points+' 點。'+
     (r.conditional?'這條線合併為一擊，數量不再加段。':r.echo?'天賦保證連放兩輪。':r.raidMax>r.raidTotal?'雙重 100% 時，遠征全中 '+r.raidMax+' 下。':'')));
 }
 help.append(
   e('p','每輪打中同一隻王幾下就是幾段。預設只算天賦保證的連放。其他加成與未觸發的追擊另計。'),
   e('p','只比較這招的天賦與局內強化牌。各支線分開點滿，不會變更存檔。裝備插卡追擊、其他技能共享、額外投射物及暫時增益另計。'));
 if(cap===10)help.append(e('p','數量牌累計 +10 後不再出現，天賦加段另計。圖鑑的 +11 僅供查看傳說雙效果同時抽中數量的假設，實際能否保留待確認，輸出試算最多計 +10。'));
 if(cap&&unit!=='個單位')help.append(e('p','遊戲的「+數量」已含天賦，不含技能原有的數量。'+(s.id==='rolling_cutter'?'例如 +12 次脈衝加上原有 1 圈，每輪共 13 圈。':'')));
 if(initial.scenario)help.append(e('p','以原始持續時間和支線天賦估算，只調整數量牌。額外延長時間、召喚上限及實際接觸次數待確認。'));
 help.append(e('p','單王存活且全部命中時，猛瑪每累積 8 下、法老每 5 下、雙子星每 10 下達門檻。法老層數有時限，雙子星另有冷卻。伊夫需暴擊，封印伊夫另需範圍攻擊。補傷和持續傷害暫不累積新次數。'));
 for(const note of guideFor(s).notes)help.append(e('p',note));
 root.append(help);draw();
 return root;
}
function openSkill(s,prior){
 const root=$('details'),box=e('details',null,'skill-more');
 root.replaceChildren();active=s;computed=null;
 box.append(e('summary','配點明細、倍率與強化牌試算'));
 const fromLog=new URLSearchParams(location.hash.split('?')[1]).get('job');
 const selected=jobs.has(fromLog)?fromLog:current==='library'?$('job').value:'';
 const j=jobs.get(s.job),chosen=jobs.get(selected||window.HansTalents.job());
 context=chosen&&canUse(s,chosen.id,eligibleJobs(data.jobs,chosen.id,true))?chosen:j;
 const c=context,enabled=s.model&&c.id!=='super_novice';
 $('owner').textContent=j.name+'　·　'+kinds[s.type];
 const title=e('h2',s.name,'skill-caption');title.id='skill-title';
 window.HansGuide?.recent('skill',s);
 title.prepend(window.HansTalents.skillIcon(s.id,40));
 const attack=elementLabel(data,s);
 root.append(title,branchPreview(s,c,prior));
 const bulletin=data.balance[c.id]?.filter(line=>line.includes(s.name));
 if(bulletin?.length){
   const update=e('details',null,'jc-bulletin');
   update.append(e('summary','HANS 職業平衡 · '+c.name+' · V0.34.0'));
   for(const line of bulletin)update.append(e('p',line));
   update.append(e('small','公告描述現職強化後的效果。下方基礎數值尚未加成，請勿重複帶入。'));
   root.append(update);
 }
 if(s.id==='cross_ripper_slasher'||s.id==='rolling_cutter'){
   const ref=e('a','遠征群怪與單王怎麼點？彈射刀刃與伏擊 →','myth-ref');
   ref.href='./myths.html#myths/ambush';
   root.append(ref,e('br'));
 }
 box.append(e('div',[s.id,s.stat,attack?'相剋開啟時 · '+attack:'',s.area?'範圍標籤':''].filter(Boolean).join('　·　'),'mini'));
 if(s.id==='judex'){
   box.append(e('p',HansJobChanges.judex.use),
     e('p',HansJobChanges.judex.limit,'mini'),HansJobChanges.mechanic(e));
 }
 if(s.id==='lauda_ramus')box.append(e('p',HansJobChanges.judex.party),e('p',HansJobChanges.judex.limit,'mini'));
 if(attack==='隨武器屬性'&&s.stat==='魔法')box.append(e('p','未列入指定魔法鍛造名單。攻擊屬性依武器推估，鍛造增傷待確認，暫不加算。','mini'));
 else if(attack==='隨武器屬性')box.append(e('p','第一至五章與無際篇章同屬攻擊可增傷。雙手、單持或配盾 +10 為 +105%，同屬雙刀各 +10 為 +120%。第一至五章不套用相剋或轉換器。','mini'));
 else if(attack&&attack!=='無屬性'&&!s.support)box.append(e('p',s.stat==='魔法'?'無際篇章逐個目標比較技能、轉換器與武器屬性。':'無際篇章逐個目標比較技能、轉換器與武器屬性。固定屬性攻擊的鍛造增傷待確認。','mini'));
 if(skillSearch.spellAliases[s.id])box.append(e('p','攻略百科別稱 · '+skillSearch.spellAliases[s.id],'mini'));
 const forgeJobs=data.jobs.filter(j=>model.spellForge(data.elements,j.id,s.id));
 if(forgeJobs.length)box.append(e('p','指定魔法鍛造 · '+forgeJobs.map(j=>j.name).join('、')+'。不限鍛造屬性，鍛造後倍率最高 ×1.75，遠征和世界王不適用。','mini'));
 const updates=Object.entries(data.jobUpdates||{}).filter(([,j])=>j.entries[s.id]);
 if(updates.length){
   const card=e('details','','job-updates');
   card.append(e('summary','V0.34.0 · 各現職加成（'+updates.length+'）'));
   for(const [job,j] of updates){
     const r=j.entries[s.id];
     const bits=[r.coef&&'直擊 ×'+num(r.coef),r.mob&&'小怪 ×'+num(r.mob),r.boss&&'頭目 ×'+num(r.boss),
       r.hits&&s.id!=='flash_kick'&&(s.id==='esma'?'目標數 ':s.id==='round_trip'?'滿 6 彈單向發數 ':'段數參數 ')+r.hits.join(' → '),r.cd&&'冷卻削減 '+num(100*r.cd)+'%',
       r.boundless?.mob&&'無際小怪 ×'+num(r.boundless.mob),r.boundless?.boss&&'無際頭目 ×'+num(r.boundless.boss),
       r.world&&'世界王 ×'+num(r.world),
       ...(r.changes||[]).map(([k,a,b])=>({radius:'半徑',prob:'機率',duration:'持續',num:'效果',count:'次數'}[k]||'參數')+' '+a+' → '+b)];
     const modes=r.modes.map(m=>({stage:'一般',hero:'英雄',solo:'個人',bd:'無際',raid:'遠征',wb:'世界王'})[m]).join('、');
     if(bits.some(Boolean)||!r.dynamic)card.append(e('p',jobs.get(job).name+' · '+(bits.filter(Boolean).join('、')||'連動或其他效果待確認')+'（'+modes+'）','mini'));
     if(r.dynamic){
       const l=HansJobChanges.project(data,jobs.get(job),s.id,s,r).find(x=>x.kind==='trigger');
       if(l)card.append(e('p',jobs.get(job).name+' · '+l.label+'（'+l.scope.map(x=>HansJobChanges.modes[x]).join('、')+'）'+l.after+'。'+l.note,'mini'));
     }
   }
   card.append(e('p','僅採現職。模式、上限與進階抵減另計，動態連動不視為常駐。','mini'));box.append(card);
 }
 if(updates.length||forgeJobs.length||s.id==='comet'){
   box.append(changesLink('比較「'+s.name+'」各職改動 →',{skill:s.id}));
 }
 const stats=e('div',null,'stats');
 for(const [name,v] of [[s.support?'技能性質':(s.unit||'傷害')+'基值',message(s)],['基礎冷卻',sec(s.cd)],['基礎詠唱',sec(s.cast)]]){
  const cell=e('div',name);cell.append(e('b',v));stats.append(cell);
 }
 box.append(stats);
 if(s.id==='firebolt'){
   const guide=e('a','火箭術單發與全中傷害範例 →','myth-ref');
   guide.href='./myths.html#myths/firebolt';
   box.append(guide);
 }
 if(s.id==='adoramus'){
   const compare=e('a','左右分支怎麼點？比較雙重施放與烙印傷害 →','myth-ref');
   compare.href='./myths.html#myths/skill';
   box.append(compare);
   const guide=e('a','讚頌打中 8 下能觸發猛瑪嗎？ →','myth-ref');
   guide.href='./myths.html#myths/mammoth';
   box.append(guide);
 }
 const link={skillId:s.id,jobId:c.id};
 const snapshot=calculate(link),tal=snapshot.t;
 const talBox=e('div',null,'callout talent-detail');
 talBox.append(e('strong','技能天賦樹 · '+c.name),e('div',summaryOf(snapshot)));
 if(tal.applied.length)talBox.append(e('small','加成來源 · '+tal.applied.join('、')));
 if(tal.omitted.length)talBox.append(e('small','未換算或條件待確認 · '+tal.omitted.join('、')));
 {
   const goto=e('a','查看天賦樹 →','myth-ref');
   goto.href='#talents';goto.onclick=event=>{event.preventDefault();leave();window.HansTalents.focus(c.id,s.id)};
   root.append(goto);
 }
 box.append(talBox);
 if(model.direct(s)||model.buffTime[s.id]||s.unit==='中毒'){
   const forecast=e('button',model.direct(s)?'試算單段傷害':'試算技能效果','btn primary');
   forecast.onclick=()=>{
     leave();window.HansTalents.useJob(c.id);
     window.HansCalc.requestStrike(c.id,s.id,lastParams);
     if(location.hash==='#calculator')showSection('calculator');else location.hash='#calculator';
   };
   root.append(forecast);
 }
 root.append(box);
 if(s.note&&!['judex','lauda_ramus'].includes(s.id))box.append(e('p','基礎說明 · '+s.note));
 const duration=data.jobUpdates?.[c.id]?.entries[s.id]?.changes?.find(([type])=>type==='duration');
 if(duration)box.append(e('p',c.name+' · 適用模式下持續時間參數為 '+duration[2]+' 秒（基礎 '+duration[1]+' 秒）。轉職後依現職重新判定，實際跳數待確認。','callout'));
 if(c.id==='sorcerer'&&['volcano','deluge'].includes(s.id))box.append(e('p','元素使不沿用賢者的 12 秒設定。','mini'));
 if(s.value>0){
  const formula=s.base!=null&&s.scale!==1?'初始值 '+num(s.base,6)+' × 冷卻補償 '+num(s.scale,6)+' ≈ '+num(s.value,6)+'。':'初始名義基值 '+num(s.value,6)+'。';
  box.append(e('div',formula+'尚未套用攻擊力、職業、目標與其他修正，最終扣血待確認。','callout'));
 }
 const factors=c.factors[s.id]||[1,1,1];
 const info=e('details');info.className='factor';info.open=false;info.append(e('summary',c.name+'的職業與技能倍率'));
 info.append(e('p','一般模式　職業 ×'+num(c.normal)+'，此招 ×'+num(factors[0])+'。遠征副本　職業 ×'+num(c.raid)+'，此招 ×'+num(factors[1])+'。'));
 if(factors[2]!==1)info.append(e('p','對頭目與菁英的此招額外倍率 ×'+num(factors[2])+'。'));
 const line=eligibleJobs(data.jobs,c.id,true);
 if(line.has('archer'))info.append(e('p','弓箭手職業線的直接命中另有 ×0.85 修正。'));
 if(s.area&&['swordsman','thief','merchant'].some(k=>line.has(k)))info.append(e('p','此職業線帶範圍標籤的直接傷害命中頭目時另有 ×1.4 修正。'));
 if(c.id==='super_novice')info.append(e('p','六系共用一轉技能有特殊規則，若抽到一般傷害強化，該項增加 25%。等效等級與跨系加成另算。'));
 info.append(e('p','這裡只列公開的靜態係數。其他被動、職業分支、動態平衡和伺服器修正另計。增益及特殊觸發的個別適用性待確認。'));
 box.append(info);
 box.append(e('h3',enabled?'選一張強化牌':'冷卻與詠唱試算'));
 statsForms.splice(2);
 box.append(makeStats());
 const fields=e('div',null,'fields');box.append(fields);
 let aspect,rarity,bonus,shots;
 if(enabled){
  aspect=choice(fields,'強化項目',['傷害','急速']);
  rarity=choice(fields,'強化牌品質',quality);
  bonus=input(fields,'配點前同池傷害 %',0,-99.999);
  if(s.rankStep)shots=input(fields,'配點前每目標發數',s.id==='soul_strike'?3:1,1,'1');
  if(prior?.id===s.id){
   for(const [key,control] of Object.entries({aspect,rarity,bonus,shots})){
    const value=prior.params?.[key];
    if(!control||!Number.isFinite(value))continue;
    const initial=control.value;
    control.value=String(value);
    if(!control.value||!control.validity.valid)control.value=initial;
   }
  }
 }
 const result=e('div',null,'result');result.setAttribute('aria-live','polite');box.append(result);
 const explain=enabled?'以初始條件示範，可依面板修改。假設招式持續施放、同一目標存活且全段命中，只比較本招直接傷害。未計入額外觸發、變身、毒傷、溢傷與擊殺。選牌一次以 1 次投入計，實際花費可改。':'這招涉及特殊條件或非一般直接輸出。升級效益待確認，可另行填入已知的相對增幅。';
 box.append(e('p',explain));
 if(s.rankStep)box.append(e('p','每次一般升階多 1 發。請填已含共享強化、尚未計入天賦的每目標發數。若有技能轉換或連動，請依實際配置另計。'));
 function update(){
  const a=Number(aspect?.value||0),r=Number(rarity?.value||0);
  if(rarity)Array.from(rarity.options).forEach((el,i)=>el.textContent=quality[i]+' +'+cards[a][i]+'%');
  const valid=Array.from(fields.querySelectorAll('input')).every(el=>el.validity.valid);
  link.params={aspect:a,rarity:r,bonus:bonus?.valueAsNumber??0};
  if(shots)link.params.shots=shots.valueAsNumber;
  lastParams=link.params;
  computed=valid?calculate(link,window.HansCalc.boss()).result:null;
  if(!computed){result.textContent='請檢查輸入。發數須為正整數，DEX 不可為負，數值不可空白。';return}
  const v=computed;
  result.replaceChildren();
  if(!tal.learned)result.append(e('strong','尚未點技能，以下為學習後預覽'));
  if(v.gain!=null){
   result.append(e('strong','天賦直擊輸出 '+signed(v.planGain)+' · 選牌再 '+signed(v.gain)));
   result.append(e('div','含天賦同池傷害 '+signed((v.pool-1)*100)+'　急速 '+signed(v.haste*100)+(s.cast?'　詠唱加速 '+signed(v.castSpeed*100):'')));
   result.append(e('div','配點前 → 配點後　冷卻 '+num(v.raw.before)+' → '+sec(v.before)+(s.cast?'　詠唱 '+num(v.raw.cast)+' → '+sec(v.cast):'')+(shots||model.hits[s.id]||v.count>1?'　全中段數 '+v.raw.count+' → '+v.count:'')));
   result.append(e('div',oddsText(s,v)));
   if(v.odds.canPierce)result.append(e('div','穿透判定 '+num(Math.min(.75,v.odds.pierce+(tal.skillPierce||0))*100,2)+'%，穿透其他目標的收益待確認。'));
   if(values.ov)result.append(e('div','加權前溢出　雙重 '+num(v.odds.d*100)+'%　穿透 '+num(v.odds.x*100)+'%　詠唱 '+num(v.odds.c*100)+'%'));
   result.append(e('b','選牌後的變化'));
   result.append(e('div','每段 ×'+num(v.magnitude)+'　發數 ×'+num(v.countFactor)+'　頻率 ×'+num(v.frequency)));
   result.append(e('div','冷卻 '+num(v.before)+' → '+sec(v.after)+'　詠唱 '+sec(v.cast)));
   result.append(e('div','理想週期 '+num(v.before+v.cast)+' → '+sec(v.after+v.cast)));
  }else if(v.basePerHit!=null){
   result.append(e('div','冷卻 '+sec(v.before)+' · 詠唱 '+sec(v.cast)+' · 全中 '+(s.id==='signum_crucis'?Math.floor(6*(1+(tal.fieldDuration||0))):v.count)+' 段'));
   if(v.pattern?.note)result.append(e('div',v.pattern.note));
   result.append(e('small','請在輸出試算選擇目標與技能條件。一般強化牌效益待確認。'));
  }else result.append(e('div','升級效益待確認。標準冷卻 '+sec(v.before)+'　詠唱 '+sec(v.cast)+'。實際觸發間隔待確認。'));
 }
 refreshSheet=update;fields.oninput=update;fields.onchange=update;update();
 if(!$('sheet').open)$('sheet').showModal();
 $('sheet').scrollTop=0;
}
const sections=['profession','talents','gear','sockets','abilities','calculator','library','methods'];
let current='library';
const manual=$('job-manual');
const routes=$('job-routes');
function startJob(id,destination){
 window.HansTalents.useJob(id);
 window.HansCalc.refresh(true);
 location.hash=destination;
}
for(const j of data.jobs){
 manual.append(option(rowNames(j)+' · '+sectionNames[j.stage],j.id));
 if(j.stage!==3)continue;
 const group=e('button',null,'job-route');
 group.type='button';group.dataset.job=j.id;
 const first=data.skills.find(s=>s.job===j.id);
 if(first)group.append(window.HansTalents.skillIcon(first.id,30));
 const text=e('span');
 const line=[...eligibleJobs(data.jobs,j.id,true)].reverse().filter(id=>id!==j.id).map(id=>jobs.get(id).name);
 text.append(e('strong',j.name),e('small',line.join(' → ')));
 group.append(text,e('span','›','job-arrow'));
 group.onclick=()=>startJob(j.id,'talents');
 routes.append(group);
}
$('job-direct').onclick=()=>startJob(manual.value,'gear');
// These panels scroll independently of the document. Detaching the main
// element resets their scrollTop, including lists inside an inactive section.
const panelOffsets=new Map();
function savePanels(){
 for(const node of $(current).querySelectorAll('.hl-list,.hl-chosen,.tal-box')){
  if(node.getClientRects().length)panelOffsets.set(node,node.scrollTop);
 }
}
function restorePanels(){
 for(const [node,top] of panelOffsets){
  if(!$(current).contains(node))continue;
  if(top)node.scrollTop=top;
  panelOffsets.delete(node);
 }
}
listen('deactivate',savePanels);
listen('activate',restorePanels);
const setupSteps=['gear','sockets','abilities'];
function showSection(id){
 if(id!==current)savePanels();
 current=id;
 for(const item of sections)$(item).hidden=item!==id&&!(item==='calculator'&&setupSteps.includes(id));
 $('calculator').classList.toggle('gear-step',id==='gear');
 $('calculator').classList.toggle('socket-step',id==='sockets');
 $('calculator').classList.toggle('ability-step',id==='abilities');
 if(id==='profession'){
   manual.value=window.HansTalents.job();
   for(const btn of routes.children)btn.setAttribute('aria-pressed',String(btn.dataset.job===manual.value));
 }
 const inCalc=id!=='library'&&id!=='methods';
 $('calc-steps').hidden=!inCalc;
 for(const link of document.querySelectorAll('.skill-sections a')){
   if(link.id==='calc-tab'?inCalc:link.hash==='#'+id)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
 if(id==='talents')window.HansTalents?.activate();
 if(id==='calculator'||setupSteps.includes(id)){
   window.HansCalc.refresh(true);
   if(id==='sockets')outfit?.openCards?.();
 }
 if(id==='library'&&!$('list').childElementCount)render(false);
 restorePanels();
}
function leave(){
 refreshSheet=null;statsForms.splice(2);
 if(location.hash.startsWith('#skill-')){
   history.replaceState(null,'',current==='talents'?window.HansTalents.link():'#'+current);
   window.HansApp?.remember();
 }
 if($('sheet').open)$('sheet').close();
}
$('close').onclick=leave;
$('sheet').oncancel=event=>{event.preventDefault();leave()};
// The three tab hashes also name sections. Avoid native anchor scrolling
// while retaining the normal history, progress and app navigation handlers.
const mainTabs=[...document.querySelectorAll('.skill-sections > a')];
for(const tab of mainTabs)tab.addEventListener('click',event=>{
 if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
 event.preventDefault();
 if(location.hash===tab.hash)return;
 const oldURL=location.href;
 history.pushState(null,'',tab.hash);
 window.dispatchEvent(new HashChangeEvent('hashchange',{oldURL,newURL:location.href}));
});
function route({restoring=false}={}){
 if(location.hash==='#job-changes'){
   const dest=new URL('./updates.html#balance',location.href);
   location.replace(window.HansApp?.address(dest)||dest.href);return;
 }
 const id=location.hash.startsWith('#skill-')?location.hash.slice(7).split('?')[0]:'';
 if(id&&byID.has(id)){
   // A shared skill link can open before any background section has rendered.
   if(current==='library'&&$('library').hidden)showSection('library');
   openSkill(byID.get(id),restoring?window.HansApp?.saved?.('skills')?.sheet:null);
   return;
 }
 if($('sheet').open)leave();
 const part=location.hash.slice(1).split('?')[0];
 showSection(sections.includes(part)?part:'library');
 if(part&&!restoring&&!mainTabs.some(tab=>tab.hash==='#'+part)){
   $(setupSteps.includes(current)?'calculator':current).scrollIntoView({block:'start',behavior:'instant'});
 }
}
function snapshot(){
 const tal=document.querySelector('.tal-box');
 return {section:current,stats:{...values},otherAttack:{...otherAttack},attrs:attrs?.snapshot(),
   actual:Object.fromEntries(actualByJob),advanced:advancedStats.open,help:document.querySelector('.tal-help').open,
   talentTop:panelOffsets.get(tal)??tal.scrollTop,
   library:{query:$('query').value.slice(0,100),page,job:$('job').value,type:$('type').value,sort:$('sort').value,
     model:$('model').checked,casting:$('casting').checked,lineage:$('lineage').checked,'hit-growth':$('hit-growth').checked},
   sheet:$('sheet').open&&active?{id:active.id,params:{...lastParams},hits:{...hitOptions}}:null};
}
function resume(data){
 restoreActual(data.actual);
 // Applying six-stat mode swaps the two attack baselines. Restore both
 // baselines afterwards so output never includes those contributions twice.
 if(data.attrs)attrs?.restore(data.attrs);
 Object.assign(values,restoreStats(data.stats,{...model.defaults,bow:false}));
 otherAttack=restoreStats(data.otherAttack,{atk:0,matk:0});
 advancedStats.open=data.advanced===true;
 document.querySelector('.tal-help').open=data.help===true;
 if(Number.isFinite(data.talentTop)&&data.talentTop>0)panelOffsets.set(document.querySelector('.tal-box'),data.talentTop);
 for(const update of statsForms)update();
 const library=data.library;
 if(!library)return;
 for(const id of ['job','type','sort']){
   const select=$(id);
   if(Array.from(select.options).some(o=>o.value===library[id]))select.value=library[id];
 }
 for(const id of ['model','casting','lineage','hit-growth'])$(id).checked=library[id]===true;
 if(typeof library.query==='string')$('query').value=library.query.slice(0,100);
 if(Number.isSafeInteger(library.page)&&library.page>=0)page=library.page;
}
if(window.HansApp?.persist){
 window.HansApp.persist('skills',snapshot,resume);
 listen('ready',route);
}else route();
listen('hashchange',route);
}
if(typeof window!=='undefined'&&window.HansApp)window.HansApp.register('skills',mountSkills);
else mountSkills();
