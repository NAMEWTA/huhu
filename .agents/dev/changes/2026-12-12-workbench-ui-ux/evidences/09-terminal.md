# U09 · 终端、历史和变更

[原票](../tasks/09-terminal.md) · [源码交回及限制](../../../../system/herdr-core/2026-12-13-alignment/t2rq/report02.md)

2026-12-13 回读 `alignment/ui` 的 23 个文件，提交 `d70c75355`。检查器接入变更和审阅，按仓库、检出、机器与连接区分选择；历史按已授权根逐页获取，目标机沿用已有能力限制，原生会话分支及恢复仍要复核权限。视图偏好不等于持久化布局。待验证已有范围外断言、窄屏实际设备输入与跨机恢复。

在同一版本逐文件执行 `pnpm exec vitest run`。history-catalog 9/9，workspace-canvas 13/13，workbench-motion 44/50。六个失败涉及目录切换、辅助栏几何、手机抽屉、深链、控制条和取消删除后的焦点。原件 `temp/dev/2026-12-12-workbench-ui-ux/tasks/09-terminal/ui-<用例文件主干>/`。交回修正，暂不签收。

[独立审查](../../../../system/herdr-core/2026-12-13-alignment/t2s9/report05.md)要求核查读取时修订绑定、次级项目 worktree 查询失败时的归属以及远端拖放能力。均待复核。

[六项修正](../../../../system/herdr-core/2026-12-13-alignment/t2rq/report03.md)见 `ee0d219e1`。将归焦提前至原检查器恢复的布局阶段，模拟与产品同步到 820px 并提供真实溢出尺寸。`ui-workbench-motion-r1` 复测 50/50 通过。四处 E2E 已同步，尚未运行。仍有独立审查的三项风险。
