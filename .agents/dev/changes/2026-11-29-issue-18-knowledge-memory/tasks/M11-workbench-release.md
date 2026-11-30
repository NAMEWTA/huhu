# M11 工作台旅程与候选版本验收

知识库沿用文档会话与编辑器，串联资料、记忆、Wiki、来源、审核及自动化中心。界面实现以用户确认的原型为准，实施时先完成原型走查。整合所有间接依赖后，Lead 负责同版本签收。

- 规格定位为 §2、§17–§23，行为及验收定义以[正式规格](../spec.md)为准。
- 责任范围为Lead 集成；前端按项目角色实施。直接依赖为[M10 审核 Skills 与外部客户端接入](M10-skills-clients.md)。
- 对应验收为 A01、A55、A56、A57、A58、A59、A60、A68。跨入口最终签收归 M11。

## 实施入口

[NotesModule.tsx](../../../../../plugins/notes/src/ui/NotesModule.tsx) · [DocumentSession.ts](../../../../../plugins/notes/src/ui/documents/DocumentSession.ts) · [PlanDirectory.tsx](../../../../../plugins/automations/src/ui/PlanDirectory.tsx) · [session-persistence.spec.ts](../../../../../tests/e2e/knowledge/session-persistence.spec.ts) · [packaged.spec.ts](../../../../../tests/e2e/packaged/packaged.spec.ts)

## 验收

- [ ] 桌面与邀请 Web 各跑适用的 U01–U11，验证中文输入、焦点、窄窗、离线/只读、跨会话草稿与撤权。协议步骤用普通 CLI 和 MCP SDK，各入口按自身能力核验。
- [ ] 对照 A01–A72 核收各票与组合场景，逐平台留存包内向量结果、离线降级、数据恢复及资源回收证据。逐包串行类型检查，所有重负载同机单项运行。

- [ ] 知识库界面与[界面修复 Change](../../2026-11-30-workbench-ux-repair/spec.md) 的属性面板、标签视图和删除行为一致；受管文件的 `huhu:`、`memory:` 属性只读。

[本票验收报告](../evidences/M11-workbench-release.md)
