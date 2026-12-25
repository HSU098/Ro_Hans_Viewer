import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import changes from '../site/job-changes.js';
import model from '../site/skill-model.js';
import {append,check} from '../tools/editions.mjs';
import {snapshot} from '../tools/compare-updates.mjs';
import {fileURLToPath} from 'node:url';

const read=file=>readFileSync(new URL('../site/'+file,import.meta.url),'utf8');
const data=JSON.parse(read('skills.json'));
const catalog=changes.catalog(data);
const select=filters=>changes.select(catalog,filters);
const items=filters=>select(filters).flatMap(g=>g.items);
const view=(job,id,mode='',kind='')=>items({job,mode,kind}).find(r=>r.id===id)?.lines||[];

test('職業改動完整列出 321 筆，33 組魔法鍛造與同職同招合併，額外標出彗星術',()=>{
  assert.equal(catalog.length,40);
  assert.equal(catalog.reduce((n,g)=>n+g.count,0),321);
  assert.deepEqual(catalog.filter(g=>!g.count).map(g=>g.job.id),['thief','assassin','guillotine_cross']);
  assert.equal(items({}).length,331);
  assert.equal(items({}).filter(x=>!x.skill).length,16);
  for(const {job,items} of catalog){
    const listed=new Set(items.map(i=>i.id));
    assert.equal(listed.size,items.length);
    for(const id of Object.keys(data.jobUpdates[job.id]?.entries||{}))assert.ok(listed.has(id),job.id+'/'+id);
    for(const item of items){
      assert.ok(item.lines.length);
      for(const line of item.lines){
        assert.ok(line.scope.length&&line.label&&line.after&&line.example);
        assert.doesNotMatch(JSON.stringify(line),/undefined|NaN|Infinity/);
        if(line.before)assert.ok(Number.isFinite(line.from)&&Number.isFinite(line.to)&&line.delta);
        else assert.match(line.note,/待確認/);
      }
    }
  }
  assert.equal(items({kind:'hit'}).length,15);
  assert.equal(items({kind:'cd'}).length,7);
  assert.equal(items({kind:'effect'}).flatMap(i=>i.lines).length,16);
  assert.equal(items({kind:'forge'}).length,33);
  assert.ok(items({kind:'forge'}).every(i=>i.lines[0].to===1.75));
  assert.equal(items({kind:'forge',mode:'raid'}).length,0);
  assert.equal(items({kind:'forge',mode:'wb'}).length,0);
});

test('所有直擊、冷卻與可試算段數均與現職輸出模型相同，模式縮放不重複',()=>{
  for(const g of catalog)for(const item of g.items){
    const entry=data.jobUpdates[g.job.id]?.entries[item.id];
    if(!entry)continue;
    for(const mode of entry.modes){
      const lines=item.lines.filter(x=>x.scope.includes(mode));
      for(const boss of mode==='wb'?[true]:[true,false]){
        const boost=model.jobBoost(data,g.job.id,item.id,{mode,boss});
        const target=boss?'頭目':'小怪';
        const matching=lines.filter(x=>x.kind==='direct'&&(x.label.startsWith(target)||x.label.startsWith('全目標')));
        assert.ok(matching.length<=1);
        assert.equal(matching[0]?.to??1,boost.factor);
        if(entry.cd)assert.equal(lines.find(x=>x.kind==='cd').to,item.skill.cd*(1-boost.cdCut));
        if(entry.hits&&item.skill.model){
          const result=model.simulate(item.skill,{boss,jobBoost:boost,magazine:1});
          if(item.id==='esma'){
            assert.equal(result.count,1);
            assert.equal(boost.hits,0);
            continue;
          }
          assert.equal(lines.filter(l=>l.kind==='hit').at(-1).to,result.count);
        }
      }
    }
  }
});

