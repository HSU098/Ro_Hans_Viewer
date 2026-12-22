import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const redirect=read('index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
const pages={'atlas.html':'世界圖鑑','boss.html':'王卡圖鑑','skills.html':'職業技能','updates.html':'版本記錄'};

function checkDestination(suffix,file){
 const base=new URL('https://example.test/Ro_Hans_Viewer/');
 const {search,hash}=new URL(suffix,base);
 const destinations=[];
 const location={search,hash,replace:target=>destinations.push(new URL(target,base).href)};
 runInNewContext(redirect,{location,URLSearchParams});
 assert.deepEqual(destinations,[new URL(file+search+hash,base).href],suffix||'首頁');
}

test('首頁預設開啟世界圖鑑，保留圖鑑分頁、詳情及篩選條件',()=>{
 for(const suffix of ['','?v=1','#stages','#bosses','#cards','#cards/4419','#cards?q=水晶龍&slot=盔甲']){
   checkDestination(suffix,'atlas.html');
 }
});

test('舊公告書籤會開啟獨立的版本記錄頁',()=>{
 for(const suffix of ['#news','#news/0.28.36-preview','#news?q=卡片'])checkDestination(suffix,'updates.html');
});
test('舊版王卡連結及獨立篩選參數仍開啟王卡圖鑑',()=>{
 for(const suffix of ['#card-4419','#filters','?q=水晶龍','?chapter=第二章','?rarity=MVP','?slot=盔甲',
   '?tag=控制','?sort=id','?page=2','?q=水晶龍&slot=盔甲&tag=控制#card-4419']){
   checkDestination(suffix,'boss.html');
 }
});

test('四頁主導覽順序與入口一致，僅標記當前頁，站名連回世界圖鑑',()=>{
 for(const file of ['index.html',...Object.keys(pages)]){
   const html=read(file);
   const nav=html.match(/<nav aria-label="主導覽">([\s\S]*?)<\/nav>/)?.[1];
   assert.ok(nav,file);
   const links=[...nav.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)].map(([,attrs,label])=>[
     attrs.match(/href="([^"]+)"/)?.[1],label,attrs.match(/aria-current="([^"]+)"/)?.[1]
   ]);
   assert.deepEqual(links,Object.entries(pages).map(([page,label])=>[
     './'+page,label,page===file?'page':undefined
   ]),file);
   assert.ok(html.includes('href="./favicon.svg"')&&html.includes('rel="apple-touch-icon"'));
   if(file==='index.html')continue;
   assert.ok(html.includes('class="section-label"'));
   assert.match(html,/<link rel="stylesheet" href="\.\/navigation\.css\?v=[a-f0-9]{12}">/);
   assert.match(html,/<a class="brand" href="\.\/atlas\.html"/);
 }
});
