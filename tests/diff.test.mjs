import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {compare,snapshot,images} from '../tools/compare-updates.mjs';
const base=snapshot(fileURLToPath(new URL('../site/',import.meta.url)));
test('同版比較沒有誤判，補償卡共用墮落大神官，缺圖仍標待確認',()=>{
  const report=compare(base,base);
  assert.equal(report.changes.length,0);
  assert.equal(report.affected.length,0);
  assert.ok(!report.images.issues.some(x=>x.includes('漢斯先生')));
  assert.ok(report.images.issues.every(x=>x.includes('待確認')));
  assert.deepEqual(report.images.issues,[]);
  assert.equal(report.images.files,4125);
});
test('逐筆比較數值增減、增刪名單、鍛造、冷卻、天賦與分支影響範圍',()=>{
  const after=structuredClone(base);
  after.world.cards.pop();
  after.world.stages.push({id:'sample',name:'測試關卡'});
  after.world.gs.rows[4487][0][0]+=10;
  after.skills.skills.find(s=>s.id==='adoramus').cd--;
  after.talents.arch_bishop[0].nodes.find(n=>n.id==='s1b3').name='測試';
  after.skills.elements.forge.levels[4].rate--;
  const report=compare(base,after);
  const by=(scope,id)=>report.changes.find(c=>c.scope===scope&&c.id===id);
  assert.equal(report.summary.世界卡片.移除,1);
  assert.equal(report.summary.關卡.新增,1);
  assert.equal(by('職業技能','adoramus').fields[0].direction,'下降');
  assert.equal(by('世界卡片','4487').fields[0].direction,'提升');
  assert.equal(by('鍛造','+4').fields[0].path,'rate');
  assert.ok(report.affected.includes('讚頌雙重分界'));
  assert.ok(report.affected.includes('雙伊夫燃燒與火柱'));
});
test('圖檔檢查去除重複下載、辨識損毀、裁切越界與同檔異名',()=>{
  const after=structuredClone(base);
  after.world.sprites.poring.rect[0]=-1;
  const visited=new Set();
  const result=images(after,path=>{
    assert.ok(!visited.has(path));visited.add(path);
    if(path==='cards/4487.png')throw Error('損毀');
    if(['cards/4001.png','cards/4002.png'].includes(path))return 'same';
    return path;
  });
  assert.ok(result.issues.some(x=>x.includes('裁切範圍')));
  assert.ok(result.issues.some(x=>x.includes('損毀')));
  assert.equal(visited.size,result.files);
  assert.deepEqual(result.aliases,[['cards/4001.png','cards/4002.png']]);
});
