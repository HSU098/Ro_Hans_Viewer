import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import createSets from '../site/sets.js';
import createAtlas from '../site/atlas.js';
import loadout from '../site/loadout.js';
import setBonus from '../site/set-bonus.js';
import {compile,setCatalog} from '../tools/build.mjs';

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8').replaceAll('\r\n','\n');
const world=JSON.parse(read('world.json')),html=read('sets.html');
const catalog=JSON.parse(html.match(/id="set-data">([\s\S]*?)<\/script>/)[1]);
const app=createSets(catalog);
const verify=(id,ids)=>app.check(app.byId.get(id),new Set(ids));
function launchSet(hash,prior={}){
  const nodes={},events={};
  for(const id of [...html.matchAll(/\bid="([\w-]+)"/g)].map(m=>m[1]).concat(['members','grade','conditions','reset-set','set-hint','set-progress'])){
    nodes[id]={value:'',innerHTML:'',focus(){},querySelectorAll:()=>[]};
  }
  nodes['set-data'].textContent=JSON.stringify(catalog);
  nodes.panel.showModal=()=>{nodes.panel.open=true};
  const app={
    register(key,init){assert.equal(key,'sets');init()},
    saved(key){assert.equal(key,'sets');return prior},
    persist(key,snapshot){assert.equal(key,'sets');events.snapshot=()=>JSON.parse(JSON.stringify(snapshot()))}
  };
  runInNewContext(read('search.js')+'\n'+read('sets.js'),{URLSearchParams,location:{hash},document:{getElementById:id=>nodes[id]},
    window:{HansApp:app,addEventListener(key,fn){events[key]=fn}}});
  return {nodes,snapshot:events.snapshot};
}
test('試配卡片與主卡等級在重開後還原，失效卡號與越界等級不套用',()=>{
  const hash='#sets/pair-4367',set=app.byId.get('pair-4367');
  const first=launchSet(hash);
  for(const id of set.cards)first.nodes.members.onchange({target:{value:String(id),checked:true}});
  first.nodes.grade.onchange({target:{value:'5'}});
  const saved=first.snapshot(),again=launchSet(hash,saved);
  assert.match(again.nodes['set-progress'].textContent,/已選 2 張 · 達成 1 \/ 1/);
  assert.match(again.nodes.conditions.innerHTML,/47\.25%/);
  assert.match(again.nodes.detail.innerHTML,/value="5" selected/);
  assert.equal(again.nodes.detail.innerHTML.match(/ checked/g).length,2);
  again.nodes['reset-set'].onclick();
  assert.deepEqual(again.snapshot().trials[set.id].cards,[]);
  const bad=launchSet(hash,{trials:{missing:{cards:[1]},[set.id]:{cards:[4367,4367,999999],grade:99}}});
  assert.deepEqual(bad.snapshot().trials,{[set.id]:{cards:[4367]}});
  assert.match(bad.nodes.conditions.innerHTML,/38\.34%/);
});
test('獨立卡片套裝頁和兩個圖鑑的所有組合、圖片及成員連結一致',()=>{
  assert.equal(html,compile().sets);
  assert.deepEqual(catalog,JSON.parse(JSON.stringify(setCatalog(world))));
  assert.equal(catalog.version,'0.36.0');
  assert.equal(catalog.cards.length,129);
  assert.equal(catalog.sets.length,32);
  assert.equal(catalog.sets.flatMap(s=>s.tiers).length,49);
  const atlas=createAtlas(world);
  for(const c of catalog.cards){
    const original=world.cards.find(x=>x.id===c.id);
    assert.deepEqual(c.image,original.image);
    assert.ok(c.source.length>0);
    const detail=atlas.detail('cards',original);
    for(const s of catalog.sets.filter(x=>x.cards.includes(c.id)))assert.ok(detail.includes('href="./sets.html#sets/'+s.id+'"'));
  }
  for(const boss of JSON.parse(read('cards.json')).cards){
    assert.deepEqual(boss.combos,catalog.sets.filter(s=>s.cards.includes(boss.id)).map(({id,name})=>({id,name})));
  }
});
test('129 張成員卡直接列出每一組門檻、單位、效果與備註',()=>{
  const atlas=createAtlas(world);
  const plain=html=>html.replace(/<[^>]+>/g,'');
  for(const c of catalog.cards){
    const source=world.cards.find(x=>x.id===c.id);
    const detail=atlas.detail('cards',source);
    const sets=catalog.sets.filter(s=>s.cards.includes(c.id));
    const blocks=detail.split('<section class="cd-set">').slice(1);
    assert.equal(blocks.length,sets.length,c.name);
    for(const [i,s] of sets.entries()){
      const block=blocks[i].split('</section>')[0];
      const text=plain(block);
      assert.ok(text.includes(s.name));
      for(const tier of s.tiers){
        assert.ok(text.includes(tier.count+' '+s.unit+tier.effect),s.name);
      }
      if(s.note)assert.ok(text.includes('白話補充'+s.note),s.name);
      assert.ok(text.includes(c.name+' · 本卡'));
      assert.ok(!block.includes('<details')||block.indexOf('</dl>')<block.indexOf('<details'));
    }
  }
});
test('雙卡套裝以主卡預覽等級計算，副卡的直接連結不會改寫主卡數值',()=>{
  const atlas=createAtlas(world),gs=atlas.gs;
  const text=(card,grade)=>atlas.detail('cards',card,gs,gs.preview(card,grade))
    .split('class="cd-sets"')[1].replace(/<[^>]+>/g,'');
  for(const s of catalog.sets.filter(s=>s.kind==='雙卡組合')){
    const [lead,partner]=s.cards.map(id=>world.cards.find(c=>c.id===id));
    for(const [index,row] of s.levels.entries()){
      gs.setLap(index<6?index+1:'plus'+(index-5));
      const main='主卡 · '+lead.name+' · 預覽 '+row.level;
      assert.ok(text(partner,'原卡').includes(main+'2 張'+row.effect),s.name);
      gs.setLap(1);
      assert.ok(text(lead,row.level).includes(main+'2 張'+row.effect),s.name);
    }
  }
});
test('舊王卡網址也能離線呈現套裝、門檻與全部成員名稱',()=>{
  const payload=JSON.parse(read('boss.html').match(/id="boss-levels">([\s\S]*?)<\/script>/)[1]);
  const bossIds=new Set(JSON.parse(read('cards.json')).cards.map(c=>c.id));
  assert.deepEqual(payload.sets,catalog.sets.filter(s=>s.cards.some(id=>bossIds.has(id))));
  for(const s of payload.sets)for(const id of s.cards){
    assert.equal(payload.members[id],world.cards.find(c=>c.id===id).name);
  }
});
test('新舊組合、部位及精確卡號篩選，支援同一張卡加入多組',()=>{
  assert.equal(app.find({kind:'卡片套裝'}).length,17);
  assert.equal(app.find({kind:'雙卡組合'}).length,15);
  assert.equal(app.find({scope:'new'}).length,14);
  assert.equal(app.find({scope:'prior'}).length,18);
  assert.equal(app.find({scope:'new',kind:'雙卡組合'}).length,5);
  assert.equal(app.find({q:'＃３０００１９ 龍息',slot:'飾品'})[0].id,'pair-300019');
  assert.equal(app.find({q:'#300251'}).length,0);
  assert.ok(app.find({q:'蟻后'}).some(s=>s.id==='S5'));
  assert.ok(app.find({q:'#4352'}).length>1);
  assert.equal(app.find({q:'<script>'}).length,0);
});
test('套裝試配核對替代卡、原卡配對、必要卡及額外聯動',()=>{
  assert.equal(verify('S1',[4346,4352,4349,4676,4351,4675]).count,3);
  assert.equal(verify('S4',[4401,4402,4400,4351,4349]).count,0);
  const blood=app.byId.get('S4');
  assert.equal(verify('S4',blood.cards.slice(0,6)).count,3);
  assert.deepEqual(verify('S4',blood.cards.slice(0,6)).tiers.map(t=>t.active),[true,true,false]);
  const ant=app.byId.get('S5');
  assert.equal(verify('S5',ant.cards.filter(id=>id!==4146)).tiers.at(-1).active,false);
  assert.equal(verify('S5',ant.cards.slice(1)).tiers.at(-1).active,true);
  assert.equal(verify('S6',[4991]).count,0);
  for(const s of catalog.sets){
    assert.ok(verify(s.id,[]).tiers.every(t=>!t.active));
    assert.ok(verify(s.id,s.cards).tiers.every(t=>t.active));
  }
});
test('元素調和檢查指定跨區組合，任選兩張不生效',()=>{
  assert.equal(verify('S17',[4457,300148]).tiers[0].active,false);
  assert.equal(verify('S17',[4457,4509]).tiers[0].active,false);
  assert.match(verify('S17',[4457,27298]).hint,/火、水/);
  assert.match(verify('S17',[27310,27304]).hint,/聖、念/);
  assert.equal(verify('S17',[4457,27298,4509]).matched.length,2);
});
test('15 組雙卡依主卡逐級取值，隱藏王限定配對只增強指定機制',()=>{
  const pairs=app.find({kind:'雙卡組合'});
  for(const s of pairs){
    assert.equal(s.id,'pair-'+s.cards[0]);
    assert.equal(s.cards.length,2);
    assert.equal(s.tiers[0].effect,s.levels[0].effect);
    assert.deepEqual(s.levels.map(l=>l.level),world.levels.tiers[world.levels.rows[s.cards[0]].levels]);
  }
  const magic=app.byId.get('pair-4367');
  assert.match(magic.levels[0].effect,/38\.34%/);
  assert.match(magic.levels[5].effect,/47\.25%/);
  for(const [id,partner] of [[4516,27209],[4526,4591],[27328,300272],[27360,27225],[300019,300195]]){
    const s=app.byId.get('pair-'+id);
    assert.deepEqual(s.cards,[id,partner]);
    assert.ok(s.levels.every(l=>l.effect.includes('×1.3')));
  }
});

