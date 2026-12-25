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
  // Editorial search terms and build suggestions, never included in HANS wording.
  const aliases={4133:'幽劍',4700:'異幽劍 幽劍',4430:'火王 火王卡 伊夫',4487:'封火 封印火王 封伊夫',
    4706:'異女僕 血祭',4705:'異卡浩 血流',4685:'瘋木乃伊',4462:'猛瑪 踐踏'};
  const builds={'卡浩流':[4705,4706,4685,4699],'猛瑪流':[4462,4700,300272,27025,300019],'燃燒流':[4430,4487,4276]};
  const buildNames=Object.keys(builds);
  const cardBuilds=id=>buildNames.filter(k=>builds[k].includes(Number(id)));
  const cardTerms=(card,stats=card.stats)=>[aliases[card.id],...cardBuilds(card.id),
    /最大\s*HP\s*[+−-]?[\d.]+%/iu.test(String(stats))?'最大HP% 血量%':''].filter(Boolean).join(' ');
  function cardRank(words,card){
    const name=normalize(card.name),alias=terms(aliases[card.id]||'');
    return words.reduce((score,t)=>score+(name===t||name===t+'卡片'?4:name.startsWith(t)?3:name.includes(t)||alias.includes(t)?2:alias.some(a=>a.includes(t))?1:0),0);
  }
  // The public forging guide uses alternate names for three Sage spells.
  const spellAliases={heavens_drive:'天地崩裂',volcano:'熔岩',deluge:'洪水'};
  return {normalize,terms,matches,spellAliases,cardTerms,cardRank,cardBuilds,buildNames};
})();
if(typeof module==='object'&&module.exports)module.exports=HansSearch;
