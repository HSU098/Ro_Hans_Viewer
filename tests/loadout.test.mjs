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

test('增傷卡依取得來源分成九類，同一張卡只出現一次',()=>{
  assert.deepEqual(data.categories,['一般 BOSS 卡','英雄卡','副本卡','小王卡','世界王卡','隱藏王卡','節慶卡','一般卡','補償卡']);
  assert.deepEqual(data.categories.map(name=>data.cards.filter(c=>c.category===name).length),[24,22,7,43,1,5,9,53,1]);
  assert.equal(card(4197).category,'一般 BOSS 卡');
  assert.equal(card(4642).category,'英雄卡');
  assert.equal(card(4601).category,'副本卡');
});

function controls(){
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
  const choose=(el,value)=>{el.value=String(value);el.events.change()};
  const check=(label,value=true)=>{const box=find(label);box.checked=value;box.events.change()};
  const list=walk(root).find(el=>el.className==='hl-list');
  const shown=()=>list.children.filter(li=>!li.hidden).length;
  const search=text=>{const box=find('搜尋增傷卡片');box.value=text;box.events.input()};
  return {find,calls,choose,check,search,shown};
}

test('勾選即套用，調整等級、取消與按已選卡移除會重算，重複選取不疊加',()=>{
  const {find,calls,choose,check}=controls();
  const level=find('波利之王卡片等級');
  choose(level,5);
  assert.equal(calls.length,0);
  check('勾選波利之王卡片');
  check('勾選波利之王卡片');
  assert.deepEqual(calls,[{general:17.5,elite:0,undead:0}]);
  const gift=card(94441).name;
  assert.equal(find(gift+'等級').disabled,true);
  check('勾選'+gift);
  assert.deepEqual(calls.at(-1),{general:26.3,elite:15.2,undead:0});
  choose(level,0);
  assert.deepEqual(calls.at(-1),{general:13.8,elite:15.2,undead:0});
  check('勾選波利之王卡片',false);
  assert.deepEqual(calls.at(-1),{general:8.8,elite:15.2,undead:0});
  find('移除'+gift).events.click();
  assert.equal(find('勾選'+gift).checked,false);
  assert.deepEqual(calls.at(-1),{general:0,elite:0,undead:0});
});

test('分類複選、搜尋與清除篩選不影響已選卡與副本難度',()=>{
  const {find,calls,choose,check,search,shown}=controls();
  assert.equal(shown(),165);
  check('副本卡');
  assert.equal(shown(),7);
  const level=find('闇答萊屍卡片等級');
  assert.equal(level.children[0].textContent,'原卡');
  assert.equal(level.children[12].textContent,'地獄 V');
  check('勾選闇答萊屍卡片');
  choose(level,12);
  check('英雄卡');
  assert.equal(shown(),29);
  check('一般 BOSS 卡');
  assert.equal(shown(),53);
  search('闇答萊');
  assert.equal(shown(),1);
  check('副本卡',false);
  assert.equal(shown(),0);
  search('４１９７');
  assert.equal(shown(),1);
  find('清除篩選').events.click();
  assert.equal(shown(),165);
  assert.equal(level.value,'12');
  assert.equal(find('勾選闇答萊屍卡片').checked,true);
  assert.deepEqual(calls,[{general:8,elite:0,undead:12},{general:134.4,elite:0,undead:201.6}]);
});
