# 06 在无桌面的 Linux 使用模块凭据并部署运行包

**交付**　部署者从独立运行包或容器启动同一 Engine，不装 Electron/桌面钥匙串。重启后可使用其模块凭据，能按文档更新、恢复、反代和通过本机重建访问 Key。[规格](../spec.md#cli) · [D05](../decisions.md#d05) · [D12](../decisions.md#d12)

## 直接依赖

- [05 前台服务与 control](05-headless-cli-and-control.md) 提供实际 PID、管理协议、CLI 参数/错误和编译后入口。打包使用其上游 02 的独立 Web assets。provider 的读/建/删可先对既有 `LocalCredentialProtection` 独立开发。

## 宿主、发行与文档

- 在拟新增 `apps/engine/src/server-credential-protection.ts` 实现 `LocalCredentialProtection`。显式 `moduleCredentialRoot` 选择服务端私有根或桌面 userData。按 `--state-dir`/`HUHU_STATE_DIR`、XDG 或 `~/.local/state/huhu` 确定 Vault 外绝对路径。根文件默认 `credential-root.key` 或部署方 `HUHU_CREDENTIAL_KEY_FILE`，32 字节、当前属主、普通文件、权限最多 `0600`。显式 `host init-credentials` 排他创建，已有根一律保全。D05 已确认首次须显式初始化。
- HKDF-SHA256 按根、keyId、既有命名空间派生 KEK，AES-256-GCM 包裹模块数据密钥。私有 `module-credentials/protected/<sha256(keyId)>.json` 原子独占发布，认证解密、写失败和并发创建均有明确信号。缺根、错误长度/属主/权限、篡改或错根返回 unavailable。模块只走既有 `read/create/remove`。已存在的密文与根不被重建覆盖。桌面仍用系统钥匙串，Safe 保有主密码模型。
- 将 Node 24+ 的 Engine、CLI、Web dist、插件、原生依赖和第三方说明组成 Linux amd64 发行物，按包内位置自定位，开发用环境覆盖只供开发。Dockerfile/Compose 挂载 Vault、私有状态/secret，systemd 使用同一前台命令、属主和停止语义。发版协同 10 保有现有三平台桌面安装包。arm64 需另有原生库与实测证据。
- 交付可照做的安装/解压或 Compose、显式初始化、首 Web Key 登录、授权工作台启用 MCP 并配置工具授权、用 Tool Key 实际调用、Windows 防火墙与手机 LAN、HTTPS 根路径反代、SIGTERM/重启/更新、状态与排错、备份/恢复。反代保留 Host、支持 WS upgrade、禁缓冲流、上传大小/超时及 no-store。备份 Vault、Key 哈希、Host 配置、模块私有状态与根。换物理目录核验绑定、重新配置并登录，丢根的模块凭据需要重录。失去访问 Key 可在本机重新发放。文档按 D07 列出 HTTPS 精确回调与部署方 Web OAuth 客户端变量，按已确认的部署条件说明不可用原因。[D07](../decisions.md#d07)

## 验收与验证

- 无 Secret Service 的 Linux 通过现有 Mail/SSH 等模块存取凭据，重启重新打开。错根/损坏密文/过宽文件权限/重复初始化均拒绝且原件未被覆盖。Safe 经服务端解锁仍以原主密码工作。（E06）
- Lead 在干净 Linux amd64 分别执行实际运行包、Compose、systemd 文档，从零进入工作台并测试 SIGTERM 后端口/socket/锁释放。重启 Key 保有、旧 cookie 失效。手工还原备份，核对实例绑定及真实可用凭据。缺资源/只读部署不报 ready。记录发行物校验值、主 PID、环境和真实客户端协议。（A02、A05–A07、C05、F06）
- 实施者只跑一份定向单测，如 `pnpm exec vitest run apps/engine/test/module-credential-host.test.ts`，补 server provider 正反场景。E2E 只写，交 Lead 执行拟新增 `tests/e2e/workflows/linux-server-package.spec.ts`「干净服务包首登与重启」。构建、容器、systemd、反代和包检查由 Lead 串行执行。此票无 UI 原型前置。
