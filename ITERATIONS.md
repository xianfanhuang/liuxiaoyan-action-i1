# 迭代记录

本仓库是 `sqwu/liuxiaoyan-action` 的 fork，改动围绕「可理解输入」（comprehensible input）这条主线做最小侵入式迭代。

## v1｜把输入变干净，把新词变近

问题：原版词条的释义是 ECDICT 全量堆叠，单条最长 153 字，含 `[计]`、`DOS外部命令:` 一类领域噪声，平均 30.7 字；一批 10 个新词里也常出现同词干、同义项互相干扰的词。对初学者来说，一次要消化的信息远多于 i+1。

改动三处，全部落在 JS 层，不需要重新导出 Godot：

1. **释义精简（数据层）**：`tools/trim-meanings.mjs` 按词性分组重写 `meaning`，每个词性保留前 2–3 个义项、至多 3 个词性、去掉领域标签，单条不超过约 42 字。平均长度 30.7 → 20.2 字，p90 从 55 → 36 字。只重写 `meaning` 一个字段，不新增重复字段，浏览器包因此从 3.57 MB 降到 3.00 MB（gzip 925 KB → 762 KB）。
2. **批内去重（`godot/bridge/study.mjs`）**：同一批新词若词干相同（consider / considerable）或义项重合（共享 ≥2 个义项、或重合比例 ≥60%），后者顺延到下一批，用严格一轮 + 补位一轮，保证批大小不变。
3. **锚点优先排序**：新词优先挑「与已学词同词干」的，再按词频升序。零基础时退化为原词频顺序，行为不变。

规则：释义重写是幂等的，重复运行不会二次裁剪；干扰项去重仍按精简后的可显示释义判断，已用 1200 次随机四选一生成验证 0 失败。

## v2｜进到画面层：听音选义 + 低压模式

v1 只能改 JS 层。v2 装上 Godot 4.5.1 与同版本 Web 导出模板（`~/.local/share/godot/export_templates/4.5.1.stable/`），确认本机重导出与上游产物逐字节一致（`index.js`/`index.wasm`/两个 worklet 的 md5 相同，仅 `index.html` 里的 pck 体积字段随构建变化），才开始改画面层。

1. **听音选义**：新增答题模式 `listen_meaning`。题目只播音、不显示拼写，选项是中文义项；题干区给「▶ 重听发音」按钮，进入题目时自动播一次。发音复用 `WordSpeech` → `speech/*.ogg`，不新增音频资产。
2. **低压模式**：学习任务的时钟停走（`calmStudy()` 里把 `advanceDuel` 的 `dt` 传 0），界面倒计时位显示「低压 · 不计时 / ∞」。只作用于学习任务，Boss 百词挑战照常计时。开关在学习中心底部，写入 `study.settings.calm`，与存档一起持久化。

改动文件：`choice-questions.mjs`、`study.mjs`、`session.mjs`、`choice_ui.gd`、`study_center.gd`、`mobile_ui.gd`、`delta_ui.gd`、`action_flow.gd`。导出前对 5 个改动脚本跑了 `--check-only` 语法检查，全部通过。

## 待做

- 例句区：「一义一例」需要语料来源。词库 `example`/`translation` 字段全空，ECDICT 原表也不带例句，得接外部语料或人工撰写，才能上线这个区。
- 听句挖空（句级音频，现有 `speech/` 只有单词级）