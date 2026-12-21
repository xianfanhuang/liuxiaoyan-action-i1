// 用中转站的 Gemini TTS 批量生成真人级语音。密钥只从环境变量读，绝不写进仓库。
import FS from 'fs';
import {spawnSync} from 'child_process';

const ENDPOINT=(process.env.RELAY_URL||'https://proxy.msai.eu.cc').replace(/\/+$/,'')+'/gemini/v1beta/models/gemini-2.5-flash-preview-tts:generateContent';
const KEY=process.env.RELAY_KEY;
const VOICE=process.env.TTS_VOICE||'Kore';
const OUT=process.env.TTS_OUT||'docs/tts-sample';

if(!KEY){console.error('缺少 RELAY_KEY');process.exit(1);}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

async function tts(text){
  const body={contents:[{parts:[{text}]}],generationConfig:{responseModalities:['AUDIO'],
    speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:VOICE}}}}};
  for(let attempt=0;attempt<Number(process.env.TTS_RETRY||4);attempt++){
    const r=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json','X-Proxy-Key':KEY},body:JSON.stringify(body),signal:AbortSignal.timeout(Number(process.env.TTS_TIMEOUT||90000))});
    const d=await r.json().catch(()=>null);
    const data=d?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if(r.ok&&data?.data)return Buffer.from(data.data,'base64');
    const busy=r.status===403||r.status===429||r.status>=500||(r.ok&&!data?.data);
    if(!busy)throw Error('TTS '+r.status+' '+JSON.stringify(d).slice(0,160));
    await sleep(1500*(attempt+1));
  }
  throw Error('TTS 连续失败：'+text);
}

function encode(pcm,file,speed=1){
  const filters=speed===1?[]:['-filter:a',`atempo=${speed}`];
  const r=spawnSync('ffmpeg',['-y','-loglevel','error','-f','s16le','-ar','24000','-ac','1','-i','pipe:0',...filters,
    '-c:a','libopus','-b:a','24k','-application','voip',file],{input:pcm});
  if(r.status!==0)throw Error('ffmpeg 失败 '+file+' '+String(r.stderr).slice(0,200));
}
function duration(file){
  const r=spawnSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',file],{encoding:'utf8'});
  return Math.round(Number(r.stdout.trim())*1000)/1000;
}

const items=JSON.parse(FS.readFileSync(process.env.TTS_LIST||'tools/tts_sample.json','utf8'));
FS.mkdirSync(OUT,{recursive:true});
const manifest=[];
const failed=[];
for(const item of items){
  const existing=`${OUT}/${item.id}.ogg`;
  if(FS.existsSync(existing)&&FS.statSync(existing).size>1200){
    const entry={...item,file:`${item.id}.ogg`,ms:duration(existing),bytes:FS.statSync(existing).size,voice:VOICE};
    if(item.speeds){const pcm0=null;entry.speedsPending=true;}
    manifest.push(entry);console.log('已存在',item.ms??'',item.text);continue;
  }
  let pcm=null;
  try{pcm=await tts(item.text);}catch(error){failed.push({id:item.id,error:String(error.message).slice(0,80)});console.log('跳过',item.id,String(error.message).slice(0,60));continue;}
  const base=item.id;
  const file=`${OUT}/${base}.ogg`;
  encode(pcm,file);
  const entry={...item,file:`${base}.ogg`,ms:duration(file),bytes:FS.statSync(file).size,voice:VOICE};
  if(item.speeds)for(const s of item.speeds){
    const f2=`${OUT}/${base}@${s}x.ogg`;encode(pcm,f2,s);
    entry[`file@${s}x`]=`${base}@${s}x.ogg`;
  }
  manifest.push(entry);
  console.log(entry.ms+'s',entry.bytes+'B',item.text);
  await sleep(400);
}
FS.writeFileSync(`${OUT}/manifest.json`,JSON.stringify({voice:VOICE,model:'gemini-2.5-flash-preview-tts',items:manifest},null,1));
console.log('完成',manifest.length,'条，失败',failed.length,failed.map(x=>x.id).join(','));
if(failed.length)FS.writeFileSync(`${OUT}/failed.json`,JSON.stringify(failed,null,1));
