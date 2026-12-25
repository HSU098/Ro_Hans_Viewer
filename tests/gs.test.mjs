import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import createAtlas from '../site/atlas.js';
import createCardGS from '../site/gs.js';
const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const world=JSON.parse(read('world.json'));
const {groups,rows}=world.gs;
const atlas=createAtlas({...world,news:[]});
const card=id=>world.cards.find(c=>c.id===id);

test('單卡分數對齊 40 職業、483 張卡及 4,563 種等級組合',()=>{
  assert.deepEqual(groups.map(g=>g.name),['近戰','遠程','魔法']);
  assert.deepEqual(groups.flatMap(g=>g.jobs).sort(),JSON.parse(read('skills.json')).jobs.map(j=>j.name).sort());
  assert.deepEqual(Object.keys(rows).map(Number).sort(),world.cards.map(c=>c.id).sort());
  assert.equal(Object.values(rows).flat().length,4563);
  assert.equal(Object.values(rows).filter(r=>new Set(r[0]).size>1).length,73);
  for(const c of world.cards){
    const levels=rows[c.id];
    assert.equal(levels.length,atlas.level(c).labels.length);
    for(const scores of levels){
      assert.equal(scores.length,groups.length);
      assert.ok(scores.every(v=>Number.isInteger(v)&&v>=0));
    }
    assert.ok(atlas.tile('cards',c).includes(atlas.gs.label(levels[0])));
  }
});
test('GS 選單和明細依近戰、魔法、遠程顯示，原卡與增減值使用原始分數欄位',()=>{
  const gs=createCardGS(groups),select={};
  let updates=0;
  gs.bind(select,()=>updates++);
  assert.deepEqual([...select.innerHTML.matchAll(/<option value="([^"]*)">([^<]+)<\/option>/g)].map(m=>m.slice(1)),
    [['','全部'],['近戰','近戰'],['魔法','魔法'],['遠程','遠程']]);
  assert.equal(select.value,'');
  assert.equal(gs.params.job,'all');
  assert.match(gs.hint('gs-desc'),/最高 GS/);
  select.value='魔法';select.onchange();
  assert.equal(updates,1);
  assert.equal(gs.job,'魔法');
  assert.equal(gs.hint('gs-desc'),'');
  const [original,upgrade]=rows[4640];
  assert.match(gs.detail(upgrade,original),/近戰 GS <b>106<\/b><small>較原卡 \+13.*aria-pressed="true">魔法 GS <b>123<\/b><small>較原卡 \+15.*遠程 GS <b>131<\/b><small>較原卡 \+15/s);
  assert.match(gs.detail([30,20,10],[40,18,7]),/近戰 GS <b>30<\/b><small>較原卡 -10.*魔法 GS <b>10<\/b><small>較原卡 \+3.*遠程 GS <b>20<\/b><small>較原卡 \+2/s);
});
test('40 個舊職業名的偏好和連結沿用對應類型，開連結不改寫偏好',()=>{
  const key='hans-card-job-v1',stored=new Map();
  const gs=runInNewContext(read('gs.js')+'\ncreateCardGS(groups)',{
    groups,localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)}
  });
  for(const [i,{name,jobs}] of groups.entries())for(const job of jobs){
    stored.set(key,job);
    gs.restore();
    assert.equal(gs.job,name);
    assert.equal(gs.score(rows[4640][0]),rows[4640][0][i]);
    gs.setJob('all');
    assert.equal(gs.job,'');
    gs.setJob(job);
    assert.equal(gs.params.job,name);
    assert.equal(stored.get(key),job);
  }
  gs.choose('弓箭手');
  assert.equal(stored.get(key),'遠程');
  gs.setJob('魔法');
  gs.setJob(null);gs.setJob('未知職業');
  assert.equal(gs.job,'魔法');
  gs.restore();
  assert.equal(gs.job,'遠程');
  gs.choose('');
  assert.equal(stored.get(key),'');
});
test('選擇 GS 類型可看單一分數，空缺與 0 分不混用',()=>{
  const gs=createCardGS(groups);
  assert.equal(gs.label(rows[4640][0]),'GS 93–116');
  for(const [name,value] of [['劍士','93'],['弓箭手','116'],['魔法師','108']]){
    gs.choose(name);
    assert.equal(gs.format(rows[4640][0]),value);
    assert.equal(gs.format(rows[4204][0]),'0');
    assert.equal(gs.format(null),'待確認');
  }
  gs.choose('未列出的職業');
  assert.equal(gs.job,'');
  assert.equal(gs.format([0,null,0]),'待確認');
  assert.equal(gs.label(rows[94441][0]),'GS 38');
});
test('原卡、改造卡、副本卡依實際等級更新，各職業各自與原卡比較',()=>{
  const app=createAtlas({...world,news:[]});
  app.gs.choose('弓箭手');
  const detail=(id,grade)=>app.detail('cards',card(id),app.gs,app.gs.preview(card(id),grade));
  assert.match(detail(4121),/遠程 GS <b>263/);
  assert.match(detail(4121,'改'),/遠程 GS <b>313<\/b><small>較原卡 \+50/);
  assert.match(detail(4419,'改³'),/遠程 GS <b>111/);
  assert.match(detail(4143,'副本'),/遠程 GS <b>252.*\+215/s);
  assert.match(detail(94441),/遠程 GS <b>38/);
  assert.match(detail(4204),/遠程 GS <b>0</);
});
test('無際卡套用小王底分，世界王 300251 只顯示原卡',()=>{
  const active=world.cards.filter(c=>c.region||c.id===300251);
  assert.equal(active.length,75);
  assert.equal(active.flatMap(c=>rows[c.id].flat()).length,2109);
  assert.deepEqual(rows[4638].map(row=>row[2]),[81,95,109,124,138,152,218,327,436]);
  assert.deepEqual(rows[27308].at(-1),[436,436,436]);
  assert.deepEqual(rows[300251],[[41,41,41]]);
  const app=createAtlas(world);
  app.gs.setLap(6);
  const detail=app.detail('cards',card(300251));
  assert.match(detail,/僅有原卡/);
  assert.doesNotMatch(detail,/補償卡|id="grade"/);
  for(const id of [4392,4640])assert.match(app.level(card(id)).effect,/常駐 1 座砲台/);
  assert.match(app.level(card(4682)).effect,/被攻擊/);
});
test('王卡 JSON 與 CSV 同時列出原卡的三組分數',()=>{
  const boss=JSON.parse(read('cards.json')),csv=read('cards.csv').trim().split(/\r?\n/);
  assert.deepEqual(boss.groups,groups);
  assert.ok(csv[0].endsWith(groups.map(g=>'"'+g.name+'原卡 GS（推算）"').join(',')));
  boss.cards.forEach((c,i)=>{
    assert.deepEqual(c.gs,rows[c.id][0]);
    assert.ok(csv[i+1].endsWith(c.gs.map(v=>'"'+v+'"').join(',')));
  });
});

