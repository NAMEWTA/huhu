# 11　SSH 主机在无系统凭据服务时保存并随库解锁

[实施记录](../evidences/11-ssh-vault.md) · [S6 规格](../spec.md#s6) · H2–H5 及 H1 的 SSH 消费路径。见[原始反馈](../brief.md)、[现状与复用依据](../baseline.md)及[统一约束](../plan.md#rules)。

直接依赖　[10](10-local-directory.md) 的本地目录排除和出入双向保护。

负责 SSH 主机表单、引擎、宿主装配、配置和密文一致写入、包与同步选择、会话解锁和 SSH 说明。复用既有加密能力，更新 visual-audit 的旧报错预期。其他模块和独立凭据后端不跟随切换。

可见交互按[用户确认的 v1](../prototype-review.md)实施。

## 计划验收场景

下列为规划时的场景。实际运行范围、观察结果与限制见本票[实施记录](../evidences/11-ssh-vault.md)与[整合报告](../evidence.md)。

- 禁用系统凭据服务的隔离夹具中，草稿测试和仅本次输入无存储。首次持久化设置不同于登录密码的口令，重开连接成功。编辑、移除、改目标、冲突和写入中断均符合 H4。
- 分别经包和 Git 建立干净副本。没有原口令仍可看主机，输入错误或取消均不覆盖密文。正确输入后连接成功，重开可用。损坏、只读和切库分别覆盖。
- 核对主机定义、密文、操作记录、日志、响应和包。测试登录密码无明文，加密口令只在指定本地文件。限权 Web 不可提取或改写。独立密钥与设备代理的行为保持。

## 验证入口

- 现有单测入口为 `plugins/ssh/test/host-auth.engine.test.ts`。另核对 `packages/kernel/test/credentials.test.ts` 及 `plugins/safe/test/safe.test.ts`。按改动补行为用例。
- 在 `tests/e2e/ssh/host-records.spec.ts` 补充或调整“无系统钥匙串保存主机并在另一副本解锁”，由 Lead 串行执行。以界面操作和实际副作用为准。
