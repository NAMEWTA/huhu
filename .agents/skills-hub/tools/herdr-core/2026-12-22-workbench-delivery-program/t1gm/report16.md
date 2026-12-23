REQUEST_CHANGES

# A11 第 3 轮独立只读复审

**B2.1 通过。B2.2 的原始反例已修复，但工厂返回前改写元组成员仍会漏检，阻塞合并。** 当前仓库十份清单均通过。下述反例仅在内存构造，未发现当前插件已发生同类漂移。

目标为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1` 的 `feat/a11-builtin-registry-and-boot-split`。复核 `82e6c4320fbef02ee5abc9ac49836d8b9409b4e0..63f0d8482ada03a5aca3ca7e4860ae4768f66fca`，单提交，仅校验脚本与对应测试两个文件，+239 / −24。目标树 `917b430eb9b9b5506e76012b443d162b9b610776` 与实施回执一致。以下行号指目标提交，另有标明的内存夹具除外。

## Blocking

### B2.2　工厂返回前对局部元组成员的写入和逃逸未检查

`scripts/check-plugin-manifests.mjs:64–67,78–85,214–230` 追溯工厂返回值时，`value(returns[0].expression, seen)` 会把局部 `const defs` 还原为数组字面量。第 66 行的稳定性检查覆盖对象、条件表达式和内核原样返回的定义，漏掉了数组。第 84 行检查的是调用方解构出的 `cap`，看不到工厂内部对 `defs[0]` 的写入。测试 `apps/engine/test/plugin-manifests.test.mjs:227–231` 只覆盖解构后写入。

**独立复现。** 将 `plugins/homecli/src/engine/dispatch-capabilities.ts:59–77` 的第一个定义在内存中改为以下结构。保留原第 60–76 行的整个 `def({...})`，包括 schema 和 handler。示例省略这部分字段。

```ts
function makeCaps() {
  const defs = [def({ ...internal, name: "homecli.workspaces.targets", /* 原有其余字段 */ })] as const;
  defs[0].name = "homecli.workspaces.targets.changed";
  return defs;
}
const [cap] = makeCaps();
api.defineCapability(cap);
```

按 HomeCLI 的 tsconfig 检查完整内存副本，语法和语义诊断均为 0。`packages/kernel/src/capabilities/define.ts:39–40,83–86` 的 name 可写，def 原样返回对象。`packages/kernel/src/context.ts:205–208` 将传入对象交给注册表，注册点收到的是改写后的名称。

独立用文件读取探针仅替换上述源码一次，重新执行完整 `readDeclarations()` 与 `checkPluginManifests()`。提取器仍输出 7 个 HomeCLI 私有能力、总数 659，包含原名称。注册点在内存副本第 81 行，未报错。

| 校验输入 | 实测结果 |
| --- | --- |
| 未改写的源码与清单 | 返回 0 |
| 工厂改名，清单保留原名称 | 返回 0，静默放行漂移 |
| 同一工厂，清单改为实际注册名 | 返回 1，误报原名称缺失、新名称多余 |

另将工厂内写入换成 `mutate(pair)` 的最小提取夹具，也得到初始名称。工厂含条件提前返回及末尾返回时，第 82 行只收集顶层 return，独立夹具同样只取末尾名称。上述路径均无法证明唯一且稳定的注册名。

**建议收口。** 只接受能证明唯一返回、成员未改写且未逃逸的元组。可先保守限定为直接返回的数组字面量，剥离透明包装，遇到间接数组、未知调用或额外返回路径就在注册行拒绝。现有 SSH 工厂在 `plugins/ssh/src/engine/import/capability.ts:210` 直接返回 `[previewCapability, confirmCapability] as const`，调用点为 `plugins/ssh/src/engine/index.ts:615–617`。保留其正例，补充返回前改名、未知函数接收元组、条件提前返回的反例，断言注册点 `file:line`。

## 已通过的复核项

- **B2.1。** `scripts/check-plugin-manifests.mjs:125–209,232–240` 按符号跟踪方法引用，先发现调用再按源码顺序提取。独立重放 `apps/engine/test/plugin-manifests.test.mjs:93–114` 的 7 组真实 HomeCLI 源码替换。每组均与原始 7 项的名称和顺序完全一致，完整清单返回 0，移除目标后只报 `homecli.capabilities: missing homecli.workspaces.targets` 并返回 1。覆盖括号、类型包装、局部与解构别名、计算键和多级别名。第 179–199 行 17 组未知实参与不安全引用均在夹具第 3 行报错。
- **B2.2 已修部分。** 第 206–221 行 12 组局部对象写入和逃逸均在注册行第 4 行拒绝，包括首轮 `cap.name = chooseName()`。另测带括号、非空断言和类型断言的写入、循环赋值、Reflect.set 及别名转交，均拒绝。普通属性读取通过。
- 16 组清单快照变异均命中预期诊断并返回 1。B1、B3 生产实现未改动。前轮 B3 多前置恢复建议不属本轮范围。本轮未发现其他独立阻塞项。

## 只读范围及实际验证

Windows PowerShell，Node v24.21.0。对照 `t1gm/task16.md`、`t1gm/report15.md`、`t1gn/task16.md` 和 `t1gn/report16.md`。目标检出前后干净。

- 使用 `git status --short --branch`、`git rev-parse`、`git log --oneline`、`git diff --stat`、`git diff --numstat`、`git diff -U1`、`git show`、`git grep` 及 `Get-Content`。`git diff --check` 对增量和 `808706820..63f0d8482` 均通过。
- 通过共享槽位串行运行 `node --check scripts/check-plugin-manifests.mjs`、`node --check apps/engine/test/plugin-manifests.test.mjs`、`node scripts/check-plugin-manifests.mjs`，均退出 0。原始校验输出 10 插件、659 能力、零漂移。槽位包装器有 DEP0190 提示。
- `node --permission --allow-fs-read=* -` 直接调用提取器和 TypeScript Compiler API，仅对 HomeCLI 内存副本取定点诊断，不发射文件。`node --import=data:… scripts/check-plugin-manifests.mjs` 在进程内重放夹具及完整清单校验，未改磁盘源码或清单。
- 实施方回执记录最终 Vitest 65 通过、0 失败、0 跳过。本次独立复审未启动 Vitest、格式化、lint、全仓类型检查、构建或 E2E。无仍在执行的复审任务。
