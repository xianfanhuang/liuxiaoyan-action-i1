// 中转资源池体检：用一把有效 entry key 轮询各模型，统计 200 / 403(leaked) / 429 / 5xx。
// 用法：RELAY_KEY=xxx [RELAY_URL=https://proxy.msai.eu.cc] node tools/pool_probe.mjs [次数]
// 只做只读探测，不生成音频、不写仓库。
import {spawnSync} from 'child_process';

const BASE=(process.env.RELAY_URL||'https://proxy.msai.eu.cc').replace(/\/+$/,'');
const KEY=process.env.RELAY_KEY;
const ROUNDS=Number(process.argv[2]||20);
if(!KEY){console.error('缺少 RELAY_KEY');process.exit(1);}

const MODELS=[
  ['gemini-2.5-flash-preview-tts','/gemini/v1beta/models/{m}:generateContent'],
  ['gemini-3.1-flash-lite','/v1beta/models/{m}:generateContent'],
  ['gemini-3-flash-preview','/v1beta/models/{m}:generateContent'],
];

async function call(model,path){
  const url=BASE+path.replace('{m}',model);
  const body=path.includes('tts')
    ? JSON.stringify({contents:[{parts:[{text:'test'}]}],generationConfig:{responseModalities:['AUDIO']}})
    : JSON.stringify({model,messages:[{role:'user',content:'hi'}]});
  try{
    const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Proxy-Key':KEY,'Authorization':'Bearer '+KEY},body,signal:AbortSignal.timeout(20000)});
    const t=await r.text();
    let note='';
    if(/leaked/i.test(t))note='LEAKED';
    else if(/not.?found|404/i.test(t))note='NO_ROUTE';
    return [r.status,note];
  }catch(e){return ['NET',String(e.message).slice(0,40)];}
}

(async()=>{
  // 先取模型列表，看 entry key 是否有效
  const list=await fetch(BASE+'/v1/models',{headers:{'X-Proxy-Key':KEY,'Authorization':'Bearer '+KEY},signal:AbortSignal.timeout(10000)});
  console.log('GET /v1/models ->',list.status);
  for(const [m,path] of MODELS){
    const tally={};
    for(let i=0;i<ROUNDS;i++){
      const [s,n]=await call(m,path);
      const k=n?`${s}/${n}`:String(s);
      tally[k]=(tally[k]||0)+1;
      await new Promise(r=>setTimeout(r,300));
    }
    console.log(m,JSON.stringify(tally));
  }
})();
