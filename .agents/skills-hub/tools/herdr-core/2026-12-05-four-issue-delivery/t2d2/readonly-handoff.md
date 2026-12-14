# 只读插件管理写入边界

Lead 已核对 system.ts，工作台调用确实可以在写偏好前触发 enable，已停用的条目可绕过任何落盘就返回成功。你是这次 #25 的唯一写者。允许精确修改 packages/kernel/src/capabilities/system.ts 的 plugins.setEnabled 及其必要的注册依赖、apps/engine/src/boot.ts 的 registerSystemCapabilities 与 ExternalPlugins 的现有只读/原件接线，以及直接构造这些入口的受影响定向夹具。使用来自 Vault 的真实只读状态和现有 assertWritable，保证运行态、连带关系、MCP listener、宿主、信任及偏好在拒绝前均不变。不要把写检查伪装为一次真正的偏好写操作。

此次 boot.ts 两处范围属于第一写者 #25，不涉及 #24 或 #21，也不提前授予它们生产启动的写权。务必登记最终差异行、真实调用的红绿、启用和原本已停用的停用均被拒，其他写入口沿既有守卫。Lead 接手静态验证与提交。
