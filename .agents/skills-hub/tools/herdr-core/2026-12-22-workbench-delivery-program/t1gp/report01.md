# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report01.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\02-desktop-minify-and-babel-scope.md`（由 Lead 维护）
- 执行结果 — blocked（压缩、宏过滤、shadcn 归位及定向验证已提交，lucide-react 统一需要改动本票禁写的 vendor 文件）

## 成果与运行指针

- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，分支 `feat/a02-desktop-minify`。已核对本机 `HC_TERMINAL_ID=t1gp` 和 manifest 的 `task01.md / active`。
- 提交 — `5fcf0c881fb9c675136b20dd8af145a67736b164`，父提交 `05cd30b9ebdb4fd11aa644b546be158f81107c6f`。已核对暂存清单，`git diff --check` 通过，提交后 `git status --short` 为空。结果由终端交回，无运行附件。
- `apps/desktop/electron.vite.config.ts` 只为 renderer.build 开启 `minify` 与 `cssMinify`。桌面和 Web 继续使用独立 HTML 与 CSP，入口、preload、权限、运行逻辑和构建图不变。
- `scripts/workbench-vite-options.ts` 为桌面和 Web 共用的 Babel 插件设置路径过滤。`git grep -l -E '@lingui/(core|react)/macro' -- .` 在基线共命中 167 个文件，其中 156 个在 `packages/editor/src/vendor/open-knowledge/app/src/`（含测试），另有 `packages/editor/src/rich/OkRoot.tsx:5` 和 `RichMarkdownEditor.tsx:11`。这两个入口的脚注提示与文档加载提示都需要宏。剩余 8 个宿主测试和 1 个 vendor 测试配置仅使用替身或别名。过滤器覆盖 OK 内 JS/TS 源码和这两个宿主文件，排除其他宿主源码、CSS 和 PO。
- `apps/desktop/test/workbench-lingui-filter.test.ts` 检查桌面压缩选项、POSIX/Windows 路径、查询参数和同名前缀误匹配。用实际 Babel 钩子转换 `comments/store.ts`、`comments/CommentBubbleButton.tsx` 和两个宿主入口，确认无残留宏导入，`EditorAssetMenu.tsx` 返回未转换。
- `packages/editor/package.json` 和 `pnpm-lock.yaml` 将 `shadcn@4.13.0` 原版本移入开发依赖。未发现 JS 运行时导入。上游 `app/src/globals.css:3`、生成的 `src/ok/ok-globals.css:6` 与 `scripts/ok-css-build.mjs:15,24` 均需 `shadcn/tailwind.css`。经下述互斥命令以 `install --lockfile-only --offline --ignore-scripts` 同步成功，锁文件只移动该条目，无版本变动。

### 定向验证

Windows 11 Pro、Node 24.21.0、pnpm 12.10.1、Vitest 3.2.7。临时目录和依赖仓库在 D 盘。启动前可用物理内存均超过 33 GiB，C、D 盘分别可用约 44、250 GiB，NTFS 不提供 inode 统计。每次只运行下表一个文件，命令如下。

```powershell
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <单个测试文件>
```

| 文件 | 通过 |
| --- | ---: |
| `apps/desktop/test/workbench-lingui-filter.test.ts` | 2 |
| `apps/desktop/test/workbench-vite-options.test.ts` | 1 |
| `packages/editor/test/compact-agent-highlight.test.tsx` | 3 |
| `packages/editor/test/document-images.test.tsx` | 3 |
| `packages/editor/test/host-fetch-scope.test.tsx` | 6 |
| `packages/editor/test/file-tree-feedback.test.tsx` | 8 |
| `packages/editor/test/host-feedback.test.tsx` | 27 |

合计 7 文件 50 通过，0 失败、0 跳过、0 在执行。新增测试补充非命中模块实际返回值断言后再次通过，按最终版本计一次。编辑器行为测试使用宏替身，真实宏编译由配置测试抽查。测试中的模拟请求错误、表头容器提示和工具弃用警告未导致失败。

## 阻碍与接续

- 编辑器锁定 `lucide-react@1.24.0`，其他 13 个工作区包声明 `^1.70.0`，锁定 1.70.0。静态核对编辑器 88 个命中文件，1.70.0 保留了用到的 159 个普通运行时导出及 2 个类型。但 `packages/editor/src/vendor/open-knowledge/app/src/components/file-tree-icon-sprite.ts:1-3` 从 bot、link-2、lock 子路径直接导入 `__iconNode`。本机 1.24.0 均导出该字段，1.70.0 三者均只提供 `__iconData` 和默认导出。该模块在顶层构造图标，`FileTree.tsx:1203` 直接使用。只改版本会令文件树缺少导出，已有 8 个文件树用例在 1.24.0 上通过。
- task01 禁改 vendor 源码，因此本次保留 1.24.0 和 `scripts/ok-align-deps.mjs` 原规则。该脚本按上游锁文件重设新增运行时依赖，基线 `9b57d8f` 的 editor 清单不含 lucide-react，KEEP 仅有 pdfjs-dist。需由 Lead 扩展写入范围后，参照 `packages/ui/src/components/FileIcon.tsx:129` 直接使用 `__iconData.node`，同步更新 vendor 的 `app/src/env.d.ts`、`PATCHES.md`、编辑器依赖、对齐脚本和锁文件，再按新依赖复验文件树。
- 按派发边界未执行构建、CSS 产物检查、E2E、全仓检查或打包。请 Lead 串行运行 `pnpm build`、`pnpm check:ok-css`，以 9,583,088 B 为原票基线逐文件核对入口字节及解析耗时，完成双宿主冒烟与 `tests/e2e/knowledge/i18n-zh-hans.spec.ts` 的 H03 中文知识库、斜杠命令和语言切换保留草稿用例。尚无压缩后字节或提速结论。

## Lead 验收

- 清单决定：已核对提交 `5fcf0c881` 及 `file-tree-icon-sprite.ts` / `PATCHES.md` 现状；`task01.md` 标为已接手，现派发 `task02.md` 扩展写入范围，授权统一 `packages/editor` 的 `lucide-react` 至 `^1.70.0` 并补齐 `PATCHES.md` 登记，待 `task02.md` 交付后再送独立审查与整合验收。
