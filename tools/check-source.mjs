// Public, read-only checks. Never execute or save game scripts, HTML or announcements.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {crc32} from 'node:zlib';
import {publicJobSettings} from './job-updates.mjs';
import {isDeepStrictEqual as same} from 'node:util';
const version='0.34.0';
const host='https://ro.hans-webgametw.com/';
const expected=[
  ['build/main-BNOcv2PN.hza8263724.js','b6a2111dc8ddba725c15774e96fbcad2a15c9b2a0abf670c90b947710c2292e8'],
  ['build/soul_linker-DllBVIRO.hz792c7ac4.js','eac854b247c4e64fcd2451407d19fd17f20019a6d8658c81b0c3d617c01d553a'],
  ['assets/manifest.json?v=1b3ae686','edc5a2b7ec1402cab709d06fe4dff401b7b52e4390564eeafc103ede584ad9bd']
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
const notices=[
  ['V0.34.0','2026-12-24',22,'94f385ecba582420'],
  ['V0.33.2','2026-12-23',13,'c79714072be79fd1']
];
export function checkRelease(news,{baseline=false,rules=notices}={}){
  const feed=Array.isArray(news)?news:news?.news;
  check(Array.isArray(feed)&&feed.length,'找不到遊戲更新紀錄');
  const rows=feed.filter(row=>/^V\d+\.\d+\.\d+$/.test(row?.ver));
  if(!baseline)check(rows.length,'最新正式版待確認');
  const index=baseline?rows.findIndex(row=>row.ver==='V'+version):0;
  check(index>=0,'遊戲公告已無 V'+version);
  if(!baseline)check(rows[0].ver==='V'+version,'公告最新為 '+rows[0].ver+'，圖鑑核對基準為 V'+version);
  const verify=(entry,[ver,date,count,hash])=>{
    check(entry?.ver===ver&&entry.date===date,'遊戲更新紀錄版號或日期不符，預期 '+ver);
    check(Array.isArray(entry.highlights)&&entry.highlights.length===count&&
      createHash('sha256').update(JSON.stringify([entry.title,entry.highlights])).digest('hex').startsWith(hash),ver+' 公告內容已變動');
  };
  rules.forEach((rule,i)=>verify(rows[index+i],rule));
  const pinned=feed.find(row=>row?.ver==='公告'&&row.title==='無際篇章・屬性說明');
  if(pinned)verify(pinned,['公告','2026-12-23',10,'bda616a1e9a1be43']);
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
// Only test the identities and data dependencies, never evaluate the remote client.
export function checkFlamePair(main,world){
  const set=world.sets.find(s=>s.id==='pair-4487');
  check(set?.cards.length===2&&set.cards[0]===4487&&set.cards[1]===4430&&set.tiers[0]?.count===2,
    '焰王成員與門檻待確認');
  const grade=world.levels.rows[4430].levels;
  check(grade===world.levels.rows[4487].levels&&
    world.levels.tiers[grade].slice(5,8).join('/')==='改⁵/改⁵+1/改⁵+2'&&
    main.includes('"・改⁵","・副本","・改⁵+1","・改⁵+2"'),'王卡等級順序已變動');
  check(/\[4430\]\)\s*\{[^{}]{0,175}?\(x, 4430\)[^{}]{0,150}?\[4487\]\s*\?\s*Q\(x, 4487\)\.setSoul/.test(main)&&
    /\[4487\] && area\([^{}]{1,90}\{\s*const P8 = Q\(x, 4487\);/.test(main)&&
    /\[4430\]\s*\?\s*P8\.setPct[^;]{0,110}P8\.burn/.test(main),'焰王機制或兩張卡的取值方式已變動');
  check(/MVP 卡 3 張、隱藏王卡 3 張.{0,40}改⁵\+N/.test(main)&&
    /改⁵\+1 80 萬、\+2 100 萬/.test(main),'王卡合成歷史公告異動');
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
// The public build has the library renderer, not the per-server numbers.
// Check the mapping independently of any personal response or saved input.
export function checkForgeGuide(main){
  const start=main.indexOf('const nwForge =');
  const end=main.indexOf('rs(T.fCols',start);
  const guide=main.slice(start,end);
  check(start>=0&&end>start&&guide.includes('F && F.lv')&&guide.includes('L.need')&&
    /L\.rate\[i\][\s\S]*L\.stones\[i\][\s\S]*L\.kafra\[i\][\s\S]*L\.dmg\[i\][\s\S]*L\.gs\[i\]/.test(guide)&&
    main.includes('["等級","成功率","石頭","卡普拉點數","傷害加成","戰力加成"]'),
    '圖書館的鍛造欄位或順序已變動');
  check(main.includes('L.stones[to - 1]')&&main.includes('L.need[c]')&&main.includes('ids.some(id => ledger(id) < n)')&&
    main.includes('L.kafra[to - 1]')&&main.includes('L.rate[to - 1]')&&main.includes('L.dmg[l - 1]')&&
    main.includes('聖、暗、念屬性每一級要兩種屬性石')&&main.includes('不會降級、不會壞'),
    '鍛造的每級材料、費用或傷害取值規則已變動');
}
export function checkCardArt(bytes,id){
  const message='原卡圖不是完整的 300 × 400 PNG，卡號 '+id;
  return checkPNG(bytes,[300,400],message);
}
export function checkPNG(bytes,size,message='PNG 圖片待確認'){
  check(bytes.length>=57&&bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&
    bytes.readUInt32BE(8)===13&&bytes.toString('ascii',12,16)==='IHDR'&&
    bytes.readUInt32BE(16)>0&&bytes.readUInt32BE(20)>0&&
    (!size||bytes.readUInt32BE(16)===size[0]&&bytes.readUInt32BE(20)===size[1]),message);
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
export function checkPublicImage(path,size){
  check(/^(?:cards\/\d+|sprites\/[a-zA-Z0-9_-]+|icons\/[a-z0-9_-]+|items\/[1-9]\d*(?:_art)?)\.png$/.test(path),'圖檔路徑待確認');
  const data=readPublic('assets/'+path);
  checkPNG(data,size);
  return createHash('sha256').update(data).digest('hex');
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
  const news=JSON.parse(readPublic('hans-news.json'));
  if(!baseline&&(news?.news||news)?.[0]?.ver==='即將更新')console.log('有即將更新預告，正式版本及預告分開核對。');
  checkRelease(news,{baseline});
  console.log('V0.33.2 與 V0.34.0 兩則正式公告的版號、日期和 35 項內容相符。');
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
  checkForgeGuide(main);
  check(main.includes('只乘傷害加成，不乘戰力加成')&&main.includes('雙刀兩手鍛造同一個屬性時兩手相加')&&
    main.includes('第一～五章轉換器不生效、照樣加成'),'持武倍率或轉換器條件已變動');
  console.log('圖書館鍛造表的欄位與用量規則相符。此檢查不讀取伺服器下發的各級數字。');
  const gear=JSON.parse(readFileSync(new URL('../site/equipment.json',import.meta.url),'utf8'));
  const skills=JSON.parse(readFileSync(new URL('../site/skills.json',import.meta.url),'utf8'));
  const {jobs,spells}=publicJobSettings(main);
  const slasher=skills.skills.find(s=>s.id==='cross_ripper_slasher');
  const cutter=skills.skills.find(s=>s.id==='rolling_cutter');
  check(cutter?.cd===4&&cutter.value===31&&slasher?.cd===7&&slasher.value===71&&slasher.model&&
    soul.includes('"rolling_cutter":1.55,"cross_ripper_slasher":2.1')&&
    soul.includes('MAXSPIN = 5, SPIN = .12')&&soul.includes('Math.min(MAXSPIN, (g.ext.roSpin || 0) + 1)')&&
    soul.includes('g.ext.roSpin = 0; return { dmg: n * SPIN')&&
    soul.includes("K.al('cross_ripper_slasher', 34)")&&soul.includes("count: q(4), target: 'random', range: 520, splash: q(60), splashPct: .6")&&
    soul.includes("ut.sn('Extra Blade', 'cross_ripper_slasher', 1, 2, 'objetivo')")&&
    [main,soul].some(s=>s.includes('unclaimedFirst(n).slice(0,e)')),'迴旋斬與十字撕裂斬的層數、目標或倍率異動');
  console.log('十字撕裂斬可選 4 個不同目標，追加刀刃最多再加 2 個。迴旋每層 +12%，最多 5 層，施放後清空。');
  const scheduled=main.indexOf('this.scheduled.length-1');
  check(main.includes('g(Ja,"STEP",1/60)')&&scheduled>=0&&scheduled<main.indexOf('for(const I of this.weapons)I.update(e,this)')&&
    soul.includes('x(this,"timer",.4)')&&soul.includes('this.startCooldown(a)):this.idle()')&&soul.includes('a.schedule(p*c,')&&
    soul.includes('const $H=.2;')&&soul.includes('this.echo.left-=e')&&soul.includes('this.echo={left:$H,aim:this.shot}')&&
    soul.includes('e.stats.doubleChance+this.mod(e).double')&&soul.includes('o&&this.roFire(1,e,o)'),
    '施放順序、起始等待、冷卻起算或雙重追加已有變化');
  check(main.includes('iv=3,rv=')&&main.includes('h.length>iv')&&main.includes('"caltrops":[1221,"neutral"]')&&
    main.includes('f.poisonTick>=.5')&&main.includes('f.bleedTick>=.5')&&main.includes('e.roBl.length>40')&&
    main.includes('h*y*(1+n.dotDmg)/3,u:this.time+3')&&soul.includes('"longBuff":0.6')&&
    soul.includes('mark: .2, markTime: 6')&&soul.includes('burst: () => 3, burstGap: .1')&&
    soul.includes('Math.round(dur / .5)')&&soul.includes('g.schedule(i * .5,'),
    '刺客系附毒上限、流血、技能分類、暗黑之爪標記或毒霧間隔異動');
  console.log('十字斬首者的施放順序、雙重追加、毒霧、流血與標記時序相符。');
  check(soul.includes('Dr={r:110,tick:1,secs:6}')&&soul.includes('g.schedule(.25 + i * .5,')&&soul.includes('hpk = 1 + .3 * Math.max(0, Math.min(1, g.hp / g.stats.maxHp))')&&
    soul.includes('e.schedule(v*.1,')&&soul.includes('e.schedule(.15+d*.05+u*.14,')&&soul.includes('H8=3,G8=480,O8=50,SP=4.5')&&
    soul.includes('t.schedule(e.dash?.12:.2,')&&main.includes('"soulPer":0.05,"soulMax":6,"btPer":0.08'),
    '聖樹、龍息、怪物互擊、獵鷹、衝鋒或超級初學者的技能規則異動');
  check(soul.includes('wP=.45,q8=24')&&soul.includes('g.time - (g.ext.roAss || -9) < .15')&&
    soul.includes("h.src === 'curse_explosion' ? 1.6 : h.src === 'espa' ? 1.3")&&
    soul.includes("h.src === 'hammer_of_god' && e.markUntil > g.time ? 1.5 : 1")&&
    main.includes('e.mark=Math.max(e.markUntil>this.time?e.mark:0,t.mark)'),
    '念咒追擊、靈魂詛咒、神之雷鎚或易傷標記規則異動');
  check(same(jobs,skills.jobUpdates)&&same(spells,skills.elements.forge.spells),'職業增幅或魔法鍛造資料不符');
  const assets=JSON.parse(manifest);
  const actor=world.monsters.find(x=>x.id==='skogul_b1');
  const animation=JSON.parse(readPublic('assets/sprites/skogul.json'));
  const frame=animation.frames?.[animation.actions?.idle?.dirs?.[0]?.[0]]?.slice(0,4);
  check(assets.sprites?.skogul==='sprites/skogul.json'&&animation.image==='skogul.png'&&
    soul.includes('id:"skogul_b1",name:"Skogul"')&&soul.includes('"Skogul":"皮影魔"')&&
    actor?.sprite==='skogul'&&same(frame,world.sprites.skogul?.rect)&&
    same(catalog.cards.find(x=>x.id===27328)?.sprite,{id:'skogul',...world.sprites.skogul}),'皮影魔圖集或裁切範圍待確認');
  checkPublicImage('sprites/skogul.png',world.sprites.skogul.size);
  console.log('皮影魔同名圖集與待機首格相符，實戰外觀待確認。');
  const pieces=gear.frontier.hellSets.flatMap(set=>set.pieces);
  check(new Set(pieces).size===18&&gear.items.length===918,'地獄套裝件數或裝備數異動');
  for(const id of [...pieces,2169,2491,2590,2907,2910,2911,5263,13469,15051,18537,21055,26138,28023]){
    const item=gear.items.find(x=>x.id===id),meta=assets.items[id];
    check(item?.icon&&item.art&&item.icon===meta?.icon&&item.art===meta?.art,'裝備圖像登錄異動 #'+id);
    if(pieces.includes(id))check(gear.frontier.hellSets.some(set=>set.id===item.hellSet&&set.pieces.includes(id))&&item.tier===10,'地獄套裝異動 #'+id);
  }
  console.log('37 職 321 筆增幅、33 組指定魔法與 31 件裝備圖像登錄相符。');
  const hat=gear.items.find(x=>x.id===19295);
  check(main.includes('"heads":["寶貝紅龍帽（頭飾）","黃龍天翼（外觀）"]')&&main.includes('"head":19295,"look":19104')&&
    hat?.name==='寶貝紅龍帽'&&hat.name===world.gear[19295]&&hat.appearance?.id===19104&&hat.appearance.name==='黃龍天翼',
    '巨大失落之龍的頭飾或外觀名稱、編號不符');
  checkCoreCards(main,world);
  checkFlamePair(main,world);
  console.log('焰王的跨級組合、兩張卡各自的效果來源與合成歷史公告相符。');
  checkElements(main,soul,world);
  console.log('6 張爆擊卡共 66 個卡級、89 筆無際怪物屬性及 13 關攻擊建議均相符。');
  checkData(main,soul,assets,world,catalog);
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
