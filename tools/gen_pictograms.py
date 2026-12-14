#!/usr/bin/env python3
"""给高频缺图词补 Twemoji 图示：模型挑图 → 二次复核 → 下载 72px PNG。"""
import json, os, re, sys, time, urllib.request, threading, queue

BASE = '/home/user/lxy/godot'
URL = os.environ.get('RELAY_URL', 'https://proxy.msai.eu.cc')
KEY = os.environ['RELAY_KEY']
LIMIT = int(os.environ.get('PICTO_LIMIT', '700'))
CDN = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.0.3/assets/72x72/%s.png'

books = {}
for b in ('cet4', 'cet6', 'ky'):
    d = json.load(open(f'{BASE}/data/books/{b}.json'))
    rows = d['words'] if isinstance(d, dict) else d
    for w in rows:
        k = w['word'].lower().strip()
        cur = books.get(k)
        if cur is None or (w.get('frequency') or 9999) < (cur.get('frequency') or 9999):
            books[k] = w

pictos = json.load(open(f'{BASE}/data/pictograms.json'))
gap = [(k, w) for k, w in books.items() if k not in pictos or not pictos[k].get('e')]
gap.sort(key=lambda x: x[1].get('frequency') or 9999)
gap = gap[:LIMIT]
print('补图候选', len(gap), flush=True)

BAD = set('0123456789#*⏏️🔟')
def one_emoji(s):
    s = str(s or '').strip()
    if not s: return ''
    chars = [c for c in s if c not in '\ufe0f\u200d']
    if len(chars) != 1: return ''
    c = chars[0]
    o = ord(c)
    if c in BAD: return ''
    if o < 0x2190: return ''
    if 0x1F1E6 <= o <= 0x1F1FF: return ''
    if 0x1F3FB <= o <= 0x1F3FF: return ''
    return c

import unicodedata
def codepoint(c):
    return '-'.join('%x' % ord(x) for x in c if x != '\ufe0f')

def call(header, lines, threads=6, batch=30, key_name='w'):
    q = queue.Queue()
    for i in range(0, len(lines), batch): q.put(lines[i:i + batch])
    out, lock = {}, threading.Lock()
    def work():
        while True:
            try: b = q.get_nowait()
            except: return
            text = header + '\n'.join(b)
            body = json.dumps({"contents": [{"parts": [{"text": text}]}], "generationConfig": {"temperature": 0.2, "maxOutputTokens": 2400}}).encode()
            req = urllib.request.Request(URL.rstrip('/') + '/gemini/v1beta/models/gemini-3.5-flash-lite:generateContent',
                                         data=body, headers={'Content-Type': 'application/json', 'X-Proxy-Key': KEY, 'User-Agent': 'Mozilla/5.0'})
            for a in range(4):
                try:
                    d = json.load(urllib.request.urlopen(req, timeout=180))
                    t = ''.join(p.get('text', '') for p in d['candidates'][0]['content']['parts'])
                    m = re.search(r'\[.*\]', t, re.S)
                    for r in json.loads(m.group(0)) if m else []:
                        with lock: out[str(r.get(key_name, '')).strip().lower()] = r
                    break
                except Exception:
                    time.sleep(1.5 * (a + 1))
    ts = [threading.Thread(target=work) for _ in range(threads)]
    [t.start() for t in ts]; [t.join() for t in ts]
    return out

P1 = '''给每个英文单词挑一个最能直接画出其核心意思的 emoji（Twemoji 标准字符）。只有当单个 emoji 能让学习者一眼联想到该词时才给，抽象词、情感程度词、语法词一律返回空字符串。
只输出 JSON 数组：[{"w":"单词","e":"emoji 或空字符串"}]
单词（词 - 释义）：
'''
lines = [f"{k} - {str(w.get('meaning',''))[:40]}" for k, w in gap]
got = call(P1, lines, batch=30, key_name='w')
print('模型返回', len(got), flush=True)

picked = {}
for k, w in gap:
    r = got.get(k) or {}
    c = one_emoji(r.get('e'))
    if c: picked[k] = c
print('初选可用', len(picked), flush=True)

# 二次复核：这个图会不会误导
P2 = '''判断 emoji 是否能让英语学习者一眼联想到该单词的核心意思（不看中文解释也能猜到大致方向）。能则回 {"w":"单词","ok":true}，容易误解或太笼统则回 {"w":"单词","ok":false}。
只输出 JSON 数组。
条目（单词 - 释义 - emoji）：
'''
rev = [f"{k} - {str(w.get('meaning',''))[:40]} - {picked[k]}" for k, w in gap if k in picked]
got2 = call(P2, rev, batch=25, key_name='w')
ok = {k for k, r in got2.items() if r.get('ok') is True}
print('复核通过', len(ok), flush=True)

final = {k: picked[k] for k in picked if k in ok}
missing_png = []
for k, c in final.items():
    p = f'{BASE}/assets/emoji/{codepoint(c)}.png'
    if not os.path.exists(p): missing_png.append((c, p))
print('需要下载 PNG', len(missing_png), flush=True)
for c, p in missing_png:
    try:
        urllib.request.urlretrieve(CDN % codepoint(c), p)
    except Exception as e:
        print('下载失败', c, e, flush=True)
        final.pop(next((k for k, v in final.items() if v == c), ''), None)

added = 0
for k, c in final.items():
    if not os.path.exists(f'{BASE}/assets/emoji/{codepoint(c)}.png'): continue
    pictos[k] = {'e': c, 'g': str(books[k].get('meaning', '')).split(';')[0].split('；')[0][:40].strip()}
    added += 1
json.dump(pictos, open(f'{BASE}/data/pictograms.json', 'w'), ensure_ascii=False, indent=0, sort_keys=True)
print('写入', added, '总数', len(pictos), flush=True)

# 覆盖率
for b in ('cet4', 'cet6', 'ky'):
    d = json.load(open(f'{BASE}/data/books/{b}.json'))
    rows = d['words'] if isinstance(d, dict) else d
    n = len(rows); e = sum(1 for w in rows if w['word'].lower() in pictos)
    top = sorted(rows, key=lambda x: x.get('frequency') or 9999)[:300]
    t = sum(1 for w in top if w['word'].lower() in pictos)
    print(f'{b}: {e}/{n} = {e*100//n}%，前 300 {t*100//300}%', flush=True)