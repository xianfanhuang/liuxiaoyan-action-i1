// Fill `example` / `translation` from Tatoeba (CC BY 2.0 FR) — real spoken-leaning
// sentences with human Chinese translations, which is exactly the "comprehensible
// input" layer the wordbooks were missing.
//
// Order of work follows the plan: spoken high-frequency first. We therefore walk
// each book by `frequency` ascending and stop at --limit words per book, so the
// words a learner actually meets first get examples first.
//
// Usage: node tools/fetch-examples.mjs --book cet4 --limit 300 [--dry]
// Side output keeps attribution: godot/data/books/examples.json
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const booksDir = path.resolve(here, '../godot/data/books');
const cacheDir = path.resolve(here, '../.cache/tatoeba');
const attrFile = path.join(booksDir, 'examples.json');

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const book = arg('book', 'cet4');
const limit = Number(arg('limit', '300'));
const dry = process.argv.includes('--dry');
const pageSize = 20;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// i+1 check: a sentence reads comfortably only if almost every other word is
// already in the learner's three wordbooks. Unknown tokens beyond one make the
// sentence itself the lesson instead of the target word.
function loadVocabulary() {
  const known = new Set();
  for (const id of ['cet4', 'cet6', 'ky']) {
    const rows = JSON.parse(readFileSync(path.join(booksDir, `${id}.json`), 'utf8'));
    for (const row of rows) known.add(String(row.word).toLowerCase().replace(/[^a-z']/g, ''));
  }
  return known;
}
const VOCAB = loadVocabulary();
const STRIP_RE = /^(.*?)(?:s|es|ed|d|ing|ly|er|est|ies|ied)$/;
function isKnown(token, extra) {
  const t = String(token).toLowerCase().replace(/[^a-z']/g, '');
  if (!t || extra.has(t)) return true;
  if (VOCAB.has(t)) return true;
  const m = STRIP_RE.exec(t);
  return !!(m && m[1].length > 2 && VOCAB.has(m[1]));
}
const NAME_RE = /\b(Tom|Mary|John|Jane|Bill|Bob|Alice|Jack|Mike|Boston|Tokyo|Paris|London)\b/;
// A study app should not serve a beginner sentence about dying or prison first.
// Content we do not want as the first sentence a beginner reads: violence,
// politics, and insults. Kept as a plain word list so it stays auditable.
const GRIM_RE = /\b(die|died|dies|dead|death|kill|killed|murder|suicide|cancer|prison|jail|drunk|rape|war|gun|knife|bomb|shoot|shot|blood|terrorist|terrorism|drug|drugs|sex|hell|damn|idiot|stupid|hate|corpse|funeral|president|government|election|communist|capitalist|suck|sucks|crap|shut up|torpedo|torpedoes)\b/i;
const norm = s => String(s).toLowerCase().replace(/[^a-z']/g, '');

export function pickExample(word, results) {
  const target = norm(word);
  const candidates = [];
  for (const sentence of results) {
    const text = String(sentence.text ?? '').trim();
    if (!text) continue;
    const tokens = text.split(/\s+/);
    if (tokens.length < 3 || tokens.length > 14) continue;
    // The word has to appear as a whole token (inflections are fine: -s/-ed/-ing).
    const exact = tokens.some(t => norm(t) === target);
    if (!exact && !tokens.some(t => norm(t).startsWith(target) && norm(t).length <= target.length + 3)) continue;
    if (GRIM_RE.test(text)) continue;
    // Vocabulary load: a sentence should carry at most two unfamiliar words on
    // top of the target, and at most one proper noun. This is the i+1 gate.
    const local = new Set([target]);
    const unknown = tokens.filter(t => /^[A-Za-z][A-Za-z'-]*$/.test(t) && !isKnown(t, local));
    const names = tokens.filter((t, i) => i > 0 && /^[A-Z][a-z]+$/.test(t));
    if (unknown.length > 2 || names.length > 1) continue;
    const zh = (sentence.translations ?? [])
      .flat()
      .filter(t => t.lang === 'cmn')
      .map(t => {
        const hans = (t.transcriptions ?? []).find(x => x.script === 'Hans');
        return {text: (hans?.text ?? t.text ?? '').trim(), id: t.id};
      })
      .filter(t => t.text && /[\u4e00-\u9fa5]/.test(t.text));
    if (!zh.length) continue;
    const words = tokens.length;
    let score = 0;
    score += Math.abs(words - 7); // short sentences read faster
    if (!exact) score += 2; // inflected form only: keep as fallback, not first choice
    score += unknown.length * 2 + names.length * 2;
    if (NAME_RE.test(text)) score += 4;
    if (/[?]$/.test(text)) score -= 1; // questions are the most spoken-like
    if (text.includes('"')) score += 2;
    if (words > 11) score += 3;
    candidates.push({score, text, zh: zh[0], id: sentence.id, author: sentence.user?.username ?? '', license: sentence.license ?? ''});
  }
  candidates.sort((a, b) => a.score - b.score);
  return candidates[0] ?? null;
}

async function fetchWord(word) {
  const file = path.join(cacheDir, `${word}.json`);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const url = `https://tatoeba.org/en/api_v0/search?from=eng&to=cmn&orphans=no&unapproved=no&sort=relevance&query=${encodeURIComponent(word)}`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(url, {headers: {'User-Agent': 'liuxiaoyan-action/iteration'}});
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
  const rows = JSON.parse(readFileSync(path.join(booksDir, `${book}.json`), 'utf8'));
  const queue = [...rows].sort((a, b) => a.frequency - b.frequency).slice(0, limit);
  const attribution = existsSync(attrFile) ? JSON.parse(readFileSync(attrFile, 'utf8')) : {};
  let filled = 0;
  let miss = 0;
  for (const [index, word] of queue.entries()) {
    const cached = existsSync(path.join(cacheDir, `${word.word}.json`));
    const data = await fetchWord(word.word);
    const pick = pickExample(word.word, data.results);
    // Re-running the picker (e.g. after tightening filters) must be able to clear
    // a sentence that no longer qualifies.
    word.example = '';
    word.translation = '';
    if (pick) {
      word.example = pick.text;
      word.translation = pick.zh.text;
      attribution[word.id] = {en: pick.text, zh: pick.zh.text, sentence: pick.id, translation: pick.zh.id, author: pick.author, license: pick.license || 'CC BY 2.0 FR', source: 'Tatoeba'};
      filled += 1;
    } else {
      miss += 1;
    }
    process.stdout.write(`\r${index + 1}/${queue.length} filled=${filled} miss=${miss}`);
    if (!cached) await sleep(1100);
  }
  process.stdout.write('\n');
  if (dry) {
    for (const w of queue.slice(0, 12)) console.log(w.word, '=>', w.example, '/', w.translation);
    return;
  }
  writeFileSync(path.join(booksDir, `${book}.json`), JSON.stringify(rows));
  writeFileSync(attrFile, JSON.stringify(attribution));
  console.log(`${book}: filled ${filled}, missed ${miss}, attribution entries ${Object.keys(attribution).length}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();