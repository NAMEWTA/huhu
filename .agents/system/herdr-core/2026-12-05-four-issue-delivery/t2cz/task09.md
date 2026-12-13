# #21 04 SSH 工作台终端的会话归属

接同一主检出实际提交 `8dbebdf9e09c35617f36b5351f7f8dcdb9916027` 的公开 WS 会话与 `5c49f2b9` 的 SSH 注册。见[原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md)和[归属缺口](../t2cx/report10.md)。公开 WS 的 ownerOf 必须核到真实的 SSH Shell 记录。沿当前 SSH 工作台能力成功创建普通 shell 的生产入口记录经认证的 caller、Key subject 和会话生命周期，沿该 shell 当前实例提供只读所有者证明。确认当前查询返回的 principal 仍有效，保护重试、撤销与清退。需要区分工作台自己的资源、快速连接和工具创建的资源。桌面既有业务与 SSH 审计、快捷连接和私有控制授权继续按现有规则。落实公开 WS 归属，避免范围外的共享业务权限改造。

唯一写者为 plugins/ssh 的相关 engine 与定向测试。复用本包已有的 Web principal 查询与终端桥，为未来 boot 提供可注入 Kernel PublicTerminalAccess 的真实对象，回执给出类型及装配方式。boot、Kernel、其他插件、前端不在本次写入。无须增加新外部能力或 UI。用受控本机 SSH 夹具复验率先创建的同一会话能附着、同 Key 第二会话不接管、注销后清退，桌面原有路径仍能使用。每次仅一份定向单测，用既有 runs/unit-one，资源/验证锁同前。回执列 SHA、路径、结果、未运行项。不要再派发。
