import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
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

test('戰報僅還原有效職業、技能和允許的強化欄位，超大傷害不經浮點轉換',()=>{
  const link={jobId:'mage',skillId:'firebolt',params:{bonus:35.5,shots:3,rarity:9,aspect:1,atk:999999}};
  const report=calc.readReport({
    sets:[{total:'１６,０００,０００,０００,０００,００１',damage:['8,000,000,000,000,000',{},null,'文字']},{}],
    labels:[{name:'火箭術',link},{name:'過期連結',link:{...link,skillId:'missing'}},{link:{...link,jobId:'other'}}],
    changes:[{source:'plan',gain:'99.99'},{source:'card',plus:'500'}],
    selected:9,scope:1,mode:'unknown',selectedPlan:true
  },'mage',(id,skill)=>id==='mage'&&skill==='firebolt');
  assert.deepEqual(report.labels[0].link.params,{bonus:35.5,shots:3,aspect:1});
  assert.equal(report.labels[1].link,null);
  assert.equal(report.labels[2].link,null);
  assert.equal(report.changes[0].gain,'');
  assert.equal(report.changes[1].plus,'20');
  assert.deepEqual(report.sets[0].damage,['8,000,000,000,000,000','','','']);
  assert.equal(report.sets[0].total,'１６,０００,０００,０００,０００,００１');
  assert.deepEqual([report.selected,report.scope,report.mode,report.selectedPlan],[0,1,0,0]);
  assert.equal(calc.readReport({sets:null}),null);
});

// Mount the actual report editor twice so a change in the lifecycle order
// cannot silently replace a restored job with a transient default preview.
function editor(planGain=0){
  const nodes=[],events=[],controls=new Map();
  function node(tag){
    const n={tag,children:[],dataset:{},style:{},value:'',open:false,checked:false,events:{},
      setAttribute(k,v){if(k==='aria-label')controls.set(v,this)},
      append(...items){for(const item of items){
        if(tag==='label'&&item.tag==='select')controls.set(this.children[0]?.textContent,item);
        if(!this.children.length&&tag==='select')this.value=item.value;
        this.children.push(item);
      }},
      prepend(item){this.children.unshift(item)},before(){},after(){},closest(){},contains(){return false},
      replaceChildren(...items){this.children=[];this.append(...items)},
      querySelectorAll(tag){return this.children.filter(x=>x.tag===tag)},
      addEventListener(event,fn){this.events[event]=fn}};
    nodes.push(n);return n;
  }
  let job='swordsman',save,restore;
  const root=node('section');
  const window={
    HansTalents:{job:()=>job,useJob:id=>{job=id}},
    HansApp:{register(key,fn){fn()},persist(key,read,load){save=read;restore=load}}
  };
  const modes=[{id:'normal'},{id:'worldBoss'}];
  const ctx={window,document:{createElement:node,getElementById:id=>id==='calculator'?root:{textContent:'{}'}},
    Option:class{constructor(name,value){this.value=value}},
    HansGear:{modes,battle:v=>({id:v.mode})},
    HansProjection:{mount:()=>({snapshot:()=>({target:'boss'}),restore:data=>events.push(data.target),refresh:j=>events.push('draw '+j.id)})}};
  runInNewContext(readFileSync(new URL('../site/calculator.js',import.meta.url),'utf8'),ctx);
  const jobs=[{id:'swordsman',name:'劍士',stage:1},{id:'mage',name:'法師',stage:1}];
  const skill=link=>({link,c:jobs.find(j=>j.id===link.jobId),s:{name:'火箭術',id:link.skillId},
    t:{learned:true,specific:1},result:{gain:25,before:1,cast:0,pool:1,planGain}});
  const api={jobs,calculate:skill,linksForJob:()=>[skill({jobId:job,skillId:'firebolt'})],
    canLink:(id,s)=>id==='mage'&&s==='firebolt',summaryOf:()=>'',oddsText:()=>'',
    mountAttributes(){},mountPanel:()=>({}),makeStats:()=>({}),mountLoadout:()=>({
      sync:(id,mode)=>events.push('sync '+id+' '+mode),
      snapshot:()=>({gear:[707]}),restore:(data,notify)=>events.push('gear '+data.gear[0]+' '+notify)
    })};
  window.HansCalc.connect(api);window.HansCalc.refresh();
  const set=(title,value)=>{
    const field=controls.get(title);
    field.value=value;
    if(field.tag==='select')field.onchange();
    else root.events.input({target:field});
  };
  const click=label=>nodes.find(n=>n.tag==='button'&&n.textContent===label).onclick();
  return {events,controls,set,click,restore,save:()=>JSON.parse(JSON.stringify(save()))};
}
test('負天賦增幅仍可連動、切換模式及還原，保留單次升級效益',()=>{
  const old=editor(-12.345);
  old.set('試算職業','mage');
  old.set('連動技能 A','firebolt');
  old.set('戰鬥模式','worldBoss');
  const next=editor(-12.345);
  next.restore(old.save());
  assert.equal(next.controls.get('連動技能 A').value,'firebolt');
  assert.equal(next.controls.get('方案 A 該招增幅百分比').value,'25');
});
test('重開後各職業的戰報和方案獨立，先還原目標與裝備，再依最新倍率重算',()=>{
  const old=editor();
  old.set('來源 1名稱','手動來源');
  old.set('來源 1 占比百分比','38.9');
  old.set('試算職業','mage');
  old.set('戰鬥模式','worldBoss');
  old.set('連動技能 A','firebolt');
  old.click('只計對王');old.click('輸入傷害');old.click('已含天賦');
  old.set('來源 1 傷害','9,999,999,999,999,999');
  old.set('方案 B 該招增幅百分比','17');
  old.set('方案 B 消耗點數','3');
  const data=old.save();
  data.reports.mage.changes[0].gain='123';
  const reopened=editor();
  reopened.restore(data);
  assert.deepEqual(reopened.events.slice(-4),['sync mage worldBoss','gear 707 false','sync mage worldBoss','draw mage']);
  const current=reopened.save().reports.mage;
  assert.deepEqual([current.mode,current.scope,current.selected,current.selectedPlan],[1,1,1,1]);
  const value=label=>reopened.controls.get(label).value;
  assert.equal(value('來源 1 傷害'),'9,999,999,999,999,999');
  assert.equal(value('連動技能 A'),'firebolt');
  assert.equal(value('方案 A 該招增幅百分比'),'25');
  assert.equal(value('方案 B 該招增幅百分比'),'17');
  assert.equal(value('方案 B 消耗點數'),'3');
  reopened.set('試算職業','swordsman');
  assert.equal(value('來源 1名稱'),'手動來源');
  assert.equal(value('來源 1 占比百分比'),'38.9');
});
