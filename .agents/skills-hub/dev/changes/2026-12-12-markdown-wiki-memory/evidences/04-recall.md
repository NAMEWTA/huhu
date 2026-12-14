# W04 联合检索 · 交回待验

[原票](../tasks/04-recall.md) · [Windows 实施回执](../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report04.md)

2026-12-14。已核对派遣、提交范围和 git show --check。后端 c87883f95、6ab1b4e97、8bdb44c40、dac62257c、f47500b99、2fe66e44e，含契约 2、单次联合路由、导航和协议用例。分工见 [接口](../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/interface04.md)。 仍须整合工作台、复验授权和 E2E，并独立审查。未签收。

### CLI 和 MCP 接入

40c12fd63、8c0ba00f6 的客户端、两种提示词、指南与定向验证。原件在 temp/skills-hub/dev/2026-12-12-markdown-wiki-memory/tasks/04-recall/。win-client 4/4，检查自动五页、按字节缩减、显式追证、旧契约、缺工具和在途失效。win-real-client 真实 CLI 与 SDK 1/1，验证短导航、两主体切换、相同修订不重复补读、断线重连、过期和撤权。win-directory 选定目录与外部同名来源 2/2。win-cli-guide 的 ACC-PL-06 超过 5000 ms，-r1 命令行给 30 秒后用时 7202 ms，-r2 仅给该功能用例 Windows 上限 20 秒后，用默认命令 5824 ms 通过。选定之外未测项不计入通过。后续改动 2fe66e44e 涉及过期时撤销快照，整合时重跑。
