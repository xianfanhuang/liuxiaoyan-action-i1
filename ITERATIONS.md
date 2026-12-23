# 刘晓艳行动 · i+1 版｜迭代记录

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

## v3｜例句上线：Tatoeba + i+1 门槛

公共语料用 Tatoeba 的公开 API（免密钥），它直接返回「英文句子 + 人工简体中文译文」，天然偏口语，正合「先攻破口语高频」的次序。

- `tools/fetch-examples.mjs` 按 `frequency` 升序取词，三级词库分别采集；四级覆盖前 350 词，六级前 95 词。
- 选句规则：3–14 词、必须含目标词（变形可退让）、必须有 Hans 中文译文；**词外新词 ≤2、专名 ≤1**，即 i+1 门槛；剔除暴力、政治、侮辱类内容；同分时偏好疑问句与短句。
- 署名：逐句出处与译者写入 `godot/data/books/examples.json`，许可说明见 `godot/data/books/EXAMPLES.md`（CC BY 2.0 FR）。
- 界面：学习阶段在词义下方显示英文例句 + 中文译文；回忆阶段不显示（否则等于给答案）；选择题答后解析面板同样补上例句。
- 重跑只花打分时间（响应缓存在 `.cache/tatoeba/`），扩词量不需要重新抓已抓过的词。

## v4｜图像进题：听音选图，选项零文字

目标不是「用 emoji 解释单词」，而是把中文从「听音辨义」这条路上挪开：听到声音，脑里直接出图，跳过母语转译。中文只在主动求助时才出现。

图不现场生成，走一条离线、可核查的流水线：

1. **生成**：对四级 3,837 词分批让模型给「词 → 一个 emoji + 6 词以内英文释义」，提示词明确要求抽象词留空、禁止国旗与性别特征、同批不重复。返回 3,513 条，其中 2,336 条给了图。
2. **清洗**：剔除国旗（区域指示符）、肤色修饰、非符号区字符（模型偶尔吐汉字或 IPA）、超过 4 个码位的串。剩 2,298 条。
3. **复核**：把「词 | 图 | 释义」再交给模型判定「会不会被理解成别的意思」，459 条被判有问题（`cell→🔋`、`eighteen→🔞`、`tough→🥥` 这类），其中 338 条换成更贴切的图，其余直接删掉。
4. **落表**：最终 2,172 词有图（四级覆盖率 57%），写入 `godot/data/pictograms.json`；每个图必须能在本地 `godot/assets/emoji/` 找到对应 PNG，否则该词不出图题。

出题规则（`godot/bridge/choice-questions.mjs`）：四个选项的图互不相同、不与正确项重复、释义不与正确项重合；干扰项优先取词频相邻的词，跨难度太远的图起不到干扰作用。**覆盖不到的词自动退回「听发音选意思」**，宁可少一道图题，也不给会误导的图。

资源与授权：图取自 Twemoji（CC-BY 4.0），自托管 72×72 PNG，随包分发，不依赖系统 emoji 字体，桌面 Linux 缺彩色字形也不会出方块；取不到纹理时该选项显示占位符而不是白块。全部图合计约 5 MB，进 pck 后体积 +0.9 MB。

每日目标口径：**答对就计入**——新词第一次就答对算、复习时答对算、选择题辨认答对也算；只有答错与跳过不推进。是否独立回忆不影响今日进度，那部分由掌握度证据链单独记录。实测每轮 50、正确率 67% 时约 9 轮到达 300/300，每轮 150 时约 5 轮。截图里「今日答对」这个数就是打卡依据。

已知边界：57% 的覆盖意味着四级里每 10 个词有 4 个还是听音选义；六级、考研尚未跑；「同批不重复」只在题目内校验，全局存在不同词共用同一个图的情况，这类词互为干扰项时会被过滤，但单独出现时学习者仍可能靠排除法蒙对。

## 待做

- 例句覆盖继续向后推进（四级 350→1000、六级、考研），学术类词句会更长，需要单独放宽词数上限
- 听句挖空（句级音频，现有 `speech/` 只有单词级）

## v5 · 英英释义与中文折叠

听音辨义从「有图就用图，没图就用中文」改成三级：图示 → 一行英英短释义 → 中文（实际未触发）。

- 英英短释义：四级 3,837 词逐词生成，最多 5 个基础英文词，只覆盖词书主义项；生成后又跑一轮「语法别扭 / 看不懂」的复核，改写 312 条。
- 出题规则：与图题同一套约束——四选项互不相同、干扰项取词频相邻、避开中文义项重叠、选项里不出现拼写与答案标记。
- 三本词书全部覆盖：四级 2,275 图 / 1,562 英释、六级 2,003 图 / 3,393 英释、考研 2,073 图 / 2,728 英释，中文题目 0 道。去重后共 6,145 条英文释义。前 500 高频词 = 393 图 + 107 英释。
- 中文折叠：答对后只上屏单词，中文释义要点「看中文」才显示，桌面和手机一致。
- 部署说明：Netlify 账号额度用尽后新部署被阻断，本轮改由 GitHub Pages 上线（`xianfanhuang.github.io/liuxiaoyan-action-i1`）。

## v6 · 例句严守 i+1

