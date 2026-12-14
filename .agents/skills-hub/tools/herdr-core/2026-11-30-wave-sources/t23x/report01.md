# t23x 回执：四个 Change 的参考源码同步（task01）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-wave-sources`
- task：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-wave-sources/t23x/task01.md`
- report：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-wave-sources/t23x/report01.md`
- 本机身份：HC_TERMINAL_ID=t23x，manifest.tsv 中 t23x/task01.md 为 active。
- 同步附件目录（sync）：`/home/wta/projects/huhu/temp/system/herdr-core/2026-11-30-wave-sources/t23x/task01/sync`
- 逐仓结果 TSV：`<sync>/sources.tsv`（32 个仓库，每行含来源根、默认分支、远端 HEAD、本地动作、最新版根、固定版根、固定版文件数与缺失项、引用文件清单路径）。
- 参考源码根：`/home/wta/projects/huhu/temp/sources`
- 固定版根：`/home/wta/projects/huhu/temp/sources/pinned/<key>-<sha8>/`（由 `git archive` 按规格引用的 SHA 与文件生成，无 Git worktree）。
- 引用文件清单：`<sync>/paths/<key>.txt`；远端 HEAD 初查：`<sync>/remote-heads.txt`；取回日志：`<sync>/sync.log`；漂移复核：`<sync>/drift-check.txt`。

## 结果

已对 manifest 中 32 个仓库全部完成：从真实默认分支取远端 HEAD，干净仓库仅快进，脏树、非 Git 摘录和分叉目录保留原件并在旁建 `-latest` 干净参考检出，新仓库用浅克隆，并按规格引用的固定 SHA 提取了固定版文件。

- 快进（干净且祖先关系成立）：codex、hermes-agent、openclaw、weknora、motty；termix、termix-file-manager、termix-tunnels 仅由游离 HEAD 挂到默认分支，提交未变。
- 已最新，未变：qmd、graphiti、openhanako。
- 保留原件 + 旁建干净参考检出（脏树、非 Git 或来源不符）：
  - herdr-app、herdr-core、open-knowledge、orca 是脏树，唯一的脏改动是 LICENSE 被删除；原件保留，干净参考在 `*-latest`。
  - react-spectrum、super-productivity、homibook（HomiBook）、one-mail、mcphub、t3code 是非 Git 摘录；原件保留，干净参考在 `*-latest`。
- 新浅克隆：claude-quickstarts、termix-ssh-terminal、letta-code、tabby、electerm、webssh2、netcatty、ssh2、node-ssh、ssh2-sftp-client、heeler。

固定版文件：31 个仓库的规格引用文件全部从固定 SHA 提取（open-knowledge 与 motty 未引用固定 SHA，只有最新版）。react-spectrum 与 one-mail 首次 `git archive` 因 TLS 中断、promisor 拉取失败，重试一次后全部成功（react-spectrum 6/6，one-mail 7/7），没有使用 Lead 的 verified-files 补齐。react-spectrum 的 `%40` 编码路径已解码为 `@`。

## 远端漂移（需 Lead 知悉）

取回时的远端 HEAD 与 sync 结束后的复核有差异，`latest` 记录的是取回时的快照：

- mcphub：取回 4815781cd2，复核时远端为 90002d42ff。
- openclaw：取回 75ebf54612，复核时远端为 399bf1f4c8。
- orca：取回 040b939a22，复核时远端为 33751fd037。
- t3code：取回 62adefa2c3，复核时远端为 9c5dea3b06。
- electerm：取回 1234e38225，复核时远端为 43ba6c79b4。
- hermes-agent：复核时 ls-remote 未返回结果（网络瞬时失败），未验证。

其余仓库取回值与复核远端一致。若 Lead 要求严格对齐当下 HEAD，需重新执行同步。

## 证据

- 远端默认分支与 HEAD：`remote-heads.txt`，并与 `git ls-remote` 复核（`drift-check.txt`）。
- 脏树核查：herdr-app、herdr-core、open-knowledge、orca 的 `git status --porcelain` 仅一行 ` D LICENSE`。
- 固定版缺失核对：`sources.tsv` 第 11–12 列；31 个仓库的 `missing` 最终均为 none。
- 固定版文件数抽查：claude-quickstarts 固定版 27 个文件，含 knowledge-wiki 的完整目录（三个 prompts、notebook、utilities.py 由引用的目录路径 `managed-agents/knowledge-wiki` 整体提取）。

## 未运行或未覆盖

- 未运行任何测试、构建、安装或类型检查（按 task 约定）。
- 未同步、未列入 task 的仓库：sqlite-vec、OpenViking、agentskills、basic-memory（mem-basicmachines-co-basic-memory）、letta 服务端（mem-letta-ai-letta）、agent-autoloop、deepseek-harness、gridstack、homarr、magpie、mcp-p3-reference、react-grid-layout、ssh2-user-cert。这些未被修改。
- `temp/sources/homibook` 是一个 git 目录（含 refs/huhu-research），非本次同步对象，未检查、未修改。
- open-knowledge 没有引用固定 SHA，只有最新版。
- 缓存：`<sync>/cache/*.git` 为固定版的部分克隆缓存（约 528M 以上），可再生成，未删除。

## 写入范围

仅写入 `temp/sources/`、`temp/system/herdr-core/2026-11-30-wave-sources/t23x/task01/sync/` 和本回执。未改动业务文档或代码，未派发 agent，未启动依赖安装或测试。

## Lead 验收

32 个默认分支检出及逐仓 TSV 已验收。回执中的固定版本数按该表实数为 30 个，另两项 Motty 和 Open Knowledge 已由 Lead 按 Huhu 既有台账补齐固定版。Lead 另补 sqlite-vec、Agent Skills、Basic Memory、OpenViking，并将复核期间变动的六个干净检出快进至 16:16（台北）的远端快照。正式结果、完整文件路径及版本以[源码索引](../../../../dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/sources.md)及[实施前审查](../../../../dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/review.md)为准。task01 已签收。
