# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d7
- task — task07.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\task07.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d7\report07.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\06-inbox.md（仅读取，由 Lead 维护）
- 执行结果 — done（只读诊断交回，触发进程与第二轮错误仍待取证）
- 工作目录 — D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui
- 分支与基准 SHA — alignment/ui，a12de5aa34a6a0da2569f5d251b06b70ce7da732。本轮无提交，唯一交付文件为本回执。

## 成果与运行指针

已核对 HC_TERMINAL_ID、topic.md、manifest.tsv 与任务路径。观察来自终端读取的原始记录、现有源码及公开 API 资料。调查范围为 Windows Node 24.21.0 的本地文件发布与测试夹具，未涉及前端实现。无附件。

### 诊断结论

**优先查新建文件后首次替换时，Windows 对同目录覆盖改名的间歇性拒绝。** 目前最可疑的是新文件创建或读取后，文件系统过滤器、后台访问者或遗留文件对象影响替换。尤其应比较 Vault 独占创建使用的硬链接及临时名移除路径。对失败环节把握高，对具体占用者和是否与硬链接有关把握低。不能从 EPERM 指认某个程序。

有原始栈的四次失败均在覆盖已有文件。一次是无 Engine 的单次服务转换，两次是 CLI、MCP 各自第一条串行笔记的收件源绑定，一次是并发前由 desktop 更新工具开放配置。三个业务位置都对新建文件做首次版本化替换。双请求竞争、MCP 传输、撤销、档案联合提交、索引监听均无法单独解释全部样本。旧目标有普通读者仍是候选，现有实验只证明新接口能处理特定读者。**建议先取得 reader 失败的真实错误和发布各阶段的系统结果，再决定是否保留第二个补丁。**

### 原始记录

证据根为 D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\06-inbox。已读取各目录的 head、argv、run.log、exit。下表行号均指相应 run.log。首轮 head 为 ffbf4f0da13a8629ebf5c03a2dec6232b4a55dd0。r1、diagnostic、reader 各轮 head 均为 48686e836c5a667fc50acebc7c40ab46ad7cb352（同步 Wiki c33ce1f4efe56b1a854308e930161f9a1eae2d8d），有未提交差异，不能只按 HEAD 复原。

| 目录 | 既有结果与退出码 | 可以定位到的阶段 |
| --- | --- | --- |
| win-service、win-service-r1 | 14/15，1 → 15/15，0 | 首轮 32–49 行，renameSync 报 EPERM，write.ts:229 → repository.ts:159 → service.ts:162 → service.test.ts:207。r1 第 24、29 行。 |
| win-domain | 0/2，1 | 30–61 行，CLI 第 604 行两次转任务均未成功，MCP 第 600 行 gateway.update 返回 INTERNAL，均无原始栈。 |
| win-domain-r1 | 1/2，1 | 29–46 行，CLI 通过，MCP 第 604 行收到两个 INTERNAL。断言比首轮多打印了返回码。 |
| win-domain-diagnostic、-2、-3、-4 | 依次 2/2、0/2、2/2、1/2，退出码 0、1、0、1 | -2 第 15–41、99 行，CLI 替换 Inbox/Converted Note Default--cap-*.md 失败。第 51–66、106–115 行，MCP 夹具替换 .huhu/gateway/tool-access.json 失败。-4 第 19–45、79 行，MCP 替换另一独立 Vault 的同名默认笔记收件源失败。三条 WIN-TRACE 都为 errno -4048、EPERM、rename、write.ts:231，源为同目录 .huhu-create-UUID。 |
| win-open-reader、win-reader-guards | 1/1、2/2，均 0 | 第 12–13、62 行，直接调用原生替换的读者用例和模拟错误的保护用例。 |
| win-domain-reader-1、-2、-3、-4 | 依次 1/2、1/2、2/2、2/2，退出码 1、1、0、0 | 前两次均为 CLI 通过、MCP 在 627:22 收到 ok:false（各 13–19、30–49、56 行）。后两次各 13、17、27 行双通过。合计 CLI 4/4、MCP 2/4。同一行覆盖默认、编辑和空正文三次循环，无法确认哪次失败、错误码、调用栈或是否执行过原生替换。 |

