// Data projections only. Never evaluate the game bundles.
export function extract035(main,soul){
 const wk=JSON.parse(main.match(/"wk":(\{"4019":\[4146,[^}]+\})/)[1]);
 const ids=JSON.parse(main.match(/"mna":(\[4019,[\d,]+\])/)[1]);
 const names=[...soul.matchAll(/"Aberrant [^"]+":"(異●[^"]+)"/g)].map(m=>m[1]);
 if(ids.length!==30||names.length!==15||Object.keys(wk).length!==15)throw Error('卡片清單需重核');
 const rows={};
 for(const id of ids){
   const levels=[0,1,2,3,4,5,7,8,9];
   const grade=a=>levels.map(i=>a[i]);
   const values=grade(JSON.parse(main.match(new RegExp('"'+id+'":(\\[\\{[^\\]]+\\}\\])'))[1]));
   const text=grade(JSON.parse(soul.match(new RegExp('"'+id+'":\\{"zh":(\\[[^\\]]+\\])'))[1]));
   const [,monster,slot,stats]=soul.match(new RegExp('Me\\('+id+',"([\\w]+)","(\\w+)",\\[([^\\]]+)\\]'));
   const raw=[...stats.matchAll(/(\w+)\((-?[\d.]+)\)/g)].filter(m=>m[1]!=='RO_CMB').map(m=>[m[1],Number(m[2])]);
   const scores=[...main.matchAll(new RegExp('"'+id+'":(\\[[\\d.,]+\\])','g'))].filter(m=>m[1].split(',').length===22).map(m=>grade(JSON.parse(m[1])));
   rows[id]={name:wk[id]?undefined:names.shift(),monster,slot,raw,text,values,link:wk[id],scores};
 }
 return rows;
}

const weights={Ls:180,Lt:70,ja:100,Y:250,ua:220,Ee:180,Js:120,la:4,aa:250,ca:250,Ue:.25,mt:12,ga:120,IA:80,za:50,mn:30,Fn:60};
const labels={Y:'傷害',ua:'閃避',Ee:'暴擊率',Js:'命中暈眩機率',la:'護甲',aa:'急速',ca:'減傷',Ue:'最大 HP',mt:'每秒回復 HP',ga:'移動速度',IA:'中毒、燃燒與流血傷害',za:'暴擊傷害',mn:'Zeny',Fn:'經驗值',Sp:'INT',ON:'穿透機率',Ks:'詠唱速度'};
const places={armor:'盔甲',accessory:'飾品',garment:'披風',headgear:'頭飾',shield:'盾',weapon:'武器',shoes:'鞋'};
const factors=[1,1.5,2,2.5,3,3.5,7,10.5,14];
// HANS Ti / CMG, normalized to a single card, before any build or set bonuses.
export function scores(row,scale,i,chapter,mini,floor=mini?20:0){
 const [D,H,C,c,m,V,R,f,hp,hit,dot]=chapter===3?[2,1,.5,.5,2.2,.3,90,.3,7000,2000,.2]:
 chapter===2?[1.6,.7,.3,.3,1.9,.2,50,.2,3960,400,.1]:[1.3,.4,.2,.15,1.7,.1,20,.1,1600,60,0];
 const dr=r=>r>0?.85*r/(r+40):r/100,g=x=>1+x/(1+x/2),log=Math.log;
 return [0,1,2].map(job=>{
   let raw=0,model=0;
   for(const [key,base] of row.raw){
     const x=base*scale,w=weights[key]??({Sp:job===2?3:1,ON:job===1?150:60,Ks:job===2?180:40})[key];
     raw+=x*w;
     const term={Ls:log(1+x/2.8),Lt:.4*log(1+x/1.4),ja:.5*log(g(.4+x)/g(.4)),Y:log(1+x/D),aa:.9*log(1+x/(1+H)),Ks:(job===2?.6:.15)*log(1+x/(1+C)),
       Ee:log((1+Math.min(1,c+x)*(m-1+5*Math.max(0,c+x-1)))/(1+c*(m-1))),
       za:log(1+c*x/(1+c*(m-1))),ua:log((1-f)/(1-Math.min(.5,f+x))),Js:.25*x,
       ga:.5*log(g(V+x)/g(V)),la:x<hit?log(hit/(hit-x)):.5,ca:log((1-dr(R))/(1-dr(R+100*x))),
       ON:(job===1?.6:.24)*x,IA:log(1+.3*x/(1+.3*dot)),mt:log(1+40*x/hp),
       Ue:log(1+x/(chapter===1?1000:chapter===2?1800:2500)),Sp:x*w/250};
     model+=term[key]??0;
   }
   const v=Math.max(Math.max(0,Math.round(raw))+Math.round(row.scores[0][i]),Math.max(0,Math.round(model*250))+Math.round(row.scores[1][i]),Math.round(floor*scale));
   return v>0&&v<20*scale?v+Math.round((20*scale-v)/4):v;
 });
}
export function apply035(w,rows){
 const mechanisms={};
 for(const [key,row] of Object.entries(rows)){
   const id=+key,monsterId=row.monster.replace(/^ab_/,'');
   let card=w.cards.find(c=>c.id===id);
   if(row.name){
     const original=w.cards.find(c=>c.monster===monsterId);
     if(!original)throw Error(monsterId);
     const stats=row.raw.map(([k,v])=>{
       const abs=['mt','Sp','la'].includes(k),suffix=abs||k==='aa'?'':'%';
       const a=factors.map(t=>k==='Sp'?Math.round(v*t):+Math.abs(v*t*(abs?1:100)).toFixed(5));
       return [labels[k]+' '+(v<0?'−':'+')+'#'+suffix,a];
     });
     const r={id,name:row.name,slot:places[row.slot],monster:row.monster,monsterId,rarity:'小王',chapters:original.chapters,sources:[],
       stats:stats.map(([t,a])=>t.replace('#',a[0])),sets:[],notes:['異●卡片 · 一般關卡掉落。可重複插入，機制按最高卡等與張數計算。'],dropRate:'待確認',image:[300,400]};
     if(!card)w.cards.push(card=r);else Object.assign(card,r);
     w.levels.rows[id]={levels:0,stats:[stats.map(a=>a[0]).join('、'),...stats.map(a=>a[1])]};
   }else{
     const source=w.cards.find(c=>c.id===row.link[0]);
     if(!source)throw Error(key);
     card.notes=[...card.notes.filter(t=>!t.startsWith('V0.35.0')), 'V0.35.0 · '+source.name+'的部分效果（公告標示每張 25%）。依卡等累加指定數值，不代替套裝成員。'];
   }
   const scale=card.rarity==='小王'?factors:[1,1.5,2,2.5,3,3.5,7,9.1,11.2];
   const chapter=row.name?1:Math.min(...card.chapters);
   w.gs.rows[id]=scale.map((s,i)=>scores(row,s,i,Math.min(3,chapter+(i>=3?1:0)),!row.name&&card.rarity==='小王'));
   card.effect=row.text[0];
   w.levels.rows[id].effect=['#',row.text];
   mechanisms[id]={name:row.text[0].split('】')[0].slice(1),values:row.values,link:row.link??null};
 }
 w.cards.sort((a,b)=>a.id-b.id);
 w.card035=mechanisms;
}
