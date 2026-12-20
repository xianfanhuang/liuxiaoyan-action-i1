// 错因细类：只沉淀规则可判的部分，AI 待判的不在这里下结论。
// 规则边界（与 phase2-ai-driven-plan §4.3 对齐）：
//   可规则判（本地、确定性、零成本）：
//     missSpelling  拼写近形：能认出词，只是字母级拼错（编辑距离小 / 长前缀匹配）
//     missUnknown   不认识：输入与目标词几乎不沾边
//     missFragment  未成句：句子输入词数 / 覆盖度极低，句子骨架没立起来
//     missMismatch  成句错配：有成句骨架但对不上；搭配 / 义项 / 流向 / 句型细类
//                   属于近线 AI 归因，本模块只给最粗的二分，不硬分。
// 选择 / 听力三关的 missAudio / missFamily / missUnknown 仍在 session.mjs 判。

const normalizeWord = s => String(s ?? '').toLowerCase().replace(/[^a-z']/g, '');

const tokenizeSentence = s =>
  (String(s ?? '').toLowerCase().normalize('NFKC').match(/[a-z]+(?:'[a-z]+)?|[0-9]+/g) ?? []);

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return prev[n];
}

const commonPrefix = (a, b) => {
  let i = 0;
  const lim = Math.min(a.length, b.length);
  while (i < lim && a[i] === b[i]) i++;
  return i;
};

// 词级：拼写近形 vs 不认识。
export function classifyWordMiss(typed, expected) {
  const t = normalizeWord(typed);
  const e = normalizeWord(expected);
  if (!e) return 'missUnknown';
  if (!t) return 'missUnknown';
  if (t === e) return '';
  const d = levenshtein(t, e);
  const prefix = commonPrefix(t, e);
  const close =
    d <= 2 ||
    (e.length >= 5 && prefix >= e.length - 2) ||
    d <= Math.ceil(e.length * 0.25);
  return close ? 'missSpelling' : 'missUnknown';
}

// 句级：未成句 vs 成句错配。搭配 / 义项 / 流向 / 句型不在规则内细分。
export function classifySentenceMiss(typed, expected) {
  const eTok = tokenizeSentence(expected);
  const tTok = tokenizeSentence(typed);
  if (!eTok.length) return 'missMismatch';
  if (!tTok.length) return 'missFragment';
  const expectedSet = new Set(eTok);
  const hit = tTok.filter(x => expectedSet.has(x)).length;
  const coverage = hit / eTok.length;
  if (coverage < 0.34) return 'missFragment';
  return 'missMismatch';
}

export const MISS_LABELS = {
  missAudio: '听不出',
  missFamily: '词族混淆',
  missSpelling: '拼写近形',
  missUnknown: '不认识',
  missFragment: '未成句',
  missMismatch: '成句错配'
};
