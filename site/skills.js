'use strict';
(function(){
const pending='待確認';
const kinds={single:'單體',multi:'多目標',aoe:'範圍',projectile:'投射物',orbit:'環繞',buff:'增益',zone:'持續區域',control:'控制'};
const element={wind:'風',earth:'地',fire:'火',water:'水',ghost:'念',neutral:'無',holy:'聖'};
const quality=['普通','優良','稀有','史詩'];
const cards=[[20,25,30,40],[6,7.5,9,12]];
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
function rowNames(j){return [j.name,...j.aliases].join('／')}
const normalize=v=>v.normalize('NFKC').toLowerCase().replace(/[\s・·●]/gu,'');
function find(data,{q='',job='',type='',model=false,casting=false,lineage=false,sort='job'}={}){
 const chain=eligibleJobs(data.jobs,job,lineage);
 const terms=q.trim().split(/\s+/).map(normalize).filter(Boolean);
 const order=new Map(data.jobs.map((j,i)=>[j.id,i]));
 const list=data.skills.filter(s=>{
  if(job&&!canUse(s,job,chain)||type&&s.type!==type||model&&(!s.model||job==='super_novice')||casting&&!s.cast)return false;
  if(!terms.length)return true;
  const hay=normalize([s.name,s.id,s.job,rowNames(data.jobs[order.get(s.job)]),kinds[s.type],s.stat,s.element&&element[s.element]+'屬性',s.note].join(' '));
  return terms.every(t=>hay.includes(t));
 });
 return list.sort((a,b)=>sort==='cd'||sort==='cast'?a[sort]-b[sort]:sort==='name'?a.name.localeCompare(b.name,'zh-Hant'):order.get(a.job)-order.get(b.job));
}
// Compare one ordinary upgrade card in a steady cycle. No early kills, additional procs or changes to target count.
function simulate(s,{bonus=0,haste=0,castHaste=0,dex=0,shots=1,aspect=0,rarity=0}={}){
 if(![bonus,haste,castHaste,dex,shots].every(Number.isFinite)||bonus<=-100||dex<0||!Number.isSafeInteger(shots)||shots<1||shots>=Number.MAX_SAFE_INTEGER||![0,1].includes(aspect)||![0,1,2,3].includes(rarity))return null;
 const cast=s.cast*Math.max(0,1-dex/(s.castKind==='area'?150:100))/(1+Math.max(0,castHaste)/100);
 const cd=h=>s.cd/(1+Math.max(0,h)/100);
 const before=cd(haste);
 if(!s.model)return {cast,before,gain:null};
 const added=cards[aspect][rarity];
 const after=cd(haste+(aspect===1?added:0));
 const magnitude=aspect===0?1+added/(100+bonus):1;
 const countFactor=s.rankStep?(shots+1)/shots:1;
 const frequency=(before+cast)/(after+cast);
 const gain=100*(magnitude*countFactor*frequency-1);
 if(!Number.isFinite(gain))return null;
 return {cast,before,after,gain,magnitude,countFactor,frequency};
}
if(typeof module!=='undefined')module.exports={find,simulate,eligibleJobs};
if(typeof document==='undefined')return;
const $=id=>document.getElementById(id);
const data=JSON.parse($('skill-data').textContent);
const jobs=new Map(data.jobs.map(j=>[j.id,j]));
const byID=new Map(data.skills.map(s=>[s.id,s]));
const e=(tag,text,cl='')=>{
 const node=document.createElement(tag);
 if(text!=null)node.textContent=text;
 if(cl)node.className=cl;
 return node;
};
const option=(name,value)=>new Option(name,value);
const message=s=>s.support?'輔助／控制':s.value!=null?num(s.value):pending;
const sectionNames=['','基礎與擴充','二轉','三轉'];
$('version').textContent='HANS V'+data.version+'　·　'+data.verified+' 核對';
const modelCount=data.skills.filter(s=>s.model).length;
$('coverage').textContent=data.verified+' 核對。依技能 ID 統計 '+byID.size+' 招，含 '+data.skills.filter(s=>s.cast).length+' 招有詠唱設定，'+modelCount+' 招提供一般強化牌情境試算。每招的適用條件請看技能詳情。';
for(let i=1;i<4;i++){
 const group=e('optgroup');group.label=sectionNames[i];
 for(const j of data.jobs.filter(j=>j.stage===i))group.append(option(rowNames(j),j.id));
 $('job').append(group);
}
for(const [k,v] of Object.entries(kinds))$('type').append(option(v,k));
let page=0,active=null,context=null,computed=null;
const size=18;
function render(reset=true){
 if(reset)page=0;
 const job=$('job').value,j=jobs.get(job);
 $('lineage').disabled=!j?.parent;
 const list=find(data,{q:$('query').value,job,type:$('type').value,model:$('model').checked,casting:$('casting').checked,lineage:j?.parent&&$('lineage').checked,sort:$('sort').value});
 const pages=Math.ceil(list.length/size);
 $('scope').hidden=!j;
 if(j){
  $('scope').textContent=rowNames(j)+'　·　職業基礎倍率　一般 ×'+num(j.normal)+'　遠征副本 ×'+num(j.raid)+(j.parent?'　·　前置職業 '+jobs.get(j.parent).name:'')+(j.id==='super_novice'?'　·　含六個基礎職業共用的 48 招與 2 招專屬技能。特殊強化另計。':'')+'　·　天賦技能需要解鎖。';
 }
 $('count').textContent='找到 '+list.length+' 個技能';
 $('list').replaceChildren();
 if(!list.length)$('list').append(e('p','找不到符合條件的技能。可放寬篩選，或改用職業、舊譯名或技能 ID。','callout'));
 const cell=(v,caption,cl='')=>{const span=e('span');span.append(e('b',v,cl),e('small',caption));return span};
 for(const s of list.slice(page*size,(page+1)*size)){
  const b=e('button',null,'skill');
  const main=e('span'); main.append(e('strong',s.name),e('small',jobs.get(s.job).name+(job==='super_novice'?' · 特殊規則':s.rankStep?' · 升階加發':s.model?' · 可試算':'')));
  const kind=e('span');kind.append(e('span',kinds[s.type],'kind'),e('small',[(s.stat||''),(s.element?element[s.element]+'屬性':'')].filter(Boolean).join(' · ')));
  b.append(main,kind,cell(message(s),s.support?'效果見詳情':(s.unit||'基值')+(s.unit?'基值':''),'num'),cell(sec(s.cd),'基礎冷卻'),cell(sec(s.cast),'基礎詠唱'),e('span','›','gold'));
  b.onclick=()=>{location.hash='skill-'+s.id};
  $('list').append(b);
 }
 $('page').textContent=pages?(page+1)+' / '+pages:'0 / 0';
 $('prev').disabled=!page;$('next').disabled=page+1>=pages;
}
$('query').oninput=()=>render();
for(const k of ['job','type','sort','model','casting','lineage'])$(k).onchange=()=>render();
$('clear').onclick=()=>{
 for(const key of ['query','job','type'])$(key).value='';
 for(const key of ['model','casting','lineage'])$(key).checked=false;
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
function openSkill(s){
 const box=$('details');box.replaceChildren();active=s;computed=null;
 const j=jobs.get(s.job),chosen=jobs.get(current==='talents'?window.HansTalents.job():$('job').value);
 context=chosen&&canUse(s,chosen.id,eligibleJobs(data.jobs,chosen.id,true))?chosen:j;
 const c=context,enabled=s.model&&c.id!=='super_novice';
 $('owner').textContent=j.name+'　·　'+kinds[s.type];
 const title=e('h2',s.name);title.id='skill-title';
 box.append(title,e('div',[s.id,s.stat,s.element?element[s.element]+'屬性':'',s.area?'範圍標籤':''].filter(Boolean).join('　·　'),'mini'));
 const stats=e('div',null,'stats');
 for(const [name,v] of [[s.support?'技能性質':(s.unit||'傷害')+'基值',message(s)],['基礎冷卻',sec(s.cd)],['基礎詠唱',sec(s.cast)]]){
  const cell=e('div',name);cell.append(e('b',v));stats.append(cell);
 }
 box.append(stats);
 if(current==='talents'){
  const summary=window.HansTalents.skillSummary(s.id);
  if(summary)box.append(e('p','本次試配　'+summary+'。下方試算尚未自動計入天賦加成。','callout'));
 }
 if(s.note)box.append(e('p',s.note));
 if(s.value>0){
  const formula=s.base!=null&&s.scale!==1?'初始值 '+num(s.base,6)+' × 冷卻補償 '+num(s.scale,6)+' ≈ '+num(s.value,6)+'。':'初始名義基值 '+num(s.value,6)+'。';
  box.append(e('div',formula+'尚未套用攻擊力、職業、目標與其他修正，最終扣血待確認。','callout'));
 }
 const factors=c.factors[s.id]||[1,1,1];
 const info=e('details');info.className='factor';info.open=true;info.append(e('summary',c.name+'的職業與技能倍率'));
 info.append(e('p','一般模式　職業 ×'+num(c.normal)+'，此招 ×'+num(factors[0])+'。遠征副本　職業 ×'+num(c.raid)+'，此招 ×'+num(factors[1])+'。'));
 if(factors[2]!==1)info.append(e('p','對頭目與菁英的此招額外倍率 ×'+num(factors[2])+'。'));
 const line=eligibleJobs(data.jobs,c.id,true);
 if(line.has('archer'))info.append(e('p','弓箭手職業線的直接命中另有 ×0.85 修正。'));
 if(s.area&&['swordsman','thief','merchant'].some(k=>line.has(k)))info.append(e('p','此職業線帶範圍標籤的直接傷害命中頭目時另有 ×1.4 修正。'));
 if(c.id==='super_novice')info.append(e('p','六系共用一轉技能有特殊規則，若抽到一般傷害強化，該項增加 25%。等效等級與跨系加成另算。'));
 info.append(e('p','這裡只列公開的靜態係數。其他被動、職業分支、動態平衡和伺服器修正另計。增益及特殊觸發的個別適用性待確認。'));
 box.append(info);
 box.append(e('h3',enabled?'選一張強化牌':'冷卻與詠唱試算'));
 const fields=e('div',null,'fields');box.append(fields);
 let aspect,rarity,bonus,shots;
 if(enabled){
  aspect=choice(fields,'強化項目',['傷害','急速']);
  rarity=choice(fields,'強化牌品質',quality);
  bonus=input(fields,'已有同池傷害 %',0,-99.999);
  if(s.rankStep)shots=input(fields,'現有每目標發數',s.id==='soul_strike'?3:1,1,'1');
 }
 const haste=input(fields,'總急速 %',0,-1000);
 const dex=s.cast?input(fields,'DEX',0,0):null;
 const castHaste=s.cast?input(fields,'詠唱加速 %',0,-1000):null;
 const result=e('div',null,'result');result.setAttribute('aria-live','polite');box.append(result);
 const explain=enabled?'以初始條件示範，可依面板修改。假設招式持續施放、同一目標存活且全段命中，只比較本招直接傷害。未計入額外觸發、變身、毒傷、溢傷與擊殺。選牌一次以 1 次投入計，實際花費可改。':'這招涉及特殊條件或非一般直接輸出。升級效益待確認，可另行填入已知的相對增幅。';
 box.append(e('p',explain));
 if(s.rankStep)box.append(e('p','每次一般升階多 1 發。已含額外發數時請修改「現有每目標發數」。若有技能轉換或連動，請依實際配置另計。'));
 function update(){
  const a=Number(aspect?.value||0),r=Number(rarity?.value||0);
  if(rarity)Array.from(rarity.options).forEach((el,i)=>el.textContent=quality[i]+' +'+cards[a][i]+'%');
  const valid=Array.from(fields.querySelectorAll('input')).every(el=>el.validity.valid);
  computed=valid?simulate(enabled?s:{...s,model:false},{aspect:a,rarity:r,bonus:bonus?.valueAsNumber??0,haste:haste.valueAsNumber,castHaste:castHaste?.valueAsNumber??0,dex:dex?.valueAsNumber??0,shots:shots?.valueAsNumber??1}):null;
  for(const slot of ['slot-a','slot-b'])$(slot).disabled=!computed;
  for(const letter of ['A','B']){
   const tag=computed?.gain!=null?'　+'+num(computed.gain,2)+'%':'';
   $('slot-'+letter.toLowerCase()).textContent='帶入 '+letter+tag;
  }
  if(!computed){result.textContent='請檢查輸入。發數須為正整數，DEX 不可為負，數值不可空白。';return}
  const v=computed;
  result.replaceChildren();
  if(v.gain!=null){
   result.append(e('strong','這招的理想持續輸出 +'+num(v.gain,2)+'%'));
   result.append(e('div','每段 ×'+num(v.magnitude)+'　發數 ×'+num(v.countFactor)+'　頻率 ×'+num(v.frequency)));
   result.append(e('div','冷卻 '+num(v.before)+' → '+sec(v.after)+'　詠唱 '+sec(v.cast)));
   result.append(e('div','理想週期 '+num(v.before+v.cast)+' → '+sec(v.after+v.cast)));
  }else result.append(e('div','標準冷卻 '+sec(v.before)+'　詠唱 '+sec(v.cast)+'。實際觸發間隔待確認。'));
 }
 fields.oninput=update;fields.onchange=update;update();
 if(!$('sheet').open)$('sheet').showModal();
 $('sheet').scrollTop=0;
}
const sections=['calculator','talents','library','methods'];
let current='calculator';
function showSection(id){
 current=id;
 for(const item of sections)$(item).hidden=item!==id;
 for(const link of document.querySelectorAll('.skill-sections a')){
   if(link.hash==='#'+id)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
 }
 if(id==='talents')window.HansTalents?.activate();
}
function leave(){
 if(location.hash.startsWith('#skill-'))history.replaceState(null,'',current==='talents'?window.HansTalents.link():'#'+current);
 if($('sheet').open)$('sheet').close();
}
for(const letter of ['A','B'])$('slot-'+letter.toLowerCase()).onclick=()=>{
 if(!active||!computed)return;
 const from=active.job!==context.id?'（'+jobs.get(active.job).name+'）':'';
 const payload={name:active.name+from,job:context.name,slot:letter,mult:active.value,gainPct:computed.gain,cost:computed.gain==null?null:1,cd:computed.gain==null?null:computed.before+computed.cast};
 leave();showSection('calculator');history.replaceState(null,'','#calculator');window.HansCalc.selectSkill(payload);
};
$('close').onclick=leave;
$('sheet').oncancel=event=>{event.preventDefault();leave()};
function route(){
 const id=location.hash.startsWith('#skill-')?location.hash.slice(7):'';
 if(id&&byID.has(id)){openSkill(byID.get(id));return}
 if($('sheet').open)$('sheet').close();
 const part=location.hash.slice(1).split('?')[0];
 showSection(sections.includes(part)?part:'calculator');
 if(part&&window.scrollY>document.querySelector('.skill-sections').offsetTop)$(current).scrollIntoView({block:'start'});
}
render();route();window.addEventListener('hashchange',route);
})();
