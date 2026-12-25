import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import lab from '../site/lab.js';
import guide from '../site/guide.js';
import gearModel from '../site/gear-bonus.js';
import createPlanner from '../site/talents.js';
import model from '../site/skill-model.js';
import projection from '../site/projection.js';
import createMyths from '../tools/myth-examples.mjs';
import {compile} from '../tools/build.mjs';
const read=file=>readFileSync(new URL('../site/'+file,import.meta.url));
const json=file=>JSON.parse(read(file+'.json'));
const embed=(page,id)=>JSON.parse(String(read(page+'.html')).split('id="'+id+'">')[1].split('</script>')[0]);
const db=json('skills'),w=json('world'),catalog=embed('skills','encounter-data');
const {guide:examples,myths,offline}=compile();
const compare=createMyths(examples,model);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
test('二十二個迷思都有結論，讚頌依烙印狀態標明分界，焰王分開列出燃燒、直傷與同成本效益',()=>{
  assert.equal(myths.match(/<aside class="myth-verdict">/g).length,22);
  const value=key=>Number(myths.split('data-example="'+key+'">')[1].split('</b>')[0].replaceAll(',',''));
  for(const [adMark,key] of ['noMark','cross','marked'].entries()){
    assert.equal(value(key),Number(compare.adoramus({adMark}).cross.toFixed(2)));
    assert.equal(compare.adoramus({adRepeat:value(key)-.01,adMark}).winner,'left');
    assert.equal(compare.adoramus({adRepeat:value(key)+.01,adMark}).winner,'right');
  }
  assert.equal(value('sealedTotal'),value('sealed')+value('sealedPillar'));
  near(value('pairTotal'),value('burn')+value('pillar'));
  assert.equal(value('dotBoost'),value('fullBoost'));
  assert.equal(value('mainGain'),3767.49);
  assert.equal(value('priceLimit'),2.94);
});
test('實際天賦模型與讚頌迷思範例相符，首擊不重複吃烙印，試配不改動原本點數',()=>{
  const planner=createPlanner(json('talents'),db.jobs,db.version);
  const plans=planner.readPlans({arch_bishop:{branch:0,points:{'0:s1':1}}});
  const s=db.skills.find(s=>s.id==='adoramus'),c=db.jobs.find(j=>j.id===s.job);
  const branches=planner.alternatives(plans,s.job,s);
  assert.deepEqual(branches.map(b=>b.points),[12,12]);
  for(const [adMark,mark] of ['off','after','on'].entries())for(const repeat of [0,7.5,50,100,120]){
    const {left,right}=compare.adoramus({adRepeat:repeat,adMark});
    const [a,b]=branches.map(({t},i)=>{
      const result=model.project(s,{crit:8,critical:190,haste:10,repeat},t);
      const item={s,c,t,baseJob:'acolyte',result};
      const before=projection.predict(item,{boss:false});
      const after=i?lab.withMark(item,before,mark):before;
      if(mark==='after')assert.equal(after.criticalHit,before.criticalHit);
      return after.dps;
    });
    near(a/b,left.dps/right.dps);
  }
  assert.deepEqual(plans.get(s.job).points,{'0:s1':1});
  assert.ok(planner.alternatives(new Map(),s.job,s).every(b=>!b.t.learned));
});
test('成本只比較已填正數且有提升的項目，維持原本排序資料',()=>{
  const input=[{gain:0,cost:1},{gain:9,cost:100},{gain:15},{gain:5,cost:5},{gain:5,cost:0},{gain:-5,cost:5}];
  assert.deepEqual(lab.costOrder(input),[input[3],input[1]]);
  assert.equal(input[0].gain,0);
  assert.equal(lab.delta(0,12),'+12');
  assert.equal(lab.delta(100,95),'-5（-5%）');
  assert.equal(lab.delta(null,5),'待確認');
});
test('跨頁帶入卡片以等級名稱為準，保留已配張數並拒絕不存在的難度',()=>{
  const o={cards:{picks:[]}};
  lab.addCard(o,catalog.cards,4487,'改⁵');
  o.cards.picks[0].copies=2;
  lab.addCard(o,catalog.cards,4487,'原卡');
  assert.deepEqual(o.cards.picks,[{id:4487,grade:'原卡',copies:2}]);
  assert.throws(()=>lab.addCard(o,catalog.cards,4487,'地獄Ⅴ'),/等級待確認/);
  assert.throws(()=>lab.addCard(o,catalog.cards,100),/試算資料待確認/);
});
test('帶入鍛造屬性前先檢查職業限制、雙手武器與盾牌，失敗保留原配裝',()=>{
  const gear=gearModel.create(catalog.gear),o={gear:[]};
  const sword=gear.options('武器','swordsman').find(x=>gear.isTwoHanded(x));
  const shield=gear.options('盾牌','swordsman')[0];
  lab.equip(o,gear,'swordsman',shield);
  const before=structuredClone(o);
  assert.throws(()=>lab.equip(o,gear,'swordsman',sword),/雙手武器/);
  assert.throws(()=>lab.equip(o,gear,'mage',sword),/不相容/);
  assert.deepEqual(o,before);
});
test('圖鑑裝備按部位帶入，空位直接使用，已穿戴先選擇，取消保留強化與卡片',()=>{
  const gear=gearModel.create(catalog.gear),job='arch_bishop';
  const send=(o,id,tier=10)=>lab.atlasGear(o,gear,job,catalog.gear.items,{id,values:{tier}});
  const empty={gear:[],cards:{picks:[{id:4487,grade:'改⁵',copies:1}]}};
  const [first]=send(empty,1624);
  assert.equal(first.auto,true);
  assert.equal(first.next.gear[0].tier,10);
  assert.deepEqual(empty.gear,[]);
  Object.assign(first.next.gear[0],{star:4,refine:8});
  const before=structuredClone(first.next);
  const [replace]=send(first.next,1602,8);
  assert.equal(replace.auto,false);
  assert.match(replace.label,/里奇的骷髏魔杖.*8.*4/);
  assert.equal(replace.next.gear[0].id,1602);
  assert.equal(replace.next.gear[0].tier,8);
  assert.equal(replace.next.gear[0].star,0);
  assert.deepEqual(replace.next.cards,empty.cards);
  assert.deepEqual(first.next,before);
  const rings=gear.options('飾品1',job).slice(0,3);
  const [one]=send(empty,rings[0].id),[two]=send(one.next,rings[1].id);
  assert.equal(two.auto,true);
  assert.deepEqual(send(two.next,rings[2].id).map(x=>[x.next.slot,x.auto]),[['飾品1',false],['飾品2',false]]);
});
test('圖鑑插卡依有效孔位提供新增或替換，保留其餘張數、卡等與原始快照',()=>{
  const send=(o,free,id=4017,grade='改⁵')=>lab.atlasCards(o,catalog.cards,{
    capacity:{武器:free+(o.cards.picks.length?2:0)},used:{武器:o.cards.picks.length?2:0},
    applied:o.cards.picks.length?[{card:{id:4487},slot:'武器',copies:2}]:[]
  },{id,grade});
  const empty={cards:{picks:[]}};
  assert.equal(send(empty,1)[0].auto,true);
  assert.throws(()=>send(empty,0),/無可用孔位/);
  const old={cards:{picks:[{id:4487,grade:'改⁵',copies:2},{id:4017,grade:'原卡',copies:0}]}};
  const before=structuredClone(old);
  const room=send(old,1);
  assert.equal(room.length,3);
  assert.ok(room.every(option=>!option.auto));
  assert.equal(room[0].next.cards.picks[0].copies,2);
  const full=send(old,0);
  assert.equal(full.length,2);
  assert.equal(full[0].auto,false);
  assert.deepEqual(full[0].next.cards.picks,[{id:4017,grade:'改⁵',copies:1,holes:[1]},{id:4487,grade:'改⁵',copies:1,holes:[2]}]);
  assert.match(full[1].label,/第 2 孔/);
  const [change]=send(old,0,4487,'原卡');
  assert.equal(change.auto,false);
  assert.deepEqual(change.next.cards.picks.find(p=>p.id===4487),{id:4487,grade:'原卡',copies:2,holes:[1,2],grades:['原卡','改⁵']});
  assert.throws(()=>send(old,0,4487),/相同卡片/);
  assert.throws(()=>send(old,1,4017,'改⁵+5'),/待確認/);
  assert.deepEqual(old,before);
});
test('分享只帶目前職業線，備份還原配裝時保留其他技能、戰報與搜尋',()=>{
  const current={talents:{job:'arch_bishop',active:'priest',entries:{mage:{branch:1,points:{}}}},
    skills:{attrs:{str:10},stats:{crit:8},library:{query:'excluded'}},
    calculator:{job:'arch_bishop',battle:'normal',reports:{label:'excluded'},projection:{
      byJob:{arch_bishop:'adoramus',mage:'firebolt'},bySkill:{'mage/firebolt':{bonus:'20'}},target:{mode:'一般'}},
      outfit:{q:'excluded',gear:[],cards:{picks:[{id:4487,grade:'原卡',copies:1},{id:4430,grade:'改',copies:0}]}}}};
  const saved=lab.compact(current,['acolyte','priest','arch_bishop']);
  assert.ok(!JSON.stringify(saved).includes('excluded'));
  assert.deepEqual(saved.talents.entries.acolyte.points,{});
  assert.equal(saved.talents.entries.mage,undefined);
  assert.equal(saved.calculator.outfit.cards.picks.length,1);
  assert.deepEqual(lab.unpack(lab.pack(saved)),saved);
  assert.equal(lab.merge(saved,current).calculator.projection.byJob.mage,'firebolt');
  assert.equal(lab.merge(saved,current).calculator.outfit.q,'excluded');
  assert.equal(lab.unpack('!!'),undefined);
  assert.equal(lab.unpack(lab.pack(current)),undefined);
});
test('冒險圖鑑與卡片套裝不新增最近瀏覽紀錄',()=>{
  const before=guide.state.history.slice();
  for(const type of ['stage','monster','card','gear','set'])guide.recent(type,{id:1,name:'測試'});
  assert.deepEqual(guide.state.history,before);
});
test('全站搜尋沿用精準卡號、多詞及正規化規則，涵蓋職業、套裝、裝備與版本',()=>{
  const rows=guide.buildIndex(w,embed('equipment','equipment-data'),db,embed('updates','updates-data'),json('talents'),embed('atlas','card-history'));
  assert.deepEqual(guide.search(rows,'#4487','card').map(x=>x.name),['封印伊夫利特卡片']);
  assert.equal(guide.search(rows,'大主教 讚頌','skill')[0].id,'adoramus');
  for(const [q,id] of [['主教 讚頌','skill'],['彈射刀刃 伏擊','ambush'],['十字 遠征 單王','ambush'],['法師 火箭','firebolt'],['特殊效果 燃燒','burn'],
      ['大主教 猛馬','skill'],['低傷害 光耀之堂','mammoth'],['雙子星 改5','gemini'],['雙子星 法老','gemini']]){
    assert.deepEqual(guide.search(rows,q,'myth').map(r=>r.id),[id]);
  }
  assert.deepEqual(guide.search(rows,'讚頌 改5 猛馬','myth').map(r=>r.id).sort(),['mammoth','skill']);
  for(const [q,id] of [['卡浩流派','blood'],['猛瑪流派','iron'],['猛瑪 幽劍','iron']])assert.equal(guide.search(rows,q,'myth')[0].id,id);
  assert.equal(guide.search(rows,'鐵血 猛瑪','myth')[0].id,'iron');
  assert.equal(guide.search(rows,'卡浩 木乃伊','myth')[0].id,'blood');
  assert.equal(guide.search(rows,'無際篇章 回收員','myth')[0].id,'frontier');
  assert.equal(guide.search(rows,'猛瑪 HP 曲線','myth')[0].id,'mammoth');
  assert.equal(guide.search(rows,'遠征副本卡 特殊能力上限','myth')[0].id,'gear');
  assert.deepEqual(guide.search(rows,'單火 覆蓋','myth').map(r=>r.id),['burn']);
  assert.equal(guide.search(rows,'職業 技能評價','myth').length,5);
  assert.deepEqual(guide.search(rows,'審判之光 三倍','myth').map(r=>r.id),['judex']);
  assert.deepEqual(guide.search(rows,'妖術 地獄IV','myth').map(r=>r.id),['sorcerer']);
  assert.ok(guide.search(rows,'焰王','set').length);
  assert.ok(guide.search(rows,'長劍','gear').length);
  assert.ok(guide.search(rows,'０.３１.３','news').length);
  assert.equal(guide.search(rows,'大主教','job')[0].id,'arch_bishop');
  assert.equal(guide.search(rows,'烈焰十字','talent')[0].name,'烈焰十字');
  assert.deepEqual(new Set(rows.map(x=>x.type)),new Set(['card','set','monster','stage','skill','gear','myth','news','job','talent']));
});
test('僅匯出本站已知鍵，匯入錯誤路由或空資料不寫入，空間不足完整回復',()=>{
  const m=new Map([['other-app','unchanged']]);let fail=false;
  const window={localStorage:{getItem:k=>m.get(k)??null,setItem:(k,v)=>{if(fail&&k.endsWith(':last')){fail=false;throw Error('quota')}m.set(k,v)},removeItem:k=>m.delete(k)}};
  const create=runInNewContext(String(read('progress.js'))+'\ncreateProgress',{window,URL,URLSearchParams});
  const p=create(new URL('https://example.invalid/project/'),['skills','atlas']);
  const equipment=new URL('https://example.invalid/project/equipment.html#equipment?job=arch_bishop&slot=武器&page=2&preview=8');
  assert.equal(p.route('equipment',equipment),equipment.hash);
  for(const filters of ['dropT=8&dropD=hell4&mainStat=STR','preview=6&trialD=hell2&trialQ=3&trialR=5&trialS=2']){
    equipment.hash='#equipment?q=%231143&'+filters;
    assert.equal(p.route('equipment',equipment),equipment.hash);
  }
  for(const id of ['iron','blood','frontier','skill','judex','ambush','firebolt','burn','arch_bishop','royal_guard','warlock','sorcerer','guillotine_cross']){
    const url=new URL('https://example.invalid/project/myths.html#myths/'+id);
    assert.equal(p.route('myths',url),url.hash);
  }
  for(const step of ['profession','talents','gear','sockets','abilities','calculator','library','job-changes','methods']){
    const url=new URL('https://example.invalid/project/skills.html#'+step);
    assert.equal(p.route('skills',url),url.hash);
  }
  for(const [key,hash] of [['updates','#card-log/0.36.0?q=%234145'],['updates','#balance/0.34.0?skill=judex'],['skills','#skill-judex?job=arch_bishop']]){
    assert.equal(p.route(key,new URL('https://example.invalid/project/'+key+'.html'+hash)),hash);
  }
  p.write('skills',{route:'#job-changes',list:'#job-changes',top:500,parts:{skills:{stats:{crit:50}}}});
  assert.equal(p.read('skills').list,'#profession');
  assert.equal(p.read('skills').parts.skills.stats.crit,50);
  p.write('skills',{route:'#calculator',list:'#calculator',top:555,parts:{skills:{stats:{crit:50}}}});
  const data=p.backup(),before=[...m];
  assert.equal(JSON.stringify(data).includes('unchanged'),false);
  assert.throws(()=>p.restoreBackup({records:{},preferences:{}}));
  data.records.skills.list='//another/';
  assert.throws(()=>p.restoreBackup(data));
  data.records.skills.list='#calculator';
  assert.deepEqual([...m],before);
  data.records.skills.top=900;fail=true;
  assert.throws(()=>p.restoreBackup(data,guide.clean({})),/quota/);
  assert.deepEqual([...m],before);
  p.restoreBackup(data,guide.clean({}));
  assert.equal(create(new URL('https://example.invalid/project/'),['skills','atlas']).read('skills').top,900);
  assert.equal(m.get('other-app'),'unchanged');
});
test('版本提示按已確認欄位判斷增強與削弱，不把 GS、機制或費用升降當成實戰效益',()=>{
  const info=json('editions'),events=embed('atlas','card-history');
  const feed=guide.changeFeed(info,events);
  const find=v=>feed.find(x=>x.label===v);
  assert.deepEqual(find('V0.33.1').changes.map(row=>row.verdicts),[['調整'],['調整']]);
  assert.equal(find('V0.30.0').changes.filter(x=>x.verdicts.includes('增強')).length,6);
  assert.equal(find('V0.29.0').changes.find(x=>+x.id===4352).verdicts[0],'增強');
  assert.equal(find('V0.28.1').changes[0].verdicts[0],'削弱');
  assert.ok(find('V0.31.3').changes.some(x=>x.verdicts.includes('新增')));
  assert.deepEqual(guide.verdicts({scope:'技能',labels:['數值下降'],detail:['冷卻秒數 5 → 4']}),['增強']);
  assert.deepEqual(guide.verdicts({scope:'技能',labels:['數值提升'],detail:['詠唱秒數 4 → 5']}),['削弱']);
  assert.deepEqual(guide.verdicts({scope:'卡片',labels:['數值提升'],detail:['GS 70 → 80']}),['調整']);
  assert.deepEqual(guide.verdicts({scope:'鍛造',labels:['數值提升'],detail:['材料 2 → 3']}),['調整']);
  assert.deepEqual(info,json('editions'));
});
test('備份先驗證及預覽，再依明確白名單復原收藏、普通副本、天賦和插卡設定',()=>{
  const store=new Map([['hans-card-difficulty-v1','normal'],['hans-boss-cards-v1','[4143,4145]'],['unrelated','never-export']]);
  const requested=[];
  const window={localStorage:{getItem:k=>{requested.push(k);return store.get(k)??null},
    setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}};
  const make=runInNewContext(String(read('progress.js'))+'\ncreateProgress',{window,URL,URLSearchParams});
  const root=new URL('https://example.invalid/project/'),pages=['atlas','skills','updates'];
  const progress=make(root,pages);
  progress.write('atlas',{route:'#cards/4143?difficulty=normal',list:'#cards?difficulty=normal',top:134,parts:{atlas:{folded:true}}});
  const skills={talents:{entries:{mage:{branch:1,points:{x:3,y:4}}}},
    calculator:{outfit:{gear:[{id:1624}],cards:{picks:[{id:4143,grade:'副本',copies:2}]}}},skills:{stats:{crit:65}}};
  progress.write('skills',{route:'#calculator',list:'#calculator',top:429,parts:skills});
  const guideState=guide.clean({plans:[{label:'大主教',values:{},build:skills}],reviewedEdition:'0.33.1'});
  const data={format:'hans-viewer-1',...progress.backup(),guide:guideState};
  const before=[...store],parsed=guide.parseBackup(JSON.stringify(data),progress);
  assert.equal(requested.includes('unrelated'),false);
  assert.deepEqual(guide.backupSummary(parsed),{'已存分頁':2,'收藏卡片':2,'收藏庫登記':0,'試算方案':1,'天賦總點數':7,'試算裝備':1,'插入卡片':2});
  for(const corrupt of [
    x=>x.format='unknown',x=>x.preferences.other='malformed',
    x=>x.preferences['hans-boss-cards-v1']='[false]',x=>x.preferences['hans-card-difficulty-v1']='invalid',
    x=>x.records.other={},x=>x.records.atlas.route='//external.invalid/',x=>x.records.atlas.top=-2,
    x=>x.records.skills.parts.calculator.outfit.cards.picks[0].copies=-1,
    x=>x.guide.plans.push({label:'損壞'}),x=>x.records.skills.parts.extra={},x=>x.guide.history.push({constructor:'invalid'})
  ]){
    const bad=structuredClone(data);corrupt(bad);
    assert.throws(()=>guide.parseBackup(JSON.stringify(bad),progress));
  }
  assert.throws(()=>guide.parseBackup(' '.repeat(6000001),progress));
  assert.deepEqual([...store],before);
  store.set('hans-card-difficulty-v1','hell5');store.delete('hans-boss-cards-v1');
  progress.restoreBackup(parsed,parsed.guide);
  assert.equal(store.get('hans-card-difficulty-v1'),'normal');
  assert.equal(store.get('hans-boss-cards-v1'),'[4143,4145]');
  assert.equal(store.get('unrelated'),'never-export');
  assert.equal(make(root,pages).read('skills').parts.calculator.outfit.cards.picks[0].copies,2);
});
test('離線包只含同源公開靜態檔，每個檔案校驗值與網站一致並覆蓋七頁',()=>{
  assert.deepEqual(offline,json('offline'));
  for(const {file,hash} of offline.files){
    assert.match(file,/^(?:art\/)?[a-z0-9.-]+$/);
    const bytes=read(file);
    const x=/\.(png|webp)$/.test(file)?bytes:String(bytes).replaceAll('\r\n','\n');
    assert.equal(createHash('sha256').update(x).digest('hex'),hash,file);
    if(file.endsWith('.html')&&file!=='index.html')assert.ok(x.includes('name="hans-release" content="'+offline.revision+'"'));
  }
  assert.equal(offline.files.filter(f=>f.file.endsWith('.html')).length,8);
});
test('無網路時只查已完成的本地離線包，不把查詢或分享片段帶進快取',async()=>{
  const scope='https://example.invalid/site/',keys=[];
  const self={registration:{scope},addEventListener:()=>{}};
  const {offlineKey,viewResponse}=runInNewContext(String(read('image-cache.js'))+'\n({offlineKey,viewResponse})',{
    self,URL,fetch:async()=>{throw Error('offline')},caches:{match:async(k,{cacheName})=>{
      keys.push([k,cacheName]);return k.endsWith('offline.json')?{json:()=>({id:'complete'})}:'offline';
    }}
  });
  const request={method:'GET',url:scope+'skills.html?app=skills'};
  assert.equal(offlineKey(request),scope+'skills.html');
  assert.equal(offlineKey({...request,url:scope+'skills.html#sockets'}),scope+'skills.html');
  assert.equal(offlineKey({...request,url:scope+'atlas.html#cards/4143?grade=副本'}),scope+'atlas.html');
  assert.equal(offlineKey({...request,url:scope+'equipment.html#equipment/1143?difficulty=hell5'}),scope+'equipment.html');
  assert.equal(offlineKey({...request,url:scope+'#hans-atlas'}),scope+'index.html');
  assert.equal(offlineKey({...request,method:'POST'}),undefined);
  assert.equal(offlineKey({...request,url:scope+'../other.html'}),undefined);
  assert.equal(offlineKey({...request,url:scope+'offline.json'}),undefined);
  assert.equal(offlineKey({...request,cache:'no-store'}),undefined);
  assert.equal(await viewResponse(request,offlineKey(request)),'offline');
  assert.ok(keys[1][1].endsWith(':complete'));
  assert.ok(keys.every(([key])=>!key.includes('?')));
});
