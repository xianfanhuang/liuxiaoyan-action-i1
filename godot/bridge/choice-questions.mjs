import {allBookWords} from './wordbooks.mjs';
import pictograms from '../data/pictograms.json';
import glosses from '../data/glosses.json';

export const ANSWER_MODES=Object.freeze({spelling:'拼写单词',choose_meaning:'看单词选意思',choose_word:'看意思选单词',listen_meaning:'听发音选意思',listen_picture:'听发音选图片',listen_gloss:'听发音选英文释义'});
// Listening is a meaning-side question: the prompt is the audio, the options are meanings.
export const isChoice=mode=>mode==='choose_meaning'||mode==='choose_word'||mode==='listen_meaning'||mode==='listen_picture'||mode==='listen_gloss';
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

export function createChoice(word,book,mode,token,rng=Math.random){
  if(!isChoice(mode))throw Error('请选择有效的选择题型。');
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