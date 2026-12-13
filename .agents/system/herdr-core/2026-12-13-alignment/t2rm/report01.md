# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rm
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rm/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rm/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-markdown-wiki-memory/evidences/02-distribution.md
- 执行结果 — done

## 成果与运行指针

W02 在 `/home/wta/projects/huhu/.agents/dev/worktree/alignment-wiki` 的 `alignment/wiki` 工作区交付，基线与交回 HEAD 均为 `429675fd3cbb01436078e01055377609d304f8d3`，未暂存、提交或推送。用 `hc server status`、`hc get "$HC_TERMINAL_ID"` 核对 wta-ubuntu 默认 Core 0.1.22（bf341a064d4a7cf3ad684180ce76bddb）、t2rm 与工作目录。短观察经终端交回，无运行附件。

- 桌面与 CI 删除 `scripts/fetch-knowledge-vector.mjs`、`apps/desktop/test/probes/` 的三个专用脚本和 `.gitignore` 专项规则。移除 `.github/workflows/preview-platforms.yml` 打包前跨修订取回下载脚本的步骤。按发布手册保留打包后仅更新 `tests/e2e` 的独立步骤。`apps/desktop/{scripts/before-pack.cjs,electron-builder.yml,src/main/engine-supervisor.ts}` 去掉下载、复制和环境注入，保留技能打包与校验、Web 入口和三平台目标。
- Server 在 `apps/server/{scripts/package.mjs,bin/huhu,deploy/Dockerfile.dockerignore}` 去掉下载、复制、启动注入和容器放行规则。归档仍从新建目录组装，保留 Node、许可、技能和 Web。根及子包清单与锁文件无专用依赖，无需改写。
- `docs/upstream/ledger.md` 清掉旧探针、混合检索和嵌入说明。核读本地 QMD、WeKnora 与当前 W01 代码，保留精确和全文排名、OpenCC 字典及固定来源。生成文件未手改。
- 通过 `git rev-parse HEAD`、`git status --short --branch`、`git grep -nEi`、`rg` 和 `git diff -- <本票路径>` 阅读原断言与差异。W02 共 17 个文件，生产分发入口无原扩展引用，测试保留负向匹配。`apps/desktop/test/engine-supervisor.test.ts` 覆盖开发与安装环境。`tests/e2e/helpers/candidate-package.ts` 复用 builder 的 ASAR 读取器，供桌面和服务包用例检查成品文件名。Server 同时检查包内 Docker 忽略规则、Node 架构、实际执行文件及进程环境。

### 未运行及 Lead 复查入口

按派发约定未运行测试、项目检查、安装、构建、打包、服务、容器或 CI。未验证实物、生成声明及全局清零。由 Lead 与 W01 整合后按资源门槛串行复查。

1. 运行 `pnpm notices` 并核对 `THIRD_PARTY_NOTICES.md` 已去除旧探针和扩展、保留 OpenCC 声明。按 Wiki 计划复查全局残留和长期知识记录。定向单测为 `pnpm exec vitest run apps/desktop/test/engine-supervisor.test.ts`。
2. 同一候选分别使用清洁输入和含旧缓存输入，分开留存结果。主检出已有 `.cache/knowledge-vector/0.1.10-alpha.4/sqlite-vec-0.1.10-alpha.4-loadable-linux-x86_64.tar.gz`（86962 字节）与 `apps/desktop/resources/knowledge-vector/linux-x64/vec0.so`（211248 字节）。可在隔离构建目录按原相对路径放入副本复测。两处原件未动。专项忽略移除后后者可能成为未跟踪文件，集成时勿加入提交。
3. 桌面依次运行 `pnpm build`、`pnpm --filter @huhu/desktop exec electron-builder --publish never`。在可用的图形测试环境运行 `HUHU_PACKAGED_EXE="$PWD/apps/desktop/release/linux-unpacked/huhu" pnpm e2e:packaged -g 'CLI 版本、离线操作手册、Vault 自带技能与 vault.info' --workers=1`（`tests/e2e/packaged/packaged.spec.ts`）。另核对 AppImage 解包和 deb 提取后的 resources、app.asar 及解包目录。Windows、macOS 在本机只核对配置。
4. Server 运行 `pnpm --filter @huhu/server run package:linux`，用 `tar -tzf "$archive"` 留存 `apps/server/dist/HUHU-*-server-linux-amd64.tar.gz` 对应清单。以该包绝对路径运行 `HUHU_SERVER_ARCHIVE="$archive" pnpm e2e tests/e2e/workflows/linux-server-package.spec.ts -g '干净服务包首登与重启' --workers=1`。
5. 容器以解压包根为上下文，按 `deploy/compose.yaml` 使用 `deploy/Dockerfile` 和同名 `.dockerignore`。可在一次性解包副本中向 Dockerfile 末尾追加独立阶段 `FROM scratch AS inspect` 和下一行 `COPY . /`，用 `docker buildx build -f deploy/Dockerfile --target inspect --output "type=local,dest=$outside" .` 导出到上下文外的新目录。带缓存轮在副本根再放旧 `knowledge-vector/linux-x64/vec0.so`，确认导出仍有 bin/node、Web 和技能。两轮所有成品清单均不应出现 `knowledge-vector`、`sqlite-vec` 或 `vec0.so/.dll/.dylib`。

## 阻碍与接续

无实施阻碍。实包与生成声明待 Lead 验收，未改业务验收报告、清单、其他票代码和 P7 原型。

## Lead 验收

Lead 已核实源码和成品检查路径，派发 done。[W02](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/02-distribution.md) 留待实包联验。会话接续 W03。