import catalog from '../site/catalog.js';
const {bossAtGrade,findCards}=catalog;
const bossHTML=read('boss.html');
const bossData=JSON.parse(bossHTML.match(/id="catalog">([\s\S]*?)<\/script>/)[1]);
const bossLevels=JSON.parse(bossHTML.match(/id="boss-levels">([\s\S]*?)<\/script>/)[1]);
const bossGS=()=>createCardGS(bossData.groups,bossLevels);
const graded=gs=>bossData.cards.map(c=>bossAtGrade(c,gs));
const ids=list=>list.map(c=>c.id);
const hasLaps=c=>c.id!==94441&&c.id!==300251&&(!c.raidStage||c.id===4143);

test('一至六周目切換 467 張卡，副本專屬、世界王新卡與補償卡保留原值',()=>{
  const app=createAtlas(world),gs=bossGS();
  assert.deepEqual(Object.keys(bossLevels.gs.rows).map(Number),ids(bossData.cards).sort((a,b)=>a-b));
  for(const c of bossData.cards){
    assert.deepEqual(bossLevels.levels.rows[c.id],world.levels.rows[c.id]);
    assert.deepEqual(bossLevels.gs.rows[c.id],rows[c.id]);
  }
  for(const [i,grade] of ['原卡','改','改²','改³','改⁴','改⁵'].entries()){
    app.gs.setLap(i+1);gs.setLap(i+1);
    const boss=new Map(graded(gs).map(c=>[c.id,c]));
    let changed=0,bossChanged=0;
    for(const c of world.cards){
      const j=hasLaps(c)?i:0;
      const preview=app.gs.preview(c);
      assert.equal(preview.i,j,c.name);
      assert.deepEqual(preview.scores,rows[c.id][j]);
      if(j){changed++;assert.equal(preview.tag,grade)}
      const b=boss.get(c.id);
      if(!b)continue;
      if(j)bossChanged++;
      assert.equal(b.grade,preview.tag);
      assert.deepEqual(b.gs,preview.scores);
      assert.equal(b.stats.join('、'),preview.stats);
      assert.equal(b.effect,preview.effect.replace(/^【[^】]+】/u,'')||preview.stats);
    }
    assert.deepEqual([changed,bossChanged],i?[467,239]:[0,0]);
  }
});

