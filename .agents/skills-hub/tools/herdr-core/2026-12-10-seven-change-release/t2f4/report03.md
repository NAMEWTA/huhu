# UX12 检查及 #21 Compose 修复

t2f4 / task03.md 完成候选交付。基线 3824e9603，提交 f64401aeda30bd09f9d643c2ae4677762dfa6641，仅改 apps/server/deploy/Dockerfile。

## 详情诊断

千条夹具源于 tests/perf/scale-vault.ts 的 seedTaskScrollVault，用仅含 title/type 的任务模板克隆。TaskEditor 同次打开挂载最早可做时间与截止日期各一个。按 DateFields.tsx 的组件函数各执行一次计，两个 today 调用、零次有效日期解析、零次 resolveWallTime；宿主与工作台时区可能不同。非空 instant 路径确实重复解析同一壁钟两次（四次 toZoned），但本次千条夹具不经过该分支。@internationalized/date 内已有本地时区和分时区 formatter 缓存。React Aria 分段本身是已记录的成本，旧 3047d0ae 的 input-to-feedback.txt 给出 DateSegment inclusive 4.2；该栈早于分隔符优化，不能据此认定当前剩余成本来自今日日期换算。已按 Modern Web Guidance 核对命名时区与 DST。未增加日期缓存或改动采样器。

## Compose 候选

原始 deploy-compose.log 记录镜像构建成功、首次 host init-credentials 退出 127。Lead 的 compose-node-linker.log 对原镜像验证 libatomic.so.1 => not found 及 /opt/huhu/bin/node 的动态加载错误。另从实际发行包 bin/node 的 ELF 动态段确认 NEEDED libatomic.so.1，并以 dpkg-query 核对文件所属软件包 libatomic1。对应日志位于主检出 temp/dev/2026-12-10-seven-release/。

随包 Dockerfile 显式安装 libatomic1，复制发行物并切换到镜像服务用户后，在构建阶段执行 /opt/huhu/bin/huhu --version。该步骤能在进入凭据初始化前发现同类运行库缺失。

## 验证

git diff --cached --check 通过，提交后工作树干净。本轮未运行 Docker、systemd、E2E 或构建。既有 systemd 记录为 1 passed；Compose 修复仍待 Lead 用含此 Dockerfile 的新发行包执行 HUHU_SERVER_DEPLOYMENT=1 pnpm e2e tests/e2e/workflows/linux-server-deployment.spec.ts -g 'Compose 服务包'。旧 tar.gz 内仍是旧 Dockerfile。
