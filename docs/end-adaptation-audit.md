# 全端适配 parity 审计（2026-12-21）

> 目标：应用在桌面、移动端（手机浏览器 / 安卓·iOS 导出）、web 外壳三端体验不打折。后端数据已在桥接层汇总，本文件只核对各端「是否消费」，并列出镜像 backlog。

## 一、端与渲染口径

- **桌面端**：Godot 4.5.1 / 桌面浏览器，1920×1080，`stretch/mode=canvas_items`，scale 1.5；页面由 `delta_ui.gd` 的各 `*Center.build/draw` 渲染。
- **移动端**：`mobile_ui.gd` 按 `phone_window()`（窄窗 / 粗指针 / android / ios / `--mobile-qa`）切换；横屏布局，竖屏暂停并提示横置。`rebuild()` 在 `mobile_ui.enabled` 时直接走 `mobile_ui.build`，**桌面页面构建器被整体跳过**。
- **web 外壳**：`docs/index.html` + `web/layout.mjs`；viewport `width=device-width,viewport-fit=cover`，`main` 套 `env(safe-area-inset-*)`，canvas `touch-action:none`，ResizeObserver + `stageMetrics` 算画布尺寸；竖屏粗指针显示「请横置手机」。

## 二、后端已暴露字段（桥接 `study.summary()`，三端同源）

| 字段 | 内容 | 来源方法 |
|---|---|---|
| `profile` | 水平档 `levelLabel`、四维 `dims`、`weakDims`、`weakness`、`errKinds` | `profileSummary()` |
| `stages` | 四档阶梯 `counts` / `byStage` | `stageBreakdown()` |
| `pillar` / `focusPillars` | 五桩 seen/weak/err、薄弱桩 | `pillarStats()` / `focusPillars()` |
| `listen` | 听力正确率、反应时、miss 三类 | `listenStats()` |
| `reverify` | 补回次数、未决数 | `reverifyStats()` |
| `pace` | 批次 / 新复习配比 / 闸门阈值 / `reasons` | `paceAdjustment()` |
| `today` | 当日 count/goal/streak/week/reviewCount/accuracy | `dayStatus()` |
| `corpus` | i+1 语料闸门总量/在闸内/未知 | `corpusGate()` |

后端无需再扩字段；缺口集中在移动端 `.gd` 消费与布局。

## 三、面板 parity 矩阵

| 面板 / 信息 | 桌面 | 移动 | web 外壳 | 数据来源 | 缺口与优先级 |
|---|---:|---:|---:|---|---|
| 画像概览：水平档 | ✅ StudyCenter | ✅ plan 页概览条 | — | `study.profile.levelLabel` | P0 已镜像（v29） |
| 画像概览：四档阶梯 | ✅ | ✅ | — | `study.stages.counts` | P0 已镜像（v29） |
| 画像概览：四子维度分 | ✅ | ✅ | — | `study.profile.dims` | P0 已镜像（v29） |
| 画像概览：薄弱桩 | ✅ | ✅ | — | `study.pillar` | P0 已镜像（v29） |
| 画像概览：听力辨识% / 补回 / 未决 | ✅ | ✅ | — | `study.listen`、`study.reverify` | P0 已镜像（v29） |
| 画像概览：节奏建议 | ✅ | ✅ 概览条第三行 | — | `study.pace.reasons` | P1 已镜像（v30） |
| 错因计数 errKinds | ✅ 右栏错因分布 | ✅ 记忆曲线页底线 | — | `study.profile.errKinds` | P1 已两端接（v32） |
| 今日目标 / 连续天数 | ✅ StudyCenter 右栏 | ⚠️ plan 页仅 count/goal 条；周历/streak/totalDays 在记忆曲线页 | — | `study.today` | P1 已补（v32，未落在 plan 页以避让概览条） |
| 收藏 / 错词 / 全部筛选 + 分页 | ✅ collection | ✅ 仓库页签 + 分页；记忆曲线分页 | — | `collectionSnapshot` / `memorySummary` | P1 已镜像（v31） |
| 远征路线关卡选择 | ✅ map | ✅ 航路导航 + 纵向节点列表 + 开始行动 | — | `profile.stages` | P1 已镜像（v31） |
| 符文改装 / 委托领取 | ✅ arsenal | ⚠️ progression 仅补给 | — | `profile.runes`、`profile.commissions` | **P2** 移动端缺 |
| 干员 / 队员搭配 | ✅ spirits | ✅ draw_operators | — | `profile.avatars/spirits` | 已镜像 |
| 补给商店 | ✅ supplies | ✅ build_growth | — | `profile.recruitment.supplies` | 已镜像 |
| 战斗 / 答题 / 结算 | ✅ battle/result | ✅ draw_battle/draw result | — | `state/choice/lastAnswer` | 已镜像 |
| 声音 / 动效 / 低压 | ✅ voices | ✅ build 设置行 | — | `study.settings` | 已镜像 |
| 短文关 | ✅ passage | ⚠️ 占位「桌面版功能」 | — | `passage` | **P2** 移动端占位 |
| web 外壳：加载 / 备份 / 全屏 / AI 配置 | — | — | ✅ | `WordGame.backup` 等 | 已具备；窄屏顶栏按钮待压测 |

