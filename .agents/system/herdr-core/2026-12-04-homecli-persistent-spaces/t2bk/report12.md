# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces
- terminal_address — t2bk
- task — task12.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/task12.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-homecli-persistent-spaces/t2bk/report12.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/08-integrated-acceptance.md（由 Lead 写，你不改）
- 执行结果 — done

## 成果与运行指针

- `hc/core` 提交 `51ef6c2c92f17a2b7f24139e74448ff8879c3fc5`（`test(homecli): 补齐双机组合验收缺口`）。唯一提交文件为 [hc08-integrated.spec.ts](/home/wta/projects/huhu/.agents/dev/worktree/wave-hc-core/tests/e2e/agents/hc08-integrated.spec.ts)，提交后工作区干净。
- [覆盖矩阵](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task12/coverage.md) 逐条列出 A1–A18、10 个现有 spec 中 45 个完整用例名及其实际断言、新增覆盖、实机差额与 Lead 截图步骤。矩阵留在约定附件目录。
- 新增用例复用 Huhu 双机候选的私有 Core、loopback relay 和候选包入口。两个 Core 各用独立 socket、状态与 home，终端身份从各自 HC 直读；桌面、Vault 辅助进程、relay、两台 Core 与临时目录均登记清理。目录外归入、自然退出和双分栏草稿均使用真实进程。复用基线为 `bbba7f9f431f15cca6ea110d6b63f70d8047f450`，定位按已确认的 v5 原型 `fd8aa7a87fe9d71480f00c10b0bf49c6f592b3a4deacf0af00b65ad19aa07c6a`。外部启动参数沿用 [HC 官方 run 固定版本文档](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/docs/commands.md#hc-run)。

### 已运行的检查

- `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec playwright test tests/e2e/agents/hc08-integrated.spec.ts --list` 成功发现同一文件的 4 个用例。 [发现输出](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task12/playwright-list.log)
- 持同一验证锁，使用 Node 24.22.1 运行 `pnpm exec tsc --pretty false --noEmit -p /home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/t2bk/task12/tsconfig.hc08.json` 与 `pnpm exec oxlint -c oxlint.json tests/e2e/agents/hc08-integrated.spec.ts`，退出码均为 0。独立 tsc 配置以新 spec 为实现入口，纳入其依赖及既有桌面宿主声明。该文件的 `oxfmt` 与 `git diff --cached --check` 通过。

### Lead 待运行的 E2E

在整合了 v5 框架和工具页的 Linux 候选中运行 `tests/e2e/agents/hc08-integrated.spec.ts`。该 spec 可使用源码桌面或 Linux 候选包，使用现有候选 helper 查找官方 HC，必要时通过 `HUHU_HOMECLI_HC_BIN` 指向该二进制。

- hc08 A1 A12 双机同路径建空 Space，并发越过八色后重开保留身份与色位
- hc08 A3 A6 A9 归入目录外的远端 Shell 后，文件等待明确检出且继续原进程
- hc08 A4 保存远端同目录后重试原回执，自然退出只收起未保存组
- hc08 A16 取消远端同名 Space 操作保留本机双分栏草稿与两台 HC 进程

### 未运行的验证

E2E 用例本身、定向单测、全量套件、视觉截图、真实邀请 Web、独立服务器、官方发行检测与升级、构建、打包、安装包验收、全仓类型检查与 lint、`pnpm knip`。本票只新增 E2E，未改业务代码。强制颜色、窄触屏、两处图谱和跨入口颜色等观察按矩阵保留给 Lead。

## 阻碍与接续

无。组合验收仍以合入 v5 工作台后的同一候选为准。

## Lead 验收

2026-12-03 Lead：2026-12-04 Lead：收到 `51ef6c2c`（hc08-integrated.spec.ts，4 个用例）与覆盖矩阵。用例在整合候选上由 Lead 运行，结果写入 08 验收报告。

2026-12-04 Lead：2026-12-04 Lead：在整合头 `e89fb70b` 上运行 hc08-integrated.spec.ts：4 项中 3 项通过，「hc08 A16 取消远端同名 Space 操作…」:317 找不到 tabstrip 的「新终端」。[运行记录](/home/wta/projects/huhu/temp/dev/2026-12-03-homecli-persistent-spaces/lead/int-01/summary.txt)。hc/core 已快进到 `e89fb70b`，转 task13。

2026-12-04 Lead：hc08-integrated.spec.ts 4 项自 `ef20331c` 起在整合头全部通过。done。
