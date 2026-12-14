# 刘晓艳行动 · i+1 版

**Comprehensible Input Edition｜可理解输入版**

把背单词变成一场“刚好难一点点”的行动。

**状态：i+1 版持续迭代中**　|　当前线上版本 v8（释义精简 + 听音辨义三级路径 + 中文点开才显示 + 严格 i+1 例句 + 低压模式）

> **本仓库是 [captain](https://github.com/xianfanhuang) 的 fork，定位是 i+1 版。** 上游是 [sqwu/liuxiaoyan-action](https://github.com/sqwu/liuxiaoyan-action)，游戏由 **Git源宝团队** 制作并完整开源——玩法、美术、词库、语音、Godot 工程都是他们的成果，这里只是站在他们的肩膀上重排学习体验。**感谢原作者把这样一款作品完整交出来**，也感谢他们把构建与导出流程写得足够清楚，让后续改动有据可依。上游原始说明保留在 [README.original.md](README.original.md)，版权与许可文件一字未改。

刘晓艳行动是一款把英语单词学习融入闯关战斗的游戏，由 Git源宝团队制作。选择四级、六级或考研词书，通过拼写和四选一练习完成训练，在战斗中积累经验、获得哈弗币，并按学习计划持续复习。

这个公开仓库用于分享游戏项目、提供版本下载、记录后续更新，也欢迎大家反馈体验和问题。

**[本 fork 在线试玩（Netlify）](https://liuxiaoyan-action.netlify.app)** · **[镜像（GitHub Pages）](https://xianfanhuang.github.io/liuxiaoyan-action-i1/)** · **[上游在线试玩](https://gityuanbao.github.io/liuxiaoyan-action/)** · **[查看所有版本](https://github.com/gityuanbao/liuxiaoyan-action/releases)** · **[反馈问题](https://github.com/gityuanbao/liuxiaoyan-action/issues)**

## 为什么叫 i+1

`i` 是你现在的水平，`+1` 是“只比现在多一个未知点”。输入要能被理解，难度只加一档，输出要排在输入之后——这三条判断，决定了这个 fork 改哪里、不改哪里。术语取自 Krashen 的可理解输入（comprehensible input），“understandable input” 是同一意思的另一种说法，这里统一用前者。

原来的训练以输出为主：看中文拼英文、看词选义，学习者常常在信息不足时硬凑答案。这个 fork 把顺序倒过来——先让输入干净、可读，再要求产出。

| i+1 的环节 | 在项目里落在哪 | 现状 |
| --- | --- | --- |
| 输入可理解 · 释义不堆噪声 | `tools/trim-meanings.mjs` 按词性精简 `meaning` | 14,034 条中 9,479 条被重写，平均 30.7 → 20.2 字 |
| 输入可理解 · 句子不超纲 | `tools/fetch-examples.mjs` 采集 Tatoeba 例句，`tools/gen_i1.py` 按基础词表补位，词外新词 ≤1 | 四级 99%、六级 98%、考研 98% 的词有例句与中文译文 |
| 难度只加一档 · 一批只有一个新点 | 批内去重（同词干、义项重合 ≥2 排除）+ 词根锚点优先 | 一档新词里不再出现 consider / considerable 这类互扰 |
| 输出排在输入之后 | 学习阶段给词义与例句，回忆阶段才遮英文 | 回忆阶段不显示例句，避免把答案递到眼前 |
| 压力可关 | 低压模式：学习任务敌方时钟停走 | 倒计时位显示「低压 · 不计时」，百词挑战照常计时 |
| 听得懂再选 | 听音选义：题目只播音，选项是中文义项 | 复用原有单词发音，无新增音频 |
| 例句严格 i+1 | 每条例句除目标词外只再出现一个生词，超标的句子重新生成或丢弃 | 四级 3,791（99%）、六级 5,297（98%）、考研 4,706（98%）；按三级词表逐条复核 |
| 母语少介入 · 声音直连图像 | 听音辨义：题目只播音，选项是图或一行英英短释义，全册不出现中文 | 四级 3,837 词：2,275 词出图题、1,562 词出英文释义题、中文题目 0；前 500 高频词图覆盖 79%。六级与考研同理：英语释义题 3,393 / 2,728 词，中文题目同样为 0 |
| 中文要自己点开 | 答对后只显示单词，中文释义点「看中文」才出现，先让学生确认自己刚才听懂了什么 | 桌面与手机均如此 |

## 三个版本的迭代

- **v1 · 把输入变干净**：释义精简、批内去重、词根锚点排序。只动 JS 层，不需要重新导出。
- **v2 · 进到画面层**：装上 Godot 4.5.1 与同版本导出模板，新增听音选义与低压模式。
- **v3 · 例句上线**：Tatoeba 语料 + i+1 选句门槛，学习阶段显示“一义一例”。
- **v4 · 图像进题**：新增「听音选图」，听发音选图、零文字选项；词→图映射离线生成并二次复核。
- **v6 · 例句严守 i+1**：例句闸门从「最多两个生词」收到「最多一个」，并以三级词表逐条复核；缺例句的词用模型按基础词表重写，例句覆盖四级从 9% 提到 96%。
- **v7 · 三本词书齐平**：同一套 i+1 闸门推进到六级与考研，两本从 2%/0% 起步。
- **v8 · 例句与图示补到可依赖**：三本词书例句覆盖率 98–99%；听音选图的前 300 词覆盖 86–89%，全册 2,602 张。
- **v5 · 英英释义 + 中文折叠**：抽象词（however、effort 这类拍不出图的）不出中文，改出一行英英短释义（≤5 词，全册 3,837 词齐备），四级听音辨义因此零中文回落；答后中文默认隐藏，点「看中文」才显示。前 500 高频词图示补到 79%。

口径、验证记录与未做项见 [ITERATIONS.md](ITERATIONS.md)。

## 下载与运行

### 方式一：直接在线试玩（推荐）

打开 **[刘晓艳行动网页版](https://liuxiaoyan-action.netlify.app)**，等待页面显示“整备完成”，再点击“开始行动”。首次打开需要加载游戏资源。手机游玩时请横屏使用。

在线试玩无需安装 Python、Godot 或 Node.js，也不用在电脑上启动服务。分享给朋友时，直接发送这个在线试玩链接即可。

### 方式二：下载后在本机运行

适合希望保留一份完整项目、从本机运行网页版的玩家。**本机地址只有在下面的服务启动后才能打开。**

1. 打开 [Releases 下载页](https://github.com/gityuanbao/liuxiaoyan-action/releases)，在 **Assets** 中下载 `liuxiaoyan-action-v51-godot-github.zip`。
2. 完整解压压缩包，打开能同时看到 `README.md` 和 `docs` 文件夹的项目根目录。
3. 安装 Python 3，在这个文件夹中打开终端。Windows 可以在文件资源管理器的地址栏输入 `powershell` 并回车，然后运行：

   ```bash
   python -m http.server 8000 --bind 127.0.0.1 --directory docs
   ```

   Windows 如果提示找不到 `python`，可尝试将命令开头改为 `py`。

4. 等终端出现 `Serving HTTP on 127.0.0.1 port 8000` 后，再点击 **[打开本机游戏](http://127.0.0.1:8000/)**。也可以只复制 `http://127.0.0.1:8000/` 到浏览器地址栏，不要带星号或后面的说明文字。
5. 等待资源加载完成，点击“开始行动”。

运行时请保持终端窗口开启；结束后按 `Ctrl+C` 停止本地服务。请通过上面的本机地址打开游戏，不要直接双击 `docs/index.html`。`127.0.0.1` 和 `localhost` 都指向当前这台电脑，不能作为试玩地址发给其他人；对外分享请使用上方的在线试玩链接。

### 方式三：在 Godot 编辑器中运行

适合希望查看项目、调整玩法或继续开发的朋友。

**环境要求**

- Godot **4.5.1 标准版**。
- Node.js **22.18 或更高版本**，用于运行本机学习与战斗服务。

**操作步骤**

1. 下载并解压项目，或克隆仓库：

   ```bash
   git clone https://github.com/xianfanhuang/liuxiaoyan-action-i1.git
   ```

2. 在 Godot 项目管理器中导入 `godot/project.godot`。
3. 等待首次资源导入结束，按 **F5** 运行。

如果 Node.js 安装在自定义位置，可将环境变量 `WORD_GAME_NODE` 设为 Node 可执行文件的完整路径，然后重新启动 Godot。

## 进度与存档

- **网页版**：进度保存在当前浏览器的本地存储中，并与访问站点及路径关联。
- **备份**：点击网页顶栏的“导出进度”，可下载 JSON 存档备份。当前页面提供导出按钮，不提供导入入口。
- **更换环境**：换浏览器、换设备、改变站点地址或清除站点数据后，原进度不会自动同步。
- **Godot 运行版**：使用独立的本机用户数据目录 `Godot/app_userdata/LiuXiaoyanAction-GitHub`。

建议在清理浏览器数据或切换游玩环境前导出进度，保留备份。

## 项目结构

```text
liuxiaoyan-action/
├── docs/                   # 已导出的网页版、语音、实机截图与第三方许可
├── godot/
│   ├── project.godot       # Godot 项目入口
│   ├── scenes/             # 游戏场景
│   ├── scripts/            # 界面、输入和动效
│   ├── bridge/             # 学习、复习与战斗服务
│   ├── data/books/         # 词库数据
│   ├── assets/             # 美术、字体、音效等素材
│   ├── legacy/             # 项目保留的原有玩法代码
│   └── vendor/             # 随项目提供的第三方依赖
├── web/                    # 浏览器适配与构建脚本
├── tools/                  # 词库与例句的离线处理脚本（释义精简、Tatoeba 采集）
├── COPYRIGHT.md            # 项目制作与版权声明
├── README.original.md      # v51 压缩包自带的原始说明
└── README.md
```

## 修改后重新构建

修改学习规则或浏览器适配后，在 `web/` 目录运行：

```bash
npm ci
npm run build
```

这会更新 `docs/learning.js`。修改场景、Godot 脚本或美术后，还需安装与 **4.5.1** 匹配的导出模板（放到 `~/.local/share/godot/export_templates/4.5.1.stable/`），然后命令行导出：

```bash
# 语法先过一遍（改过哪些就检查哪些）
godot --headless --path godot --check-only --script scripts/study_center.gd

# 按现有 Web 预设导出到临时目录，再拷回 docs/（避免误删 docs/ 下的语音与截图）
mkdir -p /tmp/export
godot --headless --path godot --export-release "Web" /tmp/export/index.html
cp -f /tmp/export/* docs/
```

重新导出后，先用上面的本地 HTTP 服务检查，再提交修改过的源文件与 `docs/`。

词库与例句是离线处理，跑完要重新执行 `npm run build` 才会进 `learning.js`：

```bash
node tools/trim-meanings.mjs                 # 释义精简（幂等）
node tools/fetch-examples.mjs --book cet4 --limit 600   # 例句采集，响应缓存到 .cache/tatoeba/
```

## 常见问题

**下载后为什么找不到安装程序？**

当前 v51 分享的是完整工程和网页版。可以使用“方式一”直接在线试玩、“方式二”从本机运行网页版，或使用“方式三”在 Godot 中运行。后续发布的版本和下载附件统一在 [Releases](https://github.com/gityuanbao/liuxiaoyan-action/releases) 查看。

**为什么 `localhost:8000` 或 `127.0.0.1:8000` 打不开？**

这是本机服务地址，需要先按“方式二”启动服务，并保持终端开启。如果终端没有显示服务已启动，先检查 Python 是否可用，以及当前目录中是否有 `docs` 文件夹。浏览器地址栏应只有 `http://127.0.0.1:8000/`，不要包含星号或说明文字。

想直接游玩，可以打开 [在线试玩入口](https://liuxiaoyan-action.netlify.app)，无需启动本机服务。

**Godot 提示找不到 Node.js 或玩法服务未连接？**

检查 Node.js 版本与安装位置；如使用自定义路径，设置 `WORD_GAME_NODE` 后重启 Godot。

**如何反馈问题？**

请在 [Issues](https://github.com/gityuanbao/liuxiaoyan-action/issues) 中说明游戏版本、操作系统、浏览器或 Godot 版本、复现步骤，并尽量附上截图或错误信息。

## 制作与第三方说明

**Git源宝团队制作。** 项目制作署名见 [版权声明](COPYRIGHT.md)。

本 fork 的迭代、词库清洗与例句采集由 [**captain**](https://github.com/xianfanhuang) 完成；游戏本体的著作权仍归 **Git源宝团队**，本仓库不改变上游的授权范围。再一次感谢原作者把完整工程、素材与词库一起开源——没有这个前提，上面这些改动一行都无从谈起。

- 词典、复习算法及依赖说明：[godot/OPEN_SOURCE.md](godot/OPEN_SOURCE.md)。
- 图片、人物、音视频及其他素材出处：[godot/ASSET_SOURCES.md](godot/ASSET_SOURCES.md)。
- 第三方许可与声明：[docs/licenses/](docs/licenses/)。
- 例句语料（Tatoeba，CC BY 2.0 FR）的逐句署名与许可说明：[godot/data/books/EXAMPLES.md](godot/data/books/EXAMPLES.md)。
- 图示（Twemoji，CC-BY 4.0）的来源与用途：[godot/assets/emoji/LICENSE.md](godot/assets/emoji/LICENSE.md)；词→图对应表在 `godot/data/pictograms.json`。
- 例句来源：Tatoeba 真人语料（CC BY 2.0 FR）优先，其余按同一 i+1 约束生成；每条都过了词表复核。
- 英英短释义表在 `godot/data/glosses.json`（三本词书去重后 6,145 条，各 ≤5 词的基础英文），由模型生成后统一复核过语法与易懂度。

仓库保留原项目的版权及许可文件；第三方代码和素材适用各自的许可条款。