## 四、适配约束与验证边界

- 工程视口 1920×1080；移动端画布由 `mobile_ui.canvas`（横屏 720×400 起 / 竖屏 360×640 起）按窗口换算。
- 本机无 Godot 可执行文件，`.gd` 无法跑 `--check-only`；移动端镜像改动需在 4.5.1 导出模板环境做语法检查 + 横竖屏目检。
- web 外壳改动可在本机 `npm run build`（esbuild）回归；`.gd` 改动不进 `learning.js`。

## 五、建议实施顺序

1. ~~**P0 画像概览移动镜像**~~（v29 已完成）：`mobile_ui.gd` `build_overview()` 在 plan 页顶部出三行紧凑信息；`--check-only` 通过，横竖屏/真机目检待导出环境。
2. ~~**P1 弱项与节奏信号上屏**~~：`pace.reasons` 上屏（v30）；`errKinds` 两端接（v32：桌面右栏错因分布、移动端记忆曲线页底线）；周历 / streak / totalDays 落在移动端记忆曲线页，不改 plan 页概览条坐标。
3. ~~**P1 词汇库筛选与分页**~~（v31 已完成）：仓库页全部/待巩固/收藏页签 + 分页，记忆曲线独立分页；复用桌面 `collected()` 口径。
4. ~~**P1 远征路线入口**~~（v31 入口 + v32 分段翻页）：每屏 4 段，避免 v31 六段压住「开始这段行动」；真机触控间距仍待目检。
5. **P2 符文 / 委托、短文关移动镜像**：随批次三近线诊断一并补。
6. **web 外壳压测**：窄屏（≤360px）顶栏三按钮是否换行/溢出；必要时压缩字号或收拢为菜单。

## 六、验收口径

- 任一桌面可读到的学习信号，移动端在对应页面有等价表达，不依赖横屏以外的旋转或缩放。
- 移动端不新增运行时模型调用；展示数据全部来自桥接 `summary()`，规则路径可独立跑。
- 三端存档同一份本地 JSON，不出现移动端看不到的学习记录或打卡状态。

## 七、真机自检记录（2026-12-24 · iPhone 竖屏 · 线上 v32 包）

> 证据：真机竖屏截图（1125×2436），线上 `xianfanhuang.github.io`；包与本地 HEAD `83b8394` 一致（pck 12-23 17:44 重导出）。

