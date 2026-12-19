// 为世界观节点抽取 Tatoeba 真实句（CC BY 2.0 FR，人工中译），入库 worldview-corpus.json。
// 与 fetch-examples.mjs 同一套 i+1 / 句长 / 敏感词 / 人名过滤；已知词表复用 common-words + 三个考试词池。
//
// 用法：node tools/fetch_worldview_corpus.mjs [--per 3] [--dry]
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const booksDir = path.resolve(here, '../godot/data/books');
const cacheDir = path.resolve(here, '../.cache/tatoeba');
const corpusPath = path.join(booksDir, 'worldview-corpus.json');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const per = Number(arg('per', 3));
const dry = process.argv.includes('--dry');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const worldview = JSON.parse(readFileSync(path.join(booksDir, 'worldview.json'), 'utf8'));
const common = JSON.parse(readFileSync(path.join(booksDir, 'common-words.json'), 'utf8')).words;
const stopwords = JSON.parse(readFileSync(path.join(booksDir, 'stopwords.json'), 'utf8')).words;

const known = new Set([...stopwords, ...common].map(s => s.toLowerCase()));
for (const id of ['cet4', 'cet6', 'ky']) {
  const rows = JSON.parse(readFileSync(path.join(booksDir, `${id}.json`), 'utf8'));
  for (const row of rows) known.add(String(row.word).toLowerCase().replace(/[^a-z']/g, ''));
}
const STRIP_RE = /^(.*?)(?:s|es|ed|d|ing|ly|er|est|ies|ied)$/;
function isKnown(token) {
  const t = String(token).toLowerCase().replace(/[^a-z']/g, '');
  if (!t) return true;
  if (known.has(t)) return true;
  const m = STRIP_RE.exec(t);
  return !!(m && m[1].length > 2 && known.has(m[1]));
}
const GRIM_RE = /\b(die|died|dies|dead|death|kill|killed|murder|suicide|cancer|prison|jail|drunk|rape|war|gun|knife|bomb|shoot|shot|blood|terrorist|terrorism|drug|drugs|sex|hell|damn|idiot|stupid|hate|corpse|funeral|president|government|election|communist|capitalist|suck|sucks|crap|torpedo|torpedoes)\b/i;
const norm = s => String(s).toLowerCase().replace(/[^a-z']/g, '');

// 类别名（SV、subject first 等）不是句中词；框架介词 / 动词本身出现在例句里就用它，否则取例句实义词作锚点。
function anchorWord(entry) {
  if (entry.blank) return entry.blank;
  const toks = entry.example.toLowerCase().replace(/[^a-z'\s]/g, ' ').split(/\s+/).filter(Boolean);
  if (toks.some(t => norm(t) === norm(entry.word))) return entry.word;
  const stop = new Set(['the','a','an','it','he','she','we','i','you','his','her','my','me','him','is','are','was','were','be','been','and','or','in','on','at','to','of','for','with','by','over','under','through','across','along','between','among','into','onto','off','behind','beside','near','before','after','told','seems']);
  return toks.find(t => !stop.has(t) && !isKnown(t)) || toks[0] || entry.word;
}

function pickSentences(entry, results) {
  const target = norm(anchorWord(entry));
  const hand = entry.example.trim();
  const picked = [];
  const seen = new Set([hand]);
  for (const sentence of results) {
    if (picked.length >= per) break;
    const text = String(sentence.text ?? '').trim();
    if (!text || seen.has(text)) continue;
    const tokens = text.split(/\s+/);
    if (tokens.length < 3 || tokens.length > 14) continue;
    const exact = tokens.some(t => norm(t) === target);
    if (!exact && !tokens.some(t => norm(t).startsWith(target) && norm(t).length <= target.length + 3)) continue;
    if (GRIM_RE.test(text)) continue;
    const unknown = tokens.filter(t => /^[A-Za-z][A-Za-z'-]*$/.test(t) && !isKnown(t));
    const names = tokens.filter((t, i) => i > 0 && /^[A-Z][a-z]+$/.test(t));
    if (unknown.length > 1 || names.length > 1) continue;
    const zh = (sentence.translations ?? [])
      .flat()
      .filter(t => t.lang === 'cmn')
      .map(t => {
        const hans = (t.transcriptions ?? []).find(x => x.script === 'Hans');
        return (hans?.text ?? t.text ?? '').trim();
      })
      .filter(t => t && /[\u4e00-\u9fa5]/.test(t));
    if (!zh.length) continue;
    seen.add(text);
    picked.push({
      en: text, zh: zh[0], sentence: sentence.id,
      author: sentence.user?.username ?? '', license: sentence.license ?? 'CC BY 2.0 FR', source: 'Tatoeba',
    });
  }
  return picked;
}

async function fetchWord(word) {
  const file = path.join(cacheDir, `${word}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const url = `https://tatoeba.org/en/api_v0/search?from=eng&to=cmn&orphans=no&unapproved=no&sort=relevance&query=${encodeURIComponent(word)}`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(url, {headers: {'User-Agent': 'liuxiaoyan-action/iteration'}, signal: AbortSignal.timeout(12000)});
    if (res.ok) {
      const data = await res.json();
      const payload = {results: data.results ?? []};
      writeFileSync(file, JSON.stringify(payload));
      return payload;
    }
    await sleep(2000 * (attempt + 1));
  }
  return {results: []};
}

async function main() {
  mkdirSync(cacheDir, {recursive: true});
  const corpus = existsSync(corpusPath) ? JSON.parse(readFileSync(corpusPath, 'utf8')) : {};
  let filled = 0, miss = 0, sentences = 0;
  for (const [i, entry] of worldview.entries()) {
    const q = anchorWord(entry);
    const data = await fetchWord(q);
    const picks = pickSentences(entry, data.results);
    if (picks.length) { corpus[entry.id] = picks; filled += 1; sentences += picks.length; }
    else { miss += 1; }
    process.stdout.write(`\r${i + 1}/${worldview.length} nodes=${filled} miss=${miss} sentences=${sentences}`);
    await sleep(600);
  }
  process.stdout.write('\n');
  if (dry) {
    for (const entry of worldview.slice(0, 10)) {
      console.log(entry.word, '=>', (corpus[entry.id] ?? []).map(p => p.en).join(' | '));
    }
    return;
  }
  writeFileSync(corpusPath, JSON.stringify(corpus, null, 1));
  console.log(`worldview-corpus.json：覆盖 ${filled}/${worldview.length} 节点，${sentences} 句；未覆盖 ${miss}`);
}

main().catch(e => { console.error(e); process.exit(1); });
