# 图示来源

本目录下的 PNG 图示来自 **Twemoji**（Twitter, Inc. 及贡献者），授权协议 CC-BY 4.0：
https://github.com/twitter/twemoji — https://creativecommons.org/licenses/by/4.0/

文件名是该 emoji 的 Unicode 码位（十六进制，`-` 连接，省略变体选择符 U+FE0F）。

用途：i+1 版的「听音选图」题型。学习者听到发音，从四张图中选出对应词义的那张，
题面不出现中文，也不出现英文拼写，用来建立「声音 → 图像」的直接联想。

词与图的对应关系是离线生成并二次复核的，存在 `godot/data/pictograms.json`，
覆盖率不足的词不出图题，自动退回「听发音选意思」。
