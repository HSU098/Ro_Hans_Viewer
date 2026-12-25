import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import battle from '../site/combat.js';
import topic from '../site/myths.js';
import createMyths,{renderRaidGuide} from '../tools/myth-examples.mjs';
import createAtlas from '../site/atlas.js';
import model from '../site/skill-model.js';
import ui from '../site/card-ui.js';
import {compile} from '../tools/build.mjs';

const read=f=>readFileSync(new URL('../site/'+f,import.meta.url),'utf8').replaceAll('\r\n','\n');
const {myths,guide:data}=compile();
const subject=createMyths(data,model);
const world=JSON.parse(read('world.json'));
const icons=JSON.parse(read('skill-icons.json'));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);

test('副本卡 CP 依個別能力找最低達標難度，15 張卡都能直接回該階卡面',()=>{
 const atlas=createAtlas(world),guide=renderRaidGuide(atlas);
 assert.ok(myths.includes(guide));
 const targets=Object.fromEntries([4143,4145,4456,4534,4601,4980,4983,4985].map(id=>[id,'地獄Ⅳ']));
 const cards=world.cards.filter(c=>c.raidStage);
 assert.equal(cards.length,15);
 assert.equal(guide.match(/data-raid-card="/g).length,cards.length);
 for(const card of cards){
   const item=guide.split('data-raid-card="'+card.id+'">')[1].split('</li>')[0];
   const target=targets[card.id]||'地獄Ⅴ';
   assert.ok(item.includes('./atlas.html#cards/'+card.id+'?grade='+encodeURIComponent(target)+'"'),card.name);
   assert.ok(item.includes(atlas.sources.get(card.id).find(s=>s.id===card.raidStage).name));
   if(!targets[card.id])for(const grade of ['副本','地獄Ⅴ'])assert.ok(item.includes(atlas.gs.preview(card,grade).stats));
 }
 const text=guide.replace(/<[^>]+>/g,'');
 assert.match(text,/普通 4\.8%、惡夢 7\.2%、地獄 I 8\.21%/);
 assert.match(text,/地獄 IV 下一技冷卻減少 58\.38%.*不適用傭兵/);
 assert.match(text,/地獄 IV 反擊傷害 10\.67 倍.*地獄 IV 反擊機率 33\.33%/);
 assert.match(text,/地獄 IV 頭目傷害 2\.6 倍.*地獄 IV 非頭目傷害 6\.33 倍/);
 assert.doesNotMatch(text,/公式|計算|試算|[＝=×÷＋]|undefined|NaN/);
 const partial={...atlas,gs:{raidProgress:c=>atlas.gs.raidProgress(c).slice(1)}};
 assert.equal(renderRaidGuide(partial).match(/效果與建議待確認/g).length,15);
});
test('迷思以職業統整魔法師與大主教，說明讚頌的追加輪數、命中與冷卻',()=>{
 const groups=myths.match(/<nav id="myth-topics"[^>]*>([\s\S]+?)<\/nav>/)[1];
 assert.deepEqual([...groups.matchAll(/<span>([^<]+)<small>/g)].map(m=>m[1]),['特殊效果','職業','共通機制','無際篇章']);
 const jobs=myths.match(/<nav class="myth-subjects" aria-label="職業"[^>]*>([\s\S]+?)<\/nav>/)[1];
 assert.match(jobs,/firebolt.*魔法師.*skill.*大主教/s);
 assert.match(myths,/每輪 6 道.*共 12 道.*一次冷卻.*各自判定命中.*100% 仍只有兩輪/s);
});

test('大主教審判之光分開呈現頭目直擊、未確認連動與三種卡片的命中順序',()=>{
  const jobs=myths.match(/<nav class="myth-subjects" aria-label="職業"[^>]*>([\s\S]+?)<\/nav>/)[1];
  assert.match(jobs,/#myths\/judex">大主教<span>審判之光/);
  const section=myths.split('data-myth="judex"')[1].split('</section>')[0];
  assert.ok(read('myths.js').includes('icons/'+icons.skills.judex+'.png'));
  assert.match(section,/8\.35%.*待確認.*預設不計入 DPS.*遠征副本與世界王/s);
  assert.match(section,/三轉只能選一個專精.*天使之賜福/s);
  assert.match(section,/第一發直擊.*自己.*讚美詩.*存活.*累積受傷最多.*1\.2 秒.*再次打中牠/s);
  const table=section.match(/<tbody>([\s\S]+?)<\/tbody>/)[1];
  assert.deepEqual([...table.matchAll(/<td>(\d+)<\/td>/g)].map(m=>Number(m[1])),[100,100,100,300,100,300,300,700]);
  for(const id of [4458,27298,4995]){
    assert.ok(section.includes('./atlas.html#cards/'+id+'"'));
    assert.ok(section.includes(world.cards.find(c=>c.id===id).name.replace(/卡片$/,'')));
  }
  assert.match(section,/杜尼爾.*第 11 擊.*追加 390.*古代伍坦防禦者.*第 10、20 擊.*追加約 630.*下一次主攻擊變成 313/s);
  assert.match(section,/伺服器是否啟用仍待確認.*只在無際篇章觸發.*每 20 秒隨機/s);
});

test('迷思專區對應當版遊戲資料，二十二個主題可直接開啟，未支援的主題回到伊夫燃燒',()=>{
  assert.equal(read('myths.html'),myths);
  assert.ok(myths.includes('HANS V'+world.version));
  assert.equal(data.firebolt,59.265);
  assert.equal(icons.skills.firebolt,'mg_firebolt');
  assert.equal(icons.skills.jupitel_thunder,'wz_jupitel');
  for(const id of [4430,4487,4462,4403,4354])assert.deepEqual(world.cards.find(c=>c.id===id).image,[300,400]);
  for(const name of ['burn','skill','judex','ambush','firebolt','mammoth','gemini','arch_bishop','royal_guard','warlock','sorcerer','guillotine_cross','overflow','kiel','forge','gear','build','world','frontier','blood','iron']){
    assert.equal(topic('#myths/'+name),name);
    assert.ok(myths.includes('data-myth="'+name+'"'));
    assert.ok(myths.includes('href="./myths.html#myths/'+name+'"'));
  }
  for(const raw of ['','#myths','#myths/unknown','#myths/skill/x','#myths/constructor','#other/mammoth']){
    assert.equal(topic(raw),'burn');
  }
});
const normal={damage:10000,ifrit:0,sealed:0,event:1,dot:0,rate:100};
const pair={...normal,mode:2};
test('焰王一般模式按兩張原卡各自的爆率係數計算，無需逐跳爆擊',()=>{
  const y=subject.burn(normal);
  near(y.soul,4877.5); near(y.fire,2318); near(y.total,7195.5); near(y.tick,359.775);
  assert.equal(y.pillar,9272);near(y.expected,y.total);
  for(const event of [0,2])near(subject.burn({...normal,event}).added,y.soul);
  near(subject.burn({...normal,sealed:-1}).soul,2341.2);
  near(subject.burn({...normal,ifrit:-1}).fire,y.fire);
  near(subject.burn({...normal,dot:20,remaining:1000}).total,1000+7195.5*1.2);
  for(const i of Array.from({length:11},(_,i)=>i)){
    const j=10-i;
    const v=subject.burn({...normal,ifrit:j,sealed:i,bank:1500});
    const a=world.levels.rows[4430].effect,b=world.levels.rows[4487].effect;
    near(v.soul,100*b[4][i]*(1+a[2][j]/100));
    near(v.base,(10000+1500*b[6][i]/100)*(1+b[5][i]/100));
    near(v.fire,v.base*b[2][i]/100);
    assert.equal(v.pillar,Math.round(v.base*(b[3][i]/100)));
  }
});
test('只併入有效的火柱冷卻範圍爆擊，過期、消耗、單體及未爆擊分開',()=>{
  const during=subject.burn({...normal,event:2,bank:4000,age:.2,ifrit:-1});
  assert.equal(during.total,null);assert.equal(during.nextBank,14000);
  const use=subject.burn({...normal,bank:during.nextBank,age:2});
  near(use.carry,7476);near(use.base,17476*1.159);assert.equal(use.nextBank,0);
  near(use.soul,4877.5);
  near(subject.burn({...normal,bank:4000,age:2.01}).added,7195.5);
  for(const event of [0,3])assert.equal(subject.burn({...normal,event,bank:1000}).nextBank,1000);
  assert.equal(subject.burn({...normal,event:2,bank:1000,age:2.01}).nextBank,10000);
  assert.equal(subject.burn({...normal,event:2,sealed:-1}).nextBank,0);
});
test('對人連動先減爆率再折半並保底，世界王不用連動和累積，連動上限 2000%',()=>{
  near(subject.burn({...normal,mode:1}).added,4500);
  const p=subject.burn({...normal,mode:1,rate:400,bank:20000});
  near(p.soul,2500*(1+2*.951)*.5);near(p.base,20680*(1+2*.159)*.5);
  assert.equal(subject.burn({...pair,event:2}).nextBank,0);
  near(subject.burn({...pair,bank:80000,rate:300}).total,4500);
  near(subject.burn({...normal,rate:0}).total,4500);
  for(const mode of [0,1])near(subject.burn({...normal,mode,rate:7000}).chance,20);
});
test('世界王焰王以原爆擊分別算兩筆燃燒，火柱直傷另計，單體與火柱冷卻不影響烈焰之魂',()=>{
  const y=subject.burn(pair);
  assert.equal(y.pillar,8000);
  assert.equal(y.soul,2500);
  assert.equal(y.fire,2000);
  assert.equal(y.added,4500);
  assert.equal(y.second,450);
  assert.equal(y.tick,225);
  for(const event of [0,2]){
    const single=subject.burn({...pair,event});
    assert.equal(single.added,2500);
    assert.equal(single.pillar,0);
    assert.equal(subject.burn({...pair,ifrit:-1,event}).total,null);
  }
  for(const input of [{event:3},{ifrit:-1,sealed:-1}]){
    const miss=subject.burn({...pair,...input,remaining:1000});
    assert.equal(miss.total,null);
    assert.equal(miss.added,0);
  }
});
test('伊夫單卡與封印單卡可獨立試算，續燒保留餘額且只對新增量加成',()=>{
  const single=subject.burn({...pair,sealed:-1,dot:20,remaining:720});
  assert.equal(single.added,1440);assert.equal(single.pillar,0);
  assert.equal(single.total,2160);assert.equal(single.tick,108);
  const sealed=subject.burn({...pair,ifrit:-1});
  assert.equal(sealed.pillar,6000);assert.equal(sealed.added,2000);
  const combo=subject.burn({...pair,dot:20,remaining:2700});
  assert.equal(combo.added,5400);assert.equal(combo.total,8100);
  assert.equal(combo.pillar,8000);
});
test('兩張伊夫分別選等級，焰王三個參數只取封印卡等',()=>{
  const {4430:base,4487:seal}=world.levels.rows;
  assert.deepEqual(data.flame,base.effect[1]);
  assert.deepEqual([data.pillar,data.ignite,data.pairPillar,data.pairFlame],seal.effect.slice(1,5));
  for(let i=0;i<11;i++){
    near(subject.burn({...pair,ifrit:i,sealed:-1}).added,100*base.effect[1][i]);
    const y=subject.burn({...pair,ifrit:10-i,sealed:i});
    near(y.soul,100*seal.effect[4][i]);near(y.fire,100*seal.effect[2][i]);
    assert.equal(y.pillar,Math.round(100*seal.effect[3][i]));
  }
  assert.equal(subject.burn({...pair,ifrit:10}).added,4500);
  near(subject.burn({...pair,sealed:10}).added,53730);
});
test('伊夫與封火只替換烈焰之魂基礎比例，保留先前餘額，範圍火柱與單次點燃分開比較',()=>{
  const floor=[5,5,6,7,7,8];
  for(let ifrit=5;ifrit<=10;ifrit++){
    const attack={...normal,ifrit,event:0};
    const single=subject.burn({...attack,sealed:-1});
    for(let sealed=5;sealed<=10;sealed++){
      const combo=subject.burn({...attack,sealed,remaining:2800});
      near(combo.soulLink,single.soulLink);
      near(combo.total,2800+combo.soul);
      assert.equal(combo.soul>=single.soul,sealed>=floor[ifrit-5]);
    }
  }
  const x=subject.burn({...normal,ifrit:7,sealed:5,remaining:2800});
  near(x.soul,21937.875);
  near(x.fire,3715.5);
  near(x.total,2800+x.soul+x.fire);
  assert.equal(x.pillar,14862);
  checkExamples({soloRate:61.2,sealRate:37.5,upRate:75,soloPlusTwo:35802.61,weakSoul:21937.88,
    upSoul:43875.75,soulLoss:38.73,weakFire:25653.38,weakTotal:40515.38,
    upFire:52737.75,upTotal:88185.75,weakThree:49609.5,soloThree:75966.34});
  assert.equal(myths.match(/不插封火時，燃燒 /g).length,6);
  assert.match(myths,/封火會蓋過伊夫嗎.*尚未跳完的傷害會併入新燃燒/s);
});
test('逐跳爆擊另行啟用，含角色爆率溢出及對人折半，期望按有效機率加權',()=>{
  const input={...pair,rate:110,mult:160};
  near(subject.burn(input).expected,4500);
  near(subject.burn({...input,burnCrit:1}).expected,9450);
  near(subject.burn({...input,burnCrit:1,mode:1}).critical,1.85);
  near(subject.burn({...input,burnCrit:1,rate:50}).expected,5850);
});
const demo={skillId:'jupitel_thunder',base:10000,crit:110,critical:160,repeat:110,pierce:80,
  castHaste:25,dex:100,kd:1,kp:1,kc:.4,cap:0,pvp:0,ov:1};
test('溢出試算使用職業技能同一組規則，四項倍率相加，對人只減半溢出',()=>{
  const {skills}=JSON.parse(read('skills.json'));
  assert.deepEqual(data.skills.map(s=>s.id),skills.filter(s=>s.model).map(s=>s.id));
  const y=subject.overflow(demo);
  near(y.a.critOver,.5);near(y.sum,.25);near(y.normal,22500);
  near(y.before,16000);near(y.critical,33500);
  const p=subject.overflow({...demo,pvp:1});
  near(p.normal,16250);near(p.critical,24750);
  const off=subject.overflow({...demo,ov:0});
  near(off.normal,10000);near(off.critical,21000);near(off.gain,31.25);
  const limit=subject.overflow({...demo,cap:10});
  assert.equal(limit.capped,true);near(limit.normal,15000);near(limit.critical,26000);
});
test('角色雙重、穿透門檻與詠唱分類分開檢查，禁止雙重或無詠唱的技能不套用',()=>{
  const odds=(id,x={})=>subject.overflow({...demo,skillId:id,...x}).a;
  near(odds('jupitel_thunder',{dex:99,crit:100,repeat:100,pierce:75}).critical,1.6);
  near(odds('firebolt').x,0);near(odds('firebolt').c,.25);
  near(odds('thunderstorm',{dex:149}).c,0);
  near(odds('thunderstorm',{dex:150}).c,.25);
  near(odds('thunderstorm',{dex:210,kc:.8}).extra,1.5);
  near(odds('retreat').d,0);near(odds('bash',{dex:150}).c,0);
});
test('齊爾普通擊殺只扣至每秒上限，菁英獨立退還，卡片計時完全不變',()=>{
  const x={hero:0,tier:0,restricted:0,minor:0,big:1,jobLeft:5,cardLeft:5};
  near(subject.kiel(x).job,3.58);
  near(subject.kiel({...x,minor:1,big:0}).refund,.0568);
  near(subject.kiel({...x,minor:9,big:1}).refund,1.704);
  near(subject.kiel({...x,big:10}).job,0);
  near(subject.kiel({...x,big:10}).card,5);
  near(subject.kiel({...x,hero:1}).job,2.1586);
  near(subject.kiel({...x,hero:1,restricted:1}).job,3.58);
  for(const hero of [0,1])for(let tier=0;tier<11;tier++){
    const {per,cap,elite}=subject.kiel({...x,hero,tier});
    const ref=world.levels.rows[hero?4973:4403].effect;
    const round=n=>Math.round(n*100)/100;
    near(round(per),ref[1][tier]);near(round(cap),hero?.5:ref[2][tier]);
    near(round(elite),ref[hero?2:3][tier]);
  }
});
test('讚頌兩線各 12 點，與火箭術依職業分開，燃燒歸入特殊效果',()=>{
  const source=JSON.parse(read('skills.json')).skills.find(s=>s.id==='adoramus');
  assert.deepEqual(data.adoramus,source);
  assert.equal(icons.skills.adoramus,'ab_adoramus');
  const tree=JSON.parse(read('talents.json')).arch_bishop[0];
  const both=['adoramus.a','adoramus.b'].map(path=>{
    const nodes=tree.nodes.filter(n=>n.path===path);
    assert.equal(nodes.length,5);
    return key=>nodes.reduce((sum,n)=>sum+n.max*(key?(n[key]??0):1),0);
  });
  const [left,right]=both;
  assert.equal(left(),12);assert.equal(right(),12);
  near(left('hits'),2);near(left('echo'),1);near(left('cd'),.18);
  near(right('dmg'),1.34);near(right('critical'),.3);near(right('cd'),.12);
  const section=myths.match(/<section data-myth="skill"[\s\S]*?<\/section>/)[0];
  const mage=myths.match(/<section data-myth="firebolt"[\s\S]*?<\/section>/)[0];
  for(const s of ['大主教','id="myth-adoramus"','左線領先 9.75%','右線領先 28.26%','右線領先 71.97%'])assert.ok(section.includes(s));
  assert.doesNotMatch(section,/火箭術|魔法師/);
  for(const s of ['魔法師','id="myth-firebolt"','409.63','3,277.01','1,966.21'])assert.ok(mage.includes(s));
  assert.doesNotMatch(mage,/讚頌|主教/);
  assert.match(myths,/<nav class="myth-subjects" aria-label="特殊效果">\s*<a href="\.\/myths.html#myths\/burn"/);
  assert.ok(read('skills.js').includes("guide.href='./myths.html#myths/firebolt'"));
});
test('左線零雙重與右線滿雙重都出兩輪，同一基準下全中段數、期望總傷及冷卻各自正確',()=>{
  const {left}=subject.adoramus({adRepeat:0}),{right}=subject.adoramus({adRepeat:100});
  assert.deepEqual([left.twice,right.twice,left.hits,right.hits],[1,1,12,8]);
  near(left.total,12864);near(right.total,23209.992);
  near(left.dps,1829.5466666666666);near(right.dps,3146.24336);
  const expected={leftCd:left.cd,rightCd:right.cd,leftCast:left.total,rightCast:right.total,
    leftDps:left.dps,rightDps:right.dps,splitLead:(right.dps/left.dps-1)*100};
  for(const [key,value] of Object.entries(expected)){
    const label=myths.split('data-example="'+key+'">')[1].split('</b>')[0];
    assert.equal(Number(label.replaceAll(',','')),Number(value.toFixed(2)));
  }
  assert.deepEqual([left,right].map(r=>subject.stomp({casts:0,prior:0,actual:r.hits}).carry),[4,0]);
});
function checkExamples(entries){
  for(const [key,expected] of Object.entries(entries)){
    const values=[...myths.matchAll(new RegExp('data-example="'+key+'">([^<]+)<','g'))];
    assert.ok(values.length,key);
    for(const [,value] of values)assert.equal(Number(value.replaceAll(',','')),expected,key);
  }
}
test('改⁵猛瑪搭配讚頌，保留跨次命中，180 秒分開比較直擊與踐踏',()=>{
  const tier=data.tiers.indexOf('改⁵');
  const left=subject.branchStomps(subject.adoramus({adRepeat:0}).left,tier);
  const right=subject.branchStomps(subject.adoramus({adRepeat:100}).right,tier);
  assert.deepEqual([left,right].map(x=>[x.first.triggers,x.first.carry,x.second.triggers,x.second.carry,x.ten.triggers]),
    [[1,4,2,0,15],[1,0,1,0,10]]);
  for(const line of [left,right]){
    near(line.dps,line.directDps+line.stompDps);
    near(line.stompDps*180,line.perStomp*line.events.stomps);
    assert.equal(line.events.hits,line.events.stomps*8);
  }
  assert.throws(()=>subject.branchStomps(subject.adoramus({adRepeat:50}).right,tier),/兩輪/);
  checkExamples({rainFirst:1,rainCarry:4,rainSecond:2,rainTen:15,radiantFirst:1,radiantSecond:1,radiantTen:10,
    rainCasts:26,rainHits:312,rainStomps:39,rainPerStomp:6048,rainDirect:1859,rainStompDps:1310,rainTotal:3169,
    radiantCasts:25,radiantHits:200,radiantStomps:25,radiantPerStomp:16112,radiantDirect:3224,radiantStompDps:2238,radiantTotal:5462,
    stompHp:42,stompLead:72.33});
  const section=myths.split('id="myth-ad-stomp"')[1].split('</article>')[0];
  assert.match(section,/雙重低.*讚頌之雨.*雙重已滿.*輝煌讚頌.*#myths\/mammoth/s);
});
test('法杖先中或讚頌先中不改技能爆擊抽樣，右線的踐踏 DPS 可能降低而合計提高',()=>{
  const {base,early,late,full}=subject.staffComparison(5);
  for(const {a,b} of [early,late]){
    for(const [x,control] of [[a,base.a],[b,base.b]]){
      near(x.directDps,control.directDps);
      assert.equal(x.events.staffHits,233);
      assert.equal(x.events.stomps,Math.floor((x.events.hits+x.events.staffHits)/8));
      near(x.staffDps,233*100/180);
      near(x.dps,x.directDps+x.stompDps+x.staffDps);
      assert.ok(x.perStomp<control.perStomp&&x.dps>control.dps);
    }
  }
  assert.ok(early.b.stompDps<base.b.stompDps&&base.b.stompDps<late.b.stompDps);
  assert.equal(full.b.events.staffHits,2*early.b.events.staffHits);
  assert.equal(full.b.events.staffRepeats,233);
  near(full.b.directDps,early.b.directDps);
  assert.ok(full.b.stompDps>base.b.stompDps&&full.b.dps>early.b.dps);
  checkExamples({staffHits:233,staffDps:129,
    staffFullHits:466,radiantFullStomps:83,radiantFullAvg:5083,radiantFullStompDps:2344,radiantFullTotal:5827,
    rainEarlyStomps:68,rainEarlyAvg:3535,rainEarlyStompDps:1335,rainEarlyTotal:3324,
    rainLateStomps:68,rainLateAvg:3829,rainLateStompDps:1447,rainLateTotal:3435,
    radiantEarlyStomps:54,radiantEarlyAvg:7356,radiantEarlyStompDps:2207,radiantEarlyTotal:5560,
    radiantLateStomps:54,radiantLateAvg:8287,radiantLateStompDps:2486,radiantLateTotal:5840});
  const section=myths.split('id="myth-staff"')[1].split('</article>')[0];
  assert.match(section,/不含盾孔強化.*每發實傷 100.*普通法杖.*合計 DPS.*#calculator/s);
});
test('改⁵猛瑪分支圖使用未取整踐踏及含法杖直擊的 DPS，與逐踩取整的反超門檻一致',()=>{
  const blocks=[...myths.matchAll(/<script type="application\/json" id="mammoth-curves">([^<]+)<\/script>/g)];
  assert.equal(blocks.length,1);
  const curves=JSON.parse(blocks[0][1]);
  assert.equal(curves.hp,data.cardHP[5]);
  assert.equal(curves.k,subject.factors[5][1]);
  assert.equal(curves.seconds,180);
  const scenarios=subject.staffComparison(5);
  assert.deepEqual(Object.keys(curves.scenes).sort(),Object.keys(scenarios).sort());
  const left=subject.adoramus({adRepeat:0}).left,right=subject.adoramus({adRepeat:100}).right;
  for(const [id,first] of [['base',0],['early',100],['late',500],['full',100]]){
    const {a,b,gain,rightGain,passStomp,passTotal}=scenarios[id];
    const scene=curves.scenes[id];
    for(const [point,x] of [[scene.left,a],[scene.right,b]]){
      near(point.stomp,x.stompDps);
      near(point.direct,x.directDps+x.staffDps);
      near(point.stomp+point.direct,x.dps);
      assert.equal(point.count,x.events.stomps);
      near(point.stomp*curves.seconds/point.count,x.perStomp);
    }
    const run=(hp,line=left)=>subject.bossDps(line,5,{hp,
      staff:first?{damage:100,interval:850/1.1,first,repeat:id==='full'&&line===right?1:0}:null});
    for(const [metric,hp] of [['dps',passTotal],['stompDps',passStomp]]){
      const chart=topic.mammothCurve(curves,{scene:id,metric:metric==='dps'?'total':'stomp',pin:true,left:hp,right:curves.hp});
      assert.equal(chart.pass,hp);
      near(chart.right,b[metric]);
      near(chart.b(hp-1),chart.right);
      near(chart.a(chart.tie),chart.right);
      assert.ok(chart.a(hp-1)<chart.right&&chart.left>chart.right,id+' '+metric);
      assert.ok(run(hp-1)[metric]<b[metric]);
      assert.ok(run(hp)[metric]>b[metric]);
    }
    assert.ok(passStomp<200&&passTotal>200);
    for(const metric of ['stomp','hit','total']){
      const same=topic.mammothCurve(curves,{scene:id,metric,pin:false,left:500,right:42});
      assert.ok(same.left<same.right);
      assert.ok(same.b(42)<same.right);
      const pinned=topic.mammothCurve(curves,{scene:id,metric,pin:true,left:200,right:54.6});
      near(pinned.b(200),same.b(54.6));
      near(pinned.a(200),same.a(200));
      if(metric==='hit'){
        near(pinned.a(42),a.perStomp);
        near(same.b(42),b.perStomp);
        const {pass}=topic.mammothCurve(curves,{scene:id,metric,pin:true,left:42,right:42});
        if(id==='full')assert.equal(pass,105);
        assert.ok(run(pass-1).perStomp<b.perStomp&&run(pass).perStomp>b.perStomp,id+' perStomp');
      }
    }
    assert.ok(run(300).dps<run(300,right).dps);
    for(const [x,change,line] of [[a,gain,left],[b,rightGain,right]]){
      near(change.stompPct,100*.09948/(1+.42*.9948));
      near(change.totalPct,change.stompPct*x.stompDps/x.dps);
      assert.ok(Math.abs(run(52,line).dps-change.dps)<.01);
    }
  }
  checkExamples({baseStompHp:143,baseTotalHp:292,earlyStompHp:136,earlyTotalHp:281,
    lateStompHp:145,lateTotalHp:279,fullStompHp:150,fullTotalHp:310,
    staffStompHpGain:7.02,staffLeftHpGain:2.82,staffRightHpGain:2.82,leftHpPerDps:3.55,rightHpPerDps:3.54});
  assert.match(myths,/最大 HP 總加成.*固定 HP 數值不影響踐踏.*盾孔強化.*54\.6%/s);
});
test('低傷命中降低平均但能多踩，首擊、觸發當下和下次平均均受順序影響',()=>{
  const sequence=hits=>subject.stompSequence(hits,data.tiers.indexOf('改⁵'));
  const main=Array(8).fill(10000);
  assert.deepEqual(sequence([0,-1,...main.slice(1)]).procs,[]);
  const solo=sequence(main);
  assert.deepEqual(solo.procs,[56415]);
  assert.deepEqual(sequence([...main,...main]).procs,[56415,56415]);
  assert.ok(sequence([...main.slice(1),20000]).damage>solo.damage);
  const hits=main.flatMap(hit=>[hit,1000,1000]);
  const mixed=sequence(hits);
  assert.deepEqual(mixed.procs,[49492,44191,38595]);
  assert.ok(mixed.procs.every(x=>x<solo.damage)&&mixed.damage>solo.damage);
  const field=sequence(main.flatMap(hit=>[1000,hit,1000]));
  assert.deepEqual(field.procs,[9824,11660,14416]);
  assert.equal(field.direct,mixed.direct);
  assert.ok(field.total<solo.total&&solo.total<mixed.total);
  checkExamples({soloStomp:56415,soloTotal:136415,mixedOne:49492,mixedTwo:44191,mixedThree:38595,
    mixedAverage:44093,mixedStomps:132278,mixedTotal:228278,
    fieldOne:9824,fieldTwo:11660,fieldThree:14416,fieldAverage:11967,fieldStomps:35900,fieldTotal:131900});
  const section=myths.split('id="myth-mixed-hits"')[1].split('</article>')[0];
  assert.match(section,/會計入.*光耀之堂.*天使之光.*光獵.*不計入.*燃燒.*神聖審判.*#myths\/skill/s);
});
test('雙子星從第十擊開始，冷卻中累積，區域直擊分目標，附加傷害不進命中事件',()=>{
  const twin=(events,flee=0)=>subject.gemini(events,{tier:5,flee});
  const hit=(ms,extra={})=>({ms,kind:'direct',hit:10000,...extra});
  const nine=Array.from({length:9},()=>hit(0));
  const extras=['stomp','pillar','burn','curse','copy','part','heal'].map(kind=>hit(0,{kind}));
  assert.equal(twin([...nine,...extras,hit(0,{hit:0})]).windows,0);
  const burst=[...nine,hit(0),hit(0),hit(0)];
  assert.equal(twin(burst).damage,10965);
  assert.equal(twin([...nine,hit(0,{lethal:true})]).damage,0);
  assert.equal(twin([...burst,hit(2999),hit(3000)]).copied,4);
  const repeat=twin([...burst,...Array(10).fill(hit(4900)),hit(5000)]);
  assert.equal(repeat.windows,2);
  assert.equal(repeat.copied,4);
  const dodge=twin([...nine,{ms:50,kind:'dodge'},hit(250),hit(5050)]);
  assert.equal(dodge.windows,2);
  assert.equal(dodge.copied,2);
  for(const [flee,copy] of [[0,3655],[25,4386],[50,5117],[65,5117]])assert.equal(twin([...nine,hit(0)],flee).damage,copy);
  assert.equal(subject.gemini([...nine,hit(0)],{tier:6,flee:50}).damage,6000);
});
test('改⁵雙子星單王比較以相同直擊傷害計入，燃燒、踐踏與引爆不重複複製',()=>{
  const scenario=subject.gemini(Array.from({length:600},(_,i)=>({ms:100*(i+1),kind:'direct',hit:10000})),{tier:5});
  assert.deepEqual([scenario.hits,scenario.copied,scenario.windows,scenario.damage],[600,360,12,1315800]);
  checkExamples({twinRate:36.55,twinLow:3655,twinMid:4386,twinHigh:5117,twinDirect:21.93,twinProcHeavy:4.39,
    twinFire:15.26,twinStomp:12.86,twinCurse:10.99,twinStomps:75,twinExplosions:120,twinCurseDamage:5968560,
    twinDamage:1315800,twinWindows:12,twinCount:360,twinBurst:3,twinBurstDamage:10965,twinField:6,twinFieldDamage:21930,
    twinOriginal:18,twinUpgrade:3.33,twinArmor:16.5,twinReduction:16.5});
  const section=myths.split('data-myth="gemini"')[1].split('</section>')[0];
  assert.match(section,/空孔.*不複製.*伊夫.*猛瑪.*法老.*第 16 跳.*閃避加成/s);
  for(const id of [4354,4148])assert.match(ui.mythLink(id),/myths\.html#myths\/gemini/);
});
test('猛瑪分支圖只放在猛瑪主題，二十二個主題的範例、結果與推薦維持純閱讀',()=>{
  const sections=[...myths.matchAll(/<section data-myth="(\w+)"[\s\S]*?<\/section>/g)];
  assert.equal(sections.length,22);
  assert.equal(myths.match(/id="myth-branch-chart"/g)?.length,1);
  for(const [body,topic] of sections){
    assert.equal(body.includes('id="myth-branch-chart"'),topic==='mammoth');
    if(topic==='frontier'){
      assert.match(body,/入場、輪替與回收員卡池.*世界王輪替.*回收員卡池/s);
      for(const path of ['stages?chapter=6','cards?chapter=6','cards/300251','monsters/wb_lost_dragon'])assert.ok(body.includes('./atlas.html#'+path));
      assert.doesNotMatch(body,/href="#/);
      continue;
    }
    if(topic==='mammoth'){
      const staticBody=body.replace(/<div id="myth-branch-chart"[\s\S]*?<!-- \/myth-branch-chart -->/,'');
      assert.doesNotMatch(staticBody,/<(?:input|button|select|form|textarea)\b/);
    }
    const cases=[...body.matchAll(/<article [\s\S]*?<\/article>/g)];
    assert.equal(cases.length,({blood:4,aberrant:3,burn:6,skill:3,mammoth:6,gemini:3,forge:4,gear:4})[topic]??2,topic);
    for(const [item] of cases){
      assert.deepEqual([...item.matchAll(/<h4>([^<]+)<\/h4>/g)].map(m=>m[1]),['範例','結果','推薦']);
      assert.doesNotMatch(item,/<(?:input|button|select|form|textarea|details)\b/);
      assert.doesNotMatch(item.replace(/<[^>]+>/g,''),/公式|計算|試算|[＝=×÷＋]/);
    }
  }
  assert.doesNotMatch(myths,/id="myth-data"|<script [^>]*src="\.\/skill-model/);
  for(const s of ['12,814.88','14,862','69,523','33,500','8.27','data-example="hero">7</b>'])assert.ok(myths.includes(s),s);
});
test('指定魔法與隨武器攻擊區分鍛造上限、轉換器擇優和排除模式',()=>{
  assert.match(myths,/data-example="forgeSpell">17,500</);
  assert.match(myths,/data-example="forgeRaid">10,000</);
  assert.match(myths,/data-example="forgeChoose">30,000</);
  assert.match(myths,/硬石猛瑪是盾牌卡.*空副手、雙刀、雙手武器/);
  assert.match(myths,/四加二為傷害 \+9%.*對王及菁英 \+14%.*最大 HP \+10%/);
  assert.match(myths,/世界王每秒傷害上限暫時放寬，實際上限待確認/);
});
test('讚頌預設值及翻轉點，右線只有首擊不吃烙印，左線保證雙重不再疊加',()=>{
  const {left,right,winner,cross}=subject.adoramus();
  assert.equal(winner,'left');
  near(left.hits,12);near(left.cd,9/1.28);near(left.first,6*1000*1.072);near(left.total,12864);
  near(right.hits,4.3);near(right.cd,9/1.22);
  near(right.first,1000*2.34*1.096*(1+3*1.15));near(right.second,1000*2.34*1.096*4*1.15);
  near(right.total,right.first+.075*right.second);
  near(left.dps,1829.5466666667);near(right.dps,1666.987504);near(cross,17.66505865816);
  const tied=subject.adoramus({adRepeat:cross});
  assert.equal(tied.winner,'tie');
  const full=subject.adoramus({adRepeat:100});
  assert.equal(full.winner,'right');near(full.lead,71.9684672341);
  near(full.right.hits,8);near(full.left.hits,12);
  near(subject.adoramus({adRepeat:0}).right.hits,4);
  const noMark=subject.adoramus({adMark:0});
  near(noMark.right.first,noMark.right.second);near(noMark.cross,31.56481745688);
  near(subject.adoramus({adMark:2}).right.first,right.second);
  assert.ok(subject.adoramus({adBonus:300}).cross>100);
  assert.ok(subject.adoramus({adCrit:100,adCritical:100,adMark:2}).cross<0);
});
test('讚頌額外段數兩輪共用，技能專屬雙重不算溢出，改基準不改交叉點',()=>{
  const x={adRepeat:150,adBase:250,adOv:1,adK:.5,adCap:20,adHits:2};
  const {left,right,cross}=subject.adoramus(x);
  for(const side of [left,right]){
    near(side.twice,1);near(side.extra,1);
  }
  near(left.hits,16);near(right.hits,12);
  near(left.total,250*16*(1.072+1));near(right.total,250*2.34*(1.096+1)*(1+11*1.15));
  near(subject.adoramus({...x,adBase:500}).cross,cross);
  near(subject.adoramus({...x,adRepeat:100}).left.extra,0);
  near(subject.adoramus({...x,adOv:0}).right.extra,0);
  near(subject.adoramus({...x,adCap:0}).left.extra,1.25);
});
test('讚頌每道逐目標計數，可跨輪與先前累計，觸發後保留餘數',()=>{
  const count=(bursts,casts,targets,prior=0)=>subject.stomp({bursts,casts,targets,prior});
  assert.equal(model.hits.adoramus,4);
  assert.equal(count(4,1,1).triggers,0);
  assert.deepEqual(count(4,2,1),{hits:8,triggers:1,carry:0,next:8});
  assert.deepEqual(count(4,1,2),count(8,1,1));
  assert.deepEqual(subject.stomp({casts:0,prior:0,actual:2+1+3+2}),count(8,1,1));
  assert.deepEqual(count(6,2,1),{hits:12,triggers:1,carry:4,next:4});
  assert.deepEqual(count(6,2,1,4),{hits:12,triggers:2,carry:0,next:8});
  assert.equal(count(4,2,0,7).triggers,0);
  assert.equal(count(4,2,2).triggers,2);
});
test('一轉火箭術每發計算一次基值，同一目標發數與暴擊分開處理',()=>{
  const base={matk:0,bonus:0,global:0,shots:5,crit:160,element:1.75};
  const result=subject.skill(base);
  near(result.hit,103.71375);
  near(result.critical,165.942);
  near(result.all,518.56875);
  near(result.allCritical,829.71);
  const full=subject.skill({...base,matk:150,bonus:20,global:10,element:1});
  near(full.power,model.attackPower(150,1));
  near(full.hit,59.265*(1+.045*(150/15.46)**2)*1.32);
  near(full.critical,full.hit*1.6);
});
test('猛瑪第八擊先更新平均，加成本卡 HP 只計一次，減半先於取整',()=>{
  const base={avg:10000,last:20000,hp:28,tier:0};
  const card=subject.mammoth(base);
  assert.equal(card.card,12);
  assert.equal(card.average,10300);
  near(card.hpFactor,1.3266);
  assert.equal(card.normal,44627);
  assert.equal(card.reduced,22313);
  assert.equal(subject.mammoth({...base,last:10000}).normal,43327);
  assert.equal(subject.mammoth({...base,tier:10}).normal,9685983);
});
test('猛瑪 11 個等級使用精確係數，排除副本欄，與卡片圖鑑顯示值逐級相符',()=>{
  const row=world.levels.rows[4462];
  assert.deepEqual(data.cardHP,row.stats[2]);
  assert.equal(data.tiers.length,11);
  assert.equal(data.tiers[6],'改⁵+1');
  assert.equal(subject.factors.length,data.tiers.length);
  subject.factors.forEach(([multiple,scaling],i)=>{
    near(Math.round(multiple*100)/100,row.effect[1][i]);
    near(Math.round(scaling*100)/100,row.effect[2][i]);
  });
});
test('關聯卡片、技能與套裝可交叉查詢，無關的卡片不顯示連結',()=>{
  assert.match(ui.mythLink(4462),/myths\.html#myths\/mammoth/);
  for(const id of [4276,4430,4487])assert.match(ui.mythLink(id),/myths\.html#myths\/burn/);
  for(const id of [4403,4973,4354,4672,4690,4980])assert.match(ui.mythLink(id),/myths\.html#myths\/kiel/);
  assert.equal(ui.mythLink(4001),'');
  assert.ok(read('skills.js').includes('./myths.html#myths/skill'));
  for(const s of world.sets.filter(s=>s.cards.includes(4462)))assert.ok(myths.includes('./sets.html#sets/'+s.id));
  assert.ok(read('skills.js').includes('./myths.html#myths/mammoth'));
  assert.ok(read('skills.js').includes('./myths.html#myths/overflow'));
  assert.ok(myths.includes('./skills.html#skill-adoramus'));
  for(const id of ['S2','pair-4487'])assert.ok(myths.includes('./sets.html#sets/'+id));
  assert.match(myths,/伊夫卡面寫 3 秒.*10 秒.*待確認/);
});

import plannerForMyths from '../site/talents.js';
test('十字斬首者的伏擊區分群怪、單王及同名卡片，兩套三轉各 70 點合法',()=>{
 const page=myths.split('data-myth="ambush"')[1].split('</section>')[0];
 assert.match(page,/V0\.36\.0 · 條件式推估/);
 assert.ok(read('myths.js').includes('icons/'+icons.skills.cross_ripper_slasher+'.png'));
 assert.ok(read('skills.js').includes('./myths.html#myths/ambush'));
 assert.match(page,/局內只選一次.*天賦樹只點 1 點/s);
 assert.match(page,/2 公尺.*共 4 下.*0\.12 秒.*100%.*30%.*不會再觸發伏擊/s);
 assert.match(page,/伏擊可追加的命中.*0 下.*5 層.*60%.*大撕裂.*110%/s);
 assert.match(page,/394 倍.*超過剩餘 HP.*待確認.*#cards\/4678/s);
 const tree=JSON.parse(read('talents.json')),db=JSON.parse(read('skills.json'));
 const p=plannerForMyths(tree,db.jobs,db.version);
 const thief=Object.fromEntries(tree.thief[2].nodes.filter(n=>n.row<5||n.id==='ambush').map(n=>[p.key(2,n),n.max]));
 assert.equal(p.rules.validate('thief',thief),'');
 assert.match(p.rules.validate('thief',{...thief,'2:instinct':0}),/本能|前置/);
 for(const path of ['a','b']){
   const plan=p.empty('guillotine_cross');
   for(const n of tree.guillotine_cross[0].nodes){
     if(!n.path||n.path==='rolling_cutter.a'||n.path==='cross_ripper_slasher.'+path)
       plan.points[p.key(0,n)]=n.id==='p6'?4:n.max;
   }
   assert.equal(p.rules.total(plan.points),70);
   assert.equal(p.rules.validate(plan.job,plan.points),'');
   assert.equal(plan.points['0:s2'+path+'f'],1);
   const roll=db.skills.find(s=>s.id==='rolling_cutter');
   const t=p.effects(new Map([[plan.job,plan]]),plan.job,roll);
   assert.equal(t.echo,1);assert.equal(t.hits,2);
   assert.equal(p.hitPaths(roll,model,db).rows[0].raidTotal,26);
 }
});
test('卡浩流派明確區分三種狂暴木乃伊，只有瘋●版召喚扣血',()=>{
  const part=myths.split('data-myth="blood"')[1].split('</section>')[0];
  const ids=[4705,4706,4685,4699];
  assert.match(part,/卡浩流派 · 血流增傷與僕從輸出/);
  assert.deepEqual([...part.split('class="blood-note"')[0].matchAll(/data-portrait="(\d+)"/g)].map(m=>+m[1]),ids.slice(0,3));
  assert.match(part,/選配 · 多一個頭飾孔.*data-portrait="4699"/s);
  assert.match(part,/這筆扣血不計入血流/);
  assert.match(part,/瘋●狂暴木乃伊 #4685.*亡者軍團.*狂暴木乃伊 #4248（一般版）.*英雄・狂暴木乃伊 #4661.*都不會召喚或扣血/);
  for(const id of ids){
    const card=world.cards.find(c=>c.id===id);
    assert.ok(part.includes('href="./atlas.html#cards/'+id+'?lap=6"'));
    assert.ok(part.includes('data-portrait="'+id+'"'));
    assert.ok(part.includes(card.name.replace(/卡片$/,'')));
    assert.ok(ui.mythLink(id).includes('#myths/blood'));
  }
  const effect=id=>world.card035[id].values[5];
  const loss=1-(1-effect(4706).cost)**5;
  const flow=loss*100*effect(4705).per;
  for(const n of [effect(4706).cost*100*effect(4705).per,flow,1-(1-effect(4699).chance)**6]){
    assert.ok(part.includes((100*n).toFixed(2)+'%'));
  }
  assert.match(part,/召出一隻僕從會扣目前 HP 的 2%，最低保留 1 HP/);
  assert.doesNotMatch(part,/cards\/4700/);
  assert.match(part,/召喚扣 200 HP.*血流 \+0%/);
  assert.match(part,/五次合計約扣 961 HP/);
  assert.ok(!world.sets.some(set=>set.cards.filter(id=>ids.includes(id)).length>=2));
  for(const id of ['S3','S8'])assert.ok(world.sets.find(set=>set.id===id).cards.includes(4685)&&part.includes('sets.html#sets/'+id));
});

test('猛瑪流派依改⁵卡面累加最大 HP，踐踏不重複套用鐵血',()=>{
  const part=myths.split('data-myth="iron"')[1].split('</section>')[0];
  assert.match(part,/猛瑪流派 · 冰原踐踏與鐵血增傷/);
  assert.match(part,/data-portrait="4462".*盾 · 核心.*data-portrait="4700".*盔甲 · 增傷/s);
  const {per,step}=world.card035[4700].values[5];
  const [power,slope]=battle.effects(data,model).factors[5];
  const cards=[4700,4462,300272,27025,300019];
  const slots=new Set();
  for(const id of cards){
    const card=world.cards.find(c=>c.id===id);
    slots.add(card.slot);
    assert.ok(part.includes('href="./atlas.html#cards/'+id+'?lap=6"')&&part.includes(card.name.replace(/卡片$/,'')));
    assert.ok(ui.mythLink(id).includes('#myths/iron'));
  }
  assert.equal(slots.size,cards.length);
  assert.ok(ui.mythLink(4462).includes('#myths/mammoth'));
  assert.match(part,/固定最大 HP \+253 不增加鐵血層數/);
  const rows=[...part.matchAll(/<tr><th scope="row">.*?<\/th><td>\+([\d.]+)%<\/td><td>\+([\d.]+)%<\/td><td>([\d,]+)<\/td>/g)];
  assert.equal(rows.length,4);
  let hp=0;
  for(const [i,id] of cards.slice(1).entries()){
    const stats=world.levels.rows[id].stats;
    hp+=stats[stats[0].split('#').findIndex(s=>s.endsWith('最大 HP +'))+1][5];
    near(Number(rows[i][1]),hp);
    near(Number(rows[i][2]),100*Math.floor(hp/100/step+1e-9)*per);
    assert.equal(rows[i][3],Math.round(10000*power*(1+slope*hp/100)).toLocaleString('en-US'));
  }
});
