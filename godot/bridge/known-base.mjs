// 已知词基础表：基础功能词 + 内置常用词 + 运行时注册的词池主词，
// 供句料 i+1 判定——例句除目标框架点外，生词数量需落在可承受范围内。
import common from '../data/books/common-words.json' with { type: 'json' };
import stopwords from '../data/books/stopwords.json' with { type: 'json' };

const STOPWORDS=new Set(stopwords.words);

const known=new Set(STOPWORDS);
for(const w of common.words){if(w)known.add(norm(w));}

// 运行时把词池主词登记进已知表（桥接层在词池加载后调用一次）。
export function registerKnown(words){for(const w of words){if(w?.word)known.add(norm(w.word));}}

function norm(tok){return String(tok||'').toLowerCase().replace(/[^a-z'-]/g,'').replace(/'s$/,'');}

function variants(tok){
  const t=norm(tok);if(!t)return[];
  const out=[t];
  if(t.endsWith('es'))out.push(t.slice(0,-2));
  if(t.endsWith('s')&&!t.endsWith('ss'))out.push(t.slice(0,-1));
  if(t.endsWith('ing'))out.push(t.slice(0,-3)),out.push(t.slice(0,-3)+'e');
  if(t.endsWith('ed'))out.push(t.slice(0,-2)),out.push(t.slice(0,-1));
  return [...new Set(out)].filter(Boolean);
}

export function isKnown(token){return variants(token).some(v=>known.has(v));}

// 切出句中内容词，返回不在已知基础表的词（去重，保序）。
export function unknownTokens(text){
  const toks=String(text||'').toLowerCase().replace(/[^a-z'\s]/g,' ').split(/\s+/).filter(Boolean);
  const out=[];const seen=new Set();
  for(const t of toks){const n=norm(t);if(!n||seen.has(n))continue;if(!isKnown(n)){seen.add(n);out.push(n);}}
  return out;
}

// i+1 闸门：例句除目标词（及其挖空形式）外，生词数 ≤ limit 才算可入题。
export function sentenceWithinGate(example,targetWords=[],limit=1){
  const skip=new Set(targetWords.map(norm));
  const toks=String(example||'').toLowerCase().replace(/[^a-z'\s]/g,' ').split(/\s+/).filter(Boolean);
  const unknown=[];const seen=new Set();
  for(const t of toks){const n=norm(t);if(!n||skip.has(n))continue;if(seen.has(n))continue;if(!isKnown(n)){seen.add(n);unknown.push(n);}}
  return {within:unknown.length<=limit,unknown,count:unknown.length};
}

// 批量评估一组词条的句料闸门，返回逐条结果与汇总分布。
export function corpusGate(words,limit=1){
  const rows=words.map(w=>{
    const target=[w.word,w.blank].filter(Boolean);
    const g=sentenceWithinGate(w.example,target,limit);
    return {id:w.id,word:w.word,module:w.module,example:w.example,within:g.within,unknown:g.unknown,count:g.count};
  });
  const within=rows.filter(r=>r.within).length;
  const unknownDist={};
  for(const r of rows)unknownDist[r.count]=(unknownDist[r.count]??0)+1;
  return {rows,total:rows.length,within,unknown:rows.length-within,unknownDist,limit};
}
