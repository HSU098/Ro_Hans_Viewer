'use strict';

const HansCards=(()=>{
  const labels={general:'傷害',elite:'對頭目與菁英傷害',undead:'對頭目與不死系傷害'};
  const keys=Object.keys(labels);
  const names={general:'全域',elite:'頭目與菁英',undead:'頭目與不死系'};
  const laps=['原卡','改','改²','改³','改⁴','改⁵'];

  // Only read unconditional stat lines. Card skills, set bonuses and GS are separate.
  function extract(world){
    const {cardCategory,cardCategories}=require('./gs.js');
    const tiers=[...world.levels.tiers,['補償卡']];
    const cards=[];
    for(const source of world.cards){
      const {id,name,slot,stats}=source;
      const row=world.levels.rows[id];
      // Only the confirmed compensation card has a single, ungraded value.
      if(!row&&id!==94441)continue;
      const tier=row?.levels??tiers.length-1;
      const template=row?.stats??(id===94441?stats.join('、'):null);
      if(!template||!tiers[tier]?.length)continue;
      const card={id,name,slot,tier,category:cardCategory(source)};
      let column=1;
      for(const line of (typeof template==='string'?template:template[0]).split('、')){
        const first=column;
        column+=line.split('#').length-1;
        const key=keys.find(k=>line.startsWith(labels[k]+' '));
        if(!key)continue;
        const match=/^\S+ \+(#|\d+(?:\.\d+)?)%$/.exec(line);
        const grades=tiers[tier];
        if(!match||card[key])throw new Error('無法解析增傷卡片 '+id);
        const values=match[1]==='#'?template[first]:grades.map(()=>Number(match[1]));
        if(!Array.isArray(values)||values.length!==grades.length||!values.every(Number.isFinite)){
          throw new Error('增傷等級不完整 '+id);
        }
        card[key]=values;
      }
      if(keys.some(k=>card[k]))cards.push(card);
    }
    return {tiers,cards,categories:cardCategories.filter(category=>cards.some(c=>c.category===category))};
  }

  function grade(label){
    const lap=laps.indexOf(label);
    if(lap>=0)return '一二三四五六'[lap]+'周目（'+label+'）';
    if(label.startsWith('地獄'))return '地獄 '+(label.slice(2).normalize('NFKC')||'I');
    return label;
  }
  function values(card,index){
    return Object.fromEntries(keys.map(k=>[k,card[k]?.[index]??0]));
  }
  function total(entries){
    const sum={general:0,elite:0,undead:0};
    for(const {card,index} of entries){
      for(const k of keys)sum[k]+=card[k]?.[index]??0;
    }
    for(const k of keys)sum[k]=Number(sum[k].toFixed(6));
    return sum;
  }
  const format=stats=>keys.filter(k=>stats[k]).map(k=>names[k]+' +'+stats[k]+'%').join('、');

  function mount(root,data,onChange){
    const make=(tag,cls,text)=>{
      const el=root.ownerDocument.createElement(tag);
      if(cls)el.className=cls;
      if(text!=null)el.textContent=text;
      return el;
    };
    function option(select,value,text){
      const el=make('option',null,text);
      el.value=String(value);
      select.append(el);
    }
    function button(text,action){
      const el=make('button',null,text);
      el.type='button';
      el.addEventListener('click',action);
      return el;
    }
    const sheet=make('details','hl-sheet');
    const summary=make('summary',null,'卡片增傷');
    const count=make('span');
    summary.append(count);
    const filter=make('div','hl-filter');
    const search=make('input');
    search.type='search';
    search.placeholder='搜尋卡名、卡號或部位';
    search.setAttribute('aria-label','搜尋增傷卡片');
    const reset=button('清除篩選',()=>{
      search.value='';
      for(const box of filters.values())box.checked=false;
      updateFilter();
    });
    filter.append(search,reset);
    const groups=make('div','hl-groups');
    groups.setAttribute('role','group');
    groups.setAttribute('aria-label','卡片分類，可複選，未勾選時顯示全部');
    const filters=new Map(),rows=[],selected=new Map();
    const tierNames=data.tiers.map(labels=>labels.map(label=>
      label==='原卡'&&!labels.includes('改')?'原卡':grade(label)
    ));
    const matches=make('p','hl-matches');
    matches.setAttribute('role','status');
    const list=make('ul','hl-list');
    list.setAttribute('aria-label','可勾選的增傷卡片');
    const choices=make('div','hl-chosen');
    choices.setAttribute('role','group');
    choices.setAttribute('aria-label','已選卡片，按一下即可移除');
    const totals=make('div','hl-totals');
    totals.setAttribute('role','status');
    const note=make('p','hl-note','只列已核對常駐增傷的 '+data.cards.length+' 張卡。每張限選一次，同類增傷相加，對頭目時兩項特攻皆生效。卡片等級待確認、觸發效果、套裝與鎧甲防禦屬性均未計入。未驗證裝備欄位與使用權限。');
    sheet.append(summary,filter,groups,matches,list,choices,totals,note);
    root.replaceChildren(sheet);

    function checkbox(label,onCheck){
      const box=make('input');
      box.type='checkbox';
      box.setAttribute('aria-label',label);
      box.addEventListener('change',onCheck);
      return box;
    }
    const normalize=text=>text.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
    function updateFilter(){
      const query=normalize(search.value);
      const active=[...filters].filter(([,box])=>box.checked).map(([name])=>name);
      let shown=0;
      for(const {item,category,keywords} of rows){
        item.hidden=!!((active.length&&!active.includes(category))||!keywords.includes(query));
        if(!item.hidden)shown++;
      }
      list.scrollTop=0;
      list.hidden=!shown;
      reset.disabled=!query&&!active.length;
      matches.textContent=shown?'顯示 '+shown+' 張 · 分類可複選，勾選卡片即套用':'沒有符合的增傷卡片，請調整分類或關鍵字。';
    }
    function addRow(card){
      const item=make('li');
      const label=make('label');
      const check=checkbox('勾選'+card.name,apply);
      const copy=make('span',null,card.name);
      const detail=make('small',null,card.category+' · '+card.slot);
      const preview=make('small','hl-preview');
      copy.append(detail,preview);
      label.append(check,copy);
      const level=make('select');
      level.setAttribute('aria-label',card.name+'等級');
      tierNames[card.tier].forEach((title,i)=>option(level,i,title));
      level.value='0';
      level.disabled=tierNames[card.tier].length===1;
      function apply(){
        const index=Number(level.value);
        preview.textContent=format(values(card,index));
        if(check.checked){
          if(selected.get(card.id)?.index===index)return;
          selected.set(card.id,{card,index,check});
        }else if(!selected.delete(card.id))return;
        refresh();
      }
      level.addEventListener('change',apply);
      apply();
      item.append(label,level);
      list.append(item);
      rows.push({item,category:card.category,keywords:normalize([card.name,card.slot,card.id].join(' '))});
    }
    for(const category of data.categories){
      const cards=data.cards.filter(c=>c.category===category);
      const label=make('label');
      const check=checkbox(category,updateFilter);
      filters.set(category,check);
      label.append(check,make('span',null,category),make('small',null,cards.length));
      groups.append(label);
      for(const card of cards)addRow(card);
    }
    function refresh(notify=true){
      choices.replaceChildren();
      for(const {card,index,check} of selected.values()){
        const remove=button(card.name+' · '+tierNames[card.tier][index]+' ×',()=>{
          check.checked=false;
          selected.delete(card.id);
          refresh();
          search.focus({preventScroll:true});
        });
        remove.setAttribute('aria-label','移除'+card.name);
        choices.append(remove);
      }
      const sums=total(selected.values());
      count.textContent=selected.size?'已選 '+selected.size+' 張':'尚未選取';
      totals.replaceChildren();
      for(const key of keys){
        const el=make('div',null,names[key]);
        el.append(make('strong',null,'+'+sums[key]+'%'));
        totals.append(el);
      }
      if(notify)onChange(sums);
    }
    search.addEventListener('input',updateFilter);
    updateFilter();
    refresh(false);
  }
  return {extract,mount,grade,values,total};
})();
if(typeof module==='object'&&module.exports)module.exports=HansCards;
