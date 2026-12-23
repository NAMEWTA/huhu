# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- 任务 — `t1gn/task17.md`，A11 B2.2 顾问方案
- 依据 — `t1gv/report01.md`
- 回执 — `t1gn/report17.md`
- 工作树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`
- 分支 — `feat/a11-builtin-registry-and-boot-split`
- 父提交 — `63f0d8482ada03a5aca3ca7e4860ae4768f66fca`
- 追加提交 — `064676183e4079acd23d28c24144c683cad50163`
- 结果 — done，已本地提交，工作树干净，待独立复审和 Lead 验收。

## 变更与行为

- `plugins/ssh/src/engine/import/capability.ts` 将工厂改为 `registerHostImport(api: HuhuApi, …): void`，从 `api.vault` 取 `files`。保留预览和确认共用的闭包、密钥、两次 `bindCapability`、授权及变更回调，在原函数末尾依序注册预览和确认。输入、输出、选中项写入和失败重试语义不变。
- `plugins/ssh/src/engine/index.ts` 在原位置调用一次 `registerHostImport`，保留 `entity.changed` 通知。已移除旧函数、元组解构和外层两次注册。仓库检索未发现 `hostImportCapabilities` 的其他调用或测试导入，未留兼容入口。SSH 两项沿用原有描述符。
- `scripts/check-plugin-manifests.mjs` 删除工厂返回元组的追溯。`value()` 遇数组解构绑定即返回 `undefined`，包括未改写的字面量元组。`stableDefinition` 沿局部别名检查原始对象，仅放行能证明为自有非访问器数据属性的读取。按属性覆盖顺序核对，拒绝访问器、无法确定的属性及可能触发访问器的展开。解析计算键只接受字符串字面量或可追溯的常量，避免重入同一对象的稳定性检查。保留方法别名发现、私有处理器提取和描述符去重。
- `apps/engine/test/plugin-manifests.test.mjs` 核对真实 Engine 中 `tasks.receipts.consume`、`ssh.hosts.import.preview`、`ssh.hosts.import.confirm` 各出现一次。保留十插件核对、HomeCLI 七项私有处理器及移除清单项失败、`alias.name` 安全读取正例。表驱动覆盖 11 个反例，全部断言 `plugins/homecli/src/engine/fixture.ts:4: cannot statically resolve api.defineCapability name`。

## 失败与修复依据

1. 在原实现上先运行清单测试，74 例中 65 通过、9 失败。字面量元组、返回前改写 `defs[0].name`、传给 `mutate(defs)`、条件早退，以及直接读取 getter、别名下标读取 getter、对象展开读取 getter、未知属性和未知计算键均未按要求报错。原有解构后写入反例通过。删除元组推断并收紧读取后 74/74 通过，SSH 3/3 通过。
2. 追加用定义对象自身作计算键的反例。一次带空格的 `-t` 过滤经串行包装器转发后被拆为多个参数，误收集了其他测试文件，已停止该次运行，未将其计入验收。随后仅按清单测试文件运行，75 例中 74 通过、1 失败，`void cap[cap as unknown as string]` 触发 `Maximum call stack size exceeded`。分开字符串解析和定义稳定性检查后，该例按注册行报错。最终按文件串行复跑如下。

## 最终验证

平台为 Windows 11 Pro，Node v24.21.0、pnpm 12.10.1、Vitest 3.2.7。验证对象为上述提交对应的四文件差异，提交树 `978d3b151c61eb7a1be8560e1facbc6c4bd3d41f`。全程经共享槽位逐项运行，每次一个测试文件。各项启动前及运行中复核资源，末次复核可用内存 33.9 GiB，C 盘可用 42.8 GiB、使用率 82.0%，D 盘可用 247.8 GiB、使用率 73.4%。NTFS 不提供 inode 用量，TEMP/TMP 位于 `D:\Document\code\huhu\temp\win-tmp`。

```powershell
$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'
$targets = @('apps/engine/test/plugin-manifests.test.mjs','plugins/ssh/src/engine/import/capability.ts','plugins/ssh/src/engine/index.ts','scripts/check-plugin-manifests.mjs')
node "$slot\with-verify-slot.mjs" -- node node_modules/oxfmt/bin/oxfmt --write @targets
node "$slot\with-verify-slot.mjs" -- node node_modules/oxfmt/bin/oxfmt --check @targets
node "$slot\with-verify-slot.mjs" -- node node_modules/oxlint/bin/oxlint -c oxlint.json --format json @targets
node "$slot\with-verify-slot.mjs" -- node scripts/check-plugin-manifests.mjs
node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run apps/engine/test/plugin-manifests.test.mjs
node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run plugins/ssh/test/directory.test.ts
```

| 项目 | 最终结果 |
| --- | --- |
| oxfmt / oxlint | 4 文件格式通过，105 条规则，0 条诊断 |
| 真实清单 | `check-plugin-manifests: 10 builtins, 659 capabilities, no drift` |
| Engine 清单单测 | 75/75 通过，含上述正反例 |
| SSH 目录单测 | 3/3 通过。通过 Engine HTTP 验证主机搜索、整理和重开资料库，并发写入及入口授权，导入预览和确认仅创建所选主机、分组失败后按原身份重试。 |
| Git | `git diff --cached --check`、`git diff --check HEAD^ HEAD`、`git diff --check` 通过。仅上述四文件，+63 / −36，`git status --short --branch` 仅有目标分支行。 |

最终定向验证共 78 例通过，0 失败、0 跳过，无仍在执行的验证或本次 Vitest 残留进程。包装器的 Node DEP0190 和 Vitest workspace 弃用提示仍在，最终各命令退出码均为 0。未修改 `.oxfmtrc.json`，未运行全仓格式化、全仓 lint、typecheck、构建、打包、knip、全量单测或 E2E。未推送。

## Lead 验收
