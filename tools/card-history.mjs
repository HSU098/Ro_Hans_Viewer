// Compare published, normalized HANS data only. Never fetch or execute a game script.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import createGS from '../site/gs.js';
import CardUI from '../site/card-ui.js';
import createAtlas from '../site/atlas.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const historyPath=new URL('../docs/card-history.json',import.meta.url);
const json=value=>JSON.stringify(value);
const byId=items=>new Map(items.map(item=>[item.id,item]));
const union=(a,b)=>new Set([...a.keys(),...b.keys()]);
const same=(a,b)=>json(a)===json(b);

export function releases(){
  const news=read('docs/GAME_UPDATES.md').split(/\r?\n/).filter(line=>line.startsWith('| V')).map(line=>{
    const [version,date,type,name,summary]=line.slice(1,-1).split('|').map(x=>x.trim());
    if(!summary||!/^V\d+\.\d+\.\d+$/.test(version))throw Error('版本紀錄格式有誤');
    const suffix=type==='同版修正'?'-revision-'+date.replace('/',''):type==='預告'?'-preview':'';
    return {id:version.slice(1)+suffix,version,date,type,name,summary};
  });
  if(new Set(news.map(x=>x.id)).size!==news.length)throw Error('版本記錄連結重複');
  return news;
}

// Match by stable IDs, grade labels and GS group names, never by position across versions.
export function snapshot(world){
  const gs=createGS(world.gs.groups,world);
  const cards=new Map();
  for(const card of [...world.cards].sort((a,b)=>a.id-b.id)){
    const {id,name,slot,dropRate,stats,effect,notes,elementRule}=card;
    const groups=world.gs.groups.map(g=>g.name);
    const grades=gs.level(card).labels.map((grade,i)=>{
      const row=gs.level(card,i);
      const scores=world.gs.rows[id]?.[i];
      if(!scores||scores.length!==groups.length||!scores.every(Number.isFinite))throw Error('卡片 GS 資料不完整 #'+id+' '+grade);
      return {grade,stats:row.stats,effect:row.effect,gs:Object.fromEntries(groups.map((g,j)=>[g,scores[j]]).sort())};
    });
    if(cards.has(id)||new Set(grades.map(g=>g.grade)).size!==grades.length)throw Error('卡號或卡級重複 #'+id);
    cards.set(id,{id,name,slot,dropRate,stats,effect,notes,elementRule,grades});
  }
  const sets=world.sets.map(({id,name,cards,effect,tiers,levels,note})=>({id,name,cards,effect,tiers,levels,note}))
    .sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  return {cards,sets:byId(sets)};
}
export function fingerprint(world){
  const {cards,sets}=snapshot(world);
  return createHash('sha256').update(json([[...cards],[...sets]])).digest('hex');
}

