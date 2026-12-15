# 资料库与工作台使用反馈验收

2026-12-15 · [原始反馈](brief.md) · [实施计划](plan.md) · [复盘](retrospective.md) · [v0.0.7 发布记录](../../../../../ops/runs/2026-12-15-huhu-v0.0.7/summary.md)

按用户确认的[原型 v1](prototype-review.md)和授权的定向范围完成 11 张票。发行产品为 [5021ab2b2](https://github.com/NAMEWTA/huhu/commit/5021ab2b28e21ca1e5ef4488f26f0546d422a5d4)。基线为 main@4a98db0ee。归档与恢复常规工作流的提交在产品提交之后。

## 从反馈到验收结果

| 场景 | 观察结果 | 实施记录 |
| --- | --- | --- |
| S1 受管目录与普通文件 | 11 个内置模块在新库中启用。预建 Tasks、Archives、Wiki 保持为空，任务、收件箱、档案类型写到各自的受管子树。另验评论、历史、Wiki 发布与遗忘、示例链接、文件树点目录和普通点文件。 | [任务](evidences/01-managed-tasks.md) · [档案](evidences/02-archives.md) · [收件与评论](evidences/03-inbox-comments.md) · [知识库](evidences/04-knowledge.md) · [文件树](evidences/05-explorer.md) |
| S2 文本属性 | 无头 Edge 中原生与回退两条路径均由单行 32 px 伸至三行 76 px，缩窄至 120 px，删减后回到 32 px。桌面端另验修改属性与正文互不覆盖。 | [属性](evidences/06-properties.md) |
| S3 MCP 管理 | 新库默认激活。显式停用后重开保持停用，恢复默认重新激活，HTTP 监听独立控制。 | [MCP](evidences/07-mcp.md) |
| S4 计划详情 | 普通列、空白区域与键盘打开同一计划。取消恢复后计划修订及暂停意图未变。独立 Web 窄容器保留输入并恢复焦点。 | [计划](evidences/08-plan-drawer.md) |
| S5 触发记录 | 时间列和查看按钮能定位对应记录。返回后恢复入口焦点，重新读取不重复通知。运行结果仍沿用独立对话框。 | [触发记录](evidences/09-occurrence-drawer.md) |
| S6 SSH 与本地口令 | 无系统凭据服务时保存主机。经包和 Git 建立独立副本，检查密文、嵌套本地文件排除和另行解锁。Linux 服务端重启后可以回环认证，邮件密钥和保险箱保持独立。 | [排除目录](evidences/10-local-directory.md) · [SSH](evidences/11-ssh-vault.md) |

## 执行记录

- **Windows 开发期**　按文件串行运行 Vitest。29 份文件日志按用例合并复测后为 489 项通过、12 项因平台或筛选未执行。Wiki 首次有 6 项失败，修正后按名称重跑这 6 项均通过。该数字包含不同开发节点，不与 CI 的通过数相加。另检查版本、编辑器补丁重放和无头布局。首次类型检查发现触发记录状态类型推断错误，补充类型后由 Linux 运行完整类型检查。
- **Linux 产品提交**　[定向作业](https://github.com/NAMEWTA/huhu/actions/runs/49540149651/job/152530745971)在 Xvfb 下以一个 worker 运行文件树、S3 属性、SSH 主机、AW2、两条 AW3 和 AW5，7 条通过。随后按文件串行运行 25 份 Vitest，459 项通过、0 项失败。14 项未选中来自 capability-catalog 的 3 项和 domain-exposure 的 11 项。前者仅选 MCP 与全部内置模块启动，后者仅选档案和收件转换。
- **发行验证**　[最终作业](https://github.com/NAMEWTA/huhu/actions/runs/49540149651)通过版本一致性、lint、类型检查、构建、桌面打包、Linux 和 CLI 冒烟。Windows x64、macOS arm64、Linux x64 各有 5 条包内旅程通过、1 条条件跳过。Linux amd64 服务包首登重启通过，另有 1 条条件跳过。附件和摘要见发布记录。
- **失败与复验**　[第一轮](https://github.com/NAMEWTA/huhu/actions/runs/49535737647)暴露 Linux 暂存文件身份、Git 字面路径、SSH 校验及抽屉断言问题。[第二轮](https://github.com/NAMEWTA/huhu/actions/runs/49537830064)的 22 个文件共 437 项通过，7 条界面用例中 AW2 仍失败。最后一轮保留原有筛选断言，先等详情卸载、核对搜索值，再验证空结果。两个失败版本均未发布。

本地原件在仓库根 `temp/skills-hub/dev/2026-12-15-vault-workbench-feedback/`。确认原型、脱敏需求和每票记录跟随本目录保存。

## 未运行和适用边界

用户明确排除全量单测与全量 E2E。桌面包未开启隔离 Secret Service 联合验收，服务包未配置受控派遣环境。未在本机用户桌面启动有界面测试，未逐一手工走查真实输入法、每个插件的全部首次业务操作、所有入口和异常组合，也未操作真实 SSH 主机。平台跳过及筛选外用例不计通过。

未迁移或删除旧目录和凭据。当前副本的独立 SSH 口令以明文保存于 `.huhu/local/ssh/passphrase`，受本机文件权限限制。Huhu 的资料库包和同步排除整个 `.huhu/local/`，直接复制整库、第三方同步或外部备份须自行排除。
