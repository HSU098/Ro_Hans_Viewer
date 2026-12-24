import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import forge from '../site/forge.js';
import combat from '../site/skill-model.js';

const read=name=>readFileSync(new URL('../site/'+name,import.meta.url),'utf8');
const html=read('equipment.html');
const block=id=>JSON.parse(html.match(new RegExp('id="'+id+'">([^<]*)</script>'))[1]);
const data={...block('equipment-data'),elements:block('forge-data')};
const sim=forge.create(data);
const item=id=>data.items.find(x=>x.id===id);
const blade=item(1104);
const water={forge:'water',forgeLevel:10};
const target={defense:'fire',level:3};

test('副本整件倍率和額外詞綴分開，主屬性與防禦都套用難度，地獄 V 未填時按基礎值比較',()=>{
  const book=item(2109),base={tier:8,refine:8,star:10,quality:4};
  assert.deepEqual(data.raidTiers[2109],[8,9,10]);
  const result=difficulty=>sim.compare(book,base,{...base,tier:10,difficulty});
  const stats=d=>result(d).rows.map(r=>[r.before,r.after,r.delta]);
  assert.deepEqual(stats('normal'),[[19,26,7],[57.1,78.5,21.4],[2,2,0]]);
  assert.deepEqual(stats('hell4'),[[19,30,11],[57.1,88.7,31.6],[2,2,0]]);
  assert.deepEqual(stats('hell5'),stats('normal'));
  for(const row of [{tier:7},{tier:10,lap:1},{tier:12}])
    assert.match(sim.evaluate(book,{...row,difficulty:'hell4'},{}).reason,/副本難度/);
});

test('所有擲骰裝備的每個合法階級都能比較七種難度，與職業技能共用副本來源',()=>{
  const skills=JSON.parse(read('skills.html').split('id="encounter-data">')[1].split('</script>')[0]);
  assert.deepEqual(data.raidTiers,skills.gear.raidTiers);
  assert.equal(data.raidLevels.length,7);
  for(const x of data.items)for(const tier of data.raidTiers[x.id]||[]){
    for(const d of data.raidLevels){
      const state={tier,difficulty:d.id,quality:4,star:10,refine:8};
      const a=sim.evaluate(x,state,{});
      assert.equal(a.raid?.id,d.id);
      assert.doesNotMatch(a.reason,/副本難度/);
      if(!a.reason&&x.slot==='武器'&&d.gear!=null){
        const b=sim.gear.compute([{...state,id:x.id}]).entries[0];
        assert.equal(a.stats.atk,b.stats.atk);
        assert.equal(a.stats.matk,b.stats.matk);
      }
    }
  }
});