test('同名技能依來源與現職區分，查詢別名、轉職、場次與共用技能',()=>{
  assert.deepEqual(select({q:'聖十字審判'}).map(g=>g.job.id),['crusader','royal_guard']);
  assert.equal(view('royal_guard','grand_cross','stage','cd')[0].after,'8.0004秒');
  assert.equal(view('royal_guard','grand_cross','raid','cd')[0].after,'8.4564秒');
  assert.equal(view('crusader','grand_cross','stage','cd')[0].after,'6秒');
  assert.equal(view('royal_guard','shield_press','bd','direct')[0].delta,'+61%');
  assert.equal(view('royal_guard','shield_press','stage','direct').length,0);
  assert.equal(items({q:'妖術師 天地崩裂',job:'3'})[0].id,'heavens_drive');
  assert.equal(items({q:'妖術師',job:'2'}).length,0);
  assert.deepEqual(items({q:'盾擊',job:'royal_guard'}).map(i=>i.name).sort(),['盾擊（十字軍）','盾擊（劍士）','迴旋盾擊'].sort());
  assert.equal(view('arch_bishop','judex','stage','direct')[0].delta,'+8.35%');
  assert.equal(view('arch_bishop','judex','stage','trigger')[0].to,3);
  assert.equal(view('arch_bishop','judex','raid').length,0);
  assert.equal(items({q:'讚頌',job:'arch_bishop'}).length,0);
  assert.equal(view('warlock','comet','hero')[0].to,2.45);
  assert.equal(view('warlock','comet','wb').length,0);
});

test('審判庭直擊與跨專精條件分開，三倍上限不顯示為常駐增幅',()=>{
  const [direct,conditional]=view('arch_bishop','judex','stage');
  assert.equal(direct.delta,'+8.35%');
  assert.match(direct.note,/不需要「讚美詩」/);
  assert.equal(conditional.basis,'待確認');
  assert.equal(conditional.after,'上限 ×3');
  assert.equal(conditional.delta,undefined);
  assert.match(conditional.note,/審判庭.*讚美詩班.*無法兼學/);
  assert.match(changes.judex.use,/3 發.*0\.18 秒.*一半.*不死系/);
  assert.match(changes.judex.party,/天使之賜福.*無法觸發.*讚頌/);
  assert.match(changes.judex.rule,/第一發.*讚美詩.*存活.*1\.2 秒/);
  assert.match(changes.judex.example,/100、300、300，共 700/);
  assert.deepEqual(items({q:'審判庭 讚美詩'}).map(i=>i.id),['judex']);
  for(const mode of ['raid','wb'])assert.deepEqual(view('arch_bishop','judex',mode),[]);
});

test('設定與實際段數分開，機率以百分點呈現，動態上限不填造舊值',()=>{
  const hits=(job,id,mode)=>view(job,id,mode,'hit').map(x=>[x.from,x.to]);
  assert.deepEqual(hits('archer','arrow_rain','stage'),[[10,14],[12,16]]);
  assert.deepEqual(hits('rebellion','round_trip','stage'),[[12,15],[24,30]]);
  assert.deepEqual(hits('rebellion','round_trip','wb'),[[24,24]]);
  assert.deepEqual(hits('rebellion','round_trip','raid'),[]);
  assert.deepEqual(view('shadow_chaser','reproduce','stage','effect').map(x=>[x.label,x.delta]),
    [['暈眩機率','+80 個百分點'],['冰凍機率','+85 個百分點']]);
  const caps=items({kind:'trigger'}).flatMap(i=>i.lines).filter(l=>l.ceiling);
  assert.equal(caps.length,171);
  assert.ok(caps.every(l=>!l.before&&!l.delta&&l.note&&l.example&&l.label!=='條件上限'));
  assert.equal(view('rune_knight','ignition_break','solo','trigger').length,0);
  assert.equal(view('rune_knight','ignition_break','solo','direct')[0].to,1.186);
  const bd=view('rune_knight','ignition_break','bd','direct');
  assert.deepEqual(bd.map(l=>l.to),[2.5,2.372]);
  assert.equal(model.jobBoost(data,'rune_knight','ignition_break',{mode:'bd',boss:true,active:false}).factor,1);
  assert.ok(view('rune_knight','ignition_break','bd','trigger')[0].example.includes('2,372'));
  assert.match(view('wizard','jupitel_thunder','stage','trigger')[0].note,/補相當於 5 發/);
  assert.deepEqual(changes.elementExample(data).map(h=>[h.attack,h.multiplier]),[['fire',0],['water',3]]);
});

