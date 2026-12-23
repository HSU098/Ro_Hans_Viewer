import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compareWorlds,fingerprint,historyFor,releases,validateHistory} from '../tools/card-history.mjs';
import ui from '../site/card-ui.js';
import atlas from '../site/atlas.js';
import createCardGS from '../site/gs.js';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const world=JSON.parse(read('site/world.json')),boss=JSON.parse(read('site/cards.json'));
const log=JSON.parse(read('docs/card-history.json')),news=releases();
const embedded=name=>JSON.parse(read('site/'+name+'.html').match(/id="card-history">([\s\S]+?)<\/script>/)[1]);
const all=embedded('atlas'),royal=embedded('boss');
const card=id=>world.cards.find(c=>c.id===id);
const entries=(book,id)=>book.events.flatMap(e=>e.entries.filter(x=>x.ids.includes(id)).map(x=>[e.id,x.rule,x.changes]));
const text=s=>s.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ');

test('世界與王卡共用相同的版本紀錄，補償卡、世界王與副本卡皆可離線查閱',()=>{
  validateHistory(world,log,news);
  assert.deepEqual(all,historyFor(log,news,world.cards));
  assert.deepEqual(royal,historyFor(log,news,boss.cards));
  for(const {id} of world.cards)assert.ok(entries(all,id).length,'缺少紀錄 #'+id);
  for(const {id} of boss.cards)assert.deepEqual(entries(royal,id),entries(all,id));
  assert.ok(entries(all,94441).some(([v])=>v==='0.18.1'));
  assert.deepEqual(entries(all,300251).map(([v])=>v),['0.29.0-revision-1222','0.29.0']);
  assert.match(ui.cardHistory(all,4534,'地獄Ⅴ'),/地獄 V/);
  assert.ok(all.events.every(e=>news.some(x=>x.id===e.id&&x.date===e.date&&x.type!=='預告')));
});