test('裝備頁共用職業技能相剋表，全部裝備均可比較，限制新手裝備與非武器',()=>{
  assert.equal(data.items.length,918);
  assert.deepEqual(data.elements.chart,JSON.parse(read('skills.json')).elements.chart);
  for(const x of data.items){
    const {before,after,rows}=sim.compare(x,{},water,target);
    assert.equal(after.reason,'',x.id+' '+x.name);
    assert.ok(rows.every(row=>Number.isFinite(row.before)&&Number.isFinite(row.delta)&&Number.isFinite(row.after)));
    assert.deepEqual(after.stats,before.stats);
    if(x.starter||x.slot!=='武器')assert.equal(after.hit,null);
    else assert.equal(after.hit?.multiplier,3,x.id+' '+x.name);
  }
});
test('18 件地獄套裝預設 T10，不接受 T11 或無際周目',()=>{
  const items=data.items.filter(x=>x.hellSet);
  assert.equal(items.length,18);
  for(const x of items){
    const {before,after}=sim.compare(x,{},{tier:10});
    assert.equal(before.reason,'');
    assert.deepEqual(before.stats,after.stats);
    assert.match(sim.compare(x,{},{tier:11}).after.reason,/地獄套裝限 T10/);
    assert.match(sim.compare(x,{},{tier:10,lap:6}).after.reason,/不套用無際周目/);
  }
});
test('盔甲合併防禦與 HP，不將防禦、固定護甲或 HP 百分比混同',()=>{
  const armor=sim.compare(item(2311),{tier:1},{tier:10,refine:10});
  assert.equal(armor.before.stats.def,4);
  assert.equal(armor.after.stats.def,68);
  assert.equal(armor.before.stats.hp,60);
  assert.equal(armor.after.stats.hp,102);
  assert.equal(armor.rows.find(x=>x.key==='dr').unit,'%');
  assert.equal(armor.rows.find(x=>x.key==='hp').unit,'');
  const special=sim.compare(item(22847));
  assert.equal(special.rows.find(x=>x.key==='armor').unit,'');
  assert.equal(special.rows.find(x=>x.key==='hpPct').unit,'%');
});
test('強化與卡槽只作用一次，戰鬥攻擊不重複疊加圖鑑 ATK',()=>{
  const b={tier:8,quality:4,star:7,refine:5};
  const view=sim.compare(blade,{},b);
  assert.equal(view.before.stats.atk,32);
  assert.equal(view.after.stats.atk,Math.round(32*1.1**7*1.2*1.05**7*1.22));
  assert.equal(view.rows.find(r=>r.key==='sockets').delta,4);
  assert.equal(view.rows.find(r=>r.key==='atk').delta,view.after.stats.atk-32);
  assert.ok(sim.compare(blade,{}, {tier:13}).after.reason);
});
test('先比相剋，再加鍛造，套倍率上限，與職業技能一致',()=>{
  const {before,after,gain}=sim.compare(blade,{},water,target);
  assert.equal(before.hit.attack,'neutral');
  assert.equal(after.hit.chart,2);assert.equal(after.hit.multiplier,3);
  assert.equal(gain,200);
  for(const defense of Object.keys(sim.names))for(const level of [1,2,3,4]){
    for(const converter of ['','neutral','water','fire']){
      const settings={defense,level,converter};
      const {after}=sim.compare(blade,{},water,settings);
      assert.deepEqual(after.hit,combat.elementHit(data.elements,{id:'test',element:'neutral'},
        {...water,...settings,region:true}));
    }
  }
  assert.equal(sim.compare(blade,{},water,{defense:'ghost',level:4}).gain,null);
  for(const mode of ['pvp','battlefield','worldBoss'])assert.equal(sim.compare(blade,{},water,{mode}).after.hit,null);
  assert.equal(sim.compare(blade,{},water,{forgeSlot:'offhand'}).after.hit.pending,true);
});
test('遊戲圖書館 +1～+10 全欄位與職業技能一致，舊手填值不覆蓋表列增傷',()=>{
  assert.deepEqual(data.elements.forge,JSON.parse(read('skills.json')).elements.forge);
  const guide=readFileSync(new URL('../docs/ATLAS.md',import.meta.url),'utf8');
  const expected=[
    [100,1,100000,3],[95,1,150000,6],[90,1,200000,10],[80,2,300000,14],[70,2,400000,19],
    [60,2,500000,25],[50,2,650000,32],[40,3,800000,40],[32,3,1000000,49],[25,3,1200000,60]
  ];
  expected.forEach(([rate,stones,kafra,dmg],i)=>{
    const level=i+1;
    assert.deepEqual(sim.levels[level],{rate,stones,kafra,dmg,gs:dmg});
    assert.ok(guide.includes('| +'+level+' | '+rate+'% | '+stones+' | '+kafra.toLocaleString('en-US')+' | +'+dmg+'% | +'+dmg+'% |'));
    const w={forge:'water',forgeLevel:level,forgeBonus:23};
    const view=sim.compare(blade,{},w,target);
    assert.equal(view.after.hit.forgeBonus,dmg*1.75);
    assert.equal(view.after.hit.multiplier,Math.min(3,2*(1+dmg*1.75/100)));
    const keep=sim.compare(blade,{},w,{...target,converter:'fire'}).after.hit;
    assert.equal(keep.source,'鍛造');
    assert.equal(keep.forgeBonus,dmg*1.75);
    const swap=sim.compare(blade,{},w,{...target,defense:'water',converter:'wind'}).after.hit;
    assert.equal(swap.source,'轉換器');
    assert.equal(swap.forgeBonus,0);
  });
  assert.equal(sim.compare(blade,{}, {forge:'water',forgeLevel:0},target).after.hit.attack,'neutral');
});
test('每一種材料都需表列顆數，雙石配方的成功率和卡普拉費用不翻倍',()=>{
  assert.deepEqual(sim.recipes,{fire:[994],water:[995],earth:[997],wind:[996],holy:[995,996],shadow:[994,997],ghost:[996,997]});
  assert.equal(sim.supplies('poison'),null);
  for(const [key,ids] of Object.entries(sim.recipes)){
    const {prices,names}=sim.supplies(key);
    assert.equal(names.length,ids.length);
    assert.deepEqual(sim.cost(0,10,prices),{attempts:19.13398079,stones:44.72921888*ids.length,kafra:13484878.86382623,missing:[]});
    assert.deepEqual(sim.tryForge(8,prices[9],()=>.32),{level:8,success:false,stones:3*ids.length,kafra:1000000});
    assert.equal(sim.tryForge(8,prices[9],()=>.319).success,true);
  }
});
test('逐級期望成本使用獨立輸入，缺資料的總額保留待確認',()=>{
  const prices={9:{rate:50,stones:3,kafra:100},10:{rate:25,stones:6,kafra:500}};
  assert.deepEqual(sim.cost(8,10,prices),{attempts:6,stones:30,kafra:2200,missing:[]});
  assert.deepEqual(sim.cost(7,10,prices),{attempts:null,stones:null,kafra:null,missing:[8]});
  assert.deepEqual(sim.cost(8,8,prices),{attempts:0,stones:0,kafra:0,missing:[]});
  assert.equal(sim.cost(10,9,prices).attempts,null);
  delete prices[9].kafra;
  assert.deepEqual(sim.cost(8,10,prices),{attempts:6,stones:30,kafra:null,missing:[9]});
});
test('試敲成功升一級，失敗只耗材料與點數，滿級及成功率未知不擲骰',()=>{
  const price={rate:25,stones:2,kafra:80};
  assert.deepEqual(sim.tryForge(9,price,()=>.2499),{success:true,level:10,stones:2,kafra:80});
  assert.deepEqual(sim.tryForge(9,price,()=>.25),{success:false,level:9,stones:2,kafra:80});
  assert.equal(sim.tryForge(10,price),null);
  for(const rate of [0,-1,undefined,null,101])assert.equal(sim.tryForge(4,{rate}),null);
  assert.equal(sim.tryForge(0,{rate:100}).level,1);
});

