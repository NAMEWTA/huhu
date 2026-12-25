# 02 设置 · 网页与远程访问：局域网监听地址与紧凑布局

- **优先级**：P1
- **所属规格**：[spec.md §S2](../spec.md#s2-设置--网页与远程访问局域网监听地址与紧凑表单布局) · [design.md §2.2](../design.md#22-s2--设置--网页与远程访问)
- **来源**：[image-15.png](../source/image-15.png)
- **交互原型依据**：[prototype/index.html](../prototype/index.html) (`#view-s2`)，须经 [prototype-review.md](../prototype-review.md) 用户确认后开工 UI 部分
- **直接依赖**：UI 原型确认（`#view-s2`）
- **写入边界**：
  - `packages/contracts/src/public-host.ts`（扩展 `availableInterfaces` 字段）
  - `packages/kernel/src/server/web-listener.ts` / `public-host-config.ts`（输出本机可用非回环网卡地址）
  - `packages/workbench/src/settings/HostAccessPage.tsx`
  - `packages/workbench/src/settings/host-access.css`
  - 对应定向单测与 Playwright spec

## 背景与根因

1. `HostAccessPage.tsx` 的监听地址使用原生 `<input list="host-listeners" value={bind} />`。当默认值已为 `"127.0.0.1"` 时，浏览器自动按当前值过滤 `<datalist>`，用户点击下拉只能看到 `127.0.0.1`，完全看不到 `0.0.0.0` 或本机局域网 IP。
2. `外部访问域名（HTTPS，可选）` 折叠在 `<Disclosure label="高级选项">` 中，表单偏居左侧，导致卡片右侧留出大面积空白。

## 目标行为

1. **后端接口补充**：在 `HostAccessStatus` 中补充 `availableInterfaces`（过滤掉回环与 link-local，列出本机局域网 IPv4 及其接口名，保持稳定排序）。
2. **结构化监听地址选择**：移除 `<datalist>`，改用 `@huhu/ui` 共享 `<Select>` 提供：
   - 仅本机 (`127.0.0.1`)
   - 局域网 · 所有网卡 (`0.0.0.0`)
   - 本机各非回环局域网 IPv4（如 `WLAN · 192.168.x.x`）
   - 自定义 IP 地址…（选中时平滑展开自定义 IP 输入框；回读非预设地址时自动回显到自定义模式）。
3. **移除“高级选项”折叠与容器查询三列布局**：取消 `<Disclosure>`，启用 `container-type: inline-size`，宽容器三列同行排布「监听地址 / 端口 / 外部访问域名」，中容器两行自适应，窄容器单列堆叠，消除右侧大面积空白。
4. **整理访问地址区**：下方本机/局域网/外部域名/MCP 地址采用紧凑同行排布 + 单行截断（保留 `title`）+ `CopyFeedbackButton`，保留原有开关确认、校验、取消更改、应用设置与回读行为。

## 验收标准

- **AC2.1**：不清空输入的情况下点击监听地址选择器即可直接看到并选择「局域网 (`0.0.0.0`)」、本机局域网 IP 或自定义 IP。
- **AC2.2**：页面无“高级选项”折叠按钮；宽屏三字段同行对齐且右侧无大面积空白；窄屏不溢出不挤压；与确认原型 `#view-s2` 一致。
- **AC2.3**：切换为 `0.0.0.0` 并点击应用后，下方列出实际局域网地址且刷新回读一致；非法端口或域名校验就地报错并聚焦字段；通过定向单测与 `node scripts/check-ui-authors.mjs`。
