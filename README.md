# 刘晓艳行动 · i+1 版

**Comprehensible Input Edition｜可理解输入版**

把背单词变成一场“刚好难一点点”的行动。

**[在线试玩](https://xianfanhuang.github.io/liuxiaoyan-action-i1/)** · **[迭代记录](ITERATIONS.md)** · **[上游项目](https://github.com/sqwu/liuxiaoyan-action)**

> 这是 [captain](https://github.com/xianfanhuang) 基于 [sqwu/liuxiaoyan-action](https://github.com/sqwu/liuxiaoyan-action) 的 fork。玩法、美术、词库、语音、Godot 工程均由 **Git源宝团队** 制作并完整开源，这里只重排学习体验。上游原始说明见 [README.original.md](README.original.md)，版权与许可文件未改动。

## 为什么叫 i+1

`i` 是你现在的水平，`+1` 是只比现在多一个未知点。输入先要可理解，难度只加一档，输出排在输入之后。

原版以输出为主——看中文拼英文，信息不足时只能硬凑。这个 fork 把顺序倒过来：先让输入干净，再要求产出。

## 这个分支改了什么

- **释义精简**：按词性去掉堆叠义项，14,034 条里 9,479 条重写，平均 30.7 → 20.2 字。
- **例句严守 i+1**：每句除目标词外只多一个生词，超标的丢弃或重写。四级 3,791（99%）、六级 5,297（98%）、考研 4,706（98%）的词有例句与中文译文。
- **听音辨义不走中文**：具象词出图（Twemoji，2,602 张），抽象词出一行英英短释义，两道都不通才回落中文；三本词书中文题实测为 0。前 300 高频词图示覆盖 86–89%。
- **中文要自己点开**：答对后只显示单词，要点「看中文」才出现释义。
- **难度只加一档**：同批不出现词干相同或义项重叠的词，避免 consider / considerable 互扰。
- **记忆决定的战斗**：命中伤害按该词的记忆强度缩放（0.7–1.3 倍），拼错按强度反比扣血；学习关不致死，低压模式减半。
- **艾宾浩斯看得见**：每答都显示当前保留率、下次复习时间与「本次间隔 +N 天」，结算页汇总本局的总间隔收益。
- **压力可关**：低压模式停走倒计时，学习任务不计时。
- **每日目标 5–300**：每轮 50 / 100 / 150，答对才计入打卡，答错与跳过不算；打卡要同时满足「单词数达标」和「到期欠账清零」。
- **奖励复利**：复习间隔越长单次奖励越高（3/7/14/30 天四档），四选一辨认的奖励压到拼写的一半以下。
- **学习关不进战技**：只有挑战关才出现 Q/E/Z/C 技能，学习时注意力留在词上。

## 玩法

选四级、六级、考研或「英语世界观」词书，按拼写、选词义、选单词、听音选义等训练完成每轮，在战斗中积累经验与哈弗币。网页版请横屏使用，进度存在浏览器本地，顶栏可导出 JSON 备份。世界观模块的体系划分与数据 schema 见 `docs/worldview.md`；全球现成方案对比见 `docs/worldview-benchmark.md`；原版娃母语习得机制对照见 `docs/native-acquisition-benchmark.md`；成人/大童全局最优解见 `docs/adult-optimal-path.md`；闭环推进模式见 `docs/loop-engineering.md`；二期 AI 驱动迭代方案见 `docs/phase2-ai-driven-plan.md`。

## 本地运行

三种方式：在线试玩；下载工程后用 `python -m http.server 8000 --bind 127.0.0.1 --directory docs` 起本机服务（勿直接双击 `docs/index.html`）；或在 **Godot 4.5.1** 中导入 `godot/project.godot` 按 F5，另需 Node.js 22.18+（自定义路径可设 `WORD_GAME_NODE`）。

## 修改后重新构建

改学习规则或浏览器适配：

```bash
cd web && npm ci && npm run build      # 更新 docs/learning.js
```

改场景、脚本或美术，还需与 4.5.1 匹配的导出模板（`~/.local/share/godot/export_templates/4.5.1.stable/`）：

```bash
godot --headless --path godot --check-only --script scripts/study_center.gd
mkdir -p /tmp/export && godot --headless --path godot --export-release "Web" /tmp/export/index.html
cp -f /tmp/export/index.html /tmp/export/index.pck docs/
```

词库与例句是离线处理，跑完同样要 `npm run build`：

```bash
# 本地密钥存于 .env（已 gitignore，mode 600）；脚本只从环境变量读 RELAY_KEY / RELAY_URL，运行前先加载：
set -a; . ./.env; set +a

node tools/trim-meanings.mjs                              # 释义精简（幂等）
node tools/fetch-examples.mjs --book cet4 --limit 600     # Tatoeba 采集，缓存到 .cache/tatoeba/
python3 tools/gen_i1.py cet6 ky                           # 按基础词表补 i+1 例句（需 RELAY_KEY）
python3 tools/gen_pictograms.py                           # 补词→图映射（需 RELAY_KEY）
python3 tools/build_worldview.py                           # 生成世界观词书并同步 catalog
```

## 项目结构

```text
docs/          已导出的网页版（index.html / index.pck / learning.js）
godot/         Godot 工程：scenes scripts bridge data/books assets
web/           浏览器适配与 esbuild 构建
tools/         词库、例句、图示的离线脚本
```

## 说明

- 进度存浏览器本地，与站点和路径绑定，换设备或清数据不会同步，建议先导出备份。
- 在线站点走 GitHub Pages，国内访问可能不稳。
- 例句来源以 Tatoeba（CC BY 2.0 FR）优先，其余按同一约束生成并逐条复核；图示为 Twemoji（CC-BY 4.0）。
- 版权与第三方素材：[COPYRIGHT.md](COPYRIGHT.md)、[godot/OPEN_SOURCE.md](godot/OPEN_SOURCE.md)、[godot/ASSET_SOURCES.md](godot/ASSET_SOURCES.md)、[docs/licenses](docs/licenses/)。

游戏本体著作权归 **Git源宝团队**；本仓库的迭代、词库清洗与例句补全由 captain 完成。