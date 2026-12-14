# #21 04 公开能力 HTTP 与 WebSocket 的实际业务接入

原票 [04 公开 Host](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md) 允许 handler 在 boot 移交前先行。现接 20bef4a254c8857fe856b4a1fddae156aba695ae 的真实 WebSession HTTP、eaf0812035f15d53d9c8a93cc43e7449b1ec7d6c 的来源判别、29a6a8502f373479f039bbea2b05e2d8521805f7 的唯一 Key 存储。使用实际 registerCapabilityHttp 与 attachWorkbenchStreams，不做第二套协议、回执或重放实现。请把当前两个回归夹具自己装的公开 capabilities handler 提炼入生产可用入口，并从新的公开 WS 入口用真实 Web 会话完成同源 upgrade、按 session 独立的 events journal 与取消、终端所有者校验。事件发布/重放、终端授权须携经认证的 caller、subject 与 signal；逐路径确认用户只能连接已获准资源。连接和资源的临时身份仍绑定具体会话；撤销/换代清理自己的 WS，保有私有入口。最终装配提供真实的知识授权/终端授权，先查项目现有接口并采用其安全边界，真实测试至少验证两个会话身份投影、撤销、正常终端和受拒终端。无实际鉴权输入时保持拒绝。向 Lead 提供接口、真实调用点及留给上游顺序生效的部分。

唯一写入归属为新增 packages/kernel/src/server/public-workbench* 或同义的公开业务适配器、已有 capability-http.ts、ws-workbench.ts、私有 http-app.ts 中受影响调用、专用新的 Kernel 回归、apps/cli/test/public-engine.test.ts 里删除重复公开能力夹具。用户要求 shared Dispatcher 和 boot 依次交接，现在不要改 boot.ts、dispatcher.ts、公开 Router/Ingress、web-sessions.ts、公共 package index、插件 UI。t2cy 拥有预览和 public-host-http.test.ts，本轮该测试的迁入先向 Lead 标注，我接手或等其交回。其他根导出由 Lead 集成。当前旧分享的私有来源/真实调用方需同步适配类型，但整套邀请切换随 P1/原票上游。若终端协议所需的实际资源所有者字段不存在，回报具体调用点，继续交付可验证的部分。只使用受控本机测试通信与合成资料。

主检出，t2cw 是唯一 Lead。每次仅由 runs/unit-one 跑一个受影响的 Vitest 文件，不运行 E2E、构建、全包检查或任何并行验证。不要操作 Git 或再派发。完成后回告本目录 report10.md。
