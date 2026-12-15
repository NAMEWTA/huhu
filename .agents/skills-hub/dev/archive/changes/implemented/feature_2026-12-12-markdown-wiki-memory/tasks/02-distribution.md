# 02 从下载、CI 和成品中移除向量扩展

**[源码已交回，实包待验](../evidences/02-distribution.md)，直接依赖无。** [S1](../spec.md#s1-完整撤掉向量搜索) · [分发清单](../reuse.md) · [项目约束](../../../../../../../../AGENTS.md)

本票拥有分发脚本、工作流、探针、原生资源、环境注入、依赖清单和现行分发说明。可单独核对这些入口，Lead 在同一整合版本上核对所有发行配置并检查本机适用的成品，其他平台由发布 CI/CD 打包。[本批测试范围](../../process_2026-12-13-program-system-alignment/validation.md#本批测试范围)

**代码入口**　沿 `.github/workflows/preview-platforms.yml`、`apps/desktop/{scripts/before-pack.cjs,electron-builder.yml,src/main/engine-supervisor.ts}`、`apps/server/{scripts/package.mjs,bin/huhu,deploy/Dockerfile.dockerignore}` 核对。清理 [台账](../../../../../../../../docs/upstream/ledger.md) 中失效的探针和混合检索说明，保留仍用的字典与来源。按新方案注明固定来源，交 Lead 运行 `pnpm notices` 再核对生成文件。不要手改生成文件或删除共享缓存。

## 验收

- [ ] 源码级核对本票拥有的路径，预览流程不再从另一修订取回脚本，桌面打包仍执行 CLI 技能步骤，Server 仍带 Node，启动不注入专属环境变量。
- [ ] 更新 `apps/desktop/test/engine-supervisor.test.ts` 断言和 `tests/e2e/workflows/linux-server-package.spec.ts` 的“干净服务包首登与重启”。测试检查实际成品清单，不依赖缺失时临时下载。
- [ ] 提供 Lead 可复查的检查路径。分别列出应用资源、Server 归档和容器上下文，在干净输入和含旧缓存输入下都应没有扩展目录或动态库。成品实测和全局清零由计划的整合验收负责。
