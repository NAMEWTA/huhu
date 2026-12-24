REQUEST_CHANGES

# A05 独立只读审查

- 审查者为 `t1gq`（`codex-review-2`），任务为 `t1gq/task01.md`。实施者为 `t1gn`，已对照 `task03.md`、`report03.md` 和 Lead 追加授权。
- 比较 `0169d534dabb672d5949a4e146a07b5797c412f2..89dd994a5b01b3be080db8205587f365b3b37e27`。基准为目标的直接父提交和合并基点。共 22 个文件，+1250 / −521。下列行号均指目标提交。范围外文件只用于追踪调用与回归影响。
- 依据为 A05 原票、spec 第二节、D-02 / K03、蓝图 B3 / B4 及第二节第 9 条、原型 `32a9bf4d` 的 `renderSafeView` 和 `lockSafeSync`、根 AGENTS.md。以下反例来自代码与现有用例的控制流分析，未运行产品或测试。

## 规格

### Blocker S1　跨进程导出仍在使用的密文可能被 GC 删除

`plugins/safe/src/engine/store.ts:160-177,324-345,464-495`、`packages/vault/src/vault.ts:197-227`、`apps/engine/src/boot.ts:268-275,293-306`、`packages/vault/src/package/package.ts:95-131`。

按真实根路径索引的 Map 只在同一进程的同一模块实例内共享。Vault 的 writer.lock 只约束写者，只读引擎可以同时打开该库。导出快照保存路径和哈希，压缩时才按路径读文件。

反例为无 Git、无同步配置的库。只读进程 R 已选入第 1 版对象，导出在读取该对象前让出执行。写进程 W 发布第 2 版，其 Map 中没有 R 的任务，旧对象仍满足单链接和认证检查，于是被删除。R 随后读取旧路径会失败。即使最终校验阻止发布坏包，GC 也已触碰在途导出引用，违反 K03。`plugins/safe/test/safe.test.ts:429-465` 的两个 VaultFiles 共用一个模块，覆盖不到这里。

需让导出占用对其他进程可见，或在无法排除读者时保留旧对象。用两个独立进程在快照选定后暂停导出，再发布新代，断言导出释放前旧对象始终可读，并核对导出与恢复结果。

### Major S2　已判定认证失败的清单仍可进入备份

`plugins/safe/src/engine/store.ts:141-145,176-177,336-348`、`plugins/safe/src/engine/safe.ts:82-98,238-244,289-293`、`plugins/safe/test/safe.test.ts:204-228,269-280`。

沿用第 269 行现有样例，修改空库清单的 revision 并更新文件校验和，保留原认证字段。解锁失败且同一引擎的 status 已返回 corrupt。此时调用 withSafePackageSnapshot，它新建 SafeStore，重新做结构、库 ID、文件校验和及版本检查，既读不到 Safe 实例记录的 damagedManifest，也不检查该清单已知的认证失败。空库仅需收录两个 JSON，回调仍能得到两条记录。`apps/engine/src/boot.ts:305-307` 核对的是所选文件哈希，无法发现这一错误。

这是 A05 应覆盖而仍未封闭的边界。新增三情形测试只用非法 JSON 代表清单损坏，未验证已知认证失败后的导出。应让快照入口拒绝已知损坏的对应版本，补测导出回调未进入、未生成包、修改被拒及原文件逐字节不变。保留正常锁定库的备份能力。

### Major S3　Web 清空操作比较的是最新密码，可能误清后来复制的其他文本

`plugins/safe/src/ui/PersonalWorkspace.tsx:666-683,808,875-887,902,947-953`、`plugins/safe/src/engine/safe.ts:452-477,599-604`。

页面复制账号密码 A 成功后只记录 canClear。另一已授权客户端将同一账号改为 B，用户从其他来源复制 B。原页面点击清空，重新授权读取到 B，剪贴板也是 B，于是写入空串并提示成功。该页面实际复制过的只有 A。反过来，若剪贴板仍是 A，页面又会误报内容已改变。此反例无需剪贴板读写并发。

保留操作时重授，同时将清空资格绑定到该次成功复制的内容或可确认的版本，无法确认时不写入。补测复制后账号变化且剪贴板分别为 A、B 的情况。`plugins/safe/test/personal-workspace.test.tsx:837-867` 仅在密码不变时改变剪贴板或拒绝权限。

### Major S4　离场锁定被引擎跳过后，界面持续显示正在锁定

`plugins/safe/src/ui/SafeModule.tsx:54-70,126-134`、`plugins/safe/src/ui/useSafeStatus.ts:35-46,59-74,105-139`、`plugins/safe/src/engine/index.ts:207-210`、`plugins/safe/src/engine/safe.ts:220-228,301-314`。

页面缓存 lockOnLeave=true，另一客户端关闭该策略且未改变会话代次。页面在下一次刷新前离开，按旧状态发送 leave。引擎复核到策略已关闭，直接返回，处理器仍返回成功，未递增代次也未发锁定事件。返回页面后的新 status 即使已明确为同代、未锁、策略关闭，pending 仍匹配该代。此时没有错误可重试，unlocked 为 false，五秒兜底也停止。直至外部改变代次，用户无法在该页继续操作。

