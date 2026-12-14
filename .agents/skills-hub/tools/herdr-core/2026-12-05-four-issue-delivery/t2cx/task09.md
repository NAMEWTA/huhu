# #21 06 用实际 Mail、SSH 和 Safe 检查现有服务根下的宿主凭据

唯一 Lead t2cw，主检出，承接你已交付的凭据提供者 1a95ea9e731d3a2c04477d68d936d1061fc8d2df 与 [原票 E06](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/06-server-credentials-and-linux-release.md)。现有 apps/engine/src/boot.ts 已有 moduleCredentialProtection、desktopUserData 测试/宿主注入点。原票要求 Mail、SSH 真实业务重新使用已保存凭据。请用仓库现有 loopback IMAP/SMTP 与 SSH test fixtures、真实 Vault/Engine 私有入口和 ServerCredentialProtection，通过正常业务能力配置并保存，关闭 Engine，再用同一个物理 Vault 与相同根文件重启。验证 IMAP/SSH 实际协议成功认证，并验证 Safe 用自己的主密码正常解锁、互不影响。全部外部对象只用本机临时测试服务；不得发出真实邮箱投递、触碰真实钥匙串、写本人的 Vault 或披露凭据。测试显式选择业务插件，不依赖 K2 的最终矩阵。

你独占 apps/engine/test 下该分项测试及必要的既有 fixture 小改（如涉及 Mail/SSH 已有测试，请相邻复用，不改同时写的 SSH 传输实现）。无图形栈 Linux 使用现有 root fixture，写入前设置私有权限。根据已签字 D05 门禁，本票不定根密钥生产初始化、serve/bootstrap 或发行包布局，不写 boot.ts。若报告的是模块级真实回归，列出可复查证据。不要以本测试宣称生产包或完整 serve 已就绪。当前共享树的 #25 02 依赖守卫将由 Lead 提交。

严格遵守 AGENTS，每次只通过 temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one 执行一个受影响的测试文件；E2E 只写不跑。禁止操作 Git、再派发、构建或打包。完成后将逐项证据放本目录 report09.md 并回告路径。
