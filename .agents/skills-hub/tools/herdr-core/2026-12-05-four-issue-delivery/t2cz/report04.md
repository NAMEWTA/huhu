# #21 04 公开 Host 配置与监听回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cz`，Lead `t2cw`
- task — `task04.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/task04.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report04.md`
- 原票 — [04-public-host-routing](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md)
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/evidences/04-public-host-routing.md`，由 Lead 写入
- 执行结果 — `done`，覆盖独立配置与监听派发
- 工作版本 — 主检出从 `ac032058` 接手，本票改动由 Lead 提交

## 成果与运行指针

- 配置服务消费共享 `PublicHostConfigSchema`，按 `vault.runtimeDir/public-host.json` 写入 `{ format: 1, vaultId, rootBinding, config }`。物理根绑定使用 Vault 现有的 `endpointRootBinding`，复用已打开 Vault 的写者锁。保存使用同目录独占临时文件、`0600` 和原子重命名。POSIX 读取检查本机文件属主及组与其他用户权限。复制到另一物理目录后需要显式配置才可启动。
- 服务分别给出 `requested` 和实际监听状态。端口 `0` 持久化为系统分配请求，运行态返回已分配的端口、地址、代次和应用到该代的标准化 `publicOrigin`。配置保存失败时保有当前监听，保存成功后发生绑定失败时保有新请求并给出错误原因。
- `WebListener` 增加显式 IP 模式，沿用实际绑定、临时端口避开浏览器禁用端口、错误分类和连接清退。明确监听某个地址时只列出对应 URL。现有 `local` 和 `lan` 调用沿用原状态形状。
- `optional` 启动返回实际错误或停用状态。`required` 在缺失配置、停用、端口冲突、只读、私有状态不可写或 Web 资源缺失时抛出含原因的业务错误。清退只影响该服务持有的公开监听。并发重配与关闭串行，关闭请求后拒绝新的启动和重配。

修改文件如下。

- [packages/kernel/src/server/public-host-config.ts](../../../../../../packages/kernel/src/server/public-host-config.ts)
- [packages/kernel/src/server/web-listener.ts](../../../../../../packages/kernel/src/server/web-listener.ts)
- [packages/kernel/test/public-host-config.test.ts](../../../../../../packages/kernel/test/public-host-config.test.ts)

### 定向验证

逐文件运行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>`。4 份定向文件共 133 项通过。新增 10 项用真实 socket 验证端口分配、写者冲突、重开、IPv6、地址和端口冲突、资源缺失、清退、排队、只读、不可写运行目录、物理副本、损坏格式及保存失败。

| 测试文件 | 通过数 | 日志 |
| --- | ---: | --- |
| `packages/kernel/test/public-host-config.test.ts` | 10 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_public-host-config.test.ts.1796475769913702509.log) |
| `packages/kernel/test/server.test.ts` | 21 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_server.test.ts.1796475659869088963.log) |
| `packages/kernel/test/web-assets.test.ts` | 1 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_web-assets.test.ts.1796475662543028812.log) |
| `packages/kernel/test/kernel-exposure.test.ts` | 101 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_kernel-exposure.test.ts.1796475663966949568.log) |

## 阻碍与接续

无执行阻碍。Kernel 根导出由 Lead 接线。后续从 `packages/kernel/src/server/public-host-config.ts` 引入 `PublicHostConfigService`、`PublicHostOptions`、`PublicHostStartMode` 和 `PublicHostStatus`。

- 构造参数为已打开的 `Vault` 与 `{ assetRoot, handler, onBound? }`。`onBound(server, generation, config)` 在实际绑定完成后获得该代配置，可登记公开 registry 与 WS 并返回同步清退函数。回调如自身初始化失败，负责回收尚未移交的资源。服务负责关闭该 socket。
- 调用 `start(mode, override?)` 应用持久配置，或保存完整启动覆盖并应用。桌面和本机 control 可调用 `configure(config)`，其权限接线由集成票负责。HTTP 及 WS 应使用 `status()` 里的实际活动地址、端口、代次和来源。
- Engine 关闭时先等待公开 `close()` 后再释放私有入口与 Vault 锁。Engine 应处理 `required` 的抛错，清理其已取得的私有资源并以失败退出。

未运行 E2E、构建、类型检查、Lint、打包和全量单测。boot、公开 HTTP 路由、Key、registry 接线及界面的组合验收由后续任务完成。

## Lead 验收

公开 Host 配置、实际监听与 Kernel 导出已在 `dc37cbeef466f4cc698bc8cca5364c85d6434283` 提交。4 份定向用例 133 项通过，其中配置专用 10 项。源文件在 Kernel 包级检查中无诊断；共享检出内 #24 的另外三处在途测试诊断已交其写者。后续公开路由与真正的启动装配分别按批次交接。
