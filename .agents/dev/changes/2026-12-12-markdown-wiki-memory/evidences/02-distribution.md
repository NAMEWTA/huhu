# W02 · 分发清理

[原票](../tasks/02-distribution.md) · [源码交回](../../../../system/herdr-core/2026-12-13-alignment/t2rm/report01.md)

2026-12-13 在 `alignment/wiki`（父提交 `429675fd3cbb01436078e01055377609d304f8d3`）按文件复核。预览工作流删除打包前的跨修订向量脚本提取。桌面 before-pack 保留技能生成，删除扩展下载。Server 去掉额外复制，Docker 上下文恢复为白名单，启动器去掉环境注入。用 `rg 'knowledge-vector|sqlite-vec|VECTOR_EXTENSION|vec0\.so' .github apps/*/scripts apps/desktop/{electron-builder.yml,src/main} apps/server/{bin,deploy} scripts docs/upstream/ledger.md` 未发现命中。

已读桌面 supervisor、包内 CLI、干净 Server 首登和重启的断言，包含 Web 路径、技能、ASAR 内外、Node 架构、实际执行文件与环境检查。首轮只验收源码交回。与 W01 合在同一提交后复查 notices 和全局残留。单测、干净输入和含旧缓存输入的 Linux 实包及容器检查尚未运行。原主检出有旧的忽略资源，合入前保全原件，避免误提交。

在源码检出离线按锁文件安装，`pnpm notices` 成功生成 1,477 项依赖声明，移除 sqlite-vec 构件与旧探针两处，保留通用全文与中文词表。已同批提交 `eb7a359f08c0fd4327e808a854707d04fe60a0c9`，生成日志在批次开工目录 `notices/run.log`。[独立审查](../../../../system/herdr-core/2026-12-13-alignment/t2s9/report02.md)的 W02 部分只覆盖源码。
