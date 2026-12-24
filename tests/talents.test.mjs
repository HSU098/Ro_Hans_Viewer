import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import createPlanner from '../site/talents.js';
const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8');
const {jobs,skills,version}=JSON.parse(read('skills.json'));
const trees=JSON.parse(read('talents.json'));
const p=createPlanner(trees,jobs,version);
test('讚美詩班 41 點分成讚頌 10 點、讚美詩 1 點與通用被動 30 點，烙印承傷獨立',()=>{
 const plan=p.empty('arch_bishop');
 for(const n of trees.arch_bishop[0].nodes){
   if(['s1','s2','p0','p1','p2','p3','p4','p5','s1b1','s1b2','s1b3'].includes(n.id))plan.points[p.key(0,n)]=n.max;
 }
 assert.equal(p.rules.validate(plan.job,plan.points),'');
 const {total,groups}=p.branchSummary(plan);
 assert.equal(total,41);
 assert.deepEqual(groups.map(g=>[g.id,g.points,g.learn]),[['adoramus',10,1],['lauda_ramus',1,1],['',30,0]]);
 assert.equal(groups[0].path,'輝煌讚頌');
 assert.deepEqual(groups[0].stats,[{label:'傷害',amount:'+24%'},{label:'暴擊傷害',amount:'+30%'}]);
 assert.deepEqual(groups[0].notes,[{type:'條件',name:'罪人烙印',count:3,text:'受擊目標承傷 +15%（4 秒）'}]);
 assert.deepEqual(groups[2].stats.map(s=>s.label+s.amount),['暴擊率+5%','急速+10%','暴擊傷害+30%','傷害+10%','範圍+10%','雙重施放率+7.5%']);
});
test('每個節點的投入都歸到一個已知技能或通用被動，強化節點的說明保留在效果或備註中',()=>{
 const known=new Set(skills.map(s=>s.id));
 for(const [job,branches] of Object.entries(trees))for(const [branch,b] of branches.entries()){
   for(const n of b.nodes){
     const plan={job,branch,points:{[p.key(branch,n)]:n.max}};
     const summary=p.branchSummary(plan),[g]=summary.groups;
     const label=job+' '+branch+' '+n.id;
     assert.equal(summary.groups.length,1,label);
     assert.equal(summary.total,n.max,label);
     assert.equal(g.points,n.max,label);
     assert.ok(!g.id||known.has(g.id),label);
     assert.ok(n.learn||g.notes.length||g.stats.length,label);
     for(const stat of g.stats)assert.doesNotMatch(stat.amount,/NaN|Infinity|undefined/,label);
   }
 }
});
test('分支合計只加總同一組的同名同單位常駐效果，保留條件、未取整數值及待確認項',()=>{
 const first=(job,branch,points)=>p.branchSummary({job,branch,points}).groups[0];
 const holy=first('acolyte',0,{'0:divine_protection':5,'0:basilica':3,'1:crucis_dmg':2});
 assert.equal(holy.points,8);
 assert.equal(holy.stats.find(x=>x.label==='最大 HP').amount,'+20');
 assert.equal(holy.notes[0].text,'治癒術回復自身 HP 時，最大 HP +12，持續 4 秒');
 const right=first('arch_bishop',0,{'0:s1b1':3,'0:s1bf':1});
 assert.deepEqual(right.stats,[{label:'傷害',amount:'+134%'},{label:'範圍',amount:'+40%'}]);
 assert.equal(first('arch_bishop',2,{'2:p0':5,'2:p3':5,'2:p8':5}).stats[0].amount,'+27.5%');
 assert.equal(first('wizard',2,{'2:s1a2':3}).stats[0].amount,'+20%');
 const converted=first('wizard',2,{'2:s1bf':1});
 assert.deepEqual(converted.stats,[{label:'傷害',amount:'+200%'}]);
 assert.equal(converted.notes[0].type,'轉換');
 assert.equal(first('swordsman',2,{'2:shield_bash_dmg':3}).notes[0].text,'需裝備盾牌，傷害 +18%');
 assert.equal(first('hunter',0,{'0:steel_crow':3}).notes[0].text,'閃電衝擊造成流血，在 3 秒內追加該次傷害的 45%');
 assert.equal(first('thief',0,{'0:venom_mix':1}).notes[0].type,'待確認');
});
test('技能頁內嵌 40 職業的 118 棵樹及 3013 個節點，技能、座標與名稱能對應',()=>{
 const html=read('skills.html');
 assert.deepEqual(JSON.parse(html.match(/id="talent-data">([\s\S]*?)<\/script>/)[1]),trees);
 assert.deepEqual(Object.keys(trees).sort(),jobs.map(j=>j.id).sort());
 const branches=Object.values(trees).flat(),nodes=branches.flatMap(b=>b.nodes);
 assert.equal(branches.length,118);
 assert.equal(nodes.length,3013);
 assert.equal(nodes.filter(n=>n.learn).length,182);
 for(const {nodes} of branches){
   assert.equal(new Set(nodes.map(n=>n.row+'-'+n.col)).size,nodes.length);
   for(const n of nodes){
     assert.ok(n.name&&Number.isInteger(n.row)&&Number.isInteger(n.col));
     if(n.skill)assert.ok(skills.some(s=>s.id===n.skill));
     for(const id of n.req)assert.ok(nodes.some(x=>x.id===id));
   }
 }
});
test('技能圖示對齊 246 個技能、118 個分支及 3013 個節點，學習節點沿用主動技能圖示',()=>{
 const icons=JSON.parse(read('skill-icons.json'));
 assert.equal(icons.version,version);
 assert.equal(Object.keys(icons.skills).length,246);
 assert.deepEqual(Object.keys(icons.skills).sort(),skills.map(s=>s.id).sort());
 assert.deepEqual(Object.keys(icons.trees).sort(),Object.keys(trees).sort());
 const key=/^[a-z0-9_]+$/;
 for(const icon of Object.values(icons.skills))assert.match(icon,key);
 let branches=0,nodes=0,learned=0;
 const nodeIcons=new Set();
 for(const [job,list] of Object.entries(trees)){
   assert.equal(icons.trees[job].length,list.length,job);
   for(const [index,branch] of list.entries()){
     const image=icons.trees[job][index];
     assert.match(image.icon,key);
     assert.deepEqual(Object.keys(image.nodes).sort(),branch.nodes.map(n=>n.id).sort(),job+'/'+index);
     branches++;
     for(const node of branch.nodes){
       const icon=image.nodes[node.id];
       assert.match(icon,key);
       nodeIcons.add(icon);
       nodes++;
       if(node.learn){
         assert.equal(icon,icons.skills[node.skill],job+'/'+index+'/'+node.id);
         learned++;
       }
     }
   }
 }
 assert.equal(branches,118);
 assert.equal(nodes,3013);
 assert.equal(learned,182);
 assert.equal(nodeIcons.size,1441);
 assert.equal(icons.skills.bash,'sm_bash');
 assert.equal(icons.trees.swordsman[0].nodes.sword_mastery,'sm_sword');
 assert.equal(icons.trees.super_novice[0].icon,'sl_supernovice');
});
test('技能頁內嵌的圖示資料與同版 JSON 一致',()=>{
 const scripts=[...read('skills.html').matchAll(/<script\b[^>]*\bid="skill-icons"[^>]*>([\s\S]*?)<\/script>/g)];
 assert.equal(scripts.length,1);
 const embedded=JSON.parse(scripts[0][1]);
 assert.equal(embedded.version,version);
 assert.deepEqual(embedded,JSON.parse(read('skill-icons.json')));
});
function talentPage(hash='#talents',small=false,local){
 const html=read('skills.html'),elements=new Map();
 function element(tag){
   const classes=new Set();
   return {tag,children:[],dataset:{},parentElement:{},clientWidth:480,offsetWidth:64,offsetHeight:80,
     get offsetLeft(){return Number(this.style.gridArea.split('/')[1])*74},
     get offsetTop(){return Number(this.style.gridArea.split('/')[0])*92},
     style:{setProperty(k,v){this[k]=v}},
     classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k)},contains:k=>classes.has(k)},
     setAttribute(k,v){this[k]=v},get lastChild(){return this.children.at(-1)},
     append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items}};
 }
 for(const [,id] of html.matchAll(/\bid="([\w-]+)"/g))elements.set(id,element('div'));
 for(const [,id,json] of html.matchAll(/<script type="application\/json" id="([^"]+)">([\s\S]*?)<\/script>/g))elements.get(id).textContent=json;
 const by=id=>elements.get('tal-'+id);
 const calcLink=html.match(/<a href="([^"]+)" id="tal-calc">([^<]+)<\/a>/);
 by('calc').href=calcLink[1];by('calc').textContent=calcLink[2];
 const location=new URL(hash,'https://example.invalid/skills.html');
 const ctx={window:{addEventListener(){},matchMedia:()=>({matches:small})},location,URL,URLSearchParams,
   Option:class{constructor(text,value){this.text=text;this.value=value}},
   history:{replaceState(_,title,url){location.hash=url}},
   navigator:{clipboard:{async writeText(url){ctx.copied=url}}},
   HansPortraits:{mount(holder,info){holder.image=info.path;return true}},
   document:{getElementById:id=>elements.get(id),createElement:element,createElementNS:(_,tag)=>element(tag)}};
 ctx.window.HansApp={
   register(name,mount){assert.equal(name,'skills');mount()},
   persist(name,save,restore){assert.equal(name,'talents');ctx.snapshot=save;ctx.resume=restore;if(local)restore(local)}
 };
 runInNewContext(read('talent-rules.js')+'\n'+read('talents.js'),ctx);
 const api=ctx.window.HansTalents;
 api.activate();
 const choose=(e,v)=>{e.value=String(v);e.onchange()};
 const stage=i=>by('stages').children[i];
 const panel=i=>by('panels').children[i];
 const board=i=>panel(i).children.find(e=>e.className==='tal-board');
 const node=(i,name)=>{
   const target=board(i).children.find(e=>e['aria-label']===name+' 配點');
   assert.ok(target,name);
   assert.equal(target.children.length,1);
   const [select]=target.children,rank=select.lastChild;
   assert.equal(rank.className,'tal-rank');
   const add=()=>{
     select.onclick();
     assert.equal(by('plus')['aria-label'],name+' 加 1 點');
     assert.equal(by('minus')['aria-label'],name+' 退 1 點');
     assert.equal(by('plus').disabled,false);
     by('plus').onclick();
   };
   return {target,select,rank,add};
 };
 return {by,api,ctx,choose,stage,panel,board,node};
}
test('技能強化合計即時跟著配點、退點、復原、清空、分支與進度還原，手機和全轉預設收合',()=>{
 const {by,stage,node,panel,ctx}=talentPage();
 assert.equal(by('summary').open,false);
 stage(2).children[0].onclick();
 assert.equal(by('summary').open,true);
 assert.equal(by('scope').textContent,'大主教 · 讚美詩班');
 const count=()=>by('count').textContent;
 assert.equal(count(),'0 點');
 node(2,'主教洞察').select.onclick();
 by('max').onclick();
 assert.equal(count(),'5 點');
 by('minus').onclick();
 assert.equal(count(),'4 點');
 const restored=talentPage('#talents',true,ctx.snapshot());
 assert.equal(restored.by('count').textContent,'4 點');
 assert.equal(restored.by('summary').open,false);
 const branches=panel(2).children.find(x=>x.className==='tal-branches');
 branches.children[1].onclick();
 assert.equal(count(),'0 點');
 assert.equal(by('scope').textContent,'大主教 · 審判庭');
 branches.children[0].onclick();
 panel(2).children[0].children.find(x=>x['aria-label']==='大主教 重置').onclick();
 assert.equal(count(),'0 點');
 panel(2).children[0].children.find(x=>x['aria-label']==='大主教 復原').onclick();
 assert.equal(count(),'4 點');
 by('all').onclick();
 assert.equal(by('summary').open,false);
});
test('從單段試算前往配點時直接選中指定技能，無須等待畫面捲動',()=>{
 const {api,ctx,by}=talentPage();
 ctx.requestAnimationFrame=()=>{};
 api.focus('acolyte','signum_crucis');
 api.activate();
 const selectedName=()=>by('info').children.find(e=>e.className==='tal-heading').children[0].textContent;
 assert.equal(selectedName(),'烈焰十字');
 assert.equal(api.job(),'acolyte');
 const job=get('round_trip').job;
 api.focus(job,'round_trip');
 api.activate();
 assert.equal(selectedName(),'往返射擊');
 assert.equal(api.job(),job);
});
test('一轉試算調整天賦保留一轉倍率，改選三轉才換用該職業',()=>{
 const {api,stage,ctx}=talentPage();
 api.useJob('acolyte');
 api.activate();
 assert.equal(api.job(),'acolyte');
 ctx.location.hash=api.link();
 api.activate();
 assert.equal(api.job(),'acolyte');
 stage(2).children[0].onclick();
 assert.equal(api.job(),'arch_bishop');
});
test('烈焰十字標明天使之光每跳傷害，未配點也能比較下一點和點滿，試算連結沿用三轉職業',()=>{
 const {by,node,panel,ctx}=talentPage();
 const calls=[];
 ctx.window.HansCalc={requestStrike:(...args)=>{calls.push(args);return false}};
 panel(0).children.find(e=>e.className==='tal-branches').children[1].onclick();
 const crucis=node(0,'烈焰十字');
 crucis.select.onclick();
 const detail=()=>by('info').children.find(el=>el.tag==='p').textContent;
 const bonus=()=>by('info').children.find(el=>el.className==='tal-sum')?.textContent;
 assert.equal(detail(),'「天使之光」法陣每跳傷害，每點 +6%');
 assert.equal(bonus(),'天賦累計 · 傷害 0% → 下一點 +6% → 點滿 +30%');
 assert.equal(by('calc').textContent,'估算天使之光單段傷害 →');
 assert.equal(by('calc').href,'#calculator');
 assert.equal(by('calc').onclick(),undefined);
 assert.deepEqual(calls,[['arch_bishop','signum_crucis']]);
 crucis.add();
 assert.equal(bonus(),'天賦累計 · 傷害 +6% → 下一點 +12% → 點滿 +30%');
 by('max').onclick();
 assert.equal(bonus(),'天賦累計 · 傷害 +30%');
 node(0,'聖化大地').select.onclick();
 assert.match(detail(),/「天使之光」、天使之淚與生命泉源/);
 assert.equal(bonus(),'天賦累計 · 持續時間 0% → 下一點 +15% → 點滿 +45%');
 node(0,'犧牲祈福').select.onclick();
 assert.equal(bonus(),'天賦累計 · 詠唱速度 0 → 下一點 +5 → 點滿 +15');
 assert.equal(by('calc').onclick,null);
 assert.equal(by('calc').textContent,'查看單次技能傷害 →');
 assert.equal(by('skill').hidden,true);
});
test('天賦說明保留裝備限制，不從名稱或路線猜測實際強化的技能',()=>{
 const {by,node,panel,choose}=talentPage();
 const branch=(i,j)=>panel(i).children.find(e=>e.className==='tal-branches').children[j].onclick();
 const detail=()=>by('info').children.find(el=>el.tag==='p').textContent;
 choose(by('job'),'rune_knight');
 node(0,'進階狂擊').select.onclick();
 assert.equal(detail(),'「狂擊」每投入 1 點，技能傷害 +6%');
 branch(0,2);
 node(0,'盾牌打擊').select.onclick();
 assert.equal(detail(),'「盾擊」需裝備盾牌，每點傷害 +6%');
 assert.equal(by('skill').href,'#skill-shield_bash');
 branch(1,2);
 node(1,'反刺').select.onclick();
 assert.match(by('info').children[0].textContent,/反擊.*路線/);
 assert.equal(detail(),'受擊後 3 秒內，每點普通攻擊傷害 +10%');
 assert.equal(by('calc').onclick,null);
 choose(by('job'),'warlock');
 branch(0,1);
 node(0,'暴風雪').select.onclick();
 assert.match(detail(),/^「冰凍術」命中時/);
 assert.equal(by('calc').textContent,'估算冰凍術單段傷害 →');
});
test('聖化大地只將已核對的法陣持續時間加成傳給天使之光，不混入每跳傷害',()=>{
 const points={'1:demon_bane':5,'1:holy_dmg':5,'1:crucis_dmg':5,'1:holy_cd':3,'1:crucis_area':3,
   '1:decagi_area':2,'1:lex_divina':2,'1:crucis_dur':3};
 const plans=new Map([['acolyte',{...p.empty('acolyte'),branch:1,points}]]);
 const field=p.effects(plans,'arch_bishop',get('signum_crucis'));
 near(field.fieldDuration,.45);near(field.dmg,.3);
 assert.ok(field.applied.includes('聖化大地 3 點'));
 assert.equal(p.effects(plans,'arch_bishop',get('aqua_benedicta')).fieldDuration,undefined);
 assert.equal(field.openingTalent,undefined);
 points['1:holy_count']=2;points['1:divine_judgement']=1;
 assert.equal(p.effects(plans,'arch_bishop',get('signum_crucis')).openingTalent,'神聖審判');
 assert.equal(p.effects(plans,'arch_bishop',get('holy_light')).openingTalent,undefined);
});
test('各種縮放均用圖示與角標，選取不加點，詳細說明可展開及收合',()=>{
 const {by,node}=talentPage();
 const box=by('info').parentElement;
 box.dataset={};
 for(const zoom of ['scale','out','out','in','in','in','in']){
   by(zoom).onclick();
   const {select,rank}=node(2,'讚頌');
   assert.deepEqual(select.children.map(el=>el.className),['tal-icon','tal-rank']);
   assert.match(select['aria-label'],/^讚頌 0\/1/);
   select.onclick();
   assert.equal(rank.textContent,'0/1');
 }
 by('more').onclick();
 assert.equal(box.dataset.expanded,'true');
 assert.equal(by('more')['aria-expanded'],'true');
 by('more').onclick();
 assert.equal(box.dataset.expanded,'false');
 assert.equal(by('more')['aria-expanded'],'false');
});
test('三轉選單只列 16 職，保留各轉進度，取消等級選單並固定 50、50、70 點',()=>{
 const {by,choose,panel,stage,api,ctx,node}=talentPage();
 const options=by('job').children.map(o=>o.value);
 assert.equal(options.length,16);
 assert.deepEqual(options,jobs.filter(j=>j.stage===3).map(j=>j.id));
 choose(by('job'),'arch_bishop');
 assert.equal(by('path').textContent,'服事 → 祭司 → 大主教');
 assert.equal(by('panels').children.length,3);
 assert.equal(by('all')['aria-pressed'],'true');
 assert.deepEqual([0,1,2].map(i=>panel(i)['aria-label']),['服事天賦樹','祭司天賦樹','大主教天賦樹']);
 assert.ok([0,1,2].every(i=>!panel(i).hidden));
 const caps=()=>by('stages').children.map((card,i)=>{
   assert.equal(card.children.length,1);
   const tab=stage(i).children[0];
   assert.equal(tab.tag,'button');
   assert.equal(tab.lastChild.tag,'progress');
   assert.equal(tab.children[2].textContent,'0 / '+tab.lastChild.max);
   return tab.lastChild.max;
 });
 assert.deepEqual(caps(),[50,50,70]);
 assert.equal(by('total').textContent,'合計 0 / 170 點');
 for(const id of ['kagerou','rebellion']){
   choose(by('job'),id);
   assert.deepEqual(caps(),[50,70]);
   assert.equal(by('total').textContent,'合計 0 / 120 點');
 }
 api.useJob('super_novice');ctx.location.hash='#talents';api.activate();
 assert.deepEqual(caps(),[50]);
 assert.equal(by('total').textContent,'合計 0 / 50 點');
 for(const name of ['初心者韌性','破格收尾']){
   const talent=node(0,name);
   talent.select.onclick();
   assert.equal(by('plus').disabled,true);
   assert.match(by('reason').textContent,/前排需先投入 5[05] 點，本轉固定 50 點/);
   assert.equal(by('max').disabled,true);
 }
});
test('各轉獨立加減點與復原，檢查前置及重置，更新不重建節點',()=>{
 const {by,choose,panel,node,stage}=talentPage();
 choose(by('job'),'arch_bishop');
 const {target,select,rank}=node(0,'神聖療癒');
 const minus=by('minus'),plus=by('plus');
 const next=node(0,'廣域脈衝');
 assert.equal(select.tag,'button');
 assert.match(select.children[0].image,/^icons\/[a-z0-9_-]+\.png$/);
 assert.equal(select['aria-pressed'],'false');
 next.select.onclick();assert.equal(plus.disabled,true);
 select.onclick();
 assert.equal(plus.disabled,false);assert.equal(minus.disabled,true);
 plus.onclick();plus.onclick();minus.onclick();
 assert.equal(rank.textContent,'1/5');assert.equal(select['aria-pressed'],'true');
 assert.equal(by('balance').textContent,'剩餘 49 點');
 by('max').onclick();assert.equal(plus.disabled,true);
 next.add();
 select.onclick();
 assert.equal(minus.disabled,true);
 assert.equal(stage(0).children[0].lastChild.value,6);
 node(1,'光耀之堂').add();
 assert.equal(by('balance').textContent,'剩餘 49 點');
 node(2,'讚頌').add();
 assert.equal(by('balance').textContent,'剩餘 69 點');
 assert.equal(by('total').textContent,'合計 8 / 170 點');
 const action=(i,label)=>panel(i).children[0].children.find(e=>e['aria-label']===label).onclick();
 action(0,'服事 復原');
 assert.equal(minus.disabled,false);assert.equal(rank.textContent,'5/5');
 assert.ok(node(0,'神聖療癒').target===target&&by('plus')===plus);
 action(1,'祭司 重置');
 assert.equal(node(1,'光耀之堂').rank.textContent,'0/1');
 assert.equal(node(2,'讚頌').rank.textContent,'1/1');
 assert.equal(by('total').textContent,'合計 6 / 170 點');
 action(1,'祭司 復原');
 assert.equal(by('total').textContent,'合計 7 / 170 點');
});
test('窄螢幕可切換單轉與全轉，縮放有上下限且不改變配點',()=>{
 const {by,stage,panel,node,api}=talentPage('#talents',true);
 const visible=()=>[0,1,2].filter(i=>!panel(i).hidden);
 assert.deepEqual(visible(),[2]);
 stage(1).children[0].onclick();assert.deepEqual(visible(),[1]);
 node(1,'光耀之堂').add();
 by('all').onclick();assert.deepEqual(visible(),[0,1,2]);
 const before=api.link();
 by('out').onclick();by('out').onclick();
 assert.equal(by('scale').textContent,'75%');
 assert.equal(by('out').disabled,true);
 assert.equal(by('panels').style['--zoom'],'0.75');
 for(let i=0;i<4;i++)by('in').onclick();
 assert.equal(by('panels').style['--zoom'],'1.3');
 assert.equal(by('in').disabled,true);
 by('scale').onclick();
 assert.equal(by('scale').textContent,'100%');
 assert.equal(by('panels').style['--zoom'],'1');
 assert.equal(api.link(),before);
});
test('所有分支共 525 條前置線及 1288 條路線，SVG 反映配點與退點',()=>{
 const counts={required:0,route:0};
 for(const branch of Object.values(trees).flat()){
   const edges=p.connections(branch);
   assert.equal(new Set(edges.map(e=>e.from+'>'+e.to)).size,edges.length);
   for(const edge of edges){
     const from=branch.nodes.find(n=>n.id===edge.from),to=branch.nodes.find(n=>n.id===edge.to);
     assert.ok(from&&to);
     if(edge.kind==='required')assert.ok(to.req.includes(from.id));
     else{
       assert.ok(from.path&&from.path===to.path&&from.row<to.row);
       assert.ok(!branch.nodes.some(n=>n.path===from.path&&from.row<n.row&&n.row<to.row));
     }
     counts[edge.kind]++;
   }
 }
 assert.deepEqual(counts,{required:525,route:1288});
 const {board,node,by}=talentPage();
 const svg=board(2).children.find(e=>e.tag==='svg');
 const paths=svg.children.filter(e=>e.tag==='path');
 const edges=p.connections(trees.arch_bishop[0]);
 assert.deepEqual(paths.map(el=>el['data-kind']),edges.map(e=>e.kind));
 assert.ok(paths.every(el=>/^M[\d.]+ [\d.]+(?: H[\d.]+)? V[\d.]+$/.test(el.d)));
 const edge=paths[edges.findIndex(e=>e.from==='s1'&&e.to==='s1a1')];
 assert.equal(edge.classList.contains('open'),false);
 const skill=node(2,'讚頌');
 assert.equal(edge['marker-end'],'url(#tal-arrow-arch_bishop-off)');
 skill.add();assert.equal(edge.classList.contains('open'),true);
 assert.equal(edge['marker-end'],'url(#tal-arrow-arch_bishop-on)');
 by('minus').onclick();assert.equal(edge.classList.contains('open'),false);
});
test('同排前置從相向的兩側直連，跨欄分支由右側轉向下一排',()=>{
 const {api,panel,board,ctx}=talentPage();
 function paths(i){
   return board(i).children.find(e=>e.tag==='svg').children.filter(e=>e.tag==='path');
 }
 const fork=paths(2)[p.connections(trees.arch_bishop[0]).findIndex(e=>e.from==='s1'&&e.to==='s1b1')];
 assert.match(fork.d,/^M[\d.]+ [\d.]+ H[\d.]+ V[\d.]+$/);
 for(const [job,index,from,dir] of [['acolyte',2,'fervor',-1],['merchant',1,'rush_knock',1]]){
   ctx.location.hash='#talents';api.useJob(job);api.activate();
   panel(0).children.find(e=>e.className==='tal-branches').children[index].onclick();
   const branch=trees[job][index],source=branch.nodes.find(n=>n.id===from);
   const path=paths(0)[p.connections(branch).findIndex(e=>e.from===from&&branch.nodes.find(n=>n.id===e.to).row===source.row)];
   const [,x,end]=path.d.match(/^M([\d.]+) [\d.]+ H([\d.]+)$/);
   assert.equal(Math.sign(Number(end)-Number(x)),dir);
 }
});
test('專精後仍可查看另一棵樹，但不能從共用按鈕跨樹加點',()=>{
 const {by,panel,node}=talentPage('#talents',true);
 const tree=panel(2),branches=tree.children.find(e=>e.className==='tal-branches');
 node(2,'讚頌').add();
 assert.equal(tree.dataset.spec,'active');
 branches.children[1].onclick();
 assert.equal(tree.dataset.spec,'locked');
 assert.equal(by('plus').disabled,true);
 assert.equal(by('max').disabled,true);
 assert.match(by('reason').textContent,/專精/);
 branches.children[0].onclick();
 assert.equal(node(2,'讚頌').rank.textContent,'1/1');
 by('minus').onclick();
 branches.children[1].onclick();
 assert.equal(tree.dataset.spec,'none');
 assert.equal(by('plus').disabled,false);
});
test('複製並開啟完整網址，還原各轉分支、配點及目前選擇的轉職，使用固定上限',async()=>{
 const {by,choose,panel,node,ctx,api}=talentPage();
 choose(by('job'),'arch_bishop');
 node(0,'神聖療癒').add();
 node(2,'讚頌').add();
 panel(1).children.find(e=>e.className==='tal-branches').children[1].onclick();
 node(1,'聖之祈福').add();
 await by('share').onclick();
 assert.equal(ctx.copied,ctx.location.href);
 const hash=new URL(ctx.copied).hash;
 assert.equal(hash,api.link());
 const saved=p.restore(hash);
 assert.equal(saved.job,'arch_bishop');assert.equal(saved.active,'priest');
 assert.deepEqual(saved.plans.get('priest'),{job:'priest',branch:1,budget:50,points:{'1:s1':1}});
 const reopened=talentPage(hash);
 assert.equal(reopened.api.link(),hash);
 assert.equal(reopened.by('total').textContent,'合計 3 / 170 點');
 assert.equal(reopened.panel(1).dataset.active,'true');
 assert.equal(reopened.node(0,'神聖療癒').rank.textContent,'1/5');
 assert.equal(reopened.node(1,'聖之祈福').rank.textContent,'1/1');
 assert.equal(reopened.node(2,'讚頌').rank.textContent,'1/1');
});
test('舊版低等級連結先驗證原點數，再套用固定上限，重新分享不含舊限制',()=>{
 const hash='#talents?v='+version+'&job=arch_bishop&branch=0&lv=42&p=0.0.1&active=acolyte&stage1=0:1:0.1.1&stage2=1:15:1.0.1';
 const page=talentPage(hash);
 assert.equal(page.by('total').textContent,'合計 3 / 170 點');
 assert.equal(page.by('balance').textContent,'剩餘 49 點');
 page.node(0,'神聖療癒').add();
 assert.equal(page.by('balance').textContent,'剩餘 48 點');
 const params=new URLSearchParams(page.api.link().split('?')[1]);
 assert.equal(params.get('lv'),'70');
 assert.equal(params.get('stage1'),'0:50:0.1.2');
 assert.equal(params.get('stage2'),'1:50:1.0.1');
 assert.ok(p.restore(hash.replace('0:1:0.1.1','0:1:0.1.2')).error);
});
test('V0.34.0 可讀回 V0.28.42、V0.29.0 及 V0.31.1 至 V0.33.2 的配點，保留節點及前置驗證，重新分享採本版',()=>{
 const old='#talents?v=0.28.42&job=arch_bishop&branch=0&lv=70&p=0.0.1&active=acolyte&stage1=0:50:0.1.1&stage2=1:50:1.0.1';
 const prior=p.restore(old);
 assert.deepEqual(prior,p.restore(old.replace('0.28.42',version)));
 for(const priorVersion of ['0.29.0','0.31.1','0.31.2','0.31.3','0.32.0','0.33.0','0.33.1','0.33.2'])
   assert.deepEqual(prior,p.restore(old.replace('0.28.42',priorVersion)),priorVersion);
 assert.equal(prior.active,'acolyte');
 assert.equal(new URLSearchParams(p.share(prior.plans,prior.job).split('?')[1]).get('v'),version);
 assert.ok(p.restore(old.replace('0.28.42','0.28.41')).error);
 assert.ok(p.restore(old.replace('0:50:0.1.1','0:50:0.1.99')).error);
});
test('擴充一轉舊版 51～70 級連結最多保留 50 點，超額時整條拒絕並保留現有配點',()=>{
 for(const id of ['ninja','gunslinger','super_novice'])for(const lv of [51,70]){
   const old=p.parse('#talents?v='+version+'&job='+id+'&lv='+lv+'&p=0.0.1');
   assert.equal(old.plan.budget,50);
   assert.equal(p.rules.total(old.plan.points),1);
 }
 const points='0.0.5-0.1.5-0.2.3-0.3.3-0.4.3-0.5.2-0.6.3-0.7.3-0.8.2-0.9.2-0.10.3-0.11.2-0.12.1-0.13.2-0.14.1-1.0.5-1.1.5';
 const link='#talents?v='+version+'&job=kagerou&branch=0&lv=70&p=&active=ninja&stage1=1:70:'+points;
 const page=talentPage(link);
 assert.equal(page.by('total').textContent,'合計 50 / 120 點');
 assert.equal(page.by('balance').textContent,'剩餘 0 點');
 page.node(0,'放電').select.onclick();
 assert.equal(page.by('plus').disabled,true);
 const before=page.api.link(),invalid=link+'-1.2.1';
 const rejected=p.restore(invalid);
 assert.match(rejected.error,/忍者.*51.*50.*未套用/);
 assert.equal(rejected.plans,undefined);
 page.ctx.location.hash=invalid;page.api.activate();
 assert.match(page.by('message').textContent,/超過固定上限 50 點/);
 assert.equal(page.api.link(),before);
});
test('整條職業線可還原含跳級的轉職，拒絕不符職業、階段、版本、等級及前置的連結',()=>{
 for(const job of p.finals){
   const stages=p.family(job.id);
   const plans=new Map(stages.map(({id})=>[id,p.empty(id)]));
   const active=stages[0].id;
   assert.deepEqual(p.restore(p.share(plans,job.id,active)),{job:job.id,active,plans});
 }
 const old=p.restore(p.link(p.empty('priest')));
 assert.equal(old.job,'arch_bishop');assert.equal(old.active,'priest');
 const valid=p.share(new Map(),'arch_bishop');
 for(const [key,value] of [['active','mage'],['v','old'],['stage1',null],['stage2','invalid'],
   ['stage1','0:51:'],['stage1','0:8:0.4.1'],['stage2','0:15:0.0.1-0.0.1'],['stage2','9:15:']]){
   const query=new URLSearchParams(valid.split('?')[1]);
   if(value===null)query.delete(key);else query.set(key,value);
   const loaded=p.restore('#talents?'+query);
   assert.ok(loaded.error&&!loaded.plans,key+'='+value);
 }
});
test('配點可退點、點滿及還原含多棵樹的分享連結，不改動原方案',()=>{
 const empty=p.empty('swordsman');
 const bash=trees.swordsman[0].nodes.find(x=>x.id==='bash_dmg');
 const filled=p.change(empty,bash,5).plan;
 assert.deepEqual(empty.points,{});
 assert.equal(p.rules.total(filled.points),5);
 assert.equal(bash.dmg,0.06);
 assert.ok(p.change(filled,bash,1).error);
 assert.equal(p.rules.total(p.change(filled,bash,-1).plan.points),4);
 const n=trees.swordsman[1].nodes.find(x=>x.row===0);
 const other=p.change({...filled,branch:1},n,1).plan;
 assert.deepEqual(p.parse(p.link(other)).plan,other);
 for(const {id} of jobs)assert.deepEqual(p.parse(p.link(p.empty(id))).plan,p.empty(id));
});
test('無效連結、舊版、超額或不符前置時不載入',()=>{
 for(const suffix of ['job=toString','job=knight&branch=-1','job=knight&lv=71','job=mage&v=old&p=0.0.1',
   'job=swordsman&v='+version+'&p=0.0.999','job=swordsman&v='+version+'&p=0.0.1-0.0.1','job=swordsman&v='+version+'&p=0.1.1']){
  assert.ok(p.parse('#talents?'+suffix).error,suffix);
 }
});

