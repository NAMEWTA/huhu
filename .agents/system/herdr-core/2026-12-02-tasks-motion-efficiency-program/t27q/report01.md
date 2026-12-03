# 阶段一视觉采集脚本回执

- 执行人 Herdr Core `t27q`，对应 [task01.md](task01.md)。
- 工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`。接手时 HEAD 为 `f66bd24a`，静态核对时共享工作树 HEAD 为 `90ef435e`。新增 E2E spec 交 Lead 统一提交。
- 执行结果 `done`。脚本和清单已交付，待 Lead 运行采集与视觉验收。

## 交付

- [states.md](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/states.md) 共 39 个状态，含 Tasks 16 个和工作台动效 23 个。动效 01–16 均有对应主场景，另含邮箱三步、收件筛选以及 SSH、HomeCLI、账本、保险箱的接入面。深色状态为窄屏任务详情和工作台导航抽屉。
- [proto-capture.mjs](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/proto-capture.mjs) 用当前仓库的 Playwright Chromium 打开两份本地 v2 原型。原型演示控件在截图中隐藏。每个状态使用独立浏览器上下文，输出 `proto/<id>.proto.png` 和 `proto/results.json`。
- [visual-stage1.spec.ts](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts) 通过 `HUHU_SHOTS_DIR` 启用。每个状态使用独立 Vault 和 Electron profile，常规导航及控件进入终态，回环 IMAP、fake SSH/SFTP、隔离 HC 提供测试数据。有渲染窗口时失败采集尝试保存 `<id>.app.FAILED.png`，并把原因写入 Playwright 附件。启动或截图本身失败时可能只有日志。其他状态继续采集。
- [pair.mjs](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pair.mjs) 用本机已有 ImageMagick 7 和 DejaVu Sans，按清单顺序输出 `pairs/<id>.pair.jpg`。标题条左侧为 v2 原型，右侧为 Linux Electron。JPEG 质量为 70，必要时等比缩小，写出前要求文件小于 400,000 字节。缺件或诊断 PNG 的状态会记入 `pairs/results.json` 并使拼图命令返回非零。成功拼图仍分批写入 `batches/bN.txt`，每批最多 12 张。

两端均以 1280×800、DPR 1 和减少动效采集。Tasks 用原型走查的 390px 窄宽度，Inbox 用原型窄屏预览的 420px 宽度，实机通过限制模块容器触发断点。

## Lead 运行

在同一 Linux 候选对应的 `/home/wta/projects/huhu-program-work` 依次执行。

```bash
node /home/wta/projects/huhu-program-work/temp/dev/stage1-visual/proto-capture.mjs
HUHU_SHOTS_DIR=/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app pnpm e2e tests/e2e/visual-stage1.spec.ts
node /home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pair.mjs
```

原型脚本可用 `--list` 读清单，也可传状态 ID 正则重采。实机可用 Playwright `-g` 重采同一状态。全部成功时应有 39 对，分为 12、12、12、3 张共四批。采集命令使用仓库当前构建的 Electron，Lead 可在整合候选构建后执行。

## 对照边界

- Tasks 原型的「演练」菜单能推进固定时钟、伪造派发回执与送达未知、注入写入冲突或读取失败。生产没有演练入口。本轮采集真实前置阻断和提醒新建表单终态，原型示例日期和生产完成时间可能不同。
- 工作台 v2 仅提供收件箱、知识图片、首页与邮件示例。SSH 文件抽屉、HomeCLI 新建 Space、账本导入来源、保险箱新建条目使用规格指定的实际模块入口，分别配通用的导航抽屉、居中新建或分步表单作为交互参照。四张拼图左侧标记为 `Prototype reference`。
- 图布局由原型自身布局与生产 React Flow + ELK 分别计算。生产账户表单含真实连接字段，首页卡片目录从添加卡片弹窗打开。窄屏 Inbox 原型限制工作台宽度，生产仅限制模块容器，外壳所占空间有差别。

## 验证

- 两个 Node 脚本和新 spec 的 `node --check` 通过。新 spec 的单文件 `tsc --noEmit` 通过，使用共享 `verify.lock`。已核对三处 39 个状态 ID 一致，动效编号连续且深色状态共两项。
- 已确认本机存在仓库 Playwright Chromium、ImageMagick 7.1.2 和 DejaVu Sans。完成了 modern-web-guidance 的 motion 搜索和读取，并用页面的减少动效分支进入稳定终态。
- 未运行原型截图、Electron E2E、JPEG 合成、构建或视觉验收。截图和拼图尚未产出，运行时匹配和每张 JPEG 的实际体积待 Lead 核实。

## Lead 验收
