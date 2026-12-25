import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import HansCards from '../site/loadout.js';

const world=JSON.parse(readFileSync(new URL('../site/world.json',import.meta.url),'utf8'));
const {extract,grade,values,total,mount}=HansCards;
const data=extract(world);
const card=id=>data.cards.find(c=>c.id===id);

test('未核對等級的新卡不套用補償卡的單一等級，也不把觸發描述當作常駐增傷',()=>{
  const source={id:888888,name:'新卡',slot:'盔甲',stats:['傷害 +25%'],effect:'攻擊命中時傷害 +50%'};
  const cards=[source,world.cards.find(c=>c.id===94441)];
  const trial=extract({...world,cards});
  assert.deepEqual(trial.cards.map(c=>c.id),[94441]);
  assert.deepEqual(trial.cards[0].general,[8.8]);
});

test('只納入常駐傷害、對頭目與菁英、對頭目與不死系的 215 張卡',()=>{
  assert.equal(data.cards.length,215);
  assert.equal(new Set(data.cards.map(c=>c.id)).size,215);
  assert.deepEqual(['general','elite','undead'].map(k=>data.cards.filter(c=>c[k]).length),[205,29,8]);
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

test('無際篇章 44 張可計增傷，另有世界王原卡，隱藏王觸發技不疊入',()=>{
  const region=new Set(world.cards.filter(c=>c.chapters.includes(6)).map(c=>c.id));
  assert.equal(data.cards.filter(c=>region.has(c.id)).length,44);
  assert.deepEqual(values(card(4592),0),{general:53.82,elite:89.7,undead:0});
  assert.deepEqual(values(card(300019),0),{general:38.916,elite:0,undead:0});
  assert.deepEqual(values(card(300019),5),{general:75.348,elite:0,undead:0});
  assert.deepEqual(values(card(300251),0),{general:8,elite:0,undead:0});
  assert.deepEqual(data.tiers[card(300251).tier],['原卡']);
  const {find}=controls();
  const level=find(card(300251).name+'等級');
  assert.equal(level.children[0].textContent,'原卡');
  assert.equal(level.disabled,true);
});

test('逐級對照圖鑑原始數值，2,085 筆包含副本與強化等級',()=>{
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
  assert.equal(checked,2085);
  const raid=card(4601);
  const labels=data.tiers[raid.tier].map(grade);
  assert.deepEqual(labels.slice(-6),['惡夢','地獄 I','地獄 II','地獄 III','地獄 IV','地獄 V']);
  assert.deepEqual(values(raid,labels.indexOf('惡夢')),{general:50.4,elite:0,undead:84.42});
  assert.deepEqual(values(raid,labels.indexOf('地獄 V')),{general:134.4,elite:0,undead:225.12});
  assert.deepEqual(total([{card:raid,index:12},{card:card(94441),index:0}]),{general:143.2,elite:15.2,undead:225.12});
});

test('增傷卡依取得來源分成十類，同一張卡只出現一次',()=>{
  assert.deepEqual(data.categories,['一般 BOSS 卡','英雄卡','副本卡','小王卡','特殊機制卡','世界王卡','隱藏王卡','節慶卡','一般卡','補償卡']);
  assert.deepEqual(data.categories.map(name=>data.cards.filter(c=>c.category===name).length),[36,22,8,55,6,2,10,9,66,1]);
  assert.equal(card(300148).category,'特殊機制卡');
  assert.equal(card(4197).category,'一般 BOSS 卡');
  assert.equal(card(4642).category,'英雄卡');
  assert.equal(card(4601).category,'副本卡');
});

function controls(create=mount,catalog=data){
  const calls=[];
  const make=tag=>({
    tag,children:[],events:{},value:'',scrollTop:0,focus(){},
    get lastElementChild(){return this.children.at(-1)},
    contains(node){return this===node||this.children.some(el=>el.contains(node))},
    setAttribute(k,v){this[k]=v},
    addEventListener(event,fn){this.events[event]=fn},
    append(...nodes){this.children.push(...nodes)},
    replaceChildren(...nodes){this.children=nodes}
  });
  const root=make('div');
  root.ownerDocument={createElement:make};
  const walk=node=>[node,...node.children.flatMap(walk)];
  const find=name=>walk(root).find(el=>el.textContent===name||el['aria-label']===name);
  const ui=create(root,catalog,entries=>calls.push(total(entries)));
  const choose=(el,value)=>{el.value=String(value);el.events.change()};
  const check=(label,value=true)=>{const box=find(label);box.checked=value;box.events.change()};
  const list=walk(root).find(el=>el.className==='hl-list');
  const shown=()=>list.children.filter(li=>!li.hidden).length;
  const search=text=>{const box=find('搜尋卡名、卡號或套裝');box.value=text;box.events.input()};
  return {find,calls,choose,check,search,shown,list,ui,sheet:root.children[0]};
}

test('卡片分批顯示，搜尋涵蓋尚未捲到的項目並保留勾選、張數和等級',()=>{
  let next;
  class Observer{
    constructor(callback){this.callback=callback}
    observe(target){next=()=>this.callback([{target,isIntersecting:true}])}
    disconnect(){next=null}
  }
  const source=['search','loadout'].map(name=>readFileSync(new URL('../site/'+name+'.js',import.meta.url),'utf8')).join('\n');
  const create=runInNewContext(source+'\nHansCards.mount',{IntersectionObserver:Observer});
  const {find,choose,check,shown,search,list}=controls(create);
  assert.equal(shown(),24);
  next();
  assert.equal(shown(),48);
  list.events.focusin({target:list.lastElementChild});
  assert.equal(shown(),72);
  const last=data.categories.flatMap(category=>data.cards.filter(c=>c.category===category)).at(-1);
  assert.equal(find('勾選'+last.name),undefined);
  const stale=next;
  search('#'+last.id);
  assert.ok(find('勾選'+last.name));
  stale();
  assert.equal(shown(),1);
  search('闇答萊');
  check('勾選闇答萊屍卡片');
  choose(find('闇答萊屍卡片等級'),12);
  choose(find('闇答萊屍卡片張數'),2);
  search('');
  assert.equal(shown(),24);
  while(next)next();
  assert.equal(shown(),data.cards.length);
  assert.equal(find('勾選闇答萊屍卡片').checked,true);
  assert.equal(find('闇答萊屍卡片等級').value,'12');
  assert.equal(find('闇答萊屍卡片張數').value,'2');
});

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
  assert.equal(shown(),215);
  check('副本卡');
  assert.equal(shown(),8);
  const level=find('闇答萊屍卡片等級');
  assert.equal(level.children[0].textContent,'原卡');
  assert.equal(level.children[12].textContent,'地獄 V');
  check('勾選闇答萊屍卡片');
  choose(level,12);
  check('英雄卡');
  assert.equal(shown(),30);
  check('一般 BOSS 卡');
  assert.equal(shown(),66);
  search('闇答萊');
  assert.equal(shown(),1);
  check('副本卡',false);
  assert.equal(shown(),0);
  search('４１９７');
  assert.equal(shown(),1);
  find('清除篩選').events.click();
  assert.equal(shown(),215);
  assert.equal(level.value,'12');
  assert.equal(find('勾選闇答萊屍卡片').checked,true);
  assert.deepEqual(calls,[{general:8,elite:0,undead:13.4},{general:134.4,elite:0,undead:225.12}]);
});
test('候選等級按卡面解析，15 張遠征卡都只提供七階，副本強化與一般周目分開',()=>{
  const db=extract(world,{all:true});
  const labels=HansCards.raidGrades(db);
  assert.deepEqual(labels.map(([,label])=>label),['普通','惡夢','地獄 I','地獄 II','地獄 III','地獄 IV','地獄 V']);
  assert.deepEqual(labels.map(([key])=>key),['副本','惡夢','地獄','地獄Ⅱ','地獄Ⅲ','地獄Ⅳ','地獄Ⅴ']);
  const raid=db.cards.filter(c=>c.category==='副本卡');
  assert.equal(raid.length,15);
  for(const c of raid){
    for(const [level] of labels)assert.equal(HansCards.suggestedGrade(db,c,'plus5',level,'原卡'),level);
    assert.equal(HansCards.suggestedGrade(db,c,'plus5','saved','副本+2'),'副本+2');
  }
  const suggest=(id,value,saved)=>HansCards.suggestedGrade(db,db.cards.find(c=>c.id===id),value,'地獄Ⅴ',saved);
  assert.equal(suggest(4001,'plus5'),'改⁵+3');
  assert.equal(suggest(4197,'plus5'),'改⁵+5');
  assert.equal(suggest(4197,'saved','改²'),'改²');
  assert.equal(suggest(300251,'改⁵'),'原卡');
  assert.equal(suggest(94441,'plus4'),'補償卡');
});
test('副本卡切換一次刷新，保留周目卡、草稿、部位篩選與張數，無效批次不會套用一半',()=>{
  const {check,find,choose,ui,calls,search}=controls(mount,extract(world,{all:true}));
  check('勾選闇答萊屍卡片');
  choose(find('闇答萊屍卡片張數'),3);
  check('勾選獸人英雄卡片');
  choose(find('獸人英雄卡片等級'),5);
  check('勾選波利之王卡片');
  choose(find('波利之王卡片等級'),5);
  choose(find('別西卜卡片等級'),11);
  choose(find('篩選卡片部位'),'頭飾');search('獸人');
  const before=ui.snapshot(),count=calls.length;
  assert.equal(ui.setRaidGrades([{id:4601,grade:'副本'},{id:4197,grade:'原卡'}]),false);
  assert.equal(ui.setRaidGrades([{id:4145,grade:'副本'}]),false);
  assert.equal(ui.setRaidGrades([{id:4143,grade:'不存在'}]),false);
  assert.deepEqual(ui.snapshot(),before);
  assert.ok(ui.setRaidGrades([{id:4601,grade:'副本'},{id:4143,grade:'地獄Ⅴ'}]));
  assert.equal(calls.length,count+1);
  assert.deepEqual(ui.snapshot(),{...before,picks:before.picks.map(p=>
    ({...p,grade:p.id===4601?'副本':p.id===4143?'地獄Ⅴ':p.grade}))});
  assert.equal(ui.setRaidGrades([{id:4601,grade:'副本'}]),false);
  assert.equal(calls.length,count+1);
});

