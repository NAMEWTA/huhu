# 09 交付包组成与重复资源

按四种格式查明运行时、自有 bundle、随包依赖和离线资源的实际字节；对已证实可省的项逐组去除。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R3、R4、R7、R8；D1、D3。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 核对构建闭包、ASAR、unpacked 与 extraResources。先复核两端重复的 PDF/emoji/静态块，再测同压缩空壳包和完整包；每个候选用文件字节与离线读路径验证。 |
| 验收判据 | Windows/macOS/Linux 安装和冷启，桌面、受邀 Web、CLI、PDF cmaps/wasm、字体、向量和对应平台原生助手都可用。分别报告安装包字节、安装后字节、冷载入、校验和及 50%/1% 缺口。 |

现有代码与验证入口包括 [electron-builder.yml](../../../../../../../../apps/desktop/electron-builder.yml)、[before-pack.cjs](../../../../../../../../apps/desktop/scripts/before-pack.cjs)、[check-asar-contents.mjs](../../../../../../../../scripts/check-asar-contents.mjs)、[packaged.spec.ts](../../../../../../../../tests/e2e/packaged/packaged.spec.ts)。

tasks-nexttodo 关系图的 `@xyflow/react`、`elkjs` 属于基线内容，不得移除或换成降级渲染；只能在渲染结果不变的前提下调整加载与打包方式（[D12](../decisions.md)）。

执行结果和未验证项写入[同名验收报告](../evidences/09-distribution.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