import model from '../site/skill-model.js';
import predict from '../site/projection.js';
import calc from '../site/calculator.js';
const get=id=>skills.find(x=>x.id===id);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b);
const plan=(job,points)=>({...p.empty(job),points});
test('原先缺漏的效果與四個裝備條件都補上，兩處有衝突的機制保留待確認',()=>{
 const nodes=Object.values(trees).flatMap(list=>list.flatMap(b=>b.nodes)).filter(n=>!n.learn);
 assert.equal(nodes.length,2831);
 assert.ok(nodes.every(n=>n.desc&&n.desc!=='待確認'));
 assert.deepEqual(nodes.filter(n=>n.desc.includes('待確認')).map(n=>n.id),['venom_mix','venom_splasher']);
 const review=readFileSync(new URL('../docs/TALENT_EFFECTS.md',import.meta.url),'utf8');
 assert.equal(review.split('\n').filter(line=>line.startsWith('| ')&&line.includes('soul ')).length,277);
});
test('技能配點只合併本職與前置，未點技能或非法配點不啟用',()=>{
 const plans=new Map([['swordsman',plan('swordsman',{'0:bash_dmg':5})],['mage',plan('mage',{'0:inner_heat':5})]]);
 const tal=p.effects(plans,'knight',get('bash'));
 assert.equal(tal.spent,5);assert.equal(tal.dmg,.3);assert.equal(tal.crit,undefined);
 assert.equal(p.effects(plans,'wizard',get('jupitel_thunder')).learned,false);
 plans.set('wizard',plan('wizard',{'2:s1':1}));
 assert.ok(p.effects(plans,'wizard',get('jupitel_thunder')).learned);
 plans.set('swordsman',plan('swordsman',{'0:bash_dmg':6}));
 assert.equal(p.effects(plans,'knight',get('bash')).spent,0);
});
test('狂擊 5 點同池加 30%，原占比 40% 提升至 46.43%，選牌整體再增 7.14%',()=>{
 const v=model.project(get('bash'),{},{dmg:.3});near(v.planGain,30);near(v.gain,20/1.3);
 const task={mode:'percent',total:10000,seconds:10,amounts:[40,30],gains:[v.gain.toFixed(6),0],costs:[1,1]};
 const a=calc.compute({...task,talentGains:[30,0]});
 assert.equal(calc.plain(a.sum),'11200');
 assert.equal(calc.fmt(a.shares[0]),'46.43');
 assert.equal(calc.fmt(a.options[0].overall),'7.14');
 assert.equal(calc.fmt(a.options[0].newDps),'1,200');
 assert.equal(calc.plain(calc.compute(task).shares[0]),'40');
 const dual=calc.compute({...task,mode:'damage',amounts:[4000,3000],talentGains:[30,10]});
 const pct=calc.compute({...task,talentGains:[30,10]});
 assert.deepEqual(dual.shares,pct.shares);assert.deepEqual(dual.options,pct.options);
 assert.equal(calc.plain(dual.values[2]),'3000');
});
test('箭術每目標發數與選取敵人數分離，天賦急速和強化牌合併',()=>{
 const plans=new Map([['mage',plan('mage',{'0:firebolt_dmg':5,'0:firebolt_bolts':2})]]);
 const t=p.effects(plans,'mage',get('firebolt'));
 const f=model.project(get('firebolt'),{shots:5},t);
 near(f.planGain,68);near(f.gain,100*(1.4/1.2*8/7-1));
 const x=model.project(get('bash'),{haste:20,aspect:1},{cd:.3});
 near(x.before,5/1.5);near(x.after,5/1.56);near(x.gain,4);
 assert.equal(model.project(get('bash'),{},{blocked:true}).factor,null);
});
test('暴擊、雙重、穿透與詠唱溢出分池，對人減半與可選上限',()=>{
 const s=get('jupitel_thunder'),p={dex:100,crit:110,repeat:110,pierce:80,castHaste:25,ov:true};
 const a=model.chance(s,p);
 near(a.hit,3.35);near(a.expected,6.7);near(a.critOver,.5);near(a.extra,1.25);
 near(model.chance(s,{...p,ov:false}).expected,4.2);
 near(model.chance(s,{...p,pvp:true}).expected,4.95);
 near(model.chance(s,{...p,cap:20}).expected,6.2);
 near(model.chance(s,{...p,dex:99}).extra,.75);
 near(model.chance(s,{dex:100,ov:true},{skillCast:.2,echo:1,skillPierce:1}).extra,0);
 near(model.chance(get('retreat'),p).twice,0);
 assert.equal(skills.filter(s=>s.model&&model.chance(s).canPierce).length,17);
 assert.equal(skills.filter(s=>s.model&&model.chance(s).canRepeat).length,132);
 assert.equal(model.simulate(s,{kd:11}),null);
});
test('六圍攻擊力僅自行配點超過 99 的部分減半，DEX 詠唱與雙重採原值',()=>{
 const a={str:1,dex:150,int:1,agi:99,luk:10,vit:1};
 const bases=model.attackStats(a,{atk:10,matk:2},2);
 assert.deepEqual(bases,{melee:13,ranged:384.5,magic:11,hybrid:395.5});
 const out=model.simulate(get('jupitel_thunder'),{...a,derive:true,attributes:a,stage:2});
 near(out.odds.twice,.155);near(out.odds.rate,.06);near(out.haste,2/3);near(out.cast,0);
 near(model.attackPower(3,2),1.50254172);near(model.attackPower(3,3),model.attackPower(3,2));
});
test('天使之光每滿一秒計一跳，同技增傷相加，雙重只影響持續輸出',()=>{
 const s=get('signum_crucis'),c=jobs.find(j=>j.id==='acolyte');
 function field(t={},params={}){
   const result=model.project(s,{crit:0,fieldEstimate:true,...params},t);
   return {s,c,t:{learned:true,...t},result,baseJob:c.id};
 }
 const single=predict.singleCast;
 const base=single(field(),{boss:false});
 near(base.hit,9*1.21);near(base.full,base.hit*6);
 near(single(field({dmg:.06})).hit,9.54*1.21);
 const max=field({dmg:.30,fieldDuration:.45},{repeat:100,bonus:20});
 const x=single(max);
 near(x.duration,8.7);near(x.hit,9*1.5*1.21);near(x.full,x.hit*8);
 near(predict.predict(max).cast,2*x.full);
 near(single(max,{enemyId:'ancient_mummy'}).hit,3*x.hit);
 near(single(max,{boss:false,enemyId:'ancient_mummy'}).hit,x.hit);
 assert.equal(single(field({learned:false})),null);
 assert.equal(single(field({},{fieldEstimate:false})),null);
});
test('單次攻擊依物魔面板取值，含暴擊期望，天賦增發只改變全中合計',()=>{
 const s=get('round_trip'),c=jobs.find(j=>j.id===s.job);
 const calculate=(t,params)=>predict.singleCast({s,c,t:{learned:true,...t},result:model.project(s,{crit:0,...params},t)},{boss:false});
 const base=calculate({},{});
 near(base.full,base.hit*24);
 const added=calculate({hits:16},{repeat:100,matk:999});
 near(added.hit,base.hit);near(added.full,40*base.hit);
 const panel=calculate({},{crit:50,critical:200,atk:100,stage:c.stage});
 near(panel.hit,base.hit*1.5*model.attackPower(100,c.stage));
 const holy=get('holy_light');
 near(model.project(holy,{matk:100,atk:50,stage:1},{}).power,model.attackPower(100,1));
});
test('靜態遠征王傷害套用職業、技能、卡片三池及階段。對同一目標不重複算雙重',()=>{
 const s=get('bash'),c=jobs.find(j=>j.id==='swordsman');
 const result=model.project(s,{crit:0,repeat:100,general:10,boss:true,elite:20,undead:30},{dmg:.30});
 const item={s,c,t:{learned:true},result,baseJob:c.id};
 const v=predict.predict(item,{raid:true,lane:.1,seconds:60});
 near(v.hit,300*1.3*1.1*1.2*1.3*c.raid*(c.factors.bash?.[1]??1)*(c.factors.bash?.[2]??1)*.1);
 near(v.cast,v.hit*2);near(v.dps,v.cast/5);near(v.damage,60*v.dps);
 assert.equal(predict.predict(item,{lane:null}),null);
 assert.equal(predict.predict({...item,t:{learned:false}}),null);
 assert.equal(predict.predict(item,{lane:0}).dps,0);
});
test('技能試算離線資料涵蓋全部關卡與首領，所有可估技能的期望值均有效',()=>{
 const source=JSON.parse(read('skills.html').match(/id="encounter-data">([\s\S]*?)<\/script>/)[1]);
 const world=JSON.parse(read('world.json'));
 assert.deepEqual(source.stages.map(s=>s.id),world.stages.map(s=>s.id));
 assert.deepEqual(new Set(source.bosses.map(b=>b.id)),new Set(world.stages.flatMap(s=>s.bosses)));
 assert.equal(source.stages.filter(s=>s.mode!=='無際篇章').length,96);
 assert.equal(source.cards.cards.length,483);
 assert.deepEqual(source.cards.sets,world.sets);
 assert.equal(source.gear.items.length,918);
 assert.equal(source.gear.items.filter(x=>x.hellSet).length,18);
 assert.deepEqual(source.gear.frontier.hellSets,JSON.parse(read('equipment.json')).frontier.hellSets);
 for(const stage of source.stages)assert.ok(stage.bosses.every(id=>source.bosses.some(b=>b.id===id)));
 const regions=source.stages.filter(s=>s.mode==='無際篇章');
 assert.equal(regions.length,13);
 assert.equal(new Set(regions.map(s=>s.region).filter(Boolean)).size,5);
 for(const {id,element,elementLv} of source.bosses){
   const monster=world.monsters.find(m=>m.id===id);
   assert.equal(element,monster.element);
   assert.equal(elementLv,monster.elementLv);
 }
 for(const s of skills.filter(s=>s.model)){
   const c=jobs.find(j=>j.id===s.job),result=model.project(s,{boss:true},{});
   const x=predict.predict({s,c,t:{learned:true},result});
   assert.ok(x.dps>0&&x.cycle>0,s.id);near(x.gain,result.gain);
 }
});