test('預覽卡等依每張卡的最高階級顯示數值，勾選時才套用，之後仍可調整等級及張數',()=>{
  const {find,calls,choose,check,ui,list}=controls();
  const cap=find('預覽卡等'),king=find('波利之王卡片等級'),normal=find('土波利卡片等級');
  assert.deepEqual(cap.children.slice(1).map(x=>x.textContent),[1,2,3,4,5].map(n=>'改⁵+'+n+' 以下'));
  choose(normal,2);
  list.scrollTop=375;
  for(const n of [1,2,3,4,5]){
    choose(cap,'plus'+n);
    assert.equal(king.value,String(5+n));
    assert.equal(normal.value,String(5+Math.min(n,3)));
  }
  assert.equal(list.scrollTop,375);
  assert.ok(find('全域 +139.3%'));
  assert.ok(find('全域 +33.6%'));
  assert.equal(king.disabled,true);
  assert.equal(find('清除篩選').disabled,false);
  assert.equal(calls.length,0);
  assert.deepEqual(ui.snapshot().picks,[{id:4004,grade:'改²',copies:0}]);
  check('勾選波利之王卡片');
  assert.equal(king.disabled,false);
  assert.equal(calls.at(-1).general,139.3);
  choose(king,9);
  choose(find('波利之王卡片張數'),2);
  choose(cap,'plus1');
  assert.equal(calls.at(-1).general,116.025);
  assert.deepEqual(ui.snapshot().picks[0],{id:4197,grade:'改⁵+4',copies:2});
  assert.equal(king.value,'9');
  assert.equal(normal.value,'6');
  assert.equal(find('波利之王卡片張數').value,'2');
  find('清除篩選').events.click();
  assert.equal(cap.value,'');
  assert.equal(normal.value,'2');
  assert.equal(normal.disabled,false);
  assert.equal(king.value,'9');
  assert.equal(calls.length,3);
});

