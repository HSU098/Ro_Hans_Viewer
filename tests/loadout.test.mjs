import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import HansCards from '../site/loadout.js';

const world=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url),'utf8'));
const {extract,grade,values,total,mount}=HansCards;
const data=extract(world);
const card=id=>data.cards.find(c=>c.id===id);

test('只納入常駐傷害、對頭目與菁英、對頭目與不死系的 165 張卡',()=>{
  assert.equal(data.cards.length,165);
  assert.equal(new Set(data.cards.map(c=>c.id)).size,165);
  assert.deepEqual(['general','elite','undead'].map(k=>data.cards.filter(c=>c[k]).length),[155,28,8]);
  assert.equal(card(4001),undefined);
  assert.equal(card(4197).name,'波利之王卡片');
  assert.equal(card(4197).slot,'飾品');
  assert.equal(card(4197).general[0],5);
  assert.equal(card(4197).general[5],17.5);
  assert.equal(grade(data.tiers[card(4197).tier][5]),'六周目（改⁵）');
  assert.deepEqual(values(card(4441),0),{general:11,elite:19,undead:0});
  assert.deepEqual(values(card(94441),0),{general:8.8,elite:15.2,undead:0});
  assert.equal(data.tiers[card(94441).tier].length,1);
});

test('逐級對照圖鑑原始數值，1,605 筆包含副本與強化等級',()=>{
  let checked=0;
  for(const c of data.cards){
    const row=world.levels.rows[c.id];
    const labels=data.tiers[c.tier];
    if(row)assert.deepEqual(labels,world.levels.tiers[row.levels]);
    for(const index of labels.keys()){
      let column=1;
      const stats=row?.stats??world.cards.find(v=>v.id===c.id).stats.join('、');
      const line=typeof stats==='string'?stats:stats[0].replaceAll('#',()=>stats[column++][index]);
      const actual=values(c,index);
      assert.equal(actual.general,Number(line.match(/(?:^|、)傷害 \+([\d.]+)%/)?.[1]??0));
      assert.equal(actual.elite,Number(line.match(/對頭目與菁英傷害 \+([\d.]+)%/)?.[1]??0));
      assert.equal(actual.undead,Number(line.match(/對頭目與不死系傷害 \+([\d.]+)%/)?.[1]??0));
      checked++;
    }
  }
  assert.equal(checked,1605);
  const raid=card(4601);
  const labels=data.tiers[raid.tier].map(grade);
  assert.deepEqual(labels.slice(-6),['惡夢','地獄 I','地獄 II','地獄 III','地獄 IV','地獄 V']);
  assert.deepEqual(values(raid,labels.indexOf('惡夢')),{general:50.4,elite:0,undead:75.6});
  assert.deepEqual(values(raid,labels.indexOf('地獄 V')),{general:134.4,elite:0,undead:201.6});
  assert.deepEqual(total([{card:raid,index:12},{card:card(94441),index:0}]),{general:143.2,elite:15.2,undead:201.6});
});

test('選卡預覽不送出，加入、改等與移除才重算，重複卡不疊加',()=>{
  const calls=[];
  const make=tag=>({
    tag,children:[],events:{},value:'',focus(){},
    setAttribute(k,v){this[k]=v},
    addEventListener(event,fn){this.events[event]=fn},
    append(...nodes){this.children.push(...nodes)},
    replaceChildren(...nodes){this.children=nodes}
  });
  const root=make('div');
  root.ownerDocument={createElement:make};
  const walk=node=>[node,...node.children.flatMap(walk)];
  const find=name=>walk(root).find(el=>el.textContent===name||el['aria-label']===name);
  mount(root,data,v=>calls.push(v));
  const [picker,level]=walk(root).filter(el=>el.tag==='select');
  const choose=(el,value)=>{el.value=String(value);el.events.change()};
  const add=find('加入');
  assert.equal(add.disabled,true);
  choose(picker,4601);
  assert.equal(level.children[0].textContent,'原卡');
  assert.equal(level.children[12].textContent,'地獄 V');
  choose(picker,4197);
  choose(level,5);
  assert.equal(calls.length,0);
  add.events.click();
  assert.equal(add.disabled,true);
  add.events.click();
  assert.deepEqual(calls,[{general:17.5,elite:0,undead:0}]);
  choose(picker,94441);
  assert.equal(level.disabled,true);
  add.events.click();
  assert.deepEqual(calls.at(-1),{general:26.3,elite:15.2,undead:0});
  choose(picker,4197);
  assert.equal(level.value,'5');
  choose(level,0);
  assert.equal(add.textContent,'更新等級');
  add.events.click();
  assert.deepEqual(calls.at(-1),{general:13.8,elite:15.2,undead:0});
  find('移除波利之王卡片').events.click();
  assert.deepEqual(calls.at(-1),{general:8.8,elite:15.2,undead:0});
  find('移除'+card(94441).name).events.click();
  assert.deepEqual(calls.at(-1),{general:0,elite:0,undead:0});
});
