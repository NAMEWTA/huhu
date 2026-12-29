# 事务所账务与独立工具的原型走查

2026-12-29 · [打开本地演示](prototype/index.html) · [手工七月实例](fixtures/july-handover.md) · [工具演练](fixtures/tools-walkthrough.md) · [实际插件的验收](evidences/09-tools-plugin.md)

## 范围

本次为 v6。目录内只留一份 HTML、一份 CSS 和八份 JS。移除了旧的供应商配置、知识库提取、账套授权和识别回填。工具页用两页城市步道指南与静态网页演示分页和正文。页面无真实网络请求或密钥输入。实际工具在 HUHU 内启用，代码位于 [plugins/tools](../../../../../plugins/tools/)。

```powershell
node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/skills-hub/dev/changes/2026-12-28-accounting-firm-books/prototype --expect faf5f0030a43b754670c409826c6103f410edd19ecf0dfbaf13cf32504c62753
```

## 走查结果

Windows 本地无头 Chromium 151.0.7922.34，使用合成资料，以 file 方式打开。检查脚本在本机 `temp/skills-hub/dev/2026-12-28-accounting-firm-books/deepseek-tools/books.cjs`，运行日志为同目录 `books.log`。未在安装包或桌面应用上取证。

- 在 005 账套进入 **工具**，切换版面识别和第二页。切至 WebSearch，空白搜索被拒，含标签的输入按原文显示。展开正文，再清空样例并返回，账务状态逐项序列化比对一致。
- 再走手工期初、七月接账、跨月与一季度金额、CSV 差错与模板、银行列映射和余额、手工录入与复核、重置、跨户及从空账套到月结。脚本均通过。
- 工具在 1440、720、390 和 320 像素宽度检查无页面横溢。月度工作面、报表、期初、粘贴、键盘焦点和 390 像素触控路径通过；触控关窗后焦点回到“粘贴上期余额表”。这些结果仅覆盖原型与合成账例。

[早期走查](prototype-v1-review.md) · [第二次走查](prototype-v2-review.md) · [v5 历史记录](prototype-v5-review.md)。这些文档只保留已发生的验收事实。
