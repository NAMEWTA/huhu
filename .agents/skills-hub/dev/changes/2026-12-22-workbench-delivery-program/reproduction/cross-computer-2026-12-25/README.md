# 2026-12-25 跨电脑接续包（仅接续，不是验收）

原始 bundle 和 ZIP 的[固定提交及哈希](../../source/receipt-files.tsv)可从主线祖先取回。先按[原件取证方法](../../handoff.md)提取到仓库外或忽略的临时目录，下文的交接目录仅指提取位置。

生成时刻：2026-12-25 09:14 UTC+8，09:18 更新实证与远端ref。用户要求将当前可恢复成果持久化到本 Change / GitHub，便于另一电脑接手。此目录不包含真实用户资料、凭据、完整工作机快照、依赖缓存、原始调试日志或构建制品。保留至原整批验收、复盘、清理阶段；现在不得删除其他 reproduction。

## 文件和校验

- `a14-feature-widget-css.bundle`：原本地 A14 3 个提交的增量 Git 对象，原始末端 `d7889f244c45f0e81d02344efd393dc1488a7103`、tree `2d068a7ecef69b83dd80f2058f68cc956992ca6b`，唯一 prerequisite `57dd8ef3ffd29563630a21188aab2163c24ac8d6`（现有远端 A14 父线）。SHA-256 `46ba14f1e980c34f3093dba6f52e8afb1d7db50d1f2686662ba577d36bf23479`。独立 bare 仓只 fetch prerequisite，确认 d788 不存在后从 bundle 真 fetch，原 SHA/tree、有序三提交完全相同，临时验证仓已回收。原码可以精确恢复，不需要重写历史。
- `candidate-patches.zip`：100 份选择性审计、去重、保留原字节的必要未验候选 patch / 设计 / 指纹。SHA-256 `e6299a071132246c327a361aea7c560deb4dfb47e631b3e9fcd34ad285dbcc9b`。Zip 每项 SHA-256 已实际逐项核对，含内置 `candidate-index.json`，单独索引 SHA-256 `fc0ad0ee3769450c038ea5fb1b77ce1007ed733659a64117169ceb732787ca46`。选定100项全部存在，无遗漏；旧已应用/已被替代/重复/调试原件没有复制。同一文件内容之旧仓库来源不等于授权新场景。
- `branch-map.tsv`：本地实际29个开发分支及完整 SHA、有序 parents、实际远端 witness；29/29 个已由实际 13 个远端 ref 精确对象或祖先保全，有序父核验通过。SHA-256 `ff84036b06d9ca6a5d8f62f08d02b3a71bc6455bda814eec8df9912d1bd77218`；A14 原ref已实际推送并回读原SHA/tree，仍保留 bundle。

## 在另一电脑恢复原SHA

1. 已有 clone 先 `git status --short --branch` 和 `git worktree list --porcelain`，保护用户已有更改，不 reset/force。全新 clone 使用 `git clone https://github.com/NAMEWTA/huhu.git`。
2. `git fetch origin`；建议空的独立目录 `git worktree add --detach <handoff-path> origin/handoff/workbench-delivery-2026-12-25`，其中能读到此目录的原字节。已存在远端/本地分支时先核对，勿覆盖。`main` 的默认检出不含未合入交付。
3. 已知 `origin/fix/a14-feature-widget-css` 已实际正常推送并回读。`git rev-parse origin/fix/a14-feature-widget-css` 核必须为原 d788（若已由接手人推进，比较 ancestry，而不是退回）。如果此 remote 尚未创建，使用 handoff worktree 中实际 bundle：

```sh
# 在同一仓库任一干净检出执行。BUNDLE_PATH替换为上述handoff目录的真实文件路径。
git cat-file -e 57dd8ef3ffd29563630a21188aab2163c24ac8d6^{commit}
git bundle verify "$BUNDLE_PATH"
git bundle list-heads "$BUNDLE_PATH"
# 只在本地 A14 叶未存在时创建；已存在先比较，不强推或重置。
git fetch "$BUNDLE_PATH" refs/heads/fix/a14-feature-widget-css:refs/heads/fix/a14-feature-widget-css
git rev-parse fix/a14-feature-widget-css
# 预期 d7889f244c45f0e81d02344efd393dc1488a7103
git rev-parse fix/a14-feature-widget-css^{tree}
# 预期 2d068a7ecef69b83dd80f2058f68cc956992ca6b
```

4. 其余原本地叶在 `branch-map.tsv` 中有具体远端见证。先 `git cat-file -e <sha>^{commit}`、用 `git merge-base --is-ancestor <sha> origin/<recover_from>`；需要时 `git branch <local_ref> <sha>`（仅当不存在）。原双亲证明不可改写。取得新的远端进展后按原票语义合并。
5. 核验 zip（`sha256sum` 或 macOS `shasum -a 256`），在新的独立临时工作目录解压。索引记录每个候选的基准提示、原字节、分组和当前不验收。**不允许批量 apply ZIP、覆盖整个文件、替换新主线文档、在旧票基础从main重做**。每票先读原 spec/task/证据，核目标hunk和实际前置，通过 `git apply --check` 仅检查拟应用的一个patch；tests-only真实红，再产品绿，依原门禁做实际宿主/组合。没有标明确切基准的早期候选必须先用旧上下文真实核对，不猜 SHA。

