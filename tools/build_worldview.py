#!/usr/bin/env python3
# 生成英语世界观词书 worldview.json，并同步 catalog.json 条目。
# 数据 schema 见 docs/worldview.md。扩展字段兼容现有词池加载。
import json, os, re

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BOOKS = os.path.join(BASE, "godot", "data", "books")

# (word, gloss, meaning, module, imagery, pattern, example, translation, note, level)
ROWS = [
    # ── level 1 · space 空间介词图像 ──────────────────────────────
    ("at", "a precise point", "点：一个精确位置或时刻，不画出范围",
     "space", "· 一个点", "at + 点（地点 / 时刻）",
     "Meet me at the gate.", "在门口见我。",
     "时间是空间隐喻：at six, at noon", 1),
    ("on", "touching a surface", "接触面：附着在一个平面上",
     "space", "▬ 贴着的一面", "on + 表面 / 具体某天",
     "The picture hangs on the wall.", "画挂在墙上。",
     "on Monday 由“面上的一天”延伸", 1),
    ("in", "inside a space", "包容空间：被围在里面",
     "space", "□ 被包住的空间", "in + 容器 / 较长时段",
     "The keys are in the box.", "钥匙在盒子里。",
     "in May, in 2024 由“里面”延伸", 1),
    ("under", "beneath something", "在下：某物正下方",
     "space", "↓ 垂直于下方", "under + 参照物",
     "The cat is under the table.", "猫在桌子底下。",
     "", 1),
    ("over", "above and across; covering", "上方越过或盖住：高于并跨过，或覆盖",
     "space", "⌒ 从上方跨过", "over + 障碍物 / 覆盖物",
     "The dog jumped over the fence.", "狗跳过了栅栏。",
     "over 有“越过”动作，above 只表高低", 1),
    ("above", "higher than", "高于：位置高于，不接触、不跨过",
     "space", "↟ 高于一线", "above + 参照物",
     "The thermometer rose above thirty.", "温度计升到三十度以上。",
     "", 1),
    ("below", "lower than", "低于：位置低于",
     "space", "↡ 低于一线", "below + 参照物",
     "The temperature fell below zero.", "气温降到零度以下。",
     "", 1),
    ("through", "from inside to out", "穿过内部：从空间一头进到另一头",
     "space", "⇢ 穿过体腔", "through + 立体空间",
     "We walked through the forest.", "我们穿过森林。",
     "", 1),
    ("across", "from side to side", "横穿表面：从平面一边到另一边",
     "space", "⇢ 横过表面", "across + 平面",
     "She ran across the road.", "她跑过马路。",
     "across 走表面，through 走内部", 1),
    ("along", "following the line", "沿着：顺着一条线走",
     "space", "→ 顺线而行", "along + 线状事物",
     "We walked along the river.", "我们沿着河边走。",
     "", 1),
    ("between", "in the middle of two", "两者之间：夹在两个对象中间",
     "space", "· ↔ · 两者", "between + A and B",
     "The choice is between you and me.", "选择权在你我之间。",
     "", 1),
    ("among", "surrounded by several", "多者之间：处在一群之中",
     "space", "· · · 群中一点", "among + 群体",
     "She stood among the trees.", "她站在树丛里。",
     "", 1),
    ("into", "move from outside to inside", "进入内部：由外往里移动",
     "space", "⇢ 进入体腔", "into + 内部空间",
     "She walked into the room.", "她走进房间。",
     "in 是静态在里面，into 是动向里去", 1),
    ("onto", "move onto a surface", "到面上：移到一个表面之上",
     "space", "⇢ 落上表面", "onto + 表面",
     "The cat jumped onto the table.", "猫跳到桌上。",
     "on 是静态贴着，onto 是动向面上", 1),
    ("out of", "move from inside to outside", "从内部出来：由里往外移动",
     "space", "⇠ 离开体腔", "out of + 内部空间",
     "He took the book out of the bag.", "他把书从包里拿出来。",
     "", 1),
    ("off", "leave a surface", "离开表面：从附着面上脱落",
     "space", "⇢ 离开表面", "off + 表面",
     "The button fell off the coat.", "扣子从外套上掉了下来。",
     "", 1),
    ("beside", "next to", "在旁边：紧挨一物的一侧",
     "space", "· 傍侧", "beside + 参照物",
     "The chair is beside the bed.", "椅子在床旁边。",
     "", 1),
    ("behind", "at the back of", "在身后：处在某物的背面一侧",
     "space", "· 身后", "behind + 参照物",
     "The broom is behind the door.", "扫帚在门后。",
     "", 1),
    ("in front of", "ahead of", "在前方：处在某物的正面一侧",
     "space", "· 身前", "in front of + 参照物",
     "A car stopped in front of the shop.", "一辆车停在店门前。",
     "与 behind 互为正反", 1),
    ("near", "close to", "附近：距离不远，不接触",
     "space", "· 邻近", "near + 地点",
     "The hotel is near the station.", "酒店在车站附近。",
     "", 1),

    # ── level 2 · flow 能量流向与非谓语 ──────────────────────────
    ("doing", "-ing; energy out, subject acts", "主动进行：能量向外，主语发出动作",
     "flow", "→ 能量向外", "名词/主语 + doing",
     "The running boy waved at us.", "跑步的男孩朝我们挥手。",
     "doing 与被修饰者是发出关系", 2),
    ("done", "-ed; energy in, subject receives", "被动完成：能量向内，主语承受动作",
     "flow", "← 能量向内", "名词/主语 + done",
     "The broken cup lay on the floor.", "碎杯子躺在地上。",
     "done 与被修饰者是承受关系", 2),
    ("participle as modifier", "modifier showing who acts", "定语流向：先看修饰词落向谁，再定主动被动",
     "flow", "箭头指向受力者", "doing / done + 名词",
     "a crying baby / a written letter", "哭闹的婴儿 / 写好的信",
     "哭的是婴儿，被写的是信", 2),
    ("participle as adverbial", "adverbial whose subject must match", "状语流向：句首分词的发出者必须是主句主语",
     "flow", "分词 ↔ 主语一致", "Seeing …, 主语 + 谓语",
     "Seeing the light, she stopped.", "看到光，她停了下来。",
     "看光的人是 she，不能悬空", 2),
    ("be + done", "passive: energy lands on the subject", "被动承接：be + done，能量落到主语上",
     "flow", "← 主语承接", "主语 + be + done",
     "The door was closed.", "门被关上了。",
     "主语是承受者，不必说出谁关的", 2),
    ("causative / perception", "make / see + object + doing or done", "使役与感官：看/让对象处在发出还是被处理的状态",
     "flow", "宾 + 状态箭头", "see / make + 宾 + doing/done",
     "I saw him crossing the street.", "我看见他正在过马路。",
     "crossing 是他自己在做", 2),
    ("be + doing", "continuous: energy still ongoing", "进行中：能量正在持续，尚未完成",
     "flow", "→ 持续进行", "主语 + be + doing",
     "She was reading at eight.", "八点时她正在看书。",
     "doing 在这里表示动作还在半路", 2),
    ("get + done", "becomes acted on: change lands on subject", "变得被…：一个变化落到主语身上",
     "flow", "← 承接变化", "主语 + get + done",
     "He got hurt in the game.", "他在比赛中受了伤。",
     "get 比 be 更强调变化发生", 2),

    # ── level 3 · skeleton 句型骨架 ──────────────────────────────
    ("SV", "subject + intransitive verb", "自足：动词自己站住，不需要落点",
     "skeleton", "主 → 谓（自足）", "主语 + 不及物动词",
     "Birds fly.", "鸟飞。",
     "rise, happen, arrive 属这一类", 3),
    ("SVO", "subject + verb + object", "作用一物：动作落到一个对象上",
     "skeleton", "主 → 谓 → 宾", "主语 + 及物动词 + 宾语",
     "She reads a book.", "她读一本书。",
     "", 3),
    ("SVOO", "subject + verb + two objects", "传递两方：一人收到一物，动作传给两个对象",
     "skeleton", "主 → 谓 → 间宾 → 直宾", "主语 + 动词 + 人 + 物",
     "He gave me a pen.", "他给了我一支笔。",
     "give, show, send, teach 可带双宾", 3),
    ("SVOC", "subject + verb + object + complement", "宾补附加：给对象再附上一个状态",
     "skeleton", "主 → 谓 → 宾 → 补", "主语 + 动词 + 宾语 + 补语",
     "We made him captain.", "我们选他当队长。",
     "captain 补充说明 him", 3),
    ("SVP", "subject + linking verb + predicative", "连接属性：系动词把主语和属性连起来",
     "skeleton", "主 — 系 — 表", "主语 + be/seem/become + 表语",
     "She seems tired.", "她看上去累。",
     "系动词后不是受力对象，是属性", 3),

    # ── level 4 · explicit 关系显性化 ────────────────────────────
    ("subject first", "the subject is locked before the action", "主体先立：句子先锁定谁在做，再谈动作",
     "explicit", "主体先于动作", "主语 + 谓语（主语不省）",
     "It rains.", "下雨了。",
     "中文可省主语，英语主语不能空", 4),
    ("article", "a/an/the mark reference and class", "冠词显指：名词的类别与特指要用冠词标出",
     "explicit", "名前标身份", "a / an / the + 名词",
     "The dog barked.", "那条狗叫了。",
     "", 4),
    ("preposition link", "relations are drawn with prepositions", "介词连接：事物之间的关系靠介词画出来，不靠意会",
     "explicit", "两点间画介词", "名词 + 介词 + 名词",
     "We met in the morning.", "我们在早上见面。",
     "中文把关系藏在语序里，英语要说出介词", 4),
    ("tense mark", "time relation is marked on the verb", "时态标记：时间关系用动词形态标出",
     "explicit", "动词上带时间", "主语 + 时态动词 + …",
     "He left yesterday.", "他昨天离开了。",
     "", 4),
    ("clear reference", "every pronoun has a clear referent", "代词指称：指代对象必须清楚，不悬空",
     "explicit", "代词 ↔ 对象可追溯", "代词 + 明确先行词",
     "He told his brother he was wrong.", "他告诉弟弟自己错了。",
     "歧义时要换说法或重写", 4),

    # ── level 5 · force 动词作用力 ───────────────────────────────
    ("transitive", "verb needs an object to land on", "及物：作用力需要落点，后面必须接对象",
     "force", "谓 → 宾（有落点）", "主语 + 及物动词 + 宾语",
     "I like music.", "我喜欢音乐。",
     "", 5),
    ("intransitive", "force does not land on an object", "不及物：作用力不外落，后面不接对象",
     "force", "谓（力不外落）", "主语 + 不及物动词",
     "He arrived late.", "他到晚了。",
     "可加介词短语，但不直接接宾语", 5),
    ("ditransitive", "force passes to two recipients", "双宾动词：作用力传给两方，一人一物",
     "force", "谓 → 人 → 物", "主语 + 动词 + 人 + 物",
     "I taught him English.", "我教他英语。",
     "give, show, send, teach", 5),
    ("complex-object", "force changes the object's state", "宾补动词：作用力改变对象的状态",
     "force", "谓 → 宾 → 新状态", "主语 + 动词 + 宾语 + 补语",
     "Keep the door open.", "让门开着。",
     "make, keep, find, name", 5),
    ("abstract force", "abstract verbs still have direction and target", "抽象作用力：抽象动词也有方向和落点，不是空转",
     "force", "抽象谓 → 落点", "主语 + 抽象动词 + 宾语/补语",
     "I consider it useful.", "我认为它有用。",
     "consider, regard … as", 5),
]

