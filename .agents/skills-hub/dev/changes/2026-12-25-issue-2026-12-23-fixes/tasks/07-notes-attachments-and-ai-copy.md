# 07 知识库附件命名、反向引用追踪与复制给外部 AI 工具

无前置任务。界面对应[走查记录](../prototype-review.md)中的 S7，确认后再实现可见变化。

attach 当前以同名同内容去重。保留 dir 指定目录导入、大小写与受保护路径检查。C3.01 移除 Wiki 不得删通用反链。

扩展已有定向入口 `pnpm exec vitest run plugins/notes/test/service.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

- **优先级**：P1
- **所属规格**：[spec.md §S7](../spec.md#s7-知识库附件命名反向引用追踪与复制给外部-ai-工具) · [design.md §2.6](../design.md#26-s7--知识库附件反链与-ai-复制交互) · [decisions.md D2, D3](../decisions.md)
- **来源**：[image-20.jpg](../source/image-20.jpg)
- **交互原型依据**：[prototype/index.html](../prototype/index.html) (`#s7`)，UI 部分须经 [prototype-review.md](../prototype-review.md) 确认；引擎命名与反链查询可先行准备
- **写入边界**：
  - `plugins/notes/src/shared/attachments.ts`
  - `plugins/notes/src/engine/service.ts`、`plugins/notes/src/engine/index.ts`
  - `plugins/notes/src/ui/`（编辑器操作菜单、附件预览/检查器反链面板、文件树右键菜单）
  - `apps/desktop/src/preload/index.ts`、`apps/desktop/src/main/index.ts`、`apps/desktop/src/renderer/env.d.ts`（扩展 `window.huhuHost.copyRich`）
  - 对应定向单测与 Playwright spec

## 目标行为

1. **新附件自动命名（决策 D2）**：
   - 编辑器粘贴/拖入新附件（`notes.attach` 传入 `notePath`）时，自动按 `YYYYMMDD_<source_name>_<NN>.<ext>` 命名（两位补零序号 `01`, `02`, …；当日日期基于资料库时区；`<source_name>` 取来源笔记去扩展名主体并安全清洗裁剪）。
   - 保留同内容去重（同笔记附件目录下已存在同哈希文件直接复用返回 `deduped: true`）。
   - 文件树直接拖入指定目录（无 `notePath`）保持原文件名逻辑；不批量改名历史附件；原笔记重命名时不联动改名旧附件。
2. **附件反向引用查询与界面展示**：
   - 复用已有索引 `this.d.index.backlinksTo([], [rel])` 暴露附件反链查询能力（确保覆盖 Markdown `![](...)`、HTML `<img src="...">` 与 Wiki `![[...]]` 三种引用形态）。
   - 用户打开/预览附件或在文件树右键“查看引用笔记”时，展示「被 N 篇笔记引用」列表并支持一键跳转打开笔记；0 引用时显示紧凑空态。
3. **复制笔记给外部 AI 工具（决策 D3）**：
   - 新增引擎解析能力 `notes.resolveForAiCopy` 支持 `absolute-paths` 与 `rich-html` 两种模式（严格走路径守卫校验，不泄露 Vault 外文件）。
   - 新增桌面 `window.huhuHost.copyRich({ text, html })`（Electron `clipboard.write`），Web 端采用 `ClipboardItem` 并对受限环境提供清晰降级提示。
   - 在笔记工具栏/更多菜单与命令面板中提供「复制给 AI（含绝对路径）」与「连带图片富文本复制」，保留原有普通复制不变。

## 验收标准

- **AC7.1**：在 `2026-12-23-ISSUE.md` 连续粘贴两张不同截图生成 `YYYYMMDD_2026-12-23-ISSUE_01.png` / `_02.png`，重复粘贴同内容复用去重；历史旧附件保持原名。
- **AC7.2**：查看被多篇笔记（含 Markdown 与 `<img>` 语法）引用的附件，反链列表准确列出全部引用笔记并可点击跳转；移除引用保存后反链实时更新。
- **AC7.3**：「复制给 AI（含绝对路径）」写入剪贴板的笔记中所有本地附件均已替换为真实有效的本机绝对路径，正文无损且 Toast 提示转换数量。
- **AC7.4**：「连带图片富文本复制」同时写入含内联图片的 HTML 与纯文本 Markdown，Web 端受限时优雅降级提示；定向单测与 E2E spec 覆盖完整闭环。
