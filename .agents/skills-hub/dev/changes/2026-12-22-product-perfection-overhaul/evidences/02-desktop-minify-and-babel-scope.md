# A02 桌面渲染器开启压缩与 Babel 编译精准过滤验收报告

- **原票**：[02-desktop-minify-and-babel-scope.md](../tasks/02-desktop-minify-and-babel-scope.md)
- **分支与提交链**：
  - 实施分支 `feat/a02-desktop-minify`（父分支 `feat/workbench-delivery-integration` 基线 `05cd30b9ebdb4fd11aa644b546be158f81107c6f`）：`5fcf0c881` → `38af2f612` → 终提交 `30b6605f8e32e21945a81fddf59cc79556b1cfe7`
  - 整合双亲合并提交：`4c4800fe99c692d84eb3a25a090021156e1dc6cb`（`parents = 05cd30b9e 30b6605f8`，验证树 `78152d6e3644cb99832c6416fc5c2d2e0ad9a6d7`）
- **实施与独立审查回执**：
  - 实施（`t1gp` / `gpt-6.3-astra` `xhigh`）：[report01.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gp/report01.md) · [report02.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gp/report02.md) · [report03.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gp/report03.md)
  - 独立审查（`t1gm` / `gpt-6.3-astra` `high`）：[report02.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report02.md)（规格核实 144/144 非测试宏文件全转换、0 残留宏、160 个 Lucide 图标导出与 3 项重放补丁字节一致；Lead 按原票目录过滤规格批准合入）
- **平台与环境**：Windows 11 x64，Node `v24.21.0`，pnpm `12.10.1`，Vitest `3.2.7`，空闲 RAM `34.08 GiB`。

## 交付与实测结果

1. **桌面压缩与构建提速（Lead 整合树 `wt-integration` @ `4c4800fe9` 实测对照 `f5f3dffdc` 基线）**：

| 指标 | 基线（`f5f3dffdc` / `v0.0.23`） | A02 整合后（`4c4800fe9`） | 变化 |
| --- | ---: | ---: | ---: |
| 根 `pnpm build` 总耗时 | 71,075 ms | **40,570 ms** | **-42.9%** |
| Desktop `out/renderer/index.html` 直接引用原始字节 | 9,583,088 B | **5,031,241 B** | **-4,551,847 B (-47.5%)** |
| Desktop 主入口 `index-*.js` 原始 / gzip | 4,027,082 B / 887,804 B | **2,021,607 B / 614,796 B** | **-49.8% / -30.8%** |
| Desktop 入口全部 JS 原始 / gzip | 8,887,989 B / 2,018,131 B | **4,479,340 B / 1,362,896 B** | **-49.6% / -32.5%** |
| Desktop 入口全部 CSS 原始 / gzip | 695,099 B / 145,983 B | **551,901 B / 125,135 B** | **-20.6% / -14.3%** |
| `pnpm check:ok-css`（全桌面 CSS 块） | A 0 / B 0 / C 0 | **A 0 / B 0 / C 0** | 零冲突 |

2. **Babel Lingui 过滤与编辑器依赖统一**：
   - `scripts/workbench-vite-options.ts` 精确匹配 `packages/editor/src/vendor/open-knowledge/` 与 2 个使用宏的宿主入口（`OkRoot.tsx`、`RichMarkdownEditor.tsx`），兼容 POSIX 与 Windows 路径；新增 `apps/desktop/test/workbench-lingui-filter.test.ts` 验证。
   - `shadcn@4.13.0` 由 `dependencies` 移至 `devDependencies`（供 `ok-css-build.mjs` / `globals.css` 构建期使用）；`packages/editor` 的 `lucide-react` 由 `1.24.0` 统一至 `^1.70.0`（锁定 `1.70.0`，全仓 14 包单一版本），同步更新 `file-tree-icon-sprite.ts`（`__iconData.node`）、`env.d.ts`、`PATCHES.md`、`scripts/ok-align-deps.mjs` 及 `docs/upstream/ok-parity/vendor-replay.{json,patch.gz}`。
3. **验证结果**：
   - 7 个定向单测文件 **53/53 通过**，0 失败，0 跳过。
   - `node scripts/ok-patches.mjs --check`（590 登记、0 未登记、0 多余）与 `node scripts/ok-patches.mjs --check-vendor-directories` 均退出 0；完整 1,545 文件离线重放字节零差异。
   - 整合树 `pnpm build` + `pnpm check:ok-css` 通过（退出 0）。
   - 未运行项：Wave 1 组合 E2E（含 `tests/e2e/knowledge/i18n-zh-hans.spec.ts`）与 E1 解析耗时对比留待 Wave 1 组级门禁与 A14/A24 串行执行。

## 结论

A02 全部交付目标达成，已双亲合入 `feat/workbench-delivery-integration`（`4c4800fe9`），**验收通过**。

### 整合实跑复核

Windows 独立桌面 `tests/e2e/knowledge/i18n-zh-hans.spec.ts` 的 H03 三例，初次两过一败。核对编辑器、菜单、树、详情及全部斜杠命令，语言切换空态修正后复跑保留未保存草稿的用例通过。分别见主检出 A 临时目录 w1-alignment-01、w1-alignment-02 和整合修正 `e4ea3132a`。首次资产直接引用的文件大小与 A14 要求的实际获取、编译时间分别记录，不以此推断首次可操作提速。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

[Windows 构建与门禁](../../2026-12-22-workbench-delivery-program/source/windows-unit-cad96c923.json) 在 cad96c923 双宿主生成成功。保留原构建告警。实际请求和原始体积见 [A14](../../2026-12-22-workbench-delivery-program/source/windows-a14-cad96c923.json)。