// A renamed effect, different damage basis, or changed unit is not a numeric decrease.
function compareText(changes,label,before,after,grade){
  if(before===after)return;
  if(!before||!after){
    changes.push({label,grade,type:before?'remove':'add',note:before||after});
    return;
  }
  const pattern=/[−+-]?\d+(?:\.\d+)?%?/gu;
  const a=before.match(pattern)??[],b=after.match(pattern)??[];
  const skeleton=s=>s.replace(pattern,x=>x.endsWith('%')?'#%':'#');
  if(a.length&&a.length===b.length&&skeleton(before)===skeleton(after)){
    let i=0;
    for(const m of after.matchAll(pattern)){
      const n=x=>Number(x.replace('−','-').replace('%',''));
      const from=n(a[i]),to=n(b[i++]);
      if(from===to)continue;
      const pct=m[0].endsWith('%');
      const unit=pct?'%':after.slice(m.index+m[0].length).match(/^\s*(秒|次|倍|隻|座|層|公尺|點|張)/u)?.[1]||'';
      changes.push({label:a.length>1?label+' · 第 '+i+' 項':label,grade,from,to,unit,note:a.length>1?after:undefined});
    }
    return;
  }
  changes.push({label,grade,type:'change',note:'原為「'+before+'」，改為「'+after+'」。'});
}
function compareStats(changes,a,b,grade){
  const split=s=>CardUI.splitStats(s).map(x=>{
    const m=x.match(/^(.+?)\s+([−+-]?\d+(?:\.\d+)?)\s*(%|次)?$/u);
    return m?[m[1]+'|'+(m[3]||''),{label:m[1],value:Number(m[2].replace('−','-')),unit:m[3]||'',text:x}]:null;
  });
  const left=split(a),right=split(b);
  if([...left,...right].includes(null)||new Map(left).size!==left.length||new Map(right).size!==right.length)
    return compareText(changes,'屬性',a,b,grade);
  const l=new Map(left),r=new Map(right);
  for(const key of union(l,r)){
    const x=l.get(key),y=r.get(key);
    if(!x||!y)compareText(changes,'屬性',x?.text,y?.text,grade);
    else if(x.value!==y.value)changes.push({grade,label:y.label,unit:y.unit,from:x.value,to:y.value});
  }
}
export function compareWorlds(previous,next){
  const old=snapshot(previous),now=snapshot(next);
  const result=new Map();
  for(const id of union(old.cards,now.cards)){
    const a=old.cards.get(id),b=now.cards.get(id),changes=[];
    if(!b)throw Error('卡號移除或換號，請先人工核對 #'+id);
    if(!a)changes.push({label:'新增卡片',type:'add',note:'本版首次登錄，沒有同卡舊值可比較。'});
    else if(!same(a,b)){
      for(const [key,label] of [['name','卡名'],['slot','部位'],['dropRate','掉落率']])
        compareText(changes,label,a[key],b[key]);
      if(!same(a.notes,b.notes))compareText(changes,'補充說明',a.notes.join(' '),b.notes.join(' '));
      if(a.elementRule!==b.elementRule&&a.effect===b.effect)compareText(changes,'屬性規則',a.elementRule,b.elementRule);
      const la=new Map(a.grades.map(g=>[g.grade,g])),lb=new Map(b.grades.map(g=>[g.grade,g]));
      for(const grade of union(la,lb)){
        const x=la.get(grade),y=lb.get(grade);
        if(!x||!y){
          const row=x||y;
          changes.push({label:'卡片等級',grade,type:x?'remove':'add',note:[row.stats,row.effect,...Object.entries(row.gs).map(([k,v])=>k+' GS '+v)].filter(Boolean).join(' · ')});
          continue;
        }
        if(x.stats!==y.stats)compareStats(changes,x.stats,y.stats,grade);
        compareText(changes,'特殊效果',x.effect,y.effect,grade);
        for(const key of new Set([...Object.keys(x.gs),...Object.keys(y.gs)])){
          const from=x.gs[key],to=y.gs[key];
          if(from!==to)changes.push({grade,label:key+' GS（推算）',from,to});
        }
      }
      if(!same(a.stats,b.stats)&&a.grades[0].stats===b.grades[0].stats)
        compareStats(changes,a.stats.join('、'),b.stats.join('、'),b.grades[0].grade);
      if(a.effect!==b.effect&&a.grades[0].effect===b.grades[0].effect)
        compareText(changes,'原卡特效',a.effect,b.effect);
    }
    if(changes.length)result.set(id,changes);
  }
  for(const key of union(old.sets,now.sets)){
    const a=old.sets.get(key),b=now.sets.get(key);
    if(same(a,b))continue;
    for(const id of new Set([...(a?.cards||[]),...(b?.cards||[])])){
      if(!old.cards.has(id))continue;
      const rows=result.get(id)||[],s=b||a;
      if(!a?.cards.includes(id)||!b?.cards.includes(id)){
        const added=b?.cards.includes(id);
        rows.push({label:s.name,type:added?'add':'remove',note:(added?'加入套裝。':'移出套裝。')+s.effect});
      }else{
        compareText(rows,s.name,a.effect,b.effect);
        compareText(rows,s.name+' · 限制',a.note,b.note);
        for(const [field,prop] of [['tiers','count'],['levels','level']]){
          const l=new Map(a[field]?.map(t=>[t[prop],t.effect])),r=new Map(b[field]?.map(t=>[t[prop],t.effect]));
          for(const k of union(l,r))compareText(rows,s.name+' · '+(prop==='count'?k+' 件':'主卡 '+k),l.get(k),r.get(k));
        }
      }
      if(rows.length)result.set(id,rows);
    }
  }
  return result;
}

