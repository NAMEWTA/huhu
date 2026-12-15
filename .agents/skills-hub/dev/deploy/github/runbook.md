# GitHub 版本交付

后续补丁请看[现行发布手册](../../../ops/projects/huhu/github/runbook.md)。以下保留早期版本的操作和补包记录。

仓库为 NAMEWTA/huhu。正式发布从已验收的 `main` 提交打补丁标签。上一份发布记录列出了 v0.0.3 的四个桌面安装包与校验清单。[v0.0.3 发布记录](releases/2026-12-05-0.0.3.md)

## 正式补丁

1. 用 `gh release view --repo NAMEWTA/huhu`、远端标签和 `origin/main` 核对可用补丁号与基线。在整合分支修改根 `package.json` 的版本，运行 `node scripts/sync-version.mjs` 和 `node scripts/sync-version.mjs --check`，把版本变更包含在验收提交中。
2. 在同一提交完成批次指定的整体验收。Linux 桌面验收脚本核对候选 SHA、AppImage 摘要和固定 provider。Linux amd64 Server 验收使用实际 tar.gz，分别验证无桌面启动、Web、systemd、Compose 与 Nginx。记录实跑命令、源码和制品摘要。[Linux 桌面验收](../../../../../scripts/accept-linux-candidate.sh) · [Server 运行指南](../../../../../docs/linux-server.md)
3. 放行后再复核远端，将候选合入 `main` 并推送，推送指向该提交的正式 `vX.Y.Z` 标签。核对 Actions 的 `headSha`、标签解析的提交和已验收的 Git SHA。标签工作流在 Windows x64、macOS arm64 与 Linux x64 上打桌面包并运行包内验收，另一个 Linux 作业打包并解压验证含 Web 的 Server。所有产物就绪后工作流核对合并的校验清单，上传草稿。[标签发布工作流](../../../../../.github/workflows/release.yml)
4. 在空目录下载草稿附件，核实 Windows EXE、macOS DMG、Linux AppImage 与 DEB、Linux amd64 Server tar.gz 和 `SHA256SUMS.txt` 六项齐备。执行 `sha256sum -c SHA256SUMS.txt`，从 Release API 核对每项附件的文件名、字节数、`state=uploaded` 和 `digest`，包括清单本身的 SHA-256。全部匹配后执行 `gh release edit <tag> --repo NAMEWTA/huhu --draft=false`，再回读公开 Release，核实标签、资产和 `isDraft=false`、`isPrerelease=false`。

桌面安装包的使用说明随 Release 提供。Server 的凭据与 Vault 备份、服务停止及恢复步骤见部署指南。[Linux Server](../../../../../docs/linux-server.md)

## Windows 与 macOS 补包

公开 Linux 预发布后，用 `.github/workflows/preview-platforms.yml` 补包。本版的调用方式如下。

```sh
gh workflow run preview-platforms.yml --repo NAMEWTA/huhu --ref main \
  -f release_tag=v0.0.4-rc.2 \
  -f source_commit=377519b3be889eab76b4560abb3983671d1293e6
```

工作流核对输入标签、标签指向的提交、checkout、包版本和 runner 架构，补包后再核对 GitHub 附件。两平台的包内验收均通过时才向同一个公开预发布补附件并合并 `SHA256SUMS.txt`。使用 GitHub Release API 核对附件状态、大小和 SHA-256，同时确认 Linux 原件摘要一致。标签触发的 release 与补包按标签互斥排队，完整 CI 独立运行。

安装包从标签构建；包内测试使用工作流提交中的 `tests/e2e`，前提是 `package.json`、`pnpm-lock.yaml` 和 `playwright.packaged.config.ts` 与标签一致。这样修正包内测试时不必移动标签。包内测试数量变化时，同步更新工作流中的 `[passed, skipped, failed, flaky]` 门禁。macOS 钥匙串按 `HOME` 查找默认钥匙串，需要保存凭据的包内用例在 macOS 上保留真实 `HOME`。

Windows 用 PowerShell 下载和解压 Core，避免 GNU tar 将盘符解析为远程地址。macOS 包内验收用短 `TMPDIR`，为隔离夹具的 Unix socket 留出路径长度。
