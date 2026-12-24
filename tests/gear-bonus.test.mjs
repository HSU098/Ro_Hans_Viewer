import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import HansGear from '../site/gear-bonus.js';
import equipmentModel from '../site/equipment-model.js';

const load=file=>JSON.parse(readFileSync(new URL('../site/'+file,import.meta.url),'utf8'));
const data=load('equipment.json'),jobs=load('skills.json').jobs;
const g=HansGear.create(data),item=id=>data.items.find(i=>i.id===id);
const equip=(ids,tier=1,job)=>g.compute(ids.map(id=>({id,tier})),job);
const picks=(slot,job,input)=>g.options(slot,job,input).map(i=>i.id);

test('十個欄位可涵蓋全部裝備，40 個職業皆可取得對應清單',()=>{
  assert.equal(g.slots.length,10);
  assert.equal(new Set(g.slots.flatMap(s=>picks(s))).size,918);
  assert.equal(data.items.filter(g.isTwoHanded).length,239);
  const jobsByItem=new Set();
  for(const job of jobs){
    const ids=new Set(g.slots.flatMap(s=>picks(s,job.id)));
    assert.ok(picks('武器',job.id).length);
    for(const id of ids)jobsByItem.add(id);
  }
  assert.equal(jobsByItem.size,918);
  const sets=new Set();
  for(const i of data.items){
    const r=equip([i.id],i.hellSet?10:12);
    assert.equal(r.entries[0].reason,'',i.name);
    if(i.slot==='武器'&&!i.starter)assert.ok(r.stats.atk>0,i.name);
    if(i.element)assert.ok(i.defaultElement||r.element!=='neutral',i.name);
    for(const s of r.sets)sets.add(s.id);
  }
  assert.equal(sets.size,27);
});

test('地獄 V 三套 T10 的各階加成逐階累計，僅計入首領掉落或兌換的不同部件',()=>{
  const sets=data.frontier.hellSets;
  assert.deepEqual(sets.map(s=>s.name),['赤焰煉獄','墮天深淵','黑龍冥騎']);
  const expected=[
    {hpPct:6,reduction:3,general:18,elite:30,str:5,dex:5,vit:4},
    {hpPct:6,reduction:3,general:18,elite:30,int:5,vit:5,dex:4},
    {hpPct:10,reduction:5,general:18,elite:30,str:3,vit:3}
  ];
  for(const [i,s] of sets.entries()){
    const rows=s.pieces.map((id,index)=>({id,hellSource:index%2?'exchange':'drop'}));
    for(const n of [1,2,3,4,5,6]){
      const worn=g.compute(rows.slice(0,n),'arch_bishop');
      assert.equal(worn.entries.every(e=>e.tier===10&&!e.reason),true);
      const [set]=worn.sets;
      assert.equal(set.hell,true);
      assert.equal(set.count,n);
      assert.equal(set.tiers.filter(t=>t.active).length,Math.floor(n/2));
      assert.equal(set.stats.elite||0,n===6?30:n>=4?14:0);
      if(n===6)assert.deepEqual(set.stats,expected[i]);
    }
    const changed=rows.slice();
    changed[1]={...changed[1],hellSource:'other'};
    assert.equal(g.compute(changed).sets[0].count,5);
    for(const bad of [{tier:12},{tier:9},{lap:1},{hellSource:'forged'}]){
      assert.ok(g.compute([{...rows[0],...bad}]).entries[0].reason);
    }
    const twice=g.compute([rows[4],rows[4]]);
    assert.equal(twice.sets[0].count,1);
    assert.deepEqual(twice.sets[0].stats,{});
  }
});

test('地獄套裝 4+2 及 2+2+2 先合計封頂再折半，六圍保留',()=>{
  const [red,blue,black]=data.frontier.hellSets.map(s=>s.pieces);
  const combo=[...red.slice(0,4),...black.slice(4)];
  const expected={hpPct:10,reduction:5,general:9,elite:14,str:5,dex:5,vit:4};
  assert.deepEqual(HansGear.hellBonus(data.frontier,combo).stats,expected);
  for(const mode of ['worldBoss','battlefield','guildWar','pvp']){
    const {stats}=HansGear.hellBonus(data.frontier,combo,{mode});
    assert.deepEqual(stats,{...expected,hpPct:5,reduction:2.5,general:4.5,elite:7});
    const limited=g.compute(combo.map(id=>({id})),'royal_guard',{mode});
    for(const [k,v] of Object.entries(stats))assert.equal(limited.stats[k],v);
  }
  const combo222=[...red.slice(0,2),...blue.slice(2,4),...black.slice(4)];
  for(const mode of ['normal','worldBoss']){
    const worn=g.compute(combo222.map(id=>({id})),'warlock',{mode});
    const rate=mode==='normal'?1:.5;
    assert.equal(worn.stats.hpPct,10*rate);
    assert.equal(worn.stats.reduction,5*rate);
    assert.equal(worn.stats.general,undefined);
    assert.equal(worn.sets.length,3);
    assert.match(worn.notes[0],/封頂/);
  }
});

