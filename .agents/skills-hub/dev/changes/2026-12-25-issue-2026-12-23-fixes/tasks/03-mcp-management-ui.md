# 03 MCP 管理页面 UI/UX 与微动效精修

- **优先级**：P1
- **所属规格**：[spec.md §S3](../spec.md#s3-mcp-管理页面-uiux-与微动效全面精修) · [design.md §2.3](../design.md#23-s3--mcp-管理页面-uiux-与微动效)
- **来源**：[image-16.png](../source/image-16.png)
- **交互原型依据**：[prototype/index.html](../prototype/index.html) (`#view-s3`)，须经 [prototype-review.md](../prototype-review.md) 用户确认后开工
- **直接依赖**：UI 原型确认（`#view-s3`）
- **写入边界**：
  - `packages/workbench/src/gateway/SshHostGrants.tsx`
  - `packages/workbench/src/gateway/GatewayModule.tsx`
  - `plugins/mcp/src/ui/McpSourcesPanel.tsx`（及对应插件 CSS）
  - `packages/workbench/src/shell/shell.css`（网关样式段，与 01 协调合并）
  - 对应定向单测与 Playwright spec

## 背景与问题

`MCP 管理` 页面中的 `Vault SSH 配置管理权`、`各主体的实际权限`、`外部 MCP 服务` 与底部权限说明条排版松散：主按钮孤立堆在文字下、空态是裸段落、权限表格与上文缺少层级区隔、状态用纯文本缺少语义辨识、外部 MCP 操作按钮主次不清。

## 目标行为

1. **`Vault SSH 配置管理权` 卡片重构**：
   - 使用规范 `.hu-card-head`：左侧标题 + 说明，右侧放置主按钮 `授予管理权`。
   - 授权列表使用圆角行框（`SwipeActionRow`）+ 语义 `Badge`（有效/已到期/已撤销）+ 同行撤销按钮；0 授权时展示虚线边框紧凑空态框。
   - `各主体的实际权限` 增加上分隔线与规范子标题字阶，表格置入圆角边框容器并用语义 `Badge` 呈现管理状态。
   - 撤销后的“恢复管理权”改为柔和内联恢复条，接入共享 `MOTION_TOKENS` 平滑过渡（降动效瞬时切换）。
2. **`外部 MCP 服务` 卡片重构**：
   - 头部左侧标题 + 副标题，右侧按钮明确主次（`添加服务` 主强调，`导入 JSON` / `脱敏导出` 次级按钮）；表内空态居中优雅展示；地址列截断留 `title`；连接状态与认证使用语义 `Badge`。
3. **底部安全策略提示条**：重构为圆角语义提示条（图标 + 标签 + 说明），与上方卡片齐平。
4. **完整保留全部业务能力**：授权/撤销/恢复、SSH 主机授权保存、外部 MCP 添加/导入/脱敏导出/详情查看、只读/错误态恢复全部保留并键盘可达。

## 验收标准

- **AC3.1**：视觉布局、间距与组件层级与确认原型 `#view-s3` 一致；四套主题浅/深模式与宽/窄屏均无溢出错位；通过 `node scripts/check-ui-authors.mjs`。
- **AC3.2**：授予管理权、撤销、恢复、添加/导入/导出外部 MCP 服务等全部交互定向单测与 Playwright spec 验收通过。
