# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task05.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task05.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report05.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\05-safe-master-pw-gc-and-legacy-removal.md`（Lead 独占维护）
- 执行结果 — done（待独立复审及 Lead 验收）

## 成果与运行指针

按照 [A05 独立复审](../t1gq/report02.md) 与 [task05](task05.md) 完成 S1、S3、S4 返修。上轮交付见 [report04](report04.md)，其中跨进程依赖同一临时目录的限制已解除。本轮未修改 Lead 的业务验收报告。

- 工作目录为 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支为 `feat/a05-safe-master-pw-gc`。
- 单一追加提交 `75524269460ca10585619eef45ae0996de00375f`，直接父提交 `9327d60c97191208b232e97d261d99f5340505e5`。7 个文件，新增 142 行、删除 26 行。已核对暂存范围，`git diff --cached --check`、`git diff --check HEAD^ HEAD` 均通过，提交后 `git status --short` 为空。未推送。
- 写入范围为 `plugins/safe/README.md`、`src/engine/export-lease.ts`、`src/ui/PersonalWorkspace.tsx`、`src/ui/clipboard-proof.ts`、`test/safe.test.ts`、`test/personal-workspace.test.tsx`（后五项均在 Safe 插件内），以及 `tests/e2e/shell.spec.ts` 第 1001 行。未改 K03 访问判定与 reveal 前后复核、锁定引擎契约、Mail、依赖锁文件或其他工作流。

### 修复和证据

**S1　跨环境导出租约**

`leaseDirectory` 仅以 `os.userInfo().homedir` 的真实路径定位账户缓存。Windows 使用 `AppData/Local`，macOS 使用 `Library/Caches`，Linux 和其他系统使用 `.cache`。其下按 `huhu/safe-export-leases/<真实库根路径的 SHA-256>` 分库。注册前检查库内路径、已有目录的写入与访问权限、路径组件类型，拒绝通过符号链接或目录联接进入库内。无法确认租约状态时，写者仍可发布并保留旧密文。保留同进程计数、独立写入、导出结束时释放租约及非递归移除空子目录的行为。README 已同步。

`safe.test.ts` 为只读子进程的 `TEMP`、`TMP`、`TMPDIR`、`HOME`、`USERPROFILE` 分别建立五个独立库外目录。父进程从账户缓存读到唯一租约并核对 PID，发布 v2 后 v1、v2 都存在。`export-reader.ts` 恢复后读取 v1 并验证 SHA-256，退出码为 0。空租约子目录已移除，发布 v3 后只保留 v3。另覆盖用户信息查询失败、用户目录在库内、缓存路径被文件占用、缓存链接到库内四种情况，均拒绝导出，保留原库目录内容及独立发布前的密文。

**S3　待决剪贴板摘要**

`PersonalWorkspace.tsx` 在发起 Web 复制时登记一次性中止清理。写入被拒时通过已有 `finally` 中止，锁定或卸载也会触发清理。未交付的摘要即使稍后才完成，也会交给 `clearClipboardProof` 清零。只有成功交给 `setProof` 后才移交给组件清理。`clipboard-proof.ts` 在调用摘要接口后清零编码工作缓冲区，计算期间中止或计算失败时清零盐。保留无 Web Crypto 时的降级、重新授权与原复制内容核对。前端已按 Modern Web Guidance 执行 search、retrieve 和回查。

组件测试直接检查 16 字节盐和 32 字节摘要。写入待决时锁定，在放行写入前已全部归零。拒权时全部归零并显示失败反馈。卸载时先检查盐已归零，放行迟到的摘要后再检查全部 48 字节。

**S4　锁定回执与反馈**

`tests/e2e/shell.spec.ts:1001` 仅将业务回执断言切换到 `{ locked: true, generation: expect.any(Number) }`，后续草稿清敏、错误解锁、回读等断言全部保留。全局命令组件测试明确返回 `{ locked: true, generation: 36 }`，要求出现且仅出现一次「保险箱已锁定」成功反馈，并验证断开连接后迟到状态不再触发锁定或反馈。未补旧字段。