test('暴擊率連動的四組雙卡逐級顯示主卡係數與冷卻累積比例',()=>{
  for(const [id,name,column] of [[4487,'焰王',5],[4485,'夢魘',5],[4997,'新春賀歲',3],[4993,'冬至長夜',6]]){
    const set=app.byId.get('pair-'+id),row=world.levels.rows[id],{nodes}=launchSet('#sets/'+set.id);
    assert.equal(set.name,name);
    assert.equal(set.levels.length,11);
    for(const [i,{level,effect}] of set.levels.entries()){
      const at=n=>row.effect[n][i];
      const k=Number((at(column)/100).toFixed(4)),carry=at(column+1);
      assert.equal(level,world.levels.tiers[row.levels][i]);
      assert.ok(effect.includes('角色爆率 × '+k+'）'),name+' '+level);
      assert.ok(effect.includes(carry+'%'),name+' '+level);
      if(id===4487)assert.ok(effect.includes('基礎直傷 '+at(3)+'%、燃燒 '+at(2)+'%')&&effect.includes('基礎燃燒 '+at(4)+'%'));
      if(id===4485)assert.ok(effect.includes('對標記目標傷害 +'+at(4)+'%'));
      if(id===4997)assert.match(effect,/大吉.*加成 ×2/);
      if(id===4993)assert.ok(effect.includes('每 60 秒傷害 +'+at(4)+'%，上限 +'+at(5)+'%'));
      nodes.grade.onchange({target:{value:String(i)}});
      assert.ok(nodes.conditions.innerHTML.includes('<strong>× '+k+'</strong>'));
      assert.ok(nodes.conditions.innerHTML.includes('<strong>'+carry+'%</strong>'));
      assert.ok(app.find({q:name+' 暴擊率 '+k}).includes(set));
    }
  }
  assert.match(app.byId.get('pair-4487').note,/烈焰之魂另用伊夫利特自己的爆率係數/);
  assert.match(app.byId.get('pair-4993').note,/開場.*80%.*100%.*世界王.*累積至滿/);
  assert.match(app.byId.get('pair-4997').note,/彈跳目標不足時會回打原目標/);
  assert.match(app.byId.get('pair-4485').note,/附近目標不足時會回打原目標/);
});

