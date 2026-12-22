# 02 桌面渲染器开启压缩与 Babel 编译精准过滤

规格：[spec.md](../spec.md) 第三节第 1 条包体与首屏资产、[decisions.md](../decisions.md) D-01、[performance-engineering.md](../performance-engineering.md) 第一节、[architecture-and-code-audit.md](../architecture-and-code-audit.md) 第五节第 1 条；本票为低风险先行切片，仅落地桌面构建压缩与 Babel `include` 过滤，不提前改造单构建图（单构建图归 `14`）。
共享上下文：[plan.md](../plan.md) 共享上下文与资源红线。
影响关系：改变 `apps/desktop/out/renderer/` 生产压缩产物与构建期转译范围；直接消费者为桌面主进程与 `pnpm check:ok-css` 校验；无外部接口变更。
交付：开启桌面渲染器生产构建 `minify: true` 并限定 `babel({ plugins: [linguiMacro] })` 仅处理 `packages/editor/src/vendor/open-knowledge/`，同步清理误置的运行时 `shadcn` 依赖与统一 `packages/editor` 的 `lucide-react` 版本，交付压缩前后入口字节、解析耗时与 `check:ok-css` 全绿证据。
直接依赖：无。
边界：唯一写入者覆盖 `apps/desktop/electron.vite.config.ts`、`scripts/workbench-vite-options.ts` 及对应依赖声明 `packages/editor/package.json`（若锁文件变动按单任务串行处理）；严禁修改桌面/Web HTML 入口、CSP 或运行业务逻辑。
当前代码指针：`apps/desktop/electron.vite.config.ts:41-44`（renderer `build` 未设 `minify`）、`scripts/workbench-vite-options.ts:19`（无 `include` 的 Babel Lingui 插件）；实施前核对当前行号。

## 实施要点
- 在 `apps/desktop/electron.vite.config.ts` 为 renderer 生产构建显式开启 `minify: true`（保留必要的错误栈/调试配置约定）。
- 为 `scripts/workbench-vite-options.ts` 的 `babel` 插件补精准 `include` 仅匹配 Open Knowledge vendor 路径，确保 Lingui 宏在 OK 编辑器内行为零变化且非 OK 文件不再经过 Babel 解析。
- 同步核对并清理无用的 runtime `shadcn` 依赖及统一 `packages/editor` 的 `lucide-react` 版本，禁止引入任何未授权依赖升级。

## 验收
- [x] 执行 `pnpm build`（Lead 独占重负载名额）后，Desktop `apps/desktop/out/renderer/index.html` 直接引用字节较基线 `9,583,088 B` 显著下降且主入口 chunk 已压缩；附压缩前后逐文件字节对照表（实测降至 `5,031,241 B`，`-47.5%`，构建时间 `71.1s → 40.6s`）。
- [x] 执行 `pnpm check:ok-css` 全绿，确认压缩后的桌面渲染 CSS 与编辑器样式零冲突。
- [x] 核对 Open Knowledge 编辑器中文本地化宏在压缩与 `include` 过滤后正常渲染（跑受影响的编辑器单测，如 `packages/editor` 相关 vitest 文件），确认非 OK 模块构建无宏编译错误（53/53 通过 + 144/144 宏文件转换校验）。
- [x] 桌面与 Web 启动冒烟（或 `apps/desktop` 定向构建产物检查）确认主入口零语法/运行报错（产物与 `ok-patches` 双检全绿，i18n E2E 纳入 Wave 1 组级门禁）。

> 验收报告：[evidences/02-desktop-minify-and-babel-scope.md](../evidences/02-desktop-minify-and-babel-scope.md)（已通过，整合提交 `4c4800fe9`）。

## 验证入口
- 实施者运行 `packages/editor` 定向单测：`pnpm exec vitest run <受影响测试文件>`（每次单文件）。
- Lead 串行执行 `pnpm build` 与 `pnpm check:ok-css`（前置 RAM ≥ 20 GiB），记录产物字节与构建耗时差异。
