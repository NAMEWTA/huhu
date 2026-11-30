# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t243
- task — task08.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/task08.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/report08.md
- 业务验收报告 — [10-candidate.md](/home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/10-candidate.md)
- 执行结果 — done

## 成果与运行指针

- `5dd7e9520007a16cd42db31d82fb4abba21eaff2` 修复获邀 Web 分块下载的幂等键及转发规则的下拉框标签，更新第五批 SSH 回归用例。
- `4ecd7efd3beccc858f3b698c7a84e72fd5169122` 记录 9 个失败用例的根因、改动及复跑指针。
- 下载夹具经真实 Web 邀请会话和四跳 fake SSH 复现首块失败。修复后核对两页的 300 KiB、完整字节和写入器关闭。原场景继续覆盖单一 SFTP 会话、取消回收与整文件摘要拦截。
- 七个用例按现行契约更新，覆盖环路保存禁用、独立文件会话租约、草稿结果过期、直连指纹、标签键盘导航、CLI 和 HTTP MCP 远端监听端口及隔离。

### Linux 验证

Node 24.22.1。单测和包级类型检查均逐项持 `/home/wta/projects/huhu/temp/dev/verify.lock`。修复后定向测试共 68 项通过。

- `pnpm exec vitest run plugins/ssh/test/web-journey.engine.test.ts`，1 通过。[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-web-journey.log)
- `pnpm exec vitest run plugins/ssh/test/manager.test.ts`，37 通过。[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-manager.log)
- `pnpm exec vitest run plugins/ssh/test/route-edits.test.ts`，9 通过。[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-route-edits.log)
- `pnpm exec vitest run plugins/ssh/test/draft-and-keys.test.ts`，13 通过。[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-draft-and-keys.log)
- `pnpm exec vitest run plugins/ssh/test/forwarding.engine.test.ts`，8 通过。[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-forwarding.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[原始日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-ssh-typecheck.log)

修复前，新增获邀 Web 夹具使用实际 `EngineClient` 和邀请会话请求首块，停在 0 字节并进入失败状态。上轮页面快照记录引擎拒绝原因。修复后同一夹具经四跳读取 256 KiB 和 44 KiB 两页，核对全部字节并关闭浏览器写入器。原有夹具继续验证单一 SFTP 通道、取消回收及同大小同秒级修改时间的内容变更。 [修复前夹具日志](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/10-candidate/task08-web-journey-before.log) · [第五批下载快照](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/results/e2e-5-13/ssh-client-files-D01-D04-D05-Web-从客户端分块上传和下载，保留同名远端原件/error-context.md:137)

### Lead 在同一候选运行的 Playwright

- `tests/e2e/ssh/host-records.spec.ts`
  - SSH 删除前列出引用并进入编辑，解绑后可取消或确认删除
- `tests/e2e/workflows/ssh-workspaces.spec.ts`
  - A12 disabling connection sharing isolates same-host workspace shells
- `tests/e2e/ssh/remaining.spec.ts`
  - SSH 密钥库生成公开摘要，草稿测试可达后由字段修改清除
  - H3.2 路由页批量关联、覆盖与启停，旧 Shell 保留原连接路径
  - H5.2 终端工具栏移动与设备偏好不重连，纵向按同目标分组
- `tests/e2e/ssh/client-files.spec.ts`
  - D01 D04 D05 Web 从客户端分块上传和下载，保留同名远端原件
- `tests/e2e/ssh/invited-journey.spec.ts`
  - B02 F06 F08 获邀 Web 从空配置连接四跳，核对冲突和客户端文件边界
- `tests/e2e/ssh/owned.spec.ts`
  - CLI isolates SSH terminals, files, imports and forwarded listeners
  - HTTP MCP isolates SSH terminals, files, imports and forwarded listeners

### 未验证

- Linux Playwright 的 9 个用例和真实浏览器保存流程待 Lead 验收。
- 真实 SSH 主机和密钥、真实远程机器、Windows/macOS 与 release 打包为未验证（用户自测）。

## 阻碍与接续

无。

## Lead 验收

清单：t243 task08.md → done（派发层面）。Lead 在第六批复跑。
