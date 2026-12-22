'use strict';

const HansCards=(()=>{
  const labels={general:'傷害',elite:'對頭目與菁英傷害',undead:'對頭目與不死系傷害'};
  const keys=Object.keys(labels);
  const names={general:'全域',elite:'頭目與菁英',undead:'頭目與不死系'};
  const laps=['原卡','改','改²','改³','改⁴','改⁵'];

  // Only read unconditional stat lines. Card skills, set bonuses and GS are separate.
  function extract(world){
    const tiers=[...world.levels.tiers,['補償卡']];
    const cards=[];
    for(const {id,name,slot,stats} of world.cards){
      const row=world.levels.rows[id];
      const tier=row?.levels??tiers.length-1;
      const template=row?.stats??stats.join('、');
      const card={id,name,slot,tier};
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
    return {tiers,cards};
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
    const fields=make('div','hl-fields');
    const name=make('label',null,'卡片名稱');
    const picker=make('select');
    const gradeLabel=make('label',null,'卡片等級');
    const level=make('select');
    const preview=make('p','hl-preview');
    const list=make('ul','hl-list');
    const totals=make('div','hl-totals');
    totals.setAttribute('role','status');
    const selected=new Map();
    const byId=new Map(data.cards.map(c=>[String(c.id),c]));
    const tierNames=data.tiers.map(labels=>labels.map(label=>
      label==='原卡'&&labels.includes('副本')&&!labels.includes('改')?'原卡':grade(label)
    ));
    const groups=new Map();
    option(picker,'','選擇卡片（'+data.cards.length+' 張）');
    for(const card of data.cards){
      if(!groups.has(card.slot)){
        const group=make('optgroup');
        group.label=card.slot;
        groups.set(card.slot,group);
        picker.append(group);
      }
      option(groups.get(card.slot),card.id,card.name);
    }
    const add=button('加入',()=>{
      const card=byId.get(picker.value);
      if(!card||add.disabled)return;
      selected.set(card.id,{card,index:Number(level.value)});
      refresh();
      picker.focus();
    });
    name.append(picker);
    gradeLabel.append(level);
    fields.append(name,gradeLabel,add);
    const note=make('p','hl-note','只計卡片常駐的三類增傷，同類相加。對頭目時兩項特攻皆生效。每張卡限列一次，不驗證裝備欄位或使用權限，也不計觸發效果與套裝。');
    sheet.append(summary,fields,preview,list,totals,note);
    root.replaceChildren(sheet);

    function showGrade(){
      const card=byId.get(picker.value);
      const entry=card&&selected.get(card.id);
      const index=Number(level.value);
      const unchanged=entry?.index===index;
      add.disabled=!card||unchanged;
      add.textContent=unchanged?'已加入':entry?'更新等級':'加入';
      preview.textContent=card?card.slot+' · '+format(values(card,index)):'';
    }
    function showCard(){
      level.replaceChildren();
      const card=byId.get(picker.value);
      if(card){
        tierNames[card.tier].forEach((label,i)=>option(level,i,label));
        level.value=String(selected.get(card.id)?.index??0);
      }else option(level,'','請先選卡');
      level.disabled=!card||data.tiers[card.tier].length<2;
      showGrade();
    }
    function refresh(notify=true){
      list.replaceChildren();
      for(const {card,index} of selected.values()){
        const item=make('li');
        const info=make('div',null,card.name+' · '+tierNames[card.tier][index]);
        info.append(make('small',null,format(values(card,index))));
        const remove=button('移除',()=>{
          selected.delete(card.id);
          refresh();
          picker.focus();
        });
        remove.setAttribute('aria-label','移除'+card.name);
        item.append(info,remove);
        list.append(item);
      }
      const sums=total(selected.values());
      count.textContent=selected.size?'已加入 '+selected.size+' 張':'尚未加入';
      totals.replaceChildren();
      for(const key of keys){
        const el=make('div',null,names[key]);
        el.append(make('strong',null,'+'+sums[key]+'%'));
        totals.append(el);
      }
      showGrade();
      if(notify)onChange(sums);
    }
    picker.addEventListener('change',showCard);
    level.addEventListener('change',showGrade);
    showCard();
    refresh(false);
  }
  return {extract,mount,grade,values,total};
})();
if(typeof module==='object'&&module.exports)module.exports=HansCards;