MODULES = ["space", "flow", "skeleton", "explicit", "force"]
LEVELS = [1, 2, 3, 4, 5]

# flow 节点框架词是类别名，句子里出现的是分词形态；显式标出挖空的那个词。
# 例句是双从句（a crying baby / a written letter）的节点不单列槽位，回落框架画面题。
BLANKS = {
    "doing": "running",
    "done": "broken",
    "participle as adverbial": "Seeing",
    "be + done": "closed",
    "causative / perception": "crossing",
    "be + doing": "reading",
    "get + done": "hurt",
}

# explicit 节点：句子里必须显性化、可被还原的那个成分（主语 / 冠词 / 介词 / 时态动词 / 指称词）。
RESTORE = {
    "subject first": "It",
    "article": "The",
    "preposition link": "in",
    "tense mark": "left",
    "clear reference": "his",
}


def slug(word: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", word.lower()).strip("_")
    return s or "node"


def build():
    entries, ids = [], set()
    for word, gloss, meaning, module, imagery, pattern, example, translation, note, level in ROWS:
        if module not in MODULES:
            raise ValueError(f"未知模块: {module}")
        if level not in LEVELS:
            raise ValueError(f"未知层级: {level}")
        eid = "wv_" + slug(word)
        if eid in ids:
            raise ValueError(f"id 重复: {eid}")
        ids.add(eid)
        entries.append({
            "id": eid,
            "word": word,
            "gloss": gloss,
            "meaning": meaning,
            "module": module,
            "imagery": imagery,
            "pattern": pattern,
            "example": example,
            "translation": translation,
            "note": note,
            "blank": BLANKS.get(word, ""),
            "restore": RESTORE.get(word, ""),
            "pack": "worldview",
            "level": level,
            "frequency": 100 - level * 10,
        })

    out = os.path.join(BOOKS, "worldview.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(entries, f, ensure_ascii=False, indent=1)
        f.write("\n")

    # 同步 catalog.json
    cat_path = os.path.join(BOOKS, "catalog.json")
    catalog = json.load(open(cat_path, encoding="utf-8"))
    entry = {"id": "worldview", "name": "英语世界观", "count": len(entries), "source_tag": "worldview"}
    rest = [b for b in catalog if b["id"] != "worldview"]
    rest.append(entry)
    with open(cat_path, "w", encoding="utf-8") as f:
        json.dump(rest, f, ensure_ascii=False, indent=1)
        f.write("\n")

    # TTS 清单：主词读音，密钥/额度就绪后走 tools/gen_tts.mjs。
    tts_items = [
        {"id": e["id"], "kind": "worldview", "text": e["word"], "note": e["meaning"]}
        for e in entries
    ]
    tts_path = os.path.join(BASE, "tools", "tts_worldview.json")
    with open(tts_path, "w", encoding="utf-8") as f:
        json.dump(tts_items, f, ensure_ascii=False, indent=1)
        f.write("\n")

    per = {m: sum(1 for e in entries if e["module"] == m) for m in MODULES}
    print(f"worldview.json 写入 {len(entries)} 条；模块分布 {per}")
    print(f"catalog.json 已同步 worldview 条目；tts_worldview.json {len(tts_items)} 条")


if __name__ == "__main__":
    build()