test('選擇裝備遵守轉職路線、限定職業及特殊武器規則',()=>{
  const can=(id,job)=>picks(item(id).slot,job).includes(id);
  assert.ok(can(1104,'rune_knight'));
  assert.ok(can(1104,'super_novice'));
  assert.equal(can(1104,'warlock'),false);
  assert.ok(can(1602,'soul_reaper'));
  assert.ok(can(1550,'arch_bishop'));
  assert.ok(can(1472,'warlock'));
  assert.equal(can(1472,'arch_bishop'),false);
  assert.equal(can(1167,'super_novice'),false);
  assert.ok(can(1701,'shadow_chaser'));
  assert.equal(can(1701,'guillotine_cross'),false);
  assert.equal(can(2277,'ranger'),false);
  assert.ok(can(2277,'arch_bishop'));
  assert.ok(can(1801,'star_emperor'));
  assert.equal(can(1801,'sura'),false);
  assert.equal(g.weaponType(item(1250)),'短劍');
  assert.equal(g.isTwoHanded(item(1252)),true);
  assert.equal(g.isTwoHanded(item(1472)),false);
  assert.equal(g.canRefine(item(2678)),false);
  assert.equal(g.canRefine(item(1101)),false);
  assert.equal(g.canRefine(item(1104)),true);
});

test('主手決定屬性，雙手武器佔用副手，刺客可選兩把武器',()=>{
  assert.ok(picks('盾牌','guillotine_cross').includes(1104));
  assert.ok(!picks('盾牌','shadow_chaser').includes(1104));
  assert.deepEqual(picks('盾牌','rune_knight',[{id:1167}]),[]);
  const dual=g.compute([{id:1104},{id:1228,slot:'盾牌'}],'guillotine_cross');
  assert.equal(dual.stats.atk,32+25);
  assert.equal(dual.stats.general,10);
  assert.equal(dual.stats.undead,8);
  assert.equal(dual.entries[1].reason,'');
  const main=equip([2116,1167],1,'rune_knight');
  assert.equal(main.element,'wind');
  assert.match(main.entries[0].reason,/雙手武器/);
  assert.deepEqual(main.stats,{atk:43});
  assert.equal(main.sets.length,0);
});

test('實戰攻擊按武器類型、品質、階級、精煉與升星計算，範圍不等同增傷',()=>{
  const calc=row=>g.compute([row]).stats;
  assert.deepEqual(calc({id:1101}),{});
  assert.equal(item(1104).base.atk,39);
  assert.deepEqual(calc({id:1104}),{atk:32});
  assert.deepEqual(calc({id:1104,tier:10,quality:4,star:10,refine:10}),{atk:251});
  assert.deepEqual(calc({id:1111,tier:4,quality:3,star:4,refine:6}),{atk:76,str:6});
  assert.deepEqual(calc({id:1138,tier:2,refine:4}),{atk:41,general:17.4,undead:11.6});
  assert.deepEqual(calc({id:1602}),{atk:12,matk:31,castHaste:1});
  assert.deepEqual(calc({id:13011}),{atk:25,matk:25,int:1});
  assert.deepEqual(calc({id:1550}),{atk:12,matk:30,general:6,haste:4});
  assert.deepEqual(calc({id:1413}),{atk:36});
  assert.deepEqual(calc({id:1413,tier:3}),{atk:40});
  assert.deepEqual(calc({id:2678,refine:4}),{general:8});
  assert.deepEqual(calc({id:1734}),{atk:36,crit:1});
});