test('重開技能頁沿用跨轉職配點、目前分支和縮放，另開分享連結優先使用連結配點',()=>{
 const a=talentPage();
 a.choose(a.by('job'),'arch_bishop');
 a.node(0,'神聖療癒').add();
 a.node(2,'讚頌').add();
 a.by('in').onclick();
 const local=JSON.parse(JSON.stringify(a.ctx.snapshot()));
 const b=talentPage('#talents',false,local);
 assert.equal(b.api.link(),a.api.link());
 assert.equal(b.by('scale').textContent,'115%');
 assert.equal(b.by('total').textContent,'合計 2 / 170 點');
 assert.equal(b.node(0,'神聖療癒').rank.textContent,'1/5');
 const shared=talentPage();
 shared.choose(shared.by('job'),'arch_bishop');
 const c=talentPage(shared.api.link(),false,local);
 assert.equal(c.by('total').textContent,'合計 0 / 170 點');
});
test('舊配點按職業驗證節點與上限，無效職業不影響其他配點',()=>{
 const first=trees.acolyte[0].nodes[0];
 const plan=p.change(p.empty('acolyte'),first,1).plan;
 const saved={acolyte:{branch:0,points:plan.points,budget:9999},mage:{branch:0,points:{bogus:3}},
   priest:{branch:99,points:{}},unknown:{branch:0,points:{}}};
 const valid=p.readPlans(saved);
 assert.deepEqual([...valid.keys()],['acolyte']);
 assert.deepEqual(valid.get('acolyte'),plan);
 saved.acolyte.points[p.key(0,first)]=999;
 assert.equal(p.readPlans(saved).size,0);
});

