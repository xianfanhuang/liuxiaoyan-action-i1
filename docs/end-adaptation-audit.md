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
| 画像概览：水平档 | ✅ StudyCenter | ❌ | — | `study.profile.levelLabel` | **P0** 移动端缺 |
| 画像概览：四档阶梯 | ✅ | ❌ | — | `study.stages.counts` | **P0** 移动端缺 |
| 画像概览：四子维度分 | ✅ | ❌ | — | `study.profile.dims` | **P0** 移动端缺 |
| 画像概览：薄弱桩 | ✅ | ❌ | — | `study.pillar` | **P0** 移动端缺 |
| 画像概览：听力辨识% / 补回 / 未决 | ✅ | ❌ | — | `study.listen`、`study.reverify` | **P0** 移动端缺 |
| 画像概览：节奏建议 | ✅ | ❌ | — | `study.pace.reasons` | **P1** 移动端缺 |
| 错因计数 errKinds | ✅ 数据已出 | ❌ | — | `study.profile.errKinds` | **P1** 移动端展示待接 |
| 今日目标 / 连续天数 | ✅ StudyCenter 右栏 | ⚠️ plan 页仅 count/goal 条 | — | `study.today` | **P1** 周历、streak、totalDays 移动缺 |
| 收藏 / 错词 / 全部筛选 + 分页 | ✅ collection | ⚠️ memory 仅前 3–6 行 | — | `collectionSnapshot` / `selection` | **P1** 筛选页签与分页移动缺 |
| 远征路线关卡选择 | ✅ map | ❌ 无入口 | — | `profile.stages` | **P1** 移动端缺入口 |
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

1. **P0 画像概览移动镜像**：在 `mobile_ui.gd` 的 plan 页或独立概览区，按 `study.profile / stages / pillar / listen / reverify` 出一行紧凑信息（水平档、四档计数、四维分、薄弱桩、听力%、补回）；沿用现有 `label/button/text_at/bar` 与 canvas 相对坐标，不新增依赖。
2. **P1 弱项与节奏信号上屏**：`pace.reasons` 与 `errKinds` 拼进概览副行；周历 / streak 补到 plan 页底部。
3. **P1 词汇库筛选与分页**：memory/collection 页接全部 / 待巩固 / 收藏页签与上一页下一页，复用桌面 `collected()` 口径。
4. **P1 远征路线入口**：plan 页补「继续远征」入口到 map。
5. **P2 符文 / 委托、短文关移动镜像**：随批次三近线诊断一并补。
6. **web 外壳压测**：窄屏（≤360px）顶栏三按钮是否换行/溢出；必要时压缩字号或收拢为菜单。

## 六、验收口径

- 任一桌面可读到的学习信号，移动端在对应页面有等价表达，不依赖横屏以外的旋转或缩放。
- 移动端不新增运行时模型调用；展示数据全部来自桥接 `summary()`，规则路径可独立跑。
- 三端存档同一份本地 JSON，不出现移动端看不到的学习记录或打卡状态。