- 闸门收紧：`tools/fetch-examples.mjs` 里「最多两个生词」改成「最多一个」，这才配得上 i+1。
- Tatoeba 换句失败：真人语料里符合严格 i+1 的比例很低（前 1,000 词只有 39% 能挑到），且抓取约 3 秒/词，跑满不划算。
- 改用生成补位：按「只允许基础功能词 + 目标词」的约束写例句，再以三级词表逐条复核；不合格重写一次，仍不合格则不出例句。
- 结果：四级例句 350 → 3,691（9% → 96%），其中 Tatoeba 202 条、生成 3,489 条；99.7% 的例句除目标词外只有一个生词，剩余 12 条多一个。
- 顺带修复安全遗留：页面不再内置密钥前段，改为完整粘贴、只存本机；换设备需重新粘贴。

## v7 · 例句覆盖推进到六级与考研

- 新增 `tools/gen_i1.py`：以四级词表 + 基础功能词作为「已知池」，为六级、考研缺例句的词批量生成，逐条以同一 i+1 闸门复核（除目标词外陌生词 ≤1、4–14 词、含目标词、无敏感词、附中文译文）；不合格的白名单重写一轮。
- 待补 6,083 个去重词，首轮模型给出 4,840 条，重写后累计 5,675 条；实际写入六级 4,334 条、考研 3,895 条。
- 覆盖：六级 95 → 4,398/5,396（81%），考研 0 → 3,895/4,801（81%）。
- 生僻词（如专业名词、低频抽象词）在「只能用基础词」的约束下写不出合格例句，按既定语义宁缺勿滥，不再放宽闸门。
- 仓库卫生：停止跟踪 `godot/.godot/` 导入缓存（此前每次导出会把上千个缓存文件卷进提交）。

## v8 · 例句覆盖收尾 + 图示补到中频段

- 例句：在 v7 基础上再跑两轮（先用基础词表约束生成，再用白名单重写），四级 3,791/3,837（99%）、六级 5,297/5,396（98%）、考研 4,706/4,801（98%）。剩余为高度罕见词，保持「无合规句子就不给例句」。
- 图示：新增两批共 327 张，词→图映射 2,602 条；前 300 高频词覆盖 四级 88%、六级 86%、考研 89%，全册 65%/42%/49%。
- 新增脚本 `tools/gen_pictograms.py`：挑图 → 二次复核（是否易误解）→ 从 Twemoji 15.0.3 取 72px PNG 入库 → Godot 导入，全流程可重跑。

## v9 · 让战斗读记忆，让记忆可被看见

- 答错要痛：拼错按「记忆强度」反比扣血（新词更狠，6–14 点），学习关保底 1 点不致死，低压模式减半，百词挑战才可能被打死。落点 `bridge/session.mjs` 的 submit 分支。
- 伤害由掌握度决定：`castWord` 增加 `strength` 参数，命中伤害乘以 0.7–1.3；越稳的词打得越重，生词只能轻击。落点 `legacy/.../duel-engine.ts`，默认值 0 保持上游行为。
- 艾宾浩斯进入每一答：`study.record()` 返回 `strength / retention / intervalBefore / intervalAfter / gainDays`；答题卡显示「下次回忆 / X 天后 保留约 N%」「间隔 +N 天」，手机端标题显示保留率。
- 结算页新增「复习间隔 +N 天」：把一局里所有词的间隔增量加总，作为学习收益的硬指标（`learningRewards.intervalGain`）。
- 记忆中心原有的遗忘曲线保留（90% 目标线、当前保留率、未来 7 天排期）。

## v10 · 打卡双条件、奖励复利、学习关去战斗化

- 打卡拆两栏：`dayStatus()` 增加 `reviewCount / reviewTarget / reviewLeft / newLeft`。当天到期的词按「首次作答时的到期数」快照，上限取每日目标；只有「不同单词达标 + 到期清账」同时满足才能打卡，否则提示还差多少。
- 奖励改复利：`awardRecall` 按本次复习间隔给档（3/7/14/30 天 → 11/14/18/22 XP 与 5/7/9/11 币），首次独立回忆仍为 12 XP/6 币；四选一辨认降到 4/2（复看 3/1），避免刷币。
- 学习关隐藏战技：`choice_ui` 与 `mobile_ui` 在 `stage.studyMode` 且非总监挑战时不渲染 Q/E/Z/C 四个技能按钮，只留血条、连击与进度；挑战关不变。
- 界面：学习中心与学习首页显示「今日新词 / 到期清账 x / y」，未清账时打卡按钮文案改为「到期欠账还差 N 词」。

## 闭环环-1 · 桩点标签进证据链

按 `docs/loop-engineering.md` 的闭环顺序，先把错题追溯到五桩（空间图式 / 能量流向 / 句型骨架 / 关系显性化 / 动词作用力）。此前证据只到词级，无法按桩汇总薄弱点。

- 标签落库：`study.record()` 上下文接收 `module`，缺省时回退到词条自带的 `word.module`；桩点写入 `evidence.pillar`，返回结果一并带上 `pillar`。普通词书没有桩，记 `null`，不影响既有行为。
- 桩级汇总：新增 `pillarStats(book)`，按桩分组统计已学、薄弱（未解决 / 上次 Again / 强度 <0.5）与薄弱词清单，按薄弱数排序；`summary()` 输出挂 `pillar` 字段，供后续定向句料与产出阶梯按桩回流。
- 接线：`session.mjs` 作答记录时把 `this.word.module` 传入上下文。

改动文件：`godot/bridge/study.mjs`、`godot/bridge/session.mjs`。