| 编号 | 级别 | 现象 | 根因 / 落点 | 处置 |
|---|---|---|---|---|
| D1 | P1 根因 | 竖屏下横屏 mobile 的计划页被塞进一条 16:9 窄横带，上下大片黑边；本应只出「请横置手机」暂停页 | `layout.mjs` `stageMetrics` 竖屏把画布压成横带（宽>高）；`mobile_ui.gd` `sync()` 用被换算后的窗口宽高判 `portrait = sz.x<sz.y*1.2`，竖屏信号被抹掉，判成横屏 | **已修（待真机复验）**：`shell.html` `resize()` 写 `window.WordToyPortrait = innerWidth<innerHeight`；`mobile_ui.gd` web 下优先读该标志定 portrait，非 web 回退窗口宽高；`--check-only` 通过，web 包已重导出 |
| D2 | P1 布局 | 计划页答题模式 13 个标签单行溢出，4 字截断重叠（选词义/选单词/判流向/归框架…） | `mobile_ui.gd` `build_plan()` 标签一排 `mw=(area-32)/13`；横屏 720 宽下 `plan_area` 宽 437，标签宽约 31px，放不下 4 字 | 待真机横屏目检后折两行/网格；纵向需联动下移批次与开始按钮，无头不验布局 |
| D3 | P2 待验 | web 顶栏提示语 + AI讲解/导出进度/全屏三按钮，≤360px 是否换行/溢出未压测 | `docs/index.html` header flex 横排 | 窄屏收拢为菜单或压字号，待窄屏目检 |

- 边界：本机 Godot 4.5.1 二进制可 `--headless --check-only`；web 外壳可 `npm run build` 回归；触控间距、字号、换行仍需真机/导出模板目检。

## 八、移动端体验全检（2026-12-26 · 真实浏览器按真机视口取证 · v34）

> 手段：`tools/ux_probe.py` 起本地静态服务（带 COOP/COEP），用 chromium + playwright 按真机视口加载 `docs/` 线上同一产物（wasm 真实渲染，非无头空跑），逐页截图并读回 canvas/header 几何。视口：844×390、720×360 横屏手机，390×844、360×740 竖屏手机，1280×800 桌面回归。
> 结论：**v33 的 D1 修复实际未生效**，并由此暴露出比 D1 更严重的一类问题（移动端判定整体失效 + 三处内容被引擎丢弃）。

| 编号 | 级别 | 现象（取证） | 根因 | 处置 |
|---|---|---|---|---|
| D4 | P0 | 横屏手机（844×390）直接渲染**桌面版**首页：1280 宽桌面布局塞进手机横屏，文字极小、按钮不可点 | `phone_window()` 的 JS 判定静默失效；尺寸启发式 `sz.y<600 and sz.x<1100` 又被 1.5 倍缩放后的 backing（1266×532）判否 | 判定改三层：竖屏按宽高比 → 横屏按 `sz.y<620 and sz.x<1700`（移动端 backing 高恒 ≤720，桌面恒 ≥675）→ 最后才问 JS。`_js_flag` 的 `str(eval(...))=="true"` 换成按 Variant 类型判定并带显式回退值 |
| D1 复验 | P1 | 竖屏（390×844）画布 390×219.4，暂停页被压在屏幕中段一条窄带里，上下大片纯黑 | v33 只让 Godot 知道"竖屏"，但 `stageMetrics` 仍把竖屏视口压成 16:9 横带，引擎只能在这条带里排版 | `stageMetrics` 竖屏改按原生视口比例出画布并放宽纵向像素上限；实测 390×810.6 / backing 585×1216，暂停页铺满全屏，并补一行「或点右上角全屏，会自动转为横屏」 |
| D2 | P1 | 计划页 13 个答题模式单排：4 字标签全部截断，末位「改错」直接出画布 | `mw=(area-32)/13` 且 13 格加 12 个间距后总宽超出面板 64px | 折 7+6 两行并按 7 格等分；4 字标签降 11px；实测 720/952 两种逻辑宽下 13 个标签完整不重叠 |
| D5 | P0 | 学习页画像概览条、词汇仓库列表、记忆曲线（统计/周历/词条/错因）、航路页标题与页码**全部不显示**；词汇仓库页被"复习排期"标题与记忆词条覆盖 | `build_*` 在 `_process → rebuild` 阶段调用 `h.panel/h.text_at/h.draw_rect`，而 `_draw()` 之外绘制会被引擎丢弃（控制台 `Drawing is only allowed inside this node's _draw()`）；`draw()` 里 `"memory","collection"` 分支又叠了一层记忆排期 | 三处改为 build 阶段只备几何/文案，由 `draw_overview / draw_collection / draw_memory / draw_map` 在 `_draw()` 内上屏；删除 `draw()` 里重复的混合分支。复验后控制台绘制错误清零，四个页面内容全部正常 |
| D6 | P2 | 词汇仓库页「记忆曲线」按钮被「收藏」页签压住 | 按钮 86..116 与页签 104..138 纵向重叠 | 标题/按钮/页签/列表行按 `draw_string` 基线语义重排（76/112/152 起），末行止于 346，不压底栏 |
| D3 | P2 | 360px 窄屏顶栏提示语换行，header 高 42px | `header span{flex:1}` 可收缩换行，且与画布内「请横置手机」重复 | `span` 改 ellipsis 单行，≤430px 隐藏重复提示并压字号；实测 header 42→33px，`scrollWidth` 无溢出 |

