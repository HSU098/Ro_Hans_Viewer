// Only project-maintained, public HANS tables. No game or account requests.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {isDeepStrictEqual as same} from 'node:util';
import {snapshot} from './compare-updates.mjs';
import Cards from '../site/loadout.js';

const root=fileURLToPath(new URL('../',import.meta.url)),site=resolve(root,'site');
const file=resolve(site,'editions.json');
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,20);
const revision=x=>hash(Object.keys(x).sort().map(k=>[k,x[k]]));
const source='https://ro.hans-webgametw.com/';
const historical=['a6f5b12','0a182ac','b92f2fb','21569c1'];
function load(ref){
  const result={};
  for(const name of ['world','skills','cards','equipment','talents','skill-icons']){
    if(ref===historical[0]&&['equipment','talents','skill-icons'].includes(name))continue;
    result[name]=JSON.parse(execFileSync('git',['show',ref+':site/'+name+'.json'],{cwd:root,maxBuffer:5e6,windowsHide:true}));
  }
  return result;
}
import {jobGuideDependencies} from './job-guides.mjs';
export function fingerprints({world:w,skills:s,equipment:e,talents:t}){
  const cards=ids=>ids.map(id=>[w.cards.find(c=>c.id===id),w.levels.rows[id],w.sets.filter(x=>x.cards.includes(id))]);
  const model=names=>names.map(k=>readFileSync(resolve(site,k+'.js'),'utf8').replaceAll('\r\n','\n'));
  const mechanics=model(['combat','skill-model']);
  const settings=[s.jobUpdates,s.elements?.forge?.spells];
  const skill=[s.skills,s.jobs,t,mechanics,settings];
  const skillTopic=(id,job)=>hash([s.skills.find(x=>x.id===id),s.jobs.find(x=>x.id===job),t[job],mechanics,s.elements?.forge?.spells,id==='firebolt'?Object.values(s.jobUpdates||{}).map(r=>r.entries[id]):s.jobUpdates?.[job]]);
  const adStomp=hash([skillTopic('adoramus','arch_bishop'),cards([4462])]);
  const related=['sanctuary','signum_crucis','aqua_benedicta','ruwach','magnus_exorcismus','epiclesis','holy_light'];
  const mammoth=hash([adStomp,s.skills.filter(x=>related.includes(x.id)),t.acolyte,t.priest]);
  const classModels=model(['projection','talent-rules','talents','loadout','set-bonus','outfit','raid','gear-bonus']);
  classModels.push(readFileSync(new URL('./job-guides.mjs',import.meta.url),'utf8').replaceAll('\r\n','\n'));
  const guides=Object.fromEntries(Object.entries(jobGuideDependencies()).map(([id,row])=>[id,
    hash([mechanics,classModels,s.jobUpdates?.[id],s.elements?.forge?.spells,e.frontier?.hellSets,e.frontier?.hellCap,cards(row.cards),row.jobs.map(j=>[s.jobs.find(x=>x.id===j),t[j]]),
      e.items.filter(x=>row.gear.includes(x.id)),s.skills.filter(x=>row.jobs.includes(x.job)),w.stages.filter(x=>row.stages.includes(x.id))])]));
  return {...guides,burn:hash([cards([4430,4487,4276]),mechanics]),mammoth,
    gemini:hash([mammoth,cards([4354,4148,4430,4487])]),
    skill:adStomp,firebolt:skillTopic('firebolt','mage'),
    ambush:hash([skillTopic('rolling_cutter','guillotine_cross'),skillTopic('cross_ripper_slasher','guillotine_cross'),
      t.thief,cards([4678]),model(['talents','talent-rules'])]),
    judex:hash([skillTopic('judex','arch_bishop'),skillTopic('lauda_ramus','arch_bishop'),
      cards([4458,27298,4994,4995]),model(['projection','job-changes'])]),
    blood:hash([cards([4685,4699,4705,4706]),[4699,4705,4706].map(id=>w.card035[id])]),
    iron:hash([cards([4700,4462,300272,27025,300019,4685]),w.card035[4700],model(['combat'])]),
    aberrant:hash([w.card035,w.source035,mechanics]),
    overflow:hash([skill,model(['attributes'])]),kiel:hash([cards([4403,4973]),s.skills]),
    forge:hash([s.elements,e.frontier?.forge,w.forgeAreas,model(['skill-model','gear-bonus','forge'])]),
    gear:hash([e,w.sets,model(['gear-bonus','set-bonus'])]),build:hash([skill,model(['attributes'])]),
    world:hash([w.frontier,s.jobs,w.sets,cards([4430,4487,4462]),mechanics,model(['gear-bonus','set-bonus'])])};
}
export function stamp(html,data,review){
  const marks=fingerprints(data);
  let topic;
  return html.replace(/data-myth="([^"]+)"|<small class="myth-proof">[^<]*<\/small>/g,(m,k)=>{
    if(k){topic=k;return m}
    const checked=!!marks[topic]&&marks[topic]===review?.marks?.[topic];
    const status=review?.pending?.includes(topic)?'舊版範例 · 新版適用性待確認':
      ['iron','blood','aberrant','burn','skill','judex','ambush','firebolt','mammoth','gemini','arch_bishop','royal_guard','warlock','sorcerer','guillotine_cross','overflow','build','world'].includes(topic)?'條件式推估':'已核對規則';
    const label=checked?('V'+review.version+' · '+status):
      '待重新核對 · 前版結論適用性待確認';
    return '<small class="myth-proof">結論與推薦 · '+label+'</small>';
  });
}
const byId=list=>new Map((list||[]).map(r=>[String(r.id),r]));
function groups(x){
  const {world:w,skills:s,equipment:e,talents:t}=x;
  return {
    卡片:w.cards.map(c=>({id:c.id,name:c.name,slot:c.slot,stats:c.stats,effect:c.effect,levels:w.levels.rows[c.id],gs:w.gs.rows[c.id]})),
    卡片套裝:w.sets,裝備:e?.items,裝備套裝:e?.frontier?.sets?.concat(e.frontier.hellSets||[]),
    職業:s.jobs.map(j=>s.jobUpdates?.[j.id]?{...j,boost:s.jobUpdates[j.id]}:j),技能:s.skills,
    天賦:t&&Object.entries(t).flatMap(([job,branches])=>branches.flatMap((b,i)=>b.nodes.map(n=>({...n,job,id:job+'/'+i+'/'+n.id})))),
    鍛造:Object.entries(s.elements?.forge?.levels||{}).map(([id,n])=>({id,name:'屬性鍛造 +'+id,...n})),
    關卡:w.stages,怪物:w.monsters,
    規則:[{id:'elements',name:'屬性與鍛造',rules:s.elements},{id:'region',name:'無際篇章',rules:w.frontier},
      {id:'equipment',name:'裝備套裝與周目',rules:e?.frontier}]};
}
function fields(a,b,path='',out=[]){
  if(same(a,b))return out;
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
    for(const key of new Set([...Object.keys(a),...Object.keys(b)]))fields(a[key],b[key],path?path+'.'+key:key,out);
  }else if(Number.isFinite(a)&&Number.isFinite(b))out.push([path,a,b]);
  else out.push([path]);
  return out;
}
const names={value:'倍率',cd:'冷卻秒數',cast:'詠唱秒數',normal:'一般倍率',raid:'副本倍率',gs:'GS',rate:'成功率',stones:'材料',kafra:'卡普拉點數',bonus:'加成',levels:'卡片數值',stats:'屬性',effect:'機制',scale:'係數',base:'基礎值'};
export function delta(before,after){
  const old=groups(before),now=groups(after),changes=[];
  for(const [scope,rows] of Object.entries(now)){
    if(!rows||!old[scope])continue; // The table itself was unavailable.
    const a=byId(old[scope]),b=byId(rows);
    for(const id of new Set([...a.keys(),...b.keys()])){
      const prior=a.get(id),next=b.get(id);
      if(same(prior,next))continue;
      const r=next||prior,labels=new Set(),detail=[];
      if(!prior)labels.add('新增');
      else if(!next)labels.add('移除');
      else{
        for(const [path,x,y] of fields(prior,next)){
          const first=path.split('.')[0];
          if(scope==='技能'&&first==='model'){
            labels.add('試算更新');
            detail.push(r.model?'圖鑑新增單體直擊試算':'圖鑑暫停單體直擊試算');
            continue;
          }
          if(first==='name'){labels.add('更名');continue}
          if(['icon','art','sprite','image'].includes(first)){labels.add('圖片更新');continue}
          if(y==null||/^(id|image|note|desc|sources|stages|skills|drops|cards|sets|pieces)/.test(path)){
            labels.add(['note','desc','image','sources','stats'].includes(first)?'說明變更':'機制變更');continue;
          }
          const direction=y>x?'數值提升':'數值下降';
          labels.add(direction);
          const label=names[first]||'欄位';
          if(detail.length<3||!detail.some(v=>v.startsWith(label))&&detail.length<5)detail.push(label+' '+x+' → '+y);
        }
      }
      const row={scope,id,name:r.name||id,labels:[...labels]};
      if(detail.length)row.detail=detail;
      if(scope==='卡片套裝')row.cards=r.cards;
      if(scope==='裝備套裝')row.gear=r.pieces.flat();
      if(scope==='卡片'){
        const sets=after.world.sets.filter(s=>s.cards.includes(+id)).map(x=>x.name);
        if(sets.length)row.sets=sets;
      }
      if(['職業','技能','天賦'].includes(scope)){
        const base=scope==='職業'?id:r.job;
        const jobs=after.skills.jobs;
        row.jobs=jobs.filter(j=>j.id===base||j.parent===base||jobs.find(p=>p.id===j.parent)?.parent===base).map(j=>j.id);
        if(scope==='職業'&&r.boost&&prior&&next&&same({...prior,boost:null},{...next,boost:null})){
          row.jobs=[id];
          row.detail=['現職增幅設定 '+Object.keys(r.boost.entries).length+' 筆，依技能、模式與目標判定'];
        }
        row.impact=jobs.filter(j=>row.jobs.includes(j.id)).map(j=>j.name);
        if(scope==='天賦'&&r.skill)row.skill=after.skills.skills.find(s=>s.id===r.skill)?.name;
      }
      changes.push(row);
    }
  }
  return changes;
}
function cardRows(w){
  const {cards,tiers}=Cards.extract(w,{all:true});
  return new Map(cards.map(c=>[c.id,{...c,historyTiers:tiers[c.tier]}]));
}
// Preserve only tables actually available for this release. Missing historical
// settings are unknown, never inferred from the current job or skill list.
function jobDetails(skills){
  const fields={};
  if(skills.jobUpdates!=null)fields.jobUpdates=skills.jobUpdates;
  if(skills.elements?.forge?.spells!=null)fields.forgeSpells=skills.elements.forge.spells;
  return fields;
}
export function append(db,x,before){
  const {skills:s,world:w}=x;
  for(const data of [s,w,x.cards,x.equipment].filter(Boolean))if(data.source!==source||data.version!==w.version)throw Error('資料來源或版本待確認');
  const previous=db.versions.at(-1),hash=revision(x),details=jobDetails(s);
  if(previous?.hash===hash){
    // A matching source revision permits filling missing fields on the last
    // entry only. Keep its identity, review, deltas and all older rows intact.
    if(previous.version!==w.version||Object.entries(details).some(([k,v])=>Object.hasOwn(previous,k)&&!same(previous[k],v)))
      throw Error('當版職業快照與來源不一致，請保留資料並人工核對');
    Object.assign(previous,structuredClone(details));
    return;
  }
  if(previous?.hash&&revision(before)!==previous.hash)throw Error('前一版快照不符，請保留資料並人工核對');
  const edition={version:w.version,verified:w.verified,hash,label:'V'+w.version,changes:[],reverse:[]};
  if(previous){
    if(previous.version===w.version)edition.label+=' · 第 '+(db.versions.filter(e=>e.version===w.version).length+1)+' 次核對';
    edition.from=previous.label;
    edition.changes=delta(before,x);
    const a=cardRows(before.world),b=cardRows(w);
    for(const id of new Set([...a.keys(),...b.keys()]))if(!same(a.get(id),b.get(id)))edition.reverse.push([id,a.get(id)||null]);
  }
  edition.skills=Object.fromEntries(s.skills.map(r=>[r.id,[r.value,r.cd,r.cast,r.castKind,r.stat,r.area,r.model,r.job]]));
  edition.jobs=Object.fromEntries(s.jobs.map(r=>[r.id,[r.normal,r.raid,r.factors]]));
  Object.assign(edition,structuredClone(details));
  const ifrit=w.levels.rows[4430]?.effect,sealed=w.levels.rows[4487]?.effect;
  if(ifrit&&sealed){
    const empty=ifrit[1].map(()=>0);
    edition.fire={flame:ifrit[1],pillar:sealed[1],ignite:sealed[2],pairPillar:sealed[3],pairFlame:sealed[4],
      flameK:ifrit[2]||empty,pillarK:sealed[5]||empty,bankRate:sealed[6]||empty};
  }
  db.versions.push(edition);
}
export function check(db,current){
  const latest=db.versions.at(-1);
  return latest?.hash===revision(current)&&latest.version===current.world.version&&
    Object.entries(jobDetails(current.skills)).every(([k,v])=>same(latest[k],v));
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const current=snapshot(site);
  const db=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{versions:[]};
  if(process.argv.includes('--check')){
    if(!check(db,current))throw Error('新版資料尚未建立快照，請執行 node tools/editions.mjs');
  }else{
    let before;
    if(process.argv.includes('--history')&&!db.versions.length){
      db.versions=[];
      for(const ref of historical){const x=load(ref);append(db,x,before);before=x}
    }
    if(!check(db,current)){
      const sameRevision=db.versions.at(-1)?.hash===revision(current);
      append(db,current,sameRevision?undefined:before||snapshot());
    }
    if(process.argv.includes('--review'))db.review={version:current.world.version,marks:fingerprints(current)};
    writeFileSync(file,JSON.stringify(db));
  }
  console.log(db.versions.map(x=>x.label+' · '+x.changes.length+' 項差異').join('\n'));
}
