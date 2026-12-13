# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2s9
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s9/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s9/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-markdown-wiki-memory/evidences/01-local-search.md
- 执行结果 — done

## 成果与运行指针

工作目录 /home/wta/projects/huhu。核对 hostname、HC_TERMINAL_ID、hc server status、hc get t2s9、topic 和 manifest，wta-ubuntu 默认 Core bf341a064d4a7cf3ad684180ce76bddb，t2s9 / task02.md / active。仅交本回执，观察经终端回告，无运行附件。W02 结论供 Lead 同步到该 Change 的 evidences/02-distribution.md。

固定 c=eb7a359f08c0fd4327e808a854707d04fe60a0c9，git show -s 核对唯一父提交 429675fd3cbb01436078e01055377609d304f8d3。按 git diff "$c^" "$c" 的 52 文件清单和分路径差异审查，用 git show "$c:路径" | nl -ba、git show "$c^:路径" 和 git grep -nEi … "$c" -- 跟踪实现、旧断言与消费者。所有行号指目标提交，不混入 W03 或其他分支。依据 Wiki spec S1、reuse.md:25–29、tasks/01、02、04、09 和整体 plan.md:23–24。按 dev-review 顺序独立核对两轴。前端在 /tmp 执行 pnpx modern-web-guidance@latest search "display search results" --skill-version 2026_12_03-43a3eefc 及 retrieve forms,accessibility，核对表单标签和状态反馈。

### 规格轴 · W01

**高，遗忘可能报告索引已清除却保留旧词条。** plugins/notes/src/engine/knowledge/forget.ts:215–243,271–282,386–397,418–422 新增 refreshPaths，只有抛错才标 index 失败。packages/vault/src/index/vault-index.ts:267–281,236–255 对仍存在的重写文件走 updatePath，indexFile 在 160–166 吞掉读取异常或遇不稳定读取直接返回，旧搜索行和元数据均未先移除。删除整个记忆文件的现有断言（plugins/notes/test/knowledge-local-search.engine.test.ts:194–206）不覆盖保留路径。

复查时先让一份会被遗忘改写的共享核心索引或 Wiki 页含唯一旧词并进入 VaultIndex。只在清理刷新该路径的 readIndexText 打开文件时模拟一次 EIO，保持目录列举与 lstat 成功，检查 cleanup.read 和 engine.index.query(旧词)。按代码，刷新可正常返回，回执给出 cleared，旧行仍在，直至其他刷新。此处证明的是缓存与回执不一致，未证明外部主体能绕过最终权限投影。建议清理先驱逐旧投影，要求可判定的逐路径刷新结果，无法确认时标失败供重试。加保留路径、读失败与重试三段断言。

**中，当前页外的失效来源仍可参与评分和分页。** plugins/notes/src/engine/knowledge/recall.ts:491–505,568–581,598–630 先收集、排名，再只对 slice(offset, offset + limit) 的 raw 命中核对散列。packages/kernel/src/knowledge-access.ts:132–145 的 stamp 不包含 current() 的即时字节结果，:265–271 只过滤已经返回的 hits，无法重算排名或 dropped。packages/kernel/src/dispatcher.ts:685–695 的代次检查能挡住政策提交，不能覆盖监听尚未推进时的磁盘变化。

沿用新增引擎测试第 97–105 行的 add 钩子。给同一主体两份已准入且不同根的 a.md、b.md，令 b.md 正文包含 a.md，查 raw、query=a.md、limit=1。a.md 走精确通道优先。在收集完成后首次 add 时将 b.md 改为不匹配的等长字节，保持监听尚未更新。当前页只复核 a.md，旧 b.md 仍使 dropped=1 并产生 nextCursor，重新查询则只余一条。旧文档还进入 BM25 统计。未发现直接返回 b.md 旧正文的证据。建议在产出计数、顺序和游标前确认参与评分的可见修订仍有效，变化时重选或明确缺口。单测同时比较隐藏文档变化前后的可见排序、计数和游标。这是既有并发窗口在本次补验中的遗漏，后续 W04/W09 不应把该页当成完整对照。

**中，诊断会把已清空的 Vault 全文索引显示为已就绪。** plugins/notes/src/ui/KnowledgeAgent.tsx:156–159 新文案以 describe.index.partial 判断 Vault 文本索引，recall.ts:212–220,511–541 只查正在构建、目录对账失败和扫描缺口。packages/kernel/src/capabilities/vault.ts:318–333 与 packages/vault/src/index/vault-index.ts:86–91 成功清空搜索表时不进入 indexing。复用新增引擎测试:173–180，在 clearIndex 成功后、重建前重新调用 describe，正常稳定库会返回 partial=false，vault.search 已为空，raw 仍能命中。建议按真实状态区分已清空和已完成，或只显示可证实的“未在重建”，补清空前后及取消后的诊断断言。

**低，新增 describe 预算回执少计 Vault 集合。** recall.ts:518–537 对 Vault 只扣 title 的 5 个字符，对 Wiki 则扣序列化集合。无 Wiki 的正常桌面库传 budget.maxBytes=5，完整 Vault 集合仍返回，returnedChars=5、budgetExceeded=false。计费方式继承自父提交，本次新增返回字段使偏差可见。建议按一致单位验收集合内容，补小预算边界。最终契约切换由 W04 接手。

