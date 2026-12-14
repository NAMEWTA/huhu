# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dc
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dc\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dc\report02.md
- 业务验收报告 — 主树 `.agents/skills-hub/dev/changes/2026-12-12-workbench-ui-ux/evidences/10-remote.md`、`17-integration.md`，组合 03 对应 `2026-12-13-program-system-alignment/evidences/03-sessions.md`（由 Lead 维护）
- 执行结果 — done（独立只读分析交回，根因分支及两例仍待实测）

## 成果与运行指针

工作目录 `D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki`，alignment/wiki 基准 `945bd75de706363e1c632b5fc566aa0c82671472`。以下行号均取主树 `D:\Document\code\huhu`，HEAD 与本轮失败目录 head 均为 `eded7bca8303d950646a99d215ba2c0bf277698c`。无代码提交、附件或业务报告改动。仅从源码和指定测试错误判断，未接触个人配置、系统凭据、原始 trace 或请求内容。

### 结论与定位

**最可能是测试在准备数据时强制走了 Windows 系统密钥持久化，而该 Engine 进程无法创建或回读数据键。** 首查原生 keyring 加载及当前进程的存储可用性。另一个能产生完全相同文案的分支是本地凭据宿主未建立。现有日志不足以确定哪一步失败，也不能据此判定系统拒绝权限、原生包缺失或 Windows 不受支持。

- 本轮 `temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/17-integration/win-p7-sessions/run.log:35–51,64–80`，exit 为 1。两例都由 `tests/e2e/workflows/p7-sessions.spec.ts:73–77` 向 127.0.0.1 主机提交 password/replace。第一例停在 85，第二例停在 142 的第一台，均早于 observe、打开模块和 156–165 的连接与指纹确认。没有证据表明远端密码错误或会话恢复失败。两例也都还没得到连接次数断言。
- `tests/e2e/ssh/workbench.ts:15–36` 只带出 code、message 和校验 issues，丢了 details.reason。先让测试仅白名单输出下表的 reason，保留能力名和阶段，未知值记 other。无需完整响应、原生错误文本、路径、密钥 ID、请求头或输入。桌面调用走 `plugins/ssh/src/engine/index.ts:695–720` 的 save，未走 744 行外部意图签封。错误映射见 `plugins/ssh/src/engine/host-configurations.ts:46–77,132–157,198–204,225–246`。

| reason | 解释和下一步 |
| --- | --- |
| protected-storage-unavailable | 宿主已建立。locked、denied、unavailable 同文案。默认适配器 `apps/engine/src/module-credential-host.ts:12–55` 延迟 require、创建 Entry、查重 getSecret、setSecret、回读异常统一报 unavailable。仅从现有错误无法再区分，分阶段观察。 |
| local-protection-unavailable | owner 缺失。查 `apps/engine/src/module-credential-host.ts:61–79` 的绝对路径、真实目录在 Vault 外、已有条目为目录、只读状态、ino 非零和 birthtimeNs 正数、建目录异常。这里只返回 undefined。引擎就绪不能证明宿主可用，`packages/vault/src/identity.ts:18–27` 允许端点绑定回退到路径，凭据绑定没有该回退。 |
| credential-storage-failed | 常规文件 I/O 异常经 `packages/kernel/src/credentials/module-credentials.ts:134–148` 包成 storage-failed，对应 INTERNAL 和另一文案，解释本次错误的可能性低。缺键、密钥长度不对、密文损坏也有不同分支。 |

**判断依据。** `tests/e2e/helpers/launch.ts:85–96,110–119,141–142` 新建临时 Vault，userData 按进程分开。桌面通常由 `apps/desktop/src/main/engine-supervisor.ts:169–195` 通过 utilityProcess 传入该目录，`apps/engine/src/main.ts:104–112,127–130`、`boot.ts:181–183,721–730` 建宿主并传给 SSH。主路径具备独立目录，故优先排查新增密码才需要的系统保护。临时目录本身不能隔离系统钥匙串。

`packages/kernel/src/credentials/module-credentials.ts:69,234–278,394–410` 在新库 replace 时先创建键、封装本地版本、写快照，最后发布 Vault 定义。新主机不带补丁时走 keep，无已配置项就无需创建键。详见 `credentials/versions.ts:96–106,121–169,176–204`，本地 keys 下先写指纹，调用系统保护后立即验证 32 字节和内容，stage 时再次读取并验证密文。700/600 是创建参数，桌面这条路径没有按 POSIX mode 掩码拒绝 Windows 文件的判断。严格 uid 与 mode 见 `apps/engine/src/server-credential-protection.ts:45–54,139–145,266–281`，由无 parentPort 且 HUHU_SERVER_RUNTIME=1 的服务入口选择。不要放宽权限检查或在 Windows 改走服务端提供器。

