import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const site = file => new URL('../site/'+file,import.meta.url);
export function compile(){
  const catalog=JSON.parse(readFileSync(site('cards.json'),'utf8'));
  const template=readFileSync(site('index.html'),'utf8').replaceAll('\r\n','\n');
  const block=/(<script type="application\/json" id="catalog">)[\s\S]*?(<\/script>)/;
  if(!block.test(template))throw new Error('找不到內嵌資料區塊');
  const json=JSON.stringify(catalog).replaceAll('<','\\u003c');
  const html=template.replace(block,(_,open,end)=>open+json+end);
  const rows=[['卡片 ID','卡名','章節','部位','原卡屬性','特殊能力','效果','掉落 BOSS','關卡','實際掉率','補充','遊戲版本','核對日期','遊戲來源']];
  for(const c of catalog.cards){
    rows.push([c.id,c.name,c.chapter,c.slot,c.stats.join('、'),c.skill,c.effect,c.boss,c.stage,c.dropRate,c.note,'V'+catalog.version,catalog.verified,catalog.source]);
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
  const skills=sheet.replace(slot,(_,open,end)=>open+JSON.stringify(database).replaceAll('<','\\u003c')+end);
  const world=JSON.parse(readFileSync(site('world.json'),'utf8'));
  const announcements=readFileSync(new URL('../docs/GAME_UPDATES.md',import.meta.url),'utf8');
  const news=announcements.split(/\r?\n/).filter(line=>line.startsWith('| V')).map(line=>{
    const [version,date,type,name,summary]=line.slice(1,-1).split('|').map(x=>x.trim());
    if(!summary||!/^V\d+\.\d+\.\d+$/.test(version))throw new Error('版本紀錄格式有誤');
    return {id:version.slice(1)+(type==='預告'?'-preview':''),version,date,type,name,summary};
  });
  const atlasSlot=/(<script type="application\/json" id="atlas-data">)[\s\S]*?(<\/script>)/;
  const book=readFileSync(site('atlas.html'),'utf8').replaceAll('\r\n','\n');
  if(!atlasSlot.test(book)||!news.length)throw new Error('世界圖鑑缺少資料區塊或公告');
  const atlas=book.replace(atlasSlot,(_,open,end)=>open+JSON.stringify({...world,news}).replaceAll('<','\\u003c')+end);
  return {html,csv,skills,atlas};
}
if(process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  const {html,csv,skills,atlas}=compile();
  writeFileSync(site('atlas.html'),atlas);
  writeFileSync(site('index.html'),html);
  writeFileSync(site('cards.csv'),csv);
  writeFileSync(site('skills.html'),skills);
}