### 规格轴 · W02

未发现旧下载链继续执行、原缓存路径被复制或误删必需分发步骤。父提交 scripts/fetch-knowledge-vector.mjs 的两处落点是 .cache/knowledge-vector 和 apps/desktop/resources/knowledge-vector。目标提交 .github/workflows/preview-platforms.yml:63–87 保留标签核验及构建，去掉跨修订脚本回填。apps/desktop/scripts/before-pack.cjs:4–7 保留技能打包，electron-builder.yml:11–39,40–63 按目录纳入 Web、CLI、技能、示例和声明，三平台目标仍在。apps/server/package.json:5–10、scripts/package.mjs:22–63 在独立暂存目录部署并复制 Node 与许可，bin/huhu 保留自带 Node，deploy/Dockerfile.dockerignore:1–19 默认排除，旧顶层目录未放行。

tests/e2e/helpers/candidate-package.ts:24–38 与 packaged/packaged.spec.ts:197–201 检查资源树及 ASAR 清单。workflows/linux-server-package.spec.ts:85–130 检查实际解包、Node ELF 与进程路径和环境。测试边界是文件名及配置文本。若 Docker 忽略规则在末尾增添 !**，首行与关键词断言仍能通过，干净归档也无法检出上下文扩张。建议整合时在临时上下文放入旧目录哨兵并核对实际 COPY 结果。该反例针对测试覆盖，当前规则未见此放行。桌面 supervisor.ts 实际路径为 apps/desktop/src/main/engine-supervisor.ts:185–193，仍继承 process.env，测试清空旧变量后只证明未主动注入，未发现生产消费者。

### 规范轴与保留功能

- 固定提交搜索 knowledge-vector、sqlite-vec、vec0、HUHU_KNOWLEDGE_VECTOR_RESOURCES、knowledge.index.status/rebuild、knowledgeSearchIndex、embeddingModel/Dimensions、exact-cosine、/embeddings、hybrid-search。生产调用、专用服务、脚本、探针、清单及锁文件未发现有效残留。负向测试与编辑器上游排除规则有明确用途。未发现兼容分支、新宿主权限或 P7 文件改动。
- packages/vault/src/index/knowledge-lexical.ts:8–83 保留归一、单字、词法与精确通道及按根去重。通用 search.ts 与 knowledge-benchmark.test.ts 未删除。常规稳定快照下可见性和敏感内容过滤在建表前，新增测试覆盖禁用网关范围、授权、撤权、修订、同根、断网和取消。domain-exposure.engine.test.ts:445–520 核对 46 项注册、22 项可开放及默认关闭。jobs.ts:217–237,430,548 保留无模型重建、取消和独立生成任务。model.ts、model-settings.ts、kernel/model-transport.ts 及 Mail 调用同步切换。生成原先也拒绝缺 completion_tokens 的响应，未见该断言收紧造成误删。
- .agents/dev/notes/context/knowledge-memory.md:3,8,21 仍写混合召回、链接已删 search-index.ts 并列原生向量验包。按 Wiki plan.md:30 由 Lead 整合时更新现行说明，保留历史依据。台账和 notices 差异已有本地检索、QMD 与字典来源，生成过程未复跑。契约 2、auto 路由和跨查询词法表复用按票分别归 W04、W09，本轮不提前签收。

### 未运行与 Lead 复验

任务禁止验证，本轮未运行单测、E2E、构建、安装、打包、项目检查、服务器、截图或 CI。上述反例均为静态推导。未证明实包、历史缓存、容器或跨平台运行结果。建议 Lead 在对应整合版本按资源规则串行执行，先加入上述故障及边界反例，涉及桌面使用隔离资料库、总线和凭据环境。

~~~sh
pnpm exec vitest run packages/vault/test/knowledge-lexical.test.ts
pnpm exec vitest run packages/vault/test/knowledge-benchmark.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-local-search.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-model.test.ts
pnpm exec vitest run plugins/notes/test/domain-exposure.engine.test.ts
pnpm exec vitest run plugins/notes/test/crossfade-views.test.tsx
pnpm exec vitest run apps/desktop/test/engine-supervisor.test.ts
pnpm e2e tests/e2e/knowledge/local-search.spec.ts -g '离线检索与无向量设置' --workers=1 --retries=0
pnpm notices
pnpm --filter @huhu/server run package:linux
pnpm e2e tests/e2e/workflows/linux-server-package.spec.ts -g '干净服务包首登与重启' --workers=1 --retries=0
bash scripts/accept-linux-candidate.sh package "$appimage" "$sha256" "$commit" "$codex"
~~~

成品命令须匹配已构建的候选与固定参数。干净输入和含旧缓存输入分别核对资源、ASAR、Server 归档与容器，保留共享缓存。其他平台按 CI 取证。

## 阻碍与接续

无执行阻碍。建议优先核实遗忘回执和跨页修订变化，再由 Lead 安排修正与实测。done 仅表示审查交回。

## Lead 验收


已核实范围和索引刷新风险并退回 t2rm 跟进。见 [W01](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/01-local-search.md)，本轮只签收审查报告。
