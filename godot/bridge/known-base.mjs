// 已知词基础表：基础功能词 + 内置常用词 + 运行时注册的词池主词，
// 供句料 i+1 判定——例句除目标框架点外，生词数量需落在可承受范围内。
import common from '../data/books/common-words.json';

// 基础功能词：冠词、代词、be/have/do、情态、连词、常见介词与短副词、量词。
// 这些在成人显性框架学习中默认视为已知，不计入例句生词。
const STOPWORDS=new Set([
  'a','an','the','this','that','these','those','it','its','it\'s','they','them','their','theirs',
  'i','me','my','mine','we','us','our','ours','you','your','yours','he','him','his','she','her',
  'hers','himself','herself','myself','yourself','oneself','one','who','whom','whose','which',
  'what','that','there','here','where','when','why','how','some','any','each','every','all','both',
  'either','neither','none','many','much','few','little','several','enough','other','another',
  'be','am','is','are','was','were','been','being','have','has','had','having','do','does','did',
  'doing','done','will','would','shall','should','can','could','may','might','must','need','dare',
  'ought','used','to','of','in','on','at','by','for','with','without','from','into','onto','out',
  'off','up','down','over','under','above','below','through','across','along','around','behind',
  'before','after','between','among','beside','near','next','toward','towards','inside','outside',
  'during','until','since','while','as','and','but','or','nor','so','yet','if','then','than',
  'because','although','though','unless','whether','that','when','where','while','wherever',
  'not','no','nor','never','always','often','sometimes','usually','again','still','also','too',
  'very','quite','rather','just','only','even','now','then','today','here','there','away','back',
  'well','good','bad','big','small','old','new','long','great','same','own','such','same','say',
  'said','go','goes','went','gone','come','comes','came','get','gets','got','make','makes','made',
  'know','knows','knew','think','thinks','thought','see','sees','saw','look','looks','looked',
  'want','wants','want','like','likes','liked','use','uses','used','find','finds','found','give',
  'gives','gave','take','takes','took','tell','tells','told','ask','asks','asked','work','works',
  'work','seem','seems','seem','feel','feels','felt','leave','leaves','left','call','calls',
  'keep','keeps','kept','let','lets','put','puts','set','sets','turn','turns','turned','help',
  'helps','helped','talk','talks','talked','play','plays','played','run','runs','ran','walk',
  'walks','walked','read','reads','write','writes','wrote','speak','speaks','spoke','eat','eats',
  'ate','drink','drinks','drank','sleep','sleeps','slept','sit','sits','sat','stand','stands',
  'stood','open','opens','opened','close','closes','closed','begin','begins','began','end','ends',
  'ended','try','tries','tried','start','starts','started','stop','stops','stopped','live','lives',
  'lived','die','dies','died','stay','stays','stayed','happen','happens','happened','become',
  'becomes','became','show','shows','showed','hear','hears','heard','follow','follows',
  'followed','ask','change','changes','changed','lead','leads','led','understand','understands',
  'understood','watch','watches','watched','follow','stop','create','create','speak','read',
  'study','studies','studied','learn','learns','learned','teach','teaches','taught','learn',
]);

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
