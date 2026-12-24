# A14 · 单构建图双宿主投影（阶段证据，不签整票）

2026-12-24 Dot Linux，用户已确认 A 原型与 39 票，但本票只完成宿主投影独立实际构建子切片。原 [A14 任务](../tasks/14-single-graph-dual-entry-and-lazy-chunks.md) 和 [总交接](../../2026-12-22-workbench-delivery-program/handoff.md) 门槛不变。

- 首败 `257f36312fc1780d56ce0ecf49f19130fbe2239b` 使用真实 Hono route 和普通合成文件：旧首页返回不登记 index，未登记 desktop JS 和旧 index 均200。复验原清单隔离正确。正式宿主 12 文件 130/131，唯一旧 IPv6 实际 host bind 后fetch timeout；不将失败改 skip。
- 真实 `pnpm build` 首次因 Vite/Rolldown 三个真实 NUL 虚拟运行时被 cwd 错标记为 desktop 来源而明确拒绝。仅允许精确三个生成 runtime ID；原独审再次指出缺失、库外、任意虚拟、嵌NUL、跨平台大小写边界，新增真实常规文件和负例首败6过1失 `missing.ts` 被认作来源，最终 canonical realpath+regular root内路径、unknown fail-closed、casefold只比较宿主前缀。独立静态复审 APPROVE。真实正式架构夹具7/7（实际 ASAR 和真实 tar 夹具、负向、共享所有权、无旧文件），`pnpm build` 原生生产投影、`pnpm --filter @huhu/web run build` 独立 Web exit0，全部CSS A/B/C=0。六直接包严格typecheck 150.05s exit0，首次入口索引类型错误已实修；完整 lint、2302文件format、knip exit0，真实 .d.mts sidecar 登记精确入口、未新增 ignore。产品 `6862db9c36ec3b47a1ed6536e101dce9b5e8191d` 提交后原 `pnpm build` 再实跑 21.124s exit0，build-info 完整同 SHA、0.0.23，树干净；原来双宿主投影实际逐SHA文件653/654，共651份/36.826MB合法共享，打包桌面投影仅2个专属文件+manifest。独立Web物理632文件、无任何 desktop/unknown来源；仍未实际制作三个安装器或Linux服务端最终archive。
- 结构性 required 入口 JS gzip约1.412/1.415MB、CSS557/559KB，**超过 A14 目标600/120KB**，实际浏览器四条路径尚未验。这是 A14 host graph 子切片，后续 10插件+系统页懒分包与真实路径预算、E1冷启动/native CSP、A15 Mono/A16 CSS仍必须完成；不可将架构夹具算真机包验收。
