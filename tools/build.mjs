import {releases,validateHistory,historyFor} from './card-history.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import HansCards from '../site/loadout.js';
import createAtlas from '../site/atlas.js';
import createCardGS from '../site/gs.js';
import EquipmentModel from '../site/equipment-model.js';
import HansModel from '../site/skill-model.js';
import {renderJobGuides,renderJobComparison,compareJobGuides,compareSix} from './job-guides.mjs';
import {fillExamples,renderRaidGuide} from './myth-examples.mjs';
import {stamp} from './editions.mjs';

// Keep game announcements, viewer annotations and observations distinct.
// A same-version recheck is not a new HANS announcement.
// One version may have several HANS posts. Keep the shared text in the
// version log, and split the balance post by current job for the skill page.
export function jobNews(database,lines){
  const index=lines.findIndex(x=>x.startsWith('### 職業平衡'));
  if(index<0)throw Error('缺少職業平衡公告');
  const jobs=new Map(database.jobs.map(j=>[j.name,j.id])),result={};
  const add=(name,text)=>{
    if(!jobs.has(name)||!text)throw Error('職業公告分組待確認 '+name);
    (result[jobs.get(name)]??=[]).push(text);
  };
  for(const line of lines.slice(index+2)){
    const match=line.match(/職業平衡・([^：]+)：(.+)/);
    if(!match)throw Error('職業公告格式待確認');
    const label=match[1].replace(/（[一二]）$/,''),body=match[2];
    if(label==='盜賊系'){
      for(const job of ['盜賊','刺客','十字斬首者'])add(job,body.split('。')[0]+'。');
      for(const job of ['流氓','魅影追蹤者'])add(job,body.split(job+'－')[1].split('魅影追蹤者－')[0]);
    }else if(!label.includes('、'))add(label,body);
    else if(!body.includes('－')){
      for(const job of label.split('、'))add(job,body);
    }else{
      const [first,next]=label.split('、');
      const [a,b]=body.split(next+'－');
      add(first,a.replace(first+'－',''));add(next,b);
    }
  }
  if(Object.keys(result).length!==jobs.size)throw Error('職業公告遺漏');
  return result;
}
function releaseDetails(news,history){
  const readDoc=file=>JSON.parse(readFileSync(new URL('../docs/'+file,import.meta.url),'utf8'));
  const official=readDoc('hans-announcements.json');
  const {versions}=JSON.parse(readFileSync(site('editions.json'),'utf8'));
  const details={};
  for(const [id,x] of Object.entries(official)){
    if(!news.some(row=>row.id===id&&row.type!=='同版修正')||!x.title||!['archive','news'].includes(x.source)||
      !x.lines.length||x.lines.some(t=>typeof t!=='string'||/[<>]/.test(t)))throw Error('公告文字或版號錯誤 '+id);
  }
  for(const item of news){
    const id=item.id,v=item.version.slice(1),revision=id.includes('-revision-');
    const notes=[];
    const cards=history.records.filter(r=>r.version===id);
    const changes=[...new Set(cards.flatMap(r=>r.changes.map(c=>c.label+
      (c.from!=null&&c.to!=null?'　'+c.from+(c.unit||'')+' → '+c.to+(c.unit||''):'')+
      (c.note?' · '+c.note:''))))];
    if(changes.length)notes.push({name:'卡片改版紀錄',changes});
    if(item.type!=='預告'){
      const logs=versions.filter(x=>x.version===v);
      // V0.34.0 weapon art/dice fixes have a separate write-up. Later
      // viewer skill description revisions cannot be attributed to HANS.
      const log=id==='0.29.0-revision-1222'?logs[1]:revision?null:logs[0];
      if(log?.changes.length){
        const groups=new Map();
        for(const x of log.changes){
          if(!groups.has(x.scope))groups.set(x.scope,[]);
          groups.get(x.scope).push(x.name+' · '+x.labels.join('、'));
        }
        for(const [name,changes] of groups)notes.push({name,changes});
      }
    }
    details[id]={official:official[id]||null,notes};
  }
  return details;
}
const site = file => new URL('../site/'+file,import.meta.url);
// Public world.json remains the canonical, human-readable schema. Preserve
// null, missing fields, order, and all values in the smaller offline copy.
export function packAtlas(world){
  const shapes=[],indices=new Map();
  const data={...world,format:'atlas-rows-v1',shapes};
  for(const key of ['stages','monsters','cards']){
    data[key]=world[key].map(row=>{
      const fields=Object.keys(row),shape=JSON.stringify(fields);
      if(!indices.has(shape))indices.set(shape,shapes.push(fields)-1);
      return [indices.get(shape),...Object.values(row)];
    });
  }
  if(JSON.stringify(createAtlas.unpack(data))!==JSON.stringify(world))throw Error('圖鑑打包前後不一致');
  return data;
}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function offlineEdition(pages,version){
  const keys={html:'boss',skills:'skills',atlas:'atlas',equipment:'equipment',sets:'sets',myths:'myths',updates:'updates'};
  const files=new Map();
  const add=file=>{
    if(files.has(file))return;
    const bytes=readFileSync(site(file));
    files.set(file,/\.(?:js|css|html|svg|webmanifest)$/.test(file)?Buffer.from(bytes.toString('utf8').replaceAll('\r\n','\n')):bytes);
  };
  for(const file of ['index.html','editions.json','manifest.webmanifest','touch-icon.png','favicon.svg','art/relics.png','art/valley-1152.webp','art/valley-1920.webp','art/valley.png'])add(file);
  for(const [name,file] of Object.entries(keys)){
    pages[name]=pages[name].replace(/<meta name="hans-release" content="[a-f0-9]+">\n/g,'');
    for(const m of pages[name].matchAll(/(?:src|href)="\.\/([a-z-]+\.(?:js|css))\?v=/g))add(m[1]);
    files.set(file+'.html',Buffer.from(pages[name]));
  }
  const list=()=>[...files].map(([file,x])=>({file,hash:digest(x)}));
  const revision=digest(JSON.stringify(list())).slice(0,16);
  for(const [name,file] of Object.entries(keys)){
    pages[name]=pages[name].replace('</head>','<meta name="hans-release" content="'+revision+'">\n</head>');
    files.set(file+'.html',Buffer.from(pages[name]));
  }
  return {revision,version,bytes:[...files.values()].reduce((n,b)=>n+b.length,0),files:list()};
}
// Keep long-lived browser caches while making new markup load matching scripts and styles.
function versionAssets(html){
  return html.replace(/((?:src|href)="\.\/)([a-z-]+\.(?:css|js))(?:\?v=[a-f0-9]+)?"/g,(_,start,file)=>{
    const text=readFileSync(site(file),'utf8').replaceAll('\r\n','\n');
    return start+file+'?v='+createHash('sha256').update(text).digest('hex').slice(0,12)+'"';
  });
}
// Publish just the versioned dependency names. No download starts until the
// router chooses a page, so Save-Data and the idle scheduler stay in control.
function priorityAssets(pages){
  const sources=html=>Array.from(html.slice(0,html.indexOf('</head>'))
    .matchAll(/(?:src|href)="(\.\/[a-z-]+\.(?:css|js)\?v=[a-f0-9]{12})"/g),m=>m[1]);
  const targets={skills:sources(pages.skills),equipment:sources(pages.equipment)};
  for(const [page,html] of Object.entries(pages)){
    const local=new Set(sources(html));
    const hints=[];
    for(const [name,urls] of Object.entries(targets)){
      const missing=urls.filter(url=>!local.has(url));
      if(missing.length)hints.push('<meta name="hans-assets-'+name+'" content="'+missing.join(' ')+'">');
    }
    pages[page]=html.replace(/<meta name="hans-assets-(?:boss|skills|equipment)" content="[^"]*">\n/g,'')
      .replace('</head>',hints.join('\n')+'\n</head>');
  }
  return pages;
}
const bossTypes=['MVP','隱藏王','小王'];
const chapterName=n=>n===6?'無際篇章':'第'+('一二三四五六七八九十'[n-1]??n)+'章';
const unique=list=>[...new Set(list)];
// Only include member cards. Use the same drop index and image metadata as the world atlas.
// Keep the existing public JSON taxonomy and historical snapshots stable.
// User-facing filters derive exact attributes separately from the printed card text.
const cardEffects=[
  ['生存',/閃避|減傷|護甲|最大 HP|無敵|復活|護盾|致命傷害|受到傷害 -|受到的傷害 -|擋下/],
  ['回復',/回復|恢復|吸血/],['暴擊',/暴擊/],['反擊',/反擊|反彈|被打破|受到傷害時/],
  ['範圍',/範圍|公尺|濺射/],['控制',/暈眩|魅惑|凍結|冰凍|減速|緩速|定身/],
  ['傷害',/傷害 \+|造成|該次傷害|單次傷害|對頭目|傷害 ×/],
  ['技能',/急速|冷卻|詠唱|施放/],['移動',/移速|移動速度/],
  ['穿透',/穿透/],['六圍',/STR|AGI|DEX|VIT|INT|LUK/],['資源',/拾取|Zeny|尋寶率/],['屬性',/屬性傷害|鎧甲為/]
];

function exportTags(c){
  const text=c.stats.join('、')+' '+c.effect;
  const tags=cardEffects.filter(([,rule])=>rule.test(text)).map(([tag])=>tag);
  return tags.length?tags:['其他'];
};

export function setCatalog(world){
  const atlas=createAtlas(world);
  const members=new Set(world.sets.flatMap(s=>s.cards));
  const cards=world.cards.filter(c=>members.has(c.id)).map(c=>{
    const {id,name,image,slot,region}=c;
    const monster=world.monsters.find(m=>m.id===c.monsterId)?.name;
    const stages=atlas.sources.get(id).map(s=>s.name);
    const source=unique([monster,...stages,...(stages.length?[]:c.sources)].filter(Boolean)).join(' · ')||'待確認';
    return {id,name,slot,image,region,source};
  });
  if(cards.length!==members.size||new Set(world.sets.map(s=>s.id)).size!==world.sets.length)throw Error('套裝或成員卡號不符');
  for(const s of world.sets){
    if(!/^(?:S\d+|pair-\d+)$/.test(s.id)||!s.tiers?.length||!s.cards.every(id=>world.cards.find(c=>c.id===id)?.sets.includes(s.name)))throw Error('套裝欄位不符 '+s.name);
  }
  return {version:world.version,verified:world.verified,sets:world.sets,cards};
}
// Classify by the card album. Some MINI cards do not have a single boss as a source.
export function combatData(world){
  const {4462:mammoth,4430:ifrit,4487:sealed}=world.levels.rows;
  const gs=createCardGS(world.gs.groups,world);
  const hp={},dot={},flee={},armor={},pending=[];
  for(const c of world.cards){
    if(c.effect&&![4430,4487,4462,4148,4978,4276,4354,4641,4352,4651,4679,4242,4643,4672,4690,4458,27298,4995].includes(c.id))pending.push(c.id);
    const stats=gs.level(c).labels.map((_,i)=>gs.level(c,i).stats);
    for(const [table,re] of [[hp,/最大 HP ([+−-][\d.]+)%/u],[dot,/中毒、燃燒與流血傷害 ([+−-][\d.]+)%/u],
      [flee,/閃避 ([+−-][\d.]+)%/u],[armor,/護甲 ([+−-][\d.]+)(?![\d.%])/u]]){
      const values=stats.map(s=>Number(s.match(re)?.[1].replace('−','-')||0));
      if(values.some(Boolean))table[c.id]=values;
    }
  }
  return {tiers:world.levels.tiers[mammoth.levels],cardHP:mammoth.stats[2],hp,dot,flee,armor,pending,
    sharedCap:world.cards.filter(c=>c.id!==27298&&c.sources.includes('特殊機制')).map(c=>c.id).concat(4392,4462),
    procSets:Object.fromEntries(world.sets.filter(s=>['S2','S4','S7'].includes(s.id)).map(s=>[s.id,s.cards])),
    wrath:world.levels.rows[4690].effect[1],
    burningBonus:world.levels.rows[4276].effect[1],
    flame:ifrit.effect[1],pillar:sealed.effect[1],ignite:sealed.effect[2],
    pairPillar:sealed.effect[3],pairFlame:sealed.effect[4],
    flameK:ifrit.effect[2],pillarK:sealed.effect[5],bankRate:sealed.effect[6]};
}
export function encounterData(world,gear){
  const stages=world.stages.map(({id,name,chapter,mode,region,bosses})=>({id,name,chapter,mode,region,bosses}));
  const ids=new Set(stages.flatMap(s=>s.bosses));
  const bosses=world.monsters.filter(m=>ids.has(m.id)).map(({id,name,type,hp,race,element,elementLv})=>({id,name,type,hp,race,element,elementLv}));
  return {stages,bosses,cards:HansCards.extract(world,{all:true}),gear,combat:combatData(world)};
}

export function bossCatalog(world,atlas=createAtlas(world)){
  const {source,verified,version,monsters,sprites,stages}=world;
  const {sources}=atlas;
  const names=new Map(monsters.map(m=>[m.id,m]));
  const order=new Map(stages.map((s,i)=>[s.id,i]));
  const cards=world.cards.filter(c=>bossTypes.includes(c.rarity)).map(c=>{
    const {id,name,slot,stats,rarity,image}=c;
    const m=names.get(c.monsterId);
    const routes=sources.get(id);
    const stageIds=routes.map(s=>s.id);
    const chapters=c.chapters.map(chapterName);
    if(c.raidStage)chapters.push('遠征副本');
    const notes=[...c.notes];
    const labels=routes.filter(s=>!s.hero).map(s=>s.mode==='遠征副本'?s.name+'（副本）':s.name);
    const heroes=routes.filter(s=>s.hero);
    if(heroes.length){
      const groups=Map.groupBy(heroes,s=>s.name.slice(0,s.name.lastIndexOf('・')));
      for(const [place,variants] of groups){
        const modes=variants.map(s=>s.name.slice(place.length+1).replace(/^第.+?章/u,''));
        labels.push(place+'（'+modes.join('／')+'）');
      }
    }
    if(c.sources.includes('世界王'))labels.push('世界王');
    if(c.id===300251)chapters.push('世界王');
    if(c.sources.includes('節慶 NPC'))labels.push('節慶 NPC 抽獎');
    const intruders=routes.filter(s=>s.intruders.includes(c.monsterId));
    if(intruders.length)notes.push('此為可能出現的闖入王。');
    const partners=unique(routes.flatMap(s=>s.duo.includes(c.monsterId)?s.duo.filter(other=>other!==c.monsterId):[]));
    if(partners.length)notes.push('與'+partners.map(id=>names.get(id).name).join('、')+'組成雙王。');
    if(c.dropRate.startsWith('V'))notes.push(c.dropRate+'。現行個人取得率待確認。');
    if(c.sets.length)notes.push('可參與「'+c.sets.join('」、「')+'」組合。');
    const special=c.effect.match(/^【([^】]+)】(.+)$/u);
    const tags=exportTags(c);
    return {
      id,name,rarity,...(c.region?{region:c.region}:{}),...(c.mechanismPending?{mechanismPending:true}:{}),category:createCardGS.cardCategory(c),chapter:chapters[0]??'待確認',chapters,slot,gs:world.gs.rows[id][0],
      combos:world.sets.filter(s=>s.cards.includes(id)).map(({id,name})=>({id,name})),
      skill:special?.[1]??(c.effect?'特殊效果':'原卡屬性'),
      effect:special?.[2]||(c.effect||stats.join('、')),stats,
      boss:m?.name??(c.sources.includes('英雄')?'帶英雄詞綴的精英':'待確認'),
      stage:labels.join('、')||'待確認',stageId:stageIds[0]??null,stageIds,
      dropRate:'待確認',note:notes.join(''),tags,monsterId:m?.id??null,
      sprite:m&&sprites[m.sprite]?{id:m.sprite,...sprites[m.sprite]}:null,image
    };
  });
  const chapters=[...new Set(stages.map(s=>s.chapter).filter(Boolean))].sort((a,b)=>a-b).map(chapterName);
  chapters.push('遠征副本','世界王','待確認');
  cards.sort((a,b)=>chapters.indexOf(a.chapter)-chapters.indexOf(b.chapter)||
    bossTypes.indexOf(a.rarity)-bossTypes.indexOf(b.rarity)||
    (order.get(a.stageId)??Infinity)-(order.get(b.stageId)??Infinity)||a.id-b.id);
  return {version,verified,source,groups:world.gs.groups,cards};
}

export function compile(){
  const world=JSON.parse(readFileSync(site('world.json'),'utf8'));
  const setsSheet=readFileSync(site('sets.html'),'utf8').replaceAll('\r\n','\n');
  const setsBlock=/(<script type="application\/json" id="set-data">)[\s\S]*?(<\/script>)/;
  if(!setsBlock.test(setsSheet))throw Error('卡片套裝頁缺少內嵌資料');
  const sets=setsSheet.replace(setsBlock,(_,open,end)=>open+JSON.stringify(setCatalog(world)).replaceAll('<','\\u003c')+end);
  const database=JSON.parse(readFileSync(site('skills.json'),'utf8'));
  if(world.stages.some(s=>world.forgeAreas?.[s.id]!==HansModel.forgeArea(s,database.elements.forge.combat)))
    throw Error('關卡鍛造範圍與職業技能不一致');
  const gear=JSON.parse(readFileSync(site('equipment.json'),'utf8'));
  const counts={'關卡':world.stages.length,'怪物':world.monsters.length,'卡片':world.cards.length,'裝備':gear.items.length};
  const gearSheet=readFileSync(site('equipment.html'),'utf8').replaceAll('\r\n','\n')
    .replace(/(<nav id="tabs"[^>]*>)([\s\S]*?)(<\/nav>)/,(_,open,entries,end)=>
      open+entries.replace(/(關卡|怪物|卡片|裝備)<small>\d+<\/small>/g,(_,key)=>key+'<small>'+counts[key]+'</small>')+end);
  const gearBlock=/(<script type="application\/json" id="equipment-data">)[\s\S]*?(<\/script>)/;
  if(!gearBlock.test(gearSheet)||gear.source!==world.source||gear.version!==world.version)throw Error('裝備頁缺少內嵌區塊或資料版本不一致');
  const sourceIndex=createAtlas(world);
  const gearData=EquipmentModel.buildEquipment(world,gear.items,gear.frontier,database.jobs,sourceIndex.raidGearGuide);
  if(gearData.items.length!==gear.items.length||gearData.items.some(x=>(x.icon&&!/^items\/[1-9]\d*(?:_v2)?\.png$/.test(x.icon))||
    (x.art&&!/^items\/[1-9]\d*(?:_v2)?_art\.png$/.test(x.art))))throw Error('裝備清單或圖片路徑有誤');
  const forgeBlock=/(<script type="application\/json" id="forge-data">)[\s\S]*?(<\/script>)/;
  if(!forgeBlock.test(gearSheet))throw Error('裝備頁缺少鍛造屬性資料區塊');
  const {names,chart,cap,forge}=database.elements;
  const guideForge=gear.frontier.forge;
  const stones=new Set(guideForge.materials.filter(m=>m.type.startsWith('屬性石')).map(m=>m.id));
  if(Object.keys(forge.levels).length!==guideForge.maxLevel||forge.levels[guideForge.maxLevel].dmg!==guideForge.maxBonus||
      Object.entries(forge.recipes).some(([k,ids])=>!names[k]||!ids.length||ids.some(id=>!stones.has(id))))
    throw Error('鍛造配方、等級或最高增傷與裝備資料不一致');
  const rules=world.cards.filter(c=>c.elementRule).map(({id,name,slot,elementRule})=>({id,name,slot,elementRule}));
  const regions=Object.entries(world.frontier.zones).map(([region,{armor,elements,boss}])=>({region,armor,elements,boss}));
  const equipment=gearSheet.replace(forgeBlock,(_,open,end)=>open+JSON.stringify({names,chart,cap,forge,skills:{},rules,regions}).replaceAll('<','\\u003c')+end)
    .replace(gearBlock,(_,open,end)=>open+JSON.stringify(gearData).replaceAll('<','\\u003c')+end);
  const catalog=bossCatalog(world,sourceIndex);
  const template=readFileSync(site('boss.html'),'utf8').replaceAll('\r\n','\n');
  const block=/(<script type="application\/json" id="catalog">)[\s\S]*?(<\/script>)/;
  if(!block.test(template))throw new Error('找不到內嵌資料區塊');
  const json=JSON.stringify(catalog).replaceAll('<','\\u003c');
  const pick=rows=>Object.fromEntries(catalog.cards.map(c=>[c.id,rows[c.id]]));
  const bossSets=world.sets.filter(s=>s.cards.some(id=>catalog.cards.some(c=>c.id===id)));
  const members=new Set(bossSets.flatMap(s=>s.cards));
  const levels={levels:{tiers:world.levels.tiers,rows:pick(world.levels.rows)},gs:{rows:pick(world.gs.rows)},
    drops:Object.fromEntries(world.cards.filter(c=>bossTypes.includes(c.rarity)).map(c=>[c.id,sourceIndex.cardDrops(c)])),
    sets:bossSets,members:Object.fromEntries(world.cards.filter(c=>members.has(c.id)).map(c=>[c.id,c.name]))};
  const levelBlock=/(<script type="application\/json" id="boss-levels">)[\s\S]*?(<\/script>)/;
  if(!levelBlock.test(template))throw new Error('王卡頁缺少等級資料');
  const html=template.replace(block,(_,open,end)=>open+json+end)
    .replace(levelBlock,(_,open,end)=>open+JSON.stringify(levels).replaceAll('<','\\u003c')+end);
  const rows=[['卡片 ID','卡名','卡冊分類','章節與副本','部位','原卡屬性','特殊能力','特殊效果','關聯怪物','關卡與取得來源','實際個人掉率','補充','遊戲版本','核對日期','遊戲來源',...catalog.groups.map(g=>g.name+'原卡 GS（推算）')]];
  for(const c of catalog.cards){
    const special=c.skill!=='原卡屬性';
    rows.push([c.id,c.name,c.rarity,c.chapters.join('、'),c.slot,c.stats.join('、'),special?c.skill:'',special?c.effect:'',c.boss,c.stage,c.dropRate,c.note,'V'+catalog.version,catalog.verified,catalog.source,...c.gs.map(v=>v??'待確認')]);
  }
  const field=v=>{
    const s=String(v);
    if(/^[\s]*[+=@-]/.test(s))throw new Error('CSV 欄位不能以公式開頭');
    return '"'+s.replaceAll('"','""')+'"';
  };
  const csv='\ufeff'+rows.map(r=>r.map(field).join(',')).join('\r\n')+'\r\n';
  const sheet=readFileSync(site('skills.html'),'utf8').replaceAll('\r\n','\n');
  const slot=/(<script type="application\/json" id="skill-data">)[\s\S]*?(<\/script>)/;
  if(!slot.test(sheet))throw new Error('技能頁缺少內嵌資料區塊');
  const talents=JSON.parse(readFileSync(site('talents.json'),'utf8'));
  const icons=JSON.parse(readFileSync(site('skill-icons.json'),'utf8'));
  if(database.version!==world.version)throw Error('職業技能與世界版本不一致');
  const iconSlot=/(<script type="application\/json" id="skill-icons">)[\s\S]*?(<\/script>)/;
  const keys=[...new Set([...Object.values(icons.skills),...Object.values(icons.trees).flat().flatMap(b=>[b.icon,...Object.values(b.nodes)])])].sort();
  if(!iconSlot.test(sheet)||icons.version!==database.version||keys.some(k=>typeof k!=='string'||!/^[a-z0-9_-]+$/.test(k)))throw Error('技能圖示版本或代碼有誤');
  const source=readFileSync(site('image-cache.js'),'utf8').replaceAll('\r\n','\n');
  const iconIds=/(const iconIds=`)[\s\S]*?(`\.trim\(\))/;
  if(!iconIds.test(source))throw Error('缺少技能圖示快取清單');
  const itemPaths=/(const itemPaths=`)[\s\S]*?(`\.trim\(\))/;
  if(!itemPaths.test(source))throw Error('缺少裝備圖片快取清單');
  const paths=unique(gearData.items.flatMap(x=>x.art?[x.icon,x.art]:[x.icon]).filter(Boolean)).sort();
  const lines=(entries,cols)=>entries.map((entry,i)=>(i%cols===0?'\n':' ')+entry).join('')+'\n';
  const cards=world.cards.filter(c=>c.image).map(c=>c.id);
  const sprites=Object.keys(world.sprites).sort();
  const digests=JSON.parse(readFileSync(new URL('./art-digests.json',import.meta.url)));
  const families=[paths,keys.map(k=>'icons/'+k+'.png'),sprites.map(k=>'sprites/'+k+'.png'),cards.map(k=>'cards/'+k+'.png')];
  const equivalents=families.flatMap(list=>{
    const byHash=new Map();
    for(const path of list){
      const hash=digests[path];
      if(!/^[a-f0-9]{64}$/.test(hash))throw Error('缺少圖片核對記錄 '+path);
      if(!byHash.has(hash))byHash.set(hash,[]);
      byHash.get(hash).push(path);
    }
    // Prefer original player skill icons over alternate versions.
    return [...byHash.values()].filter(a=>a.length>1).map(a=>a.sort((x,y)=>Number(y.startsWith('icons/sm_'))-Number(x.startsWith('icons/sm_'))));
  });
  const worker=source.replace(/const equivalent=\[[^;]*\];/,'const equivalent='+JSON.stringify(equivalents)+';').replace(/(const cardIds=`)[\s\S]*?(`\.trim\(\))/,(_,open,end)=>open+lines(cards,16)+end)
    .replace(/(const spriteIds=`)[\s\S]*?(`\.trim\(\))/,(_,open,end)=>open+lines(sprites,8)+end)
    .replace(iconIds,(_,open,end)=>open+lines(keys,8)+end)
    .replace(itemPaths,(_,open,end)=>open+lines(paths,6)+end);
  const treeSlot=/(<script type="application\/json" id="talent-data">)[\s\S]*?(<\/script>)/;
  if(!treeSlot.test(sheet))throw new Error('職業技能頁缺少天賦資料區塊');
  // Share only verified expedition roll tiers, not monster and exchange drops.
  const raidTier=new Map(gearData.stages.filter(s=>s.mode==='遠征副本'&&s.perTen).map(s=>[s.id,s.tier]));
  const raidTiers={};
  for(const item of gearData.items){
    const tiers=unique(item.direct.map(id=>raidTier.get(id)).filter(Boolean)).sort((a,b)=>a-b);
    if(tiers.length&&!item.starter&&!item.hellSet)raidTiers[item.id]=tiers;
  }
  const raidLevels=gearData.raidLevels.map(({id,label,gear,affix})=>({id,label,gear,affix}));
  const encounters=encounterData(world,{...gear,raidTiers,raidLevels});
  const targets=/<script type="application\/json" id="encounter-data">[\s\S]*?<\/script>/;
  if(!targets.test(sheet))throw Error('缺少副本試算資料');
  const balance=jobNews(database,JSON.parse(readFileSync(new URL('../docs/hans-announcements.json',import.meta.url),'utf8'))[database.version].lines);
  const newsSlot=/<script type="application\/json" id="balance-data">[\s\S]*?<\/script>/;
  let skills=sheet.replace(newsSlot,()=>'<script type="application/json" id="balance-data">'+JSON.stringify(balance).replaceAll('<','\\u003c')+'</script>').replace(targets,()=>'<script type="application/json" id="encounter-data">'+JSON.stringify(encounters).replaceAll('<','\\u003c')+'</script>').replace(slot,(_,open,end)=>open+JSON.stringify(database).replaceAll('<','\\u003c')+end)
    .replace(treeSlot,(_,open,end)=>open+JSON.stringify(talents).replaceAll('<','\\u003c')+end)
    .replace(iconSlot,(_,open,end)=>open+JSON.stringify(icons).replaceAll('<','\\u003c')+end);
  const news=releases();
  const history=JSON.parse(readFileSync(new URL('../docs/card-history.json',import.meta.url),'utf8'));
  validateHistory(world,history,news);
  function embedHistory(page,cards){
    const slot=/(<script type="application\/json" id="card-history">)[\s\S]*?(<\/script>)/;
    if(!slot.test(page))throw Error('卡片改版紀錄區塊遺失');
    const data=JSON.stringify(historyFor(history,news,cards)).replaceAll('<','\\u003c');
    return page.replace(slot,(_,start,end)=>start+data+end);
  }
  if(news[0]?.version!=='V'+world.version)throw Error('版本記錄與世界版本不一致');
  const atlasSlot=/(<script type="application\/json" id="atlas-data">)[\s\S]*?(<\/script>)/;
  const book=readFileSync(site('atlas.html'),'utf8').replaceAll('\r\n','\n')
    .replace(/data-equipment="\d+"/,'data-equipment="'+counts['裝備']+'"');
  if(!atlasSlot.test(book)||!news.length)throw new Error('世界圖鑑缺少資料區塊或公告');
  const atlas=book.replace(atlasSlot,(_,open,end)=>open+JSON.stringify(packAtlas(world)).replaceAll('<','\\u003c')+end);
  const updatesSlot=/(<script type="application\/json" id="updates-data">)[\s\S]*?(<\/script>)/;
  const timeline=readFileSync(site('updates.html'),'utf8').replaceAll('\r\n','\n');
  if(!updatesSlot.test(timeline))throw new Error('版本記錄頁缺少公告區塊');
  const info={version:world.version,verified:world.verified,news,details:releaseDetails(news,history)};
  const updates=timeline.replace(updatesSlot,(_,open,end)=>open+JSON.stringify(info).replaceAll('<','\\u003c')+end);
  const jobs=new Map(database.jobs.map(j=>[j.id,j.name]));
  const guide={...encounters.combat,elements:database.elements,
    gemini:world.levels.rows[4354],pharaoh:world.levels.rows[4148],
    skills:database.skills.filter(s=>s.model).map(({id,name,job,type,cast,castKind})=>
      ({id,name,job:jobs.get(job),type,cast,castKind})),
    adoramus:database.skills.find(s=>s.id==='adoramus'),
    firebolt:database.skills.find(s=>s.id==='firebolt').value};
  const guideData={world,skills:database,talents,combat:encounters.combat,equipment:gear};
  const plans=compareJobGuides(guideData);
  const guides=renderJobGuides(guideData,plans);
  const six=compareSix(guideData,plans);
  const comparison=renderJobComparison(guideData,plans,six);
  const presets=Object.values(six).flat().map(o=>({job:o.row.c.id,stage:o.row.stage,
    title:o.row.s.name+(o.row.route==='a'?'左線':'右線'),hash:o.link,slots:o.group.map(x=>x.s.id)}));
  const presetSlot=/<script type="application\/json" id="quick-presets">[\s\S]*?<\/script>/;
  if(!presetSlot.test(skills))throw Error('缺少快速配點資料');
  skills=skills.replace(presetSlot,()=>'<script type="application/json" id="quick-presets">'+JSON.stringify(presets).replaceAll('<','\\u003c')+'</script>');
  const jobNames={"arch_bishop":"大主教","royal_guard":"皇家禁衛隊","warlock":"咒術士","sorcerer":"元素使（妖術師）","guillotine_cross":"十字斬首者（刺客）"};
  const guidePages=Object.entries(guides).map(([id,html])=>{
    const header='<section data-myth="'+id+'" aria-labelledby="'+id+'-title" hidden>\n'+
      '   <div class="myth-intro"><span class="myth-duo" aria-hidden="true"><span class="myth-image"></span></span>'+
      '<div><small>職業 · 技能評價與七孔配裝</small><h2 id="'+id+'-title">'+jobNames[id]+'的兩套輸出方案</h2></div></div>\n';
    const intro=html.replace('<div class="job-guide-intro">','<aside class="myth-verdict"><small class="myth-proof">結論與推薦</small>')
      .replace('</div><div class="myth-grid">','</aside><div class="myth-grid">');
    const related=id==='guillotine_cross'?'<div class="myth-links"><a href="./myths.html#myths/ambush">群怪與單王怎麼選？十字撕裂斬、彈射刀刃與伏擊 →</a></div>':'';
    return header+'   '+related+intro+'\n   <p class="job-method">帶入試算會替換這條職業線的配點與插卡，沿用自己的面板和裝備。可在帶入提示按「復原帶入」。第五章方案選莫洛克化身・真，遠征方案選地獄 IV 森靈皇后。</p>\n  </section>';
  }).join('\n  ');
  const myths=fillExamples(readFileSync(site('myths.html'),'utf8').replaceAll('\r\n','\n')
    .replace(/<!-- raid-guide -->[\s\S]*?<!-- \/raid-guide -->/,()=>renderRaidGuide(sourceIndex))
    .replace(/<!-- job-guides -->[\s\S]*?<!-- \/job-guides -->/,()=>'<!-- job-guides -->\n  '+comparison+'\n  '+guidePages+'\n  <!-- /job-guides -->')
    .replace(/<p class="section-meta">HANS [^<]*<\/p>/,'<p class="section-meta">HANS V'+world.version+'　·　'+world.verified+' 核對</p>'),guide,HansModel);
  const reviewed=stamp(myths,{world,skills:database,equipment:gear,talents},JSON.parse(readFileSync(site('editions.json'),'utf8')).review);
  const pages=priorityAssets({
    html:versionAssets(embedHistory(html,catalog.cards)),skills:versionAssets(skills),
    atlas:versionAssets(embedHistory(atlas,world.cards)),equipment:versionAssets(equipment),
    sets:versionAssets(sets),myths:versionAssets(reviewed),updates:versionAssets(updates)
  });
  const offline=offlineEdition(pages,world.version);
  return {...pages,csv,worker,catalog,news,guide,offline};
}
if(process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const {html,csv,skills,worker,atlas,equipment,sets,myths,updates,catalog,offline}=compile();
  writeFileSync(site('offline.json'),JSON.stringify(offline)+'\n');
  writeFileSync(site('myths.html'),myths);
  writeFileSync(site('sets.html'),sets);
  writeFileSync(site('image-cache.js'),worker);
  writeFileSync(site('cards.json'),JSON.stringify(catalog,null,2)+'\n');
  writeFileSync(site('atlas.html'),atlas);
  writeFileSync(site('equipment.html'),equipment);
  writeFileSync(site('boss.html'),html);
  writeFileSync(site('cards.csv'),csv);
  writeFileSync(site('skills.html'),skills);
  writeFileSync(site('updates.html'),updates);
}
