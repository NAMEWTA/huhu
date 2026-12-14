# 01 共享主体与入口契约

**交付**　#24 的计划/发生意图和 #21 的回执可导入同一个 `stablePrincipal`。两个 Web 会话用同一 Key 重新查询时能得到相同的持久归属，连接本身仍可独立撤销。此票交付契约、样例与可运行的契约单测。[规格](../spec.md#identity) · [D03](../decisions.md#d03) · [D11](../decisions.md#d11)

## 直接依赖

无。可在 #24 写入意图摘要之前单独合入。批次沿 #25 → #24 → #21 整合，本票是 #24 所需的前置交付。以 `@huhu/contracts` 的实际导出和样例解除依赖。若进入工作树时 #24 已按相同签名先行落下非 Web 分支，接续同一个函数及其测试，由 Lead 排定唯一写者。[#24 D06](../../feature_2026-12-05-issue-24-automations-refactor/decisions.md#d06-稳定-web-主体归一化)

## 边界与生产消费者

- 在 `packages/contracts/src` 的浏览器可用导出中提供 `stablePrincipal(caller: Caller, subject: string): readonly [kind: string, subject: string]`。Web 映射到 `["web", webKeyId]`，其余 caller 保留 caller/subject。使用方以物理 `vaultInstance` 为外层域。调用上下文由认证端产生，业务输入不能自选主体。
- 两端共用的拟新增契约涵盖必填 Key 用途、`PublicHostConfig`、Web bootstrap 的实例/会话代次、版本、能力、非秘密 `draftScopeId`。在 `WEB_MODULE_ROUTES` 登记 D08 的 15 个 module/segment，确保 segment 唯一并避开协议/静态目录。用 API 类型和样例覆盖客户端/服务端解析。最终 endpoint 判别联合与全体调用者由 07 一次切换。
- 生产接点为 `packages/kernel/src/dispatcher.ts` 的 `operationOwner/readOperation`、普通幂等和知识过滤（03），`apps/engine/src/boot.ts` 的存活查询（04），#24 的 `TaskScanOccurrences/PlanService/Occurrence`。各自有唯一写者。本票只拥有共享契约及其测试。[D04](../decisions.md#d04) · [D08](../decisions.md#d08)

## 验收与验证

- 在同一物理实例上，session A/B + 同一 Key 的规范化结果相等，切换 Key 或物理 Vault 后，完整 owner 随之改变。desktop、cli、http、mcp、plugin 的 subject 均保留。两个 session 的运行时 caller 仍可区分。
- 正反样例校验 Key 用途必填、合法 bind/port/root-origin、bootstrap 的非秘密字段和模块 segment 唯一性。随导出交付能被 #24 直接引用的输入/输出样例。公共契约只引用浏览器可用类型。
- 为 B04、B05、B06、B07、D05 提供归属/路由依据。实施者在仓库根每次仅跑一个定向单测，如拟新增 `pnpm exec vitest run packages/contracts/test/public-host.test.ts`。真实双浏览器、任务扫描和重登由 03/04/10 的 Lead 联验。本票无新界面或原型依赖。
