'use strict';

const HansCards=(()=>{
  const labels={general:'傷害',elite:'對頭目與菁英傷害',undead:'對頭目與不死系傷害'};
  const attrs=['str','agi','vit','int','dex','luk'];
  const extended={...labels,crit:'暴擊率',critical:'暴擊傷害',repeat:'雙重施放機率',pierce:'穿透機率',haste:'急速',castHaste:'詠唱速度',...Object.fromEntries(attrs.map(k=>[k,k.toUpperCase()]))};
  const keys=Object.keys(labels);
  const names={general:'全域',elite:'頭目與菁英',undead:'頭目與不死系'};
  const laps=['原卡','改','改²','改³','改⁴','改⁵'];

  // Only read unconditional stat lines. Card skills, set bonuses and GS are separate.
  function extract(world,{all=false}={}){
    const fields=all?extended:labels;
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
      if(all){
        if([4590,4376,27328,4684].includes(id))card.setValues=row.effect[1];
        if([4367,4490].includes(id))card.setValues=row.effect.at(-1);
        // V0.31.1 appends critical scaling and stored damage to these effects.
        // Only the marked-target bonus and the daylight cap boost skill hits.
        if(id===4485)card.setValues=row.effect[4];
        if(id===4993)card.setValues=row.effect[5];
        if(source.region)card.region=source.region;
        if(source.sets?.length)card.sets=source.sets;
      }
      let column=1;
      for(const line of (typeof template==='string'?template:template[0]).split('、')){
        const first=column;
        column+=line.split('#').length-1;
        const key=Object.keys(fields).find(k=>line.startsWith(fields[k]+' '));
        if(!key)continue;
        const match=/^\S+ ([+−-])(#|\d+(?:\.\d+)?)(%?)$/.exec(line);
        const grades=tiers[tier];
        if(!match||card[key])throw new Error('無法解析增傷卡片 '+id);
        const values=match[2]==='#'?template[first]:grades.map(()=>Number(match[2]));
        if(!Array.isArray(values)||values.length!==grades.length||!values.every(Number.isFinite)){
          throw new Error('增傷等級不完整 '+id);
        }
        card[key]=values.map(x=>match[1]==='+'?x:-x);
      }
      if(all||keys.some(k=>card[k]))cards.push(card);
    }
    return {tiers,cards,...(all?{sets:world.sets}:{}),categories:cardCategories.filter(category=>cards.some(c=>c.category===category))};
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
  function bonuses(card,index){
    const out={};
    for(const k of Object.keys(extended)){
      const n=card[k]?.[index];
      if(n)out[k]=attrs.includes(k)?Math.round(n):n;
    }
    return out;
  }
  function format(stats){
    return Object.entries(stats).filter(([k,v])=>extended[k]&&v).map(([k,v])=>
      (names[k]||extended[k])+' '+(v>0?'+':'')+v+(attrs.includes(k)?'':'%')).join('、');
  }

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
    const summary=make('summary',null,'卡片與套裝');
    const count=make('span');
    summary.append(count);
    const filter=make('div','hl-filter');
    const search=make('input');
    search.type='search';
    search.maxLength=100;
    search.placeholder='搜尋卡名、卡號或套裝';
    search.setAttribute('aria-label','搜尋卡名、卡號或套裝');
    const setPick=make('select'),slotPick=make('select');
    setPick.setAttribute('aria-label','篩選卡片套裝');
    slotPick.setAttribute('aria-label','篩選卡片部位');
    option(setPick,'','全部套裝');
    for(const set of data.sets||[])option(setPick,set.id,set.name);
    option(slotPick,'','全部部位');
    const slots=new Set(data.cards.map(c=>c.slot));
    for(const slot of slots)option(slotPick,slot,slot);
    for(const pick of [slotPick,setPick])pick.addEventListener('change',updateFilter);
    const reset=button('清除篩選',()=>{
      slotPick.value=setPick.value='';
      search.value='';
      for(const box of filters.values())box.checked=false;
      updateFilter();
    });
    filter.append(search,slotPick,setPick,reset);
    const groups=make('div','hl-groups');
    groups.setAttribute('role','group');
    groups.setAttribute('aria-label','卡片分類，可複選，未勾選時顯示全部');
    const filters=new Map(),rows=[],selected=new Map();
    const maxCopies=slot=>({頭飾:12,武器:12,飾品:8,盾:5,任何部位:1})[slot]||4;
    const tierNames=data.tiers.map(labels=>labels.map(label=>
      label==='原卡'&&!labels.includes('改')?'原卡':grade(label)
    ));
    const matches=make('p','hl-matches');
    matches.setAttribute('role','status');
    const list=make('ul','hl-list');
    list.setAttribute('aria-label','可勾選的卡片');
    const choices=make('div','hl-chosen');
    choices.setAttribute('role','group');
    choices.setAttribute('aria-label','已選卡片，按一下即可移除');
    const clear=button('移除全部卡片',()=>{
      for(const row of selected.values()){row.copies=0;row.sync?.()}
      selected.clear();refresh();
    });
    const note=make('p','hl-note','勾選後可調整等級與張數。同卡按張數累計面板屬性，套裝只計一次。未列出的卡片觸發技不加入單次傷害。');
    sheet.append(summary,filter,groups,matches,list,choices,clear,note);
    root.replaceChildren(sheet);

    function checkbox(label,onCheck){
      const box=make('input');
      box.type='checkbox';
      box.setAttribute('aria-label',label);
      box.addEventListener('change',onCheck);
      return box;
    }
    const rules=typeof module==='object'&&module.exports?require('./search.js'):HansSearch;
    const normalize=rules.normalize;
    // Search all cards, but build the thousands of grade and quantity options
    // only as they approach the visible area. Reuse controls across searches.
    const batch=24;
    let filtered=[],shown=0,top=0,chosenTop=0;
    const visible=box=>sheet.open&&box.getClientRects?.().length!==0;
    list.addEventListener('scroll',()=>{if(visible(list))top=list.scrollTop});
    choices.addEventListener('scroll',()=>{if(visible(choices))chosenTop=choices.scrollTop});
    function restorePanels(){
      if(visible(list))list.scrollTop=top;
      if(visible(choices))choices.scrollTop=chosenTop;
    }
    sheet.addEventListener('toggle',restorePanels);
    const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting&&e.target===list.lastElementChild))appendBatch();
    },{root:list,rootMargin:'320px 0px'}):null;
    function appendBatch(){
      observer?.disconnect();
      const end=observer?Math.min(shown+batch,filtered.length):filtered.length;
      for(;shown<end;shown++){
        const row=filtered[shown];
        list.append(row.item??=makeRow(row));
      }
      if(shown<filtered.length)observer.observe(list.lastElementChild);
    }
    list.addEventListener('focusin',event=>{
      if(shown<filtered.length&&list.lastElementChild?.contains(event.target))appendBatch();
    });
    function updateFilter(){
      const query=rules.terms(search.value);
      const active=[...filters].filter(([,box])=>box.checked).map(([name])=>name);
      const set=data.sets?.find(s=>s.id===setPick.value);
      filtered=rows.filter(({keywords,card})=>
        (!active.length||active.includes(card.category))&&rules.matches(query,keywords,card.id)&&
        (!set||set.cards.includes(card.id))&&(!slotPick.value||slotPick.value===card.slot));
      shown=0;
      list.replaceChildren();
      appendBatch();
      top=list.scrollTop=0;
      list.hidden=!filtered.length;
      reset.disabled=!query.length&&!active.length&&!slotPick.value&&!set;
      matches.textContent=filtered.length?'顯示 '+filtered.length+' 張 · 分類可複選，勾選卡片即套用':'沒有符合的卡片，請調整分類或關鍵字。';
    }
    function makeRow(row){
      const {card}=row;
      const item=make('li');
      const label=make('label');
      const check=checkbox('勾選'+card.name,apply);
      const copy=make('span',null,card.name);
      const detail=make('small',null,card.category+' · '+card.slot);
      const preview=make('small','hl-preview');
      copy.append(detail,preview);
      label.append(check,copy);
      const controls=make('div','hl-levels');
      const quantity=make('select');
      quantity.setAttribute('aria-label',card.name+'張數');
      const max=maxCopies(card.slot);
      for(let i=1;i<=max;i++)option(quantity,i,i+' 張');
      const level=make('select');
      level.setAttribute('aria-label',card.name+'等級');
      tierNames[card.tier].forEach((title,i)=>option(level,i,title));
      level.disabled=tierNames[card.tier].length===1;
      row.sync=()=>{
        check.checked=!!row.copies;
        level.value=String(row.index);
        quantity.value=String(row.copies||1);
        preview.textContent=format(bonuses(card,row.index))||(card.sets?.length?'套裝成員':'無常駐輸出加成');
        quantity.hidden=!check.checked||max===1;
      };
      function apply(){
        const index=Number(level.value),copies=check.checked?Number(quantity.value):0;
        if(row.index===index&&row.copies===copies)return;
        row.index=index;row.copies=copies;row.sync();
        if(copies)selected.set(card.id,row);
        else if(!selected.delete(card.id))return;
        refresh();
      }
      quantity.addEventListener('change',apply);
      level.addEventListener('change',apply);
      row.sync();
      controls.append(level,quantity);
      item.append(label,controls);
      return item;
    }
    for(const category of data.categories){
      const cards=data.cards.filter(c=>c.category===category);
      const label=make('label');
      const check=checkbox(category,updateFilter);
      filters.set(category,check);
      label.append(check,make('span',null,category),make('small',null,cards.length));
      groups.append(label);
      for(const card of cards){
        rows.push({card,index:0,copies:0,keywords:normalize([card.name,card.slot,'#'+card.id,...(card.sets||[])].join(' '))});
      }
    }
    function refresh(notify=true){
      choices.replaceChildren();
      let n=0;
      for(const row of selected.values()){
        const {card,index,copies}=row;
        n+=copies;
        const remove=button(card.name+' · '+tierNames[card.tier][index]+(copies>1?' ×'+copies:'')+' ✕',()=>{
          row.copies=0;row.sync?.();
          selected.delete(card.id);
          refresh();
          search.focus({preventScroll:true});
        });
        remove.setAttribute('aria-label','移除'+card.name);
        choices.append(remove);
      }
      clear.hidden=!n;
      count.textContent=n?'已選 '+n+' 張':data.cards.length+' 張可選';
      if(notify)onChange([...selected.values()].map(({card,index,copies})=>({card,index,copies})));
    }
    function snapshot(){
      // Socket limits are applied in selection order. Store grade names so a
      // newly inserted grade cannot silently shift a saved raid difficulty.
      const picks=[...selected.values(),...rows.filter(r=>r.index&&!r.copies)].map(({card,index,copies})=>
        ({id:card.id,grade:data.tiers[card.tier][index],copies}));
      const categories=[...filters].filter(([,box])=>box.checked).map(([key])=>key);
      if(visible(list))top=list.scrollTop;
      if(visible(choices))chosenTop=choices.scrollTop;
      return {picks,categories,q:search.value,slot:slotPick.value,set:setPick.value,open:!!sheet.open,top,chosenTop,shown};
    }
    function restore(state){
      if(!Array.isArray(state?.picks))return;
      selected.clear();
      const byId=new Map(rows.map(r=>[r.card.id,r]));
      for(const row of rows)row.index=row.copies=0;
      for(const pick of state.picks.slice(0,rows.length)){
        const row=byId.get(pick?.id);
        if(!row)continue;
        const {copies}=pick,index=data.tiers[row.card.tier].indexOf(pick.grade);
        if(index<0||!Number.isInteger(copies)||copies<0||copies>maxCopies(row.card.slot))continue;
        byId.delete(pick.id);
        row.index=index;row.copies=copies;
        if(copies)selected.set(pick.id,row);
      }
      for(const row of rows)row.sync?.();
      sheet.open=state.open===true;
      search.value=typeof state.q==='string'?state.q.slice(0,100):'';
      slotPick.value=slots.has(state.slot)?state.slot:'';
      setPick.value=data.sets?.some(s=>s.id===state.set)?state.set:'';
      for(const [key,box] of filters)box.checked=Array.isArray(state.categories)&&state.categories.includes(key);
      updateFilter();
      const offset=n=>Number.isFinite(n)&&n>0&&n<1000000?n:0;
      top=offset(state.top);chosenTop=offset(state.chosenTop);
      if(top&&Number.isInteger(state.shown)){
        while(shown<Math.min(filtered.length,state.shown))appendBatch();
      }
      refresh();
      restorePanels();
    }
    search.addEventListener('input',updateFilter);
    updateFilter();
    refresh(false);
    return {snapshot,restore,restorePanels,filterSet(id){
      reset.click();setPick.value=id;sheet.open=true;updateFilter();
      setPick.focus({preventScroll:true});sheet.scrollIntoView({block:'start'});
    }};
  }
  return {extract,mount,grade,values,total,bonuses,format};
})();
if(typeof module==='object'&&module.exports)module.exports=HansCards;