test('只補存同一版來源的職業明細，不以當版設定回填任何舊版',()=>{
  const db=JSON.parse(read('editions.json')),latest=db.versions.at(-1);
  const x=snapshot(fileURLToPath(new URL('../site/',import.meta.url)));
  assert.ok(check(db,x));
  assert.deepEqual(latest.jobUpdates,data.jobUpdates);
  assert.deepEqual(latest.forgeSpells,data.elements.forge.spells);
  const earlier=db.versions.slice(0,-1);
  assert.ok(earlier.filter(v=>!['0.34.0','0.35.0'].includes(v.version)).every(v=>!v.jobUpdates&&!v.forgeSpells));
  const prev=earlier.find(v=>v.version==='0.35.0');
  assert.deepEqual(prev.jobUpdates,latest.jobUpdates);
  assert.deepEqual(prev.forgeSpells,latest.forgeSpells);
  const original=earlier.find(v=>v.version==='0.34.0');
  assert.deepEqual(original.jobUpdates,latest.jobUpdates);
  assert.deepEqual(original.forgeSpells,latest.forgeSpells);
  const ripper=db.versions.filter(v=>v.version==='0.34.0').flatMap(v=>v.changes).find(row=>row.id==='cross_ripper_slasher'&&row.labels.includes('試算更新'));
  assert.ok(ripper.labels.includes('試算更新')&&!ripper.labels.includes('機制變更'));
  const previous=structuredClone(db);
  delete latest.jobUpdates;delete latest.forgeSpells;
  assert.equal(check(db,x),false);
  append(db,x);
  assert.deepEqual(db,previous);
  latest.jobUpdates={};
  assert.throws(()=>append(db,x),/快照與來源不一致/);
});

test('四種場次保留小怪與首領差異，連動與未登錄觸發技分開',()=>{
 const matrix=(job,id)=>changes.ranges(data,job,{id});
 for(const g of catalog){
   for(const item of g.items){
     const rows=changes.ranges(data,g.job.id,item);
     assert.deepEqual(rows.map(x=>x.mode),['stage','bd','raid','wb']);
     for(const {boss,mob} of rows)for(const [lo,hi] of [boss,mob].filter(Boolean))assert.ok(lo>=1&&hi>=lo&&Number.isFinite(hi));
   }
   for(const l of g.links)assert.ok(l.skill?.id&&l.note);
 }
 const sword=matrix('swordsman','bash');
 assert.deepEqual(sword[0].boss,[1,1.1]);
 assert.equal(sword[1].boss[1].toFixed(3),'1.076');
 assert.deepEqual(sword[2].mob,[1,1]);
 assert.equal(sword[3].mob,null);
 assert.equal(sword[3].boss[1].toFixed(3),'1.265');
 assert.deepEqual(matrix('sorcerer','firebolt')[2].boss,[1,1]);
 assert.equal(matrix('sorcerer','firebolt')[2].mob[1],1.5);
 assert.equal(matrix('sorcerer','firebolt')[0].boss[1],1.03);
 assert.equal(matrix('knight','bash')[2].boss[1],matrix('knight','bash')[2].boss[0]);
 assert.ok(select({q:'星帝降臨'}).find(g=>g.job.id==='star_emperor').links.some(l=>l.note.includes('7.5 秒')));
});

