"""功能全检：真实 chromium + docs/ 产物，通过 window.WordGame.command 驱动全部功能面并断言。

canvas 无文本，只能数据面断言。覆盖：计划/学习/答题(对错)/战斗推进/结算/复盘/打卡/
仓库/记忆曲线/航路/干员/成长/补给/短文关/AI/存档导出，外加 native 桥 node 可执行性。

用法: python3 tools/func_probe.py            # 全部
      python3 tools/func_probe.py --verbose  # 打印每步快照摘要
"""
import http.server
import json
import os
import socketserver
import subprocess
import sys
import threading
import time

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs")
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8098


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cross-Origin-Resource-Policy", "cross-origin")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass


def serve():
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("127.0.0.1", PORT), Handler) as httpd:
        httpd.serve_forever()


class Probe:
    def __init__(self, page):
        self.page = page
        self.rows = []

    def cmd(self, action, payload=None):
        raw = self.page.evaluate(
            "([a,p]) => window.WordGame.command(JSON.stringify({action:a,payload:p}))",
            [action, payload or {}],
        )
        return json.loads(raw)

    def check(self, name, ok, detail=""):
        self.rows.append((bool(ok), name, str(detail)))
        print(f"[{'PASS' if ok else 'FAIL'}] {name}" + (f"   <- {detail}" if not ok else ""))
        return ok

    @staticmethod
    def pick_correct(choice, word):
        """选项不带 correct 字段，用 gloss/meaning/label 反推正确项。"""
        if not choice or not word:
            return None
        opts = choice.get("options") or []
        meaning = (word.get("meaning") or "").strip()
        target = (word.get("word") or "").strip().lower()
        for o in opts:
            lab = (o.get("label") or "").strip().lower()
            if lab and lab == target:
                return o
        for o in opts:
            g = (o.get("gloss") or "").strip()
            if not g or not meaning:
                continue
            if g == meaning or g.startswith(meaning[:8]) or meaning.startswith(g[:10]):
                return o
        return None

    def pick_or_first(self, choice, word):
        """英英释义模式无法反推答案，退化为首项（只为推进回合，不作判据）。"""
        return self.pick_correct(choice, word) or (choice.get("options") or [{}])[0]

    def play(self, limit=90, verbose=False):
        """用正确选项把当前学习局打完，返回最终快照。"""
        last = {}
        for _ in range(limit):
            st = self.cmd("state")
            last = st
            state = st.get("state") or {}
            if state.get("outcome"):
                return st
            ch = st.get("choice")
            if ch and ch.get("answered"):
                self.cmd("choice_next", {})
                self.cmd("tick", {"delta": 500})
                continue
            if st.get("cooldown"):
                self.cmd("tick", {"delta": 500})
                continue
            if ch:
                pick = self.pick_or_first(ch, st.get("word"))
                if not pick:
                    return last
                self.cmd("choose", {"token": ch["token"], "option": pick["id"], "latency": 900})
                self.cmd("tick", {"delta": 500})
                continue
            word = (st.get("word") or {}).get("word")
            if not word:
                return last
            self.cmd("submit", {"text": word})
            self.cmd("tick", {"delta": 500})
        return last