首轮其余目录为 win-inbox-actions 26/26、win-inbox-navigation 18/18、win-inbox-image-origin 5/5、win-open-capture 2/2、win-archives 8/8、win-engine 1/1，均退出 0。以上为历史样本。首轮部分命令带 --testTimeout=30000，domain 用例自身时限为 45000 ms。所列失败均有断言或系统错误，未见用例超时。各轮样本小且启停了诊断，不能按通过率断言补丁有效。

### 源码依据与限制

1. plugins/inbox/test/service.test.ts:13–54、204–210 直接新建 VaultFiles 和 SemanticRepository，目标创建用内存替身。失败在 capture 后的 first，undo 在下一行。plugins/notes/test/domain-exposure.engine.test.ts:24–55、122–125、590–633 为每个入口建独立目录，结束即删除。第 600 行先设置网关，602 行才并发转任务，611–617 行转档案，625–627 行每次先 capture 后单独转笔记。进入 627 说明前面的任务与档案断言已完成。
2. plugins/inbox/src/engine/index.ts:146、185–193 和 service.ts:91–100、151–165 按 ID 排队，162 行先写 conversion 绑定，165 行才创建目标。packages/vault/src/semantic/repository.ts:117–121、151–161 先以 expectedVersion=null 新建，原路径 patch 再以字符串版本写入。packages/kernel/src/exposure.ts:49–73、87–109 首建策略同样用 null，后续通过 pending 排队写 policy.version。packages/vault/src/commit-queue.ts:41–57 仅协调当前队列中的写入，不排除外部句柄。watch/watcher.ts:78–94 的原生订阅已忽略 .huhu。
3. packages/vault/src/write.ts:160–174、251–302 的普通新建分支先写临时文件、同步、关闭，再 link 到正式名并移除临时名。link 不受支持时改走独占改名，清理失败还可能后台重试。**日志没有记录实际创建分支、旧目标 nlink 或清理结果。** 这条共同路径值得隔离，不能据此直接认定有残留链接。
4. 同文件 193–248 的版本化替换会新建另一个 stage、写入、同步并等待关闭。每轮先重查 beforeCommit、原版本和真实路径，失败撤销回执。48686e836 对无 publishReplacement 的 Windows EPERM 做初次加七次重试，等待合计 1270 ms，每次等待后重读暂存字节。按这版控制流，诊断栈最终从 231 行抛出 EPERM 与重试耗尽相符。没有逐次记录，不能证明同一个读者持续占用 1.27 秒。每次复读也可能重新触发外部访问。operations.ts:233 的日志化发布另走钩子，不能重放。
5. win-reader-guards/implementation.patch 和工作区 packages/vault/src/rename.ts:10–40、write.ts:231、packages/vault/test/operations.test.ts:63–124 为第二次实验。另有 plugins/notes/test/domain-exposure.engine.test.ts:604 的断言差异。第零次直接 renameSync，之后才尝试按 DELETE 打开 stage，调用 FileRenameInfoEx，失败返回 false 再走 renameSync。两个原生失败点只保留布尔值，后续调用会掩盖第一现场。普通 fs.openSync(target, "r") 的实验直接调用 helper，未证明旧路径在该读者下必败。保护测试包含模拟 EPERM 和模拟 helper 返回 false，未覆盖实际失败栈。packages/kernel/src/dispatcher.ts:696–704 对普通异常只返回 INTERNAL 和关联 ID，apps/engine/src/boot.ts:746–766 未传可选 log，测试结束前需另留本地诊断。
6. Node 24.21.0 的 [libuv Windows 文件实现](https://github.com/nodejs/node/blob/v24.21.0/deps/uv/src/win/fs.c#L2171-L2178) 使用 MoveFileExW 覆盖。[错误映射](https://github.com/nodejs/node/blob/v24.21.0/deps/uv/src/win/error.c#L81-L154) 将 ERROR_ACCESS_DENIED 和 ERROR_PRIVILEGE_NOT_HELD 映射为 EPERM，直接的 ERROR_SHARING_VIOLATION 映射为 EBUSY。不能把 -4048 当成系统错误 32，也不能据此排除底层占用。[普通打开默认共享删除](https://github.com/nodejs/node/blob/v24.21.0/deps/uv/src/win/fs.c#L461-L474)。[微软重命名说明](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/ntifs/ns-ntifs-_file_rename_information)中 POSIX 标志允许保留旧目标句柄，仍须取得源的 DELETE 权限。[CreateFileW 共享规则](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew)也适用于暂存文件。

## 阻碍与接续

### 最小隔离实验与判断标准（仅供 Lead 后续执行）

1. **先分辨第二轮是否同错。** 保持 reader 补丁和隔离目录不变，单跑 MCP。先用 [Process Monitor](https://learn.microsoft.com/en-us/sysinternals/downloads/procmon) 按本次临时目录前缀过滤，保留所有进程对正式名、创建临时名和替换临时名的 CreateFile、SetRenameInformationFile 类事件、链接、清理、关闭、Result、ShareMode、PID/TID、时间与栈。不要只筛 node.exe 或失败事件。将返回码、笔记循环序号、关联 ID 和发布时间对应起来。若 627 失败时没有对应的替换失败，优先按业务错误或中断另查，不继续改 rename。
2. **脱离 Engine 做 A/B。** 在同一 D 盘临时根下每次使用全新子目录、相同相对路径和固定合成字节。A 用普通 wx 写旧文件后关闭，B 用 VaultFiles.write(expectedVersion=null) 建同样的文件。两组都立即用同一个 VaultFiles.write(expectedVersion=旧版本) 更新一次。无 watcher、网关、并发和显式读者。交替顺序，每组先做 10 次，记录每个首次失败和重试成功，不能只计最终返回。B 独有则再把 B 拆为普通硬链接加移除、独占改名两组，记录创建分支、清理结果、文件 ID 与链接数。两组均失败时先查共同的替换阶段。两组均未触发时再加单次服务转换和独立 Engine，最后加并发。未复现不能排除。
3. **只改变一个句柄条件。** 在相同基线上分别保持无读者、普通目标读者、目标读者不共享删除、暂存读者不共享删除。每组用不同的新文件分别走原始和新发布路径，在固定时间释放，核对旧句柄、新路径字节及失败后原件。若只有普通旧读者下旧路径失败而新路径成功，才支持旧读者假设。若打开 stage 申请 DELETE 即失败，目标替换标志无从生效。若打开成功而设置改名失败，核对目标属性、文件和目录权限、卷支持、参数及系统事件。若失败仅随某次后台访问出现，用重复关联与无该访问的对照确定归因。
4. 若事件仍不足，建议 Lead 仅在隔离夹具增加临时本地观测。记录 attempt、相对时间、源和目标匿名标识、各阶段成功与否、Node code/syscall、系统错误与耗时。CreateFileW 和 SetFileInformationByHandle 各自在失败时立即取 [GetLastError](https://learn.microsoft.com/en-us/windows/win32/api/errhandlingapi/nf-errhandlingapi-getlasterror)，最好在同一原生调用封装内完成，早于 CloseHandle、日志和回退。原 renameSync 由系统事件对应，不能在 JS catch 后补读线程错误。只记合成样本元数据，不输出正文、令牌和请求体。
5. 暂缓延长退避或扩大错误重试范围。保留原子替换、撤权和版本复核、暂存保护、失败撤回回执及日志化操作不重放。避免先删除目标、直接覆盖写、关闭系统防护或用重跑通过代替验收。若最终保留按句柄替换，需补真实发布路径下的正反例及失败清理，核对旧句柄仍可写入旧对象的影响。

### 未运行的验证

本轮遵守只读顾问边界，未执行任何测试、复跑、系统跟踪、隔离实验、安装、构建或其他验证。未修改源码、测试、业务报告、其他工作或 Git 提交，未派发、合并、推送或清理。具体系统错误、句柄持有方、过滤驱动、卷属性和 reader 两次失败的真实原因均待确认。

### 待 Lead 串行执行

按主树资源门槛，在 alignment-ui 逐项执行并在夹具清理前保存诊断。先采集第一条命令的现场。A/B 和句柄对照须按上面设计另备独立夹具，现有保护用例不能替代。

    $env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
    $env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
    pnpm exec vitest run plugins/notes/test/domain-exposure.engine.test.ts -t 'mcp domain exposure.*inbox conversion retains' --reporter=verbose
    pnpm exec vitest run plugins/inbox/test/service.test.ts -t '撤销处理后再次转换' --reporter=verbose
    pnpm exec vitest run packages/vault/test/operations.test.ts -t 'Windows|替换被暂时占用' --reporter=verbose
    pnpm exec vitest run plugins/notes/test/domain-exposure.engine.test.ts -t 'inbox conversion retains' --reporter=verbose

## Lead 验收


Lead 已核实顾问回执，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/06-inbox.md)。
