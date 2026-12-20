# 02 · 发布 HUHU v0.0.14

[规格 N6](../spec.md) · [交付决定](../decisions.md)

依赖 [01](01-island.md) 功能就绪。Lead 负责版本、整合、文档和 GitHub 发行。对根版本与 scripts/sync-version.mjs 的目标统一升版，检查各包、内置清单和 CLI。检查工作区中的额外变更，运行根构建、桌面编辑器样式冲突检查和与变动相关的静态验证。按剧本核对合并树与被测树。源码检查及发布准备记录在本票，远端回执在同轮 ops run。

推送已验产品后，确认主线与 v0.0.14 标签指向一致。Windows x64、macOS arm64、Linux x64 两种桌面包及 Linux amd64 服务包全部到齐，与 SHA256SUMS.txt 比对成功，再审阅说明并公开。最终核对 latest、CI、归档和回收结果，保留所有旧发行。
