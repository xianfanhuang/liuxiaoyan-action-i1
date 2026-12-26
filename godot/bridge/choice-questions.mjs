import {allBookWords} from './wordbooks.mjs';
import {sentenceWithinGate} from './known-base.mjs';
import pictograms from '../data/pictograms.json' with { type: 'json' };
import glosses from '../data/glosses.json' with { type: 'json' };

export const ANSWER_MODES=Object.freeze({spelling:'拼写单词',choose_meaning:'看单词选意思',choose_word:'看意思选单词',listen_meaning:'听发音选意思',listen_picture:'听发音选图片',listen_gloss:'听发音选英文释义',worldview_map:'看框架选画面',worldview_flow:'看句子判流向',worldview_classify:'例句归框架',worldview_restore:'补出显性成分',worldview_skeleton:'句型归类',worldview_cloze:'看句子填空',worldview_order:'排词成句',worldview_fix:'改错成句'});
// Listening is a meaning-side question: the prompt is the audio, the options are meanings.
export const isChoice=mode=>mode==='choose_meaning'||mode==='choose_word'||mode==='listen_meaning'||mode==='listen_picture'||mode==='listen_gloss'||mode==='worldview_map'||mode==='worldview_flow'||mode==='worldview_classify'||mode==='worldview_restore'||mode==='worldview_skeleton'||mode==='worldview_cloze'||mode==='worldview_order'||mode==='worldview_fix';
const meaningSide=mode=>mode==='choose_meaning'||mode==='listen_meaning';
const normal=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const meanings=w=>new Set(normal(w.meaning).replace(/\b(?:n|v|vt|vi|adj|adv|a|prep|pron|conj|int)\./g,'').split(/[;；,，、\/\n]/).map(x=>x.trim()).filter(x=>x.length>=2));
const overlaps=(a,b)=>{const x=meanings(a),y=meanings(b);return [...x].some(k=>y.has(k));};
const shuffle=(rows,rng)=>{for(let i=rows.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[rows[i],rows[j]]=[rows[j],rows[i]];}return rows;};
export const shortMeaning=w=>String(w.meaning).split(/[;；]/)[0].split(/[,，、]/).slice(0,3).join("，").trim();

// 听音选图：图不现场生成，而是一张离线校验过的词→图映射表。
// 表里没有的词不出图题，退回「听发音选意思」，宁可少一道题也不给会误导的图。
const picture=w=>{
  const row=pictograms[String(w?.word??'').toLowerCase()];
  return row&&row.e?row:null;
};
export const hasPicture=w=>!!picture(w);

function pictureChoice(word,book,token,rng){
  const own=picture(word);
  const taken=new Set([own.e]);
  const candidates=[...allBookWords(book)].filter(w=>w.id!==word.id&&hasPicture(w));
  // i+1：干扰项优先取难度相邻的词，跨难度太远的图起不到干扰作用。
  const ranked=candidates.map(w=>({w,gap:Math.abs((w.frequency??9999)-(word.frequency??9999))})).sort((a,b)=>a.gap-b.gap).slice(0,60);
  const wrong=[];
  for(const {w} of shuffle(ranked,rng)){
    const row=picture(w);
    if(taken.has(row.e)||overlaps(word,w)||wrong.some(x=>overlaps(x,w)))continue;
    taken.add(row.e);wrong.push(w);
    if(wrong.length===3)break;
  }
  if(wrong.length!==3)return null;
  const choices=shuffle([word,...wrong],rng).map((w,index)=>{
    const row=picture(w);
    return {id:token+':'+index,label:'',icon:row.e,gloss:row.g??'',correct:w.id===word.id};
  });
  return {token,mode:'listen_picture',prompt:'',speak:word.word,phonetic:'',options:choices,
    answered:false,selected:null,correctId:choices.find(o=>o.correct).id};
}

// 听音选英文释义：抽象词拍不出图（however、although、effort），改用一行英英短句当选项。
// 仍然不出现中文，让学生从「声音」直接接到「英文意思」，这是图示之外的第二条母语回避路径。
const glossOf=w=>String(w?.word??'').toLowerCase();
export const hasGloss=w=>!!glosses[glossOf(w)];
function glossChoice(word,book,token,rng){
  const own=glossOf(word),ownGloss=glosses[own];
  if(!ownGloss)return null;
  const taken=new Set([normal(ownGloss)]);
  const candidates=[...allBookWords(book)].filter(w=>w.id!==word.id&&hasGloss(w));
  const ranked=candidates.map(w=>({w,gap:Math.abs((w.frequency??9999)-(word.frequency??9999))})).sort((a,b)=>a.gap-b.gap).slice(0,70);
  const wrong=[];
  for(const {w} of shuffle(ranked,rng)){
    const g=normal(glosses[glossOf(w)]);
    if(!g||taken.has(g)||overlaps(word,w)||wrong.some(x=>overlaps(x,w)))continue;
    taken.add(g);wrong.push(w);
    if(wrong.length===3)break;
  }
  if(wrong.length!==3)return null;
  const choices=shuffle([word,...wrong],rng).map((w,index)=>({id:token+':'+index,label:glosses[glossOf(w)],correct:w.id===word.id}));
  return {token,mode:'listen_gloss',prompt:'',speak:word.word,phonetic:'',options:choices,
    answered:false,selected:null,correctId:choices.find(o=>o.correct).id};
}

