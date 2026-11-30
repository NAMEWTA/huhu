# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t243
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/report06.md
- 业务验收报告 — [10-candidate.md](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/10-candidate.md)
- 执行结果 — done

## 成果与运行指针

- `b547aa96455473c7417bf74798f2b491ba930f22` 移除旧主机读取、修复标记和未绑定的 SFTP 路径。
- `f062d8c9ccc56c2bf10000116faec64ac497b556` 加入同条件性能驱动、Engine 延迟探针和假拓扑试跑。
- `898777f3a5f0f3a3ffdf972f1fb0aea162e5069e` 把 main@7eff73d3 合入 wave/remote。解决 12 个 SSH 路径冲突，保留现行主机投影、获邀 Web 编辑、原 FileSession 绑定、折叠标签全部关闭及隧道恢复取消。Agent CLI 路径与合并前相同。
- `7362c711e64d962d5d72ebe38df742cd65b6db57` 补 Agent CLI 停用、监控与共享 TerminalView 的回归。
- `b13998d323aa199fd89164187e6f2e951b7e76bd` 记录 #20 10 的实施、复测配置、44 项 P0 验收索引和平台状态。
- 旧主机原件、旧 Safe 元数据和密封文件通过逐字节保全检查。旧主机不会进入列表、跳板或转发规则，SFTP 必须传原 FileSession。
- 四节点 fake 小规模验证覆盖四个终端、慢观察者、重连、回显、96 KiB Exec、768 KiB 文件往返和目录枚举。文件往返摘要匹配，取消未发布，SFTP、终端、链路和转发监听回收。 [采样数据](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/fake-smoke-paced.json)
- 补监控和公共终端回归。CLI 和真实 HTTP MCP 各在 Agent CLI 停用的 Vault 上跑通四跳、终端、Exec、文件和四类转发。

### 本机验证

Node 24.22.1，逐文件和逐包持 `/home/wta/projects/huhu/temp/dev/verify.lock`。