- 复核项：桌面 1280×800 判定 `mobile=false`、canvas 1280×720 / backing 1920×1080 与改动前一致，桌面无回归。
- 复核项：`--headless --check-only --script scripts/mobile_ui.gd` 通过；`index.js`/`index.wasm`/`index.audio.worklet.js` md5 与旧版一致，模板产物未变。
- 复跑取证：`python3 tools/ux_probe.py /tmp/ux out`（依赖 chromium + playwright，非构建依赖）。
- 剩余：短文关（`passage`）移动端仍是占位文案，属功能缺口；结果页与技能条在学习关下的隐藏策略沿用既有设计，本轮未改。

## 九、功能全检：数据链路与可答性（2026-12-26 · 断言矩阵 71 条 · v34）

> 手段：`tools/func_probe.py` 起本地静态服务（COOP/COEP + no-store），系统 chromium + playwright 加载 `docs/` 线上同一产物，经 `window.WordGame.command(JSON)` 顺序驱动 71 条断言，覆盖存档资料面、计划闸门、选择题链路、整局打通与结算、复盘打卡、词汇仓库、记忆曲线、航路、干员、成长、补给、短文关、AI 通道、控制台错误、native node 桥。
> 视口层已由第八节覆盖，本节只查"功能是否真的可达、可答、可结算"。
> 结果：**71/71 通过**（改动前 71/71，修复后复跑 71/71）。

| 编号 | 级别 | 现象 | 根因 | 处置 |
|---|---|---|---|---|
| F1 | P0 | 移动端听力关（harbor-1/2/3）完全无法作答 | `stopped = paused \|\| (lesson=='listening' && (!heard \|\| playing))`，`heard` 只由音频播完置位；而桌面战斗 UI（含 `ReadAudio`）在移动端整体不构建，移动拼写分支此前只有输入框与「提交单词」 | `mobile_ui.build_battle` 拼写分支新增听力关按钮（`MobileListen`，顶部 `Rect2(200,7,130,36)`，accent，仅播放中 disabled，暂停态允许听）；新增 `play_listening()`：真实音频优先、缺失退化为 TTS；两路都挂时长定时兜底，静音/蓝牙断开/系统挂起时补发 `heard`，避免关卡永久卡死；`delta_ui` 补 `battle_audio.reading_completed → heard` 连接 |
| F2 | P0 | 真人音频条目与资产不一致，抽中即"找不到本关音频" | `human-voice-data.json` 的 `resource` 条目指向 `/audio/human-v1/resource.ogg`，该文件在 `legacy_media` 下不存在；harbor 关词池只取有人工音频的词 | 删除 `resource` 条目（6→5），数据与资产一致；重建后 `docs/learning.js` 内 `resource.ogg` 0 处；harbor-1 实测抽到 `climate`，`audio:/audio/human-v1/climate.ogg`（真实存在） |
| F3 | P1 | 抽象词的 `listen_gloss` 分支缺「重听发音」 | 重听按钮条件只列 `listen_meaning` / `listen_picture` | 补 `listen_gloss` |
| F4 | P1 | native / node 桥无法启动，`--qa`/`--mobile-qa`/`--study-qa` 与桌面版全挂 | `game_bridge.gd` 启动 node 时未带 `--import ./bridge/loader.mjs`，而源码用裸 JSON 导入，node 22 要求 import attribute | 4 处裸导入统一加 `with { type: 'json' }`；实测 `node server.mjs` + Bearer POST `state` 返回完整快照；esbuild 对语法零影响，`learning.js` md5 未变 |

