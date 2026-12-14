# V02 · 同窗成本与实包

[原票](../tasks/02-traces.md) · [V01](01-web.md)

## 2026-12-13 原包与首轮失败

回读 V01 同一历史目录的 `desktop/HUHU-0.0.4-linux-x64.AppImage`，实算 SHA-256 为 `7cec2890fd0b9457c2dc49ad4a00460292bc476d2a70401af807cbdcf2016e73`，与 `packaged-runs.tsv` 一致。原包、逐模式清单和四份日志的校验记录位于 `temp/dev/2026-12-13-seven-integrated-verification/tasks/02-traces/original-6b67391ec/sha256`。

| 同版尝试 | 可复查的结果 |
| --- | --- |
| appimage-package.log | 5 过 1 失败。回环 SSH 在 [启动工作区并打开模板后](../../../../../../tests/e2e/packaged/packaged.spec.ts#L264)等待匹配“打包 SSH 工作区…代次 1”的按钮，30 秒超时。 |
| preflight-provider-argument.log | 包装器缺第 5 个参数 pinned Codex，未执行用例。 |
| appimage-recheck-first.log、appimage-recheck-second.log | 两轮分别 6/6，48.6 秒、1 分钟。仅证明可成功，不解释首轮。 |

原断言没有记录启动回执的 ID 与列表刷新次序。需在隔离条件下复核返回值、导航、查询失效、可见层与连接结果。同窗成本尚待复算，本候选实包未验。

## 2026-12-13 工作区首次读取竞态

可重复的预测为，先请求运行列表，再创建运行并收到实体变化，最后放行较早的空响应。若变更只让同一个在途请求失效，旧结果会覆盖已创建工作区，进入模板页仍找不到代次 1。

- 开工产品 `429675fd3` 配新增 [SSH 工作区回归](../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts)，只拦截首次列表的真实响应。创建成功并返回代次 1，模板页在场。空响应放行后按钮未出现，快照中仅有模板。原件 `temp/dev/2026-12-13-seven-integrated-verification/tasks/02-traces/ssh-red/`。下列目录也位于该票根下。
- `ssh-unit-red/` 运行 `pnpm exec vitest run packages/workbench/test/engine-client.test.ts -t 冷加载期间`。文件变更对照通过，SSH 变更只有一次请求，缺失第二次读取。原两个组件直接调用 invalidateQueries，未覆盖第一次查询尚无可缓存数据的情形。
- [修复 c7c9813e7](https://github.com/NAMEWTA/huhu/commit/c7c9813e7f0bef78c4ffaa98d560f607449a9ef9) 将该实体事件交给工作台已有的按 Vault、查询键和订阅生命周期合并的后继刷新，移除重复订阅，保留连接事件。实包路径补查可见模板页、回执 ID 和实际代次。`ssh-unit-green/` 不加筛选运行同文件通过 52/52。

该时序复现了同一缺失按钮。历史包当时缺少请求顺序，不能推断历史故障唯一成因。修复后桌面与实包仍分别复验。

在 `c7c9813e7f0bef78c4ffaa98d560f607449a9ef9` 重新 `pnpm build`，核对 build-info.json 后用相同隔离方式运行 `pnpm e2e tests/e2e/workflows/ssh-workspaces.spec.ts -g 'SSH 首次列表' --workers=1 --retries=0`，在 `ssh-green/` 通过 1/1。工作区运行 ID 与创建回执一致，代次 1，信任后分栏 ready，回环服务仅收到一次连接。保留 `build-ssh/` 和失败时的 trace.zip。未运行新包 package 模式。

原始两版按 `node scripts/ux-motion-compare.mjs --recompute` 分别复算，见本机 `temp/dev/2026-12-13-seven-integrated-verification/tasks/02-traces/replay-429675fd3/`。ref.json（4dd548fe3）94 组、0 缺、0 预算失败，退出 0。original.json（6b67391ec）94 组、0 缺、7 组预算失败，退出 1。全部失败集中在 Web 1280，暗色 task-detail-close-2 有 40 个帧间隔，12 个超限，12 个跨过输入。采样完整与达到预算分别判断。

同一目录的 `costs.tsv` 按动作、主题和阶段列出 4 项成本各自的总量、中位数、P95。以每个 trial 为单位统计布局次数、布局毫秒、样式次数和样式毫秒。`paired.json` 的 94 对中 69 对至少一项耗时统计上升。首轮 Web 与开工版 `web-paired.json` 的 22 对中 8 对上升。两次都无缺匹配，退出码 2 表示需逐项审查。不能从跨版本差异推出某一处实现的因果关系。

| Web 暗色收件缩窄 · 各 20 次 | 布局总次数 | 布局 ms 合计 / 中位 / P95 | 样式总次数 | 样式 ms 合计 / 中位 / P95 | 窗内慢帧 |
| --- | ---: | --- | ---: | --- | ---: |
| 4dd548fe3 | 80 | 264.876 / 12.957 / 14.676 | 399 | 272.210 / 13.127 / 14.794 | 2.21% |
| 6b67391ec | 81 | 466.974 / 22.904 / 34.242 | 395 | 461.537 / 22.580 / 28.765 | 21.35% |
| 429675fd3 | 80 | 337.142 / 16.496 / 19.630 | 401 | 308.253 / 15.119 / 17.572 | 9.89% |

两版历史数据中次数接近，单次耗时分布明显不同。开工版暗色缩窄的跨输入慢帧为 0，后续须定位改变窗口大小时的渲染成本。

`layout/timeline.tsv` 以渲染主线程和业务标记对齐各失败动作，记录起点前 35 ms 至结束的点击、重排、样式与 resize。开工版暗色收件的 18 个慢帧都结束在输入后 100 ms 以外。每次都覆盖 390px 首次整页布局，18 次合计 246.4 ms，逐次 680/680 个布局对象需更新。随后 resize 事件和布局切换的开销另记。优先检查缩窄时列表仍按宽屏双栏参与排版的问题。不能从这些样本判定历史预选的事件目标。

[独立审查](../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report01.md)未发现 SSH 列表修复改变能力边界，指出新增回环用例异常清理及普通桌面密钥环隔离需加强。