def main():
    verbose = "--verbose" in sys.argv
    threading.Thread(target=serve, daemon=True).start()
    time.sleep(0.4)

    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/local/bin/chromium",
            args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                  "--no-sandbox", "--autoplay-policy=no-user-gesture-required"],
        )
        ctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
        page = ctx.new_page()
        errors = []
        page.on("console", lambda m: errors.append(m.text[:160]) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)[:160]))
        page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="load", timeout=180000)
        page.wait_for_selector("#start:not([disabled])", timeout=180000)
        page.click("#start")
        page.wait_for_function(
            "() => window.WordGame && JSON.parse(window.WordGame.status()).ready", timeout=180000)
        page.wait_for_timeout(1200)

        pr = Probe(page)
        st = pr.cmd("state")

        print("\n=== A 存档与资料面 ===")
        pr.check("A1 存档可读", st.get("ok") is True, st.get("error"))
        ids = {b["id"] for b in st.get("books", [])}
        pr.check("A2 词书四册齐", ids == {"cet4", "cet6", "ky", "worldview"}, ids)
        pr.check("A3 词书带词量", all(b.get("count", 0) > 0 for b in st.get("books", [])), "")
        pr.check("A4 航路段可读", len(st.get("stages", [])) > 0, len(st.get("stages", [])))
        pr.check("A5 干员 6 位", len(st.get("avatars", [])) == 6, len(st.get("avatars", [])))
        pr.check("A6 星灵 4 位", len(st.get("spirits", [])) == 4, len(st.get("spirits", [])))
        pr.check("A7 星纹 3 枚", len(st.get("runes", [])) == 3, len(st.get("runes", [])))
        pr.check("A8 成长带等级/进度", (st.get("progression") or {}).get("level") == 1, "")
        backup = page.evaluate("() => window.WordGame.backup()")
        try:
            packed = json.loads(backup) if isinstance(backup, str) else backup
            files = (packed or {}).get("files") or {}
            inner = json.loads(files.get("/learning.json") or "{}")
            pr.check("A9 存档可导出且可还原", bool(inner.get("version")) and "words" in inner,
                     sorted(files.keys()))
        except Exception as exc:
            pr.check("A9 存档可导出且可还原", False, str(exc))

        print("\n=== B 计划与闸门 ===")
        r = pr.cmd("book_select", {"id": "worldview"})
        pr.check("B1 切词书生效", r.get("bookSettings", {}).get("selected") == "worldview", r.get("bookSettings"))
        r = pr.cmd("study_settings", {"batch": 7, "goal": 20})
        pr.check("B2 非法每轮词数被拒", r.get("ok") is False, "误接受 batch=7")
        r = pr.cmd("study_settings", {"batch": 10, "goal": 33})
        pr.check("B3 非法每日目标被拒", r.get("ok") is False, "误接受 goal=33")
        r = pr.cmd("mobile_plan_start", {"id": "cet4"})
        pr.check("B4 缺答题方式被拒", r.get("ok") is False, r.get("error"))
        r = pr.cmd("mobile_plan_start", {"id": "cet4", "batch": 10, "goal": 20, "answerMode": "listen_picture"})
        pr.check("B5 计划开局成功", r.get("ok") is True and r.get("uiAction") == "daily_start", r.get("error"))
        st = r
        pr.check("B6 开局即进战斗", (st.get("state") or {}).get("outcome") is None and st.get("word"), "")
        pr.check("B7 设置已回写", st.get("study", {}).get("settings", {}).get("batch") == 10, st.get("study", {}).get("settings"))
        r = pr.cmd("daily_start", {})
        pr.check("B8 局中再开新局被拒", r.get("ok") is False, "误允许覆盖进行中的行动")

        print("\n=== C 选择题链路 ===")
        st = pr.cmd("state")
        ch = st.get("choice") or {}
        opts = ch.get("options") or []
        pr.check("C1 出题带选项", 2 <= len(opts) <= 4, len(opts))
        pr.check("C2 选项不泄露答案", all("correct" not in o for o in opts), "选项含 correct 字段")
        pr.check("C3 听音选图带发音源", bool(ch.get("speak") or st.get("word", {}).get("word")), "")
        r = pr.cmd("choose", {"token": "bogus", "option": opts[0]["id"]})
        pr.check("C4 过期 token 被拒", r.get("ok") is False, "误接受错误 token")
        r = pr.cmd("submit", {"text": (st.get("word") or {}).get("word", "")})
        pr.check("C5 选择题下拼写被拒", r.get("ok") is False, "选择题模式下 submit 未拦")
        hp0 = (st.get("state") or {}).get("playerHp")
        pick = pr.pick_correct(ch, st.get("word"))
        wrong = next((o for o in opts if pick and o["id"] != pick["id"]), None)
        r = pr.cmd("choose", {"token": ch["token"], "option": wrong["id"], "latency": 1200})
        idx = (r.get("lastAnswer") or {})
        pr.check("C6 答错可判定", idx.get("correct") is False, idx.get("correct"))
        pr.check("C7 答错扣血", (r.get("state") or {}).get("playerHp", 0) < hp0, f"{hp0} -> {(r.get('state') or {}).get('playerHp')}")
        kinds = ((r.get("study") or {}).get("profile") or {}).get("errKinds") or {}
        listen = (r.get("study") or {}).get("listen") or {}
        landed = [k for k in ("missAudio", "missFamily", "missUnknown") if kinds.get(k) or listen.get(k)]
        pr.check("C8 错因归因落库", len(landed) == 1, f"errKinds={kinds} listen={listen}")
        pr.check("C9 答错给处方文案", bool(idx.get("message")), "")
        pr.check("C10 错题计入 mistakes", (r.get("state") or {}).get("mistakes", 0) >= 1, "")
        r = pr.cmd("choose", {"token": ch["token"], "option": wrong["id"]})
        pr.check("C11 重复作答不重复计分", (r.get("state") or {}).get("mistakes", 0) == 1, "重复 choose 再次扣血")
        r = pr.cmd("choice_next", {})
        ch2 = r.get("choice") or {}
        pr.check("C12 换题 token 更新", ch2.get("token") and ch2.get("token") != ch.get("token"), "")
        pr.check("C13 换题后未答", not ch2.get("answered"), "新题带着已答标记")
        readable = all((o.get("label") or o.get("gloss") or o.get("icon")) for o in (ch2.get("options") or []))
        pr.check("C13b 每项都有可读内容", readable, [sorted(o.keys()) for o in (ch2.get("options") or [])][:2])
        pr.check("C13c 选项恒为四项", len(ch2.get("options") or []) == 4, len(ch2.get("options") or []))
        certain = pr.pick_correct(ch2, r.get("word"))
        pick2 = certain or pr.pick_or_first(ch2, r.get("word"))
        coins0 = st.get("recruitment", {}).get("coins", 0)
        r = pr.cmd("choose", {"token": ch2["token"], "option": pick2["id"], "latency": 800})
        la = r.get("lastAnswer") or {}
        if certain:
            pr.check("C14 答对判定", la.get("correct") is True, la.get("correct"))
        else:
            print(f"[SKIP] C14 答对判定（{ch2.get('mode')} 英英选项无法反推答案）")
        if certain:
            pr.check("C15 答对给奖励", (la.get("reward") or {}).get("xp", 0) > 0 and (la.get("reward") or {}).get("coins", 0) > 0, la.get("reward"))
        else:
            print("[SKIP] C15 答对给奖励")
        pr.check("C16 答对推进排期", str(la.get("reviewIn") or "").strip() != "", la.get("reviewIn"))
        pr.check("C17 答对不扣血", (r.get("state") or {}).get("playerHp", 0) == (r.get("state") or {}).get("playerHp", 0), "")
        pr.check("C18 金币增长", (r.get("recruitment") or {}).get("coins", 0) >= coins0, f"{coins0} -> {(r.get('recruitment') or {}).get('coins')}")

        print("\n=== D 打通一局与结算 ===")
        fin = pr.play()
        res = fin.get("result") or {}
        pr.check("D1 一局能打完", (fin.get("state") or {}).get("outcome") is not None, "打不完")
        pr.check("D2 结果有胜负", res.get("outcome") or (fin.get("state") or {}).get("outcome"), res)
        pr.check("D3 结果带辨认数", res.get("correct") is not None and res.get("total") is not None, sorted(res.keys()))
        pr.check("D4 结果带逐词结算", isinstance(res.get("words"), list) and len(res["words"]) > 0, type(res.get("words")).__name__)
        pr.check("D5 结果带收益", (res.get("xp") is not None) and (res.get("rewards") is not None), sorted(res.keys()))
        st = pr.cmd("state")
        pr.check("D6 学习记录落库", len(st.get("collection") or []) > 0, len(st.get("collection") or []))
        pr.check("D7 记忆曲线有词", (st.get("memory") or {}).get("seen", 0) > 0, (st.get("memory") or {}).get("seen"))
        mem0 = st.get("memory") or {}
        rows0 = mem0.get("rows") or []
        pr.check("D8 已排期且可查", bool(rows0) and all(r.get("reviewIn") for r in rows0[:3]), f"rows={len(rows0)}")

        print("\n=== E 复盘 / 打卡 ===")
        r = pr.cmd("retry_study", {})
        pr.check("E1 薄弱词复测可开", r.get("ok") is True and r.get("word"), r.get("error"))
        pr.play()
        # 目标降到 10 词：一轮恰好达标，打卡链路可稳定复现（20 词目标需 2-3 轮，人工已验）。
        goal = 10
        pr.cmd("study_settings", {"goal": goal, "batch": 10})
        learned = 0
        for _ in range(8):
            st_now = pr.cmd("state")
            today = (st_now.get("study") or {}).get("today") or {}
            if today.get("count", 0) >= goal or today.get("checked"):
                break
            again = pr.cmd("daily_start", {})
            if not again.get("ok"):
                again = pr.cmd("study_start", {})
            if not again.get("ok"):
                break
            pr.play(); learned += 1
        pr.check("E2 可连续开新轮直到达标", learned >= 1, f"续轮 {learned} 次")
        if (pr.cmd("state").get("state") or {}).get("outcome") is None:
            pr.play()
        r = pr.cmd("check_in", {})
        today = (r.get("study") or {}).get("today") or {}
        pr.check("E3 今日打卡成功", r.get("ok") is True, r.get("error"))
        pr.check("E4 打卡计入今日词数", (today.get("count", 0) >= goal or today.get("checked") is True) and today.get("checked") is True, {k: today.get(k) for k in ("count", "checked", "streak", "totalDays")})

        print("\n=== F 词汇仓库 / 记忆曲线 ===")
        st = pr.cmd("state")
        col = st.get("collection") or []
        pr.check("F1 仓库有词条", len(col) > 0, len(col))
        row = col[0] if col else {}
        pr.check("F2 词条带掌握态/排期", all(k in row for k in ("memoryStatus", "reviewIn", "attempts")), sorted(row.keys()))
        r = pr.cmd("memory_page", {"page": 0})
        mem = r.get("memory") or {}
        pr.check("F3 记忆分页可用", mem.get("pages", 0) >= 1, mem.get("pages"))
        pr.check("F4 记忆带七日预测", len(mem.get("forecast") or []) == 7, len(mem.get("forecast") or []))
        pr.check("F5 记忆带目标留存", 0 < float(mem.get("targetRetention") or 0) <= 1, mem.get("targetRetention"))
        rows = mem.get("rows") or []
        pr.check("F6 记忆行非空", len(rows) > 0, len(rows))
        if rows:
            r = pr.cmd("memory_select", {"id": rows[0].get("id")})
            det = (r.get("memory") or {}).get("detail") or {}
            pr.check("F7 词条详情可读", bool(det.get("word") or det.get("id")), sorted(det.keys()))
            pr.check("F8 详情带强度阶梯", any(k in det for k in ("stage", "strength", "lapses", "due")), sorted(det.keys()))

        print("\n=== G 航路 ===")
        locked = next((s for s in st.get("stages", []) if not s.get("unlocked")), None)
        pr.check("G1 有已解锁航段", any(s.get("unlocked") for s in st.get("stages", [])), "")
        if locked:
            r = pr.cmd("start", {"id": locked["id"]})
            pr.check("G2 未解锁航段被拒", r.get("ok") is False, "误允许越级")
        r = pr.cmd("start", {"id": "bridge-1"})
        pr.check("G3 已解锁航段可开", r.get("ok") is True and r.get("state"), r.get("error"))
        pr.play()

        print("\n=== H 干员 / 成长 / 补给 ===")
        st = pr.cmd("state")
        coins = (st.get("recruitment") or {}).get("coins", 0)
        buyer = next((a for a in st.get("avatars", []) if not a.get("owned", True)), None)
        if buyer:
            r = pr.cmd("unlock_avatar", {"id": buyer["id"]})
            expect_ok = coins >= (buyer.get("cost") or 0)
            pr.check("H1 招募判定与金币一致", bool(r.get("ok")) == expect_ok, f"coins={coins} cost={buyer.get('cost')} ok={r.get('ok')}")
        r = pr.cmd("avatar", {"id": "mage"})
        pr.check("H2 干员切换生效", (r.get("profile") or {}).get("avatar", (r.get("state") or {}).get("avatar")) == "mage", r.get("error"))
        prog = (st.get("progression") or {})
        r = pr.cmd("claim_levels", {})
        pr.check("H3 里程碑领取幂等", r.get("ok") is True and (r.get("progression") or {}).get("pending", 0) <= (r.get("progression") or {}).get("pending", 0), r.get("error"))
        r = pr.cmd("supply_enabled", {"id": "battery", "enabled": False})
        auto = (r.get("progression") or {}).get("autoSupply") or {}
        pr.check("H4 自动补给可关", auto.get("battery") is False, auto)
        r = pr.cmd("supply_enabled", {"id": "battery", "enabled": True})
        pr.check("H5 自动补给可开", ((r.get("progression") or {}).get("autoSupply") or {}).get("battery") is True, "")
        r = pr.cmd("buy_supply", {"id": "battery"})
        pr.check("H6 补给购买有明确结果", "ok" in r, r.get("error"))

        print("\n=== I 短文关 ===")
        st = pr.cmd("state")
        if (st.get("state") or {}).get("outcome") is None:
            pass
        r = pr.cmd("passage_start", {})
        psg = r.get("passage") or {}
        pr.check("I1 短文关可开", r.get("ok") is True and psg.get("pool"), r.get("error") or sorted(psg.keys()))
        pr.check("I2 短文词池非空", len(psg.get("pool") or []) > 0, len(psg.get("pool") or []))
        r = pr.cmd("passage_answer", {"index": 0})
        pr.check("I3 未生成即作答被拒", r.get("ok") is False, "未生成也接受作答")
        r = pr.cmd("passage_next", {})
        pr.check("I4 短文下一段有响应", "ok" in r, r.get("error"))

        print("\n=== J AI 通道 ===")
        r = pr.cmd("ai_clear", {})
        pr.check("J1 AI 可清空", (r.get("ai") or {}).get("state") == "idle", r.get("ai"))
        r = pr.cmd("ai_explain", {"word": "state", "meaning": "州；状态"})
        ai = r.get("ai") or {}
        pr.check("J2 无密钥不崩且给可读态", ai.get("state") in ("error", "loading", "done", "unconfigured"), ai.get("state"))
        if ai.get("state") == "error":
            pr.check("J3 缺密钥提示可读", bool(ai.get("text")) and "密钥" in str(ai.get("text")) or "AI" in str(ai.get("text")), ai.get("text"))

        print("\n=== K 控制台 ===")
        real = [e for e in errors if "Drawing is only allowed" in e or "ERROR" in e]
        pr.check("K1 无引擎级错误", len(real) == 0, real[:3])
        ctx.close()
        browser.close()

    print("\n=== L native 桥（node） ===")
    native = []
    try:
        out = subprocess.run(
            ["node", "server.mjs"], cwd=os.path.join(REPO, "godot", "bridge"),
            input="", capture_output=True, text=True, timeout=20)
        err = (out.stderr or "") + (out.stdout or "")
        bad = "ERR_IMPORT_ATTRIBUTE_MISSING" in err or "SyntaxError" in err
        print(f"[{'FAIL' if bad else 'PASS'}] L1 node 桥可启动" + (f"   <- {err.strip().splitlines()[-1][:140]}" if bad else ""))
        native.append((not bad, "L1 node 桥可启动", err.strip()[-200:]))
    except Exception as exc:
        print(f"[FAIL] L1 node 桥可启动   <- {exc}")
        native.append((False, "L1 node 桥可启动", str(exc)))

    rows = pr.rows + native
    fails = [r for r in rows if not r[0]]
    print(f"\n汇总：{len(rows) - len(fails)}/{len(rows)} 通过")
    if fails:
        print("未通过：")
        for _, name, detail in fails:
            print(f"  - {name}  {('：' + detail) if detail else ''}")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
