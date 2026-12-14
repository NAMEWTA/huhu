# 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dx`
- task — `task08.md`
- 执行结果 — UX11 与 UI05 的 Versioning 实现、专用桌面/Web 旅程和三个相关壳层用例已提交。交 Lead 在包含 UX04 的集成候选上实跑。
- 检出 — `/home/wta/projects/huhu/.agents/dev/worktree/seven-homecli-environment`，分支 `batch/seven-versioning`，交付提交 `99a58d2f82c91f1112339fdf5438a4b6c42262f6`，工作树干净。Mail/Ledger 保留于 `de01323113e1fa1540247b8c8a0184bbf1c5d888`，Notes 保留于 `53fd0d823ee11015b8891fc73df0585d29f9e40c`。[上票回执](report07.md)

## 实施

- `66ff6fb9a387530454e0a7894ca6e75d5997accd` 保留独立版本模块、同步设置和首页贡献。文件历史与 Git 复用共享主从布局，沿用 820px 窄屏阈值，受限面板在可用宽度低于 600px 时也使用单栏。返回列表、改变主题及宽窄切换时保留所选修订或提交。文件历史按字面路径把文件交给 Notes，覆盖含 `#` 的路径。Web 路径继续经共享路由写入浏览器历史。
- Git 通过现有暂存与取消暂存能力批量处理整个范围，列表检索只影响显示。取消暂存重命名时同时处理原路径和新路径。标签显示计数，提交历史按说明、作者或提交 ID 查找当前加载的 50 条记录。只有实际写入的按钮显示加载，成功使用共享提醒。路径列表复用折叠离场，目录树沿用共享文件树。
- 同步页在空配置时聚焦配置入口，配置后的操作按钮各自显示进度。桌面设置一次提交先保存远端，再由本机受保护凭据接口写入认证。认证失败保留成功的远端回执和表单输入，重试同一目标的认证。自动拉取与推送共用分钟预设，并保留现有秒数输入。
- 冲突文件显示已选项与总项数，手工编辑由操作按钮移焦，窄容器把两侧从双列改为单列，采用「共同祖先」和可读文件大小。历史差异、Git 差异、同步对比及提交图谱使用具名语义表面。删除模块级通配动效覆盖，加载骨架和颜色过渡沿用共享令牌。
- `db6504356eb8ab66b35427132cb15c3a8e68724b` 独立提交三个获授权的 `shell.spec.ts` 用例。保存正文后按 UX04 直接返回资料库启动页并验证重开修订顺序与数量。另两处覆盖未配置远端时的聚焦与同步入口缺席、分目标认证以及远端和认证同次提交。
- `99a58d2f82c91f1112339fdf5438a4b6c42262f6` 保留桌面取消历史恢复后回焦到所选修订的契约，手机侧把焦点还给差异内容的操作入口或标题，并补回归单测。
- 对照 S10 与 P3 已签原型、T3 Code 的差异加载表面及 Modern Web Guidance 的主从返回和减少动效指导，落地复用项目共有组件。 [UX 原型](../../../../dev/archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/prototype-review.md) · [UI 原型](../../../../dev/archive/changes/implemented/architecture_2026-12-07-core-ui-plugin-contract/prototype-review.md#p3) · [固定参考源码](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/DiffPanelShell.tsx)

## 已验证

- 经全机锁执行 `/tmp/huhu-seven-run 12 pnpm exec vitest run plugins/versioning/test/workbench-motion.test.tsx`，最终 17/17 通过。初次单测发现认证失败后的重试可能重复保存远端，改为使用前次回执并复跑通过。
- 提交差异检查通过，11 个修改的 TypeScript／TSX 文件通过语法解析。

## 交 Lead 实跑

- `tests/e2e/workflows/versioning-ux11.spec.ts` 两个用例。「桌面版本历史打开原名笔记，Git 全部暂存、取消与提交后换色保留选择」和「独立手机 Web 全宽读提交差异，返回、浏览器后退和宽窄切换保留选择」。手机旅程检查 390px 和 320px，核对 Git HEAD 与工作区无写入。
- `tests/e2e/shell.spec.ts` 中的「文件历史：保存后立即切出 Vault 或关闭，重开只记录一次末次修订」「同步设置用 Versioning 凭据补配旧 HTTPS 目标，换目标后明确提示重新配置」「同步：配置本地远端 → 预览 → 同步；远端副本制造冲突 → 界面逐块解决并推送」。原有「版本与同步：文件历史查看/恢复；Git 页初始化、暂存、提交」继续回归。
- `tests/e2e/agents/hc10-change-graph.spec.ts` 中的 Vault 同步图谱与文本冲突用例，`tests/e2e/workflows/t3-ui-06-modules.spec.ts` 的「T3 历史差异、保险箱锁定与复制反馈」，以及候选安装包的 `git-credentials-package.spec.ts`。
- 本票未运行 Electron／独立浏览器 E2E、打包、全仓检查或视觉取证。目标尺寸下的实际布局、原生凭据存储和桌面生命周期仍待 Lead 在集成候选核验。
