# 刘晓艳行动

**把背单词变成一场行动。**

> **本仓库是 `captain` 的 fork。** 上游是 [sqwu/liuxiaoyan-action](https://github.com/sqwu/liuxiaoyan-action)，游戏由 **Git源宝团队** 制作并完整开源——玩法、美术、词库、语音、Godot 工程都是他们的成果，这里只是站在他们的肩膀上做学习体验的迭代。**感谢原作者把这样一款作品完整交出来**，也感谢他们把构建与导出流程写得足够清楚，让后续改动有据可依。上游原始说明保留在 [README.original.md](README.original.md)，版权与许可文件一字未改。

刘晓艳行动是一款把英语单词学习融入闯关战斗的游戏，由 Git源宝团队制作。选择四级、六级或考研词书，通过拼写和四选一练习完成训练，在战斗中积累经验、获得哈弗币，并按学习计划持续复习。

这个公开仓库用于分享游戏项目、提供版本下载、记录后续更新，也欢迎大家反馈体验和问题。

**[本 fork 在线试玩（Netlify）](https://liuxiaoyan-action.netlify.app)** · **[镜像（GitHub Pages）](https://xianfanhuang.github.io/liuxiaoyan-action/)** · **[上游在线试玩](https://gityuanbao.github.io/liuxiaoyan-action/)** · **[下载 v51 完整项目包](https://github.com/gityuanbao/liuxiaoyan-action/releases/download/v51/liuxiaoyan-action-v51-godot-github.zip)** · **[查看所有版本](https://github.com/gityuanbao/liuxiaoyan-action/releases)** · **[反馈问题](https://github.com/gityuanbao/liuxiaoyan-action/issues)**

> 当前版本：**v51（Godot）**。可直接在线试玩，也可下载完整源码、素材、词库、语音和已导出的网页版，在本机运行或继续开发。当前未提供独立的 Windows `.exe` 安装包。

## 游戏实机截图

下面是 **v51 桌面网页版的实际运行画面**。从选词书、答题到战斗结算，可以先顺着截图看一遍完整流程；点击图片可查看大图。

### 选择今天的行动

从首页进入词汇行动、远征战场、英语总监挑战或记忆训练，也可以先到行动基地整备干员。

![行动选择首页：词汇行动、远征战场、英语总监、记忆训练与行动基地](docs/screenshots/01-action-menu.jpg)

### 选词书，安排每轮词数和每日目标

四级、六级、考研三本词书可选。设置每轮练习量与每日目标后，学习中心会列出本轮单词和今天的完成进度。

![选择四级、六级或考研词书，并设置每轮词数与每日总目标](docs/screenshots/02-wordbooks.jpg)

<details>
<summary>展开查看学习中心：词单预览、答题模式和每日进度</summary>

![学习中心：本轮词单、拼写与选择题模式，以及每日目标进度](docs/screenshots/03-study-center.jpg)

</details>

### 拼写出招，再遮住英文独立回忆

先结合单词、音标和中文释义建立印象，在输入框拼出单词，按 **Enter** 开火。熟悉这一组后，会进入根据中文提示独立拼写的回忆阶段。

![拼写战斗：左侧显示单词与释义，右侧输入英文开火，上方展示角色与敌人状态](docs/screenshots/04-spelling-battle.jpg)

<details>
<summary>展开查看独立回忆阶段：遮住英文，根据中文拼写</summary>

![独立回忆训练：根据中文释义输入英文，完成回忆并积累战斗能量](docs/screenshots/05-recall-training.jpg)

</details>

### 四选一辨认词义，答错后看解析

也可以切换为选择题训练。图中实际答错了一题：错误选项标红、正确答案标绿，左侧补充完整释义，并把这道题加入后续巩固。

![四选一纠错反馈：错误答案标红、正确答案标绿，并显示单词释义](docs/screenshots/06-choice-feedback.jpg)

### 完成一轮训练，查看行动报告

这次实机演示完成了 **5 个单词的学习和独立回忆**。结算页展示本局词数、回忆率、连击、学习经验和哈弗币，也能继续查看复习排期、完成每日打卡。

![训练结算：五词回忆完成、独立回忆率、学习经验、哈弗币和每日打卡入口](docs/screenshots/07-training-results.jpg)

### 按路线推进远征关卡

远征模式包含四个区域、十二关行动。选择关卡后，可以查看遭遇场景、目标生命和首通奖励，再开始这一段行动。

![远征行动路线：四个区域的十二关路线，以及当前关卡预览与奖励](docs/screenshots/08-expedition-map.jpg)

### 挑战英语总监

百词挑战把训练带进首领战：面对 **100 词、5,000 血量**的英语总监，画面会显示挑战进度、当前阶段、词汇护甲和攻击倒计时。

![英语总监百词挑战实机画面：首领血量、挑战进度和单词选择题](docs/screenshots/09-boss-challenge.jpg)

### 选择干员，了解战术技能

在干员界面查看角色、解锁条件、战术技能和短语大招，再选择自己的学习搭档。图中展示的是红狼与“动力突击”技能。

![特战干员界面：角色列表、红狼立绘、动力突击技能和成长信息](docs/screenshots/10-operators.jpg)

## 可以怎么玩

- **按考试选词书**：大学英语四级、大学英语六级、考研英语。
- **拼写与四选一训练**：拼写练习用于主动回忆；选择题帮助辨认词义，答题后有反馈，错题会穿插重练。
- **制定学习计划**：每轮可选 5 / 10 / 15 个词，每日目标可选 5 / 10 / 20 / 30 个词。
- **战斗与成长**：把单词输入融入战斗，获得经验和哈弗币，体验远征关卡、职业技能和成长系统。
- **百词挑战**：挑战“英语总监”，完成 100 词训练。
- **间隔复习与打卡**：使用 FSRS 安排复习，记录每日目标与学习进度；同一单词在同一天只计一次。
- **单词读音**：网页版已随包提供单词语音资源。

| 词书 | 当前词条数 |
| --- | ---: |
| 大学英语四级 | 3,837 |
| 大学英语六级 | 5,396 |
| 考研英语 | 4,801 |

以上为各词书的词条数，不同词书之间可能包含相同单词。

## 本 fork 改了什么

改动主线只有一条：**可理解输入**（comprehensible input）。原来的训练以“输出”为主——看中文拼英文、看词选义；学习者必须在信息不足的情况下硬凑答案。这个 fork 把重心往前挪，先让输入变得可理解，再要求输出。

**v1 · 把输入变干净**
- 词库释义按词性分组精简：每条最多 3 个词性、每词性 2–3 个义项，去掉 `[计]`、`DOS外部命令:` 一类领域噪声。14,034 条词目里有 9,479 条被重写，平均长度 30.7 → 20.2 字。
- 同一批新词避开词形相近（consider / considerable）与义项重叠的词，一批只留一个“新点”。
- 新词优先挑与已学词同词根的，再按词频升序；零基础时自动退化为原词频顺序。

**v2 · 进到画面层**
- **听音选义**：新增答题模式，题目只播音、不显示拼写，选项是中文义项，题干区可「重听发音」。复用原有的单词发音资源，没有新增音频。
- **低压模式**：学习任务的敌方时钟停走，倒计时位显示「低压 · 不计时」。只作用于学习任务，百词挑战照常计时；开关写在存档里。

**v3 · 例句上线**
- 例句与译文来自 [Tatoeba](https://tatoeba.org) 公开 API（CC BY 2.0 FR），逐句署名见 `godot/data/books/examples.json`，说明见 [EXAMPLES.md](godot/data/books/EXAMPLES.md)。
- 选句本身也过 i+1 门槛：3–14 词、必须含目标词、必须有简体中文译文、词外新词 ≤2、专名 ≤1，并剔除暴力、政治、侮辱类内容。
- 学习阶段在词义下显示英文例句 + 中文译文；回忆阶段不显示，因为那是答案。

细节、口径与验证记录见 [ITERATIONS.md](ITERATIONS.md)。

## 下载与运行

### 方式一：直接在线试玩（推荐）

打开 **[刘晓艳行动网页版](https://gityuanbao.github.io/liuxiaoyan-action/)**，等待页面显示“整备完成”，再点击“开始行动”。首次打开需要加载游戏资源。手机游玩时请横屏使用。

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
   git clone https://github.com/gityuanbao/liuxiaoyan-action.git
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

想直接游玩，可以打开 [在线试玩入口](https://gityuanbao.github.io/liuxiaoyan-action/)，无需启动本机服务。

**Godot 提示找不到 Node.js 或玩法服务未连接？**

检查 Node.js 版本与安装位置；如使用自定义路径，设置 `WORD_GAME_NODE` 后重启 Godot。

**如何反馈问题？**

请在 [Issues](https://github.com/gityuanbao/liuxiaoyan-action/issues) 中说明游戏版本、操作系统、浏览器或 Godot 版本、复现步骤，并尽量附上截图或错误信息。

## 制作与第三方说明

**Git源宝团队制作。** 项目制作署名见 [版权声明](COPYRIGHT.md)。

本 fork 的迭代、词库清洗与例句采集由 **captain** 完成；游戏本体的著作权仍归 **Git源宝团队**，本仓库不改变上游的授权范围。再一次感谢原作者把完整工程、素材与词库一起开源——没有这个前提，上面这些改动一行都无从谈起。

- 词典、复习算法及依赖说明：[godot/OPEN_SOURCE.md](godot/OPEN_SOURCE.md)。
- 图片、人物、音视频及其他素材出处：[godot/ASSET_SOURCES.md](godot/ASSET_SOURCES.md)。
- 第三方许可与声明：[docs/licenses/](docs/licenses/)。
- 例句语料（Tatoeba，CC BY 2.0 FR）的逐句署名与许可说明：[godot/data/books/EXAMPLES.md](godot/data/books/EXAMPLES.md)。

仓库保留原项目的版权及许可文件；第三方代码和素材适用各自的许可条款。