test('技能試算只採標記、晝長和供品的技能增傷，不把冷卻累積比例或卡片追擊加入技能倍率',()=>{
  const load=loadout.extract(world,{all:true});
  for(const id of [4487,4485,4997,4993]){
    const set=app.byId.get('pair-'+id);
    const toggles={[set.id]:true,[set.id+'-1']:true};
    for(const [i,level] of set.levels.entries()){
      const entries=set.cards.map(key=>({card:load.cards.find(c=>c.id===key),index:key===id?i:0}));
      const {effect}=world.levels.rows[id];
      for(const mode of ['normal','worldBoss']){
        const result=setBonus.evaluate([set],entries,{boss:true,mode,toggles});
        const half=mode==='worldBoss'?0.5:1;
        const pct=({4485:()=>effect[4][i],4487:()=>0,4997:()=>9.8*2*half,4993:()=>effect[5][i]*half})[id]();
        assert.ok(Math.abs(result.multiplier-(1+pct/100))<1e-10,set.name+' '+level.level+' '+mode);
        const row=result.rows[0];
        assert.equal(row.tiers[0].effect,level.effect);
        assert.match(row.note,/未計入技能傷害/);
        if(mode==='worldBoss')assert.match(row.note,/世界王/);
        if(id===4993)assert.match(row.note,mode==='worldBoss'?/疊滿才能觸發冰暴/:/開場即可觸發冰暴/);
      }
    }
  }
});
