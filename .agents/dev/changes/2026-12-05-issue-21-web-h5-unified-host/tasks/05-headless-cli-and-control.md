# 05 前台运行 Engine，通过本机管理 Host 和 Key

**交付**　部署者用前台 CLI 托管一份 Engine，用同用户本机控制口设 Host/创建或撤销 Key。普通远程脚本通过 Tool Key 调用获准接口并查回执。[规格](../spec.md#cli) · [D12](../decisions.md#d12)

## 直接依赖

- [04 公开 Host](04-public-host-routing.md) 的唯一配置服务、required/optional 启动语义和公开工具端点。Key 管理委托给其使用的 03 真源。

## 改动边界

- 从 `apps/engine/src/main.ts` 提取同一 `runEngine()`。拟新增 `huhu serve --vault <path> [--listen <bind>:<port>] [--public-origin <origin>] [--state-dir <dir>]` 调用 resident/required，参数覆盖经唯一配置服务落盘。主 PID 就是服务，SIGINT/SIGTERM 使用原关闭流程，配置/权限/资源错误非零退出。复用物理写者锁。服务模式使用显式宿主输入，凭据不可用时 fail-closed。
- `apps/engine/src/local-control.ts` 的 Unix socket 沿用 cliToken/物理实例校验，新增 `GET /host`、`POST /host/configure`、`GET /access/keys`、`POST /access/keys`、`DELETE /access/keys/<keyId>`。只收每个动作的有效输入。CLI `host status|configure`、`access create|list|revoke` 经 `findOrStart` 使用现有 writer 或取得 temporary writer。管理进程不得直接改两个 JSON 文件。Web Key 创建时返回一次明文及 `#key=` 链接，Tool Key 返回 Bearer 使用信息。列表、status 与启动日志只给非秘密元数据。
- `apps/cli/src/main.ts` 的 `call`、`operation`、`capabilities list`、`ssh upload/download/cancel-upload` 及所有使用 `explicitEngine()` 的路径一起切换。公开 HTTP(S) origin 必须显式给出，拒绝用户名密码、非根路径、query 和 fragment。只接受 `HUHU_ACCESS_KEY`、`redirect:"error"`。明确原回环隧道才使用受保护的 `HUHU_CLI_TOKEN`，公开凭据被拒绝时不会再尝试本机凭据。无 `--engine` 的本机调用保有旧有边界。Windows 用户通过桌面设置管理。
- 05 拥有 CLI parser、runner 和 control 动作。06 在此基础上实现并登记离线 `host init-credentials`、运行包内资源定位和实际 server 凭据提供者，不给用户留下占位命令。本票的前台生命周期可用受控宿主依赖验连接和退出。06/10 用实际服务凭据和发行包验证干净 Linux 上的启动成功路径。

## 验收与验证

- 在已运行的 fixture Engine 上查看状态、改配置、创建两种 Key、列出再撤销。并发管理与桌面 attach 只命中原写者。复制/损坏绑定、管理令牌不匹配或向公开端口请求 control 时拒绝。未建 Key 时只有公开应用壳，首 Key 可从本机创建。（A02/A04/A05/A07、B01/B08/B09）
- 受控公开 origin 对获准调用返回结果与回执。缺 Key/错误用途/未开放能力失败。重定向至另一个受控 origin 时第二端收不到 Bearer。原回环隧道仍可用，公开请求从不读取本机端点中的 cliToken。验证六处现有 `--engine` 消费者及帮助。（C06）
- 实施者每次只跑一份定向单测，如 `pnpm exec vitest run apps/cli/test/engine-lifecycle.test.ts`。远程 CLI 添加对应定向测试。交 Lead 执行拟新增 `tests/e2e/workflows/headless-control.spec.ts`「同一 writer 和两种 Key」「远程 CLI 的回执与重定向」。本票的 CLI/后端工作不依赖 UI 原型。
