import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import calc from '../site/calculator.js';
const {plain,fmt,compute,estimate,boost}=calc;
const demo={mode:'percent',amounts:[40,30,10,4,2],total:60000,seconds:60,gains:[25,20],costs:[2,1]};
const custom=changes=>compute({...demo,...changes});
const modeDamage={mode:'damage',amounts:[24000,18000,6000,2400,1200]};

test('同一基準獨立比較兩個方案，保留未列出的 14%',()=>{
  const snapshot=compute(demo);
  assert.deepEqual(snapshot.options,custom(modeDamage).options);
  assert.deepEqual(snapshot.shares,custom(modeDamage).shares);
  assert.equal(plain(snapshot.shares[5]),'14');
  assert.equal(plain(snapshot.dps),'1000');
  const [a,b]=snapshot.options;
  assert.deepEqual([a.newTotal,a.newDps,a.overall,a.perPoint,a.percentPerPoint].map(plain),['66000','1100','10','50','5']);
  assert.deepEqual([b.newTotal,b.newDps,b.overall,b.perPoint,b.percentPerPoint].map(plain),['63600','1060','6','60','6']);
  assert.deepEqual([a.afterShares[0],a.diff,b.afterShares[1],b.diff].map(v=>fmt(v)),['45.45','5.45','33.96','3.96']);
  assert.equal(plain(a.afterShares[5]),'12.727273');
});

test('未知、零分母、缺少時間和零成本分別處理',()=>{
  const [a,b]=custom({amounts:[40,'',null,null,null],total:'',seconds:''}).options;
  assert.equal(plain(a.overall),'10');
  assert.equal(plain(a.percentPerPoint),'5');
  assert.deepEqual([a.perPoint,a.newDps,a.extraDps,a.newTotal,b],Array(5).fill(null));
  const noTime=custom({seconds:'',costs:['',0]}).options;
  for(const option of noTime){
    assert.equal(option.perPoint,null);
    assert.equal(option.percentPerPoint,null);
    assert.equal(option.extraDps,null);
    assert.notEqual(option.newTotal,null);
  }
  const none=custom({mode:'damage',total:0,amounts:[0,0,null,null,null]});
  assert.equal(none.dps,0n);
  assert.ok(none.shares.every(v=>v===null));
  assert.equal(none.options[0].overall,null);
  const partial=custom({...modeDamage,total:null}).options[0];
  assert.equal(plain(partial.extraDps),'100');
  assert.equal(partial.newDps,null);
  assert.equal(partial.overall,null);
  assert.equal(custom({gains:['',0]}).options[0],null);
});

test('負增幅、零增幅與移除唯一傷害來源',()=>{
  const [a,b]=custom({gains:[-25,0]}).options;
  assert.equal(plain(a.newDps),'900');
  assert.equal(plain(a.overall),'-10');
  assert.equal(plain(b.extraDps),'0');
  const result=custom({amounts:[100,0,0,0,0],gains:[-100,'']}).options[0];
  assert.equal(result.newDps,0n);
  assert.ok(result.afterShares.every(v=>v===null));
});

test('輸入全形數字、千分位與超過安全整數的累計傷害',()=>{
  const report=custom({mode:'damage',total:'１６,０００,０００,０００,０００,００１',amounts:['8,000,000,000,000,000',0,0,0,0]});
  assert.equal(plain(report.values[5]),'8000000000000001');
  assert.equal(plain(report.options[0].newTotal),'18000000000000001');
  assert.equal(plain(custom({gains:['.5','2.125']}).options[0].overall),'0.2');
});

test('超額、過大、格式錯誤及負值不發布試算結果',()=>{
  for(const input of [
    {amounts:[51,50]},{mode:'damage',total:60,amounts:[30,31]},
    {amounts:[-1,6]},{seconds:0},{costs:[1.5,1]},{costs:[-1,1]},
    {gains:[-100.01,10]},{total:'1,1'},{total:'-.'},{total:'1e8'},
    {total:Infinity},{total:'0'.repeat(1000)},{amounts:['12.1234567']},
    {gains:[NaN,1]},{seconds:'文字'},{total:0}
  ])assert.throws(()=>custom(input));
});

test('同池加算的增傷與技能倍率變化有不同基準',()=>{
  assert.equal(plain(boost(0,40)),'40');
  assert.equal(plain(boost(50,20)),'13.333333');
  assert.equal(plain(boost(100,25)),'12.5');
  assert.throws(()=>boost(null,20));
  assert.throws(()=>boost(-100,40));
  assert.equal(plain(estimate({before:2,after:3}).gain),'50');
});

test('半開時段的施放次數及初次冷卻，禁止缺失條件',()=>{
  const cfg={seconds:10,oldCd:2,newCd:1};
  assert.deepEqual(estimate(cfg).counts,[5n,10n]);
  assert.deepEqual(estimate({...cfg,delayed:true}).counts,[4n,9n]);
  assert.equal(plain(estimate({...cfg,before:2,after:3}).gain),'200');
  assert.deepEqual(estimate({seconds:1,oldCd:0.1,newCd:0.2}).counts,[10n,5n]);
  for(const opts of [{},{...cfg,oldCd:0},{...cfg,newCd:null},{...cfg,seconds:null},{...cfg,before:1},{...cfg,seconds:2,delayed:true}])assert.throws(()=>estimate(opts));
});

test('試算不執行外部資料，也不把玩家輸入當成 HTML',()=>{
  const script=readFileSync(new URL('../site/calculator.js',import.meta.url),'utf8');
  assert.doesNotMatch(script,/innerHTML|outerHTML|insertAdjacentHTML|localStorage|sessionStorage|fetch\s*\(|WebSocket|XMLHttpRequest|\.cookie/i);
});
