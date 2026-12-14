# 04 从密码主机经 A、B、C 登录 D

在一个配置流程内创建/测试密码主机、预览并修改单父路由、处理逐跳信任及认证，正确连接 D 或停在真正失败的节点。

- **规格范围**　S2，规格 §1–2，主验 A02–A05、B01、B03–B06。[本地规格](../spec.md) · [原 Issue](../source/issue-20.md)
- **直接依赖**　[02 解除本机 PTY 耦合，交付有界的远程执行](02-independent-runtime.md) 提供远程执行、连接身份与可取消租约。[03 确认密码、多跳、分栏文件与隧道原型](03-experience-prototype.md) 提供密码主机、路由及挑战状态的确认原型。
- **实施范围**　主机与凭据、快连、路由原子编辑及挑战领域服务和对应 UI。对外管理授权与全程外部调用分别归 08、09。

当前实现可从以下位置查阅。[草稿连接](../../../../../../../../plugins/ssh/src/engine/draft-connection.ts) · [管理器](../../../../../../../../plugins/ssh/src/engine/manager.ts) · [路由编辑](../../../../../../../../plugins/ssh/src/engine/route-edits.ts) · [已知主机](../../../../../../../../plugins/ssh/src/engine/known-hosts.ts) · [快连 UI](../../../../../../../../plugins/ssh/src/ui/QuickConnectionDialog.tsx)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#ssh-工作台)

## 验收

- [x] 分别测试、保存、保存并连接。空密码保持密码模式。改名保留已存秘密，清空/替换/仅本次输入各不相混。Safe 锁定/停用仍可用，凭据存储失败可区分。
- [x] 四个不同账号和指纹在限制直达的真实网络上登录 D。轮流注入首次信任、B 密码错误、指纹变化、多问题/多轮 KBI 与 OTP。挑战拒绝/过期和取消后迟到回调不得产生孤儿连接。
- [x] 更换共享 C 的直接跳板先列出目标/规则/模板，竞态只接受整个版本。缺节点、环及超深链会被拒绝。旧运行保持原链，新运行按新 revision。

## 验证入口

逐文件扩展 [host-auth.engine](../../../../../../../../plugins/ssh/test/host-auth.engine.test.ts) 与 [route-edits](../../../../../../../../plugins/ssh/test/route-edits.test.ts)。Lead 运行 [host-records](../../../../../../../../tests/e2e/ssh/host-records.spec.ts)、[trust](../../../../../../../../tests/e2e/ssh/trust.spec.ts) 的对应场景，并留四段网络可达性与清理记录。

[本票验收报告](../evidences/04-password-route.md)
