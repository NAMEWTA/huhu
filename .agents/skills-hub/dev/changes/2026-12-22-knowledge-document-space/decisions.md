# 批注与决定

用户要求直接实施并提交、推送和发布一个补丁版本。批注规定单行、同页滚动、手动收起、深度统计。其他细节由开发者决定，无额外确认。以当前操作权限为界，统计沿用文件树可见范围，标签只过滤文件。普通刷新不能抢回用户手动折叠的层级。

复用 HUHU 的文件工具栏、文档详情抽屉、编辑器内容栅格、虚拟树、索引快照和已读取的目录。核对 temp/sources/orca 的文件树后沿用本项目已有组件，无外部移植、额外磁盘遍历、新依赖或数据格式。

沿用已引入的 Open Knowledge [文件树](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/FileTree.tsx) 与[选中状态同步](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/use-selection-mirror.ts)。触摸复现表明虚拟行可能仍指向上一份笔记。用本次选择事件确定打开目标，保留同名文件的精确点击路径。把抽屉关闭延迟到下一帧无法保证路径正确，故未采用。
