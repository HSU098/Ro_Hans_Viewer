// Only normalized player-card values. Never execute downloaded code.
import {scores} from './cards035.mjs';
export const indices=id=>[0,...(+id===4143?[1,2,3,4,5,7,8,9,10,11]:[]),6,17,18,19,20,21,12,13,14,15,16,16];
export function extract036(m,s,w){
 const raw=m.slice(m.indexOf('"cap":{"4113":')+6);
 const cap=JSON.parse(raw.match(/^\{(?:"\d+":\{[^{}]+\},?)+\}/)[0]);
 applyLimits(w,cap);
 const raid=w.cards.filter(c=>c.raidStage);
 if(raid.length!==15||!s.includes('["maxHpPct",1.5]')||!s.includes('DM=[6.3,8.4,10.5,12.6,14,16.8]')||
 !m.includes('[0,12,13,14,15,16,16][c.diff]'))throw Error('副本卡對照表異動');
 // The first full mechanism table is for players. Do not merge the
 // mercenary copy, whose field names can be identical.
 function parameters(id){
   const key='"'+id+'":[{';
   for(let pos=m.indexOf(key);pos!==-1;pos=m.indexOf(key,pos+key.length)){
     let rows;
     try{rows=JSON.parse(m.slice(pos+key.length-2,m.indexOf(']',pos)+1))}
     catch{continue}
     if(rows.length===22)return rows;
   }
 }
 return Object.fromEntries(raid.map(({id})=>{
   const a=s.match(new RegExp('Me\\('+id+',"([\\w]+)","(\\w+)",\\[([^\\]]+)\\]'));
   if(!a)throw Error('副本卡基礎欄位待確認 #'+id);
   const raw=[...a[3].matchAll(/(\w+)\((-?[\d.]+)\)/g)]
     .filter(x=>x[1]!=='RO_CMB').map(x=>[x[1],Number(x[2])]);
   const scores=[...m.matchAll(new RegExp('"'+id+'":(\\[[\\d.,]+\\])','g'))]
     .filter(x=>x[1].split(',').length===22).map(x=>JSON.parse(x[1]));
   if(scores.length!==(specs[id]?2:0))throw Error('副本卡評分待確認 #'+id);
   return [id,{raw,scores,params:parameters(id)}];
 }));
}
const labels={la:'護甲',Ue:'最大 HP',Ls:'最大 HP',Ks:'詠唱速度',aa:'急速',Y:'傷害',ca:'減傷',ga:'移動速度',ua:'閃避',Lt:'對頭目與不死系傷害',ja:'技能範圍',Ee:'暴擊率',mt:'每秒回復 HP',ON:'穿透機率',za:'暴擊傷害'};
const specs={4143:['red','heal'],4145:['cut'],4456:['red','dmg'],4534:['chance','mult'],4601:['per'],4980:['chance','mult'],4983:['heal'],4985:['mult','boss']};
const fields={4145:['cut'],4456:['dmg'],4534:['chance','mult'],4601:['per'],4980:['chance','mult'],4985:['boss','mult']};
const floors={4143:60,4145:42,4456:36,4534:36,4985:48};
// Keep publisher cap messages separate from equality between neighboring grades.
export function applyLimits(w,cap){
 const limits={};
 for(const c of w.cards){
   const r=w.levels.rows[c.id],table=cap[c.id];
   if(!r||!table)continue;
   const ix=c.raidStage?indices(c.id):[0,1,2,3,4,5,7,8,9,10,11];
   for(const i of w.levels.tiers[r.levels].keys()){
     const msg=table[ix[i]]?.[0];
     if(msg)(limits[c.id]??={})[i]=msg;
   }
 }
 w.levels.limits=limits;
}
export function apply036(w,rows,old=false){
 const rates={};
 for(const c of w.cards.filter(c=>c.raidStage)){
   const id=c.id,row=rows[id],r=w.levels.rows[id],mvp=c.rarity==='MVP',ix=indices(id);
   const scales=[1,...(id===4143?[1.5,2,2.5,3,3.5,7,11.9,17.85,23.205,27.86]:[]),4.2,
     ...(mvp?[8.4,14.28,21.42,27.846,33.432]:[8.4,12.6,16.8,21,25.2]),6.3,8.4,10.5,12.6,14,16.8];
   const start=scales.length-12;
   const factor=(k,i)=>!old&&id===4143&&k==='Ls'&&i>=start?1.5:1;
   if(!row.raw.length||!!specs[id]!==!!row.params||ix.length!==w.levels.tiers[r.levels].length)throw Error('副本卡資料不完整 '+id);
   const stats=row.raw.map(([k,v])=>{
     if(!labels[k])throw Error(k);
     const abs=['la','Ue','mt'].includes(k);
     return [labels[k]+' +#'+(abs||['Ks','aa'].includes(k)?'':'%'),scales.map((t,i)=>+(v*t*factor(k,i)*(abs?1:100)).toFixed(6))];
   });
   const treasure=specs[id]?['尋寶率 +3%']:[];
   c.stats=[...stats.map(([t,a])=>t.replace('#',a[0])),...treasure];
   r.stats=[[...stats.map(a=>a[0]),...treasure].join('、'),...stats.map(a=>a[1])];
   if(specs[id]){
     const desc=id===4145?'【蠅王之觸】每 8 秒，下一個施放的技能冷卻減少 #%':r.effect[0];
     r.effect=[desc,...specs[id].map(k=>ix.map(n=>+(row.params[n][k]*(id===4985||id===4534&&k==='mult'?1:100)).toFixed(2)))];
     let j=0;
     c.effect=desc.replace(/#/g,()=>r.effect[++j][0]);
     if(fields[id])rates[id]=Object.fromEntries(fields[id].map(k=>[k,ix.map(n=>row.params[n][k])]));
   }
   w.gs.rows[id]=scales.map((t,i)=>{
     if(i<start&&id===4143)return w.gs.rows[id][i]; // unchanged world grades
     const raw=row.raw.map(([k,v])=>[k,v*factor(k,i)]);
     const bonus=row.scores.length?row.scores:[Array(22).fill(0),Array(22).fill(0)];
     return scores({raw,scores:bonus},t,ix[i],i===0?1:3,false,i>=start?(floors[id]??(mvp?30:20)):0);
   });
 }
 return rates;
}
