'use strict';
// Normalize indexed text and user input identically, without renaming game data.
const HansSearch=(()=>{
  function normalize(value){
    return String(value).normalize('NFKC').toLowerCase().replace(/[\s·・●_‐‑–-]/gu,'')
      .replaceAll('猛馬','猛瑪').replace(/[暴爆]擊?率/gu,'爆擊率').replaceAll('暴擊','爆擊');
  }
  function terms(value){
    return String(value).normalize('NFKC').trim().replace(/#\s+(?=\d)/gu,'#')
      .split(/[\s,、]+/u).map(normalize).filter(Boolean);
  }
  // # followed by digits selects exactly one ID, never a partial stat or number in a note.
  function matches(words,text,id){
    return words.every(word=>{
      if(!/^#\d+$/u.test(word))return text.includes(word);
      const number=word.slice(1);
      if(id==null)return text.includes(number);
      return Array.isArray(id)?id.some(x=>String(x)===number):String(id)===number;
    });
  }
  return {normalize,terms,matches};
})();
if(typeof module==='object'&&module.exports)module.exports=HansSearch;
