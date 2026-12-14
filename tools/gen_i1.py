#!/usr/bin/env python3
"""为 cet6 / ky 词书批量生成 i+1 例句：例句中除目标词外，只允许出现四级词表与基础功能词。"""
import json, re, os, sys, time, threading, queue, urllib.request

BASE = '/home/user/lxy/godot/data/books'
URL = os.environ.get('RELAY_URL', 'https://proxy.msai.eu.cc')
KEY = os.environ['RELAY_KEY']

FUNC = set("""a an the and or but if because so that this these those it its is are was were be been being am do does did done have has had having i you he she we they me him her us them my your his our their mine yours not no yes can could will would shall should may might must to of in on at for with from by as about into over after before under between during without within than then there here what which who whom whose where when why how all any some each every both few more most other others another such own same very too also just only even still yet again once ever never always often sometimes usually really quite rather much many lots up down out off away back around through across along near far please thank sorry okay ok well now soon later today tomorrow yesterday morning night day week month year time people person thing things something anything nothing everything someone anyone everyone man woman boy girl child children friend friends family home house school work job money water food book words english study learn learning teacher student class test exam question answer right wrong good bad big small long short new old young high low hot cold fast slow easy hard early late happy sad strong weak clean dirty full empty open close start stop begin end buy sell give take make get put come go see look watch hear listen speak talk say tell ask think know understand remember forget want need like love hate help try use find lose keep leave meet move pay play read run sit sleep stand stay turn wait walk write eat drink drive fly jump laugh live pass pick pull push send show sing smile swim teach throw touch travel wash wear win work worry.""".split())
GRIM = re.compile(r"\b(die|died|dead|death|kill|killed|murder|suicide|cancer|prison|jail|drunk|war|gun|knife|bomb|shoot|shot|blood|drug|sex|hell|damn|corpse|funeral|president|government|election)\b", re.I)

def norm(t): return re.sub(r"[^a-z']", "", str(t).lower())

def load(book):
    p = f'{BASE}/{book}.json'
    raw = json.load(open(p))
    return p, (raw['words'] if isinstance(raw, dict) else raw), isinstance(raw, dict)

def save(p, rows, wrapped):
    json.dump({'words': rows} if wrapped else rows, open(p, 'w'), ensure_ascii=False, indent=0)

def make_checker(known, FUNC):
    def known_token(t):
        t = norm(t)
        if not t: return True
        if t in known or t in FUNC: return True
        for suf in ('s', 'es', 'ed', 'd', 'ing', 'ly', 'er', 'est'):
            if t.endswith(suf) and t[:-len(suf)] in known: return True
        return False
    def check(word, ex):
        t = str(ex or '').strip()
        if not t: return False
        if GRIM.search(t): return False
        toks = [x for x in t.split() if re.search(r'[A-Za-z]', x)]
        if not 4 <= len(toks) <= 14: return False
        w = norm(word)
        if not any(norm(x) == w or (norm(x).startswith(w) and len(norm(x)) <= len(w) + 3) for x in toks): return False
        unk = [x for x in toks if not known_token(x) and norm(x) != w]
        return len(unk) <= 1
    return check