test('V0.30.0 六張暴擊卡的 66 個卡級，各自顯示暴擊率加成與冷卻累積紀錄',()=>{
  const gs=createCardGS(world.gs.groups,world);
  // 卡號、暴擊率係數欄、原卡與最高卡等的加成、原卡的冷卻累積比例。
  const expected=[
    [4430,2,95.1,1135.49],[4147,2,95.1,1135.49],
    [4487,5,15.9,189.85,53.4],[4485,5,346,4131.24,66.7],
    [4997,3,11.33,111.2,53.56],[4993,6,49.7,487.55,81.08]
  ];
  const release=all.events.find(e=>e.id==='0.30.0');
  assert.equal(release.date,'12/23');
  assert.deepEqual(release.entries.filter(e=>!e.rule).flatMap(e=>e.ids).sort(),expected.map(([id])=>id).sort());
  for(const [id,index,base,max,carry] of expected){
    const c=card(id),b=boss.cards.find(x=>x.id===id),{effect}=world.levels.rows[id];
    const labels=gs.level(c).labels;
    assert.equal(labels.length,11);
    assert.equal(c.effect,'【'+b.skill+'】'+b.effect);
    assert.equal(c.effect,gs.level(c).effect);
    assert.deepEqual([effect[index][0],effect[index].at(-1)],[base,max]);
    assert.equal(effect[index+1]?.[0],carry);
    const changes=entries(royal,id).find(([v,rule])=>v==='0.30.0'&&!rule)[2];
    assert.ok(changes.some(c=>c.type==='formula'));
    assert.ok(!changes.some(c=>c.label.includes('GS')));
    for(const [i,grade] of labels.entries()){
      const rows=changes.filter(c=>c.grade===grade);
      const rendered=gs.level(c,i).effect;
      assert.doesNotMatch(rendered,/#|undefined|NaN|待確認/);
      assert.ok(rendered.includes('暴擊率 × '+effect[index][i]+'%'));
      assert.equal(rows.length,carry?2:1);
      assert.deepEqual([rows[0].from,rows[0].to,rows[0].unit],[0,effect[index][i],'%']);
      if(carry){
        assert.equal(rows[1].type,'add');
        assert.equal(rows[1].to,effect[index+1][i]);
        assert.ok(rows[1].to<=100&&rendered.includes(rows[1].to+'%'));
      }
    }
  }
  assert.match(gs.level(card(4997)).effect,/1\.9596 倍/);
  assert.doesNotMatch(card(4993).effect,/滿了之後/);
  assert.match(card(4993).effect,/開場.*80%.*100%/);
  assert.match(card(4430).notes.join(''),/3 秒.*10 秒.*待確認/);
  const current=text(ui.cardHistory(royal,4487,'改⁵').split('class="ch-more"')[0]);
  assert.match(current,/12\/23 V0\.30\.0 ↑ 提升/);
  assert.match(current,/0% → 23\.85%/);
  assert.match(current,/冷卻中暴擊傷害併入比例 80\.1% 新增/);
});

test('四組套裝與 V0.31.0 回收員卡池列為共通規則，排除無際世界王',()=>{
  for(const name of ['焰王','夢魘','冬至長夜','新春賀歲']){
    const set=world.sets.find(s=>s.name===name);
    for(const id of set.cards)assert.ok(entries(all,id).some(([v,rule,changes])=>
      v==='0.30.0'&&rule&&changes.some(c=>c.label.includes(name))));
  }
  const pool=all.events.find(e=>e.id==='0.31.0').entries.filter(e=>e.rule).flatMap(e=>e.ids);
  assert.equal(pool.length,74);
  assert.deepEqual(pool.sort(),world.cards.filter(c=>c.chapters.includes(6)).map(c=>c.id).sort());
  assert.ok(!pool.includes(300251));
});

test('卡級切換只比較同一等級，並將全部其他級別保留在展開區',()=>{
  const app=atlas(world,all),c=card(4352);
  const first=i=>text(app.detail('cards',c,app.gs,app.gs.preview(c,app.level(c).labels[i])).split('class="ch-more"')[0]);
  assert.match(first(0),/原卡 最大 HP 加成係數 0.4 倍 → 1 倍 ↑ 提升 \+0.6 倍/);
  assert.match(first(5),/改⁵ 最大 HP 加成係數 0.49 倍 → 1.22 倍 ↑ 提升 \+0.73 倍/);
  assert.match(first(8),/改⁵\+3 最大 HP 加成係數 2.49 倍 → 6.21 倍/);
  assert.match(app.detail('cards',c),/其他等級（8）/);
  assert.match(app.detail('cards',c),/updates\.html#news\/0\.28\.31/);
});

test('GS 逐卡逐等級核對三種職業欄位，依名稱映射，公式換算不標成下降',()=>{
  for(const id of [4392,4640]){
    const event=entries(royal,id).find(([v])=>v==='0.29.0')[2];
    const gs=event.filter(c=>c.label.endsWith('GS（推算）'));
    const labels=world.levels.tiers[world.levels.rows[id].levels];
    assert.equal(gs.length,labels.length*3);
    for(const c of gs){
      const i=labels.indexOf(c.grade),j=world.gs.groups.findIndex(g=>c.label.startsWith(g.name));
      assert.equal(c.to,world.gs.rows[id][i][j]);
      assert.ok(c.to>c.from);
    }
  }
  const headline=text(ui.cardHistory(royal,4640,'原卡').split('class="ch-more"')[0]);
  assert.match(headline,/魔法 GS（推算） 107 → 108/);
  assert.match(headline,/遠程 GS（推算） 115 → 116/);
  const formula=text(ui.cardHistory(all,4677,'原卡').split('class="ch-more"')[0]);
  assert.match(formula,/公式變更 平均單擊 × 0.5 → 每秒傷害 × 1.5 秒 × 9.16%/);
  assert.doesNotMatch(formula,/↓ 下降/);
});

test('公告數值與角色套用倍率分列，缺值不補零，類別規則不冒充單卡變動',()=>{
  const poring=ui.cardHistory(all,4001,'改⁵+2');
  assert.match(text(poring.split('適用的共通規則')[1]),/3.4倍 → 2.6倍 ↓ 下降 −0.8倍/);
  assert.equal(entries(all,4001).find(([v])=>v==='0.18.3')[1],true);
  assert.match(text(ui.cardHistory(all,4342,'原卡')),/公告基準 待確認 → 3/);
  assert.match(text(ui.cardHistory(all,4534,'惡夢')),/500枚 → 800枚/);
  assert.doesNotMatch(ui.cardHistory(all,4675,'原卡'),/0\.21\.0/);
  assert.doesNotMatch(ui.cardHistory(all,300251,'原卡'),/↑ 提升|↓ 下降/);
});

test('偵測常駐屬性、特效、掉落、套裝、單一 GS 分組與非原卡數值，漏記時阻止建置',()=>{
  const next=structuredClone(world);
  next.levels.rows[4001].stats[1][5]+=2.5;
  next.levels.rows[4352].effect[2][3]-=.2;
  next.gs.rows[4640][3][1]++;
  next.cards.find(c=>c.id===4441).dropRate='1%';
  next.sets[0].tiers[0].effect+=' 冷卻縮短 2 秒。';
  const delta=compareWorlds(world,next);
  assert.ok(delta.get(4001).some(c=>c.grade==='改⁵'&&c.from===10.5&&c.to===13&&c.unit==='%'));
  assert.ok(delta.get(4352).some(c=>c.grade==='改³'&&c.to<c.from));
  assert.deepEqual(delta.get(4640),[{label:'遠程 GS（推算）',grade:'改³',from:175,to:176}]);
  assert.ok(delta.get(4441).some(c=>c.label==='掉落率'));
  for(const id of next.sets[0].cards)assert.ok(delta.get(id).some(c=>c.label.includes(next.sets[0].name)));
  assert.throws(()=>validateHistory(next,log,news),/尚未記錄/);
  assert.throws(()=>validateHistory(world,{...log,records:[{version:'0.28.36-preview',ids:[4001],changes:[]}]},news),/無對應更新/);
});

test('GS 群組與卡號重新排列不算調整，換算基礎改變時保留前後文字',()=>{
  const next=structuredClone(world);
  next.gs.groups.reverse();
  for(const scores of Object.values(next.gs.rows))for(const row of scores)row.reverse();
  next.cards.reverse();
  assert.equal(fingerprint(next),log.fingerprint);
  assert.equal(compareWorlds(world,next).size,0);
  next.levels.rows[4677].effect[0]='【狼群】平均單擊 × # 與暴擊加成 #%';
  const effects=compareWorlds(world,next).get(4677);
  assert.ok(effects.every(c=>c.type==='change'&&!('from' in c)&&c.note.includes('平均單擊')));
});

test('後續公告轉義文字，百分比差用百分點，升降由數值方向決定',()=>{
  const event={version:'V1.2.3',id:'1.2.3',date:'1/2',entries:[{ids:[1],changes:[
    {label:'<script>',from:10,to:7.5,unit:'%',note:'<img>'},{label:'傷害',from:0,to:1.1,unit:'%'}]}]};
  const html=ui.cardHistory({baseline:'V1.0.0',events:[event]},1,'原卡');
  assert.doesNotMatch(html,/<script>|<img>/);
  assert.match(html,/↓ 下降 −2.5 個百分點/);
  assert.match(html,/↑ 提升 \+1.1 個百分點/);
  assert.match(html,/有升有降/);
  assert.match(ui.cardHistory({baseline:'V1.0.0',events:[]},1,'原卡'),/尚無可確認的單卡異動/);
});
