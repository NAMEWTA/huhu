# #21 10 服务包部署验收入口

t2f4 / task02.md 实施完成，交 Lead t2dd 执行。提交 3824e96032adac18bc5cc1afdcf241eeb82f26df，基线 85c0476ee。唯一新增文件为 tests/e2e/workflows/linux-server-deployment.spec.ts。

两个用例各从同版本 tar.gz 解包。以 ready PID 对写者 PID、ready Vault ID 对落盘身份，再访问实际 HTTP 的 ready、未登录 bootstrap 和 health。对同一 Vault 启动第二个 serve，核对拒绝原因和原写者继续服务。两轮停止均检查锁与 PID 文件消失、端口关闭及退出状态，第二轮核对原 Vault ID。

Compose 使用随包 Dockerfile 与 compose.yaml、独立项目、临时 Docker 客户端目录、Vault 和 state，只覆写发布到环回的动态宿主端口。HTTP 连接经发布端口进入，Host 使用 ready 中的监听地址。通过 compose stop/start 操作同一容器。构建退出状态及 Docker 输出中可提取的基础镜像摘要写入测试结果，构建或拉取失败会使验收失败。未运行前没有镜像拉取结果。

systemd 从发行包 unit 派生唯一临时 unit，将 %h 映射到私有临时目录，在干净的进程环境中使用环回动态监听，捕获 ready 并核对 MainPID。unit 仅注册到 XDG_RUNTIME_DIR 的用户管理器运行目录，完成后移除并 reload。所有根凭据均由实包 CLI 在临时 state 中创建。Playwright 的 trace、视频和截图已关闭。

## 分跑

在集成该提交的检出中，先准备同 package.json 版本的 Linux amd64 服务发行包；默认位置 apps/server/dist/HUHU-<版本>-server-linux-amd64.tar.gz，可设 HUHU_SERVER_ARCHIVE 指向绝对路径。Linux amd64 普通用户、Node/pnpm/Playwright、tar、可执行且可写的 /tmp，执行前依项目规则核对资源和独占测试时段。

1. Compose 需要本机 Docker daemon、可用的 CLI 和系统级 Compose v2 插件（支持 !override 的 2.24.4+）、可写绑定目录和镜像构建能力。默认 /var/run/docker.sock，也可指定有权限的本机 DOCKER_HOST=unix:///...。运行提交内 Dockerfile 时，基础镜像或 Debian 安装层未缓存则需相应网络访问。
2. systemd 需要正常运行的 systemd --user 管理器、可用的会话总线、XDG_RUNTIME_DIR 和 systemctl，允许用户管理器执行 /tmp 下的发行包。使用普通登录会话运行，不需要 sudo 或 enable。

```sh
HUHU_SERVER_DEPLOYMENT=1 pnpm e2e tests/e2e/workflows/linux-server-deployment.spec.ts -g 'Compose 服务包'
HUHU_SERVER_DEPLOYMENT=1 pnpm e2e tests/e2e/workflows/linux-server-deployment.spec.ts -g 'systemd 用户服务包'
```

## 已做与待验

单文件 oxfmt 完成，git diff --cached --check 通过，提交后工作树干净。本票未执行 Docker、systemd、E2E、单测或类型检查。两个部署路径的运行结果均待 Lead 取得。
