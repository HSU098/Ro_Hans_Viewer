import test from 'node:test';
import assert from 'node:assert/strict';
import attributes from '../site/attributes.js';

const {budget,cost,nextCost,maxValue,allocation,mount}=attributes;
const start=Object.freeze({level:1,rebirth:0,str:1,agi:1,vit:1,int:1,dex:1,luk:1});

test('升級點數按升級前的等級計算，涵蓋 0 到 15 轉和 1 到 99 等',()=>{
  assert.deepEqual([1,2,5,6,70,99].map(l=>budget(l,0)),[48,51,60,64,710,1273]);
  assert.equal(budget(99,15),2398);
  for(let turns=0;turns<=15;turns++){
    for(let lv=1;lv<=99;lv++){
      const groups=Math.floor((lv-1)/5);
      const earned=3*(lv-1)+5*groups*(groups-1)/2+groups*(lv-5*groups);
      assert.equal(budget(lv,turns),48+earned+75*turns);
    }
  }
});

test('六圍起始值 1 免費，從 11 起再加點時費用增加，單項上限 300',()=>{
  assert.deepEqual([1,10,11,12,99,100,300].map(cost),[0,18,20,23,628,639,4919]);
  assert.equal(nextCost(300),null);
  for(let n=1;n<300;n++){
    assert.equal(nextCost(n),1+Math.ceil(n/10));
    assert.equal(cost(n+1)-cost(n),nextCost(n));
  }
  assert.equal(maxValue(48),20);
  assert.equal(maxValue(1273),146);
  assert.equal(maxValue(2398),205);
  assert.equal(maxValue(9999),300);
  for(let points=0;points<=2398;points++){
    const n=maxValue(points);
    assert.ok(cost(n)<=points&&cost(n+1)>points);
  }
});

test('六項共用點數，超支仍可檢查差額，無效輸入不能套用',()=>{
  const exact={...start,str:11,int:11,dex:5};
  assert.deepEqual(allocation(start),{total:48,spent:0,left:48});
  assert.deepEqual(allocation(exact),{total:48,spent:48,left:0});
  assert.deepEqual(allocation({...exact,luk:2}),{total:48,spent:50,left:-2});
  assert.deepEqual(allocation({...exact,rebirth:1,agi:2,vit:2,luk:2}),{total:123,spent:54,left:69});
  assert.equal(allocation(null),null);
  for(const patch of [{level:0},{level:100},{level:1.5},{rebirth:-1},{rebirth:16},{rebirth:undefined},
    {agi:0},{vit:301},{str:1.1},{dex:Infinity},{int:NaN},{luk:'1'}]){
    assert.equal(allocation({...start,...patch}),null);
  }
});

test('預設未套用，勾選後每次調整同步試算，超支、空白或取消時送出 null',()=>{
  const elements=[],calls=[];
  function make(tag){
    const node={
      tag,events:{},classList:{toggle(){}},append(){},setAttribute(k,v){this[k]=v},
      addEventListener(event,listener){this.events[event]=listener},
      get valueAsNumber(){return this.value===''?NaN:Number(this.value)}
    };
    elements.push(node);
    return node;
  }
  const root={ownerDocument:{createElement:make},replaceChildren(){}};
  const editor=mount(root,values=>calls.push(values));
  const find=label=>elements.find(el=>el['aria-label']===label);
  const apply=elements.find(el=>el.type==='checkbox');
  const turns=elements.find(el=>el.tag==='select');
  const level=find('基本等級');
  const str=find('STR 力量');
  assert.equal(elements.filter(el=>el.tag==='option').length,16);
  assert.equal(calls.length,0);
  turns.value='15';
  turns.events.change();
  assert.equal(calls.at(-1),null);
  apply.checked=true;
  apply.events.change();
  assert.deepEqual(calls.at(-1),{...start,level:99,rebirth:15});
  find('STR 力量 使用可分配的點數').events.click();
  assert.equal(calls.at(-1).str,205);
  assert.ok(find('STR 力量 加 1').disabled);
  const saved=JSON.parse(JSON.stringify(editor.snapshot()));
  level.value='1';
  level.events.input();
  assert.equal(calls.at(-1),null);
  assert.equal(str.value,205);
  find('重置六圍至 1').events.click();
  assert.deepEqual(calls.at(-1),{...start,rebirth:15});
  str.value='';
  str.events.input();
  assert.equal(calls.at(-1),null);
  str.value='99';
  str.events.input();
  assert.equal(calls.at(-1).str,99);
  apply.checked=false;
  apply.events.change();
  assert.equal(calls.at(-1),null);
  editor.restore(saved);
  assert.deepEqual(calls.at(-1),{...start,rebirth:15,level:99,str:205});
  assert.equal(apply.checked,true);
  const count=calls.length;
  editor.restore({...saved,rebirth:16});
  editor.restore({...saved,str:'99'});
  assert.equal(calls.length,count);
  editor.restore({...saved,level:1});
  assert.equal(calls.at(-1),null);
  assert.equal(str.value,205);
  editor.restore({...saved,apply:false,open:true});
  assert.equal(calls.at(-1),null);
  assert.equal(editor.snapshot().open,true);
  assert.equal(apply.checked,false);
});
