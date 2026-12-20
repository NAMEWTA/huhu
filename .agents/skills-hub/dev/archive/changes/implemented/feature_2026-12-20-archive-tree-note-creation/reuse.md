# 复用记录

核查了本项目知识库左侧目录、ArchiveShelf、DocumentSession、编辑器选项、工作台快速创建和通用表单。已有子目录查询、折叠按钮、对话框、主题变量和文档保存机制可用。参考目录 temp/sources 仅有 orca。未引入外部代码、基础设施或新的依赖。现代 Web 指南检索与读取覆盖响应式布局、键盘、表单、树形导航和帮助提示。


文件树复用已随仓库引入的 [Open Knowledge FileTree](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/FileTree.tsx) 和 [NewItemDialog](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/NewItemDialog.tsx)。普通笔记与从模板新建共用确认对话框，宿主提供日期前缀。保留文件夹就地创建、祖先模板作用域及冲突回显。补丁登记 P-S5-17，同步重放包。