test('職業平衡依十個系別列全 40 職，不需選擇職業或篩選條件',()=>{
  const families=changes.familyGroups(catalog);
  assert.equal(families.length,10);
  const ids=families.flatMap(f=>f.members.map(g=>g.job.id));
  assert.deepEqual(ids.sort(),data.jobs.map(j=>j.id).sort());
  const names=id=>families.find(f=>f.id===id).members.map(g=>g.job.name);
  assert.deepEqual(names('acolyte'),['服事','祭司','武道家','大主教','修羅']);
  assert.deepEqual(names('gunslinger'),['神槍手','叛亂者']);
  assert.deepEqual(names('super_novice'),['超級初學者']);
  assert.doesNotMatch(read('skills.html'),/id="job-changes"|href="#job-changes"/);
  const panel=read('updates.html').split('<section id="job-changes"')[1].split('</section>')[0];
  assert.doesNotMatch(panel,/<input|jc-family|jc-filters|jc-query|jc-mine/);
  assert.doesNotMatch(panel,/<select/);
  assert.match(read('updates.html'),/href="#balance"/);
  assert.doesNotMatch(read('job-changes.js'),/e\('details',null,'jc-bulletin'\)/);
  assert.match(panel,/jc-previous/);
});

test('職業平衡先列實際範圍、熱忱與對王係數，分開一般和遠征',()=>{
 const lines=id=>{
   const g=catalog.find(g=>g.items.some(i=>i.id===id)),item=g.items.find(i=>i.id===id);
   return item.lines.map(l=>[changes.summaryText(g.job,item,l),l.scope.map(k=>changes.modes[k])]);
 };
 assert.equal(lines('holy_light')[0][0],'技能範圍半徑由 80 提升至 95。');
 assert.equal(lines('holy_smite')[0][0],'附加熱忱由 0層 提升至 1層。');
 assert.deepEqual(lines('judex')[0],['對頭目傷害係數由 ×12.09 提升至 ×13.1。',['一般','英雄','無際','個人副本']]);
 for(const g of catalog)for(const i of g.items)for(const l of i.lines)
   assert.doesNotMatch(changes.summaryText(g.job,i,l),/NaN|undefined|半徑參數|次數參數|頭目直擊/);
});

test('場景倍率省略無增幅欄位，同值場景合併成短句',()=>{
 const flat=[1,1];
 const cols=[{mode:'stage',boss:flat,mob:flat},{mode:'bd',boss:[1.08,1.08],mob:[1.37,1.37]},
   {mode:'raid',boss:flat,mob:flat},{mode:'wb',boss:[1,1.2]}];
 assert.equal(changes.compactRates(cols),'無際 頭目 ×1.08、小怪 ×1.37 ｜ 世界王 ×1 → ×1.2');
 assert.equal(changes.compactRates([cols[0]]),'');
 assert.equal(changes.compactRates([cols[1],{...cols[1],mode:'raid'}]),'無際、遠征 頭目 ×1.08、小怪 ×1.37');
});

test('各職業條件增傷說明以觸發方式和百分比表達，綁定單招及適用場景',()=>{
 const rows=catalog.flatMap(g=>g.items.flatMap(i=>i.lines.filter(l=>l.ceiling).map(l=>({
   job:g.job.id,id:i.id,text:changes.summaryText(g.job,i,l)
 }))));
 assert.equal(rows.length,171);
 for(const x of rows)assert.doesNotMatch(x.text,/額外倍率最高|NaN|undefined|觸發條件待確認/);
 const find=(job,id)=>rows.find(x=>x.job===job&&x.id===id).text;
 assert.equal(find('swordsman','bash'),'施放怒爆後 10 秒內，狂擊傷害最多增加 10%。');
 assert.match(find('sura','tiger_cannon'),/每顆氣球增加 5%.*3 顆最多增加 15%/);
 assert.match(find('sorcerer','firebolt'),/共鳴.*3%。遠征只對小怪增加 50%/);
 assert.match(find('rune_knight','ignition_break'),/已包含/);
});
