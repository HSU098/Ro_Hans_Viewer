// Validate the two public game tables without evaluating any downloaded code.
// Keep only the numeric settings needed for a single-skill prediction.
function objectAt(text,start){
  if(start<0||text[start]!=='{')throw Error('職業增幅資料位置待確認');
  let depth=0,quoted=false;
  for(let i=start;i<text.length;i++){
    const ch=text[i];
    if(quoted&&ch==='\\'){i++;continue}
    if(ch==='"')quoted=!quoted;
    if(quoted)continue;
    if(ch==='{')depth++;
    if(ch==='}'&&!--depth)return JSON.parse(text.slice(start,i+1));
  }
  throw Error('職業增幅資料不完整');
}
export function publicJobSettings(text){
  const forge=objectAt(text,text.indexOf('{"sets":{"mage":["firebolt"'));
  if(forge.match!==0||forge.clamp!==1.75||Object.keys(forge.sets).length!==5||
     Object.values(forge.sets).flat().length!==33)throw Error('指定魔法鍛造條件異動');
  const jobs={};
  const modes=o=>Object.keys(o).filter(k=>o[k]===1);
  let count=0;
  for(const m of text.matchAll(/RO_JB\.reg\((?=\{"job":")/g)){
    const j=objectAt(text,m.index+m[0].length);
    if(!/^[a-z_]+$/.test(j.job)||Object.hasOwn(jobs,j.job))throw Error('職業或重複登錄待確認');
    const entries={};
    for(const r of j.rows){
      const id=r.skill;
      if(!/^[a-z0-9_]+$/.test(id)||Object.hasOwn(entries,id))throw Error('技能增幅來源待確認');
      const row={modes:modes(r.modes).filter(k=>j.modes[k]===1)};
      for(const [field,n] of Object.entries({coef:r.coefMul,mob:r.mobMul,boss:r.bossTbl,world:r.wbMul})){
        if(n!==1)row[field]=n;
      }
      if(r.hits)row.hits=[r.hits.from,r.hits.to];
      if(r.cdCut)row.cd=r.cdCut;
      if(r.dynMax)row.dynamic=r.dynMax;
      if(r.bd)row.boundless={mob:r.bd.mobMul,boss:r.bd.bossTbl,scale:r.bd.c};
      if(Object.keys(r.clamp||{}).length)row.scale=r.clamp;
      if(r.consts.length)row.changes=r.consts.map(x=>[x.kind,x.from,x.to]);
      if(r.cost||r.home||r.returns||r.raidMaxTargets||r.fx||r.castCut)row.other=true;
      entries[id]=row;
      count++;
    }
    jobs[j.job]={scale:j.clamp,cap:j.cap,combinations:!!j.advCombo,entries};
  }
  if(count!==321||Object.keys(jobs).length!==37)throw Error('職業增幅 37 職、321 筆基準異動');
  return {spells:forge.sets,jobs:JSON.parse(JSON.stringify(jobs))};
}