test('復原推薦後清除帶入前沒有的職業配點，保留使用者其他職業的配點',()=>{
 const {ctx}=talentPage();
 const start=ctx.snapshot();
 const extra={...start,entries:{...start.entries,warlock:{branch:0,points:{'0:p0':5}}}};
 ctx.resume(extra);
 assert.equal(ctx.snapshot().entries.warlock.points['0:p0'],5);
 ctx.resume(start);
 assert.equal(ctx.snapshot().entries.warlock,undefined);
 assert.deepEqual(Object.keys(ctx.snapshot().entries),Object.keys(start.entries));
});

test('技能圖鑑 246 招區分單體段數、追加目標、連放與情境命中',()=>{
 const guide=id=>p.hitGuide(skills.find(s=>s.id===id),model);
 const all=skills.map(s=>p.hitGuide(s,model));
 assert.equal(all.length,246);
 for(const row of all){
   assert.ok(row.title&&row.talent);
   assert.doesNotMatch(JSON.stringify(row),/NaN|undefined|Infinity/);
 }
 assert.equal(all.filter(x=>x.base).length,196);
 assert.equal(guide('adoramus').base,4);
 assert.ok(guide('adoramus').add&&guide('adoramus').again);
 assert.match(guide('adoramus').notes.join(''),/4 → 6 段.*12 段/);
 assert.match(guide('adoramus').talent,/加段、可再施放/);
 assert.match(guide('phantasmic_arrow').notes.join(''),/共 4 次/);
 assert.ok(guide('phantasmic_arrow').secondary&&!guide('phantasmic_arrow').add);
 assert.equal(guide('sonic_blow').base,8);
 assert.ok(guide('sonic_blow').targets&&!guide('sonic_blow').add);
 assert.equal(guide('cross_ripper_slasher').base,1);
 assert.equal(guide('rolling_cutter').targets,false);
 assert.equal(guide('signum_crucis').base,6);
 assert.equal(guide('lauda_ramus').base,undefined);
 assert.match(guide('firebolt').notes.join(''),/升階/);
});

