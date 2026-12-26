# 在 Linux amd64 运行 HUHU 工作台

服务发行包包含 Node、Engine、CLI、Web 工作台和 Linux x86-64 原生库。用拥有 Vault 的普通用户运行。先从[同一版本的发布页](https://github.com/NAMEWTA/huhu/releases/latest)下载 `HUHU-<版本>-server-linux-amd64.tar.gz` 和 `SHA256SUMS.txt`。以下命令在下载目录执行，`version` 填入所下载的版本号。

随包 Node 需要系统的 `libatomic.so.1`。在最小 Debian 系统上，该库由 `libatomic1` 提供。随包 Dockerfile 会安装它，并在构建时以服务用户运行 CLI 检查版本。

```sh
version=0.0.12
archive="HUHU-$version-server-linux-amd64.tar.gz"
awk -v file="$archive" '$2 == file { print; found = 1 } END { exit !found }' SHA256SUMS.txt > server.sha256
sha256sum -c server.sha256 &&
  install -d "$HOME/.local/opt" &&
  tar -xzf "$archive" -C "$HOME/.local/opt" &&
  ln -sfnT "$HOME/.local/opt/HUHU-$version-server-linux-amd64" "$HOME/.local/opt/huhu"
huhu="$HOME/.local/opt/huhu/bin/huhu"
vault="$HOME/HuhuVault"
export HUHU_STATE_DIR="$HOME/.local/state/huhu"
install -d -m 700 "$vault"
"$huhu" serve --vault "$vault" --listen 127.0.0.1:8080
```

服务会在给定的空目录创建 Vault。模块凭据随打开的 Vault 保存，无需系统凭据服务。设备和运行状态保存在 Vault 外。`--state-dir` 优先于 `HUHU_STATE_DIR`，两者都未设置时使用 `$XDG_STATE_HOME/huhu` 或 `~/.local/state/huhu`。请使用绝对路径。服务首次启动会创建权限为 `0700` 的状态目录。已有目录须归服务用户所有，组和其他用户不能写入。

`serve` 在前台持有写者锁，启动成功后打印 PID、Vault ID 和实际地址。保留该终端，在另一个同用户终端执行以下命令。网页访问密钥的明文及首登链接仅在创建时显示，打开链接即可登录。

```sh
huhu="$HOME/.local/opt/huhu/bin/huhu"
vault="$HOME/HuhuVault"
"$huhu" host status --vault "$vault"
"$huhu" access create --vault "$vault" --purpose web --name phone
"$huhu" access create --vault "$vault" --purpose tool --name automation
"$huhu" access list --vault "$vault"
```

### 手机和工具

在可信局域网把监听切换到实际网卡，例如运行 `"$huhu" host configure --vault "$vault" --listen 0.0.0.0:8080 --enable`。手机连接同一网络，在「设置 → 网页与远程访问」复制实际网卡地址或新建网页访问密钥链接。Windows 桌面在同一处设置监听，在 Windows Defender 防火墙的专用网络中给 HUHU 的该 TCP 端口放行，作用域限定本地子网。HTTP 局域网流量是明文，公网请使用 HTTPS。手机可以从当前设备选择文件，浏览器下载保存到该设备。Vault、远程 SSH 和运行任务使用 Engine 侧配置。

新 Vault 默认启用「MCP 管理」插件，MCP 服务默认关闭。确认插件状态后，在 **MCP 管理** 开启服务。只有已在当前 Vault 工具开放策略中选择的能力才对外部工具访问密钥可见。在受信本机桌面的能力网关选择并确认要开放的工具，例如只读的 `vault.info`。无桌面部署可随初始化资料提供同一份由所有者确认的 `.huhu/gateway/tool-access.json`。如已启动服务，先停止它，备份现行策略，再放入已审阅的策略文件，保留原文件属主。另一物理目录中的知识范围、SSH 资源和其他本机绑定需重新核对。

使用创建时的外部工具访问密钥向公开根地址发送获准调用。交互式 Bash 可以按以下方式从终端读取密钥。MCP 客户端使用同一地址的 `/mcp`、Streamable HTTP 与 Bearer，先握手，再执行 `tools/list` 及已开放的 `vault_info`。客户端 SDK 和调用示例见 [MCP 接入指南](https://github.com/NAMEWTA/huhu/blob/main/docs/mcp.md)。

```sh
read -rsp '外部工具访问密钥 ' HUHU_ACCESS_KEY
echo
export HUHU_ACCESS_KEY
"$huhu" call vault.info --engine https://workbench.example.org --json
unset HUHU_ACCESS_KEY
```

本机管理走已有 writer 的 Unix socket。远程 CLI 只接受 HTTP(S) 根地址。形如 `http://127.0.0.1:<port>` 的显式 CLI 地址预留给原有的本机隧道。遗失 Key 时，先在本机用 `access create` 签发替代，再用 `access revoke <keyId> --vault "$vault"` 撤销旧 Key。浏览器已登录的对应会话会随撤销结束。

### systemd 用户服务

上述前台命令已保存监听配置。在另一终端运行 `"$huhu" engine stop --vault "$vault"`，然后安装发行包中的 unit。缺监听配置或第二个 writer 会让启动失败。要跨用户退出保持运行，可由系统管理员为服务用户启用 linger。

```sh
install -Dm644 "$HOME/.local/opt/huhu/deploy/huhu.service" "$HOME/.config/systemd/user/huhu.service"
systemctl --user daemon-reload
systemctl --user enable --now huhu.service
systemctl --user status huhu.service
journalctl --user -u huhu.service -n 40
```

unit 使用 `~/HuhuVault` 和 `~/.local/state/huhu`。在自定义 unit 中保持安装目录、Vault、状态目录与前台运行时一致。`systemctl --user stop huhu.service` 发送 SIGTERM，待进程退出后才更新程序或移动数据。

### Docker Compose

在解压后的发行目录使用随附 Dockerfile，它直接携带该版本的二进制和 Web 资源。两个独立的宿主目录分别保存 Vault 与设备运行状态。下面的示例使用当前用户的 UID/GID。将二者置于镜像构建目录之外。容器启动前先创建这两个挂载目录，确保服务用户可以写入。

```sh
cd "$HOME/.local/opt/huhu"
export HUHU_UID="$(id -u)" HUHU_GID="$(id -g)"
export HUHU_VAULT="$HOME/container-huhu/vault"
export HUHU_STATE_DIR="$HOME/container-huhu/private"
install -d -m 700 "$HUHU_VAULT" "$HUHU_STATE_DIR"
docker compose -f deploy/compose.yaml build
docker compose -f deploy/compose.yaml up -d
docker compose -f deploy/compose.yaml exec huhu /opt/huhu/bin/huhu host status --vault /vault
docker compose -f deploy/compose.yaml exec huhu /opt/huhu/bin/huhu access create --vault /vault --purpose web --name browser
```

默认将端口发布到宿主 `127.0.0.1:8080`。经代理时，用容器内的 `host configure --vault /vault --public-origin https://workbench.example.org` 指定外部地址。若直接发布到宿主 LAN IP，将 `HUHU_BIND_IP` 设为该 IP，同时把公开根地址设为 `http://<宿主LAN-IP>:8080`，以便匹配容器外的 Host。执行 `docker compose -f deploy/compose.yaml stop` 有序关闭。 [Compose 服务配置](https://docs.docker.com/reference/compose-file/services/)

### HTTPS、文件与邮箱授权

为域名准备可信证书，把发行包内 `deploy/nginx.conf` 的域名与证书路径替换为实际值，安装到 Nginx 的 http 配置中。先用 `nginx -t` 校验，再重载。Engine 配置同一公开根地址，例如 `"$huhu" host configure --vault "$vault" --public-origin https://workbench.example.org`。示例在域名根路径转发整个工作台，保留原 Host、WebSocket upgrade 与应用的 `Cache-Control`，关闭代理缓存及流式上传/下载缓冲。当前示例上传限额 1 GiB，读写超时 1 小时。OAuth 回调与预览使用的短期地址无需写入代理访问日志。 [Nginx WebSocket 配置说明](https://nginx.org/en/docs/http/websocket.html)

Google 或 Microsoft 的授权应用须精确登记 `https://workbench.example.org/mail/oauth/callback`。在服务进程环境中配置对应的 `HUHU_MAIL_GOOGLE_WEB_CLIENT_ID`、`HUHU_MAIL_GOOGLE_WEB_CLIENT_SECRET`、`HUHU_MAIL_MICROSOFT_WEB_CLIENT_ID`、`HUHU_MAIL_MICROSOFT_WEB_CLIENT_SECRET`。systemd 示例可通过属主可读的 `~/.config/huhu/server.env` 提供。重启服务后，从该 HTTPS 地址登录，再打开「邮件 → 添加邮箱」。普通 HTTP LAN 仍可配置 IMAP 密码。

### 备份、恢复与更新

1. 通过 systemd、Compose 或前台 SIGTERM 停止 Engine，等同用户 `huhu engine status --vault "$vault"` 报告已停止。按宿主方式保存整个 Vault（含隐藏的 `.huhu`、访问 Key 哈希及绑定到本机的 Host 配置）、状态目录和部署配置。完整 Vault 包含模块凭据密文及快照（`.huhu/module-credential-values/`）、密钥（`.huhu/module-credential-keys/`）和 SSH 凭据（`.huhu/ssh/credentials/`）。拿到完整副本的人可能使用其中的凭据。请限制同步范围和备份读取权限。停机文件备份能保存本机自动化数据库。工作台的 Vault 数据包和 Git 同步排除这份本机执行状态。
2. 还原同一物理目录并保留属主、权限及私有状态，先重开一个有凭据的 Mail 或 SSH 条目。新物理目录拥有新的本机绑定，首次启动显式给出 `--listen` 和所需的 `--public-origin`，重新登录并核对模块凭据。完整复制 Vault 后，即使更换设备状态目录也可继续使用模块凭据。缺少对应密钥时须重新配置凭据。Safe 仍用原主密码解锁。
3. 更新时，下载新版本和它自己的校验清单，核对 SHA-256、解压到新的版本目录。停机后更新 `~/.local/opt/huhu` 的符号链接，再启动同一 Vault、私有状态和 URL。容器部署在新发行目录重建镜像，并挂载相同两个宿主目录。
4. 通过 `host status` 检查请求配置及实际地址，从该地址访问 `/healthz` 和 `/readyz`。`port-in-use` 表示端口被占用，`vault-mismatch` 需要重新确认绑定；`settings-unavailable` 应检查本机运行目录的属主和写权限。只读 Vault 或缺 Web 资源无法启动公开 Host。重启会结束旧浏览器会话，已保留的网页访问密钥可再次登录。
