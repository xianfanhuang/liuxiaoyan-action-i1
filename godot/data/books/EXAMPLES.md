# 例句语料来源与许可

`example` / `translation` 字段来自 Tatoeba（https://tatoeba.org），逐句许可为 CC BY 2.0 FR。

- 采集脚本：`tools/fetch-examples.mjs`（按词频升序取词，即先口语高频、后学术低频）
- 逐句署名：`examples.json`，键为词条 id，值含英文原句、中文译文、Tatoeba 句子 id 与译者 id
- 筛选：3–14 个词、必须含目标词、必须有简体中文译文；词外新词 ≤2（i+1 门槛）；剔除暴力、政治、侮辱类句子
- 当前覆盖：四级前 350 词、六级前 95 词（按各书频率排序的前若干词）

重新采集：`node tools/fetch-examples.mjs --book cet4 --limit 600`（响应会缓存到 `.cache/tatoeba/`，重跑只花打分时间）
