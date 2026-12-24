'use strict';
// Plans are immutable inputs. Try preserving the entire allocation first.
// A replacement is always a separate proposal, never an implicit respec.
const HansQuickTalents=(()=>{
 function create(planner,trees,jobs){
   const {rules,key,empty,family}=planner;
   const rows=new Map();
   function nodes(id){
     if(!rows.has(id))rows.set(id,trees[id].flatMap((b,i)=>b.nodes.map(n=>({n,i,k:key(i,n)}))));
     return rows.get(id);
   }
   function diff(id,before,after){
     const changes=[],same=[];
     for(const {n,i,k} of nodes(id)){
       const from=before.points[k]||0,to=after.points[k]||0;
       if(!from&&!to)continue;
       (from===to?same:changes).push({name:n.name,tree:trees[id][i].name,from,to});
     }
     const sum=sign=>changes.reduce((a,x)=>a+Math.max(0,(x.to-x.from)*sign),0);
     return {id,changes,same,added:sum(1),removed:sum(-1),spent:rules.total(after.points),budget:after.budget};
   }
   function planStage(j,old,req){
     const id=j.id,all=nodes(id),cap=rules.cap(id),byKey=new Map(all.map(r=>[r.k,r]));
     const target=byKey.get(req.target),pin=byKey.get(req.pin);
     if(req.target&&!target||req.pin&&!pin)throw Error('節點不存在，請重新選擇。');
     const spec=target?.i??pin?.i??all.find(r=>old.points[r.k])?.i??old.branch;
     const pool=all.filter(r=>j.stage===1||r.i===spec);
     const required=new Map(),visiting=new Set();
     function need(row,min){
       if(!row||!pool.includes(row))throw Error('指定節點與保留技能分屬不同專精，無法同時配置。');
       if(visiting.has(row.k))throw Error('前置循環待確認。');
       if((required.get(row.k)||0)>=min)return;
       visiting.add(row.k);
       for(const code of row.n.req||[]){
         const prev=byKey.get(row.i+':'+code);
         if(!prev)throw Error('「'+row.n.name+'」的前置天賦待確認。');
         need(prev,prev.n.max);
       }
       visiting.delete(row.k);required.set(row.k,min);
     }
     if(pin&&(!pin.n.learn||req.onlyUnlock&&target?.n.skill===pin.n.skill&&(!target.n.learn||req.path)))
       throw Error('保留技能與主力衝突。請取消「只留解鎖點」或選擇其他主力。');
     if(pin)need(pin,Math.max(1,old.points[pin.k]||0));
     if(target){
       need(target,req.onlyNode?Math.min(target.n.max,(old.points[target.k]||0)+1):target.n.max);
       const skill=target.n.skill||target.n.path?.split('.')[0];
       const unlock=skill&&pool.find(x=>x.i===spec&&x.n.learn&&x.n.skill===skill);
       if(unlock)need(unlock,1);
       if(req.path){
         const pathNodes=pool.filter(r=>r.i===spec&&r.n.path===req.path);
         if(!pathNodes.length)throw Error('此技能沒有指定支線。');
         for(const r of pathNodes)need(r,r.n.max);
       }
     }
     const allowed=r=>!pin||!req.onlyUnlock||r===pin||r.n.skill!==pin.n.skill&&!r.n.path?.startsWith(pin.n.skill+'.');
     const groups=new Map();
     for(const r of pool)if(r.n.path){
       const group=r.i+':'+r.n.path.split('.')[0];
       if(!groups.has(group))groups.set(group,new Set());
       groups.get(group).add(r.n.path);
     }
     let paths=[new Set()];
     for(const variants of groups.values())paths=paths.flatMap(set=>[...variants].map(path=>new Set([...set,path])));
     let best,missing=Infinity,maxFilled=0;
     const priority=r=>Number(r.i===spec)*50+Number(!!target?.n.skill&&r.n.skill===target.n.skill)*25+
       Number(!r.n.path)*8+Number(!!r.n.learn)*5+Number(!!(r.n.dmg||r.n.cd||r.n.general||r.n.hits||r.n.crit))*3;
     for(const keep of [true,false]){
       for(const pathsUsed of paths){
         const eligible=pool.filter(r=>allowed(r)&&(!r.n.path||pathsUsed.has(r.n.path)));
         const keys=new Set(eligible.map(x=>x.k));
         if([...required.keys()].some(k=>!keys.has(k)))continue;
         if(keep&&Object.keys(old.points).some(k=>old.points[k]&&!keys.has(k)))continue;
         const points=keep?{...old.points}:{};
         let spent=rules.total(points);
         const order=eligible.slice().sort((a,b)=>priority(b)-priority(a)||a.n.row-b.n.row);
         const targets=eligible.filter(r=>required.has(r.k)).sort((a,b)=>a.n.row-b.n.row);
         const unlocked=r=>(r.n.req||[]).every(code=>{
           const k=r.i+':'+code;
           return points[k]===byKey.get(k)?.n.max&&points[k]>0;
         })&&rules.spentBefore(id,r.i,r.n.row,points)>=rules.gate(id,r.i,r.n.row);
         function add(r,n){
           points[r.k]=(points[r.k]||0)+n;spent+=n;
         }
         let failed=false;
         for(const r of targets){
           if((points[r.k]||0)>=required.get(r.k))continue;
           const gate=rules.gate(id,r.i,r.n.row);
           let gap=gate-rules.spentBefore(id,r.i,r.n.row,points);
           while(gap>0){
             const can=x=>x.i===r.i&&x.n.row<r.n.row&&(points[x.k]||0)<x.n.max&&unlocked(x);
             const filler=order.find(x=>(old.points[x.k]||0)>(points[x.k]||0)&&can(x))||order.find(can);
             if(!filler){failed=true;break}
             const n=Math.min(gap,filler.n.max-(points[filler.k]||0));
             add(filler,n);gap-=n;
           }
           if(failed)break;
           // Same-row prerequisites are also in targets and may be visited later.
           add(r,required.get(r.k)-(points[r.k]||0));
         }
         if(failed)continue;
         if(spent>cap){missing=Math.min(missing,spent-cap);continue}
         // Restore compatible ranks before using any remaining free points.
         for(const fill of [false,true]){
           if(fill&&!req.full)break;
           while(spent<cap){
             const limit=x=>fill?x.n.max:old.points[x.k]||0;
             const r=order.find(x=>(points[x.k]||0)<limit(x)&&unlocked(x));
             if(!r)break;
             add(r,Math.min(cap-spent,limit(r)-(points[r.k]||0)));
           }
         }
         if(rules.validate(id,points))continue;
         maxFilled=Math.max(maxFilled,spent);
         if(req.full&&spent!==cap)continue;
         const plan={...empty(id),branch:spec,points},delta=diff(id,old,plan);
         const score=delta.removed*1000+delta.added;
         if(!best||score<best.score)best={plan,score};
       }
       if(best)break;
     }
     if(!best){
       if(req.full&&maxFilled)throw Error('目前限制最多可配 '+maxFilled+' / '+cap+' 點，還差 '+(cap-maxFilled)+' 點。請解除只留解鎖或改用支線點滿。');
       if(Number.isFinite(missing))throw Error('可用點數不足，還差 '+missing+' 點。');
       throw Error('保留技能與目標支線或前置條件衝突，請重新選擇。');
     }
     return best.plan;
   }
   function propose(original,job,request){
     try{
       const chain=family(job),plans=new Map(original),changes=[];
       if(!chain.some(j=>j.id===request.stage))throw Error('職業已變更，請重新預覽。');
       for(const j of chain){
         const before=original.get(j.id)||empty(j.id);
         const opts=j.id===request.stage?request:{full:true};
         let next=before;
         if(request.preset){
           next=request.preset.get(j.id);
           if(!next)throw Error('推薦配點版本不符。');
           if(opts.pin){
             const pin=nodes(j.id).find(x=>x.k===opts.pin);
             if(!pin?.n.learn||!next.points[opts.pin]||opts.onlyUnlock&&nodes(j.id).some(x=>x!==pin&&
               (x.n.skill===pin.n.skill||x.n.path?.startsWith(pin.n.skill+'.'))&&next.points[x.k]))
               throw Error('此方案與保留技能衝突，請改選方案或解除保留。');
           }
         }else if(j.id===request.stage||request.full){
           try{next=planStage(j,before,opts)}catch(e){throw Error(j.name+' · '+e.message)}
         }
         const error=rules.validate(j.id,next.points);
         if(error||next.budget!==rules.cap(j.id)||!trees[j.id][next.branch])throw Error(error||'配點版本不符。');
         plans.set(j.id,next);
         changes.push({...diff(j.id,before,next),name:j.name});
       }
       return {plans,changes,refund:changes.some(x=>x.removed),changed:changes.some(x=>x.removed||x.added)};
     }catch(e){return {error:e.message}}
   }
   return {propose,nodes};
 }
 function mount({planner,trees,jobs,skills,version,read,apply}){
   const {propose,nodes}=create(planner,trees,jobs);
   const by=id=>document.getElementById(id),calc=()=>window.HansCalc?.quick();
   const presets=JSON.parse(by('quick-presets').textContent);
   const names=new Map(skills.map(s=>[s.id,s.name])),label=id=>names.get(id)||'待確認';
   const status=by('tal-quick-result'),dialog=document.createElement('dialog');
   dialog.id='tal-quick-dialog';dialog.setAttribute('aria-labelledby','qt-title');
   by('talents').append(dialog);
   dialog.innerHTML=`
     <div class="qt-top"><h2 id="qt-title">快速配點</h2><button type="button" class="btn" id="qt-close">關閉 ×</button></div>
     <div class="qt-body">
       <div class="qt-tabs" role="group" aria-label="配點方式">
         <button data-mode="node">補前置</button><button data-mode="path">支線點滿</button>
         <button data-mode="full">一鍵配滿</button><button data-mode="preset">推薦配點</button>
       </div>
       <p id="qt-intro"></p>
       <div class="qt-fields">
         <label>轉職<select id="qt-stage"></select></label>
         <label>天賦樹<select id="qt-tree"></select></label>
         <label id="qt-goal"><span>指定天賦</span><select id="qt-node"></select></label>
         <label>保留技能<select id="qt-pin"></select></label>
         <label class="qt-check"><input type="checkbox" id="qt-only">只留解鎖點</label>
       </div>
       <div class="qt-actions"><label class="qt-check"><input type="checkbox" id="qt-team"><span>套用方案招式</span></label>
         <button class="btn" id="qt-save">儲存目前配點</button></div>
       <div id="qt-hint" role="status"></div>
       <div class="qt-top"><strong>DPS 預估</strong><label>比較 <select id="qt-time" aria-label="比較秒數"><option>5 秒</option><option>10 秒</option><option selected>30 秒</option><option>60 秒</option></select></label></div>
       <div id="qt-current"></div>
       <details class="qt-evidence"><summary>事實與猜測 · 查看試算依據</summary>
         <p><b>事實</b> · <a href="https://ro.hans-webgametw.com/" target="_blank" rel="noopener noreferrer">HANS 遊戲</a> V${version} 公開技能及天賦資料。可從天賦樹與技能圖鑑核對技能名稱、基礎冷卻與分支說明。</p>
         <p><b>猜測（本機試算）</b> · 採目前裝備、插卡、能力值和遠征選牌，假設目標持續可命中。各秒數以開場至該秒的累計傷害除以秒數。卡片觸發、走位與實際結算可能不同，伺服器結果待確認。</p>
       </details>
       <div id="qt-options" role="group" aria-label="配點方案"></div>
       <div id="qt-changes"></div>
     </div>
     <div class="qt-bottom"><label class="qt-check"><input id="qt-refund" type="checkbox"><span></span></label>
       <div id="qt-cost" role="status"></div><button type="button" id="qt-apply" class="btn">套用配點</button></div>`;
   const $=id=>by('qt-'+id),field=id=>$(id).parentElement;
   const stage=$('stage'),tree=$('tree'),target=$('node'),pin=$('pin'),only=$('only'),team=$('team'),refund=$('refund');
   const add=(parent,tag,text,cls)=>{
     const node=document.createElement(tag);node.textContent=text;
     if(cls)node.className=cls;parent.append(node);return node;
   };
   const fill=(select,list,value)=>{
     select.replaceChildren(...list.map(([k,v])=>new Option(v,k)));
     if([...select.options].some(o=>o.value===String(value)))select.value=value;
   };
   const sum=(changes,key)=>changes.reduce((a,c)=>a+c[key],0);
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const dps=n=>Number.isFinite(n)?n.toLocaleString('zh-TW',{maximumFractionDigits:1}):'待確認';
   const hash=(s,active=s.job)=>planner.share(s.plans,s.job,active);
   const slots=job=>calc()?.getSlots(job)??null;
   const fingerprint=s=>JSON.stringify([s.job,hash(s),slots(s.job)]);
   const saved=new Map();
   let undo,base,stamp,mode,choices,index,baseline,token=0;
   function checkUndo(){
     status.hidden=!undo||undo.after!==fingerprint(read());
     if(!status.hidden)status.firstElementChild.textContent='已套用「'+undo.title+'」';
   }
   function loadSaved(hash,job){
     if(typeof hash!=='string'||hash.length>15000||!hash.startsWith('#talents?'))return;
     const data=planner.restore(hash);
     if(!data.error&&data.job===job&&data.plans.size===planner.family(job).length)return data;
   }
   function resume(state){
     close();saved.clear();undo=null;
     for(const {id} of jobs){
       const value=state?.saved?.[id];
       if(value&&loadSaved(value.hash,id))saved.set(id,value);
     }
     const last=state?.undo;
     if(last&&jobs.some(j=>j.id===last.job)&&loadSaved(last.before,last.job)&&typeof last.after==='string')undo=last;
   }
   status.lastElementChild.onclick=()=>{
     checkUndo();if(status.hidden)return;
     const prev=loadSaved(undo.before,undo.job);
     if(!prev||!calc()?.validSlots(undo.job,undo.slots))return;
     const old=undo;undo=null;
     apply(prev.plans,prev.active,old.key,old.slots,old.calculator);
     checkUndo();
   };
   function close(){token++;if(dialog.open)dialog.close()}
   $('close').onclick=close;
   dialog.oncancel=()=>{token++};
   function options(){
     const group=nodes(stage.value).filter(x=>x.i===+tree.value);
     const focus=stage.value===base.active&&+tree.value===base.branch?base.node:null;
     const primary=group.filter(x=>x.n.learn);
     const list=mode==='node'||!primary.length?group:primary;
     const scope=stage.value+'/'+tree.value+'/'+(mode==='node'?'node':'main');
     const current=list.find(x=>x.k===target.value&&target.dataset.scope===scope);
     const row=current||list.find(x=>x.n===focus)||list.find(x=>focus?.skill&&x.n.skill===focus.skill)||list[0];
     target.dataset.scope=scope;
     fill(target,list.map(x=>[x.k,(mode==='node'?'第 '+(x.n.row+1)+' 排 · ':'')+x.n.name]),row?.k);
     $('goal').firstElementChild.textContent=mode==='node'?'指定天賦':'主力技能／天賦';
     field('node').hidden=field('tree').hidden=mode==='preset';
     field('team').hidden=false;
     $('intro').textContent={
       node:'只改此轉。補齊前置與前排門檻，再替指定天賦加 1 點。',
       path:'只改此轉。點滿指定支線與必要前置。無分支時點滿指定天賦。',
       full:'一次配滿整條職業線。優先保留原配點，再補主力支線及可用天賦。',
       preset:'比較整套配點。第五章及遠征為方案來源，試算沿用目前裝備、插卡、選牌與目標。'
     }[mode];
     for(const btn of dialog.querySelectorAll('[data-mode]'))btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode));
     preview();
   }
   function stages(){
     const id=stage.value,learn=nodes(id).filter(x=>x.n.learn);
     fill(tree,trees[id].map((b,i)=>[i,b.name]),base.plans.get(id)?.branch??0);
     fill(pin,[['','不指定'],...learn.map(x=>[x.k,x.n.name+' · '+trees[id][x.i].name])],'');
     field('pin').hidden=!learn.length;only.checked=false;
     options();
   }
   function candidates(){
     const id=stage.value,t=target.value,row=nodes(id).find(x=>x.k===t),b=trees[id][+tree.value];
     const req={stage:id,pin:pin.value,onlyUnlock:only.checked};
     const list=[];
     function route(r,branch,full){
       const skill=r.n.skill||r.n.path?.split('.')[0];
       const paths=Object.entries(branch.paths||{}).filter(([k])=>k.startsWith(skill+'.'));
       function push(path,title){
         const cap=branch.nodes.filter(n=>path&&n.path===path).at(-1);
         const info=cap?cap.name+' · '+(cap.desc||'效果待確認'):r.n.desc||'';
         list.push({title,info,skill,key:r.k,stage:id,request:{...req,target:r.k,path,full}});
       }
       if(paths.length)for(const [k,v] of paths)push(k,(k.endsWith('.a')?'左線':'右線')+' · '+v);
       else push(null,r.n.name+'點滿');
     }
     if(mode==='preset'){
       const items=presets.filter(x=>x.job===base.job);
       if(!items.length){
         const primary=nodes(id).filter(x=>x.n.learn&&x.i===+tree.value);
         for(const x of primary.length?primary:[row])route(x,b,true);
         field('tree').hidden=false;
         $('intro').textContent='此職業尚無專屬六招方案。依選定天賦樹比較配滿各支線，推薦目前設定下 DPS 較高的可行方案。';
       }
       const mine=saved.get(base.job);
       if(mine)items.push({...mine,title:'我的配點'});
       for(const item of items){
         const restored=loadSaved(item.hash,base.job);
         const title=(item.stage?item.stage.startsWith('raid')?'遠征 · ':'第五章 · ':'')+item.title;
         if(!restored||!calc()?.validSlots(base.job,item.slots)){list.push({title,error:'方案版本或技能待確認。'});continue}
         list.push({title,stage:restored.active,slots:item.slots,skill:item.slots?.find(Boolean),
           request:{...req,preset:restored.plans}});
       }

     }else if(mode==='node'){
       list.push({title:row.n.name,skill:row.n.skill,key:t,stage:id,info:row.n.desc,
         request:{...req,target:t,onlyNode:true}});
     }else route(row,b,mode==='full');
     return list;
   }
   function preview(){
     const mine=++token;
     field('only').hidden=!pin.value;
     if(!pin.value)only.checked=false;
     choices=[];refund.checked=false;field('refund').hidden=true;
     $('apply').disabled=true;$('cost').textContent='預覽中…';
     for(const id of ['options','changes','current','hint'])$(id).replaceChildren();
     // Let the dialog paint before simulating the independent candidate builds.
     setTimeout(()=>{
       if(mine!==token||!dialog.open)return;
       const api=calc(),job=base.job,live=api?.live(job)||[],original=slots(job);
       const simulate=(plans,ids)=>api?.preview(job,ids,s=>planner.effects(plans,job,s))||{error:'試算尚未就緒。'};
       const automatic=plans=>api?.autoSlots(job,s=>planner.effects(plans,job,s))||[];
       baseline=simulate(base.plans,live.some(Boolean)?live:original||automatic(base.plans));
       choices=candidates();
       field('team').hidden=!choices.some(c=>c.slots?.length||c.skill);
       field('team').lastElementChild.textContent=mode==='preset'&&choices.some(c=>c.slots?.length)?
         '同步套用方案招式':'改用指定主力招式';
       for(const c of choices){
         if(c.error)continue;
         const result=propose(base.plans,job,c.request);
         Object.assign(c,result);
         if(c.error)continue;
         c.next=original;
         if(team.checked&&c.slots)c.next=c.slots;
         else if(team.checked&&c.skill&&api?.validSlots(job,[c.skill])){
           const blades=['rolling_cutter','cross_ripper_slasher'];
           c.next=[c.skill];
           const other=blades.find(id=>id!==c.skill);
           if(job==='guillotine_cross'&&blades.includes(c.skill)&&planner.effects(c.plans,job,skills.find(s=>s.id===other)).learned)c.next.push(other);
         }
         c.rosterChanged=!same(c.next,original);
         c.ids=c.next||automatic(c.plans);
         c.sim=simulate(c.plans,c.ids);
         if(c.skill&&!c.ids.includes(c.skill))c.focus=simulate(c.plans,[c.skill]).profiles?.[0];
       }
       display();
     },20);
   }
   function display(){
     const i=$('time').selectedIndex;
     const best=choices.filter(c=>c.sim?.run&&!c.sim.skipped.length)
       .sort((a,b)=>b.sim.run.dps[i]-a.sim.run.dps[i]);
     const winner=best.length>=2&&best[0].sim.run.dps[i]>best[1].sim.run.dps[i]?best[0]:null;
     const current=$('current'),options=$('options');
     current.replaceChildren();options.replaceChildren();
     const before=baseline.run?.dps[i];
     add(current,'strong','目前 '+$('time').value+' · '+dps(before)+' DPS');
     add(current,'small',baseline.error||baseline.target||'目標待確認');
     if(baseline.skipped?.length)add(current,'small','目前未計入 · '+baseline.skipped.join('、'));
     choices.forEach((c,j)=>{
       const btn=add(options,'button','','qt-card');
       btn.type='button';btn.disabled=!!c.error;btn.onclick=()=>choose(j);
       add(btn,'strong',c.title);
       if(c.error){add(btn,'span',c.error,'qt-warning');return}
       const {run,card,profiles,error}=c.sim;
       if(c===winner)add(btn,'b',$('time').value+' 推薦','qt-tag');
       if(c.info)add(btn,'small',c.info);
       const main=c.focus||profiles?.find(p=>p.skill===c.skill);
       if(c.skill==='adoramus'&&c.plans.get('arch_bishop')?.points['0:s1af']&&c.plans.get('arch_bishop').points['0:s1a1']===2)
         add(btn,'small','事實 · 基礎 4 段，第二篇詩篇滿點再加 2 段，雙重讚頌連放兩輪。');
       if(main){
         add(btn,'span',label(main.skill)+' · '+main.count+' 段'+
           (main.castChance===1?' × 2 輪，共 '+main.count*2+' 段':' · 雙重 '+dps(main.castChance*100)+'%'));
         add(btn,'small','施放週期 '+Number(main.cycle.toFixed(2))+' 秒'+(c.focus?' · 不在上場名單':''));
       }
       add(btn,'small','投入 '+sum(c.changes,'added')+' 點 · 退回 '+sum(c.changes,'removed')+' 點');
       if(error||!run){add(btn,'span',error||'沒有可試算的招式 · DPS 待確認');return}
       run.horizons.forEach((h,k)=>{
         const line=add(btn,'span','',k===i?'qt-line qt-main':'qt-line');
         add(line,'span',h+' 秒');add(line,'b',dps(run.dps[k]));
       });
       if(before>0){
         const change=(run.dps[i]/before-1)*100;
         add(btn,'span','較目前 '+(change>0?'+':'')+dps(change)+'%',change<0?'qt-warning':'qt-gain');
       }
       if(run.totals[i]>0)add(btn,'small','技能等 '+dps(100-card[i])+'% · 卡片 '+dps(card[i])+'%');
       if(c.sim.skipped.length)add(btn,'small','部分技能未計入','qt-warning');
     });
     choose(Math.max(0,choices.indexOf(winner||choices.find(c=>!c.error&&!c.refund)||choices.find(c=>!c.error))));
   }
   function choose(j){
     index=j;
     [...$('options').children].forEach((btn,k)=>btn.setAttribute('aria-pressed',String(j===k&&!btn.disabled)));
     const c=choices[j],area=$('changes');area.replaceChildren();
     refund.checked=false;field('refund').hidden=!c?.refund;
     if(!c||c.error){$('apply').disabled=true;$('cost').textContent='沒有可套用方案';return}
     if(c.refund)field('refund').lastElementChild.textContent='同意退回 '+sum(c.changes,'removed')+' 點並重新分配';
     add(area,'strong',c.title+' · 變更明細');
     add(area,'p',(c.rosterChanged?'將同步設定招式':c.next?'沿用目前招式':'自動選招')+' · '+(c.ids.filter(Boolean).map(label).join('、')||'尚未選招'));
     if(c.sim.skipped?.length)add(area,'p','尚未學習或效果待確認，未計入 · '+c.sim.skipped.join('、'),'qt-warning');
     for(const row of c.changes){
       const detail=add(area,'details','');
       add(detail,'summary',row.name+' '+row.spent+' / '+row.budget+' · 剩 '+(row.budget-row.spent)+' 點');
       const show=x=>x.tree+'／'+x.name+' '+x.from+' → '+x.to;
       const minus=row.changes.filter(x=>x.to<x.from);
       if(minus.length){detail.open=true;add(detail,'p','退回 · '+minus.map(show).join('、'),'qt-warning')}
       const plus=row.changes.filter(x=>x.to>x.from);
       if(plus.length)add(detail,'p','投入 · '+plus.map(show).join('、'),'qt-gain');
       if(row.same.length)add(detail,'p','保留 · '+row.same.map(x=>x.name+' '+x.to).join('、'));
       if(!row.spent&&!row.removed)add(detail,'p','尚未配點');
     }
     add(area,'small','按目前面板與實戰設定估算。技能等包含普攻及持續傷害。未確認的效果不計入，推薦僅比較本頁可完整試算的方案。');
     const after=sum(c.changes,'spent'),before=after-sum(c.changes,'added')+sum(c.changes,'removed');
     $('cost').textContent=c.changed||c.rosterChanged?'目前已用 '+before+' → 套用後 '+after+' / '+sum(c.changes,'budget')+' 點':'與目前相同';
     if(c.sim.skipped?.length)add($('cost'),'div',c.sim.skipped.length+' 招未計入，請查看明細','qt-warning');
     if(c.rosterChanged)add($('cost'),'div','同步更換上場招式','qt-gain');
     enable();
   }
   function enable(){
     const c=choices[index];
     $('apply').disabled=!c||!!c.error||!c.changed&&!c.rosterChanged||c.refund&&!refund.checked;
   }
   refund.onchange=enable;
   $('apply').onclick=()=>{
     const c=choices[index],s=read();
     if($('apply').disabled||!c||c.error||c.refund&&!refund.checked)return;
     if(stamp!==fingerprint(s)||!calc()?.validSlots(base.job,c.next)){
       $('cost').textContent='配置已變更，請重新開啟。';$('apply').disabled=true;return;
     }
     undo={job:s.job,before:hash(s,s.active),calculator:s.calculator,slots:slots(s.job),
       key:s.node&&planner.key(s.branch,s.node),title:c.title,
       after:JSON.stringify([s.job,hash({...s,plans:c.plans}),c.next])};
     close();apply(c.plans,c.stage,c.key,c.next,s.job);checkUndo();
   };
   $('save').onclick=()=>{
     const value={hash:hash(base,base.active),slots:slots(base.job)||calc()?.live(base.job)||[]};
     if(!value.slots.some(Boolean))value.slots=null;
     saved.set(base.job,value);window.HansApp?.remember();
     if(mode==='preset')preview();
     $('hint').textContent='已儲存本職業的「我的配點」，可從推薦配點取回。';
   };
   $('time').onchange=()=>{if(choices.length)display()};
   for(const btn of dialog.querySelectorAll('[data-mode]'))btn.onclick=()=>{
     mode=btn.dataset.mode;team.checked=mode==='preset'&&!slots(base.job);options();
   };
   stage.onchange=stages;tree.onchange=options;
   for(const input of [pin,target,only,team])input.onchange=preview;
   function open(modeOverride){
     base=read();stamp=fingerprint(base);
     const line=planner.family(base.job);
     $('title').textContent='快速配點 · '+line.at(-1).name;
     fill(stage,line.map(j=>[j.id,j.name]),base.active);
     target.dataset.scope='';
     mode=modeOverride||(base.node?.path||base.node?.learn?'path':'node');
     team.checked=false;
     dialog.showModal();dialog.querySelector('.qt-body').scrollTop=0;
     stages();
   };
   by('tal-quick').onclick=()=>open();
   return {openNode:()=>open('node'),checkUndo,close,resume,snapshot:()=>({saved:Object.fromEntries(saved),undo})};
 }
 return {create,mount};
})();
if(typeof module==='object'&&module.exports)module.exports=HansQuickTalents;
