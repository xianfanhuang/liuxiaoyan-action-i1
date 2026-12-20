import {existsSync,readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {fsrs,createEmptyCard,Rating} from '../vendor/ts-fsrs/index.mjs';
import {allBookWords,requireBook} from './wordbooks.mjs';
import {corpusGate} from './known-base.mjs';
import {ANSWER_MODES,isChoice,shortMeaning} from './choice-questions.mjs';

// i+1 batching helpers -------------------------------------------------------
// Comprehending a batch gets harder than the words in it: three words that look
// alike (consider / considerable / considering) or share the same first sense
// read as near-duplicates for a beginner eye. Keep one "new idea" per slot.
const stem = word => String(word?.word ?? word ?? '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 5);
const senseTokens = word =>
  new Set(
    String(word.meaning ?? '')
      .split(/[；;]/)
      .flatMap(group => group.replace(/^\s*[a-z]{1,6}\.\s*/i, '').split(/[,，、\/\n]/))
      .map(x => x.replace(/\s+/g, '').trim())
      .filter(Boolean)
  );
const nearDuplicate = (a, b) => {
  if (stem(a) === stem(b)) return true;
  if (shortMeaning(a).replace(/\s+/g, '') === shortMeaning(b).replace(/\s+/g, '')) return true;
  const x = senseTokens(a);
  const y = senseTokens(b);
  let hit = 0;
  for (const item of y) if (x.has(item)) hit += 1;
  const smaller = Math.min(x.size, y.size) || 1;
  return hit >= 2 || hit / smaller >= 0.6;
};
export const batchWords = (rows, size) => {
  const picked = [];
  const skipped = [];
  for (const word of rows) {
    if (picked.length >= size) break;
    if (picked.some(x => nearDuplicate(x, word))) skipped.push(word);
    else picked.push(word);
  }
  for (const word of skipped) {
    if (picked.length >= size) break;
    picked.push(word);
  }
  return picked;
};

const scheduler=fsrs({enable_fuzz:false,enable_short_term:true,request_retention:0.9,maximum_interval:365});
const DAY=86400000;
export const reviewDelay=(due,now)=>{
  const minutes=Math.ceil((new Date(due)-now)/60000);
  return minutes<=0?'现在复习':minutes<60?`${minutes} 分钟后`:minutes<1440?`${Math.ceil(minutes/60)} 小时后`:`${Math.ceil(minutes/1440)} 天后`;
};
const retention=(card,now)=>card?.stability>0&&card.last_review?scheduler.forgetting_curve(Math.max(0,(now-new Date(card.last_review))/DAY),card.stability):null;
export const SOURCES={new:'未学新词',due:'到期复习',wrong:'错词巩固',saved:'我的收藏',all:'全部词汇'};
export const PILLARS=Object.freeze({space:'空间图式',flow:'能量流向',skeleton:'句型骨架',explicit:'关系显性化',force:'动词作用力'});
export const STAGES=Object.freeze({novice:'陌生',recognize:'辨认',recall:'回忆',produce:'独立产出'});
const DIM_LABELS=Object.freeze({breadth:'词汇广度',listen:'听力辨识',recall:'回忆独立度',structure:'结构掌握'});
const LEVEL_LABELS=Object.freeze({cold:'冷启动',beginner:'入门',intermediate:'基础',advanced:'进阶'});
export const localDay=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const validPos=new Set(['all','noun','verb','adjective']);
const matchesPos=(w,pos)=>pos==='all'||({noun:/(^|[\s;；])n\./i,verb:/(^|[\s;；])v[ti]?\./i,adjective:/(^|[\s;；])(?:a|adj)\./i}[pos]?.test(w.meaning));
const cleanCard=card=>({...card,due:new Date(card.due),...(card.last_review?{last_review:new Date(card.last_review)}:{})});

export class StudyPlanner {
  constructor(path=null,now=()=>new Date()){
    this.path=path;this.now=now;this.cache=null;this.memoryCache=null;this.dailyCache=null;
    this.revision=0;this.selectionCache=new Map();this.selectionEpoch='';this.selectionProfile=null;
    this.data={version:1,settings:{source:'new',pos:'all',chapter:0,batch:10,goal:20,recall:false,calm:false,planMode:'daily',answerMode:'listen_picture'},cards:{},days:{},evidence:{}};
    if(path&&existsSync(path)){
      const stored=JSON.parse(readFileSync(path,'utf8'));
      if(stored.version!==1||!stored.cards||!stored.days)throw Error('学习计划文件无法识别，请保留备份后检查。');
      this.data={...this.data,...stored,settings:{...this.data.settings,...stored.settings}};
    }
    // 听力优先：拼写是历史默认值，不是用户的选择，迁移一次到听音选图。
    if(this.data.settings.answerMode==='spelling'&&!this.data.settings.listenMigrated){
      this.data.settings.answerMode='listen_picture';this.data.settings.listenMigrated=true;
    }
  }
  save(){
    this.revision++;this.selectionCache.clear();
    this.cache=null;this.memoryCache=null;this.dailyCache=null;
    if(!this.path)return;
    mkdirSync(dirname(this.path),{recursive:true});
    writeFileSync(this.path+'.tmp',JSON.stringify(this.data));renameSync(this.path+'.tmp',this.path);
  }
  configure(p){
    const s={...this.data.settings};
    if(p.answerMode!==undefined){if(!Object.hasOwn(ANSWER_MODES,p.answerMode))throw Error('请选择拼写、选词义或选单词。');s.answerMode=p.answerMode;}
    if(p.planMode!==undefined){if(!['daily','custom'].includes(p.planMode))throw Error('请选择今日计划或自主练习。');s.planMode=p.planMode;}
    if(p.selectedBook!==undefined){requireBook(p.selectedBook);s.selectedBook=p.selectedBook;}
    if(p.source!==undefined){if(!Object.hasOwn(SOURCES,p.source))throw Error('未知学习范围。');s.source=p.source;s.chapter=0;}
    if(p.pos!==undefined){if(!validPos.has(p.pos))throw Error('未知词性。');s.pos=p.pos;s.chapter=0;}
    if(p.chapter!==undefined)s.chapter=Math.max(0,Math.floor(Number(p.chapter)||0));
    // 每日目标放宽到 5–300 的 5 的倍数：留出「加一组」的大目标档位。
    for(const key of ['batch','goal'])if(p[key]!==undefined){
      const ok=key==='batch'?[5,10,15,50,100,150].includes(p[key]):Number.isInteger(p[key])&&p[key]>=5&&p[key]<=300&&p[key]%5===0;
      if(!ok)throw Error('请选择支持的学习数量。');s[key]=p[key];
    }
    if(p.recall!==undefined)s.recall=!!p.recall;
    // 低压模式：学习任务的计时停走，不因超时受击；Boss 挑战不受影响。
    if(p.calm!==undefined)s.calm=!!p.calm;
    this.data.settings=s;this.save();
  }
  day(date=this.now()){
    const key=localDay(date);
    const d=this.data.days[key]??{words:[],attempts:0,correct:0,checked:false,goal:this.data.settings.goal};
    return {...d,reviewed:d.reviewed??[],dueTarget:d.dueTarget??null};
  }
  dayStatus(){
    const now=this.now(),today=localDay(now),d=this.day(now),goal=d.checked?d.goal:this.data.settings.goal;
    // 打卡拆两栏：新词达标 + 当日到期的复习清账（上限取每日目标，避免旧账无限堆叠）。
    const reviewCount=d.reviewed?.length??0,dueTarget=Math.min(d.dueTarget??0,goal),reviewLeft=Math.max(0,dueTarget-reviewCount);
    let streak=0,cursor=new Date(now);
    if(!d.checked)cursor.setDate(cursor.getDate()-1);
    for(let i=0;i<5000;i++){
      if(!this.data.days[localDay(cursor)]?.checked)break;
      streak++;cursor.setDate(cursor.getDate()-1);
    }
    const week=[];
    for(let i=6;i>=0;i--){const date=new Date(now);date.setDate(date.getDate()-i);const key=localDay(date);week.push({date:key,count:this.data.days[key]?.words.length??0,checked:!!this.data.days[key]?.checked});}
    return {date:today,count:d.words.length,practiceRecallCount:d.practiceRecalled?.length??0,recallCount:d.recalled?.length??0,reviewCount,reviewTarget:dueTarget,reviewLeft,newLeft:Math.max(0,goal-d.words.length),goal,checked:d.checked,ready:d.words.length>=goal&&reviewCount>=dueTarget,streak,totalDays:Object.values(this.data.days).filter(x=>x.checked).length,accuracy:d.attempts?Math.round(d.correct/d.attempts*100):0,week};
  }
  // 记忆强度 0–1：间隔越长、独立回忆次数越多越稳。战斗伤害与答错惩罚都按它缩放。
  strengthOf(id){
    const card=this.data.cards[id],e=this.data.evidence[id];
    if(!card)return 0;
    const interval=Math.max(0,Number(card.scheduled_days)||0);
    return Math.max(0,Math.min(1,Math.min(1,interval/60)*0.7+Math.min(1,(e?.independent??0)/4)*0.3));
  }
  checkIn(){
    const status=this.dayStatus();if(status.checked)return status;
    if(!status.ready)throw Error(status.newLeft>0?`今天还需完成 ${status.newLeft} 个不同单词。`:`到期复习还差 ${status.reviewLeft} 个词，先清账再打卡。`);
    const key=localDay(this.now());this.data.days[key]={...this.day(),checked:true,goal:status.goal};this.save();return this.dayStatus();
  }
  record(word,correct,assisted,context={}){
    const now=this.now(),key=localDay(now),d=this.day(now);
    d.attempts++;if(correct)d.correct++;
    // 打卡口径：答对就计入。新词第一次就答对算，复习时答对算，选择题辨认答对也算；
    // 只有答错、跳过不推进。是否独立回忆不影响今日进度，那部分交给掌握度证据链。
    if(correct&&!d.words.includes(word.id))d.words.push(word.id);
    // 到期复习单独记账：只在「本来到期、这次答对」时推进清账进度。
    const wasDue=!!this.data.cards[word.id]&&new Date(this.data.cards[word.id].due)<=now;
    if(correct&&wasDue){d.reviewed??=[];if(!d.reviewed.includes(word.id))d.reviewed.push(word.id);}
    if(d.dueTarget==null)d.dueTarget=Object.values(this.data.cards).filter(c=>new Date(c.due)<=now).length;
    this.data.days[key]=d;
    const previous=this.data.cards[word.id];
    const evidence=this.data.evidence[word.id]??{independent:0,spaced:0,recallDays:[],history:[],unresolved:false};
    // 桩点标签：错题要能追溯到所属五桩；普通词书没有桩，记 null。
    const pillar=context.module||word.module||evidence.pillar||null;
    if(pillar)evidence.pillar=pillar;
    // 回流复验基线：本次之前是否处于薄弱 / 有错，供二次答对记复验通过。
    const wasWeak=!!evidence.unresolved||Object.keys(evidence.errPillars??{}).length>0;
    const sameAttempt=!!context.attempt&&evidence.attempt===context.attempt;
    const elapsed=previous?now-new Date(previous.last_review):Infinity;
    const due=!previous||new Date(previous.due)<=now;
    const choice=isChoice(context.answerMode),recognized=choice&&correct&&!assisted;
    const independent=correct&&!assisted&&!choice;
    if(independent){d.practiceRecalled??=[];if(!d.practiceRecalled.includes(word.id))d.practiceRecalled.push(word.id);}
    const rating=!correct||(assisted&&context.recall)?Rating.Again:choice||assisted?Rating.Hard:Rating.Good;
    // Copying cannot postpone a mature card; rapid corrections/retries are one review.
    // 阅读理解这类「不打断排期」的场合传 schedule:false：只记证据，不动 FSRS 间隔。
    const accepted=context.schedule===false?false:!sameAttempt&&(!previous||(rating===Rating.Again&&(previous.lastRating!==Rating.Again||elapsed>=60000))||((independent||recognized)&&due&&elapsed>=60000));
    const intervalBefore=Math.max(0,Number(previous?.scheduled_days)||0);
    const retentionBefore=previous?retention(previous,now):null;
    let intervalAfter=intervalBefore;
    if(accepted){
      const card=previous?cleanCard(previous):createEmptyCard(now);
      const next=scheduler.repeat(card,now)[rating].card;
      intervalAfter=Math.max(0,Number(next.scheduled_days)||0);
      this.data.cards[word.id]={...next,lastRating:rating,word:word.word};
      evidence.history.push({at:now.toISOString(),rating,independent,before:retention(previous,now),due:next.due});
      evidence.history=evidence.history.slice(-64);
      if(recognized){evidence.recognized=(evidence.recognized??0)+1;evidence.lastRecognition=now.toISOString();}
      if(independent){
        evidence.independent++;
        if(previous){evidence.spaced++;d.reviewed??=[];if(!d.reviewed.includes(word.id))d.reviewed.push(word.id);}
        if(!evidence.recallDays.includes(key))evidence.recallDays.push(key);
        evidence.unresolved=false;
        d.recalled??=[];if(!d.recalled.includes(word.id))d.recalled.push(word.id);
      }
    }
    if(!correct||(assisted&&context.recall)){
      evidence.unresolved=true;
      // 错因归桩：错题记到所属五桩，供按桩回流；普通词书没有桩，跳过。
      const pillar=evidence.pillar||null;
      if(pillar){
        evidence.errPillars=evidence.errPillars||{};
        evidence.errPillars[pillar]=(evidence.errPillars[pillar]??0)+1;
      }
    }else if(wasWeak){
      // 缺口回流复验：薄弱 / 有错的词二次答对，记一次复验通过，解除未决状态。
      evidence.reverify=(evidence.reverify??0)+1;
      evidence.lastReverify=now.toISOString();
      evidence.unresolved=false;
    }
    if(context.attempt)evidence.attempt=context.attempt;
    // 听力三关第一关的原始证据：反应时、对错、错因。归因决定后面给什么题。
    const ms=Number(context.latency);
    if(Number.isFinite(ms)&&ms>=0&&ms<60000){
      const L=evidence.listen??{n:0,ok:0,sum:0,fast:0,missAudio:0,missFamily:0,missUnknown:0,days:[]};
      L.n++;L.sum+=Math.min(ms,20000);
      if(correct){L.ok++;if(ms<1000)L.fast++;}
      else{
        const kind=context.errorKind==='missFamily'?'missFamily':context.errorKind==='missUnknown'?'missUnknown':'missAudio';
        L[kind]=(L[kind]??0)+1;
      }
      if(!L.days.includes(key))L.days.push(key);
      if(L.days.length>30)L.days=L.days.slice(-30);
      evidence.listen=L;
    }
    // 通用错因计数：跨听力/拼写/句子三条路径，与听力专属 listen 统计分开。
    // 拼写/句子细类由 miss-classify 规则器判（context.classifiedKind）；选择题沿用 errorKind。
    if(!correct){
      const kind=context.classifiedKind||context.errorKind||'';
      if(kind){
        evidence.errKinds=evidence.errKinds??{};
        evidence.errKinds[kind]=(evidence.errKinds[kind]??0)+1;
      }
    }
    this.data.evidence[word.id]=evidence;
    this.save();
    const card=this.data.cards[word.id];
    return {wordId:word.id,word:word.word,meaning:word.meaning,phonetic:word.phonetic??'',pillar:evidence.pillar||null,correct,independent,recognized,accepted,
      strength:this.strengthOf(word.id),retention:retentionBefore===null?null:Math.round(retentionBefore*100),
      intervalBefore,intervalAfter,gainDays:Math.max(0,intervalAfter-intervalBefore),
      kind:!correct?'wrong':recognized?'recognition':context.corrected?'corrected':independent?'recall':context.recall?'hinted':'copy',
      due:card?.due??null,reviewIn:card?reviewDelay(card.due,now):'未排期',
      message:choice?(correct?'辨认正确；还可用拼写检验记忆。':'看清正确答案，稍后再练这个词。'):!correct?'校对拼写后再试；稍后还会安排回忆。':!independent?'拼写正确；还需遮住答案独立回忆。':accepted?'独立回忆成功，复习时间已更新。':'本次拼写正确；原复习时间保留。'};
  }
  selection(book,profile,overrides={}){
    requireBook(book);const now=this.now(),s={...this.data.settings,...overrides};
    const epoch=Math.floor(now.getTime()/1000);
    if(this.selectionEpoch!==epoch||this.selectionProfile!==profile){this.selectionCache.clear();this.selectionEpoch=epoch;this.selectionProfile=profile;}
    const key=JSON.stringify([book,s]);
    if(this.selectionCache.has(key))return this.selectionCache.get(key);
    const saved=new Set(profile.notebook?.saved??[]),cards=this.data.cards;
    const base=allBookWords(book).filter(w=>matchesPos(w,s.pos));
    const seen=w=>!!cards[w.id]||!!profile.words[w.id];
    const due=w=>seen(w)&&new Date(cards[w.id]?.due??profile.words[w.id]?.due??0).getTime()<=now.getTime();
    const wrong=w=>{const e=this.data.evidence[w.id];const err=e?.errPillars&&Object.keys(e.errPillars).length>0;return e?.unresolved||cards[w.id]?.lastRating===Rating.Again||(err&&!e?.reverify)||(!cards[w.id]&&(profile.words[w.id]?.attempts??0)>(profile.words[w.id]?.correct??0)&&(profile.words[w.id]?.streak??0)<3);};
    const rules={new:w=>!seen(w),due,wrong,saved:w=>saved.has(w.id),all:()=>true};
    const counts=Object.fromEntries(Object.entries(rules).map(([k,fn])=>[k,base.filter(fn).length]));
    // 薄弱桩定向：有薄弱 / 错因的桩优先进入复习与错词批次；其余按原规则排序。
    const focus=this.focusPillars(book).map(g=>g.pillar);
    const focusSet=new Set(focus);
    const focusRank=w=>{const e=this.data.evidence[w.id];const p=e?.pillar||w.module;return (p&&focusSet.has(p))?0:1;};
    const focusPillars=this.focusPillars(book);
    // New words are ordered by nearest known anchor first (same word stem as a
    // word already met), then by frequency: the closest step above what is known
    // is the cheapest one to take. Without any known word this reduces to the
    // original frequency order.
    const anchors = s.source === 'new' ? new Set(allBookWords(book).filter(seen).map(stem)) : null;
    const anchorRank = w => (anchors && anchors.has(stem(w)) ? 0 : 1);
    const rows=base.filter(rules[s.source]).sort((a,b)=>{const f=focusRank(a)-focusRank(b);if(f)return f;return s.source==='due'?(new Date(cards[a.id]?.due??profile.words[a.id]?.due??0)-new Date(cards[b.id]?.due??profile.words[b.id]?.due??0))||a.frequency-b.frequency:anchorRank(a)-anchorRank(b)||a.frequency-b.frequency||a.word.localeCompare(b.word);});
    // 一章按 100 词切页，但一轮词数可以更大：每轮 150 时不能只给 100。
    const span=Math.max(100,Number(s.batch)||10);
    const chapters=Math.max(1,Math.ceil(rows.length/span)),chapter=Math.min(s.chapter,chapters-1);
    const range=rows.slice(chapter*span,chapter*span+span);
    const pool=s.source==='new'?batchWords(range,s.batch):range.slice(0,s.batch);
    const recallRequired=['due','wrong'].includes(s.source);
    const value={settings:{...s,chapter,recall:recallRequired||s.recall},recallRequired,counts,chapters,available:rows.length,rangeCount:range.length,pool,focusPillars,preview:pool.map(w=>({id:w.id,word:w.word,meaning:w.meaning,phonetic:w.phonetic??''})),sourceLabel:SOURCES[s.source]};
    if(this.selectionCache.size>=24)this.selectionCache.clear();
    this.selectionCache.set(key,value);return value;
  }
  dailySelection(book,profile){
    const key=JSON.stringify([book,this.data.settings,Math.floor(this.now().getTime()/1000)]);
    if(this.dailyCache?.key===key&&this.dailyCache.profile===profile)return this.dailyCache.value;
    const pace=this.paceAdjustment(book,profile);
    const today=this.dayStatus(),remaining=Math.max(0,today.goal-today.count);
    const due=this.selection(book,profile,{source:'due',pos:'all',chapter:0,recall:true});
    const fresh=this.selection(book,profile,{source:'new',pos:'all',chapter:0,recall:false});
    let action='done',pool=[],recall=false,title='今日计划已完成',detail='当前没有到期词。下次到期再来复习，也可以进入自主练习。';
    const freshCap=Math.round(remaining*pace.newShare);
    if(today.ready&&!today.checked){action='checkin';title='完成今日打卡';detail='今日总目标已达到。打卡后，仍可继续复习到期词。';}
    else if(due.available){action='review';pool=due.pool;recall=true;title='先复习到期词';detail='按到期时间从早到晚安排；根据中文独立拼写，提示后会穿插复测。';}
    else if(remaining&&fresh.available){action='learn';pool=fresh.pool.slice(0,Math.max(1,freshCap));title='学习一组新词';detail='先看词义、听读音并拼写，再遮住英文回忆同一组单词；同批已避开词形与词义相近的词。';}
    else if(remaining){action='empty';title='本书暂无未学新词';detail='当前也没有到期词。可以换一本词书，或进入自主练习巩固已学内容。';}
    if(isChoice(this.data.settings.answerMode)&&pool.length)detail='四选一辨认词义，答后查看解析；错题会穿插重练，辨认不计入独立拼写掌握。';
    const value={action,title,detail,book,remaining,due:due.available,newAvailable:fresh.available,recall,pool,pace,
      preview:pool.map(({id,word,meaning,phonetic=''})=>({id,word,meaning,phonetic})),
      count:pool.length,steps:pool.length*(recall||isChoice(this.data.settings.answerMode)?1:2),settings:{source:recall?'due':'new',recall,answerMode:this.data.settings.answerMode},sourceLabel:recall?'今日到期复习':'今日新词'};
    this.dailyCache={key,profile,value};return value;
  }
  listeningPassed(id){
    const L=this.data.evidence[id]?.listen;
    if(!L||!L.n)return false;
    return L.ok>=3&&L.days.length>=3&&L.fast>=2&&L.sum/L.n<1200;
  }
  listenStats(){
    let words=0,attempts=0,sum=0,ok=0,fast=0,audio=0,family=0,unknown=0;
    for(const [id,e] of Object.entries(this.data.evidence)){
      const L=e?.listen;if(!L||!L.n)continue;
      attempts+=L.n;sum+=L.sum;ok+=L.ok;fast+=L.fast??0;
      audio+=L.missAudio??0;family+=L.missFamily??0;unknown+=L.missUnknown??0;
      if(this.listeningPassed(id))words++;
    }
    return {words,attempts,avgMs:attempts?Math.round(sum/attempts):0,fastRate:attempts?Math.round(fast/attempts*100):0,
      accuracy:attempts?Math.round(ok/attempts*100):0,missAudio:audio,missFamily:family,missUnknown:unknown,target:5000};
  }
  // 回流复验指标：已复验通过数、仍未决数、带错因词数；回流复现率＝复验通过 /（未决＋复验通过）。
  reverifyStats(){
    let reverified=0,unresolved=0,errWords=0;
    for(const e of Object.values(this.data.evidence)){
      if((e.reverify??0)>0)reverified++;
      if(e.unresolved)unresolved++;
      if(Object.keys(e.errPillars??{}).length>0)errWords++;
    }
    const base=unresolved+reverified;
    return {reverified,unresolved,errWords,recallRate:base?Math.round(reverified/base*100):0};
  }
  // 桩级薄弱汇总：把错题与低掌握词归到五桩，供定向句料与产出阶梯按桩回流。
  pillarStats(book=null){
    const now=this.now();
    const pool=book?allBookWords(book):[];
    const byId=new Map(pool.map(w=>[w.id,w]));
    const groups=new Map();
    for(const [id,e] of Object.entries(this.data.evidence)){
      const w=byId.get(id);
      const pillar=e.pillar||w?.module||null;
      if(!pillar)continue;
      const card=this.data.cards[id];
      const errs=e.errPillars?.[pillar]??0;
      const weak=!!e.unresolved||card?.lastRating===Rating.Again||this.strengthOf(id)<0.5;
      if(!groups.has(pillar))groups.set(pillar,{seen:0,weak:0,err:0,words:[]});
      const g=groups.get(pillar);g.seen++;g.err+=errs;
      const name=w?.word||card?.word||id;
      if(weak||errs>0){g.weak+=weak?1:0;g.words.push({id,word:name,err:errs,strength:Math.round(this.strengthOf(id)*100),retention:card?Math.round((retention(card,now)??0)*100):null});}
    }
    return [...groups.entries()].map(([pillar,g])=>({pillar,label:PILLARS[pillar]||pillar,seen:g.seen,weak:g.weak,err:g.err,words:g.words.sort((a,b)=>b.err-a.err||a.strength-b.strength)})).sort((a,b)=>(b.err+b.weak)-(a.err+a.weak));
  }
  // 薄弱桩清单：供定向派发与界面展示，仅保留有薄弱 / 错因的桩，按严重度排序。
  focusPillars(book=null){
    return this.pillarStats(book).filter(g=>g.weak>0||g.err>0).map(g=>({pillar:g.pillar,label:g.label,weak:g.weak,err:g.err}));
  }
  // 掌握阶梯：陌生 → 辨认 → 回忆 → 独立产出。依据独立回忆次数、间隔稳定性、未决状态落位，供题型升降级与画像展示。
  stageOf(id, profile, now=this.now()){
    const card=this.data.cards[id],e=this.data.evidence[id];
    const pw=profile?.words?.[id];
    const seen=!!card||!!e||!!pw;
    if(!seen)return {stage:'novice',label:STAGES.novice,reasons:['尚未见到这个词']};
    const independent=e?.independent??0;
    const stable=(e?.recallDays?.length??0)>=3&&(card?.scheduled_days??0)>=7&&card?.lastRating===Rating.Good&&!e?.unresolved&&new Date(card?.due??0)>now;
    if(independent>0)return stable
      ?{stage:'produce',label:STAGES.produce,reasons:['多次独立回忆','间隔稳定','未决已清']}
      :{stage:'recall',label:STAGES.recall,reasons:['有独立回忆','间隔尚不稳定']};
    return {stage:'recognize',label:STAGES.recognize,reasons:[(e?.recognized??0)>0?'辨认答对':'见过词义','尚未独立回忆']};
  }
  // 阶梯分布：按词书统计四档落位，供界面展示与后续按阶梯派发题型。
  stageBreakdown(book, profile){
    const pool=allBookWords(book);
    const counts={novice:0,recognize:0,recall:0,produce:0};
    const byStage={novice:[],recognize:[],recall:[],produce:[]};
    for(const w of pool){const s=this.stageOf(w.id,profile);counts[s.stage]++;byStage[s.stage].push(w.id);}
    return {counts,total:pool.length,byStage};
  }
  // 个人画像：四子维度 0–100 合成总档，标出最弱两维与可解释依据；无记录时回冷启动，规则路径可独立跑。
  profileSummary(book, profile){
    const now=this.now(),pool=allBookWords(book);
    const seen=pool.filter(w=>this.data.cards[w.id]||this.data.evidence[w.id]||profile?.words?.[w.id]);
    const g=corpusGate(pool);
    const ls=this.listenStats();
    let indWords=0,attempts=0,correct=0;
    const ek={};
    for(const e of Object.values(this.data.evidence)){if((e.independent??0)>0)indWords++;attempts+=e.attempt??0;correct+=e.correct??0;
      for(const[k,v] of Object.entries(e.errKinds??{}))ek[k]=(ek[k]??0)+v;}
    const ps=this.pillarStats(book);
    const breadth=pool.length?Math.round(seen.length/pool.length*100):0;
    const listen=ls.attempts?Math.round(ls.accuracy*0.7+ls.fastRate*0.3):0;
    const recall=seen.length?Math.round(indWords/seen.length*100):0;
    const structure=ps.length?Math.round(ps.reduce((a,p)=>a+Math.max(0,1-p.weak/p.seen),0)/ps.length*100):0;
    const dims={breadth,listen,recall,structure};
    const avg=Math.round(Object.values(dims).reduce((a,b)=>a+b,0)/4);
    const level=seen.length===0?'cold':avg<34?'beginner':avg<67?'intermediate':'advanced';
    const sorted=Object.entries(dims).sort((a,b)=>a[1]-b[1]);
    const weakDims=sorted.slice(0,2).map(([k])=>k);
    const miss=ls.missAudio>=ls.missFamily&&ls.missAudio>=ls.missUnknown?'missAudio':ls.missFamily>=ls.missUnknown?'missFamily':'missUnknown';
    const missLabel={missAudio:'听不清发音',missFamily:'辨错词族',missUnknown:'生词卡住'}[miss];
    const weakness=[];
    if(weakDims.includes('breadth'))weakness.push({dim:'breadth',detail:`已见 ${seen.length}/${pool.length} 词`});
    if(weakDims.includes('listen'))weakness.push({dim:'listen',detail:ls.attempts?`辨识正确率 ${ls.accuracy}%，错因偏 ${missLabel}`:'尚无听力记录'});
    if(weakDims.includes('recall'))weakness.push({dim:'recall',detail:seen.length?`独立回忆 ${indWords}/${seen.length} 词`:'尚无回忆记录'});
    if(weakDims.includes('structure'))weakness.push({dim:'structure',detail:ps.length?`薄弱桩 ${ps.filter(p=>p.weak>0).length}/${ps.length}`:'尚无结构记录'});
    const reasons=seen.length===0
      ?['暂无学习记录，按默认 i+1 档位，先以探针题估水平']
      :[`见过 ${seen.length}/${pool.length} 词`,`四档信号：词汇 ${breadth}、听力 ${listen}、回忆 ${recall}、结构 ${structure}`];
    return {level,levelLabel:LEVEL_LABELS[level],
      dims:Object.fromEntries(Object.entries(dims).map(([k,v])=>[k,{score:v,label:DIM_LABELS[k]}])),
      weakDims,weakness,seen:seen.length,total:pool.length,errKinds:ek,reasons};
  }
  // 难度与批次动态化：按画像水平、当日正确率、薄弱积压调批次、新复习配比与 i+1 阈值。
  // 只给建议值与依据，不改用户设置；模型不可用时规则路径独立可跑。
  paceAdjustment(book, profile){
    const today=this.dayStatus();
    const p=this.profileSummary(book,profile);
    const rv=this.reverifyStats();
    const reasons=[];
    let factor=1;
    const weakLoad=rv.unresolved+rv.errWords;
    let reviewBias=0;
    if(weakLoad>=5){reviewBias=0.3;reasons.push('待补薄弱词较多，先清复习');}
    else if(weakLoad>=2){reviewBias=0.15;}
    if(today.attempts>=5&&today.accuracy<60){factor=Math.min(factor,0.7);reasons.push('当日正确率偏低，减量巩固');}
    if(today.accuracy>=85&&today.streak>=3){factor=Math.min(1.15,factor);reasons.push('状态稳定，可维持或略加');}
    if(p.level==='cold'){factor=Math.min(factor,0.8);reasons.push('尚无记录，按小批次起步');}
    const base=this.data.settings.batch;
    const batch=Math.max(5,Math.round(base*factor/5)*5);
    const newShare=Math.max(0.4,Math.min(0.9,1-reviewBias));
    const gateLimit={cold:1,beginner:1,intermediate:2,advanced:3}[p.level]??1;
    return {factor:Math.round(factor*100)/100,batch,newShare:Math.round(newShare*100)/100,reviewBias,level:p.level,gateLimit,reasons};
  }
  // 出题侧 i+1 闸门阈值：随画像水平档，供 createChoice 注入。
  gateLimitFor(book, profile){return this.paceAdjustment(book,profile).gateLimit;}
  summary(book,profile){const {pool,...value}=this.selection(book,profile);const {pool:dailyPool,...daily}=this.dailySelection(book,profile);const pace=this.paceAdjustment(book,profile);const g=corpusGate(allBookWords(book),pace.gateLimit);const corpus={total:g.total,within:g.within,unknown:g.unknown,unknownDist:g.unknownDist,limit:g.limit};return {...value,daily,today:this.dayStatus(),listen:this.listenStats(),pillar:this.pillarStats(book),focusPillars:this.focusPillars(book),reverify:this.reverifyStats(),profile:this.profileSummary(book,profile),stages:this.stageBreakdown(book,profile),pace,corpus,scheduler:'FSRS 6 / ts-fsrs 5.2.3'};}
  wordStatus(w,profile,now=this.now()){
    const card=this.data.cards[w.id],e=this.data.evidence[w.id],due=card?.due??profile.words[w.id]?.due??0;
    const stable=(e?.recallDays.length??0)>=3&&(card?.scheduled_days??0)>=7&&card?.lastRating===Rating.Good&&!e?.unresolved&&new Date(due)>now;
    const date=new Date(due),dueAt=card?`${String(date.getMonth()+1).padStart(2,'0')}/${String(date.getDate()).padStart(2,'0')} ${String(date.getHours()).padStart(2,'0')}:${String(date.getMinutes()).padStart(2,'0')}`:'待安排';
    return {id:w.id,word:w.word,meaning:w.meaning,phonetic:w.phonetic??'',due,dueAt,reviewIn:reviewDelay(due,now),overdue:new Date(due)<=now,stable,stage:this.stageOf(w.id,profile,now).stage,stageLabel:this.stageOf(w.id,profile,now).label,
      status:e?.unresolved?'需重学':stable?'较稳定':(e?.independent??0)>0?'巩固中':'待独立回忆'};
  }
  memorySummary(book,profile,selectedId='',page=0){
    const now=this.now(),key=JSON.stringify([book,selectedId,page,Math.floor(now.getTime()/1000)]);
    if(this.memoryCache?.key===key&&this.memoryCache.profile===profile)return this.memoryCache.value;
    const rows=allBookWords(book).filter(w=>this.data.cards[w.id]||profile.words[w.id]).map(w=>this.wordStatus(w,profile,now)).sort((a,b)=>new Date(a.due)-new Date(b.due)||a.word.localeCompare(b.word));
    const selected=rows.find(w=>w.id===selectedId)??rows[0]??null;
    const pages=Math.max(1,Math.ceil(rows.length/6));page=Math.max(0,Math.min(page,pages-1));
    const forecast=[];
    for(let i=0;i<7;i++){
      const day=new Date(now);day.setDate(day.getDate()+i);const date=localDay(day);
      forecast.push({date,count:rows.filter(w=>i===0?new Date(w.due)<=new Date(day.getFullYear(),day.getMonth(),day.getDate(),23,59,59,999):localDay(new Date(w.due))===date).length});
    }
    let detail=null;
    if(selected){
      const card=this.data.cards[selected.id],e=this.data.evidence[selected.id];
      const elapsed=card?.last_review?Math.max(0,(now-new Date(card.last_review))/DAY):0;
      const horizon=Math.min(3650,Math.max(7,Math.ceil(elapsed+1),Math.ceil((card?.scheduled_days??0)*1.3)));
      detail={...selected,independent:e?.independent??0,spaced:e?.spaced??0,recallDays:e?.recallDays.length??0,
        lastReview:card?.last_review??null,retention:(e?.independent??0)>0?retention(card,now):null,elapsed,horizon,
        curve:card?.stability>0&&(e?.independent??0)>0?Array.from({length:41},(_,i)=>({day:horizon*i/40,r:scheduler.forgetting_curve(horizon*i/40,card.stability)})):[],history:e?.history.slice(-4)??[]};
    }
    const value={book:requireBook(book).name,seen:rows.length,due:rows.filter(w=>w.overdue).length,stable:rows.filter(w=>w.stable).length,
      needsRecall:rows.filter(w=>w.status==='待独立回忆').length,rows:rows.slice(page*6,page*6+6),page,pages,forecast,detail,targetRetention:0.9};
    this.memoryCache={key,profile,value};return value;
  }
}
