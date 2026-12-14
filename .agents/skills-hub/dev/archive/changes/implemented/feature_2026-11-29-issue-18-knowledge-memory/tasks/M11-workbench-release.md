# M11 全部交互、质量与交付

各阶段已随里程碑交付必要界面，本票整合主题、窄窗、中文输入、Web/Electron 与三平台安装包，更新文档与台账，删除被替代的链路。Lead 在同一候选版本签收全部旅程与验收。

- 规格定位：§2、§17–§23。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：Lead 集成；前端按团队角色实施。M0–M10 全部整合后签收，最后汇入的分支为 [M6 混合检索](M06-hybrid-search.md)、[M9b Wiki 维护](M09b-wiki-maintenance.md)、[M10 Skills](M10-skills-clients.md)。跨模块验证使用 [U03 的属性、标签与系统删除](../../bug-fix_2026-11-30-workbench-ux-repair/tasks/U03-knowledge.md) 以及 [#19 10 的正式能力名](../../feature_2026-11-30-issue-19-homecli/tasks/10-cutover.md)。
- 对应验收：A01、A55、A56、A57、A58、A59、A60、A68、K23、K24；U01–U15 全部。跨入口最终签收归 M11。

## 实施入口

[NotesModule.tsx](../../../../../../../../plugins/notes/src/ui/NotesModule.tsx) · [DocumentSession.ts](../../../../../../../../plugins/notes/src/ui/documents/DocumentSession.ts) · [PlanDirectory.tsx](../../../../../../../../plugins/automations/src/ui/PlanDirectory.tsx) · [session-persistence.spec.ts](../../../../../../../../tests/e2e/knowledge/session-persistence.spec.ts) · [packaged.spec.ts](../../../../../../../../tests/e2e/packaged/packaged.spec.ts)

## 验收

- [x] 桌面与邀请 Web 各跑适用的 U01–U15：中文输入、焦点、窄窗、离线/只读、跨会话草稿、编辑中收到后台更新、断连恢复与撤权。协议步骤用普通 CLI 与 MCP SDK。
- [ ] 对照 A01–A72、K01–K24 核收各票与组合场景；Linux x64、Windows x64、macOS arm64 安装包分别留存包内向量结果、离线词法降级、数据恢复与资源回收证据。逐包串行类型检查，重负载同机一次一项。
- [x] 知识库界面与[界面修复 Change](../../bug-fix_2026-11-30-workbench-ux-repair/spec.md) 的属性面板、标签视图和删除行为一致：只有 YAML `tags` 是标签，受管 `huhu:`、`memory:` 属性只读，删除走系统回收站。合同、索引与测试中没有旧格式 reader、迁移器、双写或兼容入口。
- [ ] 用 §22.2 冻结语料对照 raw、Wiki、auto：引用正确率、过期结论率、缺口识别、更新成本与时延、资源；不挪用上游准确率或成本。

[本票验收报告](../evidences/M11-workbench-release.md)
