# A13 第五轮实施回执 · t1gx

已修复登录时枚举暂时失败导致原页无法主动注销的问题。5 个文件逐一复验，共 **299 通过，0 失败，0 跳过**。没有本任务仍在运行的验证。新增的 3 个 Web 场景和合成夹具的扫描配置需要 Lead 实跑确认。

| 项目 | 记录 |
| --- | --- |
| 工作树 | `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-2` |
| 分支 | `feat/a13-ws-subscribe-first-and-keepalive` |
| 唯一父提交 | `dc39c7592d02148491ed586a62828e10ca68162b` |
| 新提交 | `0e0c38558637539727ebe4f70f45d737e9fdc91f` |
| 提交树 | `55ef6ac086743d69dc1a431fb34027271cb03446` |
| 日志 | `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A13-r5/` |

## 依据与故障路径

- 依 [task05](task05.md) 核验 Windows、t1gx / codex-impl-2、topic、manifest、根 AGENTS、task04 范围、[独立复审](../t1hd/report08.md) 和实际源码。先按 dev-build、dev-debug、dev-tdd 做只读诊断。客户端先完成 zh-modern-web-guidance 的离线 search 与 retrieve，覆盖 browser storage、表单重试、对话框、未提交输入和错误提示。界面行为已按 Modern Web Guidance 核对。
- 在 Lead 于 2026-12-23 13:35 UTC+8 写入 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/a13-r5-write-ready.txt` 授权之前，没有修改工作树、占用验证槽、执行测试或提交。读到放行后复核了基准 SHA 和分支。Lead 提供的 `a13-r4-build` 与 `a13-r4-keepalive` 记录针对父提交，构建和两个 spec 共 11/11 通过，未计为本轮结果。
- 登录时 switchBrowserDraftScope 索引本库和本主体的草稿。Storage.key 一次异常就会使 indexedScope 保持 false。旧版在打开退出框和确认时不再尝试枚举，即使只剩无关条目、当前页无文档，仍显示数量未知，确认不会发出 DELETE。测试从真实 BrowserRoot 提供的退出回调和 WebLogout 按钮进入，替身工作台可完全不登记编辑器。成功重试不重挂、不刷新、不调用底层切换。已有双页、首页习惯和布局核对三项审查结论保持原范围。

## 修正与保留的行为

1. 仅当初始索引未建成且退出封存携带检查点时重新读取键列表。二次读取前后长度须相符，键不重复、无空缺，当前范围前缀下没有任何键，端点对象与代次仍一致。初始范围已知时保持页内集合，不重置登录、不重新认领、没有常驻监听和轮询。
2. 空集只恢复检查点能力。随后照常排空登记的编辑器、核对必需物理版本与原值，再由退出流程决定是否发送 DELETE。未保存笔记、在途提交、离线丢回执分别验证正文、基线、outcome 与 matchesSubmitted。确认前配额失败不发注销请求，恢复后可再试，退出不重发业务写。正常退出恰好一次 DELETE，204 后撤树并回到登录页。
3. 如果故障期间 B 写入同范围的 k2，A 无法凭恢复后的列表分辨它与登录前的旧稿。继续明确显示数量未知，不提供导出或清除选择，不发 DELETE。单测确认 B 的版本原值不变，B 自行处理该版本后 A 能原页重试。检查点失败后才出现的 B 版本也不被纳入 A 的清除集合。旧端点、同对象换代、会话冻结、枚举缺项或重复、长度变化及无法解释的同前缀条目均有反向断言。
4. 交接指定的合成夹具使用虚拟 HTML 和 TSX，同时配置 configFile=false。Vite 默认从 apps/web/index.html 扫描真实入口，缺少 scripts/workbench-vite-options.ts 提供的编辑器别名。已核对 `a13-r4-keepalive/err.log` 和本机 Vite 8.3.7 的 computeEntries。只在该夹具设置 `optimizeDeps.entries = []`，保留原有 React 预打包项、运行时依赖发现、真实 AppShell 四槽流程和全部断言。未改 Web 构建配置或引擎。

## 文件与提交核对

```text
M	apps/web/src/session-screen.tsx
M	packages/workbench-app/test/web-logout.test.tsx
M	packages/workbench/src/state/browser-drafts.ts
M	packages/workbench/test/browser-drafts.test.ts
M	tests/e2e/workflows/keepalive-lru-settle.spec.ts
M	tests/e2e/workflows/keepalive-web-drafts.spec.ts
```

6 个文件，新增 350 行、删除 4 行。暂存前核对已有改动，按上述清单逐路径暂存，核对 `git diff --cached --name-only`、`git write-tree` 和提交树。A12 相对共同基准的 56 个路径与本轮交集为 0。工作区、暂存区、提交前后对比的 `git diff --check`、`git diff --cached --check`、`git diff HEAD^ HEAD --check` 均通过。提交后 `git status --short --branch` 只有预期分支。未切分支、合并、推送、更改引擎、其他票据或共享验证工具。

## 首败、修正与复验

每次按下列命令分别代入表内一个文件，先检查资源，再经同一个验证槽排队执行。原件第一行有实际命令，保留资源、输出与退出码。

```powershell
$env:PATH = 'D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/bin;' + $env:PATH
$env:TEMP = 'D:/Document/code/huhu/temp/win-tmp'
$env:TMP = $env:TEMP
node D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run <单文件>
```

| 阶段 | 测试路径 | 通过 | 失败 | 跳过 | 日志原件 |
| --- | --- | ---: | ---: | ---: | --- |
| 首败 | `packages/workbench-app/test/web-logout.test.tsx` | 30 | 8 | 0 | `red-packages_workbench-app_test_web-logout.test.tsx.log` |
| 首败 | `packages/workbench/test/browser-drafts.test.ts` | 11 | 8 | 0 | `red-packages_workbench_test_browser-drafts.test.ts.log` |
| 复验 | `packages/workbench-app/test/web-logout.test.tsx` | 38 | 0 | 0 | `green-packages_workbench-app_test_web-logout.test.tsx.log` |
| 复验 | `packages/workbench/test/browser-drafts.test.ts` | 19 | 0 | 0 | `green-packages_workbench_test_browser-drafts.test.ts.log` |
| 复验 | `apps/web/test/web-host.test.ts` | 3 | 0 | 0 | `green-apps_web_test_web-host.test.ts.log` |
| 复验 | `plugins/notes/test/document-session.test.ts` | 123 | 0 | 0 | `green-plugins_notes_test_document-session.test.ts.log` |
| 复验 | `plugins/tasks/test/tasks-module.test.tsx` | 116 | 0 | 0 | `green-plugins_tasks_test_tasks-module.test.tsx.log` |

- 旧产品代码的 Web 退出测试新增 8 例全败，原 30 例通过。覆盖登录后立即恢复、弹框原地确认、取消后重开、B 写入并自行处理后再试、脏输入、在途写、离线丢回执、配额恢复。首败中空范围仍为未知或 DELETE 次数为 0，有未保存输入时也无法重新出现 1 份草稿。
- 存储层新增 8 例首败，原 11 例通过。未重新核实就调用了检查点，端点或代次切换、冻结和不完整枚举均未被提前挡住。证明空集的场景仍因索引一直失效而无法保存。该次 Vitest 已退出 1，最初写日志的 PowerShell 字符串解析失败。用同一份已捕获输出重新落盘并回读核对，保留首败，未以重跑替换。
- 首次产品修正后两文件 57 例通过。Web 宿主、笔记会话和任务模块共 242 例通过。共运行 7 次单文件命令，首败不重复计入末次合计。没有遗留的二次修复失败。任务模块仍有 VirtualRowGroups、ForwardRef(Button) 的 React act(...) 警告，116 例均通过。Vitest 工作区与共享启动器有弃用提示，均保留在原件。
- 使用 `pnpm --config.verify-deps-before-run=false exec oxfmt` 后逐一列出以上 6 个改动路径。完整调用及退出码 0 见 `candidate-oxfmt.log`。

## Lead 复验清单

由 Lead 在共享验证槽中串行运行，桌面部分使用独立桌面或 CI。Web 需要 Playwright Chromium 或可用 Edge。两份 spec 共 14 例，均未由本次实施会话执行。

```powershell
pnpm e2e tests/e2e/workflows/keepalive-web-drafts.spec.ts --workers=1
pnpm e2e tests/e2e/workflows/keepalive-lru-settle.spec.ts --workers=1
```

| spec | 用例与验收点 |
| --- | --- |
| keepalive-web-drafts | 新增真实工作台退出流程，筛选 `A13 登录枚举失败后原页重试退出`，分别为“空范围”“本页有未保存稿”“另一页后写”。故障期间不注销，恢复后空范围或已保全的本页稿恰好一次注销，B 后写时原值不变，均无额外服务器保存和下载。 |
| keepalive-web-drafts | 原 `A13 同一登录双页改写，退出只处理 A 末稿` 4 例及 `A13 同代事件日志到期` 2 例。 |
| keepalive-lru-settle | 重点核对 `A13 四槽受保护时取消与 Esc 精准还焦，保存释放一槽且 SSH 与 HomeCLI 保留`。检查四槽、终端和焦点断言仍通过，stderr 不再有无关编辑器别名导致的 Failed to run dependency scan。另保留桌面第五页淘汰 1 例与习惯先输入再预览 3 例。 |

## 限制、未验与收尾

- 恢复后只要同范围还有来源无法判断的版本，就不能证明为空。包括登录前已有的稿、故障期间 B 写入的稿和异常同前缀键。A 不会收编这些键，也不会部分导出、清除或假定没有草稿。保留现有页面与输入，提示检查存储及其他页面。其他页面处理完相关版本后可在本页重试。若相关版本一直存在，本页无法通过这条路径确认注销。没有用刷新或重置范围绕过保护。
- Web Storage 没有跨页事务。长度复核、键去重、空缺检查与端点代次校验能发现已观察到的不完整情况，不能证明没有其他进程在同一时刻进行等长替换。原保护仍以实际捕获的不可变版本和原值为限。服务器侧失效仍走原同步隔离。单测不能代替真实浏览器跨进程和 Vite 警告复验。
- 未执行 E2E、构建、截图、全仓检查、全量单测、打包、性能测试或再派发。没有把父提交的 11 条端到端结果当作新提交的验证。
- 各轮排队前最低可用物理内存约 35.33 GiB，C/D 盘最低可用约 42.65/247.24 GiB，最高使用率约 82.04%/73.45%。复核 `df -h` 和 `df -i`，NTFS 未提供 inode 指标。核对 4 个工作树、`hc ls --all` 与进程，未见本工作树残留测试、浏览器或服务器进程。复用的依赖和 Lead 在放行前生成的 apps/web/dist 保留原状，交由 Lead 管理。
