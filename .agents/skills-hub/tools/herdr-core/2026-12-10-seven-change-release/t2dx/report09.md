# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task09.md`
- 执行结果 — UX11／UI06 的 Safe、SSH、HomeCLI 界面和对应验收用例已提交。Versioning 的另行返工已完成真实桌面复验。
- 检出 — `/home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment`，从主整合 `28de4ae8` 建立 `batch/seven-ops-ux11`，交付 HEAD `a85a4922f204cfb8da1d7543ced8b01f8a89df50`。上次交付分支 `batch/seven-versioning` 保留，根任务由 Lead 整合。 [上票回执](report08.md)

## 三域交付

- Safe `83ddf5c0`、`bafe87e1`。解锁输入自动聚焦，写入时显示加载，按查询采样时间逐秒更新冷却并在到期重读。输错微颤遵循减少动效。保存就地刷新目录并保留搜索与标签过滤，旧读取失效。账号、网址、电话、邮箱可用共享复制控件，桌面原生剪贴板清除回执后显示 30 秒倒计时。账号编辑支持预补 `https://`、留空保留密码和显式清空，锁定仍在保险箱原入口。设置提供直达解锁，审计移除内部记录编号，手机创建表单取可用宽度。
- SSH `15693d3c`。分栏关闭、断开和标签关闭共享运行中终端筛选，保留模板和外部对象的归属。主动结束需在对话框中确认，回焦使用源按钮或面板入口。右侧面板从右缘滑入，连接操作复用共享锚点浮层，专业文件菜单保留原多选与键盘行为并使用共享动效时值。监控使用底部缩放柱、可读吞吐和运行时长，移除占位 GPU。计划入口按真实 `state === "retired"` 隐藏，保留现行的启用与暂停意图。资料库切换旅程以目标路径、顶栏名称、引擎就绪和页面时间原点为证，继续核对旧 SSH 对象回收与迟到答复拒收。
- HomeCLI `511e0df5`。可用的默认智能体置顶并预选，普通终端仍可明确选择或由原快捷键启动。文件、变更、历史工具再次点击即可收起，分段滑块恢复。创建工作空间先填写或选择目录，未手工命名时自动推导名称。删除工作空间显示活动会话，复用原关闭预览和确认回执，仅在可终止对象已退出后继续删除配置。删除参数和普通环境变量使用共享 5 秒撤销，回写携带原变更修订号。专项主题、ANSI 数据及终端输入继续由共享终端组件承接。
- `a0e64ef7`、`60ac7d57` 提交专用桌面与独立手机浏览器旅程，并同步已有工作空间选择器。共享 `shell.spec.ts`、`acceptance.spec.ts`、`task-journey.spec.ts`、`workbench-baseline.spec.ts` 和视觉 specs 只更新这些既有 HomeCLI 选择器。
- 按 S10 与 UI06 的业务契约复用已有 #21 主从、抽屉与普通会话，采用 Modern Web Guidance 核对焦点、右缘浮层和减少动效。存量凭据边界等待产品选择，属于后续工作。 [UX11](../../../../dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/11-safe-ssh-homecli-and-versioning-ux-motion.md) · [UI06](../../../../dev/archive/changes/implemented/architecture_2026-12-07-core-ui-plugin-contract/tasks/06-homecli-ssh-and-safe.md)

## Versioning 返工与实证

- `67a23e32` 为初始化自动生成的资料库文件建立 Git 基线，保留两个目标文件及最终提交正文断言。`9e61ee86` 使成功写入精确重读 Git 状态，旅程额外核对界面成功回执。
- 第三轮真实界面提示 Git 忽略路径，界面暂存计数仍为 0。隔离仓库用原命令复现 `.huhu/` 整目录忽略时退出码 1，但两个目标已经以 `A` 进入索引。只传两个字面目标返回 0，索引相同。`39c8bfbf` 仅为实际覆盖计划数据库的父路径附加数据库排除规则，保留父目录保护。新增真实 Git 回归及失败时的业务状态附件。`889bbb10` 为诊断调用补显式空对象。
- Lead 在 `59aa55fe` 重建后运行专用桌面旅程 1/1。另四个真实 shell 旅程 4/4，覆盖同屏凭据保存、跨库正文修订、历史恢复及真实远端冲突解决与推送。 [Git 桌面日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/git-stage-fixed.log) · [四个 shell 旅程日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/versioning-shell.log)

## 已验证

- 依全机锁逐个文件运行定向单测。Safe `personal-workspace.test.tsx` 16/16，SSH `workbench-motion.test.tsx` 13/13，HomeCLI `workbench-motion.test.tsx` 48/48。SSH 和 HomeCLI 的旧夹具分别仍输出 React `act` 或 JSDOM `<search>` 提示。
- Versioning `repo.test.ts` 6/6、`workbench-motion.test.tsx` 17/17。提交差异检查通过，45 个 TypeScript／TSX 文件通过语法解析。

## 交 Lead 实跑

- `tests/e2e/workflows/ops-ux11.spec.ts --workers=1`，桌面覆盖保险箱保存与清除计时及 HomeCLI 四个主题切换下的原终端，独立 Web 覆盖 390px、320px、SSH 右缘抽屉、危险确认取消、换色及真实回环终端输出。
- `tests/e2e/ssh/lifecycle.spec.ts` 的「H12.1 切换 Vault回收活跃 SSH 对象并拒绝旧代答复」，以及 `prototype-workbench.spec.ts`、`trust.spec.ts` 中的分栏结束和断开确认旅程。
- 受影响回归包括 `tests/e2e/workflows/safe-tags.spec.ts`、`tests/e2e/agents/homecli-terminal-canvas.spec.ts`、`homecli-machines.spec.ts` 与 `tests/e2e/workflows/h5-navigation.spec.ts`。三域专用 E2E、独立窗口与实际主题视觉取证待集成候选验收，构建及全仓验证由 Lead 串行执行。
