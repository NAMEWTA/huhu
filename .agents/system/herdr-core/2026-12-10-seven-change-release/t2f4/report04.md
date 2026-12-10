# #21 06 发行包 HTTPS 反代验收入口

t2f4/task04.md 实施完成，交 Lead t2dd 运行。提交 cdea68b0302ea77e8beb6c08f9c0c2f24073f42a，基线 f64401aed。新增 tests/e2e/workflows/linux-server-reverse-proxy.spec.ts 一个文件。

用例从发行包读取 nginx.conf，将域名、证书路径、TLS 和上游端口替换为临时部署参数。实包 bin/huhu 在独立 HOME、Vault、state 中启动，HTTPS 代理通过 Linux 临时 Nginx 容器运行，两个监听均绑定环回。证书当天签发，Chromium 专属临时 profile 仅运行单个上下文，按该证书公钥指纹信任。使用实际 Web Key 的产品首登流程，核对根页与深链刷新、公开根 URL、会话 cookie 的 Secure/HttpOnly、bootstrap Vault ID、WSS /ws/events 的真实 upgrade。

下载使用现有 vault.browserPackage.download 和会话绑定的一次性 transfer，HTTPS 浏览器读取数据流，核对授权报告中的长度、SHA-256、文件名、类型、no-store、第二次访问 404。另核对随包配置规定的代理缓冲、超时与上传限额。本票未重复 SSH、MCP、上传或终端长会话全流程；本例 WSS 实测目标是事件流升级。测试 Nginx 的上层访问日志仅记状态码，单独对照请求应写入一行，关闭浏览器和 Nginx 后应仍只有该行。测试不附加凭据、日志或 trace。

## 分跑

```sh
HUHU_SERVER_REVERSE_PROXY=1 pnpm e2e tests/e2e/workflows/linux-server-reverse-proxy.spec.ts --workers=1
```

Linux amd64、可执行的临时目录、当前版本 tar.gz（默认 apps/server/dist，可设 HUHU_SERVER_ARCHIVE）、openssl、tar、Playwright Chromium，以及可通过本机 Unix socket 访问的 Docker、Linux host 网络和可由当前 UID/GID 读写的挂载目录。镜像默认 nginx:stable-alpine，可用 HUHU_NGINX_IMAGE 指向本地已有、含 nginx 的镜像或固定摘要；未缓存时 Docker 需要访问镜像仓库。测试无 sudo、系统代理、系统可信根或长期服务配置改动。

## 验证边界

单文件 oxfmt 与 git diff --cached --check 已通过，提交后工作树干净。按派发单未运行 Docker、浏览器 E2E、打包或全仓类型检查，候选运行结果待 Lead 取得。