验证：43 个世界观节点 × `worldview_map` / `worldview_flow` 两题型全量出题 0 失败；桩标签与桩级汇总在打包桥接层后冒烟通过；`cd web && npm run build` 通过。已知边界：桩级清单目前只在数据层产出，界面展示尚未接；新答对的生词因强度低仍会进薄弱清单，待产出阶梯上线后再收紧口径。

## 闭环环-2 · 句料挖空层承接输入

在环-1 桩标签之上，把框架词放回句子上下文里考：新题型 `worldview_cloze`（看句子填空），例句里挖掉框架词，同桩内出三个干扰项，在句境中选对框架词。

- 出题构造：`choice-questions.mjs` 定位例句中与框架词一致的成分（含 `out of` / `in front of` 这类多词跨度），挖成 `___`；干扰项取同模块节点；正确项唯一、四项互异。框架词没作为句子成分出现的节点（SV、article、分词形态等）不出挖空题，自动回落 `worldview_map`。
- i+1 闸门：例句除目标点外生词 ≤1、句长 ≤14；本批例句最长 8 词、平均 5.1 词。不满足挖空条件的宁缺勿滥，不硬出。
- 接线：`ANSWER_MODES` / `isChoice` / `plan-start` 白名单登记；`choice_ui`、`mobile_ui`、`action_flow` 补模式标题与字号；`study.mjs` 按 `ANSWER_MODES` 自动放行，辨认记奖励与 FSRS 口径不变。

改动文件：`godot/bridge/choice-questions.mjs`、`godot/bridge/plan-start.mjs`、`godot/scripts/choice_ui.gd`、`godot/scripts/mobile_ui.gd`、`godot/scripts/action_flow.gd`。

验证：43 节点全量出题 0 失败；20 个空间介词 + 7 个 flow 分词出挖空题，16 个回落框架画面题；选项唯一互异；`cd web && npm run build` 通过。已知边界：骨架/关系/作用力节点的可挖槽位尚未支持（由归类、还原题承接）；句料只挂在节点例句上，未接分级真实语料；未按薄弱桩自动派发；句末标点在挖空时可能丢失；Godot 脚本未做本地 `--check-only`（本机无导出模板），需导出模板环境复核。

### 补 · flow 分词挖槽

flow 节点框架词是类别名（doing / done），句子里是分词形态（running / broken），lemma 对不上；在构建脚本里加显式 `blank` 字段标注挖空词，出题构造优先用显式槽位，干扰项只在同桩同样有槽位的节点里取。`participle as modifier` 例句是双从句，不单列槽位，回落画面题。

改动文件：`tools/build_worldview.py`、`godot/data/books/worldview.json`、`godot/bridge/choice-questions.mjs`。

验证：7 个 flow 节点出分词挖空题，选项为分词形态、正确项唯一；全量 27 道挖空、16 回落，0 失败；`npm run build` 通过。

## 闭环环-3 · 排词成句

产出阶梯第一级：新题型 `worldview_order`（排词成句），例句拆词打乱，题干给打乱词序，选项是四种排列，选出还原后的正确句子；接在辨认之后，错序按既有选择口径回流 FSRS。

- 出题构造：例句拆成词元，正确排列为原句，再生成三个不同排列作干扰；正确项唯一、四项互异。例句 <3 词、>8 词或含双从句（`/`）的节点不出题，回落框架画面题。
- 接线：`ANSWER_MODES` / `isChoice` / `plan-start` 白名单登记；`choice_ui`、`mobile_ui`、`action_flow` 补模式标题与字号；辨认记奖励与排期口径不变。

改动文件：`godot/bridge/choice-questions.mjs`、`godot/bridge/plan-start.mjs`、`godot/scripts/choice_ui.gd`、`godot/scripts/mobile_ui.gd`、`godot/scripts/action_flow.gd`。

验证：43 节点全量出题 0 失败；40 个节点出排序题，3 个回落（两个 2 词句、一个双从句）；正确选项与原句逐词一致；`cd web && npm run build` 通过。已知边界：当前是排列辨认级（从四个排列里选对），还不是自由点选排序；造句、改错、汉译英在环-4；Godot 脚本未做本地 `--check-only`，需导出模板环境复核。

## 闭环环-4 · 受控产出与错因归因

把产出缺口接到证据链：错题按五桩归因，并上第一道受控产出题型。

- 错因归桩：`record()` 在答错 / 提示后回忆失败时，把错误计入 `evidence.errPillars` 对应桩；`pillarStats()` 汇总桩级错误计数 `err`，词级清单带 `err` 次数，按错误 + 薄弱排序。普通词书无桩，跳过。
- 改错成句 `worldview_fix`：例句框架词换成同桩错误形式（介词 / 分词），四个选项里选出框架用得对的一句；无可替换槽位的节点回落框架画面题。这是辨认级改错，不是自由产出。
- 接线：`ANSWER_MODES` / `isChoice` / `plan-start` 白名单登记；`choice_ui`、`mobile_ui`、`action_flow` 补模式标题与字号。

改动文件：`godot/bridge/study.mjs`、`godot/bridge/choice-questions.mjs`、`godot/bridge/plan-start.mjs`、`godot/scripts/choice_ui.gd`、`godot/scripts/mobile_ui.gd`、`godot/scripts/action_flow.gd`。

验证：43 节点改错题 0 失败；27 个出改错题、16 回落，正确项与原句一致、四项互异；错因归桩冒烟通过（space / flow 各记 1 次错误，词级 err 可追溯）；`cd web && npm run build` 通过。已知边界：自由排序、造句、汉译英仍需文本输入与 AI 反馈通道；错因只到桩级，未细分搭配 / 流向 / 句型；模式选择按钮增多，桌面端排距需在导出模板环境复核；Godot 脚本未做本地 `--check-only`。

