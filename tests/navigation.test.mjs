import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import guide from '../site/guide.js';

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const redirect=read('index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
const pages={'atlas.html':'冒險圖鑑','boss.html':'王卡圖鑑','sets.html':'冒險圖鑑','skills.html':'職業技能','equipment.html':'冒險圖鑑','myths.html':'迷思專區','updates.html':'版本記錄'};

const menu=Object.fromEntries(Object.entries(pages).filter(([page])=>!['boss.html','sets.html','equipment.html'].includes(page)));
function checkDestination(suffix,file){
 const base=new URL('https://example.test/Ro_Hans_Viewer/');
 const {search,hash}=new URL(suffix,base);
 const destinations=[];
 const location={search,hash,replace:target=>destinations.push(new URL(target,base).href)};
 runInNewContext(redirect,{location,URLSearchParams});
 assert.deepEqual(destinations,[new URL(file+search+hash,base).href],suffix||'首頁');
}

test('底部捷徑預設與主選單一致，原有王卡與裝備捷徑仍可保留',()=>{
 assert.deepEqual(guide.clean({}).nav,Object.keys(menu).map(name=>name.split('.')[0]));
 const nav=['atlas','boss','skills','equipment'];
 assert.deepEqual(guide.clean({nav}).nav,nav);
});
test('首頁預設開啟冒險圖鑑，保留圖鑑分頁、詳情及篩選條件',()=>{
 for(const suffix of ['','?v=1','#stages','#bosses','#cards','#cards/4419','#cards?q=水晶龍&slot=盔甲']){
   checkDestination(suffix,'atlas.html');
 }
});

test('舊公告書籤會開啟獨立的版本記錄頁',()=>{
 for(const suffix of ['#news','#news/0.28.36-preview','#news?q=卡片'])checkDestination(suffix,'updates.html');
});
test('卡片套裝入口保留編號與篩選條件，優先於舊版王卡查詢參數',()=>{
 for(const suffix of ['#sets','#sets/S9','#sets?q=南海三王','?q=巨鱷&slot=武器#sets/S9','?page=2#sets/S9?chapter=6']){
   checkDestination(suffix,'sets.html');
 }
 checkDestination('#sets-other','atlas.html');
 checkDestination('?slot=武器#sets-other','boss.html');
});
test('裝備圖鑑連結保留詳情與篩選，網址的查詢條件不會誤導到王卡圖鑑',()=>{
 for(const suffix of ['#equipment','#equipment/123','#equipment?q=長劍','?slot=武器&page=2#equipment/123']){
   checkDestination(suffix,'equipment.html');
 }
 checkDestination('#equipment-other','atlas.html');
});
test('舊版王卡連結及獨立篩選參數仍開啟王卡圖鑑',()=>{
 for(const suffix of ['#card-4419','#filters','?q=水晶龍','?chapter=第二章','?rarity=MVP','?slot=盔甲',
   '?tag=控制','?sort=id','?page=2','?q=水晶龍&slot=盔甲&tag=控制#card-4419']){
   checkDestination(suffix,'boss.html');
 }
});

test('七個入口共用四項主導覽，僅標記當前頁，站名連回冒險圖鑑',()=>{
 for(const file of ['index.html',...Object.keys(pages)]){
   const html=read(file);
   const nav=html.match(/<nav aria-label="主導覽">([\s\S]*?)<\/nav>/)?.[1];
   assert.ok(nav,file);
   const links=[...nav.matchAll(/<a\b([^>]*)>(.*?)<\/a>/g)].map(([,attrs,label])=>[
     attrs.match(/href="([^"]+)"/)?.[1],label,attrs.match(/aria-current="([^"]+)"/)?.[1]
   ]);
   assert.deepEqual(links,Object.entries(menu).map(([page,label])=>[
     './'+page,label,page===(['boss.html','sets.html','equipment.html'].includes(file)?'atlas.html':file)?'page':undefined
   ]),file);
   assert.ok(html.includes('href="./favicon.svg"')&&html.includes('rel="apple-touch-icon"'));
   if(file==='index.html')continue;
   assert.ok(html.includes('class="section-label"'));
   assert.match(html,/<link rel="stylesheet" href="\.\/navigation\.css\?v=[a-f0-9]{12}">/);
   assert.match(html,/<a class="brand" href="\.\/atlas\.html"/);
 }
});

test('首頁和七個入口共用單一主畫面 App，首次啟動與普通圖鑑連結可區分',()=>{
 const app=JSON.parse(read('manifest.webmanifest'));
 const base=new URL('https://example.test/Ro_Hans_Viewer/');
 const manifest=new URL('manifest.webmanifest',base);
 const start=new URL(app.start_url,manifest);
 // Manifest IDs use the start URL origin. Scope and start URLs use the manifest URL.
 assert.equal(new URL(app.id,start.origin).href,base.href);
 assert.equal(new URL(app.scope,manifest).href,base.href);
 assert.equal(start.href,new URL('atlas.html?launch=home',base).href);
 assert.equal(app.display,'standalone');
 assert.equal(app.lang,'zh-Hant-TW');
 for(const file of ['index.html',...Object.keys(pages)]){
   const head=read(file).split('</head>')[0];
   const links=[...head.matchAll(/<link rel="manifest" href="([^"]+)">/g)];
   assert.equal(links.length,1,file);
   assert.equal(new URL(links[0][1],new URL(file,base)).href,manifest.href,file);
   const meta=Object.fromEntries([...head.matchAll(/<meta name="([^"]+)" content="([^"]+)">/g)].map(m=>[m[1],m[2]]));
   assert.equal(meta['mobile-web-app-capable'],'yes',file);
   assert.equal(meta['apple-mobile-web-app-capable'],'yes',file);
   assert.equal(meta['apple-mobile-web-app-title'],app.short_name,file);
   assert.equal(meta['apple-mobile-web-app-status-bar-style'],'default',file);
   assert.equal(meta['theme-color'],app.theme_color,file);
   assert.match(meta.viewport,/viewport-fit=cover/,file);
 }
 assert.ok(app.icons.some(i=>i.src==='./touch-icon.png'&&i.sizes==='180x180'&&i.type==='image/png'));
 assert.ok(app.icons.some(i=>i.src==='./favicon.svg'&&i.sizes==='any'&&i.type==='image/svg+xml'));
 const png=readFileSync(new URL('../site/touch-icon.png',import.meta.url));
 assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[180,180]);
});