test('預覽上限可跨部位、重開還原，保留副本專屬卡與獸人英雄已指定的難度',()=>{
  const catalog=extract(world,{all:true}),a=controls(mount,catalog);
  a.choose(a.find('別西卜卡片等級'),11);
  a.choose(a.find('預覽卡等'),'plus5');
  assert.equal(a.find('別西卜卡片等級').value,'11');
  assert.equal(a.find('別西卜卡片等級').disabled,false);
  assert.equal(a.find('獸人英雄卡片等級').value,'10');
  assert.equal(a.find('波利卡片等級').value,'8');
  assert.equal(a.find(card(300251).name+'等級').value,'0');
  assert.equal(a.find(card(94441).name+'等級').value,'0');
  a.check('勾選獸人英雄卡片');
  a.choose(a.find('獸人英雄卡片等級'),21);
  a.check('勾選獸人英雄卡片',false);
  a.ui.filterSlot('頭飾');
  assert.equal(a.find('獸人英雄卡片等級').value,'21');
  assert.equal(a.find('預覽卡等').value,'plus5');
  const saved=a.ui.snapshot(),b=controls(mount,catalog);
  b.ui.restore(saved);
  assert.deepEqual(b.ui.snapshot(),saved);
  assert.equal(b.find('預覽卡等').value,'plus5');
  b.ui.filterSlot('飾品');
  assert.equal(b.find('波利之王卡片等級').value,'10');
  assert.equal(b.find('別西卜卡片等級').value,'11');
  b.ui.restore({...saved,cap:'plus6'});
  assert.equal(b.find('預覽卡等').value,'');
});

