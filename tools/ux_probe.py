"""端到端体验取证：用真实 chromium 渲染 docs/ 产物，按真机视口逐页截图。

用法: python3 tools/ux_probe.py <输出目录> <标签>
"""
import http.server
import os
import socketserver
import sys
import threading
import time

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "docs")
PORT = 8099

# 逻辑画布坐标 -> CSS 坐标：canvas 按 aspect=keep 居中，逻辑宽由 backing 比例还原。
CLICK_JS = """
([fx, fy, logicalH]) => {
  const c = document.querySelector('canvas');
  const r = c.getBoundingClientRect();
  const L = Math.max(720, Math.round(logicalH * c.width / c.height));
  const s = Math.min(r.width / L, r.height / logicalH);
  const ox = r.left + (r.width - L * s) / 2, oy = r.top + (r.height - logicalH * s) / 2;
  return [ox + fx * L * s, oy + fy * logicalH * s];
}
"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        # Godot web 需要跨源隔离头；GitHub Pages 上由 service worker 兜底。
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


# 名称, 宽, 高, 是否手机, 逻辑画布高（None 表示竖屏暂停页，不导航）
VIEWPORTS = [
    ("landscape_844x390", 844, 390, True, 400),
    ("landscape_720x360", 720, 360, True, 400),
    ("portrait_390x844", 390, 844, True, None),
    ("narrow_360x740", 360, 740, True, None),
    ("desktop_1280x800", 1280, 800, False, 400),
]
ONLY = os.environ.get("UX_ONLY", "")


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/ux"
    tag = sys.argv[2] if len(sys.argv) > 2 else "now"
    os.makedirs(out, exist_ok=True)
    threading.Thread(target=serve, daemon=True).start()
    time.sleep(0.5)

    from playwright.sync_api import sync_playwright

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/local/bin/chromium",
            args=[
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                "--ignore-gpu-blocklist",
                "--no-sandbox",
                "--autoplay-policy=no-user-gesture-required",
            ],
        )
        for name, w, h, mobile, logical_h in VIEWPORTS:
            if ONLY and ONLY not in name:
                continue
            ctx = browser.new_context(
                viewport={"width": w, "height": h},
                device_scale_factor=2,
                is_mobile=mobile,
                has_touch=mobile,
            )
            page = ctx.new_page()
            logs = []
            page.on("console", lambda m: logs.append(f"{m.type}: {m.text}"[:220]))
            page.on("pageerror", lambda e: logs.append(f"pageerror: {e}"[:220]))
            page.goto(f"http://127.0.0.1:{PORT}/index.html", wait_until="load", timeout=120000)
            try:
                page.wait_for_selector("#start:not([disabled])", timeout=120000)
                page.click("#start")
            except Exception as exc:  # noqa: BLE001
                print(f"[{name}] 启动失败: {exc}")
            page.wait_for_timeout(9000)
            page.screenshot(path=f"{out}/{tag}_{name}.png")
            info = page.evaluate(
                """() => {
                const c = document.querySelector('canvas');
                const s = document.getElementById('stage').getBoundingClientRect();
                const hd = document.querySelector('header');
                return {inner:[innerWidth,innerHeight], canvasCss:[c.style.width,c.style.height],
                        backing:[c.width,c.height], stage:[Math.round(s.width),Math.round(s.height)],
                        headerH:Math.round(hd.getBoundingClientRect().height),
                        overflowX:document.documentElement.scrollWidth>innerWidth,
                        mobile:window.WordToyMobile, portraitFlag:window.WordToyPortrait};
            }"""
            )
            print(f"--- {name} --- {info}")
            if logical_h:
                # 仓库 → 记忆曲线：验证列表/周历是否真的上屏
                for step, (fx, fy) in (("battle", (0.667, 0.943)), ("answer", (0.86, 0.71))):
                    x, y = page.evaluate(CLICK_JS, [fx, fy, logical_h])
                    page.mouse.click(x, y)
                    page.wait_for_timeout(2500)
                    page.screenshot(path=f"{out}/{tag}_{name}_{step}.png")
            bad = [m for m in logs if "error" in m.lower()]
            if bad:
                print("errors:", bad[:8])
            ctx.close()
        browser.close()


if __name__ == "__main__":
    main()
