'use strict';

const HansAttributes=(()=>{
  const labels={str:'力量',agi:'敏捷',vit:'體質',int:'智力',dex:'靈巧',luk:'幸運'};
  const keys=Object.keys(labels);
  const within=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;

  // HANS v0.28.42 uses the level before each level-up and the stat before each raise.
  function budget(level,rebirth=0){
    if(!within(level,1,99)||!within(rebirth,0,15))return null;
    let points=48+75*rebirth;
    for(let lv=1;lv<level;lv++)points+=3+Math.floor(lv/5);
    return points;
  }
  function nextCost(value){
    return within(value,1,299)?2+Math.floor((value-1)/10):null;
  }
  const totals=[null,0];
  for(let n=1;n<300;n++)totals.push(totals[n]+nextCost(n));
  const cost=value=>within(value,1,300)?totals[value]:null;
  function maxValue(available){
    if(!Number.isInteger(available)||available<0)return null;
    let n=1;
    while(n<300&&cost(n+1)<=available)n++;
    return n;
  }
  function allocation(values){
    if(!values||!within(values.rebirth,0,15))return null;
    const total=budget(values.level,values.rebirth);
    if(total===null||keys.some(key=>cost(values[key])===null))return null;
    const spent=keys.reduce((sum,key)=>sum+cost(values[key]),0);
    return {total,spent,left:total-spent};
  }
  function mount(root,onChange){
    const make=(tag,cls,text)=>{
      const el=root.ownerDocument.createElement(tag);
      if(cls)el.className=cls;
      if(text!=null)el.textContent=text;
      return el;
    };
    const number=(label,min,max,value)=>{
      const input=make('input');
      Object.assign(input,{type:'number',inputMode:'numeric',min,max,step:1,value});
      input.setAttribute('aria-label',label);
      input.addEventListener('input',refresh);
      return input;
    };
    const button=(text,label,action)=>{
      const el=make('button',null,text);
      el.type='button';
      el.setAttribute('aria-label',label);
      el.addEventListener('click',action);
      return el;
    };
    const details=make('details','ha-sheet');
    const summary=make('summary',null,'屬性配點');
    const snapshot=make('span');
    summary.append(snapshot);
    const setup=make('div','ha-setup');
    const rebirth=make('select');
    for(let n=0;n<=15;n++){
      const option=make('option',null,n+' 轉');
      option.value=String(n);
      rebirth.append(option);
    }
    rebirth.addEventListener('change',refresh);
    const level=number('基本等級',1,99,99);
    const turns=make('label',null,'轉生次數');
    const levels=make('label',null,'基本等級 1–99');
    turns.append(rebirth);
    levels.append(level);
    const balance=make('div','ha-balance');
    const status=make('strong');
    status.setAttribute('role','status');
    const progress=make('progress');
    progress.setAttribute('aria-label','已使用的素質點數');
    balance.append(status,progress);
    setup.append(turns,levels,balance);

    const grid=make('div','ha-grid');
    const rows={};
    for(const key of keys){
      const name=key.toUpperCase()+' '+labels[key];
      const row=make('div','ha-stat');
      const info=make('div','ha-info');
      const note=make('span');
      info.append(make('b',null,name),note);
      const controls=make('div','ha-controls');
      const input=number(name,1,300,1);
      const change=value=>{input.value=value;refresh()};
      const minus=button('−',name+' 減 1',()=>change(input.valueAsNumber-1));
      const plus=button('＋',name+' 加 1',()=>change(input.valueAsNumber+1));
      const max=button('配滿',name+' 使用可分配的點數',()=>{
        const points=allocation(read());
        if(!points)return;
        const n=maxValue(points.left+cost(input.valueAsNumber));
        if(n!==null)change(n);
      });
      controls.append(minus,input,plus,max);
      row.append(info,controls);
      grid.append(row);
      rows[key]={input,minus,plus,max,note};
    }
    const actions=make('div','ha-actions');
    const apply=make('input');
    apply.type='checkbox';
    apply.addEventListener('change',refresh);
    const use=make('label');
    use.append(apply,'套用到輸出試算');
    const reset=button('重置六圍','重置六圍至 1',()=>{
      for(const key of keys)rows[key].input.value=1;
      refresh();
    });
    actions.append(use,reset);
    const hint=make('p','ha-hint','六圍從 1 起，單項上限 300。每轉生一次多 75 點。STR、INT、DEX 自配超過 99 的部分，對 ATK 或 MATK 的加成減半。');
    details.append(summary,setup,grid,hint,actions);
    root.replaceChildren(details);

    function read(){
      const values={level:level.valueAsNumber,rebirth:Number(rebirth.value)};
      for(const key of keys)values[key]=rows[key].input.valueAsNumber;
      return values;
    }
    function render(){
      const values=read();
      const points=allocation(values);
      const valid=!!points&&points.left>=0;
      const enabled=apply.checked&&valid;
      const levelValid=within(values.level,1,99);
      level.setAttribute('aria-invalid',String(!levelValid));
      snapshot.textContent=valid
        ? values.rebirth+' 轉 · Lv. '+values.level+' · '+(enabled?'已套用':'未套用')
        : '請檢查配點 · 未套用';
      balance.classList.toggle('ha-error',!valid);
      status.textContent=!levelValid?'請填入 1 至 99 的整數等級'
        : !points?'六圍請填入 1 至 300 的整數'
        : !valid?'超出 '+(-points.left)+' 點，調整後才能套用'
        : '剩餘 '+points.left+' 點 · 已用 '+points.spent+' / '+points.total;
      progress.hidden=!valid;
      if(valid){
        progress.max=points.total;
        progress.value=points.spent;
      }
      for(const key of keys){
        const n=values[key],price=nextCost(n),used=cost(n);
        const {input,plus,minus,max,note}=rows[key];
        input.setAttribute('aria-invalid',String(used===null));
        note.textContent=used===null?'請填 1–300':('已用 '+used+' · '+(price===null?'已達上限':'下次 '+price+' 點'));
        minus.disabled=used===null||n<=1;
        plus.disabled=!valid||price===null||price>points.left;
        max.disabled=!points||points.left+used<0||(valid&&plus.disabled);
      }
      return enabled?values:null;
    }
    function refresh(){onChange(render())}
    render();
    return {
      snapshot:()=>({...read(),apply:apply.checked,open:details.open}),
      restore(saved){
        // Over-budget plans remain editable, but render() never applies them.
        if(!allocation(saved))return;
        level.value=saved.level;
        rebirth.value=String(saved.rebirth);
        for(const key of keys)rows[key].input.value=saved[key];
        apply.checked=saved.apply===true;
        details.open=saved.open===true;
        refresh();
      }
    };
  }
  return {budget,cost,nextCost,maxValue,allocation,mount};
})();
if(typeof module!=='undefined')module.exports=HansAttributes;
