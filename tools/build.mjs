import {readDescriptions} from './card-descriptions.mjs';
import {releases,validateHistory,historyFor} from './card-history.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import HansCards from '../site/loadout.js';
import createAtlas from '../site/atlas.js';
import createCardGS from '../site/gs.js';
import EquipmentModel from '../site/equipment-model.js';
import createPlanner from '../site/talents.js';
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
function releaseDetails(news){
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
// Normalized public mechanism coefficients by visible atlas grade (including raid aliases).
const hitRates=JSON.parse(readFileSync(new URL('./card-rates.json',import.meta.url),'utf8'));
export function combatData(world){
  for(const [id,fields] of Object.entries(hitRates)){
    const count=world.levels.tiers[world.levels.rows[id].levels].length;
    if(Object.values(fields).some(v=>v.length!==count||!v.every(Number.isFinite)))throw Error('倍率卡等不符 '+id);
  }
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
  // HANS V0.34.0. Public grade indices skip the internal raid slot at index 6.
  // Rates use boss / normal, followed by the paired columns when applicable.
  return {hitRates,card035:world.card035,source035:world.source035,conditional:{
      4458:{"name":"岩甲猛擊","n":10,"mult":[3,3.169,3.3168,3.4438,3.5703,3.655,7.31,12.427,18.6405],"armK":0.01,"armMax":0.3},
      4472:{"name":"鈽鐳震擊","period":1,"n":10,"r":2.5,"mult":[5.8788,6.21,6.4998,6.7482,6.9966,7.1622,14.3244,24.3515,36.5272,47.4854,57.0111],"stun":0.8,"rates":[[0.5879,2.3515],[0.621,2.484],[0.65,2.5999],[0.6748,2.6993],[0.6997,2.7986],[0.7162,2.8649],[1.4324,5.7298],[2.4352,9.7406],[3.6527,14.6109],[4.7485,18.9942],[5.7011,22.8044]]},
      4508:{"name":"金甲蜂衛","every":8,"life":8,"maxN":2,"iv":1,"mult":[0.6,0.6338,0.6634,0.6888,0.7141,0.731,1.462,2.4854,3.7281]},
      4510:{"name":"獅鷲俯衝","secs":2,"spd":0.15,"mult":[2.4,2.5352,2.6534,2.755,2.8562,2.924,5.848,9.9416,14.9124],"cd":1},
      4516:{"name":"香蕉雨","pair":27209,"period":1,"chance":[0.3,0.3,0.3,0.3,0.3,0.3,0.5,0.5,0.5,0.5,0.5],"cd":1,"r":2.5,"mult":[3.9192,4.14,4.3332,4.4988,4.6644,4.83,9.66,16.422,24.633,32.0229,38.4468],"setMult":1.3,"rates":[[0.4899,1.9596,0.6369,2.5475],[0.5175,2.07,0.6728,2.691],[0.5417,2.1666,0.7041,2.8166],[0.5624,2.2494,0.7311,2.9242],[0.5831,2.3322,0.758,3.0319],[0.6038,2.415,0.7849,3.1395],[1.2075,4.83,1.5698,6.279],[2.0528,8.211,2.6686,10.6743],[3.0791,12.3165,4.0029,16.0115],[4.0029,16.0115,5.2037,20.8149],[4.8059,19.2234,6.2476,24.9904]]},
      4526:{"name":"深淵潮湧","pair":4591,"period":1,"n":10,"r":3,"mult":[5.8788,6.21,6.4998,6.7482,6.9966,7.245,14.49,24.633,36.9495,48.0344,57.6702],"setMult":1.3,"rates":[[0.5879,2.9394,0.7642,3.8212],[0.621,3.105,0.8073,4.0365],[0.65,3.2499,0.845,4.2249],[0.6748,3.3741,0.8773,4.3863],[0.6997,3.4983,0.9096,4.5478],[0.7245,3.6225,0.9419,4.7093],[1.449,7.245,1.8837,9.4185],[2.4633,12.3165,3.2023,16.0115],[3.695,18.4748,4.8034,24.0172],[4.8034,24.0172,6.2445,31.2224],[5.767,28.8351,7.4971,37.4856]]},
      4529:{"name":"蠻牛衝撞","chance":[0.05,0.05,0.05,0.05,0.05,0.05,0.1,0.17,0.255],"cd":1,"r":2,"mult":[3.6,3.8028,3.9801,4.1325,4.2843,4.386,8.772,14.9124,22.3686]},
      4607:{"name":"屍爆","cd":1,"r":2,"mult":[1.8,1.9014,1.9901,2.0663,2.1422,2.193,4.386,7.4562,11.1843],"heal":[0.012,0.0127,0.0133,0.0138,0.0143,0.0146,0.0292,0.03,0.03]},
      4638:{"name":"願望迴響","chance":[0.1,0.1,0.1,0.1,0.1,0.1,0.2,0.34,0.5],"mult":[0.6,0.6338,0.6634,0.6888,0.7141,0.731,1.462,2,2]},
      4698:{"name":"鑽頭","n":20,"mult":[4.8,5.0704,5.3068,5.51,5.7124,5.848,11.696,19.8832,29.8248],"tg":3,"range":5},
      27025:{"name":"亡者召喚","period":1,"chance":[0.2,0.2,0.2,0.2,0.2,0.2,0.4,0.5,0.5,0.5,0.5],"life":10,"maxN":3,"iv":1,"mult":[0.9798,1.035,1.0833,1.1247,1.1661,1.1937,2.3874,4.0586,6.0879,7.9142,9.5019],"rates":[[0.0612,0.3674],[0.0647,0.3881],[0.0677,0.4062],[0.0703,0.4218],[0.0729,0.4373],[0.0746,0.4476],[0.1492,0.8953],[0.2537,1.522],[0.3805,2.283],[0.4946,2.9678],[0.5939,3.5632]]},
      27125:{"name":"無頭烈焰","chance":[0.05,0.05,0.05,0.05,0.05,0.05,0.1,0.17,0.255],"cd":1,"r":2.5,"hpPct":[0.024,0.0254,0.0265,0.0276,0.0286,0.0292,0.0584,0.0993,0.1489]},
      27209:{"name":"女王之針","period":1,"stacks":5,"secs":5,"mult":[0.2939,0.3105,0.325,0.3374,0.3498,0.3581,0.7162,1.2175,1.8263,2.3742,2.8505],"rates":[[0.1837,0.3674],[0.1941,0.3881],[0.2031,0.4063],[0.2109,0.4218],[0.2186,0.4373],[0.2238,0.4476],[0.4476,0.8952],[0.7609,1.5219],[1.1414,2.2829],[1.4839,2.9678],[1.7816,3.5631]]},
      27224:{"name":"卡德斯之盾","period":6,"cd":6,"shield":[0.098,0.1035,0.1083,0.1125,0.1166,0.1194,0.15,0.15,0.15,0.15,0.15],"r":3,"mult":[3.9192,4.14,4.3332,4.4988,4.6644,4.7748,9.5496,16.2343,24.3515,31.6569,38.0074],"rates":[[0.0817,0.4083],[0.0862,0.4313],[0.0903,0.4514],[0.0937,0.4686],[0.0972,0.4859],[0.0995,0.4974],[0.1989,0.9948],[0.3382,1.6911],[0.5073,2.5366],[0.6595,3.2976],[0.7918,3.9591]]},
      27225:{"name":"時之裂斬","period":8,"every":8,"mult":[5.8788,6.21,6.4998,6.7482,6.9966,7.1622,14.3244,24.3515,36.5272,47.4854,57.0111],"range":3,"angle":90,"rates":[[0.0919,0.3674],[0.097,0.3881],[0.1016,0.4062],[0.1054,0.4218],[0.1093,0.4373],[0.1119,0.4476],[0.2238,0.8953],[0.3805,1.522],[0.5707,2.283],[0.742,2.9678],[0.8908,3.5632]]},
      27306:{"name":"聖光","every":10,"mult":[0.48,0.507,0.5307,0.551,0.5712,0.5848,1.1696,1.9883,2.9825]},
      27308:{"name":"最後的恩典","cd":120},
      27328:{"name":"英靈交替","pair":300272,"period":15,"every":15,"secs":6,"dmg":[0.3919,0.414,0.4333,0.4499,0.4664,0.483,0.6,0.6,0.6,0.6,0.6],"splash":[0.5879,0.621,0.65,0.6748,0.6997,0.7245,0.8,0.8,0.8,0.8,0.8],"r":2,"setMult":1.3,"rates":[[0.1568,1.0974,0.2038,1.4266],[0.1656,1.1592,0.2153,1.507],[0.1733,1.2133,0.2253,1.5773],[0.18,1.2596,0.2339,1.6375],[0.1866,1.3061,0.2425,1.6979],[0.1932,1.3524,0.2512,1.7581],[0.24,1.52,0.312,1.976],[0.24,1.52,0.312,1.976],[0.24,1.52,0.312,1.976],[0.24,1.52,0.312,1.976],[0.24,1.52,0.312,1.976]]},
      27360:{"name":"煉獄鐮刃","pair":27225,"period":1,"chance":[0.1,0.1,0.1,0.1,0.1,0.1,0.2,0.34,0.5,0.5,0.5],"cd":0.8,"r":3,"mult":[4.899,5.175,5.4165,5.6235,5.8305,6.0375,12.075,20.5275,30.7912,40.0286,48.0585],"setMult":1.3,"rates":[[0.4899,2.4495,0.6369,3.1844],[0.5175,2.5875,0.6728,3.3638],[0.5417,2.7083,0.7041,3.5207],[0.5624,2.8118,0.7311,3.6553],[0.5831,2.9153,0.758,3.7898],[0.6038,3.0188,0.7849,3.9244],[1.8867,9.4336,2.4527,12.2637],[3.2074,16.0371,4.1696,20.8482],[4.8111,24.0556,6.2545,31.2723],[6.2545,31.2723,8.1308,40.654],[7.5091,37.5457,9.7619,48.8094]]},
      300019:{"name":"龍息","pair":300195,"period":8,"every":8,"range":6,"tg":4,"mult":[11.7576,12.42,12.9996,13.4964,13.9932,14.49,28.98,49.266,73.899,96.0687,115.3404],"setMult":1.3,"rates":[[0.1837,0.7349,0.2388,0.9553],[0.1941,0.7763,0.2523,1.0091],[0.2031,0.8125,0.2641,1.0562],[0.2109,0.8435,0.2741,1.0966],[0.2186,0.8746,0.2842,1.1369],[0.2264,0.9056,0.2943,1.1773],[0.4528,1.8113,0.5887,2.3546],[0.7698,3.0791,1.0007,4.0029],[1.1547,4.6187,1.5011,6.0043],[1.5011,6.0043,1.9514,7.8056],[1.8022,7.2088,2.3429,9.3714]]},
      300145:{"name":"詛咒彈","every":6,"mult":[0.6,0.6338,0.6634,0.6888,0.7141,0.731,1.462,2.4854,3.7281],"secs":3},
      300195:{"name":"火蛇纏繞","period":10,"every":10,"ticks":4,"tick":0.5,"mult":[2.3515,2.484,2.5999,2.6993,2.7986,2.8649,5.7298,9.7407,14.611,18.9943,22.8046],"r":2,"rates":[[0.1176,0.4703],[0.1242,0.4968],[0.13,0.52],[0.135,0.5399],[0.1399,0.5597],[0.1432,0.573],[0.2865,1.146],[0.487,1.9481],[0.7306,2.9222],[0.9497,3.7989],[1.1402,4.5609]]},
      300199:{"name":"蛛網纏縛","period":12,"every":12,"secs":4,"r":3,"slow":0.3,"amp":[0.2352,0.2484,0.26,0.2699,0.2799,0.2865,0.4,0.4,0.4,0.4,0.4],"rates":[[0.0784,0.0784],[0.0828,0.0828],[0.0867,0.0867],[0.09,0.09],[0.0933,0.0933],[0.0955,0.0955],[0.1333,0.1333],[0.1333,0.1333],[0.1333,0.1333],[0.1333,0.1333],[0.1333,0.1333]]},
      300272:{"name":"墮天審判","period":1,"n":12,"mult":[7.8384,8.28,8.6664,8.9976,9.3288,9.5496,19.0992,32.4686,48.703,63.3138,76.0148],"r":2,"splash":0.5,"rates":[[0.6532,1.633],[0.69,1.725],[0.7222,1.8055],[0.7498,1.8745],[0.7774,1.9435],[0.7958,1.9895],[1.5916,3.979],[2.7057,6.7643],[4.0586,10.1465],[5.2762,13.1904],[6.3346,15.8364]]}
    },tiers:world.levels.tiers[mammoth.levels],cardHP:mammoth.stats[2],hp,dot,flee,armor,pending,
    sharedCap:world.cards.filter(c=>c.id!==27298&&c.sources.includes('特殊機制')).map(c=>c.id).concat(4392,4462),
    procSets:Object.fromEntries(world.sets.filter(s=>['S1','S2','S3','S4','S5','S6','S7','S8','S10','S11'].includes(s.id)).map(s=>[s.id,s.cards])),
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
  const raids=world.stages.filter(s=>s.mode.endsWith('副本')).length;
  const atlasTabs=[
    ['cards','卡片',world.cards.length],['sets','卡片套裝',world.sets.length],
    ['equipment','裝備',gear.items.length],['raids','副本',raids],
    ['stages','關卡',world.stages.length-raids],['monsters','怪物',world.monsters.length]
  ];
  function withTabs(page,active){
    const slot=/(<nav id="tabs"[^>]*>)[\s\S]*?(<\/nav>)/;
    if(!slot.test(page))throw Error('冒險圖鑑缺少子導覽');
    const links=atlasTabs.map(([key,name,count])=>{
      const path=['equipment','sets'].includes(key)?'./'+key+'.html':(active==='atlas'?'':'./atlas.html')+'#'+key;
      return '<a href="'+path+'"'+(active===key?' aria-current="page"':'')+'>'+name+'<small>'+count+'</small></a>';
    });
    return page.replace(slot,(_,open,end)=>open+links.join('')+end);
  }
  const gearSheet=withTabs(readFileSync(site('equipment.html'),'utf8').replaceAll('\r\n','\n'),'equipment');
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
  const levels={levels:{tiers:world.levels.tiers,rows:pick(world.levels.rows),limits:pick(world.levels.limits)},gs:{rows:pick(world.gs.rows)},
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
  const {raidTiers}=gearData;
  const raidLevels=gearData.raidLevels.map(({id,label,gear,affix})=>({id,label,gear,affix}));
  const encounters=encounterData(world,{...gear,raidTiers,raidLevels});
  const targets=/<script type="application\/json" id="encounter-data">[\s\S]*?<\/script>/;
  if(!targets.test(sheet))throw Error('缺少副本試算資料');
  const balance=jobNews(database,JSON.parse(readFileSync(new URL('../docs/hans-announcements.json',import.meta.url),'utf8'))['0.34.0'].lines);
  const newsSlot=/<script type="application\/json" id="balance-data">[\s\S]*?<\/script>/;
  let skills=sheet.replace(newsSlot,()=>'<script type="application/json" id="balance-data">'+JSON.stringify(balance).replaceAll('<','\\u003c')+'</script>').replace(targets,()=>'<script type="application/json" id="encounter-data">'+JSON.stringify(encounters).replaceAll('<','\\u003c')+'</script>').replace(slot,(_,open,end)=>open+JSON.stringify(database).replaceAll('<','\\u003c')+end)
    .replace(treeSlot,(_,open,end)=>open+JSON.stringify(talents).replaceAll('<','\\u003c')+end)
    .replace(iconSlot,(_,open,end)=>open+JSON.stringify(icons).replaceAll('<','\\u003c')+end);
  const news=releases();
  const history=JSON.parse(readFileSync(new URL('../docs/card-history.json',import.meta.url),'utf8'));
  validateHistory(world,history,news);
  const descriptions=readDescriptions(world);
  function withDescriptions(page,cards){
    const slot=/<script type="application\/json" id="card-descriptions">[\s\S]*?<\/script>/;
    if(!slot.test(page))throw Error('卡片說明區塊遺失');
    const rows=Object.fromEntries(cards.map(c=>[c.id,descriptions.rows[c.id]]));
    const data=JSON.stringify({version:world.version,rows}).replaceAll('<','\\u003c');
    return embedHistory(page,cards).replace(slot,()=>'<script type="application/json" id="card-descriptions">'+data+'</script>');
  }
  function embedHistory(page,cards){
    const slot=/(<script type="application\/json" id="card-history">)[\s\S]*?(<\/script>)/;
    if(!slot.test(page))throw Error('卡片改版紀錄區塊遺失');
    const data=JSON.stringify(historyFor(history,news,cards)).replaceAll('<','\\u003c');
    return page.replace(slot,(_,start,end)=>start+data+end);
  }
  if(news[0]?.version!=='V'+world.version)throw Error('版本記錄與世界版本不一致');
  const atlasSlot=/(<script type="application\/json" id="atlas-data">)[\s\S]*?(<\/script>)/;
  const book=readFileSync(site('atlas.html'),'utf8').replaceAll('\r\n','\n');
  if(!atlasSlot.test(book)||!news.length)throw new Error('世界圖鑑缺少資料區塊或公告');
  const atlas=book.replace(atlasSlot,(_,open,end)=>open+JSON.stringify(packAtlas(world)).replaceAll('<','\\u003c')+end);
  const updatesSlot=/(<script type="application\/json" id="updates-data">)[\s\S]*?(<\/script>)/;
  const timeline=readFileSync(site('updates.html'),'utf8').replaceAll('\r\n','\n');
  if(!updatesSlot.test(timeline))throw new Error('版本記錄頁缺少公告區塊');
  // Keep the balance archive usable offline without loading the simulator or talent trees.
  const planner=createPlanner(talents,database.jobs,database.version);
  const balanceData={jobs:database.jobs,jobUpdates:database.jobUpdates,elements:database.elements,balance,
    skills:database.skills.map(s=>{
      const {title,talent}=planner.hitGuide(s,HansModel);
      const {id,name,job,type,stat,unit,value,cd,cast,model,element,note}=s;
      return {id,name,job,type,stat,unit,value,cd,cast,model,element,note,icon:icons.skills[id],hit:{title,talent}};
    })};
  const info={version:world.version,verified:world.verified,news,details:releaseDetails(news),jobs:balanceData,
    names:Object.fromEntries(world.cards.map(c=>[c.id,c.name]))};
  const updates=embedHistory(timeline,world.cards).replace(updatesSlot,(_,open,end)=>open+JSON.stringify(info).replaceAll('<','\\u003c')+end);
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
    html:versionAssets(withDescriptions(html,catalog.cards)),skills:versionAssets(skills),
    atlas:versionAssets(withDescriptions(withTabs(atlas,'atlas'),world.cards)),equipment:versionAssets(equipment),
    sets:versionAssets(withTabs(sets,'sets')),myths:versionAssets(reviewed),updates:versionAssets(updates)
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
