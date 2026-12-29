# 06 同组成员读同一份派发进度

直接依赖为 [C1.01](01-herdr-client-protocol-and-snapshot-projection.md) 的授权节点身份、连接代际与首帧。行为以[场景 7](../spec.md#场景-7-模式启动与共享派发)和[共享协议](../collaboration.md)为准。只读查询可用固定主题样本独立验收。

## 边界

- 在 `plugins/homecli/src/engine/` 复用 Space、检出、受管启动绑定和已有原子文件操作，提供主题创建、当前指针与回执的校验和授权进度读取。根会话创建主题后由 Lead 唯一维护清单，worker 仅发布本单终稿。HomeCLI 不替他们修改验收结果或推断下一单。
- 负责 `packages/contracts/src/` 的只读主题投影与样本，交 05 的服务组合处按同一 `homecli.herdr` 接入。06 独立验证读取，不等 05 装配，不复制 `homecli-execution.ts` 或定义第三个外部服务。经 C2.05 查询，C5.07 取摘要。
- 输出分开表示进程、Agent、派发、报告、阻塞、新鲜度及其来源。按授权过滤节点与边，提供版本化分页。读取失败不生成文件、不写清单、不唤醒或安装 Core。

## 验收

- [ ] 同一主题跨工作树、不同挂载和 `t7 / build/t7` 同号不串。清单能被标准 TSV 工具读取。错表头、重复地址、路径越界、撰写中断、过期指针、权限不足时保留可信快照并说明阻碍。
- [ ] 先发单后投递，中间断线无双发。回执先到或晚到、重复终稿、返工换号、换人、两位自称 Lead 的写入冲突有确定结果。只有 Lead 核实的同号决定能显示“已验收”。
- [ ] worker 无需 UI 即可查看当前号和回执。快照换代、授权收回、跨页版本变化与文件变化均不会带出旧主题。受权摘要与原清单一致。

拟增 `plugins/homecli/test/collaboration-topic.test.ts`、`plugins/homecli/test/collaboration-progress.test.ts`，按[定向验证约定](../../2026-12-27-huhu-next-architecture-program/program.md)逐文件运行。用临时目录和模拟 Core，不操作项目真实主题。
