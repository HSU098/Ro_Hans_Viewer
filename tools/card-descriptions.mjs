// Select only card data from the verified HANS public builds. Never execute game code.
import {indices} from './cards036.mjs';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
const file=new URL('../docs/card-descriptions.json',import.meta.url);
function check(ok,msg){if(!ok)throw Error('卡片敘述待確認 · '+msg)}
// Read a JSON object, respecting quoted braces in the translated descriptions.
function object(text,start){
 check(start>=0&&text[start]==='{','找不到文字表');
 let depth=0,quoted=false;
 for(let i=start;i<text.length;i++){
   if(quoted&&text[i]==='\\'){i++;continue}
   if(text[i]==='"')quoted=!quoted;
   if(quoted)continue;
   if(text[i]==='{')depth++;
   if(text[i]==='}'&&!--depth)return JSON.parse(text.slice(start,i+1));
 }
 throw Error('文字表不完整');
}
function pack(values){
 const parts=values.map(x=>x.split(/(\d+(?:\.\d+)?)/));
 const fields=[];
 let template='';
 for(let i=0;i<parts[0].length;i++){
   const col=parts.map(p=>p[i]);
   if(col.every(x=>x===col[0]))template+=col[0];
   else if(i%2===1&&col.every(x=>x!==undefined)){
     template+='#';fields.push(col.map(Number));
   }else return ['#',values];
 }
 if(parts.some(p=>p.length!==parts[0].length))return ['#',values];
 const packed=fields.length?[template,...fields]:template;
 for(const [i,value] of values.entries()){
   let n=0;
   check(template.replaceAll('#',()=>fields[n++][i])===value,'逐階文字不一致');
 }
 return packed;
}
// Match card IDs, keeping stage-drop records separate from the overview overview.
// The latter has its own fx fields but is not a per-stage loot description.
export function cardSources(main,world){
 const stage=new Map(),overview=new Map();
 const ids=new Set(world.cards.map(c=>c.id));
 for(const hit of main.matchAll(/\{"id":\d+,"(mob|slot)":[^{}]+?\}/g)){
   let o;try{o=JSON.parse(hit[0])}catch{continue}
   if(!ids.has(o.id)||!/[\u4e00-\u9fff]/.test(o.name))continue;
   const table=hit[1]==='mob'?stage:Object.hasOwn(o,'axis')&&o.fx?overview:null;
   if(!table)continue;
   if(table.has(o.id)&&table.get(o.id))check(!o.fx||o.fx===table.get(o.id),o.id+' 掉落文字有不同版本');
   if(!table.get(o.id))table.set(o.id,o.fx||'');
 }
 const audit=world.cards.map(({id,name})=>({
   id,name,stage:stage.get(id)??null,overview:overview.has(id)
 }));
 check(stage.size===75&&audit.filter(c=>c.stage).length===59&&overview.size===69,'關卡及卡片總覽欄位');
 return audit;
}
export function descriptions(main,soul,w){
 const start=main.indexOf('"ft":{"4019"');
 check(start>=0&&main.includes('P.ft[tk][L]')&&main.includes('P.fb[n] || nh')&&main.includes('String(+(+p[k] * 100).toFixed(2))')&&main.includes('String(+(+p[k]).toFixed(2))'),'說明格式有變動');
 const table=(name,back=false)=>{
   const key='"'+name+'":',i=back?main.lastIndexOf(key,start):main.indexOf(key,start);
   check(i>=0&&Math.abs(start-i)<160000,name);
   return object(main,i+key.length);
 };
 const ft=table('ft'),ha=table('ha'),fb=table('fb'),ea=table('ea'),ds=table('ds');
 const lk=table('lk',true),ss=table('ss',true),mc=table('mc'),wk=table('wk');
 const i=soul.indexOf('const RO_CMB=');check(i>=0,'RO_CMB');
 const T=object(soul,soul.indexOf('const T={',i)+8),sets=object(soul,soul.indexOf('},ST={',i)+5);
 const pori=soul.match(/"zh":"(波利的好奇心：[^"]+)"/)?.[1];
 const gift=soul.match(/"zh":"(【墮落祈禱】低 HP（40% 以下）時傷害 \+16%；尋寶率 \+2\.4%[^"]+)"/)?.[1];
 check(pori&&gift&&soul.includes('id:94441,base:4441'),'波利或補償卡');
 const params={};
 for(const row of main.matchAll(/"(\d+)":(\[\{[^\]]+\}\])/g)){
   if(!T[row[1]]||params[row[1]])continue;
   let data;try{data=JSON.parse(row[2])}catch{continue}
   if(data.length===22)params[row[1]]=data; // player table precedes mercenary data
 }
 // The ten cards with empty detail templates have full base descriptions in stage drops.
 const dropText=new Map(cardSources(main,w).map(c=>[c.id,c.stage?.match(/；(【.+)$/u)?.[1]]));
 const rows={};
 for(const c of w.cards){
   const id=c.id,base=ha[id],key=ft[id]?id:fb[id]||base;
   const level=w.levels.rows[id],labels=level?w.levels.tiers[level.levels]:['補償卡'];
   const slots=c.raidStage?indices(id):[0,1,2,3,4,5,7,8,9,10,11].slice(0,labels.length);
   check(slots.length===labels.length&&(id===94441||soul.includes('Me('+id+',')),id);
   const card=T[id]||T[base],template=ft[key]?.[0];
   const extras=[ea[id]?.[0]?.join('、'),lk[id]?.[0],wk[id]?.[0],mc[id]?.[0]].filter(Boolean);
   const source=id===4001||id===94441?'fixed':template?'full':card?.zh?'short':ea[id]?'armor':card?.tag?'member':'stats';
   function fill(text,v){
     const p=(params[id]||params[base])?.[v];
     return text.replace(/\{(\w+)(%?)\}/g,(_,k,pct)=>{
       check(Number.isFinite(p?.[k]),id+'/'+v+'/'+k);
       return Number((p[k]*(pct?100:1)).toFixed(2))+pct;
     });
   }
   const texts=slots.map(v=>{
     switch(source){
       case 'fixed':return id===4001?pori:gift;
       case 'armor':return extras[0];
       case 'member':return '套裝成員：'+card.s.map(k=>'【'+sets[k].zh+'】').join('');
       case 'short':return card.zh[v];
       case 'full':{
         const treasure=ds[id]||ds[base];
         return fill(template,v)+(treasure?'；尋寶率 +'+treasure+'%':'');
       }
       default:return '';
     }
   });
   check(texts.every(t=>typeof t==='string'&&!/[{}<>#]/.test(t)&&(!c.effect||t)),id+' 文字');
   if(source==='armor')extras.shift();
   const baseText=source==='short'?dropText.get(id):null;
   const rule=dropText.get(id)?.match(/（PVP 類傷害減半(?:、控場不生效)?）$/u)?.[0];
   if(dropText.get(id)&&source==='full'){
     const original=texts[0].split('；尋寶率')[0];
     check(dropText.get(id)===original+(rule||'')||dropText.get(id)===texts[0],id+' 關卡與原卡特效不符');
   }
   if(source==='short')check(baseText&&baseText.split('】')[0]===texts[0].split('】')[0],id+' 原卡掉落說明');
   const set=ss[key]?.[0];
   rows[id]={source,text:pack(texts),...(rule?{rule}:{}),...(baseText?{baseText}:{}),...(extras.length?{extras}:{}),...(set?{set:pack(slots.map(v=>fill(set,v)))}:{})};
 }
 return {version:w.version,rows};
}
export function readDescriptions(world){
 const data=JSON.parse(readFileSync(file,'utf8'));
 check(data.version===world.version&&Object.keys(data.rows).length===world.cards.length&&world.cards.every(c=>data.rows[c.id]),'卡號或版號');
 return data;
}
export function checkDescriptions(main,soul,world){
 check(isDeepStrictEqual(descriptions(main,soul,world),readDescriptions(world)),'公開敘述已變動');
}
