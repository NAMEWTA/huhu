# 跨领域工具与流程辅助

各包独立选装。跨域传标识和回执，不互引资料路径。

- 操作 Gitea 用 `tools-gitea`。
- 剧本用 `tools-playbook`。名称查 `./playbooks/AGENTS.md`，有路径直接读。按需查 `./playbooks/common/AGENTS.md`。
- 没有原领域记录且确需接续时才读写 `./runs/<run-id>.md`。
- 点名 `tools-herdr-core` 时读 `./herdr-core/` 指定主题。旧 `./herdr/` 仅用于原任务交接。
- `tools-doctor` 升级技能、迁移资料、修链和清理已核实的旧目录。Home 诊断和仅检查均只读。
- 仅用户主动调用 `tools-prompt-audit` 时审计项目指令。

业务目录按需建立。工具运行原件归项目根 `temp/skills-hub/tools/`。
