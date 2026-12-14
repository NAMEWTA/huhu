# task09 · A09 旧构建与候选对照

t2f4 交回 t2dd。分支 `batch/seven-a09-build-comparison` 从 `5e487a6b9c59c662c7c1541fd05296336ebe5fb7` 建立，提交 `e702620c51dc051f83f427056f656db88cb2f238`。前一候选 dc89e4db1 仍在 batch/seven-module-interruption。实施交付，矩阵实跑待 Lead。

## 差额与交付

历史 visual.spec.ts 在 1440×900 的 Electron 渲染器上直接写主题与明暗属性，widths.spec.ts 在 Claude 浅色下另外用 CDP 改宽，单列 1440 的 compact、减动计算样式。现存 .visual 中有 8 个 shots 目录和 4 个 snap-widths 目录；seven-f6c41e22 的 4 张图只含设置外观和命令面板、Apple 浅深。原命令依旧默认跑原套件。新重矩阵通过 --a09 显式进入，只运行 tests/visual/a09-matrix.spec.ts。

所有格使用同一真实设置·外观页，通过隔离 Vault 的 settings.update 保存值并重载，核对选中的主题、实际明暗、字号、行高 token、动效、DPR、指针和 CSS viewport。Electron 用 BrowserWindow.setContentSize 并回读原生内容尺寸。独立 Chromium 从回环公开 Host 登录，宽 Web 用鼠标，H5 开启移动视口及触屏。截图统一在高 800 CSS px、DPR 1 的静态终态采集。现代 Web 指南已执行 responsive-design 的 search/retrieve。十域业务与动态流畅度另有验收。

每端 4 主题 × 2 明暗 × 3 密度 × 12/14/18 三字号 × 系统正常/减动 × 2 宽 = 288 格。Electron 与 Web 各跑 820/1280，H5 跑 320/390。每个构建 864 格，两版总计 1728 次终态截图。按历史同类 121–131 KiB/图粗估，每版百 MiB 量级，差异附件另计。没有运行耗时估计。

## 旧制品归属

已读 [旧桌面 build-info](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/desktop-before-ux/out/build-info.json) 与[同轮构建日志](../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/desktop-f6c41e22-before-ux.log)。桌面构建时刻 2026-12-10T10:11:10.065Z，提交 f6c41e2213d5184ffde6c3c3710c52e98e49eabc。独立网页由当次 @huhu/web 的 Vite 构建写入 apps/web/dist，其主 JS/CSS 为 index-gD77zhDV.js 和 index-BLb3qHT4.css。旧开发版 Engine 从桌面根的 ../web/dist 提供页面。保存的 desktop-before-ux/out/web 主入口为 index-BXAI1BRB.js、index-DQTVJXUr.css，当前主检出的 apps/web/dist 核对时也已是另一组。未在本批已核对的保留目录定位到匹配的旧独立 Web 目录。可直接使用留存的 Electron；旧 Web/H5 应取匹配归档或从同一 Git 提交重建，并记录重建身份。

矩阵要求显式的制品 SHA 并核对真实 appPath 和 build-info。Web/H5 还核对同次构建日志中版本与提交、Web JS/CSS 入口名，并逐字节哈希核对公开 Host 返回的首页和这些入口与指定构建的 ../web/dist。基线写入单一旧提交身份；compare 拒绝相同提交，缺少快照时禁止自动生成。

## Lead 可执行命令

以下命令在已整合本测试、依赖就绪的同一验收检出下运行。两个阶段用相同基线名与相同测试代码。--a09 只启动所指定的已构建应用，绕过默认的本地重构建。先用留存的 Electron 可独立取得 288 格：

```bash
release_dir=/home/wta/projects/huhu/temp/dev/2026-12-10-seven-release
old_sha=f6c41e2213d5184ffde6c3c3710c52e98e49eabc
VISUAL_A09_HOST=electron VISUAL_BUILD_SHA="$old_sha" VISUAL_DESKTOP_APP="$release_dir/desktop-before-ux" pnpm visual:baseline seven-a09-f6 --a09
```

若没有匹配的 Web 归档，下列命令在 Lead 分配的构建时段从 Git 对象取出旧源码，用该版锁文件重建同一套桌面和 Web。目录由 mktemp 新建，避免覆盖已有制品。留存旧源码构建日志便于证据回读：

```bash
set -o pipefail
old_src=$(mktemp -d "$release_dir/a09-f6-source.XXXXXX")
git archive "$old_sha" | tar -x -C "$old_src" &&
(cd "$old_src" && pnpm install --frozen-lockfile && GITHUB_SHA="$old_sha" pnpm --filter @huhu/desktop run build) 2>&1 | tee "$old_src/a09-build.log"
```

上一步成功后，分别采集旧网页，沿用先前的 Electron 基线。若三端均取自同一批完整旧制品，也可省略 VISUAL_A09_HOST 一次串行采全：

```bash
for surface in web h5; do
  VISUAL_A09_HOST="$surface" VISUAL_BUILD_SHA="$old_sha" VISUAL_DESKTOP_APP="$old_src/apps/desktop" VISUAL_BUILD_LOG="$old_src/a09-build.log" pnpm visual:baseline seven-a09-f6 --a09 || break
done
```

候选使用冻结候选源码、对应完整构建日志和配套的 apps/web/dist。以下按当前验收检出 HEAD 构建，并在成功后执行比较：

```bash
set -o pipefail
candidate_sha=$(git rev-parse HEAD)
GITHUB_SHA="$candidate_sha" pnpm --filter @huhu/desktop run build 2>&1 | tee "$release_dir/a09-$candidate_sha-build.log" &&
VISUAL_BUILD_SHA="$candidate_sha" VISUAL_DESKTOP_APP="$PWD/apps/desktop" VISUAL_BUILD_LOG="$release_dir/a09-$candidate_sha-build.log" pnpm visual:compare seven-a09-f6 --a09
```

旧图位于 .visual/seven-a09-f6/shots/a09-*.png，各端完整运行的有效值 JSON 位于同一基线下的 a09/。像素差异按 host、宽、主题、明暗、密度、字号与动效命名；compare 使用 Playwright 的 expected/actual/diff，有差异返回失败。Lead 按 G04 对照已签原型分类有意变化与回归，保留旧图和差异附件。

## 验证记录

已核对入口 JS 语法、两个 TypeScript 文件的转译语法、git diff --cached --check。未运行类型检查、单测、构建或截图；未将历史四张图计入本矩阵，也未据此声明视觉通过。
