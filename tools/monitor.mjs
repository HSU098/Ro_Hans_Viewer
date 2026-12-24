// Compare public files independently. Never import a live module or write back game data.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readPublic,expected,checkRelease} from './check-source.mjs';
const hash=data=>createHash('sha256').update(data).digest('hex');
const areas=['技能、公式與卡片','技能表、天賦與圖鑑','圖片路徑及裝備登錄'];
export const artwork=JSON.parse(readFileSync(new URL('./art-digests.json',import.meta.url)));
export function comparePublic(read=readPublic){
  const changes=[],unavailable=[];
  function inspect(key,fn){
    let data;
    try{data=read(key)}catch{unavailable.push(key||'首頁');return}
    try{fn(data)}catch{unavailable.push(key||'首頁')}
  }
  inspect('hans-news.json',data=>{
    const news=JSON.parse(data);
    try{checkRelease(news)}catch{changes.push('正式版號、公告或同版補充')}
  });
  inspect('',data=>{
    for(const [name] of expected.slice(0,2))if(!data.includes(name))changes.push('首頁載入檔已換版 '+name.split('-')[0]);
  });
  expected.forEach(([path,sha],i)=>inspect(path,buf=>{
    if(hash(buf)!==sha)changes.push(areas[i]);
  }));
  return {changes,unavailable};
}
export async function compareImages(paths,load=fetch){
  const changes=[],unavailable=[];
  let i=0;
  async function worker(){
    while(i<paths.length){
      const path=paths[i++];
      if(!Object.hasOwn(artwork,path)||!/^(?:icons|sprites|items|cards)\/[\w-]+\.png$/.test(path))throw Error('圖片路徑未登錄');
      try{
        const res=await load('https://ro.hans-webgametw.com/assets/'+path,{credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)});
        if(res.status!==200)throw Error();
        const buf=Buffer.from(await res.arrayBuffer());
        if(buf.readUInt32BE(0)!==0x89504e47)throw Error();
        if(hash(buf)!==artwork[path])changes.push(path);
      }catch{unavailable.push(path)}
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  return {changes,unavailable};
}
export function batch(day){
  return Object.keys(artwork).filter((_,i)=>i%7===day);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const report=comparePublic();
  const paths=process.argv.includes('--full')?Object.keys(artwork):process.argv.includes('--daily')?batch(new Date().getUTCDay()):[];
  const images=await compareImages(paths);
  console.log('HANS 公開資料 · 檢查公告、首頁、兩個資料包及素材清單 · 圖片 '+paths.length+' 張');
  for(const [key,label] of [['changes','需重新核對'],['unavailable','連線或解析失敗，待確認']]){
    const lines=[...report[key],...images[key]];
    console.log(label+' '+lines.length+' 筆');
    for(const line of lines)console.log('  '+line);
    if(lines.length)process.exitCode=1;
  }
}