- `pnpm exec vitest run plugins/ssh/test/workbench-baseline.test.ts`，6 通过。[baseline-final.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/baseline-final.log)
- `pnpm exec vitest run plugins/ssh/test/monitor.engine.test.ts -t 'dashboards share|plugin disable'`，2 通过。[monitor-verified.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/monitor-verified.log)
- `pnpm exec vitest run packages/ui/test/terminal-view.test.tsx`，2 通过。[terminal-final.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/terminal-final.log)
- `pnpm exec vitest run apps/cli/test/ssh-client-journey.test.ts`，2 通过。[external-final.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/external-final.log)
- `HUHU_SSH_PERF_TEST_LOG=<采样 JSON 路径> pnpm exec vitest run plugins/ssh/test/candidate-perf.engine.test.ts`，1 通过。[fake-smoke-paced.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/fake-smoke-paced.log)
- `pnpm --filter @huhu/ui run typecheck`，0 错误。[typecheck-ui.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/typecheck-ui.log)
- `pnpm --filter @huhu/cli run typecheck`，0 错误。[typecheck-cli.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/typecheck-cli.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[merge-typecheck-ssh.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-typecheck-ssh.log)
- `pnpm exec vitest run plugins/ssh/test/host-auth.engine.test.ts -t '旧主机文件|SFTP 拒绝|separate keyboard|protected credential failure'`，4 通过。[merge-host-auth.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-host-auth.log)
- `pnpm exec vitest run plugins/ssh/test/forward-runs.test.ts`，5 通过。[merge-forward-runs.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-forward-runs.log)
- `pnpm exec vitest run packages/ui/test/shared-layout.test.tsx -t '折叠的纵向标签'`，1 通过。[merge-tab-close.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-tab-close.log)
- `pnpm exec vitest run plugins/ssh/test/route-edits.test.ts`，9 通过。[merge-route-edits.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-route-edits.log)
- `pnpm exec vitest run plugins/ssh/test/directory.test.ts -t '通过 Engine HTTP'`，1 通过。[merge-directory.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-directory.log)
- `pnpm exec vitest run plugins/ssh/test/draft-and-keys.test.ts -t '草稿|OpenSSH|密钥库'`，5 通过。[merge-draft.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-draft.log)
- `pnpm exec vitest run plugins/ssh/test/sftp.test.ts`，14 通过。[merge-sftp.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-sftp.log)
- `pnpm exec vitest run plugins/ssh/test/web-journey.engine.test.ts`，1 通过。[merge-web.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/merge-web.log)
- `Node 24.22.1 用 --import 加载 Engine 延迟探针并运行 1.1 秒进程夹具`，54 个采样。[probe-smoke.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/probe-smoke.log)

### Lead 在同一候选运行的 Playwright

- `tests/e2e/ssh/lifecycle.spec.ts`
  - H12.1 旧主机保留原件且不会显示在 SSH 工作台
  - H12.1 新格式备份恢复主机和跳板路由，重配设备凭据后可连接
  - H12.1 停用插件回收活跃 SSH 对象并拒绝旧代答复
  - H12.1 切换 Vault回收活跃 SSH 对象并拒绝旧代答复
  - H12.1 Engine 异常退出释放转发并留下唯一传输终态，原工作区可重新连接
- `tests/e2e/ssh/independent-runtime.spec.ts`
  - SSH 工作台在 Agent 停用时运行有界 Exec 并显示未知终态
- `tests/e2e/ssh/remaining.spec.ts`
  - H5.2 终端工具栏移动与设备偏好不重连，纵向按同目标分组
- `tests/e2e/ssh/workbench-baseline.spec.ts`
  - SSH Engine 从空配置逐跳连接四个隔离夹具并回收连接
- `tests/e2e/ssh/monitoring.spec.ts`
  - H9.3 原生服务器工具复用原窗口并只取消自身查询
  - Workbench monitors a saved panel in the background and controls the active Pane separately
  - A11 独立 Web 查看两个主机的桌面采样，采样控制由桌面管理
  - A11 native server tools keep the original shell and query the actual Docker socket
- `tests/e2e/workflows/web-terminal-widgets.spec.ts`
  - G7.2 同包 Web Agent 观察、接管并刷新原 shell 会话
- `tests/e2e/agents/homecli-terminal-canvas.spec.ts`
  - #19 08 跨 Tab 中心交换且 Escape 取消保持原终端与布局代次
  - #19 08 批量关闭只弹一次，安全焦点和取消返回后可收起视图
- `tests/e2e/ssh/host-records.spec.ts`
  - A01 SSH 主机目录在桌面和 Web 按账号标签筛选，网格保留选区并移动所选
  - A01 SSH 目录右键保留选区，手动排序与部分删除可回读
  - B04 B05 更换共享跳板先列出目标、工作区模板和规则
  - SSH 保存版本、保持编辑失败草稿、复制与显式修改认证补丁
- `tests/e2e/ssh/trust.spec.ts`
  - A01 PuTTY v2, encrypted PuTTY v3 and OpenSSH keys connect after desktop trust
  - A01 desktop SSH agent authenticates with its isolated system socket
  - A03 快连空密码在核对指纹后询问，结束时回收临时终端及连接
  - B01 B03 B04 四跳连接分别核对指纹及 C 的两轮回答，断开清理所有跳点
- `tests/e2e/ssh/forwarding.spec.ts`
  - A10 Workbench forwards bytes in all four modes and releases each loopback listener
- `tests/e2e/ssh/client-files.spec.ts`
  - D01 D04 D05 Web 从客户端分块上传和下载，保留同名远端原件
- `tests/e2e/ssh/invited-journey.spec.ts`
  - B02 F06 F08 获邀 Web 从空配置连接四跳，核对冲突和客户端文件边界
- `tests/e2e/ssh/entry-parity.spec.ts`
  - CLI manages SSH authentication, transfers and versioned route edits
  - HTTP MCP manages SSH authentication, transfers and versioned route edits
- `tests/e2e/ssh/owned.spec.ts`
  - CLI isolates SSH terminals, files, imports and forwarded listeners
  - HTTP MCP isolates SSH terminals, files, imports and forwarded listeners

### 未验证

- Lead 执行整合候选、Linux Playwright 与实际 renderer 压力测试，并按 01 口径采集基线与候选的正式数据。
- 未验证（用户自测）真实 SSH 主机和密钥、真实隔离 OpenSSH 四节点网络、真实远程机器、异机文件系统、真实用户 SSH 资料保全与重新配置、Windows/macOS 和三平台安装包。

## 阻碍与接续

无。

## Lead 验收

清单：t243 task06.md → done（派发层面）。#20 10 最终签收由 Lead 在同一候选执行。后续：待派。
