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
