// 错因归类器回归探针：纯 .mjs，node 裸跑即可（无 TS / JSON 依赖）。
// 用法：node tools/miss-classify.probe.mjs
import { classifyWordMiss, classifySentenceMiss } from '../godot/bridge/miss-classify.mjs';

const wordCases = [
  // [typed, expected, expectedKind]
  ['consider', 'consider', ''],                 // 答对不算错
  ['considere', 'consider', 'missSpelling'],
  ['consder', 'consider', 'missSpelling'],
  ['beautifull', 'beautiful', 'missSpelling'],
  ['goverment', 'government', 'missSpelling'],
  ['acelerate', 'accelerate', 'missSpelling'],
  ['feathre', 'feather', 'missSpelling'],
  ['fraglie', 'fragile', 'missSpelling'],
  ['random', 'abandon', 'missUnknown'],
  ['', 'abandon', 'missUnknown'],
  ['xyzzy', 'fragile', 'missUnknown']
];

const sentenceCases = [
  // [typed, expected, expectedKind]
  ['', 'She can express her ideas well', 'missFragment'],
  ['I like it', 'She can express her ideas well', 'missFragment'],
  ['She can express', 'She can express her ideas well', 'missMismatch'],
  ['express her ideas', 'She can express her ideas well', 'missMismatch']
];

let fail = 0;
for (const [typed, expected, want] of wordCases) {
  const got = classifyWordMiss(typed, expected);
  const ok = got === want;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} word  [${typed}] vs [${expected}] -> ${got} (want ${want})`);
}
for (const [typed, expected, want] of sentenceCases) {
  const got = classifySentenceMiss(typed, expected);
  const ok = got === want;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} sent  [${typed}] vs [${expected}] -> ${got} (want ${want})`);
}

console.log(fail ? `\n${fail} 条失败` : '\n全部通过');
process.exit(fail ? 1 : 0);