### 验证记录

Windows，Node.js v24.21.0，Vitest 3.2.7。验证对象为上述父提交上的本次差异，最终提交包含相同改动。逐次预检并经共享验证锁逐文件串行执行。末次可用物理内存 34.0 GiB，C 卷可用 43.1 GiB、使用率 81.8%，D 卷可用 249.3 GiB、使用率 73.2%。NTFS 无 inode 统计。

以下 `$File` 每次取表中一个文件，`$targets` 为本轮全部 6 个 TS/TSX 文件。

```powershell
$env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'
$env:GIT_CEILING_DIRECTORIES = 'D:\Document\code\huhu\temp'
$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'
$env:Path = "$slot\bin;$env:Path"
node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run $File
node "$slot\with-verify-slot.mjs" -- node node_modules/oxlint/bin/oxlint -c oxlint.json --format json @targets
```

| 定向文件 | 最终通过 / 总数 |
| --- | ---: |
| `plugins/safe/test/safe.test.ts` | 38 / 38 |
| `plugins/safe/test/personal-workspace.test.tsx` | 44 / 44 |
| `plugins/safe/test/safe.engine.test.ts` | 3 / 3 |
| `plugins/mail/test/draft-attachments-engine.test.ts`（原文件只读复验） | 8 / 8 |
| **合计** | **93 / 93** |

- 首次运行新断言时，存储测试 31 过 6 败，父进程在账户缓存读取子进程租约遇 `ENOENT`，旧实现也未按用户目录异常拒绝导出或保护密文。切换账户缓存并增加目录链接用例后 38 项通过。
- 组件测试首轮 40 过 4 败，三条未交付路径的盐均未清零，全局锁定因旧 mock 返回 `undefined` 而收到访问 `locked` 失败的错误反馈。修复后 44 项通过。
- Mail 原用例「只读 Engine 不能发布在独立 Safe 写入后已不连贯的整库包」通过。定向 Oxlint 检查 6 文件、105 条规则，0 条诊断。运行中见 Node DEP0190 与 Vitest workspace 弃用提示。
- 最终失败 0、跳过 0、仍在执行 0。按职责未运行 Playwright、真实系统剪贴板、桌面应用、构建、打包、全仓检查或截图取证。macOS、Linux 分支未在本机实跑。

## 阻碍与接续

无实施阻碍。租约保护范围是同一操作系统账户、同一可见账户缓存及 PID 空间。Web 剪贴板的读取、核对和写入仍由浏览器分步完成。组件测试核对应用持有的缓冲区，不能验证系统剪贴板内部存储。

请 Lead 在隔离环境按单 worker 串行验收。`tests/e2e/shell.spec.ts` 运行「保险箱：多账号创建、编辑、显隐与锁定清除」。`tests/e2e/workflows/safe-tags.spec.ts` 本轮重点如下。

- 保险箱复制所选账号，连续复制不误清，剪贴板拒绝有反馈且锁定拦截迟到复制
- 保险箱离场当帧清除明文，锁库回执前快返也无法复用会话
- 保险箱离场后另一客户端关闭锁定策略，快返收到同代跳过回执才恢复操作
- 保险箱改密校验与回读，在工作台使用全局命令锁定

同一工作流 spec 的其余 A05 回归用例为以下六项。

- 保险箱操作同排，行内编辑独立于选中项，账号字段顺序与回读
- 保险箱标签：复用、随条目保存、改名变色、冲突和解除关联
- 保险箱标签：多标签交集、账号命中、无标签及锁定清除
- 保险箱条目行：直接删除先确认，取消保留条目，确认后行高收起，锁定后明文清空
- J14 初设、错误解锁与访问记录只使用隔离的演示库
- J14 追加移除、网址校验、第二账号三种密码处理与相邻账号选择

## Lead 验收

- 清单决定：`done`（独立终审 `t1gq/report03.md` 结论 `APPROVE`；已双亲合入整合分支 `feat/workbench-delivery-integration` `1a4595a7e`，`wt-slot-1` 回收复用至下一票 A07）。
