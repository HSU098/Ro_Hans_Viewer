import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import createPlanner from '../site/talents.js';
const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8');
const {jobs,skills,version}=JSON.parse(read('skills.json'));
const trees=JSON.parse(read('talents.json'));
const p=createPlanner(trees,jobs,version);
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
test('技能下方直接加減點、切換目標及復原，圖示與按鈕不因更新點數而重建',()=>{
 const html=read('skills.html'),elements=new Map();
 function element(tag){
   return {tag,children:[],style:{setProperty(){}},dataset:{},parentElement:{},
     setAttribute(k,v){this[k]=v},get lastChild(){return this.children.at(-1)},
     append(...items){this.children.push(...items)},replaceChildren(...items){this.children=items}};
 }
 for(const [,id] of html.matchAll(/\bid="([\w-]+)"/g))elements.set(id,element('div'));
 for(const [,id,json] of html.matchAll(/<script type="application\/json" id="([^"]+)">([\s\S]*?)<\/script>/g))elements.get(id).textContent=json;
 const by=id=>elements.get('tal-'+id);
 const ctx={window:{addEventListener(){}},location:{hash:'#talents'},URLSearchParams,Option:class{},
   HansPortraits:{mount(holder,info){holder.image=info.path;return true}},
   document:{getElementById:id=>elements.get(id),createElement:element,createElementNS:(_,tag)=>element(tag)}};
 runInNewContext(read('talent-rules.js')+'\n'+read('talents.js'),ctx);
 ctx.window.HansTalents.activate();
 assert.equal(by('job').children.flatMap(group=>group.children).length,40);
 const nodes=by('board').children.filter(e=>e.className==='tal-node');
 assert.equal(nodes.length,trees.swordsman[0].nodes.length);
 const target=nodes.find(node=>node['aria-label']==='進階狂擊 配點');
 const [select,controls]=target.children,[minus,rank,plus]=controls.children;
 assert.equal(select.tag,'button');
 assert.match(select.children[0].image,/^icons\/[a-z0-9_-]+\.png$/);
 assert.equal(plus.disabled,false);assert.equal(minus.disabled,true);
 assert.equal(select['aria-pressed'],'false');
 plus.onclick();plus.onclick();minus.onclick();
 assert.equal(rank.textContent,'1 / 5');assert.equal(select['aria-pressed'],'true');
 assert.equal(by('balance').textContent,'剩餘 49 點');
 by('max').onclick();assert.equal(plus.disabled,true);
 const next=nodes.find(node=>node['aria-label']==='淬火之刃 配點').children[1].lastChild;
 assert.equal(next.disabled,false);next.onclick();
 assert.equal(minus.disabled,true);
 by('undo').onclick();assert.equal(minus.disabled,false);
 assert.ok(by('board').children.includes(target));assert.equal(controls.lastChild,plus);
 assert.equal(rank.textContent,'5 / 5');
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
 assert.equal(skills.filter(s=>s.model&&model.chance(s).canRepeat).length,128);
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
 assert.equal(source.stages.length,96);
 assert.equal(source.bosses.length,155);
 assert.equal(source.cards.cards.length,165);
 for(const stage of source.stages)assert.ok(stage.bosses.length&&stage.bosses.every(id=>source.bosses.some(b=>b.id===id)));
 for(const s of skills.filter(s=>s.model)){
   const c=jobs.find(j=>j.id===s.job),result=model.project(s,{boss:true},{});
   const x=predict.predict({s,c,t:{learned:true},result});
   assert.ok(x.dps>0&&x.cycle>0,s.id);near(x.gain,result.gain);
 }
});
