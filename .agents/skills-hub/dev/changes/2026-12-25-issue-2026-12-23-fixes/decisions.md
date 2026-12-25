# 决策记录：2026-12-23 实机反馈修复与体验优化

- **日期**：2026-12-25
- **对应 Change**：[brief.md](brief.md) · [spec.md](spec.md)

---

## 产品决策（已由用户确认）

### D1. 新建笔记默认「状态: 未完成」属性的适用范围（S5）

- **决定**：所有通过工作台或 `notes.create` 新建的普通笔记（空白笔记、速记、未显式定义 `状态` 字段的本地模板）默认包含 frontmatter 属性 `状态: 未完成`。若模板本身已显式定义了 `状态` 字段，则保留模板值不覆盖；日记（daily note）与外部导入已有文档保持原样不自动追加。
- **来源**：2026-12-25 用户明确确认（选项 A1）。
- **受影响模块**：`plugins/notes/src/engine/service.ts`、`plugins/notes/src/shared/templates.ts`（或模板渲染函数）。

### D2. 知识库新附件命名规则与历史附件策略（S7）

- **决定**：
  - 编辑器内粘贴或拖入产生的新附件（携带 `notePath`）默认命名为 `YYYYMMDD_<source_name>_<NN>.<ext>`：
    - `YYYYMMDD`：写入当日日期（基于资料库时区，未配置时回退本机日期）；
    - `<source_name>`：来源笔记的文件名主体（去除 `.md`/`.mdx` 扩展名并经安全文件名清洗与长度裁剪）；
    - `<NN>`：两位补零递增序号（`01`、`02`、…；超过 99 自然扩展为 `100`）；同内容复用去重逻辑保留。
  - 仅对新粘贴/拖入笔记的附件生效，**不批量重命名**资料库内既有历史附件。
  - 原笔记后续重命名时，**不联动重命名**已有附件。
- **来源**：2026-12-25 用户明确确认（选项 A2）。
- **受影响模块**：`plugins/notes/src/shared/attachments.ts`、`plugins/notes/src/engine/service.ts`、`plugins/notes/src/ui/documents/NoteEditorSurface.tsx`。

### D3. 复制笔记给外部 AI 工具的双模式交付（S7）

- **决定**：保留原有普通复制原文行为不变，同时提供两种 AI 专用复制动作：
  1. **复制给 AI（含绝对路径）**：将笔记正文及 frontmatter 中指向资料库本地附件/图片的相对路径（Markdown `![](...)`、`<img>`、`![[...]]`）改写为本机绝对路径后写入纯文本剪贴板，便于直接粘贴给 Codex / Claude Code / agy 等 CLI 类 AI 工具。
  2. **连带图片富文本复制**：生成包含内联图片（data URI）的富文本 HTML 以及纯文本 Markdown 回退，桌面端经 `window.huhuHost.copyRich` 写入系统剪贴板（`clipboard.write({ html, text })`），Web 端经 `navigator.clipboard.write([new ClipboardItem(...)])` 写入并在浏览器受限时明确回退提示，便于直接粘贴至网页/桌面端 AI 对话框。
- **来源**：2026-12-25 用户明确确认（选项 A3）。
- **受影响模块**：`plugins/notes/src/engine/`、`plugins/notes/src/ui/`、`apps/desktop/src/preload/index.ts`、`apps/desktop/src/main/index.ts`。

---

## 架构与工程决策（基于代码与实机取证）

### D4. 桌面端模块凭据存储升级为「单主包装密钥 (KEK) + 本地加密数据密钥文件 (DEK)」架构（S4）