test('惡夢和地獄 I～V 各有 15 張副本卡，獸人英雄可切回六周目',()=>{
  const app=createAtlas(world),gs=bossGS();
  const raidIds=ids(world.cards.filter(c=>c.raidStage)).sort((a,b)=>a-b);
  assert.equal(raidIds.length,15);
  app.gs.setLap(6);gs.setLap(6);
  for(const [i,difficulty] of ['nightmare','hell1','hell2','hell3','hell4','hell5'].entries()){
    app.gs.setDifficulty(difficulty);gs.setDifficulty(difficulty);
    const label=['惡夢','地獄 I','地獄 II','地獄 III','地獄 IV','地獄 V'][i];
    const raid=app.find('cards',{type:'副本',sort:'gs-desc'});
    const boss=findCards(graded(gs),{rarity:'副本',sort:'gs-desc'},gs);
    assert.deepEqual(ids(raid).sort((a,b)=>a-b),raidIds);
    assert.deepEqual(ids(boss),ids(raid));
    for(const b of boss){
      const c=card(b.id),v=app.gs.preview(c);
      assert.deepEqual(v.scores,rows[b.id].at(i-6));
      assert.deepEqual(b.gs,v.scores);
      assert.equal(b.grade,'副本 · '+label);
      assert.equal(b.stats.join('、'),v.stats);
      assert.ok(app.tile('cards',c).includes('<span>副本卡</span><span>'+label+'</span>'));
      assert.ok(app.detail('cards',c).includes('<strong>副本 · '+label+'</strong>'));
    }
    assert.equal(app.gs.preview(card(4143)).scores[0],[378,504,630,756,840,1008][i]);
    assert.equal(app.gs.preview(card(4419)).scores[0],153);
  }
  app.gs.setDifficulty('');gs.setDifficulty('');
  assert.equal(app.gs.preview(card(4143)).scores[0],118);
  assert.equal(graded(gs).find(b=>b.id===4143).grade,'改⁵');
});

