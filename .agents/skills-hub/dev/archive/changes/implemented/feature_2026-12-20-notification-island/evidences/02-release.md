# 02 · 版本与发布准备验收

[任务](../tasks/02-release.md) · [N6](../spec.md) · [操作记录](https://github.com/NAMEWTA/huhu/tree/main/.agents/skills-hub/ops/runs/2026-12-20-huhu-v0.0.14)

在 Windows x64 的同一任务树验证，范围为 a408b31b8 上的本票版本号、01 票产品、脚本、文档和测试变动。首次远端检查见发布 run.md。

- 根版本从 0.0.13 调到 0.0.14。运行 `node scripts/sync-version.mjs` 更新 32 处版本，`node scripts/sync-version.mjs --check` 复核根项目、应用、共享包、内置插件清单和 CLI。README 下载链接与文件名指向 v0.0.14。
- `pnpm build` 成功。包括 CLI、独立 Web、桌面主进程、预加载与渲染资源，以及根 check:ok-css。两份桌面样式报告 A、B、C 类冲突均为 0。本地构建发生于提交前，build-info 中 a408b31 是基线，正式制品由标签构建。
- `pnpm lint` 首次发现 packaged.spec.ts 回调解构为空，按现有用法改为 test.info()。第二次发现通知中心按钮上的 className 违反共享控件入口规范，保留 ghost 变体并由父容器依据语义属性布局。最终 lint 通过，含全部界面规则与样式检查。
- `pnpm typecheck` 通过，按根脚本对 vendor 和工作区逐个执行。变更后复跑工作台定向单测并在同一构建补验 Web 入口，详见 [01 验收](01-island.md)。

以上验证最终失败 0、跳过 0，首轮两次静态检查失败记录分别见主检出 `temp/skills-hub/dev/2026-12-20-notification-island/lint.log` 与 `lint2.log`。Windows 仅执行无界面的检查。串行任务分别复测可用物理内存和 C、D 卷，NTFS 无 inode 读数。未在本机制作安装包或运行有界面的 Electron。发布以 GitHub Actions 的实际标签作业、附件和公开状态验收，推送后在同轮操作记录补入远端结果。