test('七頁共用頁首、橫幅三列和緊接其後的第一組工具',()=>{
 const firstTool={
   'atlas.html':'id="tabs"','boss.html':'id="filters"','sets.html':'id="tabs"',
   'skills.html':'class="skill-sections"','equipment.html':'id="tabs"','myths.html':'id="myth-topics"','updates.html':'id="tabs"'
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

test('主導覽四欄，320px 仍保留完整字級及觸控高度',()=>{
 const css=read('navigation.css').replace(/\s+/g,'');
 const cols=Object.keys(menu).length;
 const rules=[...css.matchAll(/#site-menunav\{[^}]*grid-template-columns:repeat\((\d+),([^;]+)\);gap:(\d+)px/g)];
 assert.deepEqual(rules.map(([,count])=>Number(count)),[cols,cols,cols,cols]);
 assert.ok(rules.slice(-2).every(([, ,track])=>track==='minmax(0,1fr)'));
 assert.match(css,/#site-menunav\{grid-area:2\/1\/3\/-1;/);
 assert.match(css,/#site-menunava\{[^}]*min-height:var\(--control-height\);padding:0;font-size:inherit;[^}]*white-space:nowrap/);
 const mobile=css.split('@media(max-width:720px){')[1];
 const width=Number(mobile.match(/--site-width:(\d+)%/)[1])/100;
 assert.match(mobile,/--control-height:44px/);
 const phone=mobile.match(/@media\(max-width:(\d+)px\)\{#site-menunav\{[^}]*font-size:clamp\((\d+)px/);
 const desktopFont=Number(css.match(/#site-menunav\{[^}]*font-size:(\d+)px/)[1]);
 const split=Number(phone[1]),phoneFont=Number(phone[2]);
 assert.ok(split>=430&&split<720);
 assert.ok(phoneFont>=13&&desktopFont>=14);
 for(const viewport of [320,360,390,430,split,split+1,720]){
   const [,,,gap]=rules.at(viewport<=split?-1:-2),count=cols;
   const available=((viewport-15)*width-(count-1)*gap)/count;
   const font=viewport<=split?phoneFont:desktopFont;
   for(const label of Object.values(menu))assert.ok(available>=label.length*font+2,viewport+'px '+label);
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
 assert.ok(css.includes('.skills-pagenav:is(#tabs,.skill-sections){grid-template-columns:1fr1.35fr1fr}'));
 assert.ok(css.includes('#calc-steps:not([hidden]){display:grid;grid-column:1/-1;grid-template-columns:repeat(6,minmax(0,1fr))'));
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

test('空白首頁只接受本專案已知的進度頁，舊連結仍可指定目的地',()=>{
 const base=new URL('https://example.test/Ro_Hans_Viewer/');
 for(const [last,suffix,target] of [
   ['myths','','myths.html'],['skills','','skills.html'],['updates','','updates.html'],['atlas','','atlas.html'],
   ['../other','','atlas.html'],['https://example.org','','atlas.html'],
   ['skills','#cards','atlas.html#cards'],['skills','?q=BOSS','boss.html?q=BOSS']
 ]){
   const start=new URL(suffix,base),dest=[],reads=[];
   const location={href:start.href,search:start.search,hash:start.hash,replace:url=>dest.push(new URL(url,base).href)};
   runInNewContext(redirect,{location,URL,URLSearchParams,localStorage:{getItem(key){reads.push(key);return last}}});
   assert.deepEqual(dest,[new URL(target,base).href]);
   assert.deepEqual(reads,suffix?[]:['hans-progress-v1:/Ro_Hans_Viewer/:last','hans-guide-v1:/Ro_Hans_Viewer/']);
 }
});

test('指定首頁只接受本專案分頁，明確指定的卡片連結優先',()=>{
  for(const [home,hash,expected] of [['atlas','','atlas.html'],['equipment','','equipment.html'],
    ['../other','','skills.html'],['boss','#cards/4430','atlas.html#cards/4430']]){
    const base='https://example.test/Ro_Hans_Viewer/';
    const location={href:base+hash,search:'',hash,replace:url=>{location.result=url}};
    runInNewContext(redirect,{location,URL,URLSearchParams,localStorage:{getItem:key=>key.endsWith(':last')?'skills':JSON.stringify({home})}});
    assert.equal(location.result,'./'+expected);
  }
});

test('圖鑑三個頁面共用六項導覽，副本與關卡分列，職業技能分成兩層',()=>{
 for(const file of ['atlas.html','sets.html','equipment.html']){
   const nav=read(file).match(/<nav id="tabs"[^>]*>(.*?)<\/nav>/s)[1];
   const tabs=[...nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]*)<small>(\d+)<\/small>/g)];
   assert.deepEqual(tabs.map(t=>t[2]),['卡片','卡片套裝','裝備','副本','關卡','怪物']);
   assert.deepEqual(tabs.map(t=>Number(t[3])),[483,32,918,11,98,500]);
   assert.deepEqual(tabs.map(t=>t[1].replace('./atlas.html','')),['#cards','./sets.html','./equipment.html','#raids','#stages','#monsters']);
 }
 const [main,steps]=read('skills.html').match(/<nav class="skill-sections"[^>]*>([\s\S]+?)<\/nav>/)[1].split('<div id="calc-steps"');
 const names=part=>[...part.matchAll(/<a [^>]+>(?:<b>\d<\/b>)?([^<]+)<\/a>/g)].map(m=>m[1]);
 assert.deepEqual(names(main),['技能圖鑑','輸出試算(停更)','計算說明']);
 assert.deepEqual(names(steps),['職業','天賦','裝備','插卡','能力值','預估DPS']);
});