def main():
    targets = sys.argv[1:] or ['cet6', 'ky']
    p4, cet4, w4 = load('cet4')
    known = {norm(x['word']) for x in cet4} | FUNC
    check = make_checker(known, FUNC)

    books = {}
    for b in targets:
        p, rows, wr = load(b)
        books[b] = (p, rows, wr)

    seen, todo_map = set(), {}
    for b, (p, rows, wr) in books.items():
        for w in rows:
            ex = str(w.get('example', '')).strip()
            if ex and check(w['word'], ex): continue
            k = norm(w['word'])
            if k in seen: continue
            seen.add(k); todo_map[k] = w['word']
    todo = sorted(todo_map.values())
    print(f'待生成 {len(todo)}', flush=True)

    PRE = '''为背单词 App 写例句。每个单词写一句英文，5 到 10 个词，只用最基础、最常见的英文词（初中水平），不要用难词；除目标词本身外，尽量不出现生僻词。再给一句简短中文译文。
只输出 JSON 数组：[{"w":"单词","e":"英文句子","z":"中文译文"}]
单词：
'''
    q = queue.Queue()
    for i in range(0, len(todo), 20): q.put(todo[i:i + 20])
    out, lock = {}, threading.Lock()

    def work():
        while True:
            try: b = q.get_nowait()
            except: return
            text = PRE + '\n'.join(b)
            body = json.dumps({"contents": [{"parts": [{"text": text}]}], "generationConfig": {"temperature": 0.4, "maxOutputTokens": 2000}}).encode()
            req = urllib.request.Request(URL.rstrip('/') + '/gemini/v1beta/models/gemini-3.5-flash-lite:generateContent',
                                         data=body, headers={'Content-Type': 'application/json', 'X-Proxy-Key': KEY, 'User-Agent': 'Mozilla/5.0'})
            for a in range(4):
                try:
                    d = json.load(urllib.request.urlopen(req, timeout=180))
                    t = ''.join(p.get('text', '') for p in d['candidates'][0]['content']['parts'])
                    m = re.search(r'\[.*\]', t, re.S)
                    for r in json.loads(m.group(0)) if m else []:
                        w = norm(r.get('w', '')); e = str(r.get('e', '')).strip(); z = str(r.get('z', '')).strip()
                        if w and e: out[w] = {'e': e, 'z': z}
                    break
                except Exception:
                    time.sleep(1.5 * (a + 1))
            with lock:
                if len(out) % 400 < 20: print('生成', len(out), flush=True)

    ts = [threading.Thread(target=work) for _ in range(8)]
    [t.start() for t in ts]; [t.join() for t in ts]
    print('模型给出', len(out), flush=True)

    # 白名单重写第二轮
    WL = ' '.join(sorted(known - FUNC))[:6000]
    miss = [w for w in todo if w.lower() not in out or not check(w, out[w.lower()]['e'])]
    print('需重写', len(miss), flush=True)
    PRE2 = ('''写一句极简英文例句，只能从下面这些词里选词，外加目标单词本身；句子 4 到 8 个词；再给一句中文译文。\n允许的词：''' + WL +
            '''\n只输出 JSON 数组：[{"w":"目标词","e":"句子","z":"译文"}]\n目标词：\n''')
    q2 = queue.Queue()
    for i in range(0, len(miss), 15): q2.put(miss[i:i + 15])
    out2 = {}

    def work2():
        while True:
            try: b = q2.get_nowait()
            except: return
            text = PRE2 + '\n'.join(b)
            body = json.dumps({"contents": [{"parts": [{"text": text}]}], "generationConfig": {"temperature": 0.3, "maxOutputTokens": 2500}}).encode()
            req = urllib.request.Request(URL.rstrip('/') + '/gemini/v1beta/models/gemini-3.5-flash-lite:generateContent',
                                         data=body, headers={'Content-Type': 'application/json', 'X-Proxy-Key': KEY, 'User-Agent': 'Mozilla/5.0'})
            for a in range(4):
                try:
                    d = json.load(urllib.request.urlopen(req, timeout=180))
                    t = ''.join(p.get('text', '') for p in d['candidates'][0]['content']['parts'])
                    m = re.search(r'\[.*\]', t, re.S)
                    for r in json.loads(m.group(0)) if m else []:
                        w = norm(r.get('w', '')); e = str(r.get('e', '')).strip(); z = str(r.get('z', '')).strip()
                        if w and e: out2[w] = {'e': e, 'z': z}
                    break
                except Exception:
                    time.sleep(1.5 * (a + 1))

    ts = [threading.Thread(target=work2) for _ in range(8)]
    [t.start() for t in ts]; [t.join() for t in ts]
    out.update({k: v for k, v in out2.items() if k not in out or not check(k, out[k]['e'])})
    print('第二轮后累计', len(out), flush=True)

    filled_total = 0
    for b, (p, rows, wr) in books.items():
        filled = 0
        for w in rows:
            if str(w.get('example', '')).strip() and check(w['word'], w['example']): continue
            r = out.get(norm(w['word']))
            if not r: continue
            if check(w['word'], r['e']) and r['z']:
                w['example'] = r['e']; w['translation'] = r['z']; w['exampleSource'] = 'generated'; filled += 1
        save(p, rows, wr)
        n = len(rows); e = sum(1 for w in rows if str(w.get('example', '')).strip())
        print(f'{b}: 新增 {filled}，覆盖 {e}/{n} = {e*100//n}%', flush=True)
        filled_total += filled
    print('完成，共新增', filled_total, flush=True)

if __name__ == '__main__':
    main()