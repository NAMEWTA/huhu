# task01 派发单：打标发布 HUHU v0.0.2 并关闭 Issue #18/#19/#20

## 任务身份

- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-release-v002-close-issues`
- **terminal_address**：`t25t`（执行前核对 `HC_TERMINAL_ID=t25t` 与 `manifest.tsv` 中 `t25t -> task01.md -> active`）
- **代码工作目录**：`/home/wta/projects/huhu`
- **派发单**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01.md`
- **回执文件**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/report01.md`
- **附件目录**：`/home/wta/projects/huhu/temp/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/task01/release-v002/`（需先 `mkdir -p`；不提交到 Git）
- **Lead 收取方式**：外部 Lead（无 `$HC_TERMINAL_ID`），完成后原子发布 `report01.md` 并在终端清晰打印回执绝对路径后等待即可。

## 严格边界与禁令

1. **严禁触碰无关本地改动**：当前本地 `main` 领先 `origin/main` 1 个其他会话提交（`6938a945`），且工作区存在其他会话未跟踪目录 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/`。严禁 `git push origin main`、严禁暂存/提交/修改/删除任何工作区代码或文档文件、严禁切换分支。
2. **仅推送版本标签**：只能对已推送的 `origin/main` 归档提交 `df59a4262ebfc7c8edba386fc43aaeb1f005f4d6` 创建附注标签 `v0.0.2`，并仅执行 `git push origin refs/tags/v0.0.2`。
3. **不在本机跑重型构建/单测/E2E**：三平台构建、测试与打包由 `.github/workflows/release.yml` 在 GitHub Actions 执行。
4. **失败即停并报 blocked**：若 `release.yml` 任一 job 失败，**严禁**公开草稿、**严禁**关闭 `#18/#19/#20`、**严禁**删除/覆盖 `v0.0.2` 标签、**严禁**改代码；收集完整失败日志与根因写入附件目录和 `report01.md`（结果标 `blocked`）交回 Lead。
5. **不得派发子 agent**。

## 执行步骤

### 1. 前置核对
- 核对 `HC_TERMINAL_ID=t25t`、`git rev-parse origin/main` 等于 `df59a4262ebfc7c8edba386fc43aaeb1f005f4d6`。
- 核对 `git show df59a4262ebfc7c8edba386fc43aaeb1f005f4d6:package.json` 与 `apps/desktop/package.json` 的版本均为 `"0.0.2"`。
- 核对本地与远端均不存在 `v0.0.2` 标签（`git tag -l v0.0.2`、`git ls-remote --tags origin refs/tags/v0.0.2` 为空），当前最新 Release 为 `v0.0.1`（`gh release list --repo NAMEWTA/huhu --limit 10`）。

### 2. 创建并推送 `v0.0.2` 附注标签
- 执行：
  ```bash
  git tag -a v0.0.2 df59a4262ebfc7c8edba386fc43aaeb1f005f4d6 -m "HUHU v0.0.2"
  git rev-parse v0.0.2
  git rev-parse 'v0.0.2^{commit}'
  git push origin refs/tags/v0.0.2
  ```
- 核对 `git ls-remote --tags origin refs/tags/v0.0.2` 与本地附注标签对象 SHA 一致，且解引用提交为 `df59a4262ebfc7c8edba386fc43aaeb1f005f4d6`。

### 3. 全程跟踪 `release.yml` 三平台 CI/CD
- 查找由 `refs/tags/v0.0.2` 触发的 `release.yml` 运行（若刚推送尚未出现，每隔 10 秒检查，最多等 90 秒）：
  ```bash
  gh run list --repo NAMEWTA/huhu --workflow=release.yml --branch=v0.0.2 --limit 5 --json databaseId,headSha,status,conclusion,url,createdAt
  ```
- 确认 `headSha == df59a4262ebfc7c8edba386fc43aaeb1f005f4d6` 后，持续跟踪直至结束：
  ```bash
  gh run watch <RUN_ID> --repo NAMEWTA/huhu --exit-status
  ```