const skillData=JSON.parse(read('skills.json'));
function pathCounts(id,options,job){
 const s=skills.find(x=>x.id===id);
 return p.hitPaths(s,model,skillData,job||s.job,options);
}
test('迴旋斬面板 +12 已含二重迴旋，雙重旋風不重複計算',()=>{
 const h=pathCounts('rolling_cutter'),[left,right]=h.rows;
 assert.deepEqual([h.basic.normal,h.basic.raid],[1,11]);
 assert.deepEqual([left.side,left.innate,left.panel,left.normal,left.raid,left.raidTotal],['左線',2,12,3,13,26]);
 assert.equal(h.unit,'次脈衝');
 assert.match(left.names.join(''),/二重迴旋 2 點.*雙重旋風 1 點/);
 assert.deepEqual([right.normal,right.raid,right.raidTotal],[1,11,11]);
 assert.deepEqual(pathCounts('rolling_cutter',{double:true}).rows.map(r=>r.raidTotal),[26,22]);
 assert.deepEqual(pathCounts('rolling_cutter',{amount:0}).rows.map(r=>r.raidTotal),[6,1]);
});
test('讚頌各支線獨立計算，選牌、天賦、連放分開',()=>{
 const h=pathCounts('adoramus');
 assert.equal(h.unit,'次衝擊');
 assert.deepEqual([h.basic,...h.rows].map(r=>[r.normal,r.raid,r.raidTotal]),[[4,14,14],[6,16,32],[4,14,14]]);
 assert.deepEqual(pathCounts('adoramus',{double:true}).rows.map(r=>r.raidTotal),[32,28]);
 assert.deepEqual(pathCounts('adoramus',{amount:6}).rows.map(r=>r.raid),[12,10]);
 const extra=pathCounts('adoramus',{amount:11});
 assert.ok(extra.qty>extra.cap);
 assert.equal(extra.rows[0].raid,17);
});
test('增加目標、往返、升階、特殊上限與遠征現職段數分開',()=>{
 for(const [id,count] of [['sonic_blow',8],['cross_ripper_slasher',1],['judex',3]]){
   const h=pathCounts(id);
   assert.equal(h.cap,0);
   assert.deepEqual(h.rows.map(r=>r.raid),[count,count]);
 }
 assert.equal(pathCounts('arrow_repel',{amount:10}).cap,3);
 assert.equal(pathCounts('arrow_shower').basic.raid,13);
 assert.equal(pathCounts('arrow_shower',{},'ranger').basic.raid,12);
 assert.equal(pathCounts('firebolt',{rank:10}).rows[0].raid,12);
 assert.equal(pathCounts('round_trip').rows[0].raid,60);
 assert.equal(pathCounts('sword_dance',{},'super_novice').cap,0);
 assert.equal(pathCounts('claymore_trap').rows[1].raid,1);
});
test('246 招使用可核對的單輪與支線，不預設每招皆能加十段',()=>{
 const all=skills.map(s=>pathCounts(s.id));
 assert.equal(all.filter(x=>x.rows.length===2).length,142);
 assert.equal(all.filter(x=>x.basic).length,196);
 for(const h of all.filter(x=>x.basic)){
   assert.equal(h.base,h.basic.normal);
   for(const row of [h.basic,...h.rows]){
     assert.ok(Number.isSafeInteger(row.raid)&&row.raid>0);
     assert.ok(Number.isSafeInteger(row.normal)&&row.normal>0);
     assert.equal(row.raidTotal,row.raid*row.rounds);
     assert.ok(row.rounds===1||row.rounds===2);
   }
 }
});

