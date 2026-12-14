# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2s9
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s9/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2s9/report04.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md（Lead 维护）
- 执行结果 — done

## 成果与运行指针

工作目录 /home/wta/projects/huhu，wta-ubuntu 默认 Core，HC_TERMINAL_ID=t2s9，清单 active。按 dev-review 依次审查规格与规范，依据 W03、S2/S5、组合计划和 report01。用 git rev-parse、git show --stat、git show <提交>:<路径> | nl -ba、git grep -n <模式> <提交> -- <路径> 固定读取。未纳入工作树后续 W01 修订。以下均为源码推导，观察随回执交回。

### W03 规格轴 · 建议修正后验收

eb7a359f0 → cd83dd2759913247ff5a4d18e9f8cba2505a0b82。下列源码位置相对 plugins/notes/src/engine。

1. **高，外删一页可能阻断整个集合更新。** wiki/store.ts:488–535 删除仅撤销资源并移除活动文件映射，未撤掉 PREFIX.pages 指针。154–160、204–206 仍从归档枚举它。编译出 A、B 两个主题，外删 A 并 reconcile，保留 A 的来源，再更新 B 并重编。wiki/compiler.ts:188–194、447–471 仍向 prepare 传入 A 的 prior，store.ts:402–405 因 !view.has(rel) 抛冲突，整批在 compiler.ts:593–608 失败。旧目录也未随删除裁掉 A。wiki/read.ts:75–82、193–205 对非桌面主体要求所有页可见，A 缺失还会连带隐藏 B。建议保留撤销标记并从活动成员、草稿和链接投影排除 A，验证 B 可读可更新且 A 不复生。
2. **高，人工稿会被当成编辑前已知。** wiki/store.ts:519–524 用旧页展开新修订，仅在 history 追加编辑时间。wiki/read.ts:182、207–215 却以旧 generatedAt 作为 recordedAt 和 knownAt 门槛。T1 编译，T3 仅在人工记录加入唯一新词，显式 view=wiki、knownAt=T2 搜新词，T1＜T2＜T3。当前正文可命中并标成 T1。应按修订接纳时间选版，缺历史则报告缺口。knowledge-wiki.engine.test.ts:481–490 仅测当前搜索。
3. **高，小节证据没有沿实际读取链裁剪。** wiki/store.ts:339–352 的 Current picture 只列前五条。生成六条各有独立来源的事实，不改人工区，knowledge.read 指定 Current picture。wiki/read.ts:162–183、236–240 以整页六条事实构造 item，knowledge/recall.ts:656–679 只切正文，未消费 evidenceLines，第六条的引用、声明和根仍随响应返回。加入人工段落后又会将生成小节的事实全部清空。建议从同一修订的小节及分页范围裁剪所有证据字段，分别断言前五条、相关问题和人工小节。现有人工段落空引用断言无法排除两种误判。
4. **中，重复保存可能静默忽略锁定。** knowledge/memory.ts:57–60、390–416 以文本、范围、条件、类型和时间去重。所有者先存普通未锁定条目，再以新意图对相同内容明确请求 locked=true，无新来源时直接返回旧引用。随后外改仍通过 190–195 的旧锁定检查。core=true 同样会被忽略。建议把治理变化与相同意图重试分开，按权限更新同一 ID 或明确拒绝，补重开后外改断言。

### W03 规范轴 · 发布保护存在，恢复证据有缺口

- knowledge/documents.ts:19–22、159–178、192–205、227–273 对集合、授权、哈希、受管键、重复 ID 和同目录改名设防。knowledge/publication.ts:76–89、242–253、298–316 在读取和提交阶段核对现场字节。knowledge-catalog.test.ts:208–307 覆盖同大小外改、重复、软链接、锁定和删除记忆，未覆盖上述 Wiki 集合删除。未发现这些检查直接用归档替代失效活动正文。
- **中，业务重试与底层重放的证明不同。** knowledge-publication.test.ts:20–75 用固定 fingerprint 和同一个 correction 对象重试。knowledge-recall.engine.test.ts:24–36 每次生成新幂等键，只比 ref。knowledge/memory.ts:304–309、379–407 的重复分支返回当前 view.commitSeq，首次写入的指纹含随机 ID、时间及修订。可在服务层保存 A、保存 B、再以原请求重试 A，核对返回序号是否仍指向 A。若 A 已人工更改，重建行还可能触发 publication.ts:199–204 指纹不符。外层幂等缓存能否覆盖提交后回执未送达的重启窗口未实证，不能认定已双写。建议从真实 memory.remember 注入提交后中断，重开核对原操作、序号、修订与文件哈希。

### P01 独立复查 · 09c7e1b8d → d812019323bda1e698de805c634aa1e31745e83e

- 规格轴。report01 短窗、双表示及前序早退反例已被阻断。tests/perf/mixed-protocol.ts:44–55、74–80 同时约束入口和复算为 60 秒预热及 300/1800 秒测量。124–153 与 tests/e2e/helpers/mixed-vault.ts:90–94 对两种结果分别验预期，拒绝额外块、重复键及不一致。tests/perf/scale-baseline-run.mjs:107–110 传入 error.stack，scale-baseline.ts:16–27 只允许序号 1、2 的单项预算失败继续。scale-baseline.test.ts:19–31 明确拒绝 withFailure(4)。
- 审计只解决了结论边界。mixed-protocol.ts:156–188、tests/e2e/perf-mixed.spec.ts:186–207 核对磁盘逆序和末 500 条，显式记 wholeRunVerified=null，转 P07。g=4 共 1440 次时，首条漏写仍可通过窗口检查。G 和 timingEligible 仅可作时序证据，整轮逐请求耐久性仍需 P07 独立核验。
- 规范轴。mixed-protocol.ts:16–42、perf-mixed.spec.ts:39、65–75、91–109、196–201 拒绝渲染器覆盖、校验桌面入口及 Web 来源、比较采样前后制品摘要。原渲染器反例已覆盖。未据此签收实际容量。

## 阻碍与接续

无审查阻碍。请 Lead 转交 W03 反例，尤其是删除后重编、人工修订时间和小节证据。未修改任何源码、其他回执、原型或业务验收。

### 未运行的验证

Lead 独占验证名额。本轮未跑测试、构建、安装、项目检查、服务器或采样。以下供 Lead 按资源门槛在对应整合版本逐项串行运行。

- pnpm exec vitest run <文件>，每次一个。packages/contracts/test/knowledge.test.ts，plugins/notes/test/ 下 knowledge-catalog.test.ts、knowledge-publication.test.ts、knowledge-recall.engine.test.ts、knowledge-wiki.engine.test.ts、knowledge-forget.engine.test.ts、knowledge-maintenance.test.ts，另跑 tests/perf/mixed-protocol.test.ts 和 tests/perf/scale-baseline.test.ts。
- pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g '外部编辑 Wiki 记忆并重开'
- pnpm e2e tests/e2e/knowledge/wiki-maintenance.spec.ts -g '保留人工段落'
- P01 沿用 report01 隔离环境与独立输出目录。HUHU_MIXED=calibrate HUHU_MIXED_OUT="$run/cal" pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed calibration' --workers=1 --retries=0。固定前序按原票用 HUHU_HOMECLI_HC_BIN="$(command -v hc)" HUHU_SCALE_SEED=run-QJzysW node tests/perf/scale-baseline-run.mjs aa copied，核对真实 Playwright 失败记录。正式与持续档及 P07 审计未验证。

## Lead 验收


已回读并转入 [W03](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md) 与 [P01](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md)。审查交回，业务验收仍待修正和实测。
