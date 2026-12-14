# U09 · 终端、历史和变更

[原票](../tasks/09-terminal.md) · [源码交回及限制](../../../../tools/herdr-core/2026-12-13-alignment/t2rq/report02.md)

2026-12-13 回读 `alignment/ui` 的 23 个文件，提交 `d70c75355`。检查器接入变更和审阅，按仓库、检出、机器与连接区分选择；历史按已授权根逐页获取，目标机沿用已有能力限制，原生会话分支及恢复仍要复核权限。视图偏好不等于持久化布局。待验证已有范围外断言、窄屏实际设备输入与跨机恢复。

在同一版本逐文件执行 `pnpm exec vitest run`。history-catalog 9/9，workspace-canvas 13/13，workbench-motion 44/50。六个失败涉及目录切换、辅助栏几何、手机抽屉、深链、控制条和取消删除后的焦点。原件 `temp/dev/2026-12-12-workbench-ui-ux/tasks/09-terminal/ui-<用例文件主干>/`。交回修正，暂不签收。

[独立审查](../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report05.md)要求核查读取时修订绑定、次级项目 worktree 查询失败时的归属以及远端拖放能力。均待复核。

[六项修正](../../../../tools/herdr-core/2026-12-13-alignment/t2rq/report03.md)见 `ee0d219e1`。将归焦提前至原检查器恢复的布局阶段，模拟与产品同步到 820px 并提供真实溢出尺寸。`ui-workbench-motion-r1` 复测 50/50 通过。四处 E2E 已同步，尚未运行。仍有独立审查的三项风险。

2026-12-14 Windows 接续。已复核[终端交回](../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report01.md)的身份、提交 9cd086e3630fe741e2ecc4049a182b4504af9c35 和 17 个改动文件，git show --check 无异常。历史修订、检出归属、拖放与原会话定位需按回执补测。远端宿主不提供原生会话活动状态，须单列实测边界。未验收。

## Windows 定向测试

在 9cd086e36 上分文件运行，history 18、history-catalog 14、workbench-motion 53、workspace-canvas 13 通过。tool-exposure 选 3 项，首轮 1 过 2 败。测试临时目录原在主仓库下，两个普通目录解析到同一 Git 根。将 TEMP、TMP 改为独立的 D:\huhu-win-1214-1bcfae9，保持原产品代码和断言，桌面、CLI 和 HTTP MCP 三项全过。target-workspaces 两项首轮均因模拟远端 Git 输出含 Windows 盘符失败。302bf77c635ac050c75e6536e0d4b46298bf0a6f 修正夹具路径映射，定向再跑 2/2。合计 103 项通过。原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/09-terminal/u09-win-*，逐轮保存 argv、head、changes、run.log 与 exit。其余 33 个未选用例和真实入口尚未验证。

## 终端与提交图谱复核 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report12.md)

2026-12-14。已核对派遣、提交范围和 git show --check。380e45f84 修正跨项目检出选择、历史恢复、SSH 每终端视图、断开前核对会话范围和提交图谱重开定位。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

### Windows 第二次整合

43220654da9ba424a61c8a00a30487777772c2cd。原件 temp/skills-hub/dev/2026-12-13-program-system-alignment/integration/windows-1214/merge-ui2/，各子目录保留 argv、head、tree、run.log、exit。检出切换和历史恢复 terminal 选 9 过 9，其余 46 项未选。history 全文件 14/14，homecli 类型通过。待处理与已读完成的区分、移动导航和会话预览还要核实。

## 已读状态和窄端入口 · 交回待验

[原票](../tasks/09-terminal.md) · [Windows 实施回执](../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report16.md)

2026-12-14。已核对派遣、提交范围和 git show --check。fe0f768fd 区分未读完成、待命与需要处理，补 Agents 展开和原会话返回。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。
