# A13 · 首连补偿与保活结算

状态：返修中，未验收。Windows，整合基线 `a4a190e3ea43e696263e3464df6e663187f1db19`，`feat/a13-ws-subscribe-first-and-keepalive`，`wt-slot-2`。明细在主检出[协作记录](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/topic.md)，随 main 汇合。

- 第一轮 `105869133`：实施 `t1gx/report01.md`，独立审查 `t1gz/report01.md` 要求修正 17 项。
- 第二轮 `1ab421c1d9ec03f1ce7db59dbc18aae116aeda23`：`t1gx/report02.md` 逐文件记录 `pnpm exec vitest run <文件>`、场景与首败修复。30 文件 445 通过，3 失败，48 名称筛选跳过。`HUHU_P06=1` 下 `packages/kernel/test/workbench-event-delivery.test.ts` 三例均在出站 ID 断言失败，须保留内部 ID 检查并按主体局部水印复验。Lead 核对提交、40 文件分支差异、与 A12 无同名文件，`git diff --check` 无输出。
- `t1gz/report02.md` 静态复审关闭 10 项；跨日去重、退出先后顺序、看板编辑与习惯输入、断线重同步、结算期间新编辑仍有反例。另需对齐 P06、停用指标卡验收，修复最近扩展命令回读。顾问 `t1h1/report01.md` 已给出八项诊断和定向复验清单。Lead 核对 `freeze` 的活动端点短路与结算中的 `dirty.includes(doc)`，第三轮 `t1gx/task03.md` 按原端点草稿范围和确认内容代次补测，未用静态推演代替实跑。
- 待 Lead：新提交独立复审，保活四槽及第 5 页结算、终端存活、失权清敏、Home/Notes 联动与水印验证，隔离桌面 `tests/e2e/workflows/keepalive-lru-settle.spec.ts` 和 `tests/e2e/shell.spec.ts` 相关用例，独立 Web 复验与 Wave 2 门禁。未合入。

- 第三轮 `e230068aa658e0bbcab96e542def284c4819ec54`，父 `1ab421c1d`。增量 32 文件，累计 53 文件。Lead 核对 A12、A13 分支全量文件交集为空，两个工作树干净。t1gx/report03 报告 24 个文件按末次结果 527 过，0 失败，1 跳过（Windows IPv6 回环）。`A13-r3/{red,probe}-packages_kernel_test_workbench-event-delivery.test.ts.log` 复核 P06 先 3 失败再 3 过，独立复审交 t1gy/task07。仍待整合验证。
- t1gy/report07 复核后仍有三个反例。t1hg/report01 只读诊断确认同一登录打开两页时后写版本可能使原页导出空集，同代重连暂时无法读原件可丢失未结写上下文，预览默认布局后取消可能卸载习惯输入与原键。已由 t1gx/task04 接手，要求真实双页、核对原键和保护登记。静态可达与实际复现分列，未合入。

### Windows 第四轮复核

t1gx/report04 提交 `dc39c7592d02148491ed586a62828e10ca68162b`，父 `e230068aa`，18 文件。Web 两页保留各自的草稿、同代布局读失败保留未结写、习惯预览取消保留原键与输入。A13-r4 首轮 web-logout 2 过 25 失败，keepalive-business 33 过 13 失败。修正测试前提后 web-logout 19 过 8 失败，browser-drafts 7 过 3 失败。Lead 对照 12 份 green 日志和 repro 的 ws-snapshot 日志，按每文件末次结果 13 个文件合计 417 过、0 失败、0 跳过。独立复审交 t1hd/task08。不能由单测推断双页、下载、真实焦点与首帧，未运行本版真实界面用例，未合并。
t1hd/report08 覆盖 B5、M1、M2 的原时序。原路径静态关闭，登录时临时无法枚举草稿会阻止本页此后所有主动退出，刷新可能损害未保存内容，复审未通过。先在 dc39c7592 实跑原版，再由 t1gx/task05 补新反例，不能把其他页后来创建的版本视为原页可清理内容。
Lead 于 Windows 在干净 wt-slot-2 `dc39c7592d02148491ed586a62828e10ca68162b` 上执行 `pnpm --config.verify-deps-before-run=false build`，退出 0，样式 A/B/C 为零，插件动静态重复导入警告留 A14。该槽未带 Electron 二进制，经相同依赖包核对后指向整合树同版本 Electron 44.9.1 dist，仅复用运行时。以独立桌面 `playwright test tests/e2e/workflows/keepalive-web-drafts.spec.ts tests/e2e/workflows/keepalive-lru-settle.spec.ts --workers=1`，11 过 0 失败 0 跳过，原件 a13-r4-build、a13-r4-keepalive。真实桌面第五页淘汰再打开和三种习惯预览 4/4。Web 四种双页退出和两种事件水印过期后同代恢复 6/6。四槽还焦与结算 1/1 为 AppShell 夹具，Vite 另报编辑器别名预扫描失败，未证明真实终端会话连续性。登录时短暂无法枚举的新增路径未跑。写权已交 t1gx/task05。
### Windows 第五轮复验

t1gx/report05，`0e0c38558637539727ebe4f70f45d737e9fdc91f`，父 `dc39c7592`，6 文件。首轮 web-logout 30 过 8 失败、browser-drafts 11 过 8 失败。A13-r5 五个定向文件末轮 38、19、3、123、116，合计 299 过、0 失败、0 跳过。独立审查 t1hd/task10。

Lead 复用整合线同版本 Electron，原 wt-slot-2 干净提交在 Windows 执行 `pnpm --config.verify-deps-before-run=false build` 退出 0，样式 A/B/C 均 0。独立桌面 `playwright test tests/e2e/workflows/keepalive-web-drafts.spec.ts tests/e2e/workflows/keepalive-lru-settle.spec.ts -g "A13 同一登录|A13 同代事件|A13 登录枚举|A13 四槽" --workers=1`，10/10 通过，0 失败、0 跳过，见 a13-r5-build、a13-r5-exit。空范围、本页未保存、他页后写三种登录枚举失败后的同页退出都走通，原双页四种时点和布局两种失败恢复也通过。四槽为组件夹具，原预扫描警告未再出现。
t1hd/report10 对登录枚举修复给出 APPROVE。无法确认归属的同范围记录存在时，同页仍阻止退出，不冒险清理他页草稿。

同产品补验 a13-r5-dashboard，Windows 独立桌面单 worker，shell.spec.ts、workflows/acceptance.spec.ts、workflows/web-host.spec.ts 的首页、健康、时区、版面、重试、草稿与刷新保护等 9 项，8 过、1 失败、0 跳过。完整过滤条件在主检出同批临时目录 a13-r5-dashboard.json。shell.spec.ts:2746 的 ACC-WB-06 填好喝水后，info 通知挡住添加按钮，普通点击 30 秒超时。下游勾选与重启回读没有执行。交 t1gx/task06 核对发出者与正常关闭路径，保留首败和追踪。

Windows 第六轮 ACC-WB-06。t1gx/report06 追溯为带 occurrence 的“专注完成”持久通知。测试提交 eed244da0a2af09efc97d5152aa196acbee66446 只在匹配这条提醒后点“知道了”，并补实际任务卡停用前后的断言。沿用同一产品，在隔离桌面单 worker 跑 tests/e2e/shell.spec.ts -g "首页：专注计时到点"，1 过、0 失败、0 跳过，见 a13-r6-acc。核过铃铛记录、暂停读盘、正常点击添加、勾选与重启回读、自定义保存读盘和任务卡停用。t1gx/task07 补真实 SSH 回环与本机终端跨槽场景，尚未实跑。