test('品質預設插槽與手動總孔數分開保存',()=>{
  for(let quality=0;quality<5;quality++){
    const {entries}=g.compute([{id:1104,quality,holes:4},{id:2116,quality},{id:2301,quality,holes:1.5}]);
    assert.equal(entries[0].sockets,quality);
    assert.equal(entries[1].sockets,[0,0,1,1,2][quality]);
    assert.equal(entries[2].sockets,0);
    assert.equal(entries[0].holes,4);
    assert.ok(!('holes' in entries[1]));
    assert.ok(!('holes' in entries[2]));
  }
});

test('無際周目預設不啟用，手動參考倍率只適用對應階級',()=>{
  const r=(tier,lap)=>g.compute([{id:1104,tier,lap}]);
  assert.equal(r(9).stats.atk,69);
  assert.equal(r(9,1).stats.atk,79);
  assert.equal(r(9,6).stats.atk,137);
  assert.match(r(9,6).notes[0],/待確認/);
  assert.equal(r(8,6).stats.atk,r(8).stats.atk);
  assert.equal(r(11,6).stats.atk,r(11).stats.atk);
});

test('經典套裝按階級累計，單件數值與整套加成不重複',()=>{
  const angel=equip([2355,2420,2116,5125]);
  assert.deepEqual(angel.stats,{luk:3,general:5});
  assert.deepEqual(angel.entries.map(r=>r.stats),[{},{},{},{}]);
  const hunter=[2258,2317,2426];
  assert.equal(equip(hunter,7).sets[0].count,0);
  assert.deepEqual(equip(hunter,8).sets[0].stats,{str:4,vit:4,general:10,elite:6});
  const sand=[5166,2388,2577,2459,2675];
  assert.equal(equip(sand,10).sets[0].count,0);
  assert.equal(equip(sand,12).sets[0].count,0);
  assert.deepEqual(equip(sand,11).sets[0].stats,{crit:5,critical:15,general:22,elite:16});
  assert.deepEqual(equip([2648,2648]).sets[0].count,1);
});

test('無際套裝只計無際版，替代裝備只佔一件，臨時觸發不當常駐增傷',()=>{
  const sea=[15051,2590,2491,2910,2907,5263];
  assert.equal(equip(sea,11).sets[0].count,0);
  const r=equip(sea,12);
  assert.equal(r.sets[0].count,5);
  assert.deepEqual(r.sets[0].stats,{critical:12,general:24,elite:33});
  assert.equal(r.stats.str,12);
  assert.equal(r.stats.general,24);
  const marsh=equip([15390,20945,22206,18941],12);
  assert.deepEqual(marsh.sets[0].stats,{general:16,elite:32,crit:3});
  const time=equip([15383,20939,22204,32221],12).sets[0];
  assert.equal(time.stats.repeat,8);
  assert.equal(time.stats.int,4);
  assert.equal(time.stats.dex,4);
  assert.ok(Math.abs(1/(1+time.stats.haste/100)-.95)<1e-10);
});

test('職業、欄位、代碼或強化數值無效時排除該件且不修改輸入',()=>{
  const rows=[{id:1602},{id:1104,tier:13},{id:1104,quality:6},{id:1104,refine:-1},
    {id:1104,star:1.5},{id:1104,slot:'飾品1'},{id:999999},{id:1104},{id:1111}];
  const before=structuredClone(rows);
  const {stats,entries}=g.compute(rows,'swordsman');
  assert.deepEqual(rows,before);
  assert.deepEqual(stats,{atk:32});
  assert.equal(entries.filter(e=>!e.reason).length,1);
  assert.equal(entries.at(-1).reason,'此部位已有裝備');
  assert.deepEqual(g.compute(),{stats:{},sets:[],entries:[],notes:[],hands:null,element:''});
});

test('裝備圖鑑與試算的四種模式及六個取得周目採用相同的參考倍率',()=>{
  assert.deepEqual(HansGear.modes.map(m=>m.id),['normal','battlefield','worldBoss','pvp']);
  for(const {id:mode,name,limited} of HansGear.modes){
    const guide=equipmentModel.equipmentMode(data.frontier,mode);
    assert.equal(guide.name,name);
    assert.equal(guide.limited,limited);
    assert.equal(guide.factors.length,6);
    for(const [i,rate] of guide.factors.entries()){
      const result=g.compute([{id:1104,tier:9,lap:i+1}],'swordsman',{mode});
      assert.ok(result.notes.some(n=>n.includes('無際第 '+(i+1)+' 周目參考 ×'+rate+'。')||n.includes('無際第 '+(i+1)+' 周目參考 ×'+rate+'（')),mode+' '+(i+1));
    }
  }
});
