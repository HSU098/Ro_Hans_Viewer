import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import createAtlas from '../site/atlas.js';

const world=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url),'utf8'));
const atlas=createAtlas(world);
const detail=(id,app=atlas)=>app.detail('monsters',world.monsters.find(x=>x.id===id));
const sections=(id,app)=>detail(id,app).split('<h3>出現關卡</h3>')[1].split('<h3>關聯卡片</h3>')[0]
  .split('<h3>英雄壓力追加出場</h3>');
const text=html=>html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
const links=html=>[...html.matchAll(/href="#stages\/([^"]+)"/g)].map(m=>m[1]).sort();
const mob=id=>world.monsters.find(x=>x.id===id);
const raidDetail=(id,no,key)=>atlas.detail('monsters',mob(id),undefined,key,'raid_r'+no);
const part=(html,key)=>html.split('data-stage-part="'+key+'">')[1].split('</section>')[0];

test('遠征 80 組出場關係逐一核對七段難度、對應卡、團隊卡池和裝備連結',()=>{
 const raids=world.stages.filter(s=>s.mode==='遠征副本');
 let visits=0,shared=0;
 const roles={};
 for(const x of world.monsters){
   const matches=raids.filter(s=>s.monsters.includes(x.id)||s.bosses.includes(x.id));
   const first=atlas.monsterRaid(x);
   if(!matches.length){
     assert.equal(first,null);
     assert.doesNotMatch(atlas.detail('monsters',x,undefined,'hell5','raid_r8'),/raid-enemy-head|data-raid-source/);
     continue;
   }
   assert.equal(first.s.id,matches[0].id);
   assert.equal(first.d.id,'normal');
   if(matches.length>1)shared++;
   for(const s of matches){
     const {encounter}=atlas.monsterRaid(x,s.id);
     roles[encounter.label]=(roles[encounter.label]||0)+1;
     const pool=s.cards.map(id=>world.cards.find(c=>c.id===id-6000000));
     const ids=rows=>rows.map(c=>c.id).sort((a,b)=>a-b);
     for(const d of atlas.raidLevels){
       const html=atlas.detail('monsters',x,undefined,d.id,s.id);
       assert.doesNotMatch(html,/undefined|NaN|Infinity/);
       assert.ok(html.includes('href="#stages/'+s.id+'?difficulty='+d.id+'"'));
       const info=part(html,'encounter'),cards=part(html,'drops'),gear=part(html,'gear');
       assert.equal(info.includes('地獄 V 建議戰力 15,000+ · 首領強化後數值待確認。追加機制 · '),d.id==='hell5');
       assert.equal(gear.includes('T11・地獄 V'),d.id==='hell5');
       assert.equal(gear.includes('地獄套裝 · 18 件'),d.id==='hell5');
       assert.equal(text(gear).includes('整件數值 待確認'),d.id==='hell5');
       assert.ok(gear.includes('T'+s.tier+' · '+d.label));
       const linked=Array.from(gear.matchAll(/href="\.\/equipment\.html#equipment\/([^"]+)"/g),m=>m[1]);
       const setLinks=d.id==='hell5'?['5227','5138','18691']:[];
       assert.deepEqual(linked,setLinks.concat(s.gear.map(id=>id+'?raid='+s.id+'&amp;difficulty='+d.id)));
       const cardIds=block=>Array.from(block.matchAll(/href="#cards\/(\d+)\?grade=([^"]+)"/g),m=>{
         assert.equal(decodeURIComponent(m[2]),d.grade);
         return Number(m[1]);
       }).sort((a,b)=>a-b);
       assert.deepEqual(cardIds(cards),ids(pool));
       assert.deepEqual(cardIds(cards.split('<details')[0]),ids(pool.filter(c=>c.monsterId===x.id)));
       assert.ok(cards.includes('原卡 ×'+d.card));
       visits++;
     }
   }
 }
 assert.equal(visits,560);
 assert.equal(shared,6);
 assert.deepEqual(roles,{BOSS:8,'波次小怪':53,'精英／中王':12,'副本機關':7});
});

test('按區域波次計時，數值取副本基準，BOSS、中王和機關不借用一般怪數值',()=>{
 const info=(id,n,key='hell5')=>text(part(raidDetail(id,n,key),'encounter'));
 assert.match(info('orc_warrior',1),/海岸村落.*0:00.*1:00.*412,500.*807\.5.*村莊廣場.*450,000.*850.*祭壇前.*892\.5.*王房.*892\.5.*召喚 6 隻/);
 assert.match(info('orc_archer',1,'normal'),/海岸村落 1:00 起 HP 55,000 傷害 190/);
 assert.match(info('dragon_egg',4),/世界樹根 0:00 至 0:40 前/);
 assert.match(info('orc_hero',1,'nightmare'),/BOSS HP 16,000 億.*第 4 區 · 王房.*確切秒數待確認/);
 assert.match(info('orc_hero',1,'normal'),/依隊伍調整.*待確認/);
 assert.match(info('orc_hero',1),/依伺服器設定.*待確認.*死神標記/);
 assert.doesNotMatch(info('orc_hero',1),/1,300,000|開場後 0:00/);
 assert.match(info('grim_reaper_ankou',7),/第 4 區 · 冥界廣場/);
 assert.match(info('md_octopus_leg',2),/四座殿堂.*出現時間待確認/);
 assert.match(info('raid_fly_nest',8),/機關 HP 待確認.*第 4 區 · 蠅巢之間/);
 assert.match(info('raid_soul_lamp',7),/出現區域待確認.*出現時間待確認/);
});