test('兩圖鑑依 GS 類型或全部最高分升降排序，不更動資料或原本順序',()=>{
  const app=createAtlas(world),gs=bossGS();
  const before=JSON.stringify([world,bossData,bossLevels]);
  app.gs.setLap(6);gs.setLap(6);
  const candidates=graded(gs),initialOrder=ids(candidates),bossIds=new Set(initialOrder);
  for(const [job,col] of [['',null],['近戰',0],['魔法',2],['遠程',1],['劍士',0],['弓箭手',1],['魔法師',2]]){
    app.gs.choose(job);gs.choose(job);
    const score=new Map(world.cards.map(c=>{
      const scores=rows[c.id][hasLaps(c)?5:0];
      return [c.id,col===null?Math.max(...scores):scores[col]];
    }));
    for(const [sort,sign] of [['gs-asc',1],['gs-desc',-1]]){
      const expected=ids(world.cards).sort((a,b)=>sign*(score.get(a)-score.get(b))||a-b);
      assert.deepEqual(ids(app.find('cards',{sort})),expected);
      assert.deepEqual(ids(findCards(candidates,{sort},gs)),expected.filter(id=>bossIds.has(id)));
      if(sort==='gs-desc')assert.deepEqual(ids(findCards(candidates,{},gs)),expected.filter(id=>bossIds.has(id)));
      assert.deepEqual(ids(candidates),initialOrder);
    }
  }
  assert.equal(JSON.stringify([world,bossData,bossLevels]),before);
});

test('0 分可參與排序，待確認在升序和降序都排最後',()=>{
  const app=createAtlas(world),gs=bossGS();
  const list=[{...bossData.cards[0],gs:null},...bossData.cards.slice(1,3)];
  list[1].gs=[0,0,0];list[2].gs=[8,9,10];
  for(const job of ['','魔法師']){
    gs.choose(job);
    for(const sort of ['gs-asc','gs-desc']){
      const result=findCards(list,{sort},gs).map(c=>gs.format(c.gs));
      const positive=job?'10':'8–10';
      assert.deepEqual(result,sort==='gs-asc'?['0',positive,'待確認']:[positive,'0','待確認']);
    }
  }
  assert.equal(app.find('cards',{sort:'gs-asc'})[0].id,4204);
});

test('水晶龍與獸人英雄的列表、詳情和搜尋同步切換等級、屬性及特效',()=>{
  const app=createAtlas(world),gs=bossGS();
  app.gs.setLap(6);gs.setLap(6);
  app.gs.setDifficulty('hell5');gs.setDifficulty('hell5');
  for(const [id,score,stat,effect] of [[4419,153,'傷害 +28%','得到 12% 最大 HP 的護盾'],[4143,1008,'護甲 +50.4','每秒回復 9.06%']]){
    const c=card(id),q=c.name+' '+stat;
    const grid=app.tile('cards',c),list=app.tile('cards',c,false,'',{list:true});
    const detail=app.detail('cards',c);
    for(const html of [grid,list,detail]){
      const visible=html.replace(/<[^>]+>/g,'');
      const shown=html===detail&&id===4419?'傷害 +28.00%':stat;
      for(const text of ['GS '+score,shown])assert.ok(visible.includes(text),text);
      assert.equal(visible.includes(effect),html!==grid);
    }
    assert.match(grid,/class="ability"><h3>.*<\/h3>/);
    assert.match(list,/class="ability">.*<p>.*class="location"/s);
    const result=findCards(graded(gs),{q},gs).find(b=>b.id===id);
    assert.ok(result.effect.includes(effect));
    assert.ok(app.find('cards',{q}).includes(c));
  }
  app.gs.setLap(1);app.gs.setDifficulty('');
  assert.ok(!app.find('cards',{q:'水晶龍 +28%'}).includes(card(4419)));
});

