# #25 03 管理投影、依赖与调用准入

02 已用 SHA 791d729881018b782dd20472dbbcdef58cfea54e 固化；Lead 核过 20 份逐文件日志共 419 项通过、Linux CLI 传递类型检查已过。接续 tasks/03-management-projection-and-dependencies.md 的全部剩余交付，按 spec、design、02 接口与 P30 既有证据继续。完整实现插件管理投影、偏好状态、显式启停/重置及双向精确依赖确认、先拒调用再 dispose、失败/清理不明、按需准入及真实 discovery；确保贡献过滤、固定卡片与返回再激活等各入口实际消费。生产 boot/Dispatcher/PluginManager/ExternalPlugins/管理能力、共用首次贡献过滤等本票段独占给你。packages/workbench-app/src/workbench.tsx 刚完成 #21 两个宿主检查的逐行调整，本票可保留此差量并接手全文件。Lead 改 #21 Web 入口和 EngineEndpoint，若遇其他冲突请报告两个具体路径，小范围接口直接衔接；不碰插件中心 06 已有原型，不碰共享 E2E 的位置。用户已确认所有产品规则，按票允许的范围直接完成。

单测每次仅一个受影响文件，仍用 runs/unit-one；新增可见前端逻辑先走 Modern Web Guidance search/retrieve。只写 E2E 不跑，不构建、类型检查、派发、提交。写同目录 report02.md 并回告；明确 04 真实安装/信任接点和 06 插件中心可用字段/方法。
