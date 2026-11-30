# U03 知识库：侧栏、系统回收站、顶部属性与 YAML 标签

去掉侧栏 Vault 块，删除 Huhu 回收站并改用系统回收站，把属性面板放到正文上方，标签只取 YAML `tags`。

- **规格范围**　规格 §3，审计 K1–K4。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　U00 的原型确认；U01 的骨架变量。
- **实施范围**　Notes UI 与 Engine、`packages/vault` 的 trash 与标签索引、OK 编辑器的属性与 tag-view 接入、桌面主进程的 `shell.trashItem` 通道、Tasks/Inbox 的删除、示例 Vault、相关测试。删除旧代码，不留兼容。

当前实现与参考：[NoteExplorer](../../../../../plugins/notes/src/ui/NoteExplorer.tsx#L91) · [Trash](../../../../../packages/vault/src/trash.ts) · [notes 能力](../../../../../plugins/notes/src/engine/index.ts#L192) · [NoteEditorSurface](../../../../../plugins/notes/src/ui/documents/NoteEditorSurface.tsx#L283) · [标签索引](../../../../../packages/vault/src/index/vault-index.ts#L176) · [监管器](../../../../../apps/desktop/src/main/engine-supervisor.ts#L195)。

## 验收

- [ ] Windows、macOS、Linux 桌面各删除一个笔记和一个文件夹，在系统回收站中可见并可由系统还原；模拟系统拒收时出现永久删除确认。CLI/MCP 删除返回实际去向。全仓无 `notes.trash`、`.huhu/trash` 引用。
- [ ] 富文本、阅读、源码三种模式下属性显示正确；点击值修改后 YAML 与正文同步，撤销可回退；检查器不再显示属性。
- [ ] 正文 `#xx` 不再渲染为标签、不进标签索引；“全部标签”只列带 YAML 标签的文件；数组与单字符串两种写法都识别；示例 Vault 显示正确。

## 验证入口

定向单测；知识库 E2E 由 Lead 运行。不做兼容：被替换的旧实现、样式与测试在同一提交删除。

[本票验收报告](../evidences/U03-knowledge.md)
