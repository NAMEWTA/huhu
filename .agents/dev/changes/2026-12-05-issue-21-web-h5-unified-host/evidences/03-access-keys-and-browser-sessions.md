# 03 按 Key 签发与撤销短期会话

服务提交 `bd7d0f965febdcf9f85c05a4cf3a4edf4f8c05ae`。每个 Vault 持有会话总量与失败计数，公开监听关闭时只回收该代次。绝对到期、主动登出、重登替换和按 Key 撤销都通过对应的取消信号清理。Linux 用两个 Key、三个会话、两代监听及可控时钟覆盖了这些边界。六项单测通过，集成检出再次通过。[原票](../tasks/03-access-keys-and-browser-sessions.md) · [实施回执](../../../../system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report04.md) · [集成复验](../../../../../temp/dev/2026-12-05-program-issues-21-24-25/runs/tree-c7da7bc8-web-sessions.test.ts.log)

用例注入策略和 Key 查询。实际 Key 文件、Cookie、业务 HTTP/WS、持久回执及草稿的联验尚待对应写者。P1 登录和草稿页面等待固定原型确认，正式部署阈值等待 D02。