test('改⁵+1～+5 以下逐張取最高可用普通卡等，483 張的屬性、特效及 GS 排序同步',()=>{
  const app=createAtlas(world),boss=bossGS();
  for(let cap=1;cap<=5;cap++){
    app.gs.setLap('plus'+cap);
    boss.setLap('plus'+cap);
    const byId=new Map(graded(boss).map(c=>[c.id,c]));
    const scores=new Map(),counts={};
    for(const c of world.cards){
      const labels=app.level(c).labels;
      const allowed=labels.filter(label=>/^改⁵\+\d+$/u.test(label)&&Number(label.split('+')[1])<=cap);
      const grade=allowed.at(-1)??labels[0],index=labels.indexOf(grade);
      counts[grade]=(counts[grade]??0)+1;
      const expected=app.level(c,index),preview=app.gs.preview(c);
      const tag=c.raidStage&&!index?'副本 · 原卡':grade;
      assert.equal(preview.i,index,c.name);
      assert.equal(preview.tag,tag,c.name);
      assert.equal(preview.fallback,!hasLaps(c),c.name);
      assert.equal(preview.stats,expected.stats,c.name);
      assert.equal(preview.effect,expected.effect,c.name);
      assert.deepEqual(preview.scores,rows[c.id][index],c.name);
      scores.set(c.id,rows[c.id][index]);
      const b=byId.get(c.id);
      if(b){
        assert.equal(b.grade,tag,b.name);
        assert.deepEqual(b.gs,preview.scores,b.name);
      }
    }
    assert.equal(scores.size,483);
    if(cap===5)assert.deepEqual(counts,{'改⁵+3':385,'改⁵+5':82,原卡:15,補償卡:1});
    for(const [job,col] of [['',null],['近戰',0],['魔法',2],['遠程',1]]){
      app.gs.choose(job);
      const score=id=>col===null?Math.max(...scores.get(id)):scores.get(id)[col];
      for(const [sort,sign] of [['gs-asc',1],['gs-desc',-1]]){
        const expected=ids(world.cards).sort((a,b)=>sign*(score(a)-score(b))||a-b);
        assert.deepEqual(ids(app.find('cards',{sort})),expected);
      }
    }
  }
});

test('上限切換即更新數值搜尋，指定副本難度時只有 15 張副本卡優先套用該難度',()=>{
  const app=createAtlas(world),{gs}=app;
  const search=()=>ids(app.find('cards',{q:'波利 #4001 +33.6%'}));
  gs.setLap('plus2');assert.deepEqual(search(),[]);
  gs.setLap('plus5');assert.deepEqual(search(),[4001]);
  const preview=id=>gs.preview(card(id));
  for(const [id,tag,score] of [[4001,'改⁵+3',172],[4197,'改⁵+5',871],[4324,'改⁵+5',519],[4143,'改⁵+5',936]]){
    assert.equal(preview(id).tag,tag);
    assert.equal(preview(id).scores[0],score);
  }
  const before=world.cards.map(c=>gs.preview(c));
  gs.setDifficulty('hell4');
  for(const [i,c] of world.cards.entries()){
    const value=gs.preview(c);
    if(!c.raidStage)assert.deepEqual(value,before[i]);
    else{
      assert.equal(value.tag,'副本 · 地獄 IV');
      assert.deepEqual(value.scores,rows[c.id].at(-2));
    }
  }
  assert.equal(preview(4143).scores[0],840);
  gs.setDifficulty('');
  assert.equal(preview(4143).scores[0],936);
  gs.setLap(6);assert.deepEqual(search(),[]);
  assert.equal(preview(4143).scores[0],118);
});

test('強化階級不連續時逐級往下取，跳過副本參數並拒絕無效的上限',()=>{
  const labels=['原卡','改⁵','副本','副本+1','改⁵+2','地獄Ⅴ','改⁵+5'];
  const gs=createCardGS(groups,{levels:{tiers:[labels],rows:{1:{levels:0,stats:'',effect:''}}},gs:{rows:{}}});
  for(const [cap,expected] of [[1,'改⁵'],[2,'改⁵+2'],[3,'改⁵+2'],[4,'改⁵+2'],[5,'改⁵+5']]){
    gs.setLap('plus'+cap);
    assert.equal(gs.preview({id:1}).tag,expected);
  }
  for(const invalid of [null,'plus0','plus6','plus5x','plus05','7','副本+5']){
    gs.setLap(invalid);
    assert.equal(gs.params.lap,'plus5');
  }
});
