#!/usr/bin/env python3
"""i+1 短文关内容生成：每篇 3–5 句，除每句最多一个新词外只用已学词；配 1 道理解题。"""
import json, os, re, time, urllib.request, threading, queue

BASE = '/home/user/lxy/godot'
URL = os.environ.get('RELAY_URL', 'https://proxy.msai.eu.cc')
KEY = os.environ.get('RELAY_KEY')
OUT = os.environ.get('PASSAGE_OUT', '/home/user/lxy/godot/data/passages.json')

books = {}
for b in ('cet4', 'cet6', 'ky'):
    d = json.load(open(f'{BASE}/data/books/{b}.json'))
    books[b] = d['words'] if isinstance(d, dict) else d

cet4 = sorted(books['cet4'], key=lambda w: w.get('frequency') or 9999)
known = [w['word'].lower() for w in cet4]
known_set = set(known)

TOPICS = [
    ('morning', '早晨起床到出门'), ('lostkey', '钥匙丢了找钥匙'), ('exam', '准备一场考试'),
    ('bus', '等公交迟到'), ('coffee', '咖啡馆点单'), ('rain', '下雨没带伞'),
    ('phone', '手机没电'), ('library', '图书馆借书'), ('gym', '第一次去健身房'),
    ('cook', '照着菜谱做晚饭'), ('doctor', '看医生说明症状'), ('interview', '面试自我介绍'),
    ('train', '坐火车去另一个城市'), ('shop', '超市买日用品'), ('movie', '看电影迟到进场'),
    ('neighbor', '和邻居打招呼'), ('email', '写一封短邮件'), ('weather', '天气突变改计划'),
    ('weekend', '周末计划被打乱'), ('birthday', '给朋友过生日'),
]

PRE = '''你是英语教学编辑，为「可理解输入」背单词游戏写短文关。
规则：
1. 每篇 3 到 5 句英文，讲一个具体的小场景，句与句连贯。
2. 只能用给定的已学词表，加上每句最多 1 个「新词」；新词从候选里挑，并在该句标注。
3. 句子简短（5 到 12 个词），用一般现在时或一般过去时，不用从句套从句。
3.1 en 字段只放英文句子本身，绝对不要写任何标注、方括号、括号、候选说明或中文。
4. 另出 1 道理解题：英文题干、3 个英文选项、1 个正确答案，考的是「谁/在哪/为什么/接下来做什么」。
5. 给整段的中文译文，以及理解题的中文翻译。
已学词表：%s
候选新词：%s
只输出 JSON：{"topic":"...","sentences":[{"en":"...","zh":"...","new":"新词或空"}],"question":{"stem":"...","options":["...","...","..."],"answer":0,"stemZh":"..."}}
主题：%s
'''


def norm(t):
    return re.sub(r"[^a-z']", '', str(t).lower())


FUNC = set("""a an the and or but if because so that this these those it its is are was were be been am do does did have has had i you he she we they me him her us them my your his our their not no yes can could will would should may might must to of in on at for with from by as about into over after before under between than then there here what which who where when why how all any some each every both more most other another such own same very too also just only even still again once ever never always often sometimes usually really quite rather much many lots up down out off away back around through near far please thank sorry okay well now soon later today tomorrow yesterday morning night day week month year time people person thing something someone everyone man woman boy girl child children friend family home house school work job money water food book word english study learn teacher student class question answer right wrong good bad big small long short new old young high low hot cold fast slow easy hard early late happy sad strong weak clean dirty full empty open close start stop buy sell give take make get put come go see look watch hear listen speak talk say tell ask think know understand remember forget want need like love hate help try use find lose keep leave meet move pay play read run sit sleep stand stay turn wait walk write eat drink drive jump laugh live pass pick pull push send show smile teach touch wash wear win""".split())


def known_token(t, pool, new):
    w = norm(t)
    if not w or w in pool or w in FUNC or w == new: return True
    for suf in ('s', 'es', 'ed', 'd', 'ing', 'ly', 'er', 'est'):
        if w.endswith(suf) and w[:-len(suf)] in pool | FUNC: return True
    return False


def check(p, pool):
    errs = []
    sents = p.get('sentences') or []
    if not 3 <= len(sents) <= 5:
        errs.append('句数')
    for s in sents:
        raw = str(s.get('en', ''))
        if '[' in raw or ']' in raw or 'candidate' in raw.lower() or re.search(r'[（(]', raw):
            errs.append('残留标注')
        toks = [t for t in raw.split() if re.search(r'[A-Za-z]', t)]
        if not 4 <= len(toks) <= 14:
            errs.append('长度')
        new = norm(s.get('new', ''))
        unknown = [t for t in toks if not known_token(t, pool, new)]
        if len(unknown) > 1:
            errs.append('超纲:' + ','.join(unknown[:3]))
        if not str(s.get('zh', '')).strip():
            errs.append('缺译文')
    q = p.get('question') or {}
    if not (str(q.get('stem', '')).strip() and len(q.get('options') or []) == 3 and isinstance(q.get('answer'), int)):
        errs.append('题目')
    return errs


def main():
    pool = set(map(norm, known))
    cand = [w['word'].lower() for w in sorted(books['cet6'], key=lambda w: w.get('frequency') or 9999)[:400]]
    jobs = queue.Queue()
    for t in TOPICS:
        jobs.put(t)
    out, lock = {}, threading.Lock()

    def work():
        while True:
            try:
                key, zh = jobs.get_nowait()
            except Exception:
                return
            text = PRE % (' '.join(known), ', '.join(cand[:300]), zh)
            body = json.dumps({"contents": [{"parts": [{"text": text}]}],
                               "generationConfig": {"temperature": 0.7, "maxOutputTokens": 1600}}).encode()
            req = urllib.request.Request(URL.rstrip('/') + '/gemini/v1beta/models/gemini-3.5-flash-lite:generateContent',
                                         data=body, headers={'Content-Type': 'application/json', 'X-Proxy-Key': KEY, 'User-Agent': 'Mozilla/5.0'})
            for a in range(3):
                try:
                    d = json.load(urllib.request.urlopen(req, timeout=180))
                    t = ''.join(x.get('text', '') for x in d['candidates'][0]['content']['parts'])
                    m = re.search(r'\{.*\}', t, re.S)
                    p = json.loads(m.group(0))
                    with lock:
                        out[key] = p
                    break
                except Exception:
                    time.sleep(1.5 * (a + 1))

    ts = [threading.Thread(target=work) for _ in range(5)]
    [t.start() for t in ts]
    [t.join() for t in ts]

    good, bad = {}, {}
    for key, p in out.items():
        errs = check(p, pool)
        (bad if errs else good)[key] = (p, errs) if errs else p
    print('生成', len(out), '通过', len(good), '待改', len(bad), flush=True)
    for key, (p, errs) in list(bad.items())[:5]:
        print(key, errs, '|', ' '.join(s.get('en', '') for s in p.get('sentences', [])[:2]), flush=True)
    if good:
        json.dump(good, open(OUT, 'w'), ensure_ascii=False, indent=0)
        k = list(good)[0]
        print('\n样例', k, json.dumps(good[k], ensure_ascii=False, indent=1)[:800], flush=True)


if __name__ == '__main__':
    main()