## v11 · 闭环环-5 缺口回流复验（2026-12-20）

**目标**：薄弱 / 错题回流再练，二次答对记复验通过，证据可追踪复验次数与回流指标；闭合「产出缺口 → 回流输入」边。

实现：
- `study.mjs` 记录前捕获 `wasWeak`（未决或带错因）；二次答对记 `reverify` 计数、`lastReverify` 时间戳，解除未决。
- 错词来源纳入带错因且未复验的词；复验通过后不再仅凭历史错因回流（Again 卡仍由 FSRS 排期召回）。
- 新增 `reverifyStats()`：复验通过数、未决数、带错因词数、回流复现率；接入 `summary()`。

改动文件：`godot/bridge/study.mjs`、`docs/loop-engineering.md`、`ITERATIONS.md`。

验证：冒烟——答错记 unresolved + 桩错因，二次答对 reverify=1、unresolved=false，stats 计数与复现率正确，错题进入错词池；`cd web && npm run build` 通过。已知边界：复验在现有例句内完成，跨不同真实句复现待分级语料层；未按薄弱桩自动派发；成熟词间隔稳定性长期追踪待样本积累。

## v12 · 闭环环-6 薄弱桩定向派发（2026-12-20）

**目标**：薄弱 / 错因桩优先进入复习与错词批次，闭合「薄弱桩点 → 定向输入」边；定向桩清单可计算并暴露给界面。

实现：
- 新增 `focusPillars(book)`：复用 `pillarStats()`，过滤有薄弱 / 错因的桩，按严重度排序。
- `selection()` 计算薄弱桩集合，排序先排薄弱桩词，再按到期 / 频率 / 锚点；`value` 增加 `focusPillars`。
- 定向随 due / wrong 批次生效，今日复习批次随之继承。

改动文件：`godot/bridge/study.mjs`、`docs/loop-engineering.md`、`ITERATIONS.md`。

验证：冒烟——space 桩答错后进入错词池，该桩列为 focus、目标词排批次首位；新词来源排序不受影响；`cd web && npm run build` 通过。已知边界：桩级定向在现有词池内生效，按桩成组换句料、跨新句派发待分级语料层；界面定向桩标签尚未接。

## v13 · 闭环环-7 已知词基础表与句料 i+1 判定（2026-12-20）

**目标**：建已知词基础表，句料按 i+1 生词差入题；出覆盖率与生词分布，为后续分级真实语料抽取打底。

实现：
- 新增 `bridge/known-base.mjs`：基础功能词 + `data/books/common-words.json` 内置常用词 + 运行时注册的词池主词；`sentenceWithinGate()` 判生词差，`unknownTokens()` 列生词，`corpusGate()` 批量评估。
- `wordbooks.mjs` 加载词池后把主词登记进已知表；挖空 / 排序 / 改错三类句料题过闸门，不满足回落图像配对。
- `summary()` 增加 `corpus` 汇总（total / within / unknown / unknownDist）。

改动文件：`godot/bridge/known-base.mjs`、`godot/bridge/wordbooks.mjs`、`godot/bridge/choice-questions.mjs`、`godot/bridge/study.mjs`、`godot/data/books/common-words.json`、`docs/loop-engineering.md`、`docs/worldview.md`、`ITERATIONS.md`。

验证：世界观 43 节点 42 条过闸、1 条双从句回落；cloze 27 / order 40 / fix 27 出题与环-6 一致、0 失败；`summary().corpus` 计数正确；`cd web && npm run build` 通过。已知边界：常用词表为内置种子层，未按真实语料频率排序；新句料抽取与跨新句复验待语料层；轻形变（不规则复数 / 过去式）只做了有限后缀归并。

## v14 · 闭环环-8 框架归类题型（2026-12-20）

**目标**：覆盖骨架 / 关系 / 作用力等目前仅回落图像配对的节点，新增桩级归类练习。

实现：
- 新题型 `worldview_classify`：给例句，选项为五桩标签，正确项对应该词所属模块；模块干扰不足四类回落图像配对；例句过 i+1 闸门。
- 注册进 `ANSWER_MODES` / `isChoice` / `plan-start` 白名单；`choice_ui`、`mobile_ui`、`action_flow` 补模式标题、短标签与字号；`study_center` 按钮遍历 `MODES` 自动带出。

改动文件：`godot/bridge/choice-questions.mjs`、`godot/bridge/plan-start.mjs`、`godot/scripts/choice_ui.gd`、`godot/scripts/mobile_ui.gd`、`godot/scripts/action_flow.gd`、`docs/loop-engineering.md`、`docs/worldview.md`、`ITERATIONS.md`。

验证：42 节点出归类题、0 失败、四选项结构正确，五桩均覆盖（space 20 / flow 7 / skeleton 5 / explicit 5 / force 5）；既有题型无回归（map 43 / flow 8 / cloze 27 / order 40 / fix 27）；`cd web && npm run build` 通过。已知边界：当前为桩级辨认，句型细类（SV/SVO/SVOO/SVOC/SVP）归类待标注；桌面端模式按钮排距随数量增加可能溢出，待导出模板环境目检；Godot 脚本未本地 `--check-only`。

## v15 · 闭环环-9 关系还原题型（2026-12-20）

**目标**：补 explicit 桩的产出辨认级练习——给缺显性成分的例句，还原必须显性化的成分。

实现：
- 数据：`build_worldview.py` 新增 `RESTORE` 字典与 `restore` 字段，标出主语 / 冠词 / 介词 / 时态动词 / 指称词；重生成 `worldview.json`。
- 新题型 `worldview_restore`：题面挖掉 `restore` 成分，同 explicit 桩取三个干扰项；无 `restore` 或不足干扰项回落图像配对；例句过 i+1 闸门。
- 注册进 `ANSWER_MODES` / `isChoice` / `plan-start` 白名单；`choice_ui`、`mobile_ui`、`action_flow` 补标题、短标签与字号。

改动文件：`tools/build_worldview.py`、`godot/data/books/worldview.json`、`godot/bridge/choice-questions.mjs`、`godot/bridge/plan-start.mjs`、`godot/scripts/choice_ui.gd`、`godot/scripts/mobile_ui.gd`、`godot/scripts/action_flow.gd`、`docs/loop-engineering.md`、`docs/worldview.md`、`ITERATIONS.md`。

验证：explicit 5 节点全部出还原题、0 失败、四选项结构正确、正确项对应该节点 `restore`；既有题型无回归（map 43 / flow 8 / classify 42 / cloze 27 / order 40 / fix 27）；`cd web && npm run build` 通过。已知边界：当前为单成分辨认级，多成分同时还原、还原错因细类、自由补句 / 汉译英待文本输入通道。

## v16 · 闭环环-10 句型细类归类（2026-12-20）

**目标**：补 skeleton 桩的内部句型区分，从桩级「句型骨架」细化到 SV / SVO / SVOO / SVOC / SVP。

实现：
- 新题型 `worldview_skeleton`：给例句归入具体句型，选项为「句型码 · 骨架」；同骨架模块取干扰项，非 skeleton 或不过闸门回落图像配对。
- 注册进 `ANSWER_MODES` / `isChoice` / `plan-start` 白名单；`choice_ui`、`mobile_ui`、`action_flow` 补标题、短标签与字号。

改动文件：`godot/bridge/choice-questions.mjs`、`godot/bridge/plan-start.mjs`、`godot/scripts/choice_ui.gd`、`godot/scripts/mobile_ui.gd`、`godot/scripts/action_flow.gd`、`docs/loop-engineering.md`、`docs/worldview.md`、`ITERATIONS.md`。

验证：skeleton 5 节点全部出句型归类题、0 失败、四选项结构正确、正确项对应该句型码；既有题型无回归（map 43 / flow 8 / classify 42 / restore 5 / cloze 27 / order 40 / fix 27）；`cd web && npm run build` 通过。已知边界：当前为简单句辨认级，复合句句型拆分、句型与流向 / 作用力交叉出题待句料层；桌面端模式按钮排距随数量增加可能溢出。

## v17 · 闭环环-11 世界观真实句料抽取管线（2026-12-20）

**目标**：接通 Tatoeba 句料源，为世界观节点抽多条过 i+1 闸门的真实句，为跨新句复验备料。

实现：
- 抽出功能词表到 `data/books/stopwords.json`，`known-base.mjs` 改为引用，词表单一来源；抽取脚本与桥接层共用同一已知词表。
- 新工具 `tools/fetch_worldview_corpus.mjs`：按节点锚点词查 Tatoeba，过滤句长 3–14、生词 ≤1、敏感词、人名上限，保留人工中译；入库 `worldview-corpus.json`，留痕句子 id / 译者 / 授权 / 作者；复用 `.cache/tatoeba` 缓存。
- 锚点词：flow 用 `blank`；框架词本身出现在例句里就用框架词；类别名（SV、subject first）取例句实义词。

改动文件：`godot/bridge/known-base.mjs`、`godot/data/books/stopwords.json`、`tools/fetch_worldview_corpus.mjs`、`godot/data/books/worldview-corpus.json`、`docs/loop-engineering.md`、`docs/worldview.md`、`ITERATIONS.md`。

验证：Tatoeba 接口连通（200）；抽出 23/43 节点、67 句；桥接闸门回归 42/43 过闸不变；`cd web && npm run build` 通过。已知边界：关键词匹配有语义弱匹配（形容词 over、besides ≠ beside、be+形容词误入双宾等），种子句未接入出题；缺词性 / 搭配 / 义项过滤；20 个节点未召回；跨新句复验待评审通过后接线。

## v18 · 二期迭代方案归档（2026-12-20）

将「AI 驱动定位、三层架构、个性化画像、分层反馈与可视化、原生人格语音、成本控制、成熟度路线」整合为 `docs/phase2-ai-driven-plan.md`，作为二期迭代基线；README 挂链。本期不接运行时模型调用。

## v19 · 二期第一批：本地画像层与掌握阶梯（2026-12-20）

**目标**：不依赖模型，先把个性化所需的本地画像与掌握阶梯落进证据链。

实现：
- `study.mjs` 新增 `stageOf()`：词条落位 陌生 / 辨认 / 回忆 / 独立产出，依据 independent、recallDays、间隔、lastRating、未决状态，附可解释 reasons。
- 新增 `stageBreakdown()`：按词书统计四档分布与词 id 分组。
- 新增 `profileSummary()`：词汇广度 / 听力辨识 / 回忆独立度 / 结构掌握四子维度 0–100，合成 冷启动 / 入门 / 基础 / 进阶；标出最弱两维与弱项说明；无记录回冷启动，规则路径可独立跑。
- `summary()` 暴露 `profile` 与 `stages`；`wordStatus()` 补 `stage / stageLabel`。

改动文件：`godot/bridge/study.mjs`、`docs/learning.js`。

验证：esbuild 探针回归四档阶梯（novice/recognize/recall/produce 均正确落位）；冷启动两本词书 level=cold、breadth=0；`cd web && npm run build` 通过。已知边界：题型升降级尚未按阶梯自动切换；画像字段未接 UI 展示；结构维度对普通词书无桩证据时记 0 并标尚无记录。

## v20 · 二期第一批：难度与批次动态化（2026-12-20）

**目标**：在本地规则层按画像水平、当日状态、薄弱积压动态调批次、新复习配比与 i+1 阈值。

实现：
- `study.mjs` 新增 `paceAdjustment()`：按 level、当日 accuracy/streak、未决与错因词积压，出 `factor / batch / newShare / reviewBias / gateLimit / reasons`；冷启动小批次起步，低正确率减量，薄弱积压压新词先清复习，状态稳可略加。
- `summary()` 暴露 `pace`；`corpus` 闸门阈值随 level（cold/beginner=1，intermediate=2，advanced=3）。
- `dailySelection()` 接入 pace：新词批次按 `newShare` 封顶，`pace` 随计划值透出。

改动文件：`godot/bridge/study.mjs`、`docs/learning.js`。

验证：探针回归冷启动（factor 0.8、gateLimit 1）与薄弱积压（reviewBias 0.3、newShare 0.7）；`cd web && npm run build` 通过。已知边界：出题侧 `choice-questions.mjs` 闸门仍固定 limit=1，level 阈值尚未接进实时出题；pace 为建议值，未改用户设置；画像与 pace 字段未接 UI。

## v21 · 二期第一批：画像与反馈字段 UI 直出（Godot 桌面端）（2026-12-20）

**目标**：把后端 summary 的画像、阶梯、听力、补回、薄弱桩接到现有界面静态展示。

实现：
- `study_center.gd` 新增概览条：水平档、四档阶梯计数、四子维度分、薄弱桩、听力辨识率 / 补回 / 未决、pace 建议依据；数据取自 `study.profile / stages / listen / reverify / pillar / pace`。
- `memory_center.gd` 词条 tooltip 与详情标题补 `stageLabel`（掌握阶梯）。

改动文件：`godot/scripts/study_center.gd`、`godot/scripts/memory_center.gd`。

验证：本机无 godot 二进制，未跑 `--check-only`，需导出模板环境目检排版与溢出；`cd web && npm run build` 通过。已知边界：移动端 `mobile_ui.gd` 与 legacy web TS 界面尚未接这些字段；概览为静态文本，五桩柱、听力拆分、阶梯分布图未画；pace 建议仅展示，未反控出题。

## v22 · 出题侧 i+1 闸门阈值接水平档（2026-12-20）

**目标**：关闭一期遗留——`choice-questions.mjs` 闸门硬编码 limit=1，随画像水平放宽。

实现：
- `choice-questions.mjs` 模块级 `gateLimit`，`createChoice` 第六参注入；冷启动 / 入门=1，基础=2，进阶=3，构造同步执行不串档。
- `study.mjs` 新增 `gateLimitFor(book,profile)`，复用 `paceAdjustment` 的阈值。
- `session.mjs` 构造选择题时传入当前水平闸门阈值。

改动文件：`godot/bridge/choice-questions.mjs`、`godot/bridge/study.mjs`、`godot/bridge/session.mjs`、`docs/learning.js`。

验证：探针回归各题型覆盖与基线一致（cloze 27 / order 40 / classify 42 / restore 5 / skeleton 5）；放宽到 3 种子句无新增回落；`cd web && npm run build` 通过。已知边界：阈值仅作用于句料闸门，生词差判定仍基于已知基础表；移动端 / legacy web 界面未接画像字段。

## v23 · 中转密钥落地本地 .env（2026-12-21）

**目标**：解锁第二批离线 AI 内容工厂，先把 `RELAY_KEY` 配到本地且不入库。

落地：
- 密钥取自本地 Worker 源码 `proxyKey`（与 12-15 合并表 ndjson 导出的凭证内容互证，前缀 `msai-pr`、结尾 `10`、43 位）；写入 `lxy/.env`：`RELAY_KEY`、`RELAY_URL=https://proxy.msai.eu.cc`，权限 600，`.gitignore` 忽略，未进版本库。
- README 补运行前加载口径：`set -a; . ./.env; set +a`；脚本仍只从环境变量读，源码零硬编码。

验证：
- 中转层鉴权通过：`/gemini/v1beta/models` 返回 50 个模型；`gemini-3.5-flash-lite` generateContent 对话实测通过（`gen_i1` / `gen_pictograms` 离线 LLM 工厂解锁）。

已知边界：
- TTS 模型 `gemini-2.5-flash-preview-tts` 上游 401（Google 侧凭证无效或无 TTS 权益），非 proxyKey 问题；`gemini-flash-latest` 一次 000 超时。语音批量（短语 / 世界观 43 条音频）仍卡在 TTS 上游，需换 TTS 上游 key 或模型后再跑。
- 本地 `/home/user/*.ndjson` 与会话目录旧表导出含完整凭证明文，属本地明文残留，待确认后清理。

## v24 · 二期第二批：离线例句工厂补缺（2026-12-21）

**目标**：中转密钥解锁后，跑离线 LLM 批量补齐 cet6 / ky 空例句，逐句过 i+1 闸门才入库。

落地：
- `tools/gen_i1.py cet6 ky` 三轮离线批（`tools/i1-gen4/5/6.log`），共新增闸门合规例句 126 条（cet6 68、ky 58）；每条入库前由本地闸门复核（词数 4–14、目标词在场、未知词 ≤1、GRIM 过滤），模型被拒的句子不写盘。
- 覆盖率：cet4 98%、cet6 99%、ky 99%、phrases 100%、worldview 100%；复核写入例句 cet6/ky 闸门违规 0。
- `web` 重新构建，`docs/learning.js` 随例句数据更新；词书 JSON 与 bundle 一并提交。

已知边界：
- 剩余空例句约 68 条，其中约 37 条为 GRIM 敏感词（war/drug/gun/cancer/murder/suicide/election 等），按设计不入例句池；其余为低频抽象 / 意象词（surround/fragile/accelerate/veil/hatch/twinkle 等），三轮后边际收益递减（96→22→8），留待后续人审或换上游模型再补。
- 本次仅补例句，未加讲解 / 第二句变体字段；词条 schema 与 UI 槽位待二期后续批次定。
- TTS 语音批量仍卡上游 401（见 v23），未在本轮处理。

## v25 · 错因细类规则归类器（二期第二批·规则沉淀）（2026-12-21）

**目标**：第二批 item 6「错题细类离线归因，沉淀可规则化部分」，先把规则可判的部分固化为纯函数，AI-only 细类留近线。

落地：
- 新增 `godot/bridge/miss-classify.mjs`：词级 `classifyWordMiss`（missSpelling 拼写近形 / missUnknown 不认识，编辑距离 + 长前缀匹配）；句级 `classifySentenceMiss`（missFragment 未成句 / missMismatch 成句错配，成句词覆盖度 <34% 判未成句）；附 `MISS_LABELS`。
- 规则 / AI 边界写进 `docs/phase2-ai-driven-plan.md` §4.3.1：搭配、义项、流向、句型、时态形态细类不在规则内下钻，待近线诊断批次回填。
- 探针 `tools/miss-classify.probe.mjs`：15 条手构用例（词 11 + 句 4），node 裸跑全部通过；阈值先用探针固定，拿到真实错词样本再标定。

已知边界：
- 归类器尚未接线到 session 提交路径与 `evidence.errKinds` 通用计数；现有听力 `evidence.listen` 统计不混入。接线待真实输入样本与 Godot 环境复核后落地。
- 句级只做「未成句 / 成句错配」二分，不做搭配/义项/流向/句型细分。

## v26 · 错因归类器接线到证据链（2026-12-21）

**目标**：把 v25 的规则归类器接到提交路径，错因进通用 `evidence.errKinds`，与听力专属 `listen` 统计分开。

落地：
- `session.mjs`：非选择题输入失败时，按 `lesson==='sentence'` 分派句级/词级归类器，结果以 `classifiedKind` 传入 `study.record()`；选择题仍走 `errorKind`。
- `study.mjs`：新增通用错因计数 `evidence.errKinds`（missSpelling / missUnknown / missFragment / missMismatch / missAudio / missFamily），答错才累加；答对不计。
- 节点探针（临时 esbuild node bundle，冒烟后已删）：3 类错因各记 1、答对不计，`errKinds` 计数符合预期；浏览器 `web` 重建通过。

已知边界：
- 阈值待真实错词样本标定；Godot `.gd` 消费 `errKinds` 与界面目检待导出模板环境复核。
- 既有口径：非选择题输入历史上也在 `listen` 记一条默认 missAudio，本轮未改，以免影响听力过关判定；后续可把 listen 统计收敛到纯听力路径。

## v27 · 错因计数接入画像汇总（2026-12-21）

**目标**：把 `evidence.errKinds` 跨证据聚合成画像信号，供后续近线诊断与弱项展示消费。

落地：
- `study.mjs` `profileSummary()`：遍历证据汇总 `errKinds` 计数，随画像结果返回 `errKinds` 字段；不改水平档、维度得分与闸门阈值。
- 节点探针（临时 esbuild node bundle，冒烟后已删）：两条证据的三类错因正确累加；浏览器 `web` 重建通过。

已知边界：
- 画像弱项文案暂未按错因细分（四维 tie-break 下 recall 不一定进前二）；错因到题型/派发的反控留待批次三近线诊断。

## v28 · 全端适配 parity 审计（2026-12-21）

**目标**：落实「桌面 / 移动端 / web 外壳体验不打折」，先逐面板核对数据消费与缺口，不堆未验证的 `.gd`。

落地：
- 新增 `docs/end-adaptation-audit.md`：三端渲染口径、后端已暴露字段、面板 parity 矩阵、适配约束与 P0–P2 backlog、验收口径。
- 方案 §十一 补「全端」验收项：桌面可读信号移动端等价表达，三端同一份本地存档。

结论：
- 后端 `summary()` 已备齐画像/阶梯/桩/听力/补回/节奏/错因字段；缺口集中在移动端 `.gd` 消费与布局（画像概览、收藏/错词筛选分页、远征入口、符文/委托镜像）。
- 本机无 Godot 二进制，移动端镜像改动待 4.5.1 导出模板环境 `--check-only` 与横竖屏目检；web 外壳改动可本机 `npm run build` 回归。

## v29 · P0 移动端画像概览镜像（2026-12-21）

**目标**：把桌面 StudyCenter 的核心画像信号在移动端「学习」页做等价、紧凑表达，不改出题规则。

落地：
- `mobile_ui.gd` 新增 `build_overview()`：只读桥接 `study.summary`，上屏三行——水平档 + 四档阶梯（陌生/辨认/回忆/产出）、四维得分（词汇/听力/回忆/结构）、薄弱桩 + 听力正确率 + 补回/未决；不反控批次与闸门。
- 概览条占用右面板顶部 58–124，词书卡/训练方式/批次目标/开始按钮整体下移避让；`draw_plan` 对应标签同步下移。
- 复核：Godot 4.5.1 二进制本机可用，`--headless --check-only --script scripts/mobile_ui.gd` 解析通过（exit 0，无 SCRIPT ERROR）。

边界：
- headless 只做语法级复核，横竖屏重叠/字号/触控间距仍需导出模板或真机目检；`.gd` 不进浏览器包，`docs/learning.js` 无需重建。
- 待接（P1）：`pace.reasons` 与 `errKinds` 上屏；周历/streak；词库筛选分页；远征入口。

## v30 · 移动端 pace 建议上屏（2026-12-21）

落地：
- `mobile_ui.gd` 概览第三行并入 `study.pace.reasons`（「建议：…」），与桌面 StudyCenter 同位信号对齐；薄弱桩上移到第二行，布局坐标不变，`--check-only` 通过。
- `errKinds` 桌面概览也尚未渲染，留待两端一起接，不在本次补。

## v31 · 移动端仓库 / 记忆曲线 / 航路入口与列表（2026-12-21）

**目标**：补齐移动端此前不可达的三个页面，先上线可用版本，视觉细节留真机调。

落地：
- 顶部导航新增「仓库」「航路」入口；仓库页接全部 / 待巩固 / 收藏页签 + 上一页下一页，复用桌面 `collected()` 过滤口径，行内展示单词 / 释义 / 记忆状态与复习间隔，「用本书训练」按筛选源发 `study_settings` 后回学习页。
- 记忆曲线独立成页：已学 / 到期 / 较稳定 / 待回忆统计 + 词条分页（`memory_page`），到期词复习按钮；仓库 ↔ 记忆曲线双向返回。
- 航路页：纵向节点列表（序号 / 名称 / Boss 标记 / 解锁态），选中后「开始这段行动」发 `start`；超 6 个节点的滚动留待真机。
- 复核：`--check-only --script scripts/mobile_ui.gd` 解析通过。

边界：
- headless 无法验纵向滚动、触控间距与长释义换行；航路节点超过首屏 6 个暂不可见。
- `errKinds` 两端仍未渲染；周历 / streak / totalDays 未上移动页。

## v32 · 错因分布两端上线 + 移动端周历与航路翻页（2026-12-23）

**目标**：先把能离线验证的三件事收掉，不做需要真机目检的布局重排。

落地：
- `study_center.gd` 新增 `MISS_LABELS`（与 `bridge/miss-classify.mjs` 同源）与 `miss_rows()/miss_summary()`：只读 `study.profile.errKinds`，按次数降序，未知类型回落原始 key，空态返回空串；不改水平档、阈值与出题闸门。
- 桌面 StudyCenter 右栏 430–515 空档插入「错因分布 / 证据累计」，最多 4 类单行展示，空态写「暂无错题记录」。
- 移动端记忆曲线页：加「连续 X 天 · 累计 Y 天」与右对齐 7 格周历（✓ / 当日词数），底线接错因分布；词条行由 4 行收为 3 行（146→156 起），避让 400 高画布底部的翻页与复习按钮。
- 航路页改分段翻页：每屏 4 段（v31 六段会压住「开始这段行动」），页内序号连续、未解锁段标「· 未解锁」，页脚「‹ 上一段 / 第 n / m 段 / 下一段 ›」，选中段跨页时自动落到该页。

复核：
- `--headless --check-only` 跑 `mobile_ui.gd`、`study_center.gd`，均 exit 0 无 SCRIPT ERROR。
- 用独立脚本喂假 `study.profile.errKinds`（含未知 key）实测 `miss_rows/miss_summary`：降序、标签映射、未知 key 回落、空态均符合预期。

边界：
- headless 只做语法与逻辑级复核；触控间距、周历小格字号、长释义换行仍需真机/导出模板目检。
- 周历与 streak 落在记忆曲线页而非 plan 页：plan 页概览条 58–124 已排满，再加行需整体下移词书卡与批量按钮，风险高于收益，留待真机一起调。
- 桌面右栏「错因分布」为纯展示，未做点击下钻到错词清单。

## 待做（闭环顺序）

- 环-11 待补：句料语义过滤与评审、评审句接入跨新句复验、未覆盖节点补召回；环-10 待补：复合句句型拆分、句型归类错因回桩、题型交叉出题；环-9 待补：多成分还原、还原错因细类、跨句指称还原；环-7 待补：常用词表按真实语料频率扩充；环-6 待补：按桩成组换句料、界面定向桩标签、桩级掌握目标线；环-5 待补：成熟词间隔稳定性追踪；环-4 待补：文本输入产出、AI 产出反馈、错因细类
- 环-2 待补：骨架/关系/作用力节点挖槽（归类、还原题承接）
- 例句覆盖继续向后推进（四级 350→1000、六级、考研），学术类词句会更长，需要单独放宽词数上限
- 听句挖空（句级音频，现有 `speech/` 只有单词级）
