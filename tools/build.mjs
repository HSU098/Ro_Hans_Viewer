import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import HansCards from '../site/loadout.js';
import createAtlas from '../site/atlas.js';

const site = file => new URL('../site/'+file,import.meta.url);
// Keep long-lived browser caches while making new markup load matching scripts and styles.
function versionAssets(html){
  return html.replace(/((?:src|href)="\.\/)([a-z-]+\.(?:css|js))(?:\?v=[a-f0-9]+)?"/g,(_,start,file)=>{
    const text=readFileSync(site(file),'utf8').replaceAll('\r\n','\n');
    return start+file+'?v='+createHash('sha256').update(text).digest('hex').slice(0,12)+'"';
  });
}
const bossTypes=['MVP','隱藏王','小王'];
const chapterName=n=>'第'+('一二三四五六七八九十'[n-1]??n)+'章';
const unique=list=>[...new Set(list)];
const categories=[
  ['生存',/閃避|減傷|護甲|最大 HP|無敵|復活|護盾|致命傷害|受到傷害 -|受到的傷害 -|擋下/],
  ['回復',/回復|恢復|吸血/],['暴擊',/暴擊/],['反擊',/反擊|反彈|被打破|受到傷害時/],
  ['範圍',/範圍|公尺|濺射/],['控制',/暈眩|魅惑|凍結|冰凍|減速|緩速|定身/],
  ['傷害',/傷害 \+|造成|該次傷害|單次傷害|對頭目|傷害 ×/],
  ['技能',/急速|冷卻|詠唱|施放/],['移動',/移速|移動速度/],
  ['穿透',/穿透/],['六圍',/STR|AGI|DEX|VIT|INT|LUK/],['資源',/拾取|Zeny|尋寶率/]
];

// Classify by the card album. Some MINI cards do not have a single boss as a source.
export function encounterData(world){
  const stages=world.stages.map(({id,name,mode,bosses})=>({id,name,mode,bosses}));
  const ids=new Set(stages.flatMap(s=>s.bosses));
  const bosses=world.monsters.filter(m=>ids.has(m.id)).map(({id,name,type,hp,race,element})=>({id,name,type,hp,race,element}));
  return {stages,bosses,cards:HansCards.extract(world)};
}

export function bossCatalog(world){
  const {source,verified,version,monsters,sprites,stages}=world;
  const {sources}=createAtlas(world);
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
    if(c.sources.includes('節慶 NPC'))labels.push('節慶 NPC 抽獎');
    const intruders=routes.filter(s=>s.intruders.includes(c.monsterId));
    if(intruders.length)notes.push('此為可能出現的闖入王。');
    const partners=unique(routes.flatMap(s=>s.duo.includes(c.monsterId)?s.duo.filter(other=>other!==c.monsterId):[]));
    if(partners.length)notes.push('與'+partners.map(id=>names.get(id).name).join('、')+'組成雙王。');
    if(c.dropRate.startsWith('V'))notes.push(c.dropRate+'。現行個人取得率待確認。');
    if(c.sets.length)notes.push('可參與「'+c.sets.join('」、「')+'」組合。');
    const special=c.effect.match(/^【([^】]+)】(.+)$/u);
    const text=stats.join('、')+' '+c.effect;
    const tags=categories.filter(([,rule])=>rule.test(text)).map(([tag])=>tag);
    if(!tags.length)tags.push('其他');
    return {
      id,name,rarity,chapter:chapters[0]??'待確認',chapters,slot,gs:world.gs.rows[id][0],
      skill:special?.[1]??(c.effect?'特殊效果':'原卡屬性'),
      effect:special?.[2]||(c.effect||stats.join('、')),stats,
      boss:m?.name??(c.sources.includes('英雄')?'帶英雄詞綴的精英':'待確認'),
      stage:labels.join('、')||'待確認',stageId:stageIds[0]??null,stageIds,
      dropRate:'待確認',note:notes.join(''),tags,monsterId:m?.id??null,
      sprite:m?{id:m.sprite,...sprites[m.sprite]}:null,image
    };
  });
  const chapters=[...new Set(stages.map(s=>s.chapter).filter(Boolean))].sort((a,b)=>a-b).map(chapterName);
  chapters.push('遠征副本','待確認');
  cards.sort((a,b)=>chapters.indexOf(a.chapter)-chapters.indexOf(b.chapter)||
    bossTypes.indexOf(a.rarity)-bossTypes.indexOf(b.rarity)||
    (order.get(a.stageId)??Infinity)-(order.get(b.stageId)??Infinity)||a.id-b.id);
  return {version,verified,source,groups:world.gs.groups,cards};
}

export function compile(){
  const world=JSON.parse(readFileSync(site('world.json'),'utf8'));
  const catalog=bossCatalog(world);
  const template=readFileSync(site('boss.html'),'utf8').replaceAll('\r\n','\n');
  const block=/(<script type="application\/json" id="catalog">)[\s\S]*?(<\/script>)/;
  if(!block.test(template))throw new Error('找不到內嵌資料區塊');
  const json=JSON.stringify(catalog).replaceAll('<','\\u003c');
  const pick=rows=>Object.fromEntries(catalog.cards.map(c=>[c.id,rows[c.id]]));
  const levels={levels:{tiers:world.levels.tiers,rows:pick(world.levels.rows)},gs:{rows:pick(world.gs.rows)}};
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
  const database=JSON.parse(readFileSync(site('skills.json'),'utf8'));
  const sheet=readFileSync(site('skills.html'),'utf8').replaceAll('\r\n','\n');
  const slot=/(<script type="application\/json" id="skill-data">)[\s\S]*?(<\/script>)/;
  if(!slot.test(sheet))throw new Error('技能頁缺少內嵌資料區塊');
  const talents=JSON.parse(readFileSync(site('talents.json'),'utf8'));
  const icons=JSON.parse(readFileSync(site('skill-icons.json'),'utf8'));
  const iconSlot=/(<script type="application\/json" id="skill-icons">)[\s\S]*?(<\/script>)/;
  const keys=[...new Set([...Object.values(icons.skills),...Object.values(icons.trees).flat().flatMap(b=>[b.icon,...Object.values(b.nodes)])])].sort();
  if(!iconSlot.test(sheet)||icons.version!==database.version||keys.some(k=>typeof k!=='string'||!/^[a-z0-9_-]+$/.test(k)))throw Error('技能圖示版本或代碼有誤');
  const source=readFileSync(site('image-cache.js'),'utf8').replaceAll('\r\n','\n');
  const iconIds=/(const iconIds=`)[\s\S]*?(`\.trim\(\))/;
  if(!iconIds.test(source))throw Error('缺少技能圖示快取清單');
  const worker=source.replace(iconIds,(_,open,end)=>open+'\n'+keys.map((key,i)=>(i%8===0?'\n':' ')+key).join('').trim()+'\n'+end);
  const treeSlot=/(<script type="application\/json" id="talent-data">)[\s\S]*?(<\/script>)/;
  if(!treeSlot.test(sheet))throw new Error('職業技能頁缺少天賦資料區塊');
  const encounters=encounterData(world);
  const targets=/<script type="application\/json" id="encounter-data">[\s\S]*?<\/script>/;
  if(!targets.test(sheet))throw Error('缺少副本試算資料');
  const skills=sheet.replace(targets,()=>'<script type="application/json" id="encounter-data">'+JSON.stringify(encounters).replaceAll('<','\\u003c')+'</script>').replace(slot,(_,open,end)=>open+JSON.stringify(database).replaceAll('<','\\u003c')+end)
    .replace(treeSlot,(_,open,end)=>open+JSON.stringify(talents).replaceAll('<','\\u003c')+end)
    .replace(iconSlot,(_,open,end)=>open+JSON.stringify(icons).replaceAll('<','\\u003c')+end);
  const announcements=readFileSync(new URL('../docs/GAME_UPDATES.md',import.meta.url),'utf8');
  const news=announcements.split(/\r?\n/).filter(line=>line.startsWith('| V')).map(line=>{
    const [version,date,type,name,summary]=line.slice(1,-1).split('|').map(x=>x.trim());
    if(!summary||!/^V\d+\.\d+\.\d+$/.test(version))throw new Error('版本紀錄格式有誤');
    return {id:version.slice(1)+(type==='預告'?'-preview':''),version,date,type,name,summary};
  });
  const atlasSlot=/(<script type="application\/json" id="atlas-data">)[\s\S]*?(<\/script>)/;
  const book=readFileSync(site('atlas.html'),'utf8').replaceAll('\r\n','\n');
  if(!atlasSlot.test(book)||!news.length)throw new Error('世界圖鑑缺少資料區塊或公告');
  const atlas=book.replace(atlasSlot,(_,open,end)=>open+JSON.stringify(world).replaceAll('<','\\u003c')+end);
  const updatesSlot=/(<script type="application\/json" id="updates-data">)[\s\S]*?(<\/script>)/;
  const timeline=readFileSync(site('updates.html'),'utf8').replaceAll('\r\n','\n');
  if(!updatesSlot.test(timeline))throw new Error('版本記錄頁缺少公告區塊');
  const info={version:world.version,verified:world.verified,news};
  const updates=timeline.replace(updatesSlot,(_,open,end)=>open+JSON.stringify(info).replaceAll('<','\\u003c')+end);
  return {html:versionAssets(html),csv,skills:versionAssets(skills),worker,atlas:versionAssets(atlas),updates:versionAssets(updates),catalog,news};
}
if(process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const {html,csv,skills,worker,atlas,updates,catalog}=compile();
  writeFileSync(site('image-cache.js'),worker);
  writeFileSync(site('cards.json'),JSON.stringify(catalog,null,2)+'\n');
  writeFileSync(site('atlas.html'),atlas);
  writeFileSync(site('boss.html'),html);
  writeFileSync(site('cards.csv'),csv);
  writeFileSync(site('skills.html'),skills);
  writeFileSync(site('updates.html'),updates);
}
