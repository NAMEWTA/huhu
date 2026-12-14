# U03 知识库：侧栏、系统回收站、顶部属性与 YAML 标签

去掉侧栏 Vault 块，删除 Huhu 回收站并改用系统回收站，把属性面板放到正文上方，标签只取 YAML `tags`。

- **规格范围**　规格 §3，审计 K1–K4。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　[U01 的共享骨架](U01-shared-layout.md)。U00 的本页版本已确认。
- **实施范围**　Notes UI 与 Engine、`packages/vault` 的 trash 与标签索引、OK 编辑器的属性与 tag-view 接入、桌面主进程的 `shell.trashItem` 通道、Tasks/Inbox 的删除、示例 Vault、相关测试。删除旧代码，不留兼容。

当前实现与参考：[NoteExplorer](../../../../../../../../plugins/notes/src/ui/NoteExplorer.tsx#L91) · [Trash](../../../../../../../../packages/vault/src/trash.ts) · [notes 能力](../../../../../../../../plugins/notes/src/engine/index.ts#L192) · [NoteEditorSurface](../../../../../../../../plugins/notes/src/ui/documents/NoteEditorSurface.tsx#L283) · [标签索引](../../../../../../../../packages/vault/src/index/vault-index.ts#L176) · [监管器](../../../../../../../../apps/desktop/src/main/engine-supervisor.ts#L195)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#工作台界面)

## 验收

- [x] Windows、macOS、Linux 桌面各删除一个笔记和一个文件夹，在系统回收站中可见并可由系统还原；模拟系统拒收时出现永久删除确认。获邀 Web 与 CLI/MCP 在系统拒收后取消或未显式确认时保留原件；确认后再核对修订和权限，返回实际去向。生产入口与包内无 `notes.trash`、`.huhu/trash` 引用。
- [x] 富文本、阅读、源码三种模式下属性显示正确；点击值修改后 YAML 与正文同步，撤销可回退；检查器不再显示属性。
- [x] 正文 `#xx` 不再渲染为标签、不进标签索引；“全部标签”只列带 YAML 标签的文件；数组与单字符串两种写法都识别，非字符串项忽略；示例 Vault 显示正确。

## 验证入口

实施者逐文件运行受影响的定向单测，现有入口为[Notes 文件服务](../../../../../../../../plugins/notes/test/service.test.ts)。Lead 串行运行[S3 属性与 YAML](../../../../../../../../tests/e2e/knowledge/editor-s3-properties.spec.ts)。补顶部属性与标签索引，并从真实系统回收站核对删除和失败路径。

[本票验收报告](../evidences/U03-knowledge.md)