### 现有 Windows 入口及限制

- `README.md:29–31`、`docs/upstream/ledger.md:178` 列 Windows x64、Credential Manager。Engine 和桌面分别在 package.json:29、:27 固定 @napi-rs/keyring 2.1.2，`pnpm-lock.yaml:2975–2981,11121–11134` 列 win32-x64-msvc 可选包。桌面 `electron.vite.config.ts:32–37` 将模块外置，`electron-builder.yml:8–10` 指定解包。声明与打包规则不能证明本次实际加载。开发版也失败时不优先归因于 ASAR。
- `.github/workflows/ci.yml:17,56–61,95–96,126–131` Windows 2022 跑单测、构建和普通 E2E，只有 Linux 包装 Secret Service。`.github/workflows/release.yml:20,48–49,71–74` 对 win-unpacked/HUHU.exe 跑实包。Windows 用 HUHU_PACKAGED_EXE，别启用 HUHU_PACKAGED_SSH_ACCEPTANCE 或 HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE，后两者进入 Linux x64 AppImage 分支，见 `tests/e2e/packaged/packaged.spec.ts:30–32,40–60`、`helpers/candidate-package.ts:40–49`。
- `apps/engine/test/module-credential-host.test.ts:27–116` 原生探针和重启、ZIP、清除测试未排除 Windows，但 53–57 在首次 create 不可用时会 skip。检查实际执行数。119–158、`plugins/ssh/test/host-auth.engine.test.ts:26–42,140–197` 及 `packages/kernel/test/credentials.test.ts:74–92,354–383,443–456` 使用合成后端，只能证明失败关闭、旧密文保护及临时输入语义。既有 U10 报告 `evidences/10-remote.md:9–17` 的组件和域测试不能证明本轮系统保护可用。
- `tests/e2e/ssh/host-records.spec.ts:172–204` 已用随机口令走具名主机未配置密码、首次信任后输入、连接后仍 unconfigured。239–332 覆盖真实持久化、替换、清除和可携定义无明文。`tests/e2e/workflows/ssh-workspaces.spec.ts:59–91,127–134` 的 Windows 回环仍会保存密码。隔离 agent 限 Linux，见 `plugins/ssh/test/key-auth-fixture.ts:89–91`。四跳 Unix socket 用例 `tests/e2e/ssh/workbench-baseline.spec.ts:8–10`、`invited-journey.spec.ts:7–9` 明确跳过 Windows，不列为 Windows 成功依据。

## 阻碍与接续

### 建议的最小区分与修复

1. **同一测试环境分开跑两条路径。** 新建隔离测试账户或一次性 Windows 测试环境中的新 Vault 和独立 userData，使用 `plugins/ssh/test/fake-server.ts:84–90,113–114,288` 的回环随机端口，每台独立 randomUUID，只记认证方法与计数。A 路仅保存具名主机，authKind=password，省略 credentials 或传空数组，断言 unconfigured、零拨号。B 路在另一新库配置随机密码 replace，成功须 configured 且重读一致，失败须无新增主机和零拨号。A 同样报 local 时先查宿主。A 成功、B 报 protected 时再定位后端。A 通过不能证明 B 通过。
2. **原生分层对照仅供 Lead 在隔离账户执行。** 先对照 TestProtection，再跑真实 Engine 探针，最后跑相同候选的 Electron。若需补探针，仿照上述 Engine 测试，为独立测试命名空间生成一次性随机条目与 32 字节随机值，另测与 `versions.ts:129–130` 相同结构和长度的全随机标识。仅对本轮精确条目测模块加载、构造、初读为空、创建、读回等值、重复创建不覆盖、删除、再读为空。已存在立即放弃，不读列举结果、不覆盖。仅删除本轮确认创建且内容匹配的条目，finally 清零缓冲区。若归属或回收无法确认，标明未清理，保留隔离环境供 Lead 处理。不得枚举或操作个人凭据。Node 正常而 Electron 异常时先比外置绑定解析和进程上下文。两者均在同阶段失败才按证据修依赖、平台选项或测试会话。当前给 Entry 传 Linux 选项，只有 Windows 默认构造对照能复现差异时才改为 Linux 独传。
3. **最小旅程修正限测试。** P7 取消例只需 A 路。双主机例仍建两个持久主机，保留 A 信任并连接、B 仅本次信任及原始全部身份断言，在各自信任后按 host-records:192–199 的密码对话框填写对应一次性值，回读仍未配置。依据 `host-configurations.ts:85–89,234,398–405`、`plugins/ssh/src/engine/manager.ts:320–332,1047–1060,1078–1085`。不得替换成快连或系统 Agent，也不在 replace 失败后自动降级。保留 B 路为独立必须报告的持久化回归。若 owner 缺失，先修绑定或启动条件，A 路也不能绕过。无证据支持修改 Kernel、引入明文存储或在产品环境注入 TestProtection。
4. **回收与留证。** B 路用本轮 hostId 和最新 revision 显式清除或删除，回读状态并核对本轮条目已释放。只关窗删 Vault 不足以证明回收，`module-credentials.ts:375–390,448–473` 允许延迟回收，`versions.ts:237–254` 依指纹匹配删除。公共证据只保留阶段、结果、脱敏关联 ID、摘要和计数。关闭 Playwright 默认失败 trace（`playwright.config.ts:10`），不留认证录屏、原文、终端内容或请求体。

