# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dh（Windows 本机默认 Core，外部 Lead）
- task — task03.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dh\task03.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dh\report03.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-13-program-system-alignment/evidences/01-knowledge.md，留给 Lead，未创建或改写。
- 执行结果 — done（组合用例已提交，未运行，待 Lead 验收）

## 成果与运行指针

工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki。父提交 31a00490ed3fe1ccad2643e1d2fbda8542fd6136，交付提交 1f0c19b5a7fe08ed60e5cc428921da7e3796247e。仅新增 tests/e2e/knowledge/knowledge-correction.spec.ts。列名提交后 git -c core.symlinks=false status -sb 未列出工作区改动。终端交回，无附件。未修改产品、权限实现、原用例或已有断言。

依据为主树 2026-12-13-program-system-alignment 的 tasks/01-knowledge.md、spec.md 第 2 节及 2026-12-12-markdown-wiki-memory 的 spec.md S8。以下均为源码覆盖说明，不代表运行通过。

### 已有覆盖

- workflows/plugin-cold-start.spec.ts 旅程 1 核对默认集合和双端目录。workflows/u04-notes.spec.ts 的 U04 覆盖快捷表单与标题导航，workflows/p7-knowledge.spec.ts 覆盖星标返回。
- knowledge/unified-recall.spec.ts 的 M04 覆盖记住弹窗与候选拒绝，W04 对照真实 CLI、MCP、联查及原句，另有「外部编辑 Wiki 记忆并重开」。knowledge-combined.spec.ts 的 M11 组合 2 覆盖同名双机历史撤权和准确版本，组合 3 是 Linux 系统回收站场景。
- vault-purpose.spec.ts 覆盖目录用途撤回与邀请 Web。local-search.spec.ts 覆盖离线、向量设置移除和 W09 单页更正后热查撤权。knowledge-plans.spec.ts 的 M07a 与 memory-maintenance.spec.ts 的 M7b、W08 分别覆盖计划、双入口、双门槛及预算重试。
- plugins/notes/test/knowledge-search.test.ts 有第 201 页定向选择，knowledge-archive-schedule.engine.test.ts 有可控时钟归档样本。两者均非本次新增的连续 E2E。

### 新增用例

「更正后联查与查询中撤权使用同一修订，遗忘后保留原件」在同一隔离 Vault 串联以下断言。

1. 核对默认启用集合，快捷表单取消、保存一份、标题导航及星标不新增记忆。桌面显式调用 memory.remember 写入「项目使用 npm」，从记忆详情进入实际编辑器更正为 pnpm。核对旧引用失效、重启后同一修订、运行中外改单页后的新修订、Markdown 小节、磁盘及缺 Wiki 时的 no_manifest。
2. 设置同名不同范围的原件、核心项、候选和六条补读样本。核对通用全文与命令面板、编译前后的联查、_index.md 链接、显式 raw 及核心导航。使用 wikiModel 本机夹具区分编译请求和检索请求。
3. 受邀 Chromium Web 使用实际登录会话，复用 apps/cli/examples/knowledge-context.mjs 调用构建后的 CLI 与真实 MCP SDK。对照修订、排名、原件、快照及只读工具目录，检查候选拒绝和隐藏范围不改变可见排名及导航。六条匹配的自动补读计入遗漏数且最多五页。
4. MCP 会话完成实际搜索、开始补读前，由桌面撤销 Web 与 MCP 的范围授权。断言旧结果不交付、派生数据清空、旧快照及分页游标失效、热查无命中、旧 URI 不可读，保留 CLI 作有权对照。随后所有者遗忘，检查 CLI 和桌面历史引用、写回副本及独立合法原件。

## 阻碍与接续

交付无阻碍。记住弹窗只设置 projectId，工具授权需 scopeId，因此本用例从桌面能力显式记住，未由弹窗填写作用域。核心项锁定正文，故编辑普通记忆并单设核心对照。Web 经页面内实际宿主调用核对数据，未遍历所有可见布局。撤权发生在同一次客户端联查与补读之间，未模拟引擎单次扫描内部的调度竞争。遗忘后的副本是直接写回合成文件，未运行同步服务。

### 尚缺项

- 同库未串入第 201 页和归档 A5 全时间线，包括精确 24 小时与第 5 个合格根会话前后、租约中断重启、重复领取、归档中遗忘及旧任务回写。需结合既有时钟样本和实际计划另验。
- S8 仍需核对冲突稿与外删、历史缓存及重建中断、真实还原和导出、完整工具矩阵与平台分发。此用例不替代 S8 A–H 或原票验收。

### 未运行项

按 task03，Lead 独占验证。未执行任何验证、单测、Playwright、类型检查、lint、安装、构建、打包或截图。无运行原件、耗时或通过结论。

### 待 Lead 验证命令

在满足本机门槛且同一候选的桌面、Web、CLI 产物和 Chromium 就绪后串行执行。首条为本提交新增用例，其余为关联既有场景，已在同候选覆盖的可复用记录。

~~~powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm e2e tests/e2e/knowledge/knowledge-correction.spec.ts -g '更正后联查与查询中撤权使用同一修订，遗忘后保留原件'
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'M04 知识库保存记忆|W04 只读 CLI|外部编辑 Wiki 记忆并重开'
pnpm e2e tests/e2e/knowledge/knowledge-combined.spec.ts -g 'M11 组合 2'
pnpm e2e tests/e2e/knowledge/vault-purpose.spec.ts -g 'M11 目录用途继承'
pnpm e2e tests/e2e/knowledge/local-search.spec.ts -g '离线检索与无向量设置|W09 连续查知识'
pnpm e2e tests/e2e/knowledge/knowledge-plans.spec.ts -g 'M07a 暂停的知识整理'
pnpm e2e tests/e2e/knowledge/memory-maintenance.spec.ts -g 'M7b 桌面显示整理预算|W08 自动归档达到双门槛|W08 第二批预算不足'
pnpm e2e tests/e2e/workflows/plugin-cold-start.spec.ts -g '旅程 1 · 全新 Vault'
pnpm e2e tests/e2e/workflows/u04-notes.spec.ts -g 'U04 快捷操作打开笔记表单'
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/04-recall.md)。
