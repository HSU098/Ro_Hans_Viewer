'use strict';
// One independent plan per job. A shared URL stores indexes into this version of the public tree.
function createPlanner(trees,jobs,version){
 const rules=(typeof module==='object'&&module.exports?require('./talent-rules.js'):createTalentRules)(trees,jobs);
 const empty=job=>({job,branch:0,budget:rules.cap(job),points:{}});
 function key(branch,node){return branch+':'+node.id}
 function change(plan,node,step){
   const {job,branch,budget,points}=plan,id=key(branch,node),value=(points[id]??0)+step;
   const after={...points,[id]:value};
   const error=rules.validate(job,after,budget);
   if(error)return {error};
   if(!value)delete after[id];
   return {plan:{...plan,points:after}};
 }
 function link(plan){
   const {job,branch,budget,points}=plan,items=[];
   trees[job].forEach((b,i)=>b.nodes.forEach((n,j)=>{
     const v=points[key(i,n)];
     if(v)items.push([i,j,v].join('.'));
   }));
   return '#talents?'+new URLSearchParams({v:version,job,branch,lv:budget,p:items.join('-')});
 }
 function parse(hash){
   const query=new URLSearchParams(hash.split('?')[1]);
   const job=query.get('job');
   if(!Object.hasOwn(trees,job)||!rules.cap(job))return {error:'無法辨識配點職業。'};
   if((query.has('v')||query.get('p'))&&query.get('v')!==version)return {error:'配點連結的遊戲版本不同，未套用舊版點數。'};
   const branch=Number(query.get('branch')||0),budget=Number(query.get('lv')||rules.cap(job));
   if(!Number.isInteger(branch)||!trees[job][branch]||budget<1||!Number.isInteger(budget))return {error:'請檢查分支與職業等級。'};
   const points={},raw=query.get('p');
   if(raw&&raw.length>1000)return {error:'配點連結過長。'};
   for(const item of raw?raw.split('-'):[]){
     if(!/^\d+\.\d+\.\d+$/.test(item))return {error:'配點連結格式錯誤。'};
     const [i,j,v]=item.split('.').map(Number),n=trees[job][i]?.nodes[j];
     if(!n||v<1||Object.hasOwn(points,key(i,n)))return {error:'配點連結包含無效節點。'};
     points[key(i,n)]=v;
   }
   const error=rules.validate(job,points,budget);
   return error?{error}:{plan:{job,branch,budget,points}};
 }
 return {rules,empty,key,change,link,parse};
}
if(typeof module==='object'&&module.exports)module.exports=createPlanner;
if(typeof document!=='undefined')window.HansTalents=(()=>{
 const by=id=>document.getElementById(id),el=name=>by('tal-'+name);
 const {jobs,skills,version}=JSON.parse(by('skill-data').textContent);
 const trees=JSON.parse(by('talent-data').textContent);
 const {rules,empty,key,change,link,parse}=createPlanner(trees,jobs,version);
 const labels=new Map(skills.map(s=>[s.id,s.name]));
 const plans=new Map(),undo=new Map(),buttons=new Map();
 const branchOf=()=>trees[plan.job][plan.branch];
 const currentJob=()=>jobs.find(j=>j.id===plan.job);
 const historyOf=()=>undo.get(plan.job);
 const msg=text=>{el('message').textContent=text;el('url').hidden=true};
 let plan=empty(jobs[0].id),selected,boardBuilt=false;
 const make=(tag,txt,cls)=>{
   const element=document.createElement(tag);
   if(txt!=null)element.textContent=txt;
   if(cls)element.className=cls;
   return element;
 };
 for(const stage of [1,2,3]){
   const group=make('optgroup');group.label=['','基礎與擴充','二轉','三轉'][stage];
   for(const j of jobs.filter(j=>j.stage===stage))group.append(new Option([j.name,...j.aliases].join('／'),j.id));
   el('job').append(group);
 }
 function amount(n,i=plan.branch){return plan.points[key(i,n)]||0}
 function problem(n){return rules.check(plan.job,plan.branch,n.id,plan.points,plan.budget)}
 function sync(){
   plans.set(plan.job,plan);
   try{history.replaceState(null,'',link(plan))}catch{}
 }
 function switchTo(next){
   plan=next;
   if(!undo.has(plan.job))undo.set(plan.job,[]);
   el('job').value=plan.job;
   el('budget').replaceChildren(...Array.from({length:rules.cap(plan.job)},(_,i)=>new Option(String(i+1),String(i+1))));
   selected=branchOf().nodes.find(n=>amount(n))||branchOf().nodes.find(n=>n.row===0)||branchOf().nodes[0];
   el('guide').textContent=(currentJob().stage>=2?'本轉只能專精一棵樹。':trees[plan.job].length>1?'此職業可跨樹配點。':'')+'選節點後按 ＋1 或點滿。左側數字為前排點數門檻，連線代表前置條件。';
   buildBoard();render();
 }
 function assign(next){
   historyOf().push(plan);
   if(historyOf().length>120)historyOf().shift();
   plan=next;sync();render();
 }
 function render(){
   const spent=rules.total(plan.points),left=plan.budget-spent;
   el('left').textContent='剩餘 '+left+' 點 · 已用 '+spent+' / '+plan.budget;
   el('spent').max=plan.budget;el('spent').value=spent;
   el('budget').value=String(plan.budget);
   el('undo').disabled=!historyOf().length;
   el('clear').disabled=spent===0;
   msg('');
   const branch=branchOf();
   el('branches').replaceChildren(...trees[plan.job].map((b,i)=>{
     const value=b.nodes.reduce((sum,n)=>sum+amount(n,i),0);
     const button=make('button',b.name);button.append(make('span',value+' 點'));
     button.setAttribute('aria-pressed',String(i===plan.branch));
     button.onclick=()=>{switchTo({...plan,branch:i});sync()};
     return button;
   }));
   for(const n of branch.nodes){
     const button=buttons.get(n.id),v=amount(n);
     button.dataset.state=v===n.max?'full':v?'spent':problem(n)?'locked':'available';
     button.setAttribute('aria-pressed',String(selected===n));
     button.lastChild.textContent=v+' / '+n.max;
     button.title=n.name+' · '+(v===n.max?'已滿':problem(n)||'可配點');
   }
   const n=selected,count=amount(n),info=el('info');
   const head=make('div',null,'tal-heading');
   head.append(make('strong',n.name),make('b',count+' / '+n.max));
   const path=n.path&&branch.paths?.[n.path];
   const title=[branch.name,'第 '+(n.row+1)+' 排',path?'路線「'+path+'」':''].filter(Boolean).join(' · ');
   const effect=n.desc||(n.learn?'解鎖「'+(labels.get(n.skill)||n.name)+'」':'效果待確認');
   let detail=effect;
   if(count&&(n.dmg||n.cd)){
     const bonus=k=>Math.round(n[k]*count*10000)/100+'%';
     detail+='（本節點累計'+(n.dmg?'傷害 +'+bonus('dmg'):'冷卻速度 +'+bonus('cd'))+'）';
   }
   info.replaceChildren(make('small',title),head,make('p',detail));
   if(n.req.length)info.append(make('small','需點滿 '+n.req.map(id=>branch.nodes.find(p=>p.id===id)?.name??'待確認').join('、')));
   el('skill').hidden=!labels.has(n.skill);
   if(!el('skill').hidden){el('skill').href='#skill-'+n.skill;el('skill').textContent='查看'+labels.get(n.skill)+'與試算 →'}
   const stop=problem(n),remove=count?change(plan,n,-1).error:'';
   el('minus').disabled=!count||!!remove;
   el('add').disabled=!!stop;
   el('max').disabled=!!stop||n.max-count>left;
   el('reason').textContent=remove?'無法退點 · '+remove:count===n.max?'已點滿':stop||'可再投入 '+Math.min(left,n.max-count)+' 點';
   draw();
 }
 function buildBoard(){
   const board=el('board'),nodes=branchOf().nodes;
   board.replaceChildren();buttons.clear();
   const cols=Math.max(...nodes.map(n=>n.col))+1;
   board.style.setProperty('--tal-cols',String(cols));
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('aria-hidden','true');board.append(svg);
   for(let row=0;row<=Math.max(...nodes.map(n=>n.row));row++){
     const need=rules.gate(plan.job,plan.branch,row);
     const rowLabel=make('span',String(need),'tal-gate');rowLabel.title='第 '+(row+1)+' 排 · 前排需 '+need+' 點';
     rowLabel.style.gridArea=(row+1)+' / 1';board.append(rowLabel);
   }
   for(const n of nodes){
     const button=make('button',null,'tal-node');
     button.append(make('span',n.name),make('b'));
     button.style.gridArea=(n.row+1)+' / '+(n.col+2);
     button.dataset.learn=n.learn?'1':'0';
     button.onclick=()=>{selected=n;render()};
     buttons.set(n.id,button);board.append(button);
   }
   boardBuilt=true;
 }
 function draw(){
   const board=el('board');if(!boardBuilt||!board.clientWidth)return;
   const svg=board.firstChild;svg.replaceChildren();
   const mid=n=>n.offsetLeft+n.offsetWidth/2;
   for(const n of branchOf().nodes)for(const id of n.req){
     const a=buttons.get(id),b=buttons.get(n.id);
     if(!a||!b)continue;
     const path=document.createElementNS('http://www.w3.org/2000/svg','path');
     const y1=a.offsetTop+a.offsetHeight,y2=b.offsetTop;
     const m=a.offsetTop===b.offsetTop?y1+8:(y1+y2)/2;
     path.setAttribute('d','M'+mid(a)+' '+y1+' V'+m+' H'+mid(b)+' V'+(a.offsetTop===b.offsetTop?b.offsetTop+b.offsetHeight:y2));
     if(a.dataset.state==='full')path.classList.add('open');
     svg.append(path);
   }
 }
 if(typeof ResizeObserver==='function')new ResizeObserver(draw).observe(el('board'));
 else window.addEventListener('resize',draw);
 el('job').onchange=()=>{switchTo(plans.get(el('job').value)||empty(el('job').value));sync()};
 el('budget').onchange=()=>{
   const budget=Number(el('budget').value);
   if(budget<rules.total(plan.points)){
     el('budget').value=String(plan.budget);msg('已配點數超過該等級上限。請先退點或重置本職業。');return;
   }
   assign({...plan,budget});
 };
 function spend(step){
   const result=change(plan,selected,step);
   if(result.error){el('reason').textContent=result.error;return}
   assign(result.plan);
 }
 el('add').onclick=()=>spend(1);
 el('minus').onclick=()=>spend(-1);
 el('max').onclick=()=>spend(selected.max-amount(selected));
 el('clear').onclick=()=>assign({...plan,points:{}});
 el('undo').onclick=()=>{
   const previous=historyOf().pop();
   if(previous){if(previous.branch===plan.branch){plan=previous;render()}else switchTo(previous);sync()}
 };
 el('share').onclick=async()=>{
   const url=new URL(link(plan),location.href);
   const text=location.protocol==='file:'?url.hash:url.href;
   try{await navigator.clipboard.writeText(text);msg('已複製目前職業的配點'+(location.protocol==='file:'?'代碼':'連結'))}
   catch{msg('請手動複製配點連結。');el('url').hidden=false;el('url').value=text;el('url').select()}
 };
 function activate(){
   if(location.hash.startsWith('#talents?')){
     const loaded=parse(location.hash);
     if(loaded.plan){switchTo(loaded.plan);plans.set(plan.job,plan)}
     else{switchTo(plan);msg(loaded.error)}
   }else switchTo(plan);
 }
 function skillSummary(id){
   return trees[plan.job].flatMap((branch,i)=>branch.nodes.filter(n=>n.skill===id&&amount(n,i)>0).map(n=>{
     const v=amount(n,i);
     const extra=n.dmg||n.cd?'（'+(n.dmg?'傷害':'冷卻速度')+' +'+Math.round((n.dmg||n.cd)*v*10000)/100+'%）':'';
     return n.name+' '+v+' 點'+extra;
   })).join('、');
 }
 return {activate,job:()=>plan.job,link:()=>link(plan),skillSummary};
})();
