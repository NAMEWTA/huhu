# W04 联合检索

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/04-recall.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report04.md)

2026-12-14。已核对派遣、提交范围和 git show --check。后端 c87883f95、6ab1b4e97、8bdb44c40、dac62257c、f47500b99、2fe66e44e，含契约 2、单次联合路由、导航和协议用例。分工见 [接口](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/interface04.md)。 仍须整合工作台、复验授权和 E2E，并独立审查。未签收。

### CLI 和 MCP 接入

40c12fd63、8c0ba00f6 的客户端、两种提示词、指南与定向验证。原件在 temp/skills-hub/dev/2026-12-12-markdown-wiki-memory/tasks/04-recall/。win-client 4/4，检查自动五页、按字节缩减、显式追证、旧契约、缺工具和在途失效。win-real-client 真实 CLI 与 SDK 1/1，验证短导航、两主体切换、相同修订不重复补读、断线重连、过期和撤权。win-directory 选定目录与外部同名来源 2/2。win-cli-guide 的 ACC-PL-06 超过 5000 ms，-r1 命令行给 30 秒后用时 7202 ms，-r2 仅给该功能用例 Windows 上限 20 秒后，用默认命令 5824 ms 通过。选定之外未测项不计入通过。后续改动 2fe66e44e 涉及过期时撤销快照，整合时重跑。

### 离线排序和工作台

7bc562802 上 win-navigation 9/9，win-search 1/2。205 项排序中同时加了别名、标签与链接的第 201 页在共同词搜索中排到末位，旧断言预期按 ID 原序。须分开核对 BM25 长度归一、同分稳定性与第 201 页定向命中。工作台接入见 [UI 回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report05.md)。定向检查 win-notes-ts 收到旧路由、投影函数、测试引用与未生成的 vendor 类型错误，投影与测试引用已在 55a991c33 修复，待整合复验。

719e6cc62 后已将同分稳定性与各字段命中分开核对，见 [W09](09-lexical-reuse.md)。win-vendor 生成三个 vendor 包的声明成功。07-consolidation/win-notes-ts 只余 KnowledgeSearch.tsx 的旧 exact_source 路由类型错误，UI 分支已接入新路由，待合并验证。

## W04 自动补读和审核分页复核 · 交回待验

[原票](../tasks/04-recall.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1db/report01.md)

2026-12-14。已核对派遣、提交范围和 git show --check。fdcbfdca8 及前六个分项提交，W05、09 参照同一回执，主线待查看全部超限时的徽标。用途、分节补读和截断继续接入。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## 用途与分节补读 · 交回待验

[原票](../tasks/04-recall.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1db/report02.md)

2026-12-14。已核对派遣、提交范围和 git show --check。bca68c3e1 将补读限定到同一查询、用途、快照及当前授权代次，另核对证据独立读取权限。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## 第三次整合 · Windows

bdcea683f4a03cc3d4098579c845e4b0e6b1cf65。原件 temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/merge-wiki3/。各目录记录 argv、head、tree、run.log 与 exit。知识契约 17/17，补读绑定 1/1，内核授权 5/5，CLI 6/6。knowledge-context-client 调用真实 CLI 与 MCP SDK，覆盖断线、失效、过期、重连与主体变更，1/1。自动 Wiki 读取 1/1，未选 11。kernel 和 notes 各包 tsc --noEmit 均通过。

mcp-sources 首轮 25/26。missing-probe 在随机不存在的本地程序上记录到 SDK 先报告 ENOENT，后拒绝为 -32000。保留 stdio 握手期的错误类别，不写启动参数。mcp-r1 全文件 26/26。knowledge-recall 首轮选 3 过 2，自动补读夹具的网关策略写入未给幂等键，补上后 recall-r1 重跑该项通过，覆盖补读查询与原作用域、原授权用途、快照、策略和删除代次、来源证据授权及遗忘。上述结果不替代其余契约、页级实测和最终套件。

## 知识组合路径 · 交回待验

[原票](../tasks/04-recall.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1dh/report03.md)

2026-12-14。已核对派遣、提交范围和 git show --check。1f0c19b5a7fe08ed60e5cc428921da7e3796247e 新增独立知识更正与联查、撤权组合用例。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 组合 01

1f616dae286ce67b488b6ea0260e4f1be5d3b315 主线用例，5b41be61a 构建。联合临时目录 tasks/01-knowledge/win-correct-1，1/1。更正、外改、资料库重开及跨端读取使用实际产品入口，模型为本地夹具。撤权后快照无效、需重建，旧游标失效、引用不可见，遗忘后保留原件。搜索过程中没有再请求模型。本轮不覆盖完整归档时钟。

### Windows 整合回查 · 2026-12-15

knowledge-recall.engine 9/9、knowledge-access 5/5、knowledge-supplement 2/2、CLI knowledge-context 6/6、knowledge-context-client.engine 1/1。unified-recall 五项，knowledge-correction 和 knowledge-combined 的同名历史撤权用例均通过。后者 F7 复查成功。原文、记忆与联查区别见[组合 01](../../process_2026-12-13-program-system-alignment/evidences/01-knowledge.md)。

按[联合异常账](../../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)追到 integration/windows-1214/freeze-92ea5b2a9/08-audit/results.json 的文件和 refs，以及 mapping/rows.json 的完整标题、首次结果与复测。跨构建只沿用未受后续改动影响的断言。
