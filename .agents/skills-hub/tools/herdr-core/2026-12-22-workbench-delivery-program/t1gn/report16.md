# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- 任务 — `t1gn/task16.md`，A11 第 2 轮返修
- 复审依据 — `t1gm/report15.md` 的 B2.1、B2.2
- 回执 — `t1gn/report16.md`
- 工作树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`
- 分支 — `feat/a11-builtin-registry-and-boot-split`
- 父提交 — `82e6c4320fbef02ee5abc9ac49836d8b9409b4e0`
- 追加提交 — `63f0d8482ada03a5aca3ca7e4860ae4768f66fca`
- 结果 — done，待独立复审和 Lead 验收。

## 变更范围

仅修改 `scripts/check-plugin-manifests.mjs` 与 `apps/engine/test/plugin-manifests.test.mjs`。未修改插件实现或清单、内核、UI、格式配置。复审通过的 B1、B3 保持原状。复审另提的 B3 多前置连续注销后逐个补回问题不在本次授权范围内。

## B2.1 注册方法追踪

- 通过 TypeScript AST 剥离括号、as、satisfies、非空与尖括号断言。按声明符号核对每个局部 const 引用，覆盖属性、字符串下标、解构和多级别名。区分同名遮蔽、纯类型引用及 @huhu/kernel 辅助函数，不重复计数。按原始调用顺序输出。
- 对每次可核验的调用提取能力名。无法静态判断的调用参数在调用点报错。方法交给未知函数、存入可变绑定或对象、导出、返回、bind 或无法解析 API 计算键时均拒绝，错误包含文件和行号。
- 在真实 HomeCLI 派遣源码内存副本上逐一验证括号调用、直接别名、解构别名、计算键加多级别名及组合类型包装，连同原来的两种属性名改写共 7 组。每组都提取完整 7 项私有能力，原清单返回 0，从副本移除目标后仅报 `homecli.capabilities: missing homecli.workspaces.targets` 并返回 1。未写回真实源文件或清单。

## B2.2 定义对象写入和逃逸

- 追溯局部定义时检查同一绑定的运行时引用，沿 const 别名与内核原样返回对象的辅助函数继续追踪。来自工厂返回元组的局部绑定同样检查。保留可证明安全的属性读取和注册，同名局部变量的写入不影响其他作用域。
- 点号、方括号、删除、复合及解构赋值、闭包写入、改写其他属性、Object.assign、未知调用、别名和返回值逃逸等反例均拒绝复用初始名称。审查示例的 `cap.name = chooseName()` 使第 4 行注册报错 `plugins/homecli/src/engine/fixture.ts:4: cannot statically resolve api.defineCapability name`。该静态检查对不能证明安全的写法保守报错，不激活插件或调用处理函数来推断名称。

## 验证记录

Windows 11 Pro、Node v24.21.0、Vitest 3.2.7。使用指定槽位逐项串行执行。工作树差异对应 Git 树 `917b430eb9b9b5506e76012b443d162b9b610776`。每次验证前和运行中检查物理内存和卷空间，抽查可用内存约 32.9–34.1 GiB，C 盘约 42.8 GiB 可用、使用 82%，D 盘约 247.8 GiB 可用、使用 73.4%，NTFS 不提供 inode 使用率。

```powershell
$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'
$env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'
$targets = @('apps/engine/test/plugin-manifests.test.mjs', 'scripts/check-plugin-manifests.mjs')
node "$slot\with-verify-slot.mjs" -- node node_modules/oxfmt/bin/oxfmt --write @targets
node "$slot\with-verify-slot.mjs" -- node node_modules/oxfmt/bin/oxfmt --check @targets
node "$slot\with-verify-slot.mjs" -- node node_modules/oxlint/bin/oxlint -c oxlint.json --format json @targets
node "$slot\with-verify-slot.mjs" -- node scripts/check-plugin-manifests.mjs
node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run apps/engine/test/plugin-manifests.test.mjs
```

- 首轮复现 27 通过、30 失败。真实源码加括号或改别名后漏掉 1 项，未知方法使用及被改写的定义未报错。修复后 57/57 通过。
- 补充边界用例后 62 通过、2 失败，原因是别名与直接调用混排时顺序改变，以及本地初始化的 api 使用未知计算键时漏检。分离方法追踪和按源码顺序提取、检查 API 接收者后 64/64 通过。再补工厂元组解构后改写的反例，首次 64 通过、1 失败，随后将该路径纳入同一绑定检查。
- 最终单文件 Vitest 65 通过、0 失败、0 跳过，退出 0，耗时 11.51 秒。`node scripts/check-plugin-manifests.mjs` 退出 0，10 个内置插件、659 项能力，零漂移。两个改动文件的 oxfmt 写入与复查均退出 0，oxlint 105 条规则、0 诊断、退出 0。
- 非阻断提示为槽位子进程的 Node DEP0190 与 Vitest workspace 弃用提示。未运行全仓格式化、构建、类型检查、全仓 lint、全套测试或 E2E，整合门禁由 Lead 执行。
- 提交前核对仅暂存上述两个文件，`git diff --cached --check`、提交后 `git diff --check HEAD^ HEAD` 和 `git diff --check` 均通过，提交树与暂存树相同。`git status --short` 无输出。未推送，没有本轮仍在执行的验证或遗留 Vitest 进程。

## Lead 验收
