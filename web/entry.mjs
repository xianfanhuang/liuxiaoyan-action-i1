import {Session} from '../godot/bridge/session.mjs';
import {exportSave,selectPlayer} from './storage.mjs';
import {startSavedPlan} from '../godot/bridge/plan-start.mjs';
import {isMobileLayout,stageMetrics} from './layout.mjs';
import './speech.mjs';

let session;

// AI 讲解：密钥与地址只存在本机 localStorage，不进仓库、不上传。
const AI_URL='liuxiaoyan-action:ai-url',AI_KEY='liuxiaoyan-action:ai-key',AI_MODEL='liuxiaoyan-action:ai-model';
let ai={state:'idle',text:'',word:''};
const aiCfg=()=>({url:(localStorage.getItem(AI_URL)||'').trim(),key:(localStorage.getItem(AI_KEY)||'').trim(),model:(localStorage.getItem(AI_MODEL)||'gemini-3.5-flash-lite').trim()});
const aiReady=()=>{const c=aiCfg();return !!(c.url&&c.key)};
function aiSnapshot(){return {...ai,configured:aiReady()}}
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
