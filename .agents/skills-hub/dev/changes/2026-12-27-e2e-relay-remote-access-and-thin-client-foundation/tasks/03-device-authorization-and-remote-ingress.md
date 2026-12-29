# 03 设备授权、受限入口与连接生命周期

[行为规格](../spec.md) · [接入与复用](../design.md) · [顺序与测试口径](../plan.md)

范围为 R1/R3，#1–6。直接依赖为 [C5.02](02-stateless-relay-server-cf-and-node.md)、[C2.01](../../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/01-dual-registry-separation-and-agent-access-policy.md)。沿用 02 已核对的 01 样本。

## 文件与职责

沿用 `packages/kernel/src/gateway-tokens.ts`、`server/{capability-http,ws-workbench,transfer-http}.ts` 和 `apps/engine/src/boot-transport.ts`。新增 `packages/kernel/src/server/remote-ingress.ts`、`plugins/remote-access/src/engine/{index,pairings,tunnel-agent,tunnel-responder}.ts`，同步 contracts、内置引擎登记和 CLI 本地管理路由。C2 负责通用策略，本票独占设备身份与失效信号。

走通关闭、启用、邀请、批准、活动、撤销、停用。原子消费短时邀请，按设备及库授予最小能力。宿主核验每次操作，密钥只在受保护存储中出现。转移句柄、WS 过滤与任务回执走原服务。补齐本机 CLI 四个管理动词、帮助及读回。

## 验收

- [ ] 关闭时零网络占用。重复接受只生成一个绑定，两机并发只中止被撤销者。远端管理、过期句柄、错库和停用后重连均拒绝。写入中断按原意图核对。
- [ ] 使用本机临时资料库与内存中继，核对授权失败、重启与回读，记录首个失败和修复原因。

拟新增或扩展的定向入口，分别执行。

- `pnpm exec vitest run plugins/remote-access/test/ingress.test.ts`
- `pnpm exec vitest run packages/kernel/test/gateway-tokens.test.ts`

## 设备和网页主体分开核验

现有 `plugins/homecli/src/engine/public-terminal-access.ts` 的 `ownerOf` 核查发起网页会话的主体、信号与原终端代际。设备授权不伪装为 `web:`，也不沿用其他网页所有者。为获准的设备会话建立可撤销的资源范围，复用原终端桥的观察与单写者检查。未授予设备访问权的既有终端即使知道 ID 也要拒绝。T03 用固定会话样本验证，T07 再联调 C1。
