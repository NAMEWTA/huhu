# t2gs · 只读资料库的 HomeCLI 模块巡检

提交 `013d2b089f141d8c6c84d47985500f9bb3d90782`，分支 `batch/seven-readonly-modules`，基线 `04a71205e703b16ae6cbafcf4933344a141b9dd4`。改动已提交，工作区干净，待 Lead 集成验证。

## 现场和根因

基线的 `screenshot-results/*/error-context.md` 显示“功能图标栏”可见，HomeCLI 按钮缺席。现场未记录 `plugins.list` 响应。按代码追踪，测试为该库显式启用 HomeCLI，清单要求打开资料库时激活。真正只读的目录使用库外临时 `stateDir` 存放运行状态。原激活代码从该位置构造 Space 目录，SpaceStore 在校验其是否位于库内时抛出“Space 存储目录无效”，插件随之失去模块入口。

## 修改

- HomeCLI 激活和数据包读取共用 Space 目录定位逻辑，通过 VaultFiles 解析库内的 `.huhu/homecli/spaces`。只读打开时读已有 Space，空库保持为空，沿用 SpaceStore 的写保护。数据包读取始终使用只读模式。
- 只读激活时跳过会更新会话记录的等待事件订阅。自动化插件通过内部服务启动提示词会话前也校验资料库可写。
- 单测覆盖读取已有 Space、拒绝更新、保留缺失的默认标记。巡检继续在真实只读权限和显式插件偏好下逐个打开全部模块，并检查页面异常及水平滚动。新增断言检查 HomeCLI 的用户选择和实际激活状态、空 Space 列表、保存返回 READ_ONLY_VAULT 以及巡检后磁盘上仍无 Space 目录。
- 启动环境仍仅支持普通变量。此次修改集中于引擎和测试；终端前端尺寸由 t2gq 负责。

## 已核对

人工核对了基线失败现场、只读资料库与插件激活的路径、提交文件和工作区状态。历史失败现场仅作为诊断依据。

## 未运行的验证

任务票指定本轮只写代码与回归，未运行单测、E2E、类型检查或构建。修复后的插件运行状态及巡检结果待 Lead 在同一整合候选上采证。定向验证请按顺序执行：

1. `pnpm exec vitest run plugins/homecli/test/spaces-package.test.ts`，新增用例“只读打开时从资料库读取已有 Space，并拒绝更新和默认目录标记写入”。
2. 非 root 的 POSIX 环境执行 `pnpm e2e tests/e2e/states.spec.ts -g 'ACC-WB-09 状态巡检：只读 Vault'`。
