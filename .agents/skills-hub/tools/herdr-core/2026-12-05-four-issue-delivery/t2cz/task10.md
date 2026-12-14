# #21 03/08 已结束的 Mail 会话释放未领取附件

Lead 在 `bea49522` 的公开 Host 和真实 Mail 上复现，四次登录分别登记两个未领取的附件再正常注销，第五次登录登记第一个附件被全局八份限额拒绝。D02 第六段与 03/08 要求到期、换代、注销、撤销同时释放所属句柄。证据在 temp/dev/2026-12-05-program-issues-21-24-25/runs/mail-ended-sessions-before.log，公共路由与真实浏览器入口见 6d197a8f。请在 plugins/mail 的已有 Web 附件登记、Mail 启动参数与定向回归内修正。复用 WebSessionGeneration.principal(caller,subject) 的会话期信号，不能把一次能力调用的 signal 当作活会话，不能依靠临时请求 ID 或放宽配额。未领取项立即归还名额，在途项取消并清理，保留其他活会话。可按实际服务边界注入，真实生产 boot 保留交接顺序。原有附件大小、草稿 CAS、文件摘要、孤儿清理和桌面行为需保全。独占 Mail 相关 engine 与 Mail 的回归文件，Boot/Kernel/UI 不写。列出 Lead 实际构造时要传的参数和可验证路径。照旧每次一个定向单测，不另派发。
