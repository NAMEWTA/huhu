# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1f7（Windows 本机默认 Core，HC_TERMINAL_ID 与 topic.md、manifest.tsv 中的当前派发一致）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1f7\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1f7\report01.md
- 业务验收报告 — 无单独指定。整合票为主树 .agents/skills-hub/dev/changes/2026-12-13-program-system-alignment/tasks/04-acceptance.md，业务记录由 Lead 更新。
- 执行结果 — blocked（夹具和错误码对照用例已提交，编码转换拒绝码尚需内核修改授权）

## 成果与运行指针

工作目录为 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki。基准 09b73372d61d17550f7e2d7858d428e861aad9e1，直接子提交 5ffd09a96c4ee7dfbc6f38e09c6e9ae05cc00d28。按路径提交下列四个文件，提交后工作区干净。未改产品源码、业务报告、清单或 .claude，未合并、推送、清理或派发。无附件。

- packages/vault/test/vault-index.test.ts — Windows 在同目录挪出已打开的旧文件，再把等长的新文件换到原路径。保留原 fd 读，额外断言其读到 newword，原有失效、搜索、标签、反链和重试命中 changed 的断言均保留。其他平台仍直接覆盖。
- plugins/notes/test/service.test.ts — 大小限制独立于链接创建先执行。实际尝试创建文件符号链接，只有 Windows 返回 EPERM、EACCES 或 ENOSYS 时才改用指向 .huhu 的 junction 验证探测与转换均拒绝、原文不变。移动新增绝对目录链接用例，拒绝移动后会失效的链接，并保留仍指向同级目录的链接。仅相对文件链接移动用例在上述探测失败时跳过，因为 junction 使用绝对目标，无法复现相对路径随父目录移动而改变指向的行为。
- plugins/notes/test/knowledge-vault-purpose.engine.test.ts — Windows 对 Project/alias 使用 junction，其他平台使用目录 symlink，保留 INVALID_INPUT 和后续用途、授权及撤权断言。
- plugins/notes/test/domain-exposure.engine.test.ts — 保留 CLI 和 MCP 对 alias/Original.txt 的 PERMISSION_DENIED 及所有其他错误码和业务快照断言。增加受管记忆副本 Copy.txt 的 NOT_FOUND 对照，防止统一改写拒绝码。

已阅读主树规格、验收记录和 huhu-development-gpt。按主树 Modern Web Guidance 的缓存命令完成 search 与 retrieve，改动限 Node 文件系统测试，未涉及前端。

### 历史失败原件

核对 D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-program-system-alignment\integration\windows-1214\freeze-09b73372d\08-unit\ 下 progress.json 与以下日志。这些记录来自基准版本。

- continue-disk-03/run.log 第 109 行起，replace 重试搜索为空。原日志未直接记录 rename 的错误码，旧夹具内异常可能被索引捕获。新断言明确区分是否完成旧句柄读取。
- continue-disk-07/run.log 第 241、254 行，两个文件链接创建均为 EPERM。
- continue-engine-21/run.log 第 71 行起，CLI 与 MCP 的 notes.convertEncoding 实际均为 NOT_FOUND。
- continue-engine-24/run.log 第 75 行起，Project/alias 目录 symlink 创建报 EPERM。

## 阻碍与接续

静态调用链显示，packages/kernel/src/dispatcher.ts 在调用笔记 handler 前执行 guard.assert。plugins/notes/src/engine/knowledge/access.ts 的 allowUnregistered 经 document-policy.ts 的 allowOrdinaryFile 调用 KnowledgeSnapshot.live。publication.ts 中的 assertUnlinkedPath 在 alias 父目录抛出 PERMISSION_DENIED。packages/kernel/src/knowledge-access.ts 的 allowPath 捕获异常返回 false，assert 随后统一抛出 NOT_FOUND。plugins/notes/src/engine/index.ts 的 writePath 和 NotesService.convertEncoding 尚未执行。该路径同样可能影响其他平台的目录符号链接。

派工仅允许修改对应笔记或 vault 产品源码。已请求追加内核文件授权，交回时未获确认。笔记的通用 allowUnregistered 回调没有本次能力或读写类型，放行链接会影响其他读写入口。保留现有拒绝逻辑，未绕过检查。建议 Lead 在 packages/kernel/src/knowledge-access.ts 的资源绑定和断言中，仅向 notes.convertEncoding 的直接目标保留来自链接检查的 PERMISSION_DENIED，仍在处理器执行前拒绝。其他知识可见性拒绝和间接依赖维持 NOT_FOUND。修复前原 guarded object 用例预计仍失败。

未涉及同批其他失败，包括 hiddenPaths 重定位、禁用插件、草稿及目录撤权导出轮询。未改性能门槛、超时、重试或跳过整个平台。

### 未运行项

Lead 独占验证额度。本次未运行单测、E2E、文件系统复现实验、类型检查、lint、构建、安装或打包。未取得本次修改的通过证据。Windows 目录链接和相对文件链接能否执行以 Lead 实测为准。

### 待 Lead 串行验证

在整合候选按项目资源门槛逐文件运行。最后一条同时覆盖 CLI 和 MCP，修正内核后需再核对知识访问测试。

```powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run packages/vault/test/vault-index.test.ts -t '重写后读取失败或文件变化'
pnpm exec vitest run plugins/notes/test/service.test.ts -t '编码探测和转换根据实际大小|移动前拒绝会'
pnpm exec vitest run plugins/notes/test/knowledge-vault-purpose.engine.test.ts -t 'directory purposes share CAS'
pnpm exec vitest run plugins/notes/test/domain-exposure.engine.test.ts -t 'guarded object paths'
```

内核修正后的补验命令为 `pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts` 和 `pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts`，分开执行。

## Lead 验收

Lead 已核实交回范围、提交 5ffd09a96c4ee7dfbc6f38e09c6e9ae05cc00d28 和差异检查。定向验证与集中验收由 Lead 在整合时执行，见整体编排 Windows 第三十二轮起的记录及组合 04。