export function validateHistory(world,log,news=releases()){
  if(log.fingerprint!==fingerprint(world))throw Error('卡片數值或效果有異動尚未記錄。先執行 node tools/card-history.mjs 比對。');
  const versions=byId(news),cards=byId(world.cards);
  if(!versions.has(log.last)||versions.get(log.last).version!=='V'+world.version)throw Error('最新核對的卡片版本不符');
  if(!versions.has(log.baseline))throw Error('找不到卡片基準版本');
  for(const {version,ids,changes,kind} of log.records){
    if(!versions.has(version)||versions.get(version).type==='預告')throw Error('卡片紀錄無對應更新 '+version);
    if(!ids.length||ids.some(id=>!cards.has(id))||new Set(ids).size!==ids.length)throw Error('卡片紀錄卡號不符 '+version);
    if(!changes.length||kind&&!['公告','比對','規則','新增','修正'].includes(kind))throw Error('異動種類錯誤 '+version);
    for(const {label,from,to,note,type} of changes){
      if(!label||(from==null&&to==null&&!note)||[from,to].some(v=>v!=null&&!Number.isFinite(v))||
        (type&&!['add','remove','change','formula'].includes(type)))throw Error('無法核對卡片異動 '+version+' #'+ids[0]+' '+label);
    }
  }
}
export function historyFor(log,news,cards){
  const keep=new Set(cards.map(c=>c.id));
  const data=[];
  for(const {version,date,type,id} of news){
    const entries=new Map();
    for(const record of log.records){
      if(record.version!==id)continue;
      for(const card of record.ids){
        if(!keep.has(card))continue;
        const key=record.kind==='規則'?'規則':'卡片';
        const k=card+'/'+key;
        if(!entries.has(k))entries.set(k,{card,rule:key==='規則',changes:[]});
        if(record.kind==='新增')entries.get(k).added=true;
        entries.get(k).changes.push(...record.changes);
      }
    }
    // Many cards share one rule. Embed it once, even for offline file:// use.
    const compact=new Map();
    for(const {card,rule,changes,added} of entries.values()){
      const key=json([rule,changes,added]);
      if(!compact.has(key))compact.set(key,{ids:[],rule,changes,...(added?{added}:{})});
      compact.get(key).ids.push(card);
    }
    if(entries.size)data.push({version,date,id,type,entries:[...compact.values()]});
  }
  const start=news.find(n=>n.id===log.baseline);
  return {baseline:start.version,events:data};
}

function run(){
  const world=JSON.parse(read('site/world.json'));
  const log=JSON.parse(readFileSync(historyPath,'utf8'));
  const news=releases();
  if(fingerprint(world)===log.fingerprint&&log.last===news[0]?.id){
    validateHistory(world,log,news);
    console.log('已核對 '+world.cards.length+' 張卡片，目前沒有未記錄的數值或效果異動。');
    return;
  }
  // The build is blocked on an unrecorded change, so the previous atlas remains intact.
  const previous=createAtlas.unpack(JSON.parse(read('site/atlas.html').match(/id="atlas-data">([\s\S]+?)<\/script>/)[1]));
  if(fingerprint(previous)!==log.fingerprint)throw Error('上一版圖鑑與已核對的歷史不符，請先檢查原始資料。');
  const rows=compareWorlds(previous,world);
  for(const [id,changes] of rows)console.log('#'+id+' '+json(changes));
  const [flag,version]=process.argv.slice(2);
  if(!flag){
    console.log(rows.size+' 張卡片待核對。核對後用 node tools/card-history.mjs --record 公告編號 寫入本機。');
    return;
  }
  if(flag!=='--record'||!version||news[0]?.id!==version||news[0].version!=='V'+world.version||
    news[0].type==='預告'||log.last===version||(!rows.size&&fingerprint(world)!==log.fingerprint))throw Error('請先新增對應的版本或同版修正紀錄，再核對差異。');
  const previousIds=byId(previous.cards);
  for(const [id,changes] of rows)log.records.push({version,kind:previousIds.has(id)?'比對':'新增',ids:[id],changes});
  log.last=version;
  log.fingerprint=fingerprint(world);
  validateHistory(world,log,news);
  writeFileSync(historyPath,JSON.stringify(log,null,2)+'\n');
  console.log('已記錄 '+rows.size+' 張卡片的異動。請檢查公式與單位後再建置。');
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))run();
