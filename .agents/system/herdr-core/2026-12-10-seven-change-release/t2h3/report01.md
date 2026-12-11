# H5 标签遮罩与 SSH 键盘焦点交付

分支 `batch/seven-layout-focus` 的交付 SHA 为 `8323587f6a8b67f2ede6875c7b0eecb8516fc388`。Lead 已合入。H5 已定位并修正溢出按钮出现时的一帧错误遮罩。SSH 原故障有两次失败记录，带事件取证的精确六轮均通过，失败时的焦点去向仍待复现。

## H5 采样与根因

旧签收图来自 d4d2 的 A09 历史缺口分支。夹具采集登录页，进入设置后按主题、明暗、密度、字号、动效遍历。每轮回到 1280px、更新设置、reload、进入外观，再依次缩到 320 和 390px。旧分支用单次 page.screenshot 保存设置图，候选与签收图比较使用 toHaveScreenshot。已核对代表图与原始 unpaired-settings 文件 SHA256 相同。独立旧制品与签收时所记 Web 入口散列一致。

- 旧制品两格顺序探针直接捕获 320px 的过渡。缩窄后溢出按钮尚未占位时列表宽 124px，scrollLeft 为 102，前项露出约 17px。按钮出现后列表宽 76px，scrollLeft 为 76，内容宽 152px。前项右端恰在 0，选中项完整占据 [0,76]。此时旧测量的 14px 遮罩仍在 DOM 保留一帧，随后连续 13 帧清空。390px 时前项露出约 39px，列表宽 146px，14px 遮罩正确保留。旧包与候选在隔离登录的稳定采样中得到相同几何。
- 原冻结候选 ccb57c2cb 的 125 张超阈值图全部为 320px。82 张签收图有 14px 边带，43 张有 7px 边带。7px 与 18px 字号下按钮出现前约 124−117px 的可见宽度相符。原件和阈值均已保全。
- 旧制品独立重取的完整对照有 296 格。针对原先失败的 125 张，118 张旧包稳态与 ccb 逐像素相同，另 7 张各相差一个像素。Claude 深色 5 张在 (11,176)，Vercel 深色 2 张在 (11,178)。这 7 个像素均位于标签栏下方，单张差异低于既有 40 像素阈值。
- 产品修复 `fe1e4d5c6931cccd76f747d2df6a7e306bd4aaaf` 仅在溢出按钮已占位时采用当前测量所得的渐隐宽度。按钮首次出现后的实际边界由原 ResizeObserver 测量。单测覆盖 124→76、390px 下前项部分可见，以及再次缩窄。

## SSH 焦点

原冻结矩阵第 1042 项和同制品三轮复测中的一轮均在 End 后未聚焦「多行」。失败记录中该按钮连续 14 次可定位，原 trace 没有 End 事件的 DOM 目标。诊断提交 `3aa201514c45f8c73f03c1300c6ff8167fb33e78` 在原矩阵记录按键、focusin/out、Popover 开关和活动元素，格式整理在交付末端提交。原 End、Home、Enter、布局和返焦断言全部保留。

Lead 在集成制品 `15f82093da6c56d8b6a50c5f1e9896345d832cc3` 精确复跑 SSH 1280×800、DPR 1.25、深色 100% 共 6/6 通过。六份事件附件均显示 Enter 后「单行」获焦，End 的 keydown 送达「单行」，0.5–0.7ms 后「多行」收到 focusin，后续选择、Home 和返焦均通过。尚无失败帧证明离场弹层抢焦，故此次只提交取证夹具。Modern Web Guidance 用于核对键盘进入菜单、首末项导航和溢出标签的可见性。

## 验证与尚未验收项

- Lead 定向执行 `pnpm exec vitest run packages/ui/test/shared-layout.test.tsx`，9/9 通过。集成构建产物为 `cf7726780ad74eb4911573f2d4fd580cde6f619c`。实施者对三个变更文件执行 oxfmt --check，通过。
- 证据根目录为 `/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/diagnose-ccb57c2cb`。旧包连续帧在 `reference-sequence`，跨登录对照在 `reference-h5`、`login-0` 与 `isolated-current`，296 格清单在 `full-reference-h5/comparison.tsv`，定向单测在 `tab-and-cadence/unit.log`，原 SSH 重复失败在 `ssh-tab-focus/run.log`，六轮事件附件在 `integration-a/ssh.json`。
- 最终冻结制品的 H5 完整 A09、SSH 同用例多轮复测、120Hz 和最终全量验收均由 Lead 回填。本报告中的完整重采属于旧制品。SSH 偶发失败根因仍未确认。
- 本检出无未提交、未跟踪或忽略文件，占用约 102 MiB。未派发子会话，未启动测试、Electron 或开发服务。当前 Core 终端的工作目录由 Lead 在回读报告并关闭终端后回收。
