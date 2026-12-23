# A11 B2.2 只读顾问建议

**建议把 SSH 的两次注册移入现有函数，删除工厂元组推断。** 唯一调用方在 SSH。两个描述符已登记于 `plugins/ssh/src/engine/capabilities.ts:762–763`。Tasks 1 项、HomeCLI 7 项继续从实际注册提取，保持私有，不另抄名单。仅导出名称无法证明处理器使用了同一声明。

## 最小改动

1. `plugins/ssh/src/engine/import/capability.ts:142–149,162,186,210` 改为 `registerHostImport(api: HuhuApi, …): void`，从 `api.vault` 取 `files`。保留同一闭包、两次 `bindCapability` 和变更回调。将末行返回替换为依次执行 `api.defineCapability(previewCapability)`、`api.defineCapability(confirmCapability)`。在 `engine/index.ts:19,615–617` 同步改导入，原位置调用一次，删除解构和外层注册。
2. `scripts/check-plugin-manifests.mjs:76–86` 删除整段元组追溯。让 `value()` 遇数组解构的 `BindingElement` 直接返回 `undefined`，沿用 235–239 行在注册点报 `file:line`。保留 B2.1 的方法别名发现、普通局部对象稳定性检查和已有描述符去重。

这样所有靠元组取名的注册都会失败，连未改写的直接字面量也拒绝，无需猜测控制流、元素位置或逃逸。只数顶层返回会漏早退，遍历全部后代又会误计 SSH 内层处理器的返回。即使限定唯一直接返回，数组展开仍会错位，且 214–230 行目前不接受局部对象作为数组元素。

## 最小验收

- `apps/engine/test/plugin-manifests.test.mjs:144,227` 复用夹具，保留解构后写入，表驱动补纯字面量、返回前改写 `defs[0].name`、`mutate(defs)`、条件早退四例。全部断言注册行及原错误，防止退化为空结果。
- 保留真实十插件校验、HomeCLI 七项及删项失败，核对 Tasks 私有项和 SSH 两项各出现一次。复跑 `plugins/ssh/test/directory.test.ts:248` 的预览与确认，清单通过本身不能证明处理器已挂接。

**边界**　上述保证限于元组路径。另有独立风险，`stableDefinition` 把属性读取视为安全，`get x(){ this.name = "changed" }` 可在 `void cap.x` 时改名。建议补此负例，仅放行可证明为自有数据属性的读取，保留 202 行的 `alias.name` 正例。

基于 Windows `wt-slot-1@63f0d8482` 和 `t1gm/report14–16` 静态复核。未运行测试或构建，未改目标检出。
