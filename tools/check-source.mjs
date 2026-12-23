// Public, read-only checks. Never execute or save game scripts, HTML or announcements.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {crc32} from 'node:zlib';
const version='0.31.1';
const host='https://ro.hans-webgametw.com/';
const expected=[
  ['build/main-BNOcv2PN.hz7c7c5ca1.js','aa3bd74562a21e2a36c7653ac458f9d8cfcf282ab2c3b56ae76270e881ec1b59'],
  ['build/soul_linker-DllBVIRO.hzf2e49e6f.js','27aa7566704aeff20275b122a2f9d0717e7362f79e9f7bb942c927b4bc036196'],
  ['assets/manifest.json?v=1b3ae686','f22f5aeec6dc2cb6146c06b010b258bf9009137a86509e6f89c211b1ba017762']
];
// The manifest metadata and the actual image files can be released independently.
const restored=[4220,4246,4305,4311,4331,4582,4583,4584,4585,4586,4587,4588,4589,4590,4591,4592];
const hasCardSize=size=>Array.isArray(size)&&size.length===2&&size[0]===300&&size[1]===400;
function check(ok,message){
  if(!ok)throw new Error(message);
}
function readPublic(path){
  // Fixed URLs. No user curl configuration, redirect following, cookie jar, or header logs.
  const proc=spawnSync(process.platform==='win32'?'curl.exe':'curl',[
    '-q','--proto','=https','--max-redirs','0','--fail','--silent','--max-time','30',
    '--header','Cache-Control: no-cache',
    '--max-filesize','15000000','--write-out','%{http_code}',host+path
  ],{maxBuffer:16*1024*1024,windowsHide:true});
  if(proc.error)throw new Error('無法執行 curl 或回應過大');
  const status=proc.stdout.subarray(-3).toString();
  if(proc.status!==0||status!=='200'){
    throw new Error('無法讀取 '+(path||'首頁')+'，HTTP '+(/^\d{3}$/.test(status)?status:'未知'));
  }
  return proc.stdout.subarray(0,-3);
}
export function checkRelease(news,{baseline=false}={}){
  // The homepage notice is not a release feed and may still describe a prior chapter.
  const feed=Array.isArray(news)?news:news?.news;
  check(Array.isArray(feed)&&feed.length,'找不到遊戲更新紀錄');
  const offset=baseline?feed.findIndex(row=>row.ver==='V'+version):0;
  check(offset>=0,'遊戲公告已無 V'+version);
  const rows=feed.slice(offset);
  if(!baseline)check(rows[0]?.ver==='V'+version,'公告最新為 '+rows[0]?.ver+'，圖鑑核對基準為 V'+version);
  const rules=[
    ['V'+version,'材料','屬性石','主手'],
    ['V0.31.0','74 張','轉換器','傷害較高'],
    ['V0.30.1','鍛造','戰力','副手'],
    ['V0.30.0','+10','60%','暴擊系 6 張','馬來亞']
  ];
  for(const [i,[ver,...terms]] of rules.entries()){
    const entry=rows?.[i];
    check(entry?.ver===ver&&entry.date==='2026-12-23','遊戲更新紀錄版號或日期不符，預期 '+ver);
    check(Array.isArray(entry.highlights)&&terms.every(term=>entry.highlights.some(x=>x.includes(term))),
      ver+' 公告內容已變動');
  }
}
const columns={
  4147:['pct','xK'],4430:['pct','xK'],
  4485:['dmg','bounce','pct','setDmg','xK','ov'],
  4487:['pct','burn','setPct','setSoul','xK','ov'],
  4993:['per','max','pct','setPer','setMax','xK','ov'],
  4997:['bounce','mult','xK','ov']
};
export function checkCoreCards(main,world){
  // Read only flat JSON tables. Never import or evaluate a remote script.
  const slots=[0,1,2,3,4,5,7,8,9,10,11];
  for(const [id,keys] of Object.entries(columns)){
    const start=main.indexOf('"'+id+'":[{');
    check(start>=0,'找不到爆擊卡效果表，卡號 '+id);
    const rows=JSON.parse(main.slice(main.indexOf('[',start),main.indexOf(']',start)+1));
    const local=world.levels.rows[id]?.effect;
    check(rows.length===22&&local?.length===keys.length+1,'卡片階級或欄位數量改變，卡號 '+id);
    for(const [col,key] of keys.entries()){
      const scale=key==='bounce'||key==='mult'?1:100;
      const values=local[col+1];
      check(values.length===slots.length&&slots.every((slot,i)=>{
        const n=rows[slot]?.[key];
        return Number.isFinite(n)&&Number.isFinite(values[i])&&Math.abs(n*scale-values[i])<1e-8;
      }),'卡片效果不符，卡號 '+id+' 欄位 '+key);
    }
  }
}
export function checkElements(main,soul,world){
  const names={earth:'地',wind:'風',water:'水',fire:'火',shadow:'暗',neutral:'無',holy:'聖',ghost:'念',poison:'毒',undead:'不死'};
  const monsters=new Map(world.monsters.map(row=>[row.id,row]));
  const matched=new Set();
  for(const [,id,key,lv] of soul.matchAll(/\bbe\(\{id:"(\w+)",name:[^;]+?ele:\["(\w+)",(\d)\]/g)){
    const row=monsters.get(id);
    check(names[key]&&row?.element===names[key]&&row.elementLv===Number(lv),'無際怪物屬性或等級不符，編號 '+id);
    matched.add(id);
  }
  check(matched.size===89,'無際怪物屬性登錄應為 89 筆');
  const table=main.match(/"ehS":(\{.+?\}),"intrNote"/);
  check(table,'無際關卡建議屬性表遺失');
  const entries=Object.entries(JSON.parse(table[1]));
  check(entries.length===13,'無際關卡建議屬性應為 13 關');
  for(const [id,groups] of entries){
    const stage=world.stages.find(row=>row.id===id);
    const list=stage?.recommendations;
    check(list?.length===groups.length&&groups.every(({d,atk},i)=>names[d]===list[i].against&&
      list[i].attack.length===atk.length&&atk.every((key,j)=>names[key]===list[i].attack[j])),
      '無際關卡建議屬性不符，關卡 '+id);
  }
}
export function checkCardArt(bytes,id){
  const message='原卡圖不是完整的 300 × 400 PNG，卡號 '+id;
  check(bytes.length>=57&&bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&
    bytes.readUInt32BE(8)===13&&bytes.toString('ascii',12,16)==='IHDR'&&
    bytes.readUInt32BE(16)===300&&bytes.readUInt32BE(20)===400,message);
  let hasData=false;
  for(let start=8;start+12<=bytes.length;){
    const len=bytes.readUInt32BE(start),end=start+8+len;
    check(end+4<=bytes.length&&crc32(bytes.subarray(start+4,end))===bytes.readUInt32BE(end),message);
    const type=bytes.toString('ascii',start+4,start+8);
    if(type==='IDAT'&&len>0)hasData=true;
    if(type==='IEND'){
      check(hasData&&len===0&&end+4===bytes.length,message);
      return;
    }
    start=end+4;
  }
  throw new Error(message);
}
export function checkManifest(manifest,soul,registered,regionalIds,localCards){
  const images=manifest?.cards;
  check(registered.size===467&&Object.keys(images??{}).length===registered.size,
    '素材清單須收錄 467 張原卡，補償卡另計');
  for(const id of registered){
    check(images[id]?.name&&images[id].image==='cards/'+id+'.png','素材卡名或原卡圖路徑不符，卡號 '+id);
  }
  const dictionary=new Map(Array.from(soul.matchAll(/"([^"\n]{1,78} Card)":"([^"\n]{1,72})"/g),m=>[m[1],m[2]]));
  const added=new Set([...regionalIds,300251]);
  check(added.size===75&&regionalIds.size===74&&restored.every(id=>regionalIds.has(id)),
    '無際篇章與世界王的新增卡號不符');
  for(const id of added){
    const zh=dictionary.get(images[id]?.name),card=localCards.get(id);
    check(zh&&card?.name===zh,'新增卡名與公開繁中譯名不符，卡號 '+id);
    check(hasCardSize(card.image),'世界圖鑑原卡圖尺寸不符，卡號 '+id);
  }
  check(localCards.get(300251).name==='飛拉加里安卡片'&&localCards.get(300251).monsterId==='wb_lost_dragon',
    '世界王 #300251 正式卡名或怪物不符');
  return added;
}
function checkData(main,soul,manifest,world,catalog){
  // The V0.29.0 hotfix adds the 75 previously missing manifest records.
  const table=main.match(/"gift":94441,"T":(\{"4001":\[[^{}]+\]\}),"K":\[/);
  check(table&&soul.includes('id:94441,base:4441,'),'卡片表或補償卡登錄已變更');
  const registry=JSON.parse(table[1]);
  const entries=Array.from(soul.matchAll(/\bMe\((\d+),"(\w+)","(\w+)"/g));
  const registered=new Set(entries.map(x=>Number(x[1])));
  check(Object.keys(registry).length===467&&entries.length===467&&registered.size===467,
    '主程式與共用資料須各有 467 個不同的卡號');
  for(const [,id,mob,slot] of entries){
    check(registry[id]?.[0]===slot&&registry[id]?.[4]===mob,'兩份登錄的怪物或部位不符，卡號 '+id);
  }
  const book=main.match(/"regions":(\[\{"id":"b1_malaya","name":"馬來亞區"[\s\S]*?\]),"wb":\[/);
  check(book,'找不到繁中無際篇章圖鑑');
  const regions=JSON.parse(book[1]);
  const regionalCards=regions.flatMap(r=>r.cards);
  const newIds=new Set(regionalCards.map(c=>c.id));
  const localCards=new Map(world.cards.map(c=>[c.id,c]));
  const grouped={normal:0,mini:0,host:0,mvp:0,hidden:0};
  for(const region of regions)for(const row of region.cards){
    const c=localCards.get(row.id);
    const host=!!row.src?.includes('宿主');
    check(c&&c.region===region.name&&c.name===row.name&&c.monsterId===registry[row.id]?.[4]&&
      host===c.sources.includes('特殊機制'),'無際卡片名稱、區域或宿主不符，卡號 '+row.id);
    const rarity=registry[row.id][1];
    check(!host||rarity==='mini','特殊機制來源的卡冊分類改變');
    grouped[host?'host':rarity]++;
  }
  check(grouped.normal===35&&grouped.mini===11&&grouped.mvp===13&&grouped.host===10&&grouped.hidden===5,
    '五區卡號分類改變，需重新核對公告與登錄差額');
  check(regions.length===5&&regionalCards.length===74&&newIds.size===74&&
    regionalCards.every(c=>registered.has(c.id)&&c.name&&(!c.mob||registry[c.id][4]===c.mob)),
    '五區圖鑑的 74 個新增卡號與登錄不符');
  check(!newIds.has(300251)&&registry[300251]?.[4]==='wb_lost_dragon'&&
    registry[300019]?.[4]==='lost_dragon','世界王與隱藏王卡片登錄不符');
  const added=checkManifest(manifest,soul,registered,newIds,localCards);
  console.log('467 張原卡的素材路徑、75 個新增卡號的繁中名稱與世界圖鑑原卡圖尺寸相符。');
  const stageIds=new Set(Array.from(soul.matchAll(/\b(bd1_\w+):\{map:/g),x=>x[1]));
  const stages=regions.flatMap(r=>r.stages);
  check(stageIds.size===13&&stages.length===13&&new Set(stages.map(x=>x.id)).size===13&&
    stages.every(x=>stageIds.has(x.id)),'無際篇章的 13 關與關卡表不符');
  const monsterIds=new Set(Array.from(soul.matchAll(/\bbe\(\{id:"(\w+)",name:/g),x=>x[1]));
  check(monsterIds.size===474,'共用資料的怪物登錄數與 474 筆不符');
  console.log('公開登錄共 467 張卡，含無際篇章 74 張及世界王 1 張，補償卡另計。無際篇章共 5 區 13 關。');

  check(world.version===version&&catalog.version===version,'世界圖鑑或王卡圖鑑的版本不符');
  registered.add(94441);
  const localIds=new Set(world.cards.map(c=>c.id));
  check(world.cards.length===registered.size&&localIds.size===registered.size&&
    [...registered].every(id=>localIds.has(id)),'世界圖鑑卡號與公開登錄及補償卡不符');
  const bossIds=new Set(Object.keys(registry).filter(id=>['mini','mvp','hidden'].includes(registry[id][1])).map(Number));
  check(catalog.cards.length===bossIds.size&&catalog.cards.every(c=>bossIds.delete(c.id)),
    '王卡圖鑑與登錄的王卡號有差異');
  for(const c of catalog.cards)if(added.has(c.id)){
    check(c.name===localCards.get(c.id).name&&c.monsterId===registry[c.id][4]&&hasCardSize(c.image),
      '王卡圖鑑的新增卡名、怪物或原卡圖尺寸不符，卡號 '+c.id);
  }
  const localStages=new Set(world.stages.map(x=>x.id));
  const localMonsters=new Set(world.monsters.map(x=>x.id));
  check([...stageIds].every(id=>localStages.has(id)),'世界圖鑑缺少無際篇章關卡');
  check([...monsterIds].every(id=>localMonsters.has(id)),'世界圖鑑缺少已登錄怪物');
}
function run(){
  const baseline=process.argv[2]==='--baseline';
  check(process.argv.length===2||baseline&&process.argv.length===3,'僅支援無參數或 --baseline');
  const catalog=JSON.parse(readFileSync(new URL('../site/cards.json',import.meta.url),'utf8'));
  const world=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url),'utf8'));
  checkRelease(JSON.parse(readPublic('hans-news.json')),{baseline});
  console.log('V0.30.0 至 V0.31.1 四則公告的版號、日期與更新項目相符。');
  if(!baseline){
    const homepage=readPublic('').toString('utf8');
    for(const [path] of expected.slice(0,2)){
      check(homepage.includes(path),'首頁資源已變更，需重新核對版本');
    }
  }
  const [main,soul,manifest]=expected.map(([path,wanted])=>{
    const bytes=readPublic(path);
    const actual=createHash('sha256').update(bytes).digest('hex');
    check(actual===wanted,path+' 的 SHA-256 有變動');
    console.log(path,'SHA-256 相符');
    return bytes.toString('utf8');
  });
  check(main.includes('四件機制不觸發、無際裝備周目加成減半（套裝能力值不減半）'),
    '無際裝備的四件套機制或周目加成說明有變動');
  console.log('無際裝備的四件機制、周目額外加成與套裝能力值說明相符。');
  checkCoreCards(main,world);
  checkElements(main,soul,world);
  console.log('6 張爆擊卡共 66 個卡級、89 筆無際怪物屬性及 13 關攻擊建議均相符。');
  checkData(main,soul,JSON.parse(manifest),world,catalog);
  for(const id of restored)checkCardArt(readPublic('assets/cards/'+id+'.png'),id);
  console.log('馬來亞區補齊的 16 張原卡圖均可讀取，PNG 結構、校驗值與 300 × 400 尺寸相符。');
  console.log(baseline?'HANS V'+version+' 指定版核對通過。此結果僅適用於指定版。':
    'HANS V'+version+' 與核對版本相符，未更新任何檔案。');
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  try{
    run();
  }catch(e){
    console.error('待確認。'+(e instanceof SyntaxError?'公告或公開資料無法解析':e.message)+'。保留前版。');
    process.exitCode=1;
  }
}
