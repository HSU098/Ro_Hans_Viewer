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
test('各頁載入切換功能，王卡圖鑑與世界圖鑑共用透明圖像及 GS 元件',()=>{
 for(const f of ['boss','atlas','skills','updates']){
   const html=read(f+'.html');
   assert.match(html,/href="\.\/theme\.css\?v=[a-f0-9]{12}"/);
   assert.match(html,/src="\.\/theme\.js\?v=[a-f0-9]{12}"/);
   assert.equal((html.match(/id="theme-toggle"/g)||[]).length,1);
   assert.doesNotMatch(html,/精選王卡|精選卡片/);
   if(f==='skills'||f==='updates')continue;
   assert.match(html,/src="\.\/portraits\.js\?v=[a-f0-9]{12}"/);
   assert.match(html,/src="\.\/gs\.js\?v=[a-f0-9]{12}"/);
   assert.match(html,/id="card-groups" class="card-groups/);
   if(f==='atlas')for(const key of ['card-chapters','card-slots','card-effects'])assert.ok(html.includes('id="'+key+'" class="card-groups'));
   else for(const key of ['chapter','rarity','slot','tag'])assert.ok(html.includes('id="'+key+'" class="card-groups'));
 }
 assert.match(read('theme.css'),/html\[data-theme="light"\]/);
 assert.doesNotMatch(read('boss.html'),/透明怪物|id="images"/);
});