### Lead 验收判据与命令

`2026-12-12-workbench-ui-ux/tasks/10-remote.md:10,21–27` 与 `2026-12-13-program-system-alignment/tasks/03-sessions.md:5–13` 分开判定。U10 取消例按 `p7-sessions.spec.ts:81–128` 核对弹层归焦、原名称、唯一主机、零连接、观察窗内四种写入或连接调用均为零。组合 03 按 135–250 核对两台主机及指纹、连接和 shell ID 不同，原文件会话 ID、SFTP 子目录、未发送草稿和通道数在概况、设置、任务及切机后不变，回焦原窗格。每台只建连一次，断 A 后 A 关闭 1、B 关闭 0 且仍 open，connect/disconnect 为 2/1。保留 ssh-cancel、ssh-round-trip 脱敏结果。窄屏拒绝、重试、同机分栏另见 `tests/e2e/ssh/u10-remote.spec.ts:6–24,39–88,97–107,155–221`，同样依赖持久化。实包 `packaged.spec.ts:222–304` 另核对创建回执、代次 1、指纹、终端和 SFTP 读回、退出释放。Windows 结果单列，不替代旧 AppImage 首次超时复现。

以下均为待执行命令。Lead 依资源门槛在主树冻结候选逐条串行执行，先用无原生凭据对照，涉及系统保护的命令只在隔离的 Windows 测试账户和对应制品下执行。每次重跑换全新输出目录。P7 原版仍会触发 replace，修正夹具前后分列。

```powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
$run = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\10-remote' ([guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run
pnpm.cmd exec vitest run packages/kernel/test/credentials.test.ts -t 'keeps a pre-existing|distinguishes lock|returns the committed receipt' --maxWorkers=1
pnpm.cmd exec vitest run plugins/ssh/test/host-auth.engine.test.ts -t 'a blank password|protected credential failure' --maxWorkers=1
pnpm.cmd e2e tests/e2e/ssh/host-records.spec.ts -g 'A02 SSH 草稿测试' --workers=1 --retries=0 --trace=off --output "$run\once"
pnpm.cmd exec vitest run apps/engine/test/module-credential-host.test.ts --maxWorkers=1 --reporter=verbose
pnpm.cmd e2e tests/e2e/ssh/host-records.spec.ts -g 'SSH 保存版本' --workers=1 --retries=0 --trace=off --output "$run\persist"
$env:HUHU_P7_CAPTURE = '1'
$env:HUHU_P7_DIR = Join-Path $run 'product'
pnpm.cmd e2e tests/e2e/workflows/p7-sessions.spec.ts -g 'P7 U10' --workers=1 --retries=0 --trace=off --output "$run\p7"
pnpm.cmd e2e tests/e2e/ssh/u10-remote.spec.ts --workers=1 --retries=0 --trace=off --output "$run\u10"
$env:HUHU_PACKAGED_SSH_ACCEPTANCE = $env:HUHU_PACKAGED_CREDENTIAL_ACCEPTANCE = '0'
$env:HUHU_PACKAGED_EXE = (Resolve-Path -LiteralPath 'apps\desktop\release\win-unpacked\HUHU.exe').Path
pnpm.cmd e2e:packaged tests/e2e/packaged/packaged.spec.ts -g 'SSH 连接回环主机' --workers=1 --retries=0 --trace=off --output "$run\packaged"
```

### 未运行项和剩余缺口

按本票独占约定，未运行应用、探针、单测、E2E、安装、构建或其他验证。未读个人配置和系统凭据。未确认 details.reason、原生绑定实际加载、系统存储阶段、清理结果及后续 UI 行为。未将跳过项或建议命令记为通过。

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/10-remote.md)。
