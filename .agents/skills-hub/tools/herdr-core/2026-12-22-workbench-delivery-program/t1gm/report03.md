# A03 返修独立复审回执

**APPROVE**　[首轮 S1 和 N1](report01.md) 均已关闭。未发现 Blocker 或 Major，另有 1 项非阻塞 Minor。局部同名函数存在可复现的误报，当前仓库没有受影响的调用，合同包放行正常。

## 复审范围

- Windows，`HC_TERMINAL_ID=t1gm`，`hc get t1gm` 对应 `codex-review-1`。已核对 [topic.md](../topic.md)、[manifest.tsv](../manifest.tsv) 和 [task03.md](task03.md)，派发为 `t1gm / task03.md / active`。实施者为 `t1gn`。
- 仅审 `9c14719d1981e93cc4c66a0ae7210668e8157e3a..49ddd7f7f3af22f555f505014f20da2c78e89ad8`。合并基点和直接父提交均为起点。只读对照的 `wt-slot-1` 位于 `feat/a03-shared-ui-primitives`，HEAD 与目标提交一致，复核前后工作区干净。以下行号均指目标提交。

## 规格轴

### S1 · 原 Major 已关闭

`oxlint.json:2–8,47–51` 注册插件并仅在插件 engine 和 shared 下启用。`scripts/lint-plugin-boundaries.mjs:12–22` 检查直接 require 的首个参数和 TSImportType 的 source，精确匹配 UI 根包或带斜杠的子路径。字符串与无插值模板均覆盖。静态导入、转出、动态导入和 TS 导入赋值继续由内置规则负责。

独立使用目标检出的 Oxlint 1.93.0 及生产配置，经 `with-verify-slot.mjs -- node -` 串行启动 `node node_modules/oxlint/bin/oxlint --lsp`，用 `textDocument/didOpen` 发送内存样例，按文件、行号和诊断代码核对。未保存样例。沿用首轮的 Versioning engine TS、Automations shared TS 和 HomeCLI engine CJS 路径，增加 shared CJS 与插件 UI 对照。

| 首组样例 | 实测 |
| --- | --- |
| 两层 TS 和 CJS 的直接 require，覆盖 UI 根、controls、嵌套子路径无插值模板 | 12/12 各报一次新规则 |
| 两层 TS 的根、controls、嵌套子路径内联类型和 typeof import | 8/8 各报一次新规则 |
| 运行时动态导入、TS 导入赋值和静态转出 UI | 8/8 各报一次内置规则，新增规则未重复报错 |
| contracts 的 vault-time、git-history，覆盖 require、动态导入和内联类型 | 16/16 放行 |
| 相似包名 `@huhu/ui-kit`、对象成员调用、插件 UI 层 | 无误报 |

`scripts/check-lint-rules.mjs:40–45,97–110` 增加 6 个单独样例和 24 个组合样例。第 147–153 行按诊断清单逐项比较，重复报错也会失败。第 157–162 行单独移除新规则做反证，之后重新读取原配置。上述计数为独立探针结果，同名局部函数反例单列于下。

### N1 · 原 Minor 已关闭

`packages/ui/src/components/KeyValueGrid.tsx:25–33` 仅在 `truncate && !copyable && !action` 时给值设置 `tabIndex=0`。非截断、已有复制按钮或行内操作的值不增加 Tab 停靠点。完整文本、title、复制值和行内操作均保留。

`packages/ui/src/styles/components/shared-fields.css:13–16,31–40` 的省略仅在支持悬停的精细指针设备且行内没有焦点、未悬停时生效。值聚焦后 dd 匹配 `:focus-within`，恢复换行和完整显示。`core.css:592–595` 为带 tabindex 的元素提供可见焦点轮廓。`packages/ui/test/key-value-grid.test.tsx:7–51` 覆盖复制、普通行、无操作截断行、零值及按钮行，新增断言检查 tabIndex、实际聚焦、行内焦点和失焦。按 Modern Web Guidance 核对键盘及焦点行为。测试通过调用 focus 模拟聚焦，尚未证明真实宿主中按 Tab 后的视觉效果。

## 规范轴

### N2 · Minor · 局部函数名为 require 时存在误报

`scripts/lint-plugin-boundaries.mjs:17–18` 只看被调用标识符的名称。第二组内存对照在 engine 和 shared 的 TS、CJS 中均复现以下行为。

```js
const check = () => {
  const require = (name) => name.length > 0;
  return require("@huhu/ui/controls");
};
check();
require("@huhu/ui/controls");
```

第 3 行仅判断字符串长度，第 6 行实际加载模块，四个路径均在两行各报一次新规则。当前 engine 和 shared 未检出 UI 引用。`plugins/ssh/src/engine/quick-connection-capabilities.ts:132,206` 确有同名业务函数，但首参为 context，未触发误报。因此将此项列为非阻塞边界。建议增加局部同名普通函数反例，同时保留 `plugins/ssh/src/engine/privileged-sftp.ts:14` 所用 `createRequire(import.meta.url)` 的正例，避免跳过真正的加载器。

### 范围与登记

`git diff --check` 通过。仅变更 [返修授权](../t1gn/task02.md) 内的 5 个文件，+90 / −9。新增脚本由 `oxlint.json` 注册，`knip.json:8` 已包含 `scripts/*.mjs`，两个夹具脚本按 jsPlugins 清单复制插件。未发现新增显式 any、TODO、FIXME、兼容分支或其他越界修改。

## 验证边界

- 本轮独立完成 Git 差异与引用核对、两组内存诊断及组件和 CSS 逻辑复核。探针正常退出，未遗留验证进程。未改源码、未提交或派发。
- [实施回执](../t1gn/report02.md) 记录 91 项 lint 样例及删除规则反证、3 项 KeyValueGrid 单测、CSS 类与重复检查、7 文件定向 Oxlint 通过。本轮未重跑这些命令。未执行全仓 lint、类型检查、Knip、构建、打包、E2E 或截图。
- 本结论覆盖题定字面量，不推断运行时拼接模块名。真实宿主窄列下的 Tab 移动、展开、失焦恢复和可见轮廓仍由 Lead 验收。

## Lead 验收

- 清单决定：`done`（独立复审 APPROVE，S1/N1 已闭环，N2 属非阻塞边界记录；已双亲合入整合分支 `feat/workbench-delivery-integration`）。
