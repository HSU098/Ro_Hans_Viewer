'use strict';

// Each allocation belongs to one job. Its parent and successor have separate budgets.
function createTalentRules(trees,jobs){
  const extended=new Set(['ninja','gunslinger','super_novice']);
  const ranks=new Map(jobs.map(job=>[job.id,job.stage]));
  const cap=id=>!ranks.has(id)?0:extended.has(id)||ranks.get(id)===3?70:50;
  const key=(branch,id)=>branch+':'+id;
  const family=path=>path?.includes('.')?path.slice(0,path.lastIndexOf('.')):null;
  const entries=new Map();
  for(const [job,branches] of Object.entries(trees)){
    const nodes=new Map();
    branches.forEach((branch,i)=>{
      for(const node of branch.nodes)nodes.set(key(i,node.id),{node,branch:i});
    });
    entries.set(job,nodes);
  }

  // Only earlier rows count. Mutually exclusive paths contribute the capacity
  // of the largest alternative, so a branch with a short first row remains usable.
  const gates=new Map();
  function gate(job,branch,row){
    const id=job+':'+branch+':'+row;
    if(gates.has(id))return gates.get(id);
    let capacity=0;
    const groups=new Map();
    for(const node of trees[job]?.[branch]?.nodes??[]){
      if(node.row>=row)continue;
      const group=family(node.path);
      if(group===null){capacity+=node.max;continue}
      if(!groups.has(group))groups.set(group,new Map());
      const paths=groups.get(group);
      paths.set(node.path,(paths.get(node.path)??0)+node.max);
    }
    for(const paths of groups.values())capacity+=Math.max(...paths.values());
    const required=Math.min(row*5,capacity);
    gates.set(id,required);
    return required;
  }
  function spentBefore(job,branch,row,points){
    let total=0;
    for(const n of trees[job]?.[branch]?.nodes??[]){
      if(n.row<row)total+=points[key(branch,n.id)]??0;
    }
    return total;
  }
  function total(points){
    return Object.values(points).reduce((sum,value)=>sum+value,0);
  }
  function validate(job,points,budget=cap(job)){
    const nodes=entries.get(job);
    if(!nodes||!ranks.has(job))return '職業天賦資料待確認';
    if(!points||typeof points!=='object'||Array.isArray(points))return '配點格式錯誤';
    if(!Number.isInteger(budget)||budget<0||budget>cap(job))return '此職業最多可分配 '+cap(job)+' 點';
    let spec;
    const paths=new Map(),active=[];
    for(const [id,count] of Object.entries(points)){
      if(!nodes.has(id))return '找不到這個天賦';
      const {node,branch}=nodes.get(id);
      if(!Number.isInteger(count)||count<0)return '天賦點數須為非負整數';
      if(count>node.max)return '「'+node.name+'」最多可點 '+node.max+' 點';
      if(!count)continue;
      if(ranks.get(job)>=2&&spec!==undefined&&spec!==branch){
        return '本轉只能專精一棵樹，請先重置本轉配點';
      }
      spec=branch;
      const group=family(node.path);
      if(group!==null){
        const k=key(branch,group);
        if(paths.has(k)&&paths.get(k)!==node.path)return '同組路線只能擇一，請先退回另一條路線的點數';
        paths.set(k,node.path);
      }
      active.push({node,branch});
    }
    if(total(points)>budget)return '本職業的可用點數不足';
    for(const {node,branch} of active){
      for(const req of node.req??[]){
        const id=key(branch,req);
        const prior=nodes.get(id)?.node;
        if(!prior)return '前置天賦待確認';
        if((points[id]??0)<prior.max)return '「'+node.name+'」需先點滿「'+prior.name+'」'+prior.max+' 點';
      }
      const need=gate(job,branch,node.row);
      const have=spentBefore(job,branch,node.row,points);
      if(have<need)return '第 '+(node.row+1)+' 排需先在同樹前排投入 '+need+' 點，還差 '+(need-have)+' 點';
    }
    return '';
  }
  function check(job,branch,id,points,budget=cap(job)){
    const k=key(branch,id);
    return validate(job,{...points,[k]:(points[k]??0)+1},budget);
  }
  return {cap,gate,spentBefore,total,validate,check};
}
if(typeof module==='object'&&module.exports)module.exports=createTalentRules;
