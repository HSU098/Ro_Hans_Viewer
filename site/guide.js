'use strict';
const HansGuide=(()=>{
 const searchRules=typeof module==='object'&&module.exports?require('./search.js'):HansSearch;
 const mainPages=['atlas','sets','skills','myths','updates'];
 const titles={atlas:'冒險圖鑑',boss:'王卡清單',sets:'卡片套裝',skills:'職業技能',equipment:'裝備清單',myths:'迷思專區',updates:'版本記錄'};
 const routes={stage:['關卡','atlas.html#stages/'],monster:['怪物與 BOSS','atlas.html#monsters/'],card:['卡片','atlas.html#cards/'],
   gear:['裝備','equipment.html#equipment/'],set:['套裝','sets.html#sets/'],skill:['技能','skills.html#skill-'],
   job:['職業','skills.html#talents'],talent:['天賦','skills.html#talents'],
   myth:['迷思','myths.html#myths/'],news:['版本','updates.html#news/']};
 const key='hans-guide-v1:'+(typeof location==='object'&&location.href?new URL('./',location.href).pathname:'/');
 const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const safeId=id=>typeof id==='number'&&Number.isInteger(id)||typeof id==='string'&&/^[\w.-]{1,75}$/.test(id);
 function clean(raw){
   const rows=(x,n,check)=>Array.isArray(x)?x.filter(check).slice(0,n):[];
   const known=x=>record(x)&&safeId(x.id)&&typeof x.name==='string';
   const nav=rows(raw?.nav,5,v=>Object.hasOwn(titles,v));
   const costs=Object.fromEntries(Object.entries(record(raw?.costs)?raw.costs:{}).filter(([k,n])=>k.length<150&&Number.isFinite(n)&&n>0).slice(0,2000));
   return {costs,hand:raw?.hand===true,home:Object.hasOwn(titles,raw?.home)?raw.home:'last',
     favJob:typeof raw?.favJob==='string'&&safeId(raw.favJob)?raw.favJob:'',
     reviewed:typeof raw?.reviewed==='string'&&/^[0-9a-f]{20}$/.test(raw.reviewed)?raw.reviewed:'',
     plans:rows(raw?.plans,32,p=>record(p)&&typeof p.label==='string'&&record(p.values)&&record(p.build?.calculator?.outfit)&&
     Array.isArray(p.build.calculator.outfit.gear)&&p.build.calculator.outfit.gear.every(record)&&
     Array.isArray(p.build.calculator.outfit.cards?.picks)&&p.build.calculator.outfit.cards.picks.every(record)&&
     record(p.build.talents?.entries)&&Object.values(p.build.talents.entries).every(x=>record(x?.points))),
     compare:rows(raw?.compare,4,p=>known(p)&&Number.isSafeInteger(p.id)&&typeof p.grade==='string'),
     history:rows(raw?.history,30,p=>known(p)&&Object.hasOwn(routes,p.type)),
     stock:rows(raw?.stock,3000,p=>known(p)&&['gear','card'].includes(p.type)&&Number.isSafeInteger(p.id)&&typeof p.grade==='string'),
     nav:nav.length?[...new Set(nav)]:[...mainPages],bottom:raw?.bottom===true,swipe:raw?.swipe===true};
 }
 let raw;
 try{raw=JSON.parse(localStorage.getItem(key))}catch{}
 const state=clean(raw);
 let env,dialog,pane,dock,queued,sheetDialog,closeCurrent,index,world,section,tabRow,entry;
 function save(){
   try{localStorage.setItem(key,JSON.stringify(state));return true}
   catch{if(entry)entry.title='儲存空間不足，本次修改可能無法保留';return false}
 }
 function el(parent,tag,text,cls){
   const n=document.createElement(tag);
   if(cls)n.className=cls;if(text!=null)n.textContent=text;parent.append(n);return n;
 }
 function btn(parent,title,action){
   const b=el(parent,'button',title);b.type='button';b.onclick=action;return b;
 }
 function select(parent,label,pairs){
   const s=el(parent,'select');s.setAttribute('aria-label',label);
   for(const [k,v] of pairs)s.append(new Option(v,k));
   return s;
 }
 function toggle(parent,label,on,action){
   const box=el(parent,'label'),field=el(box,'input');
   field.type='checkbox';field.checked=on;field.onchange=()=>action(field.checked,field);box.append(' '+label);
   return field;
 }
 function anchor(parent,title,href){
   const a=el(parent,'a',title);a.href='./'+href;
   a.dataset.guideLink='1';
   a.onclick=event=>{
     if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
     event.preventDefault();
     if(dialog?.open)dialog.close();
     env.navigate(href);
   };
   return a;
 }
 function itemLink(p,x,label=x.name){
   if(!['job','talent'].includes(x.type))return anchor(p,label,routes[x.type][1]+encodeURIComponent(x.id));
   const link=anchor(p,label,'skills.html#talents');
   link.onclick=async e=>{
     e.preventDefault();dialog.close();
     if(!await env.navigate('skills.html#talents'))return;
     const [job,branch,node]=x.id.split('.');
     window.HansTalents.locate(job,Number(branch),node);
     recent(x.type,x);
   };
   return link;
 }
 const has=(type,id)=>state.stock.find(p=>p.type===type&&p.id===id);
 const grade=id=>has('card',id)?.grade;
 function recent(type,x){
   const {name,id}=x;if(!safeId(id)||!name)return;
   state.history=state.history.filter(p=>p.type!==type||p.id!==id);
   state.history.unshift({type,name,id});state.history.length=Math.min(state.history.length,30);save();
 }
 function transfer(p,label,read){
   const a=anchor(p,label,'skills.html#calculator');
   a.onclick=async e=>{
     e.preventDefault();
     if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0){e.preventDefault();return}
     const value=read();
     if(!value){e.preventDefault();return}
     queued=value;
     if(dialog?.open)dialog.close();
     await env.navigate('skills.html#calculator');
     if(queued===value)queued=null;
   };return a;
 }
 function take(){const v=queued;queued=null;return v}
 function forge(after,read){
   const a=transfer(after.parentNode,'帶入 B 到技能試算',read);a.className='hg-send';after.after(a);
 }
 function bundle(parent,set,active,app){
   recent('set',set);
   const box=el(parent,'div',null,'hg hg-tools');parent.querySelector('h2').after(box);
   const progress=app.check(set,new Set(state.stock.filter(p=>p.type==='card').map(p=>p.id)));
   const missing=set.cards.filter(id=>!has('card',id));
   el(box,'strong','已擁有 '+progress.count+' '+progress.unit+' · '+progress.tiers.map(t=>t.status).join(' / '));
   const bar=el(box,'div',null,'hg-row');
   transfer(bar,'帶入已勾選',()=>{
     if(!active.size){info.open=true;info.querySelector('summary').textContent='請先勾選下方成員，或帶入全組';return}
     return {name:set.name,cards:[...active].map(id=>({id,grade:grade(id)}))};
   });
   transfer(bar,'試配全部成員',()=>({name:set.name,cards:set.cards.map(id=>({id,grade:grade(id)}))}));
   const info=el(box,'details');el(info,'summary','未登記成員與來源 · '+missing.length);
   for(const id of missing){const x=app.members.get(id);itemLink(info,{...x,type:'card'},x.name+' · '+(x.source||'待確認'))}
 }
 function item(parent,type,x,read){
   const {id,name}=x,isCard=type==='card';
   recent(type,x);
   const tools=el(parent,'div',null,'hg hg-tools');parent.querySelector('h2')?.parentElement?.closest('.identity')?.after(tools);
   if(tools===parent.lastElementChild)parent.querySelector('h2')?.after(tools);
   const bar=el(tools,'div',null,'hg-row');
   const status=el(tools,'small');status.setAttribute('role','status');
   const snapshot=()=>({id,type,name,grade:read?.().grade||''});
   transfer(bar,'帶入試算',()=>isCard?{name,cards:[snapshot()]}:{id,name});
   const owned=btn(bar,'',()=>{
     const v=snapshot(),old=has(type,id);
     if(old?.grade===v.grade)state.stock.splice(state.stock.indexOf(old),1);
     else if(old)old.grade=v.grade;
     else state.stock.push(v);
     status.textContent=save()?(has(type,id)?'已登記，可在效益推薦篩選。':'已移除擁有標記。'):'暫時無法寫入本機。';
     update();
   });
   function update(){
     const old=has(type,id);
     owned.textContent=old?(isCard&&old.grade!==read().grade?'更新等級（現為'+old.grade+'）':'✓ 已擁有'+(old.grade?' · '+old.grade:'')):'＋ 我有這'+(isCard?'張卡':'件裝備');
     owned.setAttribute('aria-pressed',String(!!old));
   }
   update();
   parent.querySelector('#grade')?.addEventListener('change',update);
   if(!isCard)return;
   const compare=btn(bar,'加入比較',()=>{
     const v=read();
     const old=state.compare.findIndex(p=>p.id===id&&p.grade===v.grade);
     if(old<0&&state.compare.length>=4){status.textContent='最多四張，請先從比較清單移除一張。';return}
     if(old<0)state.compare.push({id,name,grade:v.grade});
     save();open('compare');
   });
   compare.title='最多四張，可以比較同卡不同等級';
   btn(bar,'比較清單',()=>open('compare'));
   const art=btn(bar,'放大原卡',async()=>{
     art.disabled=true;
     try{
       const data=await atlas(),picture=data.cards.find(p=>p.id===(id===94441?4441:id));
       if(!picture?.image||!window.HansPortraits?.supported())throw Error();
       const zoom=el(env.header,'dialog',null,'hg hg-dialog hg-zoom');
       zoom.setAttribute('aria-label',name+'原卡');
       const top=el(zoom,'div',null,'hg-row');el(top,'strong',name);btn(top,'關閉',()=>zoom.close());
       const holder=el(zoom,'div',null,'hg-art');
       zoom.onclose=()=>zoom.remove();zoom.showModal();
       window.HansPortraits.mount(holder,{path:'cards/'+picture.id+'.png',size:picture.image,card:true,alt:picture.name},300,400,false);
     }catch{status.textContent='原卡圖片待確認，或此裝置不支援。'}
     finally{art.disabled=false}
   });
 }
 function sheet(filters,close){
   if(!env||!window.matchMedia('(max-width: 720px)').matches||sheetDialog)return false;
   const marker=document.createComment('篩選位置');
   filters.before(marker);
   const d=sheetDialog=el(env.header,'dialog',null,'hg hg-dialog hg-sheet card-catalog');
   d.setAttribute('aria-label','篩選卡片');
   const bar=el(d,'div',null,'hg-row');
   el(bar,'strong','篩選卡片');btn(bar,'完成',closeSheet);
   d.append(filters);
   closeCurrent=()=>{
     if(sheetDialog!==d)return;
     marker.replaceWith(filters);sheetDialog=closeCurrent=null;d.remove();close();window.HansApp?.remember();
   };
   d.onclose=closeCurrent;
   d.onclick=e=>{if(e.target===d&&e.clientY<d.getBoundingClientRect().top)d.close()};
   d.showModal();return true;
 }
 function closeSheet(){
   if(!sheetDialog)return false;
   sheetDialog.close();closeCurrent?.();return true;
 }
 const atlas=async()=>world??=await env.readData('atlas','atlas-data');
 function buildIndex(w,e,s,u,t,history){
   const result=[],changes=new Map();
   for(const ev of history.events)for(const row of ev.entries)for(const id of row.ids)if(!changes.has(id))changes.set(id,ev.version+' '+row.changes[0]?.label);
   const add=(type,x,fields,description='')=>{
     const name=x.name||x.id;
     result.push({type,id:x.id,name,description,text:searchRules.normalize([routes[type][0],name,x.id,...fields,description].join(' ')),lead:searchRules.normalize(name)});
   };
   for(const x of w.stages)add('stage',x,[x.place,x.note,x.region],x.mode);
   for(const x of w.monsters)add('monster',x,[x.race,x.element,x.size],x.type);
   const monsters=new Map(w.monsters.map(m=>[m.id,m.name]));
   for(const x of w.cards)add('card',x,[x.rarity,x.stats,x.effect,x.sets,x.notes,x.sources,monsters.get(x.monsterId)],x.slot+' · #'+x.id+(changes.has(x.id)?' · '+changes.get(x.id):''));
   for(const x of w.sets)add('set',x,[x.effect,x.note,x.cards,...x.cards.map(id=>w.cards.find(c=>c.id===id)?.name)],x.kind);
   for(const x of e.items)add('gear',x,[x.slot,x.type,x.element,x.set],x.slot);
   for(const x of s.skills){
     const job=s.jobs.find(j=>j.id===x.job),nodes=(t[x.job]||[]).flatMap(b=>b.nodes.filter(n=>n.skill===x.id).map(n=>n.name));
     add('skill',x,[x.stat,x.type,x.element,...nodes,job?.aliases],job?.name);
   }
   for(const job of s.jobs){
     add('job',job,job.aliases||[],job.stage+' 轉 · 技能天賦樹');
     for(const [i,b] of (t[job.id]||[]).entries())for(const n of b.nodes){
       const skill=n.skill?s.skills.find(s=>s.id===n.skill)?.name:'';
       add('talent',{name:n.name,id:job.id+'.'+i+'.'+n.id},[skill,n.desc],job.name+' · '+b.name);
     }
   }
   for(const x of u.news)add('news',x,[x.type,x.summary],x.version);
   for(const [group,topics] of [
     ['特殊效果',[['burn','伊夫配卡、燃燒與焰王升級效益','伊夫利特 封印伊夫利特 雙伊夫 +1火 封火 +2火 +1封火 改⁵+1 改⁵+2 改⁵+3 改⁵+4 改⁵+5 改5 +n 36種搭配 火柱 混搭 升級 CP值'],
       ['mammoth','硬石猛瑪卡片（猛馬）與冰原踐踏','低傷害 高頻率 技能 直擊 平均傷害 每8擊 觸發 光耀之堂 天使之光 天使之淚 神聖審判 聖樹降臨 光獵 十字驅魔攻擊 讚頌 改⁵ 改5'],
       ['kiel','齊爾與卡片技能冷卻']]],
     ['職業',[['firebolt','魔法師 · 火箭術單發與全中傷害'],['skill','大主教 · 讚頌左右分支與雙重','左線 0% 右線 100% 烙印 讚頌之雨 輝煌讚頌 雙重讚頌 連續施放 改⁵ 改5 硬石猛瑪 冰原踐踏 觸發次數 DPS 配點推薦']]],
     ['共通機制',[['overflow','爆擊、雙重、穿透、詠唱溢出'],['forge','鍛造、停損與屬性轉換器'],['gear','GS、雙手武器、盾牌與卡片疊加'],['build','六維、爆傷與雙重取捨'],['world','世界王、主戰場與對人差異']]]
   ])for(const [id,name,keywords=''] of topics)add('myth',{id,name},[keywords],group);
   return result;
 }
 function search(rows,q,kind){
   const keys=searchRules.terms(q),exact=searchRules.normalize(q);
   const priority=x=>x.lead===exact?2:x.lead.startsWith(exact)?1:0;
   return rows.filter(x=>(!kind||x.type===kind)&&searchRules.matches(keys,x.text,x.id)).sort((a,b)=>priority(b)-priority(a));
 }
 async function lookup(host){
   const form=el(host,'div',null,'hg-row'),input=el(form,'input');
   input.type='search';input.placeholder='輸入卡名、效果、職業或 #卡號';input.setAttribute('aria-label','搜尋全站');
   const kind=select(form,'資料分類',[['','全部'],...Object.entries(routes).map(([k,v])=>[k,v[0]])]);
   const summary=el(host,'p','載入本機圖鑑…','hg-note'),rows=el(host,'div',null,'hg-list');
   const more=btn(host,'再顯示 25 筆',page);more.hidden=true;
   input.focus();
   let found=[],offset=0;
   function page(){
     for(const x of found.slice(offset,offset+25)){
       const link=itemLink(rows,x);el(link,'small',routes[x.type][0]+(x.description?' · '+x.description:''));
     }
     offset+=25;more.hidden=offset>=found.length;
   }
   function show(){
     rows.replaceChildren();offset=0;
     if(!input.value.trim()&&!kind.value){
       found=state.history;
       summary.textContent=found.length?'最近瀏覽':'輸入關鍵字或選擇分類。也可試試「讚頌」、「焰王」或「#4487」。';
     }else{found=search(index,input.value,kind.value);summary.textContent='找到 '+found.length+' 筆'}
     page();
   }
   index??=buildIndex(...await Promise.all([atlas(),env.readData('equipment','equipment-data'),env.readData('skills','skill-data'),
     env.readData('updates','updates-data'),env.readData('skills','talent-data'),env.readData('atlas','card-history')]));
   input.oninput=kind.onchange=show;show();
 }
 async function compare(host){
   el(host,'p','在卡片詳情加入最多 4 張，可比較同卡的不同等級。GS 為近戰、魔法、遠程推算值。','hg-note');
   if(!state.compare.length){anchor(host,'前往王卡清單','atlas.html#cards?scope=boss');return}
   const w=await atlas(),gs=createCardGS(w.gs.groups,w),grid=el(host,'div',null,'hg-compare');
   const picks=[];
   for(const p of state.compare){
     const c=w.cards.find(c=>c.id===p.id),col=el(grid,'article');
     btn(col,'移除',()=>{state.compare.splice(state.compare.indexOf(p),1);save();open('compare')});
     if(!c){el(col,'p','卡片資料待確認');continue}
     itemLink(col,{...p,type:'card'});
     const labels=gs.level(c).labels,i=labels.indexOf(p.grade),gradePick=select(col,'比較等級',labels.map(g=>[g,gs.gradeName(g)]));
     gradePick.value=p.grade;
     gradePick.onchange=()=>{p.grade=gradePick.value;save();open('compare')};
     if(i<0){el(col,'p','舊版等級待確認，請重選。');continue}
     const v=gs.level(c,i),scores=w.gs.rows[c.id]?.[i];
     el(col,'small',c.slot+' · '+c.rarity);
     for(const title of ['近戰','魔法','遠程']){
       const n=scores?.[w.gs.groups.findIndex(g=>g.name===title)];
       el(col,'strong',title+' GS '+(n??'待確認'),'hg-up');
     }
     el(col,'p',v.stats||'無常駐數值');
     el(col,'small',v.effect||'特殊效果待確認');
     transfer(col,'帶入這張',()=>({name:p.name,cards:[p]}));picks.push(p);
   }
   if(picks.length>1&&new Set(picks.map(p=>p.id)).size===picks.length)
     transfer(host,'一起帶入試算',()=>({name:'比較清單',cards:picks}));
 }
 async function owned(host){
   const w=await atlas(),gs=createCardGS(w.gs.groups,w);
   const equipped=env.progress?.backup().records.skills?.parts?.calculator?.outfit;
   const cards=(equipped?.cards?.picks||[]).filter(p=>p.copies),gear=equipped?.gear||[];
   const equip=(type,id)=>type==='card'?cards.some(p=>p.id===id):gear.some(p=>p.id===id);
   const bar=el(host,'div',null,'hg-row');
   el(bar,'strong','已登記 '+state.stock.length+' 種');
   const mode=select(bar,'擁有與使用狀態',[['','全部'],['card','卡片'],['gear','裝備'],['in','已用於試算'],['out','未用於試算']]);
   btn(bar,'從試算加入',async()=>{
     const equipment=await env.readData('equipment','equipment-data');
     for(const [type,items,base] of [['card',cards,w.cards],['gear',gear,equipment.items]])for(const p of items){
       const x=base.find(x=>x.id===p.id);
       if(x&&!has(type,x.id))state.stock.push({type,id:x.id,name:x.name,grade:p.grade||''});
     }
     save();open('owned');
   });
   const list=el(host,'div',null,'hg-list');
   function show(){
     list.replaceChildren();
     for(const p of state.stock){
       const use=equip(p.type,p.id);
       if(mode.value&&![p.type,use?'in':'out'].includes(mode.value))continue;
       const row=el(list,'div',null,'hg-item');
       itemLink(row,p,p.name+(use?' · 試算中':''));
       if(p.type==='card'){
         const card=w.cards.find(c=>c.id===p.id);
         if(card){
           const grades=gs.level(card).labels,field=select(row,'擁有等級',grades.map(v=>[v,gs.gradeName(v)]));
           field.value=p.grade;field.onchange=()=>{p.grade=field.value;save()};
         }
       }
       btn(row,'移除',()=>{state.stock.splice(state.stock.indexOf(p),1);save();open('owned')});
     }
     if(!list.childElementCount)el(list,'p','在卡片或裝備詳情登記擁有狀態，或從目前的試算加入。');
   }
   mode.onchange=show;show();
   const groups=el(host,'details');el(groups,'summary','套裝進度與缺卡來源');
   const data=await env.readData('sets','set-data'),sets=createSets(data);
   const ids=new Set(state.stock.filter(x=>x.type==='card').map(x=>x.id));
   for(const set of data.sets){
     const p=sets.check(set,ids),box=el(groups,'details');
     el(box,'summary',set.name+' · '+p.count+' '+p.unit+' · '+p.tiers.map(t=>t.status).join(' / '));
     itemLink(box,{...set,type:'set'},'前往套裝配卡');
     for(const id of set.cards.filter(id=>!ids.has(id))){
       const x=sets.members.get(id);
       itemLink(box,{...x,type:'card'},x.name+' · '+(x.source||'待確認'));
     }
   }
 }
 async function drops(host){
   const w=await atlas(),q=el(host,'input');q.placeholder='查掉落，例如伊夫、波利或 #4487';q.setAttribute('aria-label','掉落反查');
   const list=el(host,'div',null,'hg-list');
   const items=(await env.readData('equipment','equipment-data')).items;
   const monsters=new Map(w.monsters.map(m=>[m.id,m]));
   const stages=new Map(w.stages.map(s=>[s.id,s]));
   const {sources,where}=createAtlas(w);
   const rows=[];
   function add(x,type,ids,direct=[]){
     const mobs=ids.map(id=>monsters.get(id)).filter(Boolean);
     const extra=type==='gear'?ids.flatMap(id=>where.get(id)?.map(s=>s.id)||[]):[];
     const zones=[...new Set([...direct,...extra])].map(id=>stages.get(id)).filter(Boolean);
     const text=searchRules.normalize([x.name,x.id,x.slot,...mobs.map(m=>m.name),...zones.map(s=>s.name)].join(' '));
     rows.push({x:{...x,type},mobs,zones,text});
   }
   for(const c of w.cards){
     const locations=sources.get(c.id)||[];
     const ids=locations.length&&c.monsterId?[c.monsterId]:[];
     add(c,'card',ids,locations.map(s=>s.id));
   }
   for(const e of items)add(e,'gear',e.monsters||[],e.direct);
   function show(){
     list.replaceChildren();const keys=searchRules.terms(q.value);
     if(!keys.length){el(list,'p','輸入怪物、關卡、卡片或裝備名。列出候選來源，實際掉率請看個別詳情。');return}
     const found=rows.filter(r=>searchRules.matches(keys,r.text,r.x.id));
     el(list,'p','符合 '+found.length+' 筆');
     const out=el(list,'div'),more=btn(list,'再顯示 15 筆',next);let n=0;
     function next(){
       for(const {x,mobs,zones} of found.slice(n,n+15)){
         const box=el(out,'article');itemLink(box,x);
         const links=el(box,'div',null,'hg-row');
         for(const m of mobs)itemLink(links,{...m,type:'monster'});
         for(const s of zones)itemLink(links,{...s,type:'stage'});
         if(!links.childElementCount)el(links,'small','掉落關卡待確認，查看詳情了解其他來源。');
       }
       n+=15;more.hidden=n>=found.length;
     }
     next();
   }
   q.oninput=show;show();q.focus();
 }
 function navigation(){
   dock.replaceChildren();
   document.documentElement.classList.toggle('hg-bottom',state.bottom||state.hand);
   document.documentElement.classList.toggle('hg-hand',state.hand);
   if(state.bottom||state.hand)for(const name of state.nav){
     const link=el(dock,'a',titles[name].slice(0,2));link.href='#hans-'+name;
     link.dataset.guideLink='1';
     link.onclick=e=>{e.preventDefault();if(mainPages.includes(name))env.header.querySelectorAll('#site-menu nav a')[mainPages.indexOf(name)]?.click();
       else env.navigate(name==='boss'?'atlas.html#cards?scope=boss':'equipment.html')};
     link.setAttribute('aria-label',titles[name]);
     const path=env.current().pathname;
     if(path.endsWith('/'+name+'.html')||name==='atlas'&&path.endsWith('/equipment.html')&&!state.nav.includes('equipment'))link.setAttribute('aria-current','page');
   }
   if(state.hand)btn(dock,'我的',()=>open('personal'));
 }
 function swipe(){
   let start;
   document.addEventListener('touchstart',e=>{
     start=null;
     if(!state.swipe||e.touches.length!==1||window.innerWidth>820||document.querySelector('dialog[open]'))return;
     const touch=e.touches[0];
     if(touch.clientX<32||touch.clientX>window.innerWidth-32||e.target.closest('a,button,input,select,textarea,summary,#talents,table,[contenteditable]'))return;
     for(let n=e.target;n&&n!==document.body;n=n.parentElement)if(n.scrollWidth>n.clientWidth+4&&/scroll|auto/.test(getComputedStyle(n).overflowX))return;
     start=touch;
   },{passive:true});
   document.addEventListener('touchend',e=>{
     const first=start;start=null;if(!first||e.changedTouches.length!==1)return;
     const end=e.changedTouches[0],dx=end.clientX-first.clientX,dy=end.clientY-first.clientY;
     if(Math.abs(dx)<95||Math.abs(dx)<Math.abs(dy)*3||window.getSelection()?.toString())return;
     const index=Math.max(0,mainPages.findIndex(n=>env.current().pathname.endsWith('/'+n+'.html')));
     const dest=mainPages[index+(dx<0?1:-1)];
     if(dest)env.header.querySelectorAll('#site-menu nav a')[mainPages.indexOf(dest)]?.click();
   },{passive:true});
   document.addEventListener('touchcancel',()=>{start=null},{passive:true});
 }
 function watched(v,stars){
   const ids=new Set(Array.isArray(stars)?stars.filter(Number.isSafeInteger):[]);
   return v.changes.filter(c=>c.scope==='卡片'&&ids.has(+c.id)||c.scope==='卡片套裝'&&c.cards?.some(id=>ids.has(id)));
 }
 function alerts(info,stars,last){
   const seen=info.versions.findIndex(v=>v.hash===last);
   return info.versions.slice(seen+1).flatMap(v=>watched(v,stars).map(row=>({row,version:v.label})));
 }
 async function flagFavorites(){
   const stars=JSON.parse(localStorage.getItem('hans-boss-cards-v1')||'[]');
   if(!Array.isArray(stars)||!stars.length)return;
   const data=await editions();
   const count=alerts(data,stars,state.reviewed).length;
   const tab=tabRow.querySelector('[data-tab="personal"]');
   tab.classList.toggle('hg-alert',count>0);
   tab.title=count?'有 '+count+' 筆收藏卡片或套裝異動':'我的首頁';
 }
 async function personal(host){
   const {jobs}=await env.readData('skills','skill-data');
   el(host,'h3','常用職業與試算');
   const bar=el(host,'div',null,'hg-row');
   const job=select(bar,'常用職業',[['','選擇常用職業'],...jobs.map(j=>[j.id,j.name])]);
   const link=transfer(bar,'切換到這個職業',()=>({job:job.value}));
   job.value=state.favJob;link.hidden=!job.value;
   job.onchange=()=>{state.favJob=job.value;save();link.hidden=!job.value};
   const shortcuts=el(host,'div',null,'hg-row');
   for(const p of state.plans)transfer(shortcuts,p.label+' · '+(p.skill||p.job||'方案'),()=>({profile:p.build}));
   if(!state.plans.length)el(host,'p','在職業技能儲存方案後，可從這裡一鍵套用。','hg-note');
   anchor(shortcuts,'繼續上次試算','skills.html#calculator');
   el(host,'h3','改版對我的影響');
   const feed=el(host,'div',null,'hg-list');
   el(host,'h3','最近瀏覽');
   const recentLinks=el(host,'div',null,'hg-row');
   for(const x of state.history.slice(0,8))itemLink(recentLinks,x);
   try{
     const {records,preferences}=env.progress.backup();
     const prev=records.skills?.parts?.calculator||{};
     const stars=JSON.parse(preferences['hans-boss-cards-v1']||'[]');
     const cards=new Set([...(Array.isArray(stars)?stars:[]),...state.stock.filter(p=>p.type==='card').map(p=>p.id)]);
     const gear=new Set(state.stock.filter(p=>p.type==='gear').map(p=>p.id));
     const jobs=new Set([prev.job,state.favJob]);
     for(const c of [prev,...state.plans.map(p=>p.build.calculator)]){
       jobs.add(c.job);
       for(const v of c.outfit?.cards?.picks||[])if(v.copies)cards.add(v.id);
       for(const v of c.outfit?.gear||[])gear.add(v.id);
     }
     const info=await editions();
     const unread=alerts(info,stars,state.reviewed);
     if(unread.length){
       const notice=el(feed,'div',null,'hg-row');
       el(notice,'strong','收藏有 '+unread.length+' 筆未讀異動','hg-up');
       btn(notice,'標記為已讀',()=>{
         state.reviewed=info.versions.at(-1).hash;save();
         notice.replaceChildren();flagFavorites().catch(()=>{});
       });
       for(const {row,version} of unread.slice(0,5))el(notice,'small',version+' · '+row.name+' · '+row.labels.join('、'));
     }
     const list=[...info.versions].reverse().filter(v=>v.from);
     const intersects=x=>x.scope==='卡片'?cards.has(+x.id):x.scope==='裝備'?gear.has(+x.id):
       x.cards?.some(id=>cards.has(id))||x.jobs?.some(id=>jobs.has(id))||x.gear?.some(id=>gear.has(id))||
       (x.scope==='鍛造'&&gear.size>0)||(x.scope==='規則'&&x.id==='elements'&&(gear.size>0||jobs.size>0));
     const current=list[0]?.changes.filter(intersects)||[];
     el(feed,'p','本次比對 '+(list[0]?.label||'')+' · 收藏、已擁有與試算可能受影響 '+current.length+' 項。','hg-note');
     for(const v of list){
       const rows=v.changes.filter(intersects);
       if(!rows.length)continue;
       const d=el(feed,'details');d.open=v===list[0];
       el(d,'summary',v.label+' · '+rows.length+' 項');
       changes(d,rows);
     }
     el(feed,'small','依收錄的歷史快照比對。未收錄的版本與實戰效果待確認。');
   }catch{el(feed,'p','版本影響待確認，請檢查本機進度與離線版本。')}
 }
 async function pictures(host){
   const art=window.HansPortraits;
   el(host,'h3','圖片下載與自動清理');
   if(!art?.picturePlan||!navigator.serviceWorker){
     el(host,'p','請從有圖片的圖鑑開啟此工具，並確認瀏覽器支援快取。');return;
   }
   const bar=el(host,'div',null,'hg-row'),status=el(host,'p',null,'hg-note');
   status.setAttribute('role','status');
   const cap=select(bar,'圖片上限',[[0,'自動上限'],...[64,128,256,512,1024,2048].map(n=>[n,'最多 '+n+' 張'])]);
   const apply=btn(bar,'套用上限',async()=>{
     if(+cap.value&&+cap.value<total&&!confirm('調低上限會清除較久未使用的圖片，確定套用？'))return;
     show(await art.picturePlan(+cap.value));
   });
   const group=select(bar,'圖片類別',[['cards','原卡圖'],['sprites','怪物'],['icons','技能與天賦'],['items','裝備']]);
   let stopped=false,total=0;
   const run=btn(bar,'下載這類圖片',async()=>{
     stopped=false;busy(true);
     let offset=0,failed=0;
     try{
       while(!stopped&&host.isConnected){
         const x=await art.pictureBatch(group.value,offset);
         if(!x||x.busy){status.textContent=x?'已有下載進行中。':'下載中斷，可重新執行接續。';break}
         offset=x.offset;failed+=x.failed;
         status.textContent='本類已快取 '+x.saved+' / '+x.total+' 張 · 失敗 '+failed+' 張。'+
           (x.stopped&&x.saved<x.total?'空間已滿或快取已清除，停止下載。':stopped?'已停止。':offset>=x.total?'本輪完成。':'下載中…');
         if(x.stopped||offset>=x.total)break;
       }
     }finally{busy(false);total=(await art.picturePlan())?.size||total}
   });
   const stop=btn(bar,'停止',()=>{stopped=true;stop.disabled=true;status.textContent='本批完成後停止。'});
   function busy(on){for(const n of [apply,run,cap,group])n.disabled=on;stop.hidden=!on;stop.disabled=false}
   function show(x){
     if(!x){status.textContent='圖片快取尚未就緒，請重新整理後再試。';return}
     total=x.size;cap.value=String(x.cap);
     status.textContent='已存 '+total+' 張 · 目前上限 '+x.limit+' 張。';
   }
   el(host,'p','下載只讀取 HANS 公開圖。已快取的會跳過，空間不足就暫停。平常瀏覽會優先清除較久未使用的圖片。實際上限取決於裝置空間，離線顯示仍須圖片能正確解碼。','hg-note');
   busy(false);show(await art.picturePlan());
 }
 function settings(host){
   el(host,'h3','手機導覽');
   const start=el(host,'div',null,'hg-row');
   el(start,'span','開啟首頁');
   const first=select(start,'開啟首頁',[['last','接續上次'],...env.pages.map(k=>[k,titles[k]])]);
   first.value=state.home;first.onchange=()=>{state.home=first.value;save()};
   el(host,'p','從網站首頁或主畫面圖示開啟時生效。指定連結與各頁的閱讀進度會保留。','hg-note');
   const bar=el(host,'div',null,'hg-row');
   toggle(bar,'單手模式',state.hand,on=>{state.hand=on;save();navigation()});
   toggle(bar,'顯示底部捷徑',state.bottom,on=>{state.bottom=on;save();navigation()});
   toggle(bar,'左右滑動切換',state.swipe,on=>{state.swipe=on;save()});
   el(host,'p','依勾選順序顯示 1 至 5 個捷徑。左右滑動依主選單順序切頁，天賦樹與表格保留原本手勢。','hg-note');
   const links=el(host,'div',null,'hg-row');
   for(const name of env.pages)toggle(links,titles[name],state.nav.includes(name),(on,input)=>{
     if(on&&state.nav.length>=5||!on&&state.nav.length===1){input.checked=!on;return}
     state.nav=on?[...state.nav,name]:state.nav.filter(k=>k!==name);save();navigation();
   });
   el(host,'h3','我的進度');
   el(host,'p','備份含本機篩選、收藏、瀏覽紀錄、捲動位置及試算方案，請妥善保存。匯入會取代這個裝置的圖鑑進度。','hg-note');
   const tools=el(host,'div',null,'hg-row');
   const status=el(host,'p','','hg-note');status.setAttribute('role','status');
   btn(tools,'匯出備份',()=>{
     env.save();
     const file={format:'hans-viewer-1',...env.progress.backup(),guide:state};
     const a=document.createElement('a');
     a.download='hans-viewer-'+new Date().toISOString().slice(0,10)+'.json';
     a.href=URL.createObjectURL(new Blob([JSON.stringify(file)],{type:'application/json'}));a.click();
     setTimeout(()=>URL.revokeObjectURL(a.href),10000);
   });
   const input=el(tools,'input');input.type='file';input.accept='.json';input.hidden=true;
   btn(tools,'匯入備份',()=>input.click());
   input.onchange=async()=>{
     try{
       const f=input.files[0];if(!f)return;
       if(f.size>6000000)throw Error();
       const data=JSON.parse(await f.text(),(k,v)=>['__proto__','prototype','constructor'].includes(k)?undefined:v);
       if(data.format!=='hans-viewer-1'||!record(data.guide))throw Error();
       if(!confirm('使用此備份取代本機圖鑑進度、方案和收藏？'))return;
       env.progress.restoreBackup(data,clean(data.guide));
       const url=new URL((env.pages.includes(data.last)?data.last:'atlas')+'.html',env.root);
       history.replaceState(null,'',window.HansApp.address(url));location.reload();
     }catch{status.textContent='匯入失敗，請確認備份格式與本機空間。'}
     finally{input.value=''}
   };
   btn(tools,'清除最近瀏覽',()=>{state.history=[];save();status.textContent='最近瀏覽已清除。'});
   offline(host);
   pictures(host);
 }
 const filePattern=/^(?:[a-z-]+\.(?:html|css|js)|favicon\.svg|touch-icon\.png|manifest\.webmanifest|art\/(?:relics\.png|valley(?:-\d+\.webp|\.png))|(?:editions|offline)\.json)$/;
 async function localFile(file){
   if(!filePattern.test(file))throw Error('不支援的離線檔案。');
   const url=new URL(file,env.root);
   const response=await fetch(url,{credentials:'omit',mode:'same-origin',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
   if(!response.ok)throw Error('讀取失敗 '+file);
   return response;
 }
 const prefix=()=>'hans-offline:'+env.root.href+':';
 let archive;
 function editions(){
   return archive??=readEditions().catch(error=>{archive=null;throw error});
 }
 async function readEditions(){
   const release=document.querySelector('meta[name="hans-release"]')?.content;
   let response;
   try{
     const v=await installed();
     if(release&&release===v?.revision)
       response=await caches.match(new URL('editions.json',env.root).href,{cacheName:prefix()+v.id});
   }catch{ /* Disabled storage still permits a same-origin read. */ }
   response??=await localFile('editions.json');
   const data=await response.json();
   if(!Array.isArray(data?.versions)||!data.versions.length)throw Error('版本快照待確認');
   return data;
 }
 function changes(host,rows){
   const types={卡片:'card',裝備:'gear',技能:'skill',卡片套裝:'set',怪物:'monster',關卡:'stage'};
   const list=el(host,'div',null,'hg-list');
   let count=0;
   const more=btn(host,'顯示更多差異',page);
   function page(){
     for(const row of rows.slice(count,count+20)){
       const art=el(list,'article'),title=row.scope+' · '+row.name;
       const type=types[row.scope];
       if(type&&!row.labels.includes('移除'))itemLink(art,{type,name:title,id:row.id});
       else el(art,'strong',title);
       const tags=el(art,'div',null,'hg-row');
       for(const label of row.labels)el(tags,'b',label,label==='數值提升'?'hg-up':label==='數值下降'?'hg-down':'');
       if(row.detail)el(art,'small',row.detail.join(' · '));
       const impact=[row.skill,...row.impact||[],...row.sets||[]].filter(Boolean);
       if(impact.length)el(art,'small','可能影響 '+impact.join('、'));
     }
     count+=20;more.hidden=count>=rows.length;
   }
   page();
 }
 function historyPanel(search,version){
   const box=document.createElement('div');box.className='hg hs';search.after(box);
   const card=el(box,'details');el(card,'summary','歷史快照 · 卡片、職業與套裝變動');
   let ready=false;
   card.ontoggle=async()=>{
     if(!card.open||ready)return;
     ready=true;
     const contents=el(card,'div');
     try{
       const info=await editions();
       if(info.versions.at(-1).version!==version)throw Error();
       const list=info.versions.slice(1).reverse();
       el(contents,'p','依本機核對日期整理。新增表示首次收錄，包含補登資料。數字升降按欄位原值判斷，冷卻與費用降低可能有利。未收錄版本待確認。','hg-note');
       const bar=el(contents,'div',null,'hg-row');
       const ver=select(bar,'快照區間',list.map((v,i)=>[i,v.from+' → '+v.label]));
       const scope=select(bar,'變更範圍',[]),tag=select(bar,'變更類型',[]);
       const output=el(contents,'div');
       function draw(){
         const v=list[+ver.value];
         const rows=v.changes.filter(x=>(!scope.value||scope.value===x.scope)&&(!tag.value||x.labels.includes(tag.value)));
         output.replaceChildren();el(output,'p',v.verified+' 核對 · '+rows.length+' 項差異');
         changes(output,rows);
       }
       ver.onchange=()=>{
         const rows=list[+ver.value].changes;
         scope.replaceChildren(new Option('全部範圍',''));tag.replaceChildren(new Option('全部變動',''));
         for(const x of new Set(rows.map(x=>x.scope)))scope.add(new Option(x,x));
         for(const x of new Set(rows.flatMap(x=>x.labels)))tag.add(new Option(x,x));
         draw();
       };
       scope.onchange=tag.onchange=draw;ver.onchange();
     }catch{contents.replaceChildren();el(contents,'p','快照版本待確認，請更新離線圖鑑或檢查連線。')}
   };
 }
 const control=()=>prefix()+'active';
 const marker=()=>new URL('offline.json',env.root).href;
 async function installed(){
   if(!window.caches)return;
   const v=await caches.match(marker(),{cacheName:control()});
   if(v)return v.json();
 }
 async function check(){
   const v=await (await localFile('offline.json')).json();
   if(!/^[a-f0-9]{16}$/.test(v.revision)||!Array.isArray(v.files)||!v.files.every(x=>filePattern.test(x.file)))throw Error('離線索引待確認。');
   const current=document.querySelector('meta[name="hans-release"]')?.content;
   if(current&&v.revision!==current){entry.classList.add('hg-new');entry.title='有新版圖鑑，請開啟工具查看'}
   return v;
 }
 async function offline(host){
   el(host,'h3','離線圖鑑與更新');
   const note=el(host,'p','保存圖鑑、迷思、版本記錄和試算程式。圖片可在下方分批下載，尚未快取的圖片離線時可能無法顯示。','hg-note');
   const status=el(host,'p','正在檢查本機儲存空間。');status.setAttribute('role','status');
   const bar=el(host,'div',null,'hg-row');
   if(!window.caches||!navigator.serviceWorker){status.textContent='此環境不支援離線圖鑑。';return}
   const size=n=>(n/1048576).toFixed(1)+' MB';
   async function info(){
     try{
       const v=await installed(),estimate=await navigator.storage?.estimate?.(),images=await window.HansPortraits?.cacheInfo?.();
       status.textContent=(v?'已下載 V'+v.version+' · '+size(v.bytes):'尚未下載離線圖鑑')+
         (estimate?.quota?' · 本來源已用 '+size(estimate.usage)+' / '+size(estimate.quota):'')+
         (images?' · 圖片 '+[images.cards,images.sprites,images.icons,images.items].reduce((a,b)=>a+(b||0),0)+' 張':'');
     }catch{status.textContent='瀏覽器未提供儲存空間資訊。'}
   }
   const meter=el(host,'progress');meter.hidden=true;
   const busy=on=>{for(const b of bar.children)b.disabled=on;meter.hidden=!on};
   btn(bar,'下載或更新',async()=>{
     busy(true);
     let staging;
     try{
       const version=await check(),prior=await installed();
       if(prior?.revision===version.revision&&await caches.has(prefix()+prior.id)){
         status.textContent='本機已是這個版本。';return;
       }
       await navigator.serviceWorker.register(new URL('image-cache.js?v=7',env.root),{scope:env.root.href});
       const id=version.revision+'-'+Date.now();staging=prefix()+id;
       const cache=await caches.open(staging);
       meter.max=version.files.length;meter.value=0;
       async function download({file,hash}){
         status.textContent='下載 '+meter.value+' / '+meter.max+' · '+file;
         const response=await localFile(file),bytes=await response.clone().arrayBuffer();
         const payload=/\.(js|css|html|webmanifest|svg)$/.test(file)?new TextEncoder().encode(new TextDecoder().decode(bytes).replaceAll('\r\n','\n')):bytes;
         const digest=await crypto.subtle.digest('SHA-256',payload);
         if(Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')!==hash)throw Error('檔案版本不一致，請稍後重試。');
         await cache.put(new URL(file,env.root),response);meter.value++;
       }
       for(let i=0;i<version.files.length;i+=4){
         const group=await Promise.allSettled(version.files.slice(i,i+4).map(download));
         const failure=group.find(x=>x.status==='rejected');
         if(failure)throw failure.reason;
       }
       await (await caches.open(control())).put(marker(),new Response(JSON.stringify({...version,id})));
       staging=null;
       if(prior?.id)await caches.delete(prefix()+prior.id);
       await info();status.textContent+=' · 下載完成。';
     }catch(e){
       if(staging)await caches.delete(staging).catch(()=>{});
       status.textContent='下載中斷，保留原進度。'+e.message;
     }finally{busy(false)}
   });
   btn(bar,'檢查新版',async()=>{
     try{
       const v=await check();
       status.textContent='可用版本 V'+v.version+' · '+size(v.bytes)+(entry.classList.contains('hg-new')?' · 有新版，請更新離線圖鑑並重新載入。':' · 網頁已是最新版。');
     }catch{status.textContent='暫時無法連線，仍可使用已下載的內容。'}
   });
   btn(bar,'重新載入',()=>{env.save();location.reload()});
   btn(bar,'移除離線圖鑑',async()=>{
     if(!confirm('移除離線圖鑑？圖片和試算進度會保留。'))return;
     for(const k of await caches.keys())if(k.startsWith(prefix()))await caches.delete(k);
     await info();
   });
   await info();
 }
 const menu={search:['全站搜尋',lookup],personal:['我的首頁',personal],compare:['卡片比較',compare],owned:['我的收藏庫',owned],drops:['掉落查詢',drops],settings:['設定與備份',settings]};
 function open(id='search'){
   if(!dialog)return;
   env.save();section=id;
   for(const b of tabRow.children)b.setAttribute('aria-pressed',String(b.dataset.tab===section));
   const host=document.createElement('div');pane.replaceChildren(host);
   if(id==='search')flagFavorites().catch(()=>{});
   if(!dialog.open)dialog.showModal();
   pane.scrollTop=0;
   Promise.resolve(menu[id][1](host)).catch(()=>{host.replaceChildren();el(host,'p','這個分頁的資料暫時無法讀取，請確認連線或重新下載離線圖鑑。')});
 }
 function install(options){
   if(env)return;env=options;
   const {header}=env;
   const tools=header.querySelector('.app-tools')||header.querySelector('#site-menu');
   entry=btn(tools,'',()=>open());entry.title='全站搜尋與工具';
   const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
   icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('width','22');icon.setAttribute('height','22');
   icon.setAttribute('aria-hidden','true');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');
   icon.setAttribute('stroke-width','2');icon.setAttribute('stroke-linecap','round');
   const path=document.createElementNS(icon.namespaceURI,'path');
   path.setAttribute('d','M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6');icon.append(path);entry.append(icon);
   entry.id='hg-open';entry.setAttribute('aria-label',entry.title);entry.setAttribute('aria-haspopup','dialog');
   tools.prepend(entry);
   dialog=el(header,'dialog',null,'hg hg-dialog');dialog.setAttribute('aria-label','圖鑑工具');
   const bar=el(dialog,'div',null,'hg-row');el(bar,'strong','圖鑑工具');btn(bar,'關閉',()=>dialog.close());
   tabRow=el(dialog,'div',null,'hg-tabs');
   for(const [k,[label]] of Object.entries(menu))btn(tabRow,label,()=>open(k)).dataset.tab=k;
   pane=el(dialog,'div',null,'hg-body');
   dialog.onclose=()=>{
     if(dialog.open)return;
     pane.replaceChildren();
     setTimeout(()=>{if(!dialog.open)index=world=null},30000);
   };
   dock=el(header,'div',null,'hg-dock');dock.setAttribute('aria-label','常用分頁');
   navigation();swipe();
   document.addEventListener('keydown',e=>{
     if(e.key==='/'&&!e.altKey&&!e.metaKey&&!e.ctrlKey&&!e.target.closest('input,textarea,select,[contenteditable]')&&!document.querySelector('dialog[open]')){e.preventDefault();open()}
   });
   if(navigator.onLine!==false&&!navigator.connection?.saveData)setTimeout(()=>check().catch(()=>{}),8500);
 }
 return {install,el,btn,select,has,grade,state,recent,save,take,forge,bundle,item,open,sheet,closeSheet,navigation,clean,search,buildIndex,editions,historyPanel,alerts};
})();
if(typeof module==='object'&&module.exports)module.exports=HansGuide;
if(typeof window!=='undefined'&&typeof location!=='undefined'&&/^https?:$/.test(location.protocol))window.HansGuide=HansGuide;
