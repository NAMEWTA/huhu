# W04 联合检索 · 交回待验

[原票](../tasks/04-recall.md) · [Windows 实施回执](../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report04.md)

2026-12-14。已核对派遣、提交范围和 git show --check。后端 c87883f95、6ab1b4e97、8bdb44c40、dac62257c、f47500b99、2fe66e44e，含契约 2、单次联合路由、导航和协议用例。分工见 [接口](../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/interface04.md)。 仍须整合工作台、复验授权和 E2E，并独立审查。未签收。

### CLI 和 MCP 接入

40c12fd63、8c0ba00f6 的客户端、两种提示词、指南与定向验证。原件在 temp/skills-hub/dev/2026-12-12-markdown-wiki-memory/tasks/04-recall/。win-client 4/4，检查自动五页、按字节缩减、显式追证、旧契约、缺工具和在途失效。win-real-client 真实 CLI 与 SDK 1/1，验证短导航、两主体切换、相同修订不重复补读、断线重连、过期和撤权。win-directory 选定目录与外部同名来源 2/2。win-cli-guide 的 ACC-PL-06 超过 5000 ms，-r1 命令行给 30 秒后用时 7202 ms，-r2 仅给该功能用例 Windows 上限 20 秒后，用默认命令 5824 ms 通过。选定之外未测项不计入通过。后续改动 2fe66e44e 涉及过期时撤销快照，整合时重跑。

### 离线排序和工作台

7bc562802 上 win-navigation 9/9，win-search 1/2。205 项排序中同时加了别名、标签与链接的第 201 页在共同词搜索中排到末位，旧断言预期按 ID 原序。须分开核对 BM25 长度归一、同分稳定性与第 201 页定向命中。工作台接入见 [UI 回执](../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report05.md)。定向检查 win-notes-ts 收到旧路由、投影函数、测试引用与未生成的 vendor 类型错误，投影与测试引用已在 55a991c33 修复，待整合复验。

719e6cc62 后已将同分稳定性与各字段命中分开核对，见 [W09](09-lexical-reuse.md)。win-vendor 生成三个 vendor 包的声明成功。07-consolidation/win-notes-ts 只余 KnowledgeSearch.tsx 的旧 exact_source 路由类型错误，UI 分支已接入新路由，待合并验证。

## W04 自动补读和审核分页复核 · 交回待验

[原票](../tasks/04-recall.md) · [Windows 实施回执](../../../../tools/herdr-core/2026-12-14-alignment-win/t1db/report01.md)

2026-12-14。已核对派遣、提交范围和 git show --check。fdcbfdca8 及前六个分项提交，W05、09 参照同一回执，主线待查看全部超限时的徽标。用途、分节补读和截断继续接入。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## 用途与分节补读 · 交回待验

[原票](../tasks/04-recall.md) · [Windows 实施回执](../../../../tools/herdr-core/2026-12-14-alignment-win/t1db/report02.md)

2026-12-14。已核对派遣、提交范围和 git show --check。bca68c3e1 将补读限定到同一查询、用途、快照及当前授权代次，另核对证据独立读取权限。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。