- 移动端 UI 侧实证（截图取证，非断言）：`harbor-1` 可经航路第 2 段选中并进关，页面为「听音后拼写」+ 顶部「▶ 听发音」+ 输入框 + 「提交单词」+ 右上「继续」；`stages[]` 中 `harbor-1` 解锁态与 `start` 行为一致（`start harbor-1` → `stage=听见海风 / listening`）。
- 测试侧已确认的坑（写入脚本注释，防重复踩）：`tick` 参数名是 `delta`；`today` 计数字段是 `count`；`backup()` 返回字符串；`WordGame.command` 直调不驱动 Godot UI，外部 API 改动不会刷新 `h.data`，需 reload 或由 UI 自身发一次 request 才能看到新解锁态。
- 未决观察项（非本轮引入，如实留档，待真机人工验）：headless 下战斗页顶栏按钮的 callback 可确认被执行（临时探针打出 `PROBE_PAUSE_CLICK paused=true`），但 `pause:false` 后 `paused` 仍为 `true`；航路页、启动页、计划页按钮在同一环境点击正常。判定与无头环境失焦/焦点事件缺失相关，真机需人工确认一次「继续」是否恢复。

## 十、移动端软键盘（2026-12-26 · 移动端拼写关无法输入）

> 症状（用户真机反馈）：移动端进了拼写关，点输入框**调不起系统键盘**，等于打不了字。
> 原因：Godot 把 `LineEdit` 画在 canvas 上，移动端浏览器不会为 canvas 上的节点唤起输入法；本仓此前也没有任何承接输入法的 DOM 载体。

| 编号 | 级别 | 现象 | 根因 | 处置 |
|---|---|---|---|---|
| K1 | P0 | 移动端拼写关/听力关无法输入英文 | canvas 渲染的 `LineEdit` 不触发系统键盘；`shell.html` 里只有 AI 配置用的三个 DOM input | 外壳新增隐藏 `#kbd`（`opacity:0` + 1px + `font-size:16px` 防 iOS 缩放），`input` 事件写 `window.__lxyKbd`（含 `seq` 递增），Enter 写 `enter`；Godot 侧 `resume_word_input` 唤起、`_process` 每帧按 `seq` 回写 `field.text`、`enter` 触发 `submit`；换题时清空隐藏 input，避免残留上一题字母 |
| K2 | P1 | iOS 只在用户手势栈内允许 `focus()`，程序化唤起会失效 | — | `pointerdown` 捕获阶段兜底：输入态下点到输入框区域（Godot 把归一化矩形发布到 `window.__lxyField`）时补一次 `focus`，仍在手势栈内 |
| K3 | P1 | 键盘弹出遮挡下半屏 | layout viewport 不变 | 键盘激活时按 `visualViewport.height` 收 `main` 高度，`ResizeObserver` 触发重算，画布等比缩小、输入区保持可见 |
| K4 | P1 | 点「继续」恢复后立刻又被暂停，抢不到输入态 | `_focus_lost` 无条件发 `pause:true`；无头/部分内置浏览器反复派发 `focus_exited`，形成"继续→立刻暂停"循环 | `_focus_lost` 加 `_win_focus` 边沿守卫，只承认"有焦点→失焦"那一次；`_focus_gained` 复位 |

- 自动验（真浏览器 + 移动视口 844×390，走 UI 点击而非 API）：进拼写关 → 点「继续」→ `paused=false` → `document.activeElement` 为 `#kbd` → `keyboard.type(word)` → `kbd.value` 同步 → 回车 → `hits=1 / correct=true`。
- 未决观察项：控制台仍有 `Condition "!is_inside_tree()" is true`（`can_process`），出现在 rebuild 移除旧节点之后，本轮新增代码已全部加 `is_inside_tree()` 守卫、且不影响提交与结算，判定为既有路径遗留，待单独收口。
- 真机仍需人工确认：iOS 横屏下键盘弹出后的可视区收缩手感、以及 `enterkeyhint=go` 是否直接提交。
