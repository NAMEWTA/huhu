REQUEST_CHANGES

# A11 第 2 轮独立只读复审

- 目标为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`，分支 `feat/a11-builtin-registry-and-boot-split`。
- 复审 `309eb5c355f487ba59404b94e3717aa80c6a3b32..82e6c4320fbef02ee5abc9ac49836d8b9409b4e0`，单提交 5 文件，+358 / −58。父提交及目标树 `c7e78aceb77d2bd7943c0b625b265128401ab133` 与实施回执一致。全范围 `808706820..82e6c4320` 为 24 文件。
- **B1 通过。B2 原始引号反例已修复，仍可静默漏检，阻塞合并。B3 指定启停与级联清理用例通过，多前置同时撤下后的恢复另列建议。** 现有十插件原始清单通过，以下反例均只在内存构造。行号指目标提交。

## Blocking

### B2.1　给注册方法加括号后，整次私有注册被跳过

`scripts/check-plugin-manifests.mjs:106–120` 直接判断 `node.expression` 是属性访问或元素访问。遇到括号表达式时，`method` 为 undefined，既不提取，也进不了第 112–115 行的错误分支。对方法取局部别名后也会绕过此判断。

独立复现使用完整 `readDeclarations()` 和 `checkPluginManifests()`。只在读取 `plugins/homecli/src/engine/dispatch-capabilities.ts:59–77` 的内存副本时，将第一次 `api.defineCapability(` 改为 `(api.defineCapability)(`，不改参数、处理器或名称。替换命中一次。

| 源码与清单 | 提取总数 | 校验结果 |
| --- | ---: | --- |
| 原始源码、原清单 | 659 | 0 |
| 方法加括号、原清单 | 658 | 1，误报 `homecli.capabilities: extra homecli.workspaces.targets` |
| 方法加括号、从清单删去该项 | 658 | 0，遗漏真实注册 |

另用同一实际源文件测试 `const register = api.defineCapability; register(...)` 及解构别名，两者均只提取 6/7 个私有能力。原方法与字符串下标访问均提取 7/7。`packages/kernel/src/context.ts:205–208` 的方法通过闭包注册，不依赖 this。将动态参数传给 `(api.defineCapability)(runtimeDefinition())` 也只返回空数组，缺少任务要求的文件和行号。

建议在识别调用目标前剥离括号等透明包装，跟踪可证明的局部绑定。无法判定的注册方法引用应给出位置并使检查失败。补充等价调用保留原清单通过、删除目标必失败、未知实参带行号失败三类断言。

### B2.2　直接调用时，已改写的对象仍沿用初始名称

`scripts/check-plugin-manifests.mjs:50–56,74–89,91–105` 对 const 变量一路回溯到初始化表达式，未检查注册前对对象属性的写入。`packages/kernel/src/capabilities/define.ts:39–40` 的 name 可写。以下函数作为 HomeCLI 的内存夹具，直接使用原方法，未使用别名。

```ts
function registerAnother(api: HuhuApi, definition: import("@huhu/kernel").CapabilityDefinition, chooseName: () => string) {
  const cap = { ...definition, name: "homecli.original" };
  cap.name = chooseName();
  api.defineCapability(cap);
}
```

实际提取结果为 `[{ plugin: "homecli", id: "homecli.original" }]`，没有抛错。运行时名称由 `chooseName()` 决定，清单保留初始名即可掩盖漂移。把此夹具、括号调用和局部别名放入 HomeCLI 原文件的内存副本，按插件 tsconfig 取该文件的语法与语义诊断均为 0。

建议只在可证明注册点名称未被覆盖时复用初始化值。至少对可见的 `cap.name = …` 写入补负向测试，无法确定最终值时按注册点 `file:line` 失败。B2.1 与 B2.2 都属于本轮要求的“不可解析不得静默放行”。

## 通过项与证据

- **B1。** `packages/contracts/src/builtin-plugin-meta.ts:12–19,37–61` 保持零导入，十插件硬依赖均为空。图遍历按依赖先行，检查自依赖、未知目标和环路径。`scripts/check-plugin-manifests.mjs:231–240,255` 将缺省硬依赖归为空数组后对照元数据，另行比较可选依赖。独立重放 `apps/engine/test/plugin-manifests.test.mjs:27–87` 的 16 个快照变异，16/16 返回 1 并命中各自预期诊断，包括 nonexistent、自依赖、额外 Safe 和 Tasks → HomeCLI → Tasks。原始互相可选的插件通过。
- **B2 已修部分。** `apps/engine/test/plugin-manifests.test.mjs:89–134` 直接经过源码提取。独立复查 HomeCLI 的字符串键及无插值模板计算键，均提取 7 项，包含目标。直接方法调用中的动态函数、插值模板、未知键、可能覆盖名称的展开及未知工厂，5/5 均报 `plugins/tasks/src/engine/fixture.ts:3`。
- **B3。** `packages/workbench-app/src/builtin-ui-registry.ts:24,40,86–147,161–186` 按拓扑启动，不扩大宿主选择，按实际激活逆序释放，清理异常聚合，失效加载结果丢弃。`packages/workbench-app/test/builtin-ui-lifecycle.test.tsx:121–232` 明确先登记 dependent，覆盖前置失败、未知目标、环、监听移除及单前置替换。独立使用真实登记类，按 L、D、P 登记，L 依赖 D，D 依赖 P。撤去 P 的启用选择、进入 pending、removePlugin(P)、调用 P 注销器四种路径均为 `+P +D +L −L −D −P`。D 释放抛错后仍完成清理，四次均聚合报错、可见命令归零、迟到加载返回 undefined。单独补回 P 可恢复三项。

## Non-blocking

**B3 多前置连续注销后无法逐项补回。** 同一三层链保持原选择，依次注销 P、D，保留已登记但停用的 L。先补 P 报 `L.dependsOn: unknown plugin D`，先补 D 报 `D.dependsOn: unknown plugin P`，重试 P 仍失败，命令数保持 0。`builtin-ui-registry.ts:68–83,86–96,104–116` 在每个选中条目重登记时立即校验全部选择，失败回滚本次登记，缺项无法逐步填回。当前十插件无硬依赖，本轮要求的单前置恢复已通过。建议在支持多插件热替换前明确批量登记或重置选择的边界，保留正式激活时的未知依赖拒绝。

## 只读命令与范围

Windows PowerShell，Node v24.21.0。对照 `t1gm/task15.md`、`t1gm/report14.md`、`t1gn/task15.md` 和 `t1gn/report15.md`。核查全部 5 个返修文件及相关 Kernel、Workbench、HomeCLI 调用点。

- `git status --short --branch`、`git rev-parse`、`git log --oneline`、`git diff --stat`、`git diff --name-only`、`git show`、`git grep`、`Get-Content`、`Select-String`。两范围 `git diff --check` 均通过。
- 通过共享 `with-verify-slot.mjs` 串行执行 `node scripts/check-plugin-manifests.mjs`，退出 0，10 插件、659 项。用 `node --import=data:… scripts/check-plugin-manifests.mjs` 仅在进程内加载探针，重放快照、真实源码读取及登记类行为。保留槽位包装器 DEP0190 告警。
- `node --permission --allow-fs-read=* -` 调用提取器及 TypeScript Compiler API，按各包 tsconfig、noEmit 定点检查返修的 3 个 TS/TSX 文件与桌面配置、Contracts 入口、Workbench 入口及登记表测试，合计 7 个仓库文件，无语法或语义诊断。另检查上述 HomeCLI 内存夹具。
- 未改目标检出，未运行 Vitest、CSS 脚本、全仓类型检查、格式化、lint、构建、打包或 E2E。实施方报告的 4 文件 49 通过、0 失败、0 跳过仅作旁证，未计入本次独立执行。无仍在运行的复审任务。
