# W02 · 分发清理

[原票](../tasks/02-distribution.md) · [源码交回](../../../../../../tools/herdr-core/2026-12-13-alignment/t2rm/report01.md)

2026-12-13 在 `alignment/wiki`（父提交 `429675fd3cbb01436078e01055377609d304f8d3`）按文件复核。预览工作流删除打包前的跨修订向量脚本提取。桌面 before-pack 保留技能生成，删除扩展下载。Server 去掉额外复制，Docker 上下文恢复为白名单，启动器去掉环境注入。用 `rg 'knowledge-vector|sqlite-vec|VECTOR_EXTENSION|vec0\.so' .github apps/*/scripts apps/desktop/{electron-builder.yml,src/main} apps/server/{bin,deploy} scripts docs/upstream/ledger.md` 未发现命中。

已读桌面 supervisor、包内 CLI、干净 Server 首登和重启的断言，包含 Web 路径、技能、ASAR 内外、Node 架构、实际执行文件与环境检查。首轮只验收源码交回。与 W01 合在同一提交后复查 notices 和全局残留。单测、干净输入和含旧缓存输入的 Linux 实包及容器检查尚未运行。原主检出有旧的忽略资源，合入前保全原件，避免误提交。

在源码检出离线按锁文件安装，`pnpm notices` 成功生成 1,477 项依赖声明，移除 sqlite-vec 构件与旧探针两处，保留通用全文与中文词表。已同批提交 `eb7a359f08c0fd4327e808a854707d04fe60a0c9`，生成日志在批次开工目录 `notices/run.log`。[独立审查](../../../../../../tools/herdr-core/2026-12-13-alignment/t2s9/report02.md)的 W02 部分只覆盖源码。

### Windows x64 · 2026-12-15

产品 7ea92b923acc4dd895a240937350f053749bccd3。联合目录 freeze-7ea92b923，12-notices 按本机安装树生成 1,394 项，单独存为 windows.md 并核对包中摘要，通用清单保留原件。首次自动打包因该清单变化未启动，另一次缓存位于项目 ESM 目录导致图标工具加载失败。13-package-ext 使用任务临时目录，生成未签名 HUHU-0.0.5-win32-x64.exe，14-checksum 和 14-cache-compare 的 SHA-256 为 `655236ed9df91f460c2127c5a9bceaa02ece5a1411f82f362b39116d5c320fbd`。

14-audit 首先传入非本机 ASAR 路径分隔符，14-audit-native 将 tween.js 目录视作文件。14-audit-files 修正两处读取，核对 ASAR 内 63,226 项及外部 634 项。14-cache 在旧资源路径 win32-x64/vec0.dll 放入唯一纯文本标记，用同一构建重新打目录包，完成后按内容删除该标记。两份 resource-check.json 均无旧扩展或标记命中。初次清单完全相等断言失败，差集仅为 NSIS 在生成安装程序时添加的 elevate.exe。14-cache-compare 逐项确认该差异、其余 63,859 项路径及引擎、构建身份、Web、CLI、声明五个摘要相同。未运行异平台包或容器。

### 2026-12-15 · Wiki 删除修复后的交付包

保留上轮对照包。freeze-552bd3722 使用隔离缓存和外部输出目录，先按 Windows 依赖生成声明，校验一致后打包，最后按原字节恢复通用声明。D:/huhu-win-1214-1bcfae9/release-552bd3722/HUHU-0.0.5-win32-x64.exe 未签名，SHA-256 为 `378cf4c589ce1867b3885f51ed354232aebfb8e0dd63ff62aada6c979d6cc695`。14-audit 误用旧脚本，读取 tween.js 目录失败。14-audit-files 按文件类型核验 63,226 个 ASAR 项与 634 个外部项，errors 为空，包内元数据为 552bd37220dbbd373c02cf208209bc0f4d5f19fb，引擎摘要 `78ae140f84843f4b05fd87c014ba031b6daf81d22238f1041490f87e67744998` 与构建相符。旧缓存标记对照沿用前轮，未重跑。线上安装包由发行作业独立构建，摘要以随附清单为准。
