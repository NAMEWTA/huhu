# 14 单构建图双薄入口、10 插件全量按需分包与 ASAR/CSP 核验

规格：[spec.md](../spec.md) 第三节第 1 条、[decisions.md](../decisions.md) D-01、[performance-engineering.md](../performance-engineering.md) 第一节（K11/F01/F55）、[roadmap-and-prototype-plan.md](../roadmap-and-prototype-plan.md) W2-C。
共享上下文：[plan.md](../plan.md) 共享上下文与 [01](01-perf-baselines-e1-e3.md) 的 E1 首屏资产与冷启动基线（**K11 硬红线：Desktop 与 Web 必须保留各自独立 HTML、独立 CSP、独立资产清单与无桌面依赖的 Linux server 包，禁止内联首帧脚本**）。
影响关系：消除 Desktop（`out/renderer`）与 Web（`extraResources/web`）双份冗余构建与 10 个内置插件顶层静态导入，直指入口 JS ≤ 600 KB gzip / 入口 CSS ≤ 120 KB 原始字节目标；为 `23` 发版校验流水线提供 `check-asar-contents.mjs`。
交付：改造为单构建图输出两份薄入口——`desktop.html`（`huhu-app://`、`window.huhuHost`、桌面沙箱 CSP）与 `web.html`（登录页/公开路由、Web 专属 CSP、Web 专属静态资产清单）；同步更新 `apps/desktop/src/main/index.ts:177,345` 与 `packages/kernel/src/server/web-assets.ts:23,68-78` 的入口文件名映射与公开目录；首帧主题脚本改为同源静态外链（零内联 `<script>` 违背 CSP）；10 个内置插件与系统页经 `builtin-ui-registry.ts` 字面量 `import()` 全部实现按需懒分包；新增 `scripts/check-asar-contents.mjs` 校验 `app.asar` 与 `extraResources` 合规且 Linux 服务端归档零桌面依赖；确认 `pnpm check:ok-css` 覆盖全部桌面 CSS 分块；重跑 E1+E2 首屏字节与冷启对比。
直接依赖：[02](02-desktop-minify-and-babel-scope.md) 的 Desktop `minify: true` 与 Babel 范围配置；[11](11-builtin-plugin-registry-and-format-baseline.md) 的声明式 `builtin-ui-registry.ts` 字面量 `import()` 登记表。
边界：唯一写入者覆盖 `apps/desktop/electron.vite.config.ts`、`apps/web/vite.config.ts`（或合并构建配置）、`apps/desktop/src/main/index.ts:177,345`、`packages/kernel/src/server/web-assets.ts:23,68-78`、`apps/desktop/electron-builder.yml`、`scripts/check-asar-contents.mjs`（拟新增）及 `packages/workbench-app/src/workbench.tsx` 入口静态导入清除；严禁削弱任一宿主 CSP、放行内联脚本或向 Web 包泄露桌面私钥/桥接代码。
当前代码指针：`apps/desktop/electron.vite.config.ts`、`apps/desktop/src/main/index.ts:177,345`、`packages/kernel/src/server/web-assets.ts:23,68-78`、`apps/desktop/electron-builder.yml:12-22`、`packages/workbench-app/src/workbench.tsx:6-16`；拟新增 `scripts/check-asar-contents.mjs` 与同源首帧主题脚本。

## 实施要点
- 按 Desktop / Web 宿主与“无库 / 登录 / 恢复 Home / 直达 Notes”四条路径分别统计实取入口 JS gzip、入口 CSS 原始字节、字体字节与解析耗时；禁用插件独占 chunk 与共享依赖分开列账，绝不把首屏请求挪后就伪称为消失。
- `web-assets.ts` 仅允许暴露明确登记的 Web 公开资产清单，严禁因共享输出目录把 `desktop.html` 或桌面专有脚本暴露给未登录 Web 访问。
- 保留受控媒体路径与独立 Linux server 构建产物零桌面依赖验证。

## 验收
- [ ] `pnpm build` 与 `pnpm check:ok-css` 全绿（覆及所有桌面 CSS 分块）；实测 Desktop 与 Web 入口 JS ≤ 600 KB gzip、入口 CSS ≤ 120 KB 原始字节，并按四条路径分列字节、字体与禁用插件独占块。
- [ ] `desktop.html` 与 `web.html` 拥有各自独立 CSP（零内联 `<script>` 报错），`apps/desktop/src/main/index.ts` 与 `packages/kernel/src/server/web-assets.ts` 路径映射通过单测与真实启动验证；独立 Web 服务禁止访问桌面专有文件且 Linux server 包零桌面依赖。
- [ ] 运行 `node scripts/check-asar-contents.mjs` 核验 `app.asar` 与 `extraResources` 无重复无用构建冗余且通过合规校验（含负向违例夹具测试）。
- [ ] 在 L1/L2/L3 上重跑 E1 冷启动探针并与 [01](01-perf-baselines-e1-e3.md) 基线双侧对照，记录六起止点毫秒变化与总 RSS。

## 验证入口
- 实施者运行 `packages/kernel` `web-assets` 单测与 `scripts/check-asar-contents.mjs` 夹具测试。
- Lead 串行执行 `pnpm build`、`pnpm check:ok-css`、桌面/Web 启动烟测及 E1 对比采样（RAM ≥ 20 GiB）。