- 结束后导出完整 job 摘要（含每个 job 的名称、ID、结论、起止时间）到附件目录 `release-run-jobs.json`。
- 若任一 job 失败：抓取每个失败 job 的失败步骤与日志尾部保存到附件目录，不要公开 Release、不要关闭 Issue，直接按「失败分支」写 `report01.md`（状态 `blocked`）结束。

### 4. 核验草稿 Release 资产并正式公开 `HUHU v0.0.2`（仅当 4 个 job 全绿时执行）
- 注意：GitHub REST API 的 `/releases/tags/v0.0.2` 对草稿会返回 404。请用 `gh api repos/NAMEWTA/huhu/releases` 筛选 `tag_name == "v0.0.2"` 取得草稿对象（保存为附件 `release-draft.json`），或用 `gh release view v0.0.2 --repo NAMEWTA/huhu --json ...`。
- 核验草稿属性：`tag_name == "v0.0.2"`、`draft == true`、`prerelease == false`。
- 下载草稿中的 `SHA256SUMS.txt` 到附件目录 `SHA256SUMS.txt`（可通过 `gh release download v0.0.2 --repo NAMEWTA/huhu --pattern SHA256SUMS.txt --dir <附件目录>`）。
- 逐项核验全部 5 个资产：
  1. `HUHU-0.0.2-win32-x64.exe`
  2. `HUHU-0.0.2-darwin-arm64.dmg`
  3. `HUHU-0.0.2-linux-x64.AppImage`
  4. `HUHU-0.0.2-linux-x64.deb`
  5. `SHA256SUMS.txt`
  确认全部资产的 `state == "uploaded"`、字节数 > 0，且 4 个安装包的 Release API `digest`（`sha256:<hex>`）与 `SHA256SUMS.txt` 逐字节一致。
- 校验全部通过后正式公开 Release：
  ```bash
  gh release edit v0.0.2 --repo NAMEWTA/huhu --draft=false
  ```
- 公开后用 `gh api repos/NAMEWTA/huhu/releases/tags/v0.0.2` 再次核对 `draft == false`、`prerelease == false`、`published_at` 非空及 5 个资产均为 `uploaded`，保存为附件 `release-published.json`。

### 5. 关闭已完成归档对应的 Issue（`#18`、`#19`、`#20`）（仅当 `HUHU v0.0.2` 正式公开确认后执行）
先用 `gh issue list --repo NAMEWTA/huhu --state open --json number,title,url` 复核当前开放 Issue 确为 `#18`、`#19`、`#20`，再逐一以 `--reason completed` 关闭并附简洁、准确、含固定提交证据链接的中文结单说明（诚实保留未验证的用户自测项，不夸大验证范围）：

- **Issue #18**（统一知识库、Wiki 与长期记忆）：
  - 说明已随 `HUHU v0.0.2`（`https://github.com/NAMEWTA/huhu/releases/tag/v0.0.2`，标签提交 `df59a426`）发布并归档。
  - 交付摘要：完成 M0–M11（原文 / Wiki / 长期记忆三层统一 `knowledge.*`/`memory.*` 读写与混合检索、YAML frontmatter 标签与只读受管属性、系统回收站与跨还原遗忘墓碑、来源授权撤权与 Wiki 维护计划），在 Linux 整合候选 `main@544b6629` 与 v0.0.1 收口候选 `main@10e28897` 完成全量单测、全仓 Linux E2E（含 F10 200 轮与组合 2/3）及 `pi` 实机视觉终审。
  - 未验证项（用户自测）：Windows/macOS 实机与安装包内原生向量扩展、真实外部模型 raw/Wiki/auto 正式对照、真实远程 HC machine 历史摄取。
  - 链接：
    - 归档验收：`https://github.com/NAMEWTA/huhu/blob/df59a4262ebfc7c8edba386fc43aaeb1f005f4d6/.agents/dev/archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/evidence.md`
    - 长期知识：`https://github.com/NAMEWTA/huhu/blob/df59a4262ebfc7c8edba386fc43aaeb1f005f4d6/.agents/dev/notes/context/knowledge-memory.md`