test('跨副本或同名的敵人只在自己對應的副本領取專屬卡標記',()=>{
 const a=raidDetail('dullahan',7,'hell4'),b=raidDetail('dullahan',8,'hell4');
 assert.match(text(part(a,'encounter')),/精英 HP.*第 3 區 · 北方墓地.*無顱武士長/);
 assert.match(part(a,'drops'),/cards\/4986\?.*GS 280/);
 assert.match(text(part(b,'encounter')),/墓穴入口 0:40 起 HP 39,000,000.*使徒迴廊 0:00 起/);
 assert.doesNotMatch(part(b,'drops'),/cards\/(?:4986|4176)\?/);
 assert.match(part(raidDetail('nydhog_memory1_1',4,'hell1'),'drops').split('<details')[0],/cards\/4982\?/);
 assert.doesNotMatch(part(raidDetail('nydhog_memory1_2',4,'hell1'),'drops').split('<details')[0],/cards\/4982\?/);
 assert.doesNotMatch(part(raidDetail('hunter_fly',8,'nightmare'),'gear'),/equipment\/2604/);
 assert.equal(raidDetail('orc_hero',8,'invalid'),detail('orc_hero'));
});

test('所有怪物可回查原先出現的每一關，壓力追加與原有時間分開且不重複連結',()=>{
 for(const {id} of world.monsters){
   const [normal,extra='']=sections(id);
   const events=world.stages.filter(s=>[...(s.heroMids||[]),s.heroPre,s.heroMidExtra].some(e=>e?.id===id));
   assert.deepEqual(links(normal),atlas.where.get(id).map(s=>s.id).sort(),id);
   assert.deepEqual(links(extra),events.map(s=>s.id).sort(),id);
   assert.doesNotMatch(normal+extra,/undefined|NaN|第零章|第六章/);
 }
});

test('同一地點共用相同時間的難度按鈕，英雄中王的兩次追加與前哨撤離各有時間',()=>{
 const [base,extra]=sections('dame_of_sentinel');
 assert.match(text(base),/第四章 朱諾遺跡 BOSS · 開場後 2:00 關卡 朱諾遺跡・過載核心 · 一般 英雄 英雄改\+1 英雄改\+2/);
 assert.match(text(base),/第四章 朱諾遺跡 BOSS · 開場後 0:01 關卡 每日王.*輪替候選/);
 assert.match(text(extra),/英雄中王 · 開場後 3:15.*壓力 3 以上 · 開場後 9:10.*不列為卡片來源/);
 assert.match(text(sections('kiel_d01')[1]),/朱諾遺跡 前哨 MVP · 開場後 10:00 ，12:20 撤離/);
 assert.match(text(sections('ant_egg')[0]),/第五章 螞蟻地獄 一般波次 · 出現時間待確認.*一般 英雄 英雄改\+1 英雄改\+2/);
});

test('英雄時間不同時另列，未記載時間不套用同地圖一般關卡的數值',()=>{
 const data=structuredClone(world);
 const stage=data.stages.find(s=>s.id==='c4h2_juperos');
 stage.bossTimes[stage.bosses.indexOf('dame_of_sentinel')]=null;
 const [base]=sections('dame_of_sentinel',createAtlas(data));
 const row=base.split('</li>').find(html=>html.includes('#stages/c4h2_juperos'));
 assert.deepEqual(links(row),['c4h2_juperos']);
 assert.match(text(row),/出現時間待確認.*英雄改\+1/);
});

test('標明闖入、雙王、活動、無際區域王、宿主和召喚物，區分同圖的兩種出現方式',()=>{
 const regular=id=>text(sections(id)[0]);
 assert.match(regular('ktullanux'),/第二章 龍族巢穴 可能闖入 · 開場後 8:00.*深淵之湖/);
 assert.match(regular('ferus'),/雙王 · 雙色龍 · 開場後 5:00/);
 assert.match(regular('c5f_hardrock_mammoth'),/第五章 瑪那克雪原.*冰原長夜 · 特殊.*活動開放狀態待確認/);
 assert.match(regular('buwaya'),/無際篇章 馬來亞 副王 · 開場後 13:00.*巨鱷洞窟 · 關卡周目 1～6/);
 assert.match(regular('boitata'),/無際篇章 熔岩谷 區域王 · 開場後 14:30/);
 assert.match(regular('lost_dragon'),/無際篇章 熔岩谷 可能闖入 · 開場後 8:00/);
 assert.match(regular('gremlin'),/特殊機制卡宿主/);
 assert.match(regular('tikbalang'),/一般波次、可能召喚 · 出現時間待確認/);
 assert.match(regular('constant'),/第四章 齊爾的工廠 可能召喚 · 出現時間待確認.*每日王.*輪替候選/);
});

test('跨章、劇情、副本和世界王的特殊提示，不以未確認時間代入零秒',()=>{
 const [orc]=sections('orc_hero');
 assert.match(text(orc),/跨章／其他 遠征副本 BOSS · 出現時間待確認.*獸人的記憶 · 普通難度/);
 assert.match(text(orc),/無限之塔.*各主題彙整.*不掉落裝備與卡片/);
 assert.match(text(sections('drake')[0]),/出現時間待確認.*失事輪（劇情）.*不掉落裝備與卡片/);
 assert.match(text(sections('baphomet')[0]),/跨章／其他 個人副本.*試煉洞窟 · 依進度調整難度/);
 assert.match(text(sections('sniper_cecil')[0]),/第四章 個人副本.*試煉洞窟・第四章/);
 const boss=detail('wb_lost_dragon');
 assert.match(boss,/世界王<\/span>每週四與週日登場.*當日出現時間待確認.*地點與關卡難度待確認.*#cards\/300251.*寶貝紅龍帽/);
 assert.deepEqual(links(boss),[]);
});