test('圖鑑與試算共用現職段數和觸發說明，條件補傷不加段',()=>{
 for(const s of skills){
   const h=pathCounts(s.id);
   const rule=model.hitPolicy(s);
   assert.ok(rule.note);
   assert.equal(rule.eligible,!!h.basic);
   if(!h.basic)continue;
   for(const r of [h.basic,...h.rows]){
     assert.ok(Number.isInteger(r.stage)&&r.stage>0,s.id);
     assert.equal(r.stageTotal,r.stage*r.rounds);
   }
 }
 assert.equal(pathCounts('shield_press').basic.stage,2);
 assert.equal(pathCounts('jupitel_thunder').basic.stage,1);
 assert.equal(pathCounts('warg_strike').basic.stage,2);
});

test('直接點圖示可查看、加點、點滿、退點與復原，未達前排門檻不改配點',()=>{
 const {by,node,stage}=talentPage();
 stage(2).children[0].onclick();
 const [label,view,add,max,minus,undo]=by('taps').lastChild.children;
 const click=()=>node(2,'主教洞察').select.onclick();
 const rank=()=>node(2,'主教洞察').rank.textContent;
 click();assert.equal(rank(),'0/5');
 add.onclick();click();click();assert.equal(rank(),'2/5');
 max.onclick();node(2,'讚美詩').select.onclick();assert.equal(by('count').textContent,'2 點');
 click();assert.equal(rank(),'5/5');
 minus.onclick();click();assert.equal(rank(),'4/5');
 undo.onclick();assert.equal(rank(),'5/5');
 view.onclick();click();assert.equal(rank(),'5/5');
});
