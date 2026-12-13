# t2k7 独立返工回执

**状态：已完成独立提交，待 Lead 集中复验。**

| 项目 | 记录 |
|---|---|
| 身份 | Codex，Herdr Core 终端 `t2k7` |
| 任务 | #28 P1-02、P2-02 |
| 原候选 | `2772cebf47b865a15b17b0605852a8e15ce20159` |
| 独立提交 | `89ff385f851b272518d8356135842e8dc7136c8d` |
| 分支 | `batch/recheck-terminal` |
| 工作区 | 提交后干净 |

## 交付覆盖

- **P1-02** 新增真实 HTTP MCP 授权读取路径，使用隔离夹具签发的 Tool Key。核对直接 HC、工作台与 MCP 的普通环境、键入和粘贴合成标记。Engine 重启后沿用原绑定重新读取，检查 `complete: true`、正常退出、未开放拒绝及错误代次的 `VERSION_CONFLICT`。
- **进程取证** 将默认 Shell 和普通 Agent 的 HC argv、PID、创建时间、实际可执行文件及进程参数纳入 Playwright 附件。
- **P2-02** 删除普通环境的废弃 `approval` 判断，补充严格输入及非桌面拒权测试。保留独立工作区和固定命令批准机制。
- 仅使用合成普通变量。未读取真实凭据。为防止夹具 Tool Key 出现在网络记录中，该专项关闭 trace，使用限定字段的 JSON 附件。
- 已执行 Modern Web Guidance 的 `search` 和 `retrieve` 流程。

## 待 Lead 串行验证

```bash
pnpm exec vitest run plugins/homecli/test/tool-exposure.test.ts

pnpm e2e tests/e2e/agents/linux-environment.spec.ts \
  -g 'Linux 普通 Agent 环境可编辑并在保护服务缺席时进入真实 Core'

bash scripts/accept-linux-candidate.sh native \
  "$APPIMAGE" "$SHA256" "$GIT_SHA" "$CODEX"
```

复核附件 `hc-default-shell.json`、`hc-ordinary-agent.json`、`hc-shell-exit.json`、`hc-session-output.json`。

## 未交付及未运行项

按派单授权，未运行单测、E2E、lint、类型检查、安装、构建或实包验证。新增断言尚无新候选运行结果，P1-02 仍待复验签收。

固定命令取证及 13 个专项索引更正由 Lead 处理。未修改共享控件、工作台样式或远端，未派发其他 Agent。

Lead 已收取并合入 89ff385f8，固定计划取证见 a9e0640e6。此处仅确认交付，待实跑判定。