test('重新開啟時依原先順序套用卡片，保留篩選、地獄等級、張數和未勾選卡片的預覽',()=>{
  const a=controls();
  a.sheet.open=true;
  a.check('勾選闇答萊屍卡片');
  a.choose(a.find('闇答萊屍卡片等級'),12);
  a.choose(a.find('闇答萊屍卡片張數'),3);
  a.check('勾選波利之王卡片');
  a.choose(a.find('波利之王卡片等級'),5);
  a.choose(a.find(card(4441).name+'等級'),3);
  a.check('副本卡');a.choose(a.find('篩選卡片部位'),'頭飾');a.search('闇答萊');
  const saved=JSON.parse(JSON.stringify(a.ui.snapshot()));
  assert.deepEqual(saved.picks.slice(0,2),[{id:4601,grade:'地獄Ⅴ',copies:3},{id:4197,grade:'改⁵',copies:1}]);
  const b=controls();
  b.ui.restore(saved);
  assert.equal(b.sheet.open,true);
  assert.deepEqual(b.calls,[a.calls.at(-1)]);
  assert.deepEqual(b.ui.snapshot(),saved);
  assert.equal(b.shown(),1);
  assert.equal(b.find('闇答萊屍卡片等級').value,'12');
  assert.equal(b.find('闇答萊屍卡片張數').value,'3');
  b.find('清除篩選').events.click();
  assert.equal(b.find('勾選波利之王卡片').checked,true);
  assert.equal(b.find(card(4441).name+'等級').value,'3');
  b.find('移除全部卡片').events.click();
  assert.equal(b.find('勾選波利之王卡片').checked,false);
  assert.ok(b.ui.snapshot().picks.every(p=>!p.copies));
});

test('還原清單不會載入全部卡片，處於隱藏分頁時等可見才復位，忽略失效資料',()=>{
  class Observer{observe(){} disconnect(){}}
  const source=['search','loadout'].map(name=>readFileSync(new URL('../site/'+name+'.js',import.meta.url),'utf8')).join('\n');
  const c=controls(runInNewContext(source+'\nHansCards.mount',{IntersectionObserver:Observer}));
  let visible=false;
  c.list.getClientRects=()=>visible?[{}]:[];
  c.ui.restore(null);
  c.ui.restore({open:true,top:1217,shown:72,picks:[
    null,{id:4601,grade:'地獄Ⅵ',copies:2},{id:94441,grade:'補償卡',copies:2},
    {id:999999,grade:'原卡',copies:1},{id:4197,grade:'改⁵',copies:1.2},
    {id:4601,grade:'地獄Ⅴ',copies:2},{id:4601,grade:'原卡',copies:1}
  ],slot:'失效部位',set:'失效套裝',categories:[null,'無效']});
  assert.equal(c.shown(),72);
  assert.equal(c.list.scrollTop,0);
  assert.equal(c.ui.snapshot().top,1217);
  visible=true;
  c.ui.restorePanels();
  assert.equal(c.list.scrollTop,1217);
  assert.deepEqual(JSON.parse(JSON.stringify(c.ui.snapshot())).picks,[{id:4601,grade:'地獄Ⅴ',copies:2}]);
  c.search('闇答萊');
  assert.equal(c.ui.snapshot().top,0);
  assert.equal(c.find('勾選闇答萊屍卡片').checked,true);
});

test('試算孔位沿用圖鑑原卡尺寸和圖號，補償卡共用圖但保留自己的卡號',()=>{
 const {cards}=extract(world,{all:true});
 assert.equal(cards.length,483);
 for(const c of cards){
   const art=world.cards.find(x=>x.id===(c.id===94441?4441:c.id));
   assert.deepEqual(c.art,[art.id,...art.image]);
 }
});