- 官方 #446 脱敏结构化验收产物 [artifact17762591325](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/reproduction/cross-computer-2026-12-25/windows-native-v2-51570193849-artifact17762591325.zip)：65,178 bytes，SHA-256 `2238fbd56622f47b875785d4324ccbd8f13ae51da39245b548fe1fddb243cf16`。完整21个 JSON/JSONL 成员原字节保存，CRC/结构/敏感模式检查通过，无原始日志、用户资料或构建产物。详情见 [官方运行](https://github.com/NAMEWTA/huhu/actions/runs/51570193849) 与下方接续说明。两旧见证2/2、Mail Vitest24文件181/181；原native Mail23/24，原session-flush33/35，均0跳过。三个实际失败：mail.spec.ts:1805 流式上传9 MiB附件；session-flush.spec.ts:224、293 组合输入恢复/磁盘新版保护。先用确切产品523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c、CI4826027886bee204ea8be8c355621aee7024f9a0读原case文件、复现定位再修，不重跑旧被取消run；不可据此签整票。

## 重点候选的接续顺序

- A14：先 d788 的 feature-widgets 已真UI/Notes回归但build被中断，完成生产图+严格类型/质量。`A14/date-controls` 仅在前一切片后叠（实际 d788 已含前一产品+fixture，查看真实差异），保留当前早载共享CSS。`A14/bootstrap-review` 是设计复核，不是实现。A14 E1 四真实首用与 CSS raw 120KB 仍未通过。
- A15/A16：A15原foundation已在远端998c51c，Mono从其祖先 ece2a14ff；Noto旧no-inline实现部分已迁移，以现代码只补缺 JetBrains，不能回旧测试路径、重复fallback。`A15-A16/adapt` 是替换冲突hunk；A16拆分后 adjacent-habit 两版本择一，canonical层header、outer scroll真实验，勿覆盖已分出的A14私有入口和当前字体。A16纯静态等价不是产品验收。
- A17：16份顺序是 `01-independent` (recovery-tests,tour-tests,tour-product) → `02-demo-storage` → `03-demo-ipc` → `04-review` (recovery-fixture,red-tests,product,tests-after-red,navigation-lifetime-tests,navigation-lifetime)。旧 recovery-product 被最终review吸收、旧tests合并副本是替代，已排除；只读组合104/104上下文匹配原57dd和最新QA/d788，不等同实际运行。保护A04+真实owner权限，原实际宿主demo/IPC/recovery/取消等再验，不整文件覆盖。
- A18：实际 A14 source fence 先就绪，先dialog/action/island每对实际红绿，再search；最新QA存在旧CommandPalette/open-request四处context冲突，从已整A14源合流。真实双宿主375/原型交互和A17 modal/focus仍待。
- A19：Event-scope是保守过滤特定无路径无关事件，原unknown/path/policy/stream刷新保留；另Inspector候选，真正目录定向增量和原request计数未获验证，不能宣称完整A19。
- A20：visibility → commands → pre-attach；原根46a3daa5291fa6ff50f1932ac253a57ca23ceef4，旧上下文74/74，最新A14有一处SshModule导入冲突，真实合并。flood诊断仅原验证后清理，非当前 reproduction。实际5000文件虚拟、统一菜单、书签权限（阻塞）等未完成。不要重试或扩大被平台拒绝的书签范围；按原票重新合法核对。
- A21：Mail日历时钟只在V4源后（05c1e36，523fa同文件），无1.5s轮询变更；ledger v2、K06 v3+fixture。旧Mail guard已被实际A04 V4取代，不复用。剩余真实health轮询验收、大文件拆分仍需原票。
- A22：prepared-review仅共享diff模型，exact restoration独立；与旧review-diff/K02原候选先核交集，不盲叠。真正线性空间diff3、Shadow分页、K02及跨宿主门禁仍未完成。
- B 系列：B01 graph/pagination 与 B02 parent-diff 按跨层同切和权限契约；B03 native hooks/signing、真实index/ref写入原子协议仍有阻塞，read-core仅候选，未经A22/B01/B02不可合。B05在A06/A19/A22+B02实际前置之后；B07/B11/B13候选仅待验证，其余B票未签收。普通NewPlanDialog stale-clean A05旁支为独立原件，任一表单扩大退出门禁必须重新证明owner/revision，不替换其它守卫。

原始任务要点、实测来源、CI链接、下一步和双main推送终点见上级 `handoff.md`/`program.md`。本次是跨电脑保存进展，不发版、部署、升版、打标签、归档或清理原 reproduction。
