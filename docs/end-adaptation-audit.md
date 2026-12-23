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
