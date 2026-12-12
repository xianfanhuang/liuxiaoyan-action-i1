// Trim ECDICT meanings into a compact, readable core sense set.
//
// Why: the original meaning strings stack up to 8 senses per part of speech plus
// domain noise like "[计] 乘幂; DOS外部命令:...". As comprehensible input that is
// far above i+1 for a learner, and it pushes the spelling screen toward wall-of-text.
//
// Only `meaning` itself is rewritten: it is the single field the game renders,
// and every duplicated copy of the full sense list would be shipped inside the
// browser bundle (words are inlined into learning.js at build time).
//
// Usage: node tools/trim-meanings.mjs [--dry]
import {readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const booksDir = path.resolve(here, '../godot/data/books');
const MAX_SENSES_FIRST = 3;
const MAX_SENSES_OTHER = 2;
const MAX_GROUPS = 3;
const MAX_CHARS = 42;
const dry = process.argv.includes('--dry');

const POS_RE = /^\s*([a-z]{1,6}\.)\s*/i;
const DOMAIN_RE = /^\s*\[[^\]]*\]\s*/;

const splitSenses = (text) =>
  String(text)
    .replace(/，/g, ', ')
    .split(/[,\n]/)
    .map((x) => x.replace(DOMAIN_RE, '').replace(/\s+/g, ' ').trim())
    .filter((x) => x.length > 0 && !DOMAIN_RE.test(x));

export function trimMeaning(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return {meaning: text, senses: []};

  // Group separator in ECDICT is the full-width "；". A group that opens with a
  // domain tag ("[计] ...") is technical noise for the exam sense — drop the whole
  // group, including its "; "-joined tail such as "DOS外部命令: ...".
  const groups = text
    .split('；')
    .map((x) => x.trim())
    .filter(Boolean);
  const body = groups.filter((g) => !DOMAIN_RE.test(g));
  const usable = body.length ? body : groups;

  const parsed = [];
  for (const group of usable) {
    const pos = POS_RE.exec(group)?.[1] ?? '';
    const rest = pos ? group.slice(group.indexOf(pos) + pos.length) : group;
    const items = [...new Set(splitSenses(rest))];
    if (items.length) parsed.push({pos, items});
  }
  if (!parsed.length) return {meaning: text, senses: []};

  const kept = [];
  let budget = MAX_CHARS;
  for (const group of parsed.slice(0, MAX_GROUPS)) {
    const limit = kept.length === 0 ? MAX_SENSES_FIRST : MAX_SENSES_OTHER;
    const items = [];
    for (const item of group.items.slice(0, limit)) {
      const cost = item.length + (items.length ? 2 : 0);
      if (items.length && cost > budget) break;
      items.push(item);
      budget -= cost;
    }
    if (!items.length) continue;
    kept.push({pos: group.pos, items});
  }
  if (!kept.length) return {meaning: text, senses: []};

  const meaning = kept.map((g) => (g.pos ? `${g.pos} ${g.items.join(', ')}` : g.items.join(', '))).join('；');
  return {meaning, senses: kept};
}

function main() {
  const catalog = JSON.parse(readFileSync(path.join(booksDir, 'catalog.json'), 'utf8'));
  let changed = 0;
  let total = 0;
  let charsBefore = 0;
  let charsAfter = 0;

  for (const book of catalog) {
    const file = path.join(booksDir, `${book.id}.json`);
    const rows = JSON.parse(readFileSync(file, 'utf8'));
    const next = rows.map((word) => {
      total += 1;
      const {meaning, senses} = trimMeaning(word.meaning);
      if (!senses.length) return word;
      charsBefore += String(word.meaning).length;
      charsAfter += meaning.length;
      if (meaning !== word.meaning) changed += 1;
      return {...word, meaning};
    });
    if (!dry) writeFileSync(file, JSON.stringify(next));
  }

  console.log(
    `${dry ? '[dry] ' : ''}words=${total} changed=${changed} avgLen ${(charsBefore / total).toFixed(1)} -> ${(charsAfter / total).toFixed(1)}`
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();