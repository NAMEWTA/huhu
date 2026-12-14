# task11 · A09 改前公开 Web/H5 对照

t2f4 交回 t2dd。独立提交 `24a47e0b116b9659cd2fa3b56d8d8bd54dc74076`，分支 `batch/seven-a09-historical-web`，基于 a9143f27f。仅修改 tests/visual/a09-matrix.spec.ts。

## 历史入口和制品

旧提交 f6c41e2213d5184ffde6c3c3710c52e98e49eabc 的 apps/engine/src/boot.ts:797–802 创建 WebShareService 并注册 web.share.* 和 web.invitations.*。同一树中虽有 registerPublicHostCapabilities，createEnginePublicHost 在测试中实例化，实际桌面 Engine 启动用 WebShare。重建的桌面 Engine chunk 也能找到对应注册。旧夹具实跑的 host.configure 返回 CAPABILITY_NOT_FOUND，与此相符。[旧 Web 失败日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/a09-old-web.log)

原服务的 packages/kernel/src/server/web-share.ts:111 和 web-session-http.ts:34 定义邀请与登录：生成 #invite，通过 Bearer 邀请创建会话，成功响应 204，GET /api/v1/bootstrap 只返回 generation、sessionId、vaultId。同版 apps/web/src/web-host.ts:5 只自动读取 #key；手工提交登录表单虽能发送 Bearer，但其 browserEndpoint 按 packages/contracts/src/public-host.ts:100 的严格八字段 schema 校验，另需 vaultInstance、hostVersion、webVersion、capabilities、draftScopeId。apps/web/src/main.tsx 在解析失败时继续呈现登录页。这个协议缺口解释了为什么无法取得这版真实 Web 设置页截图。

独立 Web 重建的提交与来源目录均核过。页入口 SHA-256 为 7400246a24bf1341e64ed4ec33086d55d1fe58b23458330fd8f37c7356b2083d；index-gD77zhDV.js 为 0f089446c1c0b3c9dc3b660eb3cc7e9076cfde04fb6d75725f753534ade93b65；index-BLb3qHT4.css 为 a0c7e06e04345451c7f49381a5db7a5eb69f66ef85835a8fe7f47b457ba5af50。入口名与 12 月 10 日同提交的原构建日志一致。两个阶段实际运行时仍逐字节核对服务返回的 HTML、JS 和 CSS。[重建日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/a09-old-web-build.log) · [原构建日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/desktop-f6c41e22-before-ux.log)

## 配对与缺口

| 宿主 | 可配对页面 | 候选独有证据 |
|---|---|---|
| Electron | 设置·外观 288 格；已核对现存旧制品 JSON 有 288 项 | 沿用原矩阵 |
| 独立 Web | 登录页 820、1280 宽 × 系统浅深 × 正常/减动，共 8 格 | 设置·外观 288 格 |
| H5 | 登录页 320、390 宽 × 系统浅深 × 正常/减动，共 8 格 | 设置·外观 288 格 |

新夹具在指定历史提交上通过桌面启动本地 WebShare，创建该服务自己的邀请，检查其 origin，加载原链接片段，截图登录页并读回视口、指针、字号、密度和系统明暗/动效。随后用该邀请提交真实登录表单，要求会话为 204、引导为 200、字段集合恰为三项、界面显示原始错误提示且没有设置页。记录只写字段名和状态码；运行结束停止分享。此处状态码是待实跑断言。每端历史结果 JSON 显式记录 settingsGap、loginCells 及空的设置 cells。

候选继续走 host.configure、access.keys.create、公开 Host 和真实浏览器会话。读取同端历史缺口记录后逐像素比较登录页，并在 .visual/seven-a09-f6/a09/unpaired-settings/<候选 SHA>/<宿主>/ 保存 288 张独立候选设置截图。报告包含有效值与未配对标记；这些图片不计入通过的旧版设置对照。有意登录页变化仍会产生 Playwright 差异供审阅。

## Lead 实跑

在已有依赖及本测试提交的验收检出，沿用基线名 seven-a09-f6 和统一时段/显示环境。以下命令串行执行：

```bash
old_sha=f6c41e2213d5184ffde6c3c3710c52e98e49eabc
old_app=/home/wta/projects/huhu/.agents/dev/worktree/seven-visual-matrix/apps/desktop
release_dir=/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release
for surface in web h5; do
  VISUAL_A09_HOST="$surface" VISUAL_BUILD_SHA="$old_sha" VISUAL_DESKTOP_APP="$old_app" VISUAL_BUILD_LOG="$release_dir/a09-old-web-build.log" pnpm visual:baseline seven-a09-f6 --a09 || exit 1
done
```

旧端两份证据完成后，用对应冻结构建的 VISUAL_DESKTOP_APP、VISUAL_BUILD_SHA 与 VISUAL_BUILD_LOG 运行 pnpm visual:compare seven-a09-f6 --a09。可配对的总数为 288 + 8 + 8；另有 576 个候选设置格。

本轮通过 TypeScript 转译语法检查和 git diff --cached --check。已查旧源码、绑定路径、生成文件与制品摘要，未运行单测、构建或 Playwright；实际历史邀请交互、旧登录页和候选对照待 Lead 验证。
