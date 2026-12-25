# B10 直接弹图并居中无预览操作

[规格](../spec.md) S00、S10 · [来源](../source/feedback.md) 聊天图 1、image-10.png · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A06](../../2026-12-22-product-perfection-overhaul/tasks/06-notes-inline-find-plaintext-and-editor-fixes.md)、[A19](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) 和[计划中的交接条件](../plan.md)。无 B 内前置。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

在 ImageCatalog、ImageAndUnknown、FileChrome 和文件打开分派中合并图片详情和原图层。沿 A19 协议和 image-handoff，不重做媒体服务。

同步原图、目录和无预览文件说明。补 `file-viewer-routing.test.tsx`。不可扩展系统白名单，也不可把脚本点开直接执行。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[files.js](../prototype/files.js) 的 showPhoto、notePane，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 树、缩略图、正文打开图片一次到位，右侧完整信息、目录、引用、原图和来源焦点可回读。窄屏信息同层展开。无预览操作在中心且唯一。
- [ ] 换库、超限、解码失败、路径消失可退出和重试并释放资源。脚本只定位，Web 不冒充桌面。回归 PDF、HTML 和文本编码。
- [ ] 依[验收矩阵](../verification.md) F、U、P 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run plugins/notes/test/image-view.test.tsx`。拟新增 spec，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/knowledge/attachment-viewer.spec.ts -g '照片信息侧栏与脚本定位'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：[#487 固定回执](https://github.com/NAMEWTA/huhu/blob/6605bea89fe9cb8077099cb308ce518dfd486424/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-487/receipt.json)（5ebc8c5）原图片树/目录/超限等两条真实入口通过；[#544 固定回执](https://github.com/NAMEWTA/huhu/blob/74ecc96fb53326f855f788594536876f2a55e901/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-544/official-result.json)（2e132a5）真实 Electron 与同一 Linux 独立 Web 的照片侧栏/脚本只定位及在途换图返回原编辑位置两条原旅程均过。尚缺最终同 SHA 全部查看器（PDF/HTML/文本编码）、其他打开来源/超限失败、换库、窄屏信息操作与完整资源清理回执。 [本票证据](../evidences/10-attachment-viewer.md)由[计划](../plan.md)回查。
