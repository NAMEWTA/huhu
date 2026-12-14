# #24 09 私有 CLI 与 MCP SDK 计划管理

提交 `0f49a8e48b08be62bb7ba328f28041d5dc24f33d`。新增 [automation-tools.spec.ts](../../../../../../tests/e2e/workflows/automation-tools.spec.ts)，包含两项可分别运行的真实协议用例。

每例独立启动 Electron 和临时 Vault，创建一条普通人工任务，查询唯一的 Tasks 内置扫描计划并检查动作声明的 `externalUse: write`。CLI 启动私有 `huhu call` 进程。MCP 使用 `access.keys.create({purpose:"tool", ...})` 取得临时工具 Key，建立 SDK 的 Streamable HTTP 会话。桌面负责创建夹具、配置工具开放范围和独立核对 Tasks 回执；计划管理请求均经过对应协议。

两例共用同一组断言。

- 初始仅开放列出、读取与历史，检查可编辑字段与操作均为空，实际修改返回 `CAPABILITY_NOT_EXPOSED`。
- 开放更新和立即运行后，分钟单位固定，间隔可改。单个固定字段和含合法间隔的混合补丁都应返回该路径的 `fixed` 错误，SQLite 计划行逐项比对原值。
- 合法更新只产生一个新修订；相同更新意图重放返回原结果，改载荷返回 `intent-conflict`。旧修订的更新和立即运行均应返回 `revision-conflict` 与当前修订。核对这时发生和源行均为零。
- 同一立即运行意图两次返回同一发生和操作引用。要求计划历史与 SQLite 对上唯一已确认的 `no-change` 发生，Tasks 来源文件与回执对上唯一 `not-agent` 跳过项，任务版本保持原值、派遣数为零。

## 验证

已核对计划声明、字段策略、调度器、数据库与 Tasks 回执结构，以及现行 CLI 与 MCP SDK 夹具。定向 `git diff --check` 通过。

## 未运行

真实协议、构建、全仓类型检查均未在实施者会话运行。Lead 可单独执行：

- 私有 CLI：`pnpm e2e tests/e2e/workflows/automation-tools.spec.ts -g "私有 huhu call" --workers=1`。
- MCP：正式 boot 接入 #21 03 的工具 Key 后，执行 `pnpm e2e tests/e2e/workflows/automation-tools.spec.ts -g "MCP SDK" --workers=1`。