- **背景与实证**：当前 `apps/engine/src/module-credential-host.ts` 的 `SystemCredentialProtection` 每创建一个模块凭据密钥就在 OS 凭据库新建一条独立 Generic Credential。实机检测 Windows Credential Manager 已有 470 条通用凭据，其中 436 条为 Huhu 写入，已打满 Windows Credential Locker 配额，导致 `CredWriteW` 稳定报错 `Windows error code 8 (ERROR_NOT_ENOUGH_MEMORY)`，使邮箱保存彻底不可用。
- **决定**：
  1. **主密钥封装（KEK/DEK）**：借鉴仓库现有 `apps/engine/src/server-credential-protection.ts` 的成熟模式，桌面端 `SystemCredentialProtection` 不再为每个 `keyId` 创建独立 OS 凭据条目，改为仅在系统凭据库（或 Windows DPAPI / macOS Keychain / Linux Secret Service）持有**单条固定设备主包装密钥**（如 `HUHU.Workbench.MasterKey.v2`），再通过 HKDF-SHA256 按 `keyId` 派生子包装密钥，用 AES-256-GCM + AAD 封装每个模块数据密钥并原子落盘至 `userData/module-credentials/wrapped-keys/` 下权限受限的私密文件。
  2. **兼容零负担与一次性自愈**：按根 `AGENTS.md` 直接替换旧实现、不写双写兼容分支；同时在 Windows 首次初始化主包装密钥若恰巧撞上历史遗留 `HUHU.Workbench.ModuleCredentials.v1` 占满 Windows CredManager 配额导致 `error code 8` 时，提供明确的回收/诊断机制（仅清理确定不再被当前本地活跃 Vault 使用的孤立旧 `HUHU.Workbench.ModuleCredentials.v1` 条目，或在错误中透传精确 OS 原因而非笼统吞掉），确保用户无需手工去控制面板删 436 条凭据即可立刻恢复保存邮箱！
  3. **测试隔离守护**：确保单测/E2E 绝不向真实系统 Windows Credential Manager 写入持久化测试凭据。
- **受影响模块**：`apps/engine/src/module-credential-host.ts`、`packages/kernel/src/credentials/protection.ts`、`plugins/mail/src/engine/account-setup.ts`。

### D5. 解除 `core.css` 对 `.ok-root` 内部表单控件的跨层污染（S5）

- **背景与实证**：`packages/ui/src/styles/components/core.css:37` 处于 `@layer components`（优先级高于 OK 编辑器的 `@layer vendor.ok-utilities`），裸选择器 `input:where(:not(...))` 强制施加 `width: 100%; border: 1px solid var(--line-strong); padding: 4px 9px; min-height: var(--field-h);`，直接碾压了 `AddPropertyNameField` 的 `w-32 h-7 border-transparent`，引发属性行严重撑爆与按钮重叠。
- **决定**：在 `packages/ui/src/styles/components/core.css` 中将针对原生表单元素（`input`、`textarea`、`select`、`button`）的通用规则限定为排除 `.ok-root` 子树（如 `:not(.ok-root *)` 或等效低侵入作用域），并在 `FrontmatterRow.tsx` / `AddPropertyNameField.tsx` 同步核对窄容器 `@container/prow` 折行与按钮 `shrink-0`，彻底根除层间样式污染且通过 `scripts/check-ok-class-collisions.mjs` 与 `pnpm build` 校验。

### D6. `homecli` 终端防抖动全面复刻适配 Orca ConPTY / DEC 2026 / StableCellFit / WebGL 方案（S8）

- **背景与实证**：高帧率录屏显示 Windows 下运行 `pi` 等现代 TUI 时，终端底栏出现 100–300ms 高频半帧撕裂与跳动。对比 `temp/sources/orca` 固定提交 `f4cacbba06cf64c1c922c9570756f008156562b0`，确认 Huhu `TerminalView.tsx` 缺失四大关键能力：DEC Mode 2026 同步帧聚合、`windowsPty` ConPTY 选项、`StableCellFitAddon` + 无变化跳过 fit、以及 WebGL 渲染加速与 xterm 6 DOM 覆盖样式。
- **决定**：按 `dev-huhu-mode` 复用优先原则，直接参考/移植 `temp/sources/orca` (`f4cacbba06cf64c1c922c9570756f008156562b0`) 对应模块到 `packages/ui/src/components/`（按 Huhu 命名规范），一次性消除 Windows ConPTY 与 AI CLI TUI 抖动，同时保持纯 Web 浏览器回退与低内存降级策略。