应明确处理引擎跳过离场锁定的结果，用权威回读结束等待或提供可恢复操作，避免普通旧缓存解除锁定屏障。扩展 `plugins/safe/test/personal-workspace.test.tsx:499-552`，覆盖同代成功回执但策略已关闭的快返。

## 规范

### Major N1　同进程排队改变后，既有跨插件导出测试形成循环等待

`plugins/safe/src/engine/store.ts:160-177,324-325,358-361`、`plugins/mail/test/draft-attachments-engine.test.ts:21-23,51-90,139-149`、`apps/engine/src/boot.ts:272-275`。

该用例在同一进程、同一根目录启动读写两个 Engine。只读导出持有新队列并在 beforeExport 等待 resume。第 77 行等待写引擎更新账号，更新又排在该次导出之后。第 79 行只有写请求结束才放行导出。正常路径无法推进，超时退出也无法满足更新成功及导出 VERSION_CONFLICT 的原断言。这是新互斥范围带来的既有测试回归，与 S1 的进程间缺口分别成立。

请 Lead 协调 Mail 测试归属。同进程用例应先确认写入排队，放行导出后分别核对包内旧代与写入新代，独立进程覆盖 S1。保留对不连贯包及残留 partial 的检查。定向复验 `pnpm exec vitest run plugins/mail/test/draft-attachments-engine.test.ts -t "只读 Engine 不能发布在独立 Safe 写入后已不连贯的整库包"`。

### Minor N2　重命名后外壳仍保留失效选择器

`plugins/safe/src/ui/PersonalWorkspace.tsx:653`、`plugins/safe/src/ui/safe.css:172-179`、`packages/workbench/src/shell/shell.css:1796-1799`。

详情节点改用 safe-detail，插件已承接标题对齐及内边距。目标提交全仓搜索 hu-safe-detail 仅命中外壳旧规则，已无元素使用。按根 AGENTS.md 同批移除失效样式。该文件超出本轮实施者写入授权，请 Lead 协调清理。未据此判定存在视觉错位。

## 核对通过的部分与验证边界

- 原 `plugins/safe/src/engine/index.ts:138-151` 与目标 `:140-153` 逐行相同。访问判定、交付前复核和 reveal 范围保护均保留。`index.ts:76,165-186`、`personal.ts:71-73`、`safe.ts:521-527,590-593`、`plugins/safe/huhu-plugin.json:16,21,28` 的摘要声明、处理器与清单匹配，exposable 为 false，密码字段被剔除，只留 hasPassword。检索仍覆盖标题、网址、账号、手机、邮箱、标签和备注。
- 旧环读取器与旧环解锁成功测试已移除。仅旧环、混合环和无法解析的清单走损坏分支，未发现将其初始化为空库的路径。GC 限定前一份已认证清单，检查当前引用、类型及路径、祖先目录、文件身份和硬链接，遇 Git 或同步配置保留，清理异常不回滚发布。未发现由清单 ID 构造越界路径的入口。跨进程与认证失败例外见 S1、S2。
- 改密双框强度和相等校验均阻断提交，解锁输入仅在成功回执后主动清空。编辑草稿不带存量密码，保留、设置和清空分支独立，显隐及生成仅操作草稿。已接入 ConfirmDialog。未见密码写入 aria-label 或状态播报。桌面端沿用 `apps/desktop/src/main/index.ts:716-743` 的串行写入、计时器身份和文本核对，Web 拒权有失败提示。已按 Modern Web Guidance 查阅表单、自动填充、剪贴板、对话框及无障碍指南。
- `packages/workbench-app/src/workbench.tsx:86-99,191-193,257` 与 `plugins/safe/src/ui/useSafeStatus.ts:59-89` 在全局命令读取后和发送前核对当前引擎及插件可见性。已解锁视图在发送锁定前卸载，目录和显示请求有中止与代次隔离，定时兜底仅精确失效 safe.status。未拆解 PersonalWorkspace，未发现越界改动、新增 any、TODO 或兼容别名。
- Windows 只读执行 `git status --short --branch`、`git merge-base`、`git diff --stat`、`git diff --check`、`git show`、`git grep` 和行级比较。差异空白检查退出码 0。未修改源码、提交、派发或新开检出。实施者自报 91 项通过，未覆盖 N1。本轮未运行单测、E2E、构建、类型检查、真实剪贴板、跨进程复现或渲染取证，无本轮运行中验证。上述发现均为静态证据，未将预期超时计为已运行失败。

规格轴共 4 项，最高 Blocker。规范轴共 2 项，最高 Major。建议修复后针对新提交复审。

## Lead 验收

- 清单决定：`done`（采纳全部审查结论：S1 Blocker + S2/S3/S4/N1 Major + N2 Minor；已派发 `t1gn/task04.md` 逐项修复并补回归测试，授权同批删除 `packages/workbench/src/shell/shell.css` 失效 `.hu-safe-detail` 选择器，并复跑 `plugins/mail/test/draft-attachments-engine.test.ts` 验证 N1 闭环）。
