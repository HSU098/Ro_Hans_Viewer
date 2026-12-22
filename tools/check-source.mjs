// Public, read-only checks. Never execute or save game scripts, HTML or announcements.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const version='0.29.0';
const host='https://ro.hans-webgametw.com/';
const expected=[
  ['build/main-BNOcv2PN.hzb5f0b845.js','0adb0ed470e8983a642449e135351e57b239f80d77f0a7f18e61f3a8d088d19f'],
  ['build/soul_linker-DllBVIRO.hz08805ccc.js','74cd206fb324af012bda35c16251d5c67c0409f73579446f9980ef732379afde'],
  ['assets/manifest.json?v=1b3ae686','d48210b3b71a33e2c1aeac4b863386e46000d6361b8ff0a3839a2658fd9691d5']
];
function check(ok,message){
  if(!ok)throw new Error(message);
}
function readPublic(path){
  // Fixed URLs. No user curl configuration, redirect following, cookie jar, or header logs.
  const proc=spawnSync(process.platform==='win32'?'curl.exe':'curl',[
    '-q','--proto','=https','--max-redirs','0','--fail','--silent','--max-time','30',
    '--max-filesize','15000000','--write-out','%{http_code}',host+path
  ],{maxBuffer:16*1024*1024,windowsHide:true});
  if(proc.error)throw new Error('無法執行 curl 或回應過大');
  const status=proc.stdout.subarray(-3).toString();
  if(proc.status!==0||status!=='200'){
    throw new Error('無法讀取 '+(path||'首頁')+'，HTTP '+(/^\d{3}$/.test(status)?status:'未知'));
  }
  return proc.stdout.subarray(0,-3);
}
function checkRelease(news,notice){
  // The embedded title in main still says V0.28.42. Only the news feed has a release number.
  const latest=news?.news?.[0];
  check(latest?.ver==='V'+version,'遊戲更新紀錄首筆版號與 V'+version+' 不符');
  const release='無際篇章 · 其一 正式開放';
  check(latest.title?.includes(release),'遊戲更新紀錄標題已變更');
  check(notice?.title?.includes(release)&&Array.isArray(notice.lines)&&notice.lines.length,
    '首頁公告未能佐證本次開放內容');
  console.log('更新紀錄',latest.ver,'與首頁公告的開放主題相符');
}
function checkData(main,soul,manifest,world,catalog){
  // Compare the two public registries independently. Only the older cards have manifest entries.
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
  const legacy=Object.entries(manifest?.cards??{});
  check(legacy.length===392&&legacy.every(([id,c])=>registered.has(Number(id))&&c?.name),
    '舊版素材清單中的 392 張卡與登錄不符');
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
    regionalCards.every(c=>registered.has(c.id)&&!manifest.cards[c.id]&&c.name&&(!c.mob||registry[c.id][4]===c.mob)),
    '五區圖鑑的 74 個新增卡號與登錄不符');
  check(!newIds.has(300251)&&!manifest.cards[300251]&&registry[300251]?.[4]==='wb_lost_dragon'&&
    registry[300019]?.[4]==='lost_dragon','世界王與隱藏王卡片登錄不符');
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
  const localStages=new Set(world.stages.map(x=>x.id));
  const localMonsters=new Set(world.monsters.map(x=>x.id));
  check([...stageIds].every(id=>localStages.has(id)),'世界圖鑑缺少無際篇章關卡');
  check([...monsterIds].every(id=>localMonsters.has(id)),'世界圖鑑缺少已登錄怪物');
}
try{
  const catalog=JSON.parse(readFileSync(new URL('../site/cards.json',import.meta.url),'utf8'));
  const world=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url),'utf8'));
  checkRelease(JSON.parse(readPublic('hans-news.json')),JSON.parse(readPublic('hans-notice.json')));
  const homepage=readPublic('').toString('utf8');
  for(const [path] of expected.slice(0,2)){
    check(homepage.includes(path),'首頁資源已變更，需重新核對版本');
  }
  const [main,soul,manifest]=expected.map(([path,wanted])=>{
    const bytes=readPublic(path);
    const actual=createHash('sha256').update(bytes).digest('hex');
    check(actual===wanted,path+' 的 SHA-256 有變動');
    console.log(path,'SHA-256 相符');
    return bytes.toString('utf8');
  });
  checkData(main,soul,JSON.parse(manifest),world,catalog);
  console.log('HANS V'+version+' 與核對版本相符，未更新任何檔案。');
}catch(e){
  console.error('待確認。'+(e instanceof SyntaxError?'公告或公開資料無法解析':e.message)+'。保留前版。');
  process.exitCode=1;
}
