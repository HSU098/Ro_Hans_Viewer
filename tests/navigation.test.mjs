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

test('四頁共用頁首、橫幅三列和緊接其後的第一組工具',()=>{
 const firstTool={
   'atlas.html':'id="tabs"','boss.html':'id="filters"',
   'skills.html':'class="skill-sections"','updates.html':'id="search"'
 };
 let header;
 for(const [file,title] of Object.entries(pages)){
   const html=read(file);
   const styles=[...html.matchAll(/<link rel="stylesheet" href="\.\/(.*?)\?v=/g)];
   assert.equal(styles.at(-1)[1],'navigation.css',file);
   const menu=html.match(/<header>([\s\S]*?)<\/header>/)[1].replace(' aria-current="page"','').replace(/\s+/g,' ');
   header??=menu;
   assert.equal(menu,header,file);
   const main=html.slice(html.indexOf('<main>'),html.indexOf('</main>')).replace(/\s+/g,' ');
   const layout=main.match(/^<main> <div class="[^"]*\bsite-banner"><div class="wrap"> (.*?) <\/div><\/div> <div class="wrap[^"]*"> (<[^>]+>)/);
   assert.ok(layout,file);
   assert.match(layout[1],/^<div class="section-label"[^>]*>.*?<\/div> <h1>.*?<\/h1> <p class="section-meta"[^>]*>.*?<\/p>$/,file);
   assert.equal(layout[1].match(/<h1>(.*?)<\/h1>/)[1].replace(/<\/?span>/g,''),title,file);
   assert.ok(layout[2].includes(firstTool[file]),file);
 }
});

test('共用橫幅保留捲軸空間，桌機與手機沿用同一組圖片、下緣和工具區定位',()=>{
 const css=read('navigation.css').replace(/\s+/g,'');
 assert.match(css,/:root\{[^}]*scrollbar-gutter:stable/);
 assert.match(css,/main>\.site-banner::before\{background:url\("\.\/art\/valley\.png"\)/);
 assert.match(css,/main>\.site-banner>\.wrap\{[^}]*padding:var\(--banner-top\)0var\(--banner-foot\)/);
 assert.match(css,/main>\.site-banner\+\.wrap\{[^}]*margin-top:calc\(-1\*var\(--banner-overlap\)\)/);
 assert.match(css,/\.skill-sections\{[^}]*position:sticky/);
 assert.doesNotMatch(css,/\.(mast|hero|boss-tools)\b/);
});

test('世界圖鑑與技能分頁共用圓角、間距、陰影及深淺色選中樣式',()=>{
 const css=read('navigation.css').replace(/\s+/g,'');
 const tabs=':is(#tabs,.skill-sections)';
 const rule=selector=>css.split(selector+'{')[1]?.split('}')[0]??'';
 const frame=rule(tabs);
 for(const key of ['padding:var(--section-tabs-padding)','border-radius:','box-shadow:','min-height:var(--section-tabs-height)']){
   assert.ok(frame.includes(key),key);
 }
 assert.match(rule(tabs+'a'),/min-height:var\(--section-tab-height\).*font-weight:700/);
 assert.match(rule(tabs+'a[aria-current]'),/background:#ffda89;color:#39251d;box-shadow:inset/);
 const light='html[data-theme="light"]'+tabs;
 assert.match(rule(light),/background:var\(--panel\).*box-shadow:var\(--lift\)/);
 assert.match(rule(light+'a[aria-current]'),/background:var\(--blue\);color:white;box-shadow:inset/);
 assert.match(css,/scroll-margin-top:calc\(var\(--section-tabs-height\)/);
});