- **Issue #19**（Agent CLI → homecli）：
  - 说明已随 `HUHU v0.0.2`（`https://github.com/NAMEWTA/huhu/releases/tag/v0.0.2`，标签提交 `df59a426`）发布并归档。
  - 交付摘要：完成 #19 01–11（全仓切名 `homecli`、移除随包 HC 与下载器、连接宿主官方 `hc` 全局 Core 与多机发现、目标机工作区/Git/原生历史与工作台重建）及后续 P04（按机器分组派生 Space、主区实时可交互 PTY、删除旧 `AgentPeek` 与无用标记、保留多窗格布局与 Orca 风格 Space 历史），在 `main@10e28897` 完成全量单测、Linux E2E（含双机隔离、10 MiB 吞吐 p95 31.9 ms 与 `homecli-machines` 11/11 回归）及 `pi` 实机视觉终审。
  - 未验证项（用户自测）：Windows/macOS 实机安装体验、真实远程 HC 机器与真实 OpenSSH/密钥登录、1/4/8 pane 多轮跨版正式性能基线。
  - 链接：
    - 归档验收：`https://github.com/NAMEWTA/huhu/blob/df59a4262ebfc7c8edba386fc43aaeb1f005f4d6/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidence.md`
    - P04 验收：`https://github.com/NAMEWTA/huhu/blob/df59a4262ebfc7c8edba386fc43aaeb1f005f4d6/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P04-homecli-derived-spaces-live-terminal.md`
    - 长期知识：`https://github.com/NAMEWTA/huhu/blob/df59a4262ebfc7c8edba386fc43aaeb1f005f4d6/.agents/dev/notes/context/agent-launch.md`

- **Issue #20**（SSH TypeScript 工作台重构）：
  - 说明已随 `HUHU v0.0.2`（`https://github.com/NAMEWTA/huhu/releases/tag/v0.0.2`，标签提交 `df59a426`）发布并归档。
  - 交付摘要：完成 #20 01–10（移除私有本机 PTY 与 HC 依赖实现无 HC 独立运行、四跳路由与逐跳认证、终端分栏与流控、SFTP 传输、四类隧道、管理授权与 Desktop/Web/CLI/MCP 四入口）及后续 P05（单行文件地址栏/工具栏与按需浮动菜单、右侧 4 标签抽屉与五面板动作、H4.3 分窗移交与 H6.4 Bash/Zsh 目录跟随），在 `main@10e28897` 完成全量单测、92/92 SSH Linux/独立 Web E2E 及 `pi` 实机视觉终审。
  - 未验证项（用户自测）：真实 SSH 主机/密码/密钥/证书/OTP、真实四节点 OpenSSH 实网与性能对比、Windows/macOS 实机体验。
  - 链接：
    - 归档验收：`https://github.com/NAMEWTA/huhu/blob/df59a4262ebfc7c8edba386fc43aaeb1f005f4d6/.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/evidence.md`
    - P05 验收：`https://github.com/NAMEWTA/huhu/blob/df59a4262ebfc7c8edba386fc43aaeb1f005f4d6/.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P05-ssh-files-and-panels-redesign.md`
    - 长期知识：`https://github.com/NAMEWTA/huhu/blob/df59a4262ebfc7c8edba386fc43aaeb1f005f4d6/.agents/dev/notes/context/ssh.md`

- 关闭后核对 `gh issue list --repo NAMEWTA/huhu --state open`（应为 0 条）与各条 `gh issue view <N> --json number,state,closedAt,url`，保存结果到附件目录 `issues-closed.json`。

### 6. 发布终稿回执
- 将完整执行证据（标签对象 SHA、目标提交 SHA、Actions Run ID/URL、4 个 job ID/耗时/状态、5 项资产字节数与 SHA-256、公开 Release URL、3 条已关闭 Issue 状态与时间、附件相对链接、未运行验证说明）写入临时稿再原子链接发布至：
  `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-release-v002-close-issues/t25t/report01.md`
- 并在末尾保留 `## Lead 验收` 标题，不提前填写 Lead 验收内容。
