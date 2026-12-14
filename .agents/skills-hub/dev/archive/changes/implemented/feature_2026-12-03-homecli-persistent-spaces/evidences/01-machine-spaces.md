# 01 在选定机器保存和重开 Space · 验收报告

**整合候选验收通过（Linux，双隔离 HC），原型截图对照完成；独立测试服务器与系统强制颜色截图未验证。** 实现位于 `hc/core`：`ca940b3f`（Space 记录格式 3、机器管理、Space 菜单、色板）、`46750615`（既有用例同步新入口）。

## 分支定向验证（2026-12-04，Linux，Lead）

- `ca940b3f`：`homecli-machines.spec.ts` 12 通过、2 失败。两项都是旧用例定位：机器行 `has` 子定位器把外层对话框一起带进去；`新建 Worktree` 已改为菜单项「新建 Git 工作树…」。`46750615` 修正。
- 先构建 vendor 类型后，`@huhu/plugin-homecli` 类型检查通过。
- `2c2db0a5`：整文件 20 通过。[摘要](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/lead/t2bk-05/summary.txt)
  - 「hc01 A1 A7 A12 同路径按机器保存，重开恢复上次选择与颜色，隐藏恢复和删除只影响配置」
  - 「hc01 A14 窄窗的机器行展开完整 SSH 目标与原因，键盘重试一次并刷新当行」
  - 「hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space」
- `tests/e2e/workflows/acceptance.spec.ts` 中「Space 可以编辑（改名）与删除（只删配置，不动目录文件）」从新 Space 菜单进入，通过。

## 整合候选验收（`1cf89f5d`，2026-12-04，Linux，Lead）

- 「hc08 A1 A12 双机同路径建空 Space，并发越过八色后重开保留身份与色位」在两台隔离 HC 上比对两份 `hc ls`，重开前后进程数不变。真实独立测试服务器未做。
- 「hc08 A16 取消远端同名 Space 操作保留本机双分栏草稿与两台 HC 进程」与 hc06 的 A16 收起全部视图在菜单接线后通过。
- 全量运行发现选中 Space 行的文字对比度只有 3.93:1（`--accent-text` 叠在 `--accent-soft` 上，12px）。`6e55a899` 改为沿用正文色，选中态仍靠底色与字重表达，axe 复验通过。
- 原型 v5 对照：`stage3-space-menu` PASS；`stage3-remote-menu`、`stage3-machines`、`stage3-hc-check` P1（标题字号、行尾图标样式、详情多出「维护操作」）。[第八轮评审](../../../../../../../../temp/skills-hub/dev/2026-12-03-homecli-persistent-spaces/visual/reviews-r8/b1.md)
- 色槽在明暗主题下已截图；强制颜色只核对了 CSS。
- 全量候选结果见 [08 组合验收](08-integrated-acceptance.md)。

[任务与验收条件](../tasks/01-machine-spaces.md)