const wvLabel=w=>[w.imagery,w.meaning].filter(Boolean).join('  ');
// 句料挖空：在例句里定位框架词（介词 / 分词形态），挖成空格，同桩内出三个干扰项。
// 框架词没有作为句子成分出现的节点（如 SV、article）不出挖空题，退回框架画面题。
const clozeLabel=w=>w.blank||w.word;
function clozeHit(own){
  const ex=own.example||'';
  const explicit=(own.blank||'').toLowerCase();
  if(explicit){
    const toks=ex.toLowerCase().replace(/[^a-z'\s]/g,' ').split(/\s+/).filter(Boolean);
    const i=toks.indexOf(explicit);
    return i>=0?{i,len:1}:null;
  }
  const lemma=own.word.toLowerCase().split(/\s+/).filter(Boolean);
  if(!lemma.length)return null;
  const toks=ex.toLowerCase().replace(/[^a-z'\s]/g,' ').split(/\s+/).filter(Boolean);
  for(let i=0;i+lemma.length<=toks.length;i++){
    if(lemma.every((L,j)=>toks[i+j]===L))return{i,len:lemma.length};
  }
  return null;
}
function blankExample(ex,hit){
  const parts=ex.split(/\s+/);
  return parts.slice(0,hit.i).concat(['___']).concat(parts.slice(hit.i+hit.len)).join(' ');
}
// i+1 闸门阈值随水平档：冷启动 / 入门保守为 1，基础放宽到 2，进阶到 3；
// createChoice 每次构造题目前注入，构造过程同步执行，不存在并发串档。
let gateLimit=1;
const inGate=own=>sentenceWithinGate(own.example,[own.word,own.blank],gateLimit).within;
function worldviewCloze(word,book,token,rng){
  const pool=allBookWords(book);
  const own=pool.find(w=>w.id===word.id)??word;
  const hit=clozeHit(own);
  if(!own.example||!own.translation||!hit||!inGate(own))return null;
  // 显式槽位节点（flow 分词）只在同桩同样有槽位的节点里取干扰项；介词节点用框架词本身。
  const sibAll=pool.filter(w=>w.id!==own.id&&w.module===own.module);
  const sib=own.blank?sibAll.filter(w=>w.blank):sibAll;
  const used=new Set([normal(clozeLabel(own))]);const wrong=[];
  for(const c of shuffle(sib,rng)){
    const lab=clozeLabel(c);
    if(!lab||used.has(normal(lab)))continue;
    used.add(normal(lab));wrong.push(c);
    if(wrong.length===3)break;
  }
  if(wrong.length!==3)return null;
  const rows=shuffle([own,...wrong],rng);
  const choices=rows.map((w,i)=>({id:token+':'+i,label:clozeLabel(w),correct:w.id===own.id}));
  return {token,mode:'worldview_cloze',prompt:blankExample(own.example,hit),speak:own.word,phonetic:'',options:choices,answered:false,selected:null,correctId:choices.find(o=>o.correct).id};
}
// 排词成句：题干是打乱的词序，选项是四种排列，选出还原后的正确句子。
// 例句过短（<3 词）或过长（>8 词）不出题；这是重组的第一级，自由排序留在产出阶梯后段。
function orderChoice(word,book,token,rng){
  const pool=allBookWords(book);
  const own=pool.find(w=>w.id===word.id)??word;
  const tokens=(own.example||'').split(/\s+/).filter(Boolean);
  if(tokens.length<3||tokens.length>8||!own.translation||own.example.includes('/')||!inGate(own))return null;
  const correct=tokens.join(' ');
  const seen=new Set([correct]);const wrong=[];
  let guard=0;
  while(wrong.length<3&&guard<60){
    const p=shuffle([...tokens],rng).join(' ');
    if(seen.has(p))continue;
    seen.add(p);wrong.push(p);
  }
  if(wrong.length!==3)return null;
  const rows=shuffle([correct,...wrong],rng);
  const choices=rows.map((arr,i)=>({id:token+':'+i,label:arr,correct:arr===correct}));
  const scramble=shuffle([...tokens],rng).join(' ');
  return {token,mode:'worldview_order',prompt:scramble,speak:own.word,phonetic:'',options:choices,answered:false,selected:null,correctId:choices.find(o=>o.correct).id};
}
// 改错成句：把例句里的框架词换成同桩错误形式，选出框架用得对的那句。
// 这是受控产出的辨认级，自由造句 / 汉译英仍需文本输入与 AI 反馈通道。
function replaceToken(ex,hit,sub){
  const parts=ex.split(/\s+/);
  return parts.slice(0,hit.i).concat([sub]).concat(parts.slice(hit.i+hit.len)).join(' ');
}
function fixChoice(word,book,token,rng){
  const pool=allBookWords(book);
  const own=pool.find(w=>w.id===word.id)??word;
  const hit=clozeHit(own);
  if(!own.example||!own.translation||!hit||!inGate(own))return null;
  const sibAll=pool.filter(w=>w.id!==own.id&&w.module===own.module);
  const sib=own.blank?sibAll.filter(w=>w.blank):sibAll;
  const subs=[];const seen=new Set([own.example]);
  for(const c of shuffle(sib,rng)){
    const broken=replaceToken(own.example,hit,c.blank||c.word);
    if(broken===own.example||seen.has(broken))continue;
    seen.add(broken);subs.push(broken);
    if(subs.length===3)break;
  }
  if(subs.length!==3)return null;
  const rows=shuffle([own.example,...subs],rng);
  const choices=rows.map((arr,i)=>({id:token+':'+i,label:arr,correct:arr===own.example}));
  return {token,mode:'worldview_fix',prompt:'哪一句框架用得对？',speak:own.word,phonetic:'',options:choices,answered:false,selected:null,correctId:choices.find(o=>o.correct).id};
}
function worldviewChoice(word,book,mode,token,rng){  const flowOnly=mode==='worldview_flow'&&word.module==='flow';
  const pool=allBookWords(book).filter(w=>!flowOnly||w.module==='flow');
  const own=pool.find(w=>w.id===word.id)??word;
  const used=new Set([normal(wvLabel(own))]);const wrong=[];
  for(const c of shuffle(pool.filter(w=>w.id!==own.id),rng)){
    const lab=wvLabel(c);
    if(!lab||used.has(lab)||overlaps(own,c)||wrong.some(x=>overlaps(x,c)))continue;
    used.add(lab);wrong.push(c);
    if(wrong.length===3)break;
  }
  if(wrong.length!==3)return null;
  const rows=shuffle([own,...wrong],rng);
  const choices=rows.map((w,i)=>({id:token+':'+i,label:wvLabel(w),correct:w.id===own.id}));
  return {token,mode,prompt:flowOnly?own.example:own.word,speak:flowOnly?'':own.word,phonetic:'',options:choices,answered:false,selected:null,correctId:choices.find(o=>o.correct).id};
}

const PILLAR_LABEL={space:'空间图式',flow:'能量流向',skeleton:'句型骨架',explicit:'关系显性化',force:'动词作用力'};
// 框架归类：给例句，归入五桩之一；覆盖骨架 / 关系 / 作用力等目前仅回落图像配对的节点。
function classifyChoice(word,book,token,rng){
  const pool=allBookWords(book);
  const own=pool.find(w=>w.id===word.id)??word;
  if(!own.example||!own.translation||!own.module||!inGate(own))return null;
  const modules=[...new Set(pool.map(w=>w.module).filter(Boolean))];
  const distract=shuffle(modules.filter(m=>m!==own.module),rng).slice(0,3);
  if(distract.length<3)return null;
  const rows=[own.module,...distract];
  const choices=shuffle(rows,rng).map((m,i)=>({id:token+':'+i,label:PILLAR_LABEL[m]||m,correct:m===own.module}));
  return {token,mode:'worldview_classify',prompt:own.example,speak:own.word,phonetic:'',options:choices,answered:false,selected:null,correctId:choices.find(o=>o.correct).id};
}

// 关系还原：给缺显性成分的例句，补出英语必须显性化的成分（主语 / 冠词 / 介词 / 时态 / 指称）。
function blankRestore(ex,token){
  const parts=ex.split(/\s+/);
  const i=parts.findIndex(p=>p.replace(/[^a-z'-]/gi,'').toLowerCase()===token.toLowerCase());
  if(i<0)return ex;
  return parts.slice(0,i).concat(['___']).concat(parts.slice(i+1)).join(' ');
}
function restoreChoice(word,book,token,rng){
  const pool=allBookWords(book);
  const own=pool.find(w=>w.id===word.id)??word;
  if(!own.restore||!own.example||!own.translation||!inGate(own))return null;
  const sib=shuffle(pool.filter(w=>w.module==='explicit'&&w.restore&&w.id!==own.id),rng).slice(0,3);
  if(sib.length<3)return null;
  const rows=[own.restore,...sib.map(s=>s.restore)];
  const choices=shuffle(rows,rng).map((r,i)=>({id:token+':'+i,label:r,correct:r===own.restore}));
  return {token,mode:'worldview_restore',prompt:blankRestore(own.example,own.restore),speak:own.word,phonetic:'',options:choices,answered:false,selected:null,correctId:choices.find(o=>o.correct).id};
}

// 句型细类归类：给例句归入 SV/SVO/SVOO/SVOC/SVP 具体句型。
const skeletonLabel=w=>`${w.word} · ${w.pattern}`;
function skeletonChoice(word,book,token,rng){
  const pool=allBookWords(book);
  const own=pool.find(w=>w.id===word.id)??word;
  if(own.module!=='skeleton'||!own.example||!own.translation||!inGate(own))return null;
  const sib=shuffle(pool.filter(w=>w.module==='skeleton'&&w.id!==own.id),rng).slice(0,3);
  if(sib.length<3)return null;
  const rows=[own,...sib];
  const choices=shuffle(rows,rng).map((w,i)=>({id:token+':'+i,label:skeletonLabel(w),correct:w.id===own.id}));
  return {token,mode:'worldview_skeleton',prompt:own.example,speak:own.word,phonetic:'',options:choices,answered:false,selected:null,correctId:choices.find(o=>o.correct).id};
}

export function createChoice(word,book,mode,token,rng=Math.random,limit=1){
  gateLimit=Math.max(1,Math.floor(Number(limit)||1));
  if(!isChoice(mode))throw Error('请选择有效的选择题型。');
  if(mode==='worldview_skeleton'){
    const built=skeletonChoice(word,book,token,rng);
    if(built)return built;
    mode='worldview_map';
  }
  if(mode==='worldview_restore'){
    const built=restoreChoice(word,book,token,rng);
    if(built)return built;
    mode='worldview_map';
  }
  if(mode==='worldview_classify'){
    const built=classifyChoice(word,book,token,rng);
    if(built)return built;
    mode='worldview_map';
  }
  if(mode==='worldview_fix'){
    const built=fixChoice(word,book,token,rng);
    if(built)return built;
    mode='worldview_map';
  }
  if(mode==='worldview_order'){
    const built=orderChoice(word,book,token,rng);
    if(built)return built;
    mode='worldview_map';
  }
  if(mode==='worldview_cloze'){
    const built=worldviewCloze(word,book,token,rng);
    if(built)return built;
    mode='worldview_map';
  }
  if(mode==='worldview_map'||mode==='worldview_flow'){
    if(mode==='worldview_flow'&&word.module!=='flow')mode='worldview_map';
    const built=worldviewChoice(word,book,mode,token,rng);
    if(built)return built;
  }
  if(mode==='listen_picture'){
    const built=hasPicture(word)?pictureChoice(word,book,token,rng):null;
    if(built)return built;
    // 没有可靠图示，退一层：抽象词走英英短释义，也不出中文。
    const byGloss=hasGloss(word)?glossChoice(word,book,token,rng):null;
    if(byGloss)return byGloss;
    // 连英英选项都凑不齐四个，才退回中文释义。
    mode='listen_meaning';
  }
  const label=w=>normal(meaningSide(mode)?shortMeaning(w):w.word);
  const used=new Set([label(word)]),spellings=new Set([normal(word.word)]);
  const candidates=shuffle([...allBookWords(book)],rng),wrong=[];
  for(const candidate of candidates){
    if(candidate.id===word.id||spellings.has(normal(candidate.word))||used.has(label(candidate))||!label(candidate)||overlaps(word,candidate)||wrong.some(w=>overlaps(w,candidate)))continue;
    used.add(label(candidate));spellings.add(normal(candidate.word));wrong.push(candidate);
    if(wrong.length===3)break;
  }
  if(wrong.length!==3)throw Error('当前词书没有足够的不同选项，请换一本词书。');
  const choices=shuffle([word,...wrong],rng).map((w,index)=>({id:token+':'+index,label:meaningSide(mode)?shortMeaning(w):w.word,correct:w.id===word.id}));
  // listen_meaning keeps the spelling off the screen: the prompt is the audio only.
  return {token,mode,prompt:mode==='listen_meaning'?'':mode==='choose_meaning'?word.word:shortMeaning(word),speak:word.word,phonetic:mode==='choose_meaning'?word.phonetic??'':'',options:choices,
    answered:false,selected:null,correctId:choices.find(o=>o.correct).id};
}
export function publicChoice(question){
  if(!question)return null;
  const {correctId,...rest}=question;
  return {...rest,options:question.options.map(({correct,...option})=>option),...(question.answered?{correctId}:{} )};
}