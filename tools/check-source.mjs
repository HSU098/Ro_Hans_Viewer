// Compare only the approved public version. A changed bundle requires a new static audit.
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const catalog=JSON.parse(readFileSync(new URL('../site/cards.json',import.meta.url),'utf8'));
const host='https://ro.hans-webgametw.com/';
const expected=[
  ['build/main-BNOcv2PN.hz3fa67be8.js','f3c81a3b31a8193f0798c2e49b846de422976b50be5fb7efd363bd53613b85b6'],
  ['build/soul_linker-DllBVIRO.hz3e3256ea.js','c0dc5eba05f903df637ee44435261de34d6a1d12e7c16eda3c62584af0a3920d'],
  ['assets/manifest.json?v=1b3ae686','22ac636682196ffc6688231657c82e705f95e65a7032db364df1f71b36187fd0']
];
function readPublic(path){
  // Fixed URLs. No user curl configuration, redirect following, cookie jar, or header logs.
  const proc=spawnSync(process.platform==='win32'?'curl.exe':'curl',[
    '-q','--proto','=https','--fail','--silent','--max-time','30',
    '--max-filesize','15000000','--write-out','%{http_code}',host+path
  ],{maxBuffer:16*1024*1024,windowsHide:true});
  if(proc.error)throw new Error('無法執行 curl 或回應過大');
  const status=proc.stdout.subarray(-3).toString();
  if(proc.status!==0||status!=='200'){
    throw new Error('無法讀取 '+(path||'首頁')+'，HTTP '+(/^\d{3}$/.test(status)?status:'未知'));
  }
  return proc.stdout.subarray(0,-3);
}
try{
  const homepage=readPublic('').toString('utf8');
  for(const [path] of expected.slice(0,2)){
    if(!homepage.includes(path))throw new Error('首頁資源已變更，需重新核對版本');
  }
  for(const [path,wanted] of expected){
    const bytes=readPublic(path);
    const actual=createHash('sha256').update(bytes).digest('hex');
    if(actual!==wanted)throw new Error(path+' 的 SHA-256 有變動');
    if(path.startsWith('build/main')&&!bytes.includes('HANS V'+catalog.version))throw new Error('網站與遊戲版號不符');
    if(path.startsWith('assets/')){
      const {cards}=JSON.parse(bytes.toString('utf8'));
      for(const c of catalog.cards)if(!cards[c.id]?.name)throw new Error('找不到卡片 '+c.id);
    }
    console.log(path,'SHA-256 相符');
  }
  console.log('HANS V'+catalog.version+' 與核對版本相符，未更新任何檔案。');
}catch(e){
  console.error('待確認。'+(e instanceof SyntaxError?'資源清單無法解析':e.message)+'。保留前版。');
  process.exitCode=1;
}
