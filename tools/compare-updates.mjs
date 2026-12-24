// Compare only the curated HANS tables. No browser storage, raw game scripts or account requests.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual as equal} from 'node:util';
import {checkPublicImage} from './check-source.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const paths=['world','equipment','skills','talents','skill-icons','cards'];
export function snapshot(dir){
  const result={};
  for(const key of paths){
    const file=key+'.json';
    const bytes=dir?readFileSync(join(dir,file)):execFileSync('git',['show','HEAD:site/'+file],{cwd:root,maxBuffer:5e6,windowsHide:true});
    result[key]=JSON.parse(bytes);
  }
  for(const key of ['world','equipment','skills','cards']){
    if(result[key].source!=='https://ro.hans-webgametw.com/'||result[key].version!==result.world.version)
      throw Error(key+' 來源或版本不一致，待確認。');
  }
  if(result['skill-icons'].version!==result.world.version)throw Error('圖示版本待確認。');
  return result;
}
function grouped(data){
  const {world:w,equipment:e,skills:s,talents:t,'skill-icons':icons}=data;
  const group=(rows=[])=>new Map(rows.map(x=>[String(x.id),x]));
  const nodes=[];
  for(const [job,branches] of Object.entries(t))branches.forEach((b,i)=>{
    const art=icons.trees[job]?.[i];
    nodes.push({id:job+'/'+i,name:b.name,paths:b.paths,image:art?.icon});
    for(const n of b.nodes)nodes.push({...n,id:job+'/'+i+'/'+n.id,image:art?.nodes?.[n.id]});
  });
  const cards=w.cards.map(c=>({...c,gs:w.gs.rows[c.id],grades:w.levels.rows[c.id],
    labels:w.levels.tiers[w.levels.rows[c.id]?.levels]}));
  return {
    關卡:group(w.stages),怪物與首領:group(w.monsters),世界卡片:group(cards),王卡:group(data.cards.cards),
    卡片套裝:group(w.sets),裝備:group(e.items),裝備套裝:group(e.frontier?.sets?.concat(e.frontier.hellSets||[])),
    職業:group(s.jobs.map(j=>s.jobUpdates?.[j.id]?{...j,boost:s.jobUpdates[j.id]}:j)),
    職業技能:group(s.skills.map(x=>({...x,icon:icons.skills[x.id]}))),天賦:group(nodes),
    鍛造:group(Object.entries(s.elements.forge?.levels||{}).map(([k,x])=>({id:'+'+k,...x}))),
    圖像:group(Object.entries(w.sprites).map(([id,x])=>({id,...x}))),
    規則:group([{id:'屬性相剋',...s.elements,forge:undefined},{id:'鍛造規則',...s.elements.forge,levels:undefined,guide:e.frontier?.forge},
      {id:'裝備周目與模式',...e.frontier,sets:undefined,forge:undefined},{id:'無際篇章',...w.frontier},{id:'GS',groups:w.gs.groups}])
  };
}
function fields(a,b,path='',out=[]){
  if(equal(a,b))return out;
  if(a&&b&&typeof a==='object'&&typeof b==='object'){
    for(const k of new Set([...Object.keys(a),...Object.keys(b)]))fields(a[k],b[k],path?path+'.'+k:k,out);
  }else{
    const direction=Number.isFinite(a)&&Number.isFinite(b)?b>a?'提升':'下降':a===undefined?'新增':b===undefined?'移除':'變更';
    out.push({path,from:a??null,to:b??null,direction});
  }
  return out;
}
export function images(data,download){
  const {world:w,equipment:e,skills:s,talents:t,'skill-icons':icons}=data;
  const links=new Map(),issues=[],aliases=[],hashes=new Map();
  const add=(title,path,size)=>{
    if(!path||!/^(?:cards|sprites|icons|items)\/[\w-]+\.png$/.test(path)){issues.push(title+' · 圖像路徑待確認');return}
    if(!links.has(path))links.set(path,{size,owners:[]});
    links.get(path).owners.push(title);
  };
  for(const c of w.cards){
    const source=c.id===94441?w.cards.find(v=>v.id===4441):c;
    if(!equal(source?.image,[300,400]))issues.push(c.name+' · 原卡圖尺寸待確認');
    else add(c.name,'cards/'+source.id+'.png',source.image);
  }
  for(const m of w.monsters){
    const spec=w.sprites[m.sprite];
    if(!spec){issues.push(m.name+' #'+m.id+' · 怪物圖待確認');continue}
    const [x,y,width,height]=spec.rect||[0,0,...spec.size];
    if(![x,y,width,height,...spec.size].every(Number.isInteger)||Math.min(x,y)<0||Math.min(width,height)<=0||
      x+width>spec.size[0]||y+height>spec.size[1])issues.push(m.name+' · 圖片裁切範圍待確認');
    add(m.name,'sprites/'+m.sprite+'.png',spec.size);
  }
  for(const item of e.items){
    add(item.name,item.icon);
    if(item.art)add(item.name,item.art);
  }
  function icon(label,key){
    if(!key)issues.push(label+' · 技能或天賦圖示待確認');
    else add(label,'icons/'+key+'.png');
  }
  for(const skill of s.skills)icon(skill.name,icons.skills[skill.id]);
  for(const [job,trees] of Object.entries(t))trees.forEach((b,i)=>{
    const art=icons.trees[job]?.[i];icon(job+' '+b.name,art?.icon);
    for(const n of b.nodes){
      const key=art?.nodes?.[n.id];
      icon(job+' '+n.name,key);
      if(n.learn&&n.skill&&key!==icons.skills[n.skill])issues.push(n.name+' · 學習節點與技能圖示不同，待確認');
    }
  });
  if(download)for(const [path,{size}] of links){
    try{
      const hash=download(path,size);
      if(hashes.has(hash))aliases.push([hashes.get(hash),path]);else hashes.set(hash,path);
    }catch(error){issues.push(path+' · '+error.message+'，待確認')}
  }
  return {files:links.size,mode:download?'HANS 公開圖檔校驗':'本機路徑、尺寸與圖示對照',issues,aliases};
}
export function compare(before,after,download){
  const prior=grouped(before),next=grouped(after);
  const changes=[],affected=new Set(),summary={};
  const checks={
    關卡:['掉落來源','目標與模式'],怪物與首領:['掉落來源','首領屬性'],世界卡片:['卡片改版紀錄','卡片加成','套裝判定'],
    王卡:['王卡圖鑑','GS'],卡片套裝:['套裝判定','觸發條件'],裝備:['裝備試算','孔位'],裝備套裝:['套裝與戰鬥模式'],
    職業:['職業線倍率'],職業技能:['技能輸出','冷卻時間','技能迷思'],天賦:['配點規則','分支效益'],
    鍛造:['材料及費用','屬性鍛造增傷'],圖像:['圖片快取'],規則:['屬性與鍛造試算','迷思範例']
  };
  for(const [scope,now] of Object.entries(next)){
    const old=prior[scope],stats=summary[scope]={新增:0,移除:0,變更:0};
    for(const id of new Set([...old.keys(),...now.keys()])){
      const a=old.get(id),b=now.get(id);
      if(equal(a,b))continue;
      const action=!a?'新增':!b?'移除':'變更';
      stats[action]++;
      const diff=fields(a,b);
      changes.push({scope,id,name:(b||a).name||id,action,fields:diff});
      const art=/^(?:image|icon|art|sprite)(?:\.|$)/;
      if(a&&b&&diff.some(f=>art.test(f.path))&&diff.every(f=>art.test(f.path)||f.path==='note'&&scope==='怪物與首領')){
        affected.add('圖片快取');continue;
      }
      for(const item of checks[scope])affected.add(item);
      const label=JSON.stringify([a,b]);
      if(/伊夫利特|焰王/.test(label))affected.add('雙伊夫燃燒與火柱');
      if(/讚頌|adoramus/.test(label))affected.add('讚頌雙重分界');
      if(/齊爾/.test(label))affected.add('卡片冷卻');
      if(/猛瑪|踐踏/.test(label))affected.add('猛瑪觸發');
      if(/溢出/.test(label))affected.add('爆擊、詠唱、雙重溢出');
    }
  }
  return {from:before.world.version,to:after.world.version,verified:after.world.verified,summary,changes,affected:[...affected],images:images(after,download)};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2);
  const input=key=>args.find(s=>s.startsWith(key+'='))?.slice(key.length+1);
  const report=compare(snapshot(input('--before')),snapshot(input('--after')||join(root,'site')),args.includes('--images')?checkPublicImage:undefined);
  if(args.includes('--json'))console.log(JSON.stringify(report,null,2));
  else{
    console.log('HANS V'+report.from+' → V'+report.to+'  核對日 '+report.verified);
    console.table(report.summary);
    for(const item of report.changes.slice(0,32))console.log(item.scope,item.action,item.name,item.fields.slice(0,4).map(x=>x.path+' '+x.direction).join('、'));
    console.log('建議複核 '+(report.affected.join('、')||'無資料異動'));
    console.log(report.images.mode+' '+report.images.files+' 份，待確認 '+report.images.issues.length+' 筆，同圖不同路徑 '+report.images.aliases.length+' 組。');
    for(const note of report.images.issues.slice(0,12))console.log(note);
    if(!args.includes('--images'))console.log('未連線。公開圖檔能否讀取及畫面內容待確認。');
  }
}
