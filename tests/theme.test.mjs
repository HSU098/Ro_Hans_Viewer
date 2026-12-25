import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');

function loadTheme({value,light=false,blocked=false}={}){
 const events={},bar={},root={dataset:{},style:{}},svg={},label={};
 const on=(type,fn)=>events[type]=fn;
 const button={addEventListener:on,setAttribute(k,v){this[k]=v},querySelector:s=>s==='svg'?svg:label};
 const media={matches:light,addEventListener:on};
 const window={matchMedia:()=>media,addEventListener:on};
 const document={documentElement:root,querySelector:()=>bar,getElementById:()=>button,addEventListener:on};
 const localStorage={
   getItem(key){if(blocked)throw Error('unavailable');assert.equal(key,'hans-viewer-theme');return value},
   setItem(key,v){if(blocked)throw Error('unavailable');assert.equal(key,'hans-viewer-theme');value=v}
 };
 runInNewContext(read('theme.js'),{document,window,localStorage});
 assert.ok(root.dataset.theme);
 events.DOMContentLoaded();
 return {events,button,media,root,label,saved:()=>value};
}
test('共用背景主題依系統、手動選擇、跨頁及跨分頁套用',()=>{
 const t=loadTheme({light:true});
 assert.equal(t.root.dataset.theme,'light');
 assert.equal(t.label.textContent,'深色');
 t.media.matches=false;t.events.change();
 assert.equal(t.root.dataset.theme,'dark');
 t.events.click();
 assert.equal(t.saved(),'light');
 assert.equal(t.button['aria-label'],'切換至深色背景');
 t.events.change();
 assert.equal(t.root.dataset.theme,'light');
 assert.equal(loadTheme({value:t.saved()}).root.dataset.theme,'light');
 t.events.storage({key:'hans-viewer-theme',newValue:'dark'});
 assert.equal(t.root.dataset.theme,'dark');
 t.events.storage({key:'hans-boss-cards-v1',newValue:'light'});
 assert.equal(t.root.dataset.theme,'dark');
});
test('儲存功能停用仍可切換主題，忽略無效值',()=>{
 assert.equal(loadTheme({value:'other'}).root.dataset.theme,'dark');
 const t=loadTheme({blocked:true});
 t.events.click();
 assert.equal(t.root.dataset.theme,'light');
 assert.equal(t.saved(),undefined);
});
test('主畫面 App 的安全區域涵蓋四項導覽、彈窗及橫向配點區',()=>{
 const css=read('navigation.css').replace(/\s+/g,'');
 const app=css.split('html.app-standalone{')[1];
 assert.ok(app);
 for(const edge of ['top','bottom','left','right'])assert.ok(app.includes('env(safe-area-inset-'+edge+',0px)'));
 // The measured header already includes the upper inset. Sticky offsets use it once.
 assert.ok(app.includes('.app-standalonebody>header{padding-top:var(--safe-top)}'));
 assert.ok(app.includes('.app-standalonebody{padding-bottom:var(--safe-bottom)}'));
 assert.match(css,/\.app-ready:is\(#tabs,\.skill-sections\)\{position:sticky;top:var\(--app-height,56px\)/);
 assert.ok(app.includes(':is(#site-menu,main>.wrap,main>.site-banner>.wrap,dialog){max-width:calc(100%-2*var(--safe-side)-16px)'));
 assert.ok(app.includes('inset:var(--safe-top)0var(--safe-bottom)'));
 assert.ok(app.includes('100dvh-var(--safe-top)-var(--safe-bottom)'));
 assert.ok(app.includes('.app-standalone#site-menu{--control-height:44px}'));
 assert.ok(app.includes('.app-standalone#site-menunav{grid-template-columns:repeat(4,minmax(0,1fr))}'));
 assert.ok(app.includes('@media(max-height:500px){.app-standalone#talents.tal-box{position:static}'));
});
test('卡片搜尋聚焦時沿用主題底色，保留游標與文字對比',()=>{
 const shared=read('card-ui.css'),theme=read('theme.css');
 const focus=shared.match(/\.card-catalog \.query:focus-within\{([^}]+)\}/)[1];
 assert.doesNotMatch(focus,/background/);
 assert.match(focus,/border-color/);
 assert.match(shared,/\.hg-sheet\.card-catalog \.query input\[type="search"\]\{background:transparent;color:var\(--ink\)/);
 assert.match(shared,/\.filter-actions \.reset\{[^}]*color:var\(--muted\)/);
 assert.match(read('atlas.css'),/\@media\(max-width:720px\)\{\s*#filters:not\(\.folded\) #card-show\{display:none\}/);
 assert.match(theme,/html\[data-theme="light"\] :is\(\.query,select,option\)\{background:var\(--panel\)/);
 assert.match(theme,/html\[data-theme="light"\] \.query input\{color:var\(--ink\)/);
});
test('各頁載入切換功能，王卡圖鑑與世界圖鑑共用透明圖像、GS 與卡片元件',()=>{
 for(const f of ['atlas','boss','sets','skills','equipment','myths','updates']){
   const html=read(f+'.html');
   assert.match(html,/href="\.\/theme\.css\?v=[a-f0-9]{12}"/);
   assert.match(html,/src="\.\/theme\.js\?v=[a-f0-9]{12}"/);
   assert.equal((html.match(/id="theme-toggle"/g)||[]).length,1);
   assert.doesNotMatch(html,/精選王卡|精選卡片/);
   if(f!=='boss'&&f!=='atlas')continue;
   assert.match(html,/src="\.\/portraits\.js\?v=[a-f0-9]{12}"/);
   assert.match(html,/src="\.\/gs\.js\?v=[a-f0-9]{12}"/);
   assert.match(html,/src="\.\/card-ui\.js\?v=[a-f0-9]{12}"/);
   assert.match(html,/href="\.\/card-ui\.css\?v=[a-f0-9]{12}"/);
   assert.match(html,/href="\.\/card-tools\.css\?v=[a-f0-9]{12}"/);
   const script=html.indexOf('./card-ui.js?');
   assert.ok(script>html.indexOf('./gs.js?')&&script<html.indexOf(f==='boss'?'./catalog.js?':'./atlas.js?'));
   assert.match(html,/id="card-groups" class="card-groups/);
   assert.doesNotMatch(html,/id="rarity"|卡冊稀有度|aria-controls="rarity /);
   if(f==='atlas')for(const key of ['card-chapters','card-slots','card-effects'])assert.ok(html.includes('id="'+key+'" class="card-groups'));
   else for(const key of ['chapter','slot','tag'])assert.ok(html.includes('id="'+key+'" class="card-groups'));
 }
 assert.match(read('theme.css'),/html\[data-theme="light"\]/);
 assert.doesNotMatch(read('boss.html'),/透明怪物|id="images"/);
});
test('兩個圖鑑的四個下拉選單置於篩選表單下方、收藏頁籤和檢視按鈕之間',()=>{
 for(const f of ['atlas','boss']){
   const html=read(f+'.html');
   const form=html.match(/<form id="filters"[\s\S]*?<\/form>/)[0];
   assert.doesNotMatch(form,/<select\b|role="radiogroup"|id="grade-branches"/);
   assert.match(form,/id="fold-filters"[^>]*aria-expanded="true"/);
   const bar=html.match(/<div id="card-bar"[^>]*>[\s\S]*?<div class="views">[\s\S]*?<\/div>/)[0];
   assert.ok(html.indexOf(bar)>html.indexOf(form));
   assert.match(bar,/class="tabs".*id="starred".*class="card-tools".*class="views".*id="grid".*id="list"/s);
   const selectors=Array.from(bar.matchAll(/<label[^>]*><span>([^<]+)<\/span><select id="([^"]+)" aria-label="([^"]+)"/g),
     ([,label,id,accessible])=>{assert.equal(label,accessible);return [id,label]});
   assert.deepEqual(selectors,[['lap','周目／強化'],['difficulty','副本難度'],['gs-job','GS 類型'],['sort','排序']]);
   for(const [id] of selectors)assert.equal(html.split('id="'+id+'"').length,2);
 }
});
