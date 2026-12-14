import {Session} from '../godot/bridge/session.mjs';
import {exportSave,selectPlayer} from './storage.mjs';
import {startSavedPlan} from '../godot/bridge/plan-start.mjs';
import {allBookWords} from '../godot/bridge/wordbooks.mjs';
import {isMobileLayout,stageMetrics} from './layout.mjs';
import './speech.mjs';

let session;

// AI 讲解：密钥与地址只存在本机 localStorage，不进仓库、不上传。
const AI_URL='liuxiaoyan-action:ai-url',AI_KEY='liuxiaoyan-action:ai-key',AI_MODEL='liuxiaoyan-action:ai-model';
let ai={state:'idle',text:'',word:''};
const aiCfg=()=>({url:(localStorage.getItem(AI_URL)||'').trim(),key:(localStorage.getItem(AI_KEY)||'').trim(),model:(localStorage.getItem(AI_MODEL)||'gemini-3.5-flash-lite').trim()});
const aiReady=()=>{const c=aiCfg();return !!(c.url&&c.key)};
// 短文关：按用户已学词现场生成，客户端复核通过才上屏；失败一次重写，再失败就报错。
let passage={state:'idle'};
const P_FUNC=new Set(('a an the and or but if because so that this these those it its is are was were be been am do does did have has had i you he she we they me him her us them my your his our their not no yes can could will would should may might must to of in on at for with from by as about into over after before under between than then there here what which who where when why how all any some each every both more most other another such own same very too also just only even still again once ever never always often sometimes usually really quite rather much many lots up down out off away back around through near far please thank sorry okay well now soon later today tomorrow yesterday morning night day week month year time people person thing something someone everyone man woman boy girl child children friend family home house school work job money water food book word english study learn teacher student class question answer right wrong good bad big small long short new old young high low hot cold fast slow easy hard early late happy sad strong weak clean dirty full empty open close start stop buy sell give take make get put come go see look watch hear listen speak talk say tell ask think know understand remember forget want need like love hate help try use find lose keep leave meet move pay play read run sit sleep stand stay turn wait walk write eat drink drive jump laugh live pass pick pull push send show smile teach touch wash wear win').split(' '));
function pNorm(t){return String(t).toLowerCase().replace(/[^a-z']/g,'')}
function knownPool(){
  const cards=(session&&session.study&&session.study.data&&session.study.data.cards)||{};
  const own=Object.values(cards).map(c=>String(c.word||'').toLowerCase()).filter(Boolean);
  const set=new Set(own);
  if(set.size<40)for(const w of allBookWords('cet4').slice(0,600))set.add(w.word.toLowerCase());
  return [...set].slice(0,900);
}
const pKnown=(token,pool,word)=>{
  const t=pNorm(token);
  if(!t)return true;
  if(pool.has(t)||P_FUNC.has(t))return true;
  const w=pNorm(word);
  if(t===w||(t.startsWith(w)&&t.length<=w.length+3))return true;
  for(const suf of ['s','es','ed','d','ing','ly','er','est'])if(t.endsWith(suf)&&(pool.has(t.slice(0,-suf.length))||P_FUNC.has(t.slice(0,-suf.length))))return true;
  return false;
};
function passageErrors(obj,word){
  const errs=[];
  const sents=Array.isArray(obj&&obj.sentences)?obj.sentences:[];
  if(sents.length<3||sents.length>5)errs.push('句数');
  let hasTarget=false;
  for(const raw of sents){
    const line=String(raw||'');
    if(!line.trim()){errs.push('空句');continue;}
    if(/[[\]()（）]/.test(line)||/candidate/i.test(line))errs.push('残留标注');
    const toks=(line.match(/[A-Za-z']+/g)||[]);
    if(toks.length<4||toks.length>14)errs.push('长度');
    if(toks.some(t=>pNorm(t)===pNorm(word)||pNorm(t).startsWith(pNorm(word))))hasTarget=true;
  }
  if(!hasTarget)errs.push('没用到目标词');
  const fresh=Array.isArray(obj&&obj.newWords)?obj.newWords:[];
  if(fresh.length>6)errs.push('生词过多');
  const q=obj&&obj.question||{};
  if(!String(q.stem||'').trim())errs.push('题干');
  if(!Array.isArray(q.options)||q.options.length!==3)errs.push('选项');
  if(!Number.isInteger(q.answer)||q.answer<0||q.answer>2)errs.push('答案');
  return errs;
}
function passagePrompt(word,meaning,pool,retry,lastErr){
  return ['你在给一位中国学生写可理解输入短文。目标词：'+word+'（'+meaning+'）。',
    '要求：',
    '1. 3 到 5 句英文，讲同一个具体小场景，句子连贯，每句 5 到 12 个词。',
    '2. 除目标词外，每句最多再出现 1 个学生可能不认识的词；整段生词不超过 4 个。',
    '3. 句子里只写英文，不要括号、不要方括号、不要任何标注或中文。',
    '4. 另出 1 道理解题：英文题干、3 个英文选项（选项只用常见词）、1 个正确下标。',
    '5. newWords 里列出除目标词之外的生词，没有就给空数组。',
    '只输出 JSON：{"sentences":["..."],"newWords":["..."],"question":{"stem":"...","options":["a","b","c"],"answer":0}}',
    '学生已学过的一部分词（优先选这些）：'+pool.slice(0,200).join(' '),
    retry?('上一版不合格（'+lastErr+'），这次句子更短、生词更少。'):''
  ].filter(Boolean).join(String.fromCharCode(10));
}
async function passageMake(word,meaning){
  passage={state:'loading',word,meaning};
  if(!aiReady()){passage={state:'unconfigured',word,meaning};return;}
  const pool=knownPool();
  let lastErr='生成失败';
  for(let attempt=0;attempt<2;attempt++){
    try{
      const cfg=aiCfg(),base=cfg.url.replace(/\/+$/,'');
      const res=await fetch(`${base}/gemini/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,{
        method:'POST',headers:{'Content-Type':'application/json','X-Proxy-Key':cfg.key},
        body:JSON.stringify({contents:[{parts:[{text:passagePrompt(word,meaning,pool,attempt>0,lastErr)}]}],generationConfig:{temperature:0.7,maxOutputTokens:1200}})
      });
      const data=await res.json().catch(()=>null);
      if(!res.ok)throw Error(data?.error?.message||`HTTP ${res.status}`);
      const text=((data?.candidates?.[0]?.content?.parts)||[]).map(x=>x.text||'').join('').trim();
      const obj=JSON.parse((text.match(/\{[\s\S]*\}/)||[''])[0]||'null');
      const errs=passageErrors(obj,word);
      if(!errs.length){
        passage={state:'done',word,meaning,sentences:obj.sentences,newWords:Array.isArray(obj.newWords)?obj.newWords:[],question:obj.question,answered:false,correct:false};
        return;
      }
      lastErr=errs.slice(0,2).join(' / ');
    }catch(error){lastErr=String(error.message||error);}
  }
  passage={state:'error',word,meaning,error:lastErr};
}
function passageSnapshot(word,meaning){return passage;}
function aiSnapshot(){return {...ai,configured:aiReady(),passage}}
function aiPrompt(word,meaning){
  return `你在带一位中国四级水平的学生背单词。单词：${word}。词书释义：${meaning}。\n只输出三行，不要 markdown、不要序号：\n第一行：一句不超过 28 字的中文讲解，点出最容易混的地方或记忆抓手；\n第二行：一个英文例句，只用高频词，不超过 10 个词；\n第三行：该例句的中文翻译。`;
}
async function aiExplain({word,meaning}){
  const cfg=aiCfg();
  if(!aiReady()){ai={state:'unconfigured',text:'尚未填写中转地址与密钥',word};return;}
  ai={state:'loading',text:'',word};
  try{
    const base=cfg.url.replace(/\/+$/,'');
    const res=await fetch(`${base}/gemini/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`,{
      method:'POST',headers:{'Content-Type':'application/json','X-Proxy-Key':cfg.key},
      body:JSON.stringify({contents:[{parts:[{text:aiPrompt(word,meaning)}]}],generationConfig:{temperature:0.4,maxOutputTokens:400}})
    });
    const data=await res.json().catch(()=>null);
    if(!res.ok)throw Error(data?.error?.message||`HTTP ${res.status}`);
    const text=((data?.candidates?.[0]?.content?.parts)||[]).map(part=>part.text||'').join('').trim();
    if(!text)throw Error('模型没有返回内容');
    ai={state:'done',text,word};
  }catch(error){ai={state:'error',text:String(error.message||error),word}}
}
const ready=(async()=>{
  selectPlayer(null);
  session=new Session('/learning.json');
})();
ready.catch(error=>{window.WordGameError='无法读取学习存档：'+error.message;});

window.WordGame={
  ready,
  isMobileLayout,
  stageMetrics,
  command(json){
    try{
      if(!session)throw Error(window.WordGameError||'学习存档尚未载入。');
      const {action='state',payload={}}=JSON.parse(json);
      if(action==='ai_explain'){aiExplain(payload);return JSON.stringify({ok:true,ai:aiSnapshot()});}
      if(action==='ai_clear'){ai={state:'idle',text:'',word:''};return JSON.stringify({ok:true,ai:aiSnapshot()});}
      if(action==='passage_start'){
        const snap=session.passageStart();
        const first=session.passage&&session.passage.pool[0];
        if(first)passageMake(first.word,first.meaning);
        return JSON.stringify({ok:true,...snap,ai:aiSnapshot()});
      }
      if(action==='passage_next'){
        if(!session.passage)session.passageStart();
        const next=session.passage&&session.passage.pool[session.passage.index];
        if(!next){passage={state:'error',error:'这一轮的词都读完了，回基地开始新的一轮。'};return JSON.stringify({ok:true,...session.command('state'),ai:aiSnapshot()});}
        passageMake(next.word,next.meaning);
        return JSON.stringify({ok:true,...session.command('state'),ai:aiSnapshot()});
      }
      if(action==='passage_answer'){
        if(passage.state!=='done')throw Error('这一段还没生成好。');
        const ok=Number(payload.index)===Number(passage.question.answer);
        const snap=session.passageRecord(ok);
        passage={...passage,answered:true,correct:ok,chosen:Number(payload.index)};
        return JSON.stringify({ok:true,...snap,ai:aiSnapshot()});
      }
      if(action==='mobile_plan_start'){
        const result=startSavedPlan(session,payload);
        return JSON.stringify({ok:true,...result,uiAction:'daily_start',ai:aiSnapshot()});
      }
      return JSON.stringify({ok:true,...session.command(action,payload),ai:aiSnapshot()});
    }catch(error){return JSON.stringify({ok:false,error:error.message});}
  },
  backup:exportSave,
  status(){return JSON.stringify({ready:!!session,error:window.WordGameError??'',storage:'browser-local'});},
  ai:()=>aiSnapshot()
};
