# Linux 候选验收 #471、#472、#473、#475

四次运行，分别记录旧实现、未起任务的 CI 定义、B13 的真实输入与 A15 的新实现。#474 是独立主线活动，不属于这组验收。官方 ZIP 的字节数、SHA-256 和 CRC 均经复核。除合成夹具的实际界面图外，仅保留限定的结构化回执；不存日志、凭据或用户资料。

## [#471](https://github.com/NAMEWTA/huhu/actions/runs/51712690477) · failure

A15 原始旧版对照：24/24 行取得真实字形，0/24 实际使用目标自定义等宽，原断言第 252 行失败；SSH 3/3 行通过。无代码登录收到了 8 个已知字体请求，0 个目标 Mono。旧工作树退役期间资源监视停止；这一运行没有测试新产品。

被测产品 `f37df94efadb6704eeeb29db055f42db9f60b3e2`，QA `07a63ddb1bed293db8e593d9a63c3128259ea9c1`。[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51712690477/artifacts/17819662087) · [核验 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-471-475/471.zip) · 34644 B，SHA-256 `c8680641b10033c4453754f9ef24007ffd6218eefeb5a0356ed12bf065bdd491`。

## [#472](https://github.com/NAMEWTA/huhu/actions/runs/51713305465) · failure

GitHub 返回 0 个 job、0 个 artifact。原工作流在 14 行 31 列解析失败，未执行任何产品用例。此行没有也不补造 ZIP。 QA `b96b6f26e78c8aacef1bae83aaeca7a961aa2beb`。

## [#473](https://github.com/NAMEWTA/huhu/actions/runs/51713427666) · failure

B13：日期/时间 24/24、时间弧 4/4，真实构建、Chromium 准备成功。Web 首次手势真实按下后取得 capture、随后丢失，移动后原断言第 495 行失败；此回执尚不能区分工作台或输入驱动原因。原生 01–12 步完成，第 13 步打开 Clock 时超时，清理步骤被中断。仅有 1/6 张要求的截图：目检该晨间图实际显示 07:15（旧 #469 为 7:15）；其他 5 张及完整 DST/输入旅程未通过。

被测产品 `fbb9e8e2c6f2cb20a6793ff31a13a98f1038eeee`，QA `d9ce97de07db02504edd497270f2beab4a1d7fdf`。[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51713427666/artifacts/17820870350) · [核验 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-471-475/473.zip) · 140472 B，SHA-256 `65b290ff78c73012b45115807d2e7a075719e052d6a21ad5b57a5373f94b55be`。

## [#475](https://github.com/NAMEWTA/huhu/actions/runs/51714235919) · success

A15 新产品：17/17 阶段执行通过。主题 71/71、密度 12/12、终端字体 1/1；Web/Linux Electron 的实际渲染字形 24/24 为所需等宽，三个 SSH 尺寸均通过；38/38 宿主材质、原控件旅程及 20/20 即时/稳定配色矩阵通过。无代码登录仍是 8 个已知请求、0 Mono，夹具文件字节未变。此为单独产品 SHA 的 Linux 主机与 Web/Electron 原入口，不替代整合 SHA、Windows/macOS、A24 或发行验收。

被测产品 `5a0b0553174256b9e4ad5cc14651055f167f0091`，QA `369f6562c63ab73e7d49aae0915be6092782880b`。[GitHub 原件](https://github.com/NAMEWTA/huhu/actions/runs/51714235919/artifacts/17820781122) · [核验 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-471-475/475.zip) · 70393 B，SHA-256 `122529445567831f5a8f5ee9b78141766a1e733eabe9706aa40129ba9e7aa785`。
