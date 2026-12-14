# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rq
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rq/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rq/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md（Lead 写）
- 执行结果 — done（按用户收束要求交回最小改动，待复验）

## 成果与运行指针

工作目录 /home/wta/projects/huhu/.agents/dev/worktree/alignment-ui，alignment/ui，HEAD d70c7535599efd233a990d7d2e7754c5f5ff3e26。改动留在工作区，未提交、推送。通过 hostname、HC_TERMINAL_ID、hc server status、hc get t2rq 核对 wta-ubuntu 默认 Core bf341a064d4a7cf3ad684180ce76bddb 和 manifest 当前派发。以 git status、git rev-parse HEAD、git diff 和源码阅读自检。已在 /tmp 使用 Modern Web Guidance search、retrieve 核对页签、响应式导航和焦点。仅本终端回交，无新运行附件。

读取 Lead 原日志 /home/wta/projects/huhu/temp/dev/2026-12-12-workbench-ui-ux/tasks/09-terminal/ui-workbench-motion/run.log，原结果 44 过、6 失败。六项均已针对性修改，保留原行为断言。

- 第 1 项涉及返回审阅后重新打开窗格菜单。菜单在外部 focusin 时会关闭。plugins/homecli/src/ui/HomecliModule.tsx 将显式返回图谱入口的归焦从下一帧移到面板重新显示后的布局阶段，仅对仍在当前工作区的原触发器执行。plugins/homecli/test/workbench-motion.test.tsx 增加变更和审阅两处即时归焦断言。延迟归焦是源码推断，尚未复现确认。
- 第 2 项的 jsdom 夹具只提供矩形，公共 ChoiceSegmented 还会判断是否溢出。补 clientWidth 80、scrollWidth 112，保留滚动 32px、方向键及终端节点断言。
- 第 3–6 项共用更新后的 matchMedia 桩，匹配 U02 SlideDrawer 和 MobileTerminalControls 的 (max-width: 820px)。保留抽屉切换、深链返回、原输入授权与按键、删除取消归焦断言。
- tests/e2e/agents/homecli-machines.spec.ts 核对 lab 和恢复按钮初始禁用，再确认启动。homecli-workbench-tools.spec.ts 先选右侧提交再检查差异。u01-commit-graph.spec.ts 仅工作区分支用 End 展开至 600px 再测 560px。tests/e2e/visual-stage3.spec.ts 仅 stage3-graph 选择 HEAD 再检查详情。未改 P7 或其他模块。

## 阻碍与接续

无写入阻碍。按用户额度要求收束，不再扩展。仍需 Lead 复验六项及四处 E2E。若第 1 项仍失败，先看两处新增焦点断言及失败所在窗格，再核对菜单锚点的 isConnected、aria-expanded 和 focusin 的实际目标。原日志另有 jsdom 不识别 search 标签的警告，本轮未处理。

### 未运行的验证

Lead 独占验证名额。未运行测试、工程检查、构建、安装、服务器或视觉取证。建议 Lead 按门槛串行执行，先跑单测。

```sh
pnpm exec vitest run plugins/homecli/test/workbench-motion.test.tsx
pnpm e2e tests/e2e/agents/homecli-machines.spec.ts -g 'homecli 同名远端历史'
pnpm e2e tests/e2e/agents/homecli-workbench-tools.spec.ts -g 'hc05 同标签跨检出'
pnpm e2e tests/e2e/agents/u01-commit-graph.spec.ts -g 'U01 工作区提交图谱'
pnpm e2e tests/e2e/visual-stage3.spec.ts -g 'stage3-graph'
```

## Lead 验收

已收取修正并复验 50/50。原始失败和余项见 [U09](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。
