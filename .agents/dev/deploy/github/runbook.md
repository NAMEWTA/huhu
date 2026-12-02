# GitHub 预览版交付

仓库为 NAMEWTA/huhu，代码直接交付 main。当前正式版为 [v0.0.2](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.2)，[发布记录](releases/2026-12-02-0.0.2.md)（由 `.github/workflows/release.yml` 监听 `v*` 标签一次构建 Windows x64、macOS arm64、Linux x64 三平台制品并执行冒烟与包内 E2E，核验 5 项资产与 `SHA256SUMS.txt` 后由 `gh release edit <tag> --draft=false` 公开）。

沿用根目录 `pnpm build`，再由 `apps/desktop` 的 electron-builder 生成制品。脚本 `scripts/accept-linux-candidate.sh` 绑定源码提交、制品哈希和固定 provider，按模式串行验证。分别记录 GitHub CI 和本机验收结果。

发布先创建 prerelease 草稿上传附件，使用 GitHub Release API 逐项核对 uploaded 状态、大小与 SHA-256 后才公开。认证使用已配置 gh 登录，不在仓库保存令牌。发布标签必须指向实际制品提交，后续测试、工作流和文档提交另记。

回退可取上一版制品，数据降级兼容性需单独验证。当前无服务器部署、数据迁移或自动更新操作。各平台制品、线上账号及用户实机验证见本版发布记录。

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
