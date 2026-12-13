# #21 03 唯一 Key 存储和 Web 会话的真实 Key 来源

WebSessions 分项已提交 `bd7d0f965febdcf9f85c05a4cf3a4edf4f8c05ae`，共享契约 `82cea674dcd6610289c0244a36ea12d57cb128f9`。再接同票[服务、存储与非 UI 测试](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/03-access-keys-and-browser-sessions.md)，以 decisions.md D02 第 1–3 项为准。该存储格式、用途与撤销行为已在规格固定，待确认的是会话生产参数与可见交互。

替换正在使用的 packages/kernel/src/gateway-tokens.ts 本身为严格的 format 2 来源，创建时必传 purpose，一次返回明文，只存 SHA-256、元数据；核对现有契约取准确的文件字段名。保全损坏/旧格式/不安全权限文件原字节，不从中加载授权，按规格给出明确可看到的错误。复用现有权限/原子写入实践。移除 StoredMcp.transport 和 legacy 代次，与同一轮真实持久化一起切换。只有 Tool 进入 TokenTable，Web 则供上一提交的 WebSessions 登录解析；落盘成功才登记、撤销或中止生命周期。用真实临时 Vault/文件、两种 Key、重开及撤销验证。只改实际调用此底层 create 的已有 caller、必要的类型签名和测试以显式传现有用途，已有仅创建工具凭据的后端能力可明确指定 tool。不要添加旧签名、默认用途或旧格式回退。不另建活动存储、兼容能力或临时假实现。boot.ts 使用原构造入口与 tokens 实例，保持跨 Change 交接。最终管理能力与客户端整体改名、旧邀请退役均在取得相应交接和 P1 确认时一并收口。

写入所有权为 gateway-tokens.ts、对应定向测试和必要的 Kernel gateway.tokens 签名/调用行，其他区域不同时改。若发现直接消费者跨入其它写手范围，先说明准确路径。服务回执可由真实 WebSessions 消费。定向单测每次一份走 runs/unit-one。工作在主检出，禁止操作 Git、另派发与重负载。共享根 /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery，交回 t2cy/report05.md，通知 t2cw。
