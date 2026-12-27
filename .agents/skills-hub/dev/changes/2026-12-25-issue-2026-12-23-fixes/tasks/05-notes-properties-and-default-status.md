# 05 知识库笔记属性新建行修复与新建笔记默认「状态: 未完成」

无前置任务。界面对应[走查记录](../prototype-review.md)中的 S5，确认后再实现可见变化。

create 有 blank、body、本地模板三条输入。保留显式状态及正文，日记与导入不补字段。属性编辑测试沿用 FrontmatterRow.enum.dom.test.tsx。

扩展已有定向入口 `pnpm exec vitest run plugins/notes/test/service.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

- **优先级**：P1
- **所属规格**：[spec.md §S5](../spec.md#s5-知识库笔记属性新建属性行修复--新建笔记默认状态-未完成) · [design.md §2.4](../design.md#24-s5--知识库笔记属性新建行) · [decisions.md D1, D5](../decisions.md)
- **来源**：[image-18.png](../source/image-18.png)
- **交互原型依据**：[prototype/index.html](../prototype/index.html) (`#s5`)，UI 部分须经 [prototype-review.md](../prototype-review.md) 确认；引擎默认属性部分无阻塞
- **写入边界**：
  - `packages/ui/src/styles/components/core.css`（隔离 `.ok-root` 表单元素跨层污染）
  - `packages/editor/src/vendor/open-knowledge/app/src/components/FrontmatterRow.tsx`、`AddPropertyNameField.tsx`（及对应 OK 单测）
  - `plugins/notes/src/engine/service.ts`、`plugins/notes/src/shared/` 模板渲染（注意与 07 协调 `service.ts` 写入边界）
  - 对应定向单测与 Playwright spec

## 实证根因

1. **样式跨层污染**：层序为 `@layer theme, tokens, base, vendor, components, shell, modules;`。`packages/ui/src/styles/components/core.css:37` 在 `@layer components` 对全局 `input:where(:not(...))` 设置了 `width: 100%; border: 1px solid ...; min-height: var(--field-h);`，直接覆盖了 `.ok-root` 内处于 `@layer vendor.ok-utilities` 的 `AddPropertyNameField` 工具类 `w-32 h-7 border-transparent`，导致属性名框撑爆整行并把右侧值控件与 `添加` 按钮挤到重叠。
2. **默认属性缺失**：`notes.create` 使用的空白/普通模板未自动写入 `状态: 未完成` frontmatter。

## 目标行为

1. **彻底解除跨层样式污染与自适应修复**：
   - 将 `core.css` 中面向裸原生表单元素（`input`、`textarea`、`select`、`button`）的通用规则限定为不侵入 `.ok-root` 子树（如 `:not(.ok-root *)`），并回归验证非编辑器区域所有表单样式不受影响。
   - 微调 `AddPropertyRow` 与 `AddPropertyNameField` 的布局约束：属性名合理限宽（`w-36 max-w-[13rem] shrink-0`），值区域 `min-w-0 flex-1`，`添加` / `×` 按钮组 `shrink-0` 永不重叠；窄容器（`@max-[28rem]/prow`）整齐两行折行；完整保留原有键盘焦点与补全逻辑。
2. **新建普通笔记默认自带「状态: 未完成」（决策 D1）**：
   - `notes.create` 新建空白笔记、内置普通模板及未显式定义 `状态` 的本地模板笔记时，自动确保 frontmatter 含 `状态: 未完成`。
   - 若模板已显式定义 `状态` 字段则原样保留；日记与外部导入已有文档不自动追加。

## 验收标准

- **AC5.1**：在 360px / 640px / 1080px 三种宽度下打开「添加笔记属性」，各控件分离清晰、无重叠无微型滚动条，与确认原型 `#s5` 一致；复核 .ok-root 的作用范围，发版前再做产物碰撞检查。
- **AC5.2**：新建空白笔记与无 `状态` 字段的模板笔记后，属性面板立即显示 `状态: 未完成`，源码 frontmatter 准确，修改保存后可正确回读。
- **AC5.3**：模板已有 `状态: 进行中` 时不被覆盖；日记与外部导入文档不自动追加 `状态` 字段。