test('追平依逐項取整後的數值判定，雙向比較、超出範圍及小於基準分開處理',()=>{
  const book=item(2109),a={tier:8,refine:8,star:10,quality:4,difficulty:'hell5'};
  const b={tier:12,refine:8,star:10,lap:6,quality:4};
  const r=sim.compare(book,a,b);
  assert.deepEqual(r.rows.map(s=>[s.before,s.after,s.delta]),[[21,57,36],[64.2,169.5,105.3],[2,2,0]]);
  assert.deepEqual(r.catchUp[0].stats.map(s=>s.rate),[2.64,2.64]);
  assert.equal(sim.compare(book,b,a).catchUp[1].rate,2.64);
  assert.equal(sim.compare(book,{...a,hellMultiplier:2.63},b).rows[0].delta,1);
  assert.equal(sim.compare(book,{...a,star:0},b).catchUp[0].rate,null);
  assert.equal(sim.compare(book,a,{tier:6}).catchUp[0].rate,1);
  assert.equal(sim.compare(book,a,b,{mode:'worldBoss'}).catchUp[0].rate,1.98);
  assert.deepEqual(sim.compare(book,a,{...a,hellMultiplier:2}).catchUp.map(x=>x.rate),[2,1]);
});

test('反推從未取整的單件基準求共同範圍，不重複套用手填倍率及參考階級',()=>{
  const book=item(2109),base={quality:4,refine:8,star:10};
  const hell=sim.panelProfile(book,{...base,tier:8,difficulty:'hell5',hellMultiplier:2});
  const bound=sim.panelProfile(book,{...base,tier:12,lap:6});
  const values={def:'169.5',star0:'＋５７'};
  const ref=sim.inferRate(hell.fields,values),one=sim.inferRate(hell.fields,{star0:57});
  assert.ok(ref.low>2.6397&&ref.low<2.64&&ref.high>2.64&&ref.high<2.6406);
  assert.ok(one.high-one.low>ref.high-ref.low);
  assert.equal(ref.suggestion,2.64);
  const b=sim.inferRate(bound.fields,values,2);
  assert.equal(b.suggestion,2);
  assert.equal(b.referenceMatch,true);
  assert.equal(sim.inferRate(hell.fields,{def:169.5,star0:40}).status,'conflict');
  assert.equal(sim.inferRate(hell.fields,{def:520}).status,'outside');
  for(const v of ['-2','abc','0','1e2','12.4','1,2'])assert.equal(sim.inferRate(hell.fields,{star0:v}).status,'invalid');
  assert.equal(sim.inferRate(hell.fields,{}).status,'empty');
  assert.equal(sim.inferRate([{key:'pct',base:12.5,precision:1,unit:'%'}],{pct:'＋２５％'}).suggestion,2);
  assert.equal(sim.inferRate(hell.fields,{def:'169.5%'}).status,'invalid');
  assert.equal(sim.inferRate([{key:'x',base:1.5,precision:0}],{x:5}).suggestion,3);
  assert.equal(sim.inferRate([{key:'x',base:1.5,precision:0}],{x:1}).status,'outside');
  assert.ok(sim.panelProfile(item(2604),{tier:5,difficulty:'hell5'}).error);
  assert.ok(sim.panelProfile(book,{tier:8,lap:1}).error);
  assert.ok(sim.panelProfile(book,{tier:10,difficulty:'hell5',lap:1}).error);
});
test('無際 T9、T10 與強化版各六階依模式反推，地獄 V 各副本可用攻防與六圍交叉核對',()=>{
  function verify(x,state,mode,rate){
    const profile=sim.panelProfile(x,state,{mode});
    const side=sim.evaluate(x,state,{mode});
    const readings={};
    for(const field of profile.fields||[]){
      const key=field.key.startsWith('star')?field.label.slice(2).toLowerCase():field.key;
      if(['atk','matk','def','str','agi','vit','int','dex','luk'].includes(key))readings[field.key]=side.stats[key];
    }
    if(!Object.keys(readings).length)return 0;
    const out=sim.inferRate(profile.fields,readings,rate);
    assert.equal(out.referenceMatch,true,x.id+' '+JSON.stringify(state));
    return 1;
  }
  const opts={quality:4,refine:8,star:10};
  let checks=0;
  for(const x of data.items)for(const tier of data.raidTiers[x.id]||[]){
    checks+=verify(x,{...opts,tier,difficulty:'hell5',hellMultiplier:1.715},'normal',1.715);
  }
  assert.ok(checks>300);
  for(const mode of ['normal','worldBoss'])for(const tier of [9,10,12])for(let lap=1;lap<=6;lap++){
    const state={...opts,tier,lap},r=data.frontier.gradeFactors[lap-1];
    const rate=mode==='normal'?r:1+(r-1)/2;
    for(const id of [2109,1624]){
      assert.equal(sim.panelProfile(item(id),state,{mode}).references[lap-1],rate);
      assert.equal(verify(item(id),state,mode,rate),1);
    }
  }
});
