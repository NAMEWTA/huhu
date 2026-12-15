# 01 · 知识更正、联查和撤权

[原票](../tasks/01-knowledge.md) · [W04](../../feature_2026-12-12-markdown-wiki-memory/evidences/04-recall.md) · [Windows 用例和断言](../../../../../../../../tests/e2e/knowledge/knowledge-correction.spec.ts) · [覆盖说明](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dh/report03.md)

2026-12-14，Windows，组合定向通过，尚未冻结。用例合并 1f616dae286ce67b488b6ea0260e4f1be5d3b315，产品构建 5b41be61a543cf8cc210797f8a232e148f6173b3。原件 temp/skills-hub/dev/2026-12-13-program-system-alignment/tasks/01-knowledge/win-correct-1，含 argv、head、changes、report.json、run.log 与 exit。Playwright 单 worker、零重试、关闭 trace，1/1。

- 经编辑器更正后关闭并重开同一隔离资料库，外改后按新修订核对。桌面、独立 Chromium 受邀页面、只读 CLI 和 MCP 客户端按实际授权对照。核对只读工具目录与私有内容隔离。模型使用回环夹具，查询未增加调用。
- 自动补读最多五页。补读期间撤权，快照失效且未交付，已派生条目清空，旧游标和原引用失败。忘记后再读复制件与历史修订失败，原始证据仍可读取，磁盘原件仍含原文。
- 尚需在同一冻结候选结合新库默认项、201 页、归档边界、重复领取和同步副本等专项结果复核。此处不以一次跨端测试代替全部 S8。

### Windows 知识整理补验

主树 7350e4b34，构建 2ec8ceabc，tasks/01-knowledge/win-plans-1，knowledge-plans 1/1 通过。版本同步之前的构建，仅计定向结果。

### 混合授权导出 · Windows 2026-12-15

[独立审查](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1fj/report01.md)指出部分授权会把未获准项误判为版本冲突。[修复](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1fk/report01.md)提交 0366159b6d0deede89ee5a9b2503ffe145e97ec6，预合并树 8c93c285b6063fcbedd843a02d37d11deaf6ff05，在 e8d175104c5dc10dc6e4da60d3524c19cea7336b 合入 main。联合原件 integration/windows-1214/dev-7eaf33526/。仅取同一测试至 7eaf33526 时 red-0 返回 VERSION_CONFLICT，文件未改动。改为主体范围筛选后再登记应核文件。green-0 通过，真实 Engine 下服务器保存与浏览器领取均核 ZIP 正文、文件数和清单。两份来源配置均允许导出，受邀主体只获一份时另一份标题和正文均未出现，补齐权限后两份都出现。导出中撤权、已生成的领取请求和压缩前外改均被拒绝，目录无失败残包。

green-1 到 4 分别为 kernel knowledge-access 5、browser-package 1、knowledge-supplement 2 和 notes knowledge-authorization.engine 4，均通过。Windows 不运行 knowledge-combined 的 XDG Trash，普通回收站操作不替代该断言。
