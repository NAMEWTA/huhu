# Windows：三条原生旅程首败定位（#447，非整票验收）

2026-12-25，重跑 #446 已失败的三个**原**用例，无产品、测试或超时修改。避免将测试声明行猜成具体失败断言。此后若换测试或产品 SHA，必须用新的全部原生套件验证。

- 原产品：`523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c`。专用 CI：[`8f0d2ac2fe938cea1b77e946d29b7b3ac6c49b39`](https://github.com/NAMEWTA/huhu/commit/8f0d2ac2fe938cea1b77e946d29b7b3ac6c49b39)，唯一父为上述原产品，差异仅三份 CI 文件。
- [普通 CI #447](https://github.com/NAMEWTA/huhu/actions/runs/51702913488)，[Windows 2022 job](https://github.com/NAMEWTA/huhu/actions/runs/51702913488/job/159828367455)，attempt 1，结论 **failure**。只有此 job 实跑，另外四项按精确 ref 条件跳过；冻结安装、生产 build 和 Chromium 均通过，两项测试进程各自 exit 1。未运行完整 Mail/session、Linux、macOS、发版或真机终验。
- [官方 artifact 17815094410](https://github.com/NAMEWTA/huhu/actions/runs/51702913488/artifacts/17815094410) 原 ZIP 22,605 bytes，SHA-256 `2f0e3196846bbe69eaff838bf2886671c99402c9953dd70db9d5d8edea9629c4`；验证15个成员CRC。下列两份官方脱敏逐例 JSON 依原字节入库，完整归档不重复提交。行号源自原生 Playwright 结构化错误或同一规格的栈帧；不收集绝对路径、原始异常、trace 或应用内容。

| 原测试和覆盖 | 实际失败位置 | 耗时与边界 |
| --- | --- | --- |
| [Mail，声明1805](https://github.com/NAMEWTA/huhu/blob/523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c/tests/e2e/workflows/mail.spec.ts#L1805) | [1867](https://github.com/NAMEWTA/huhu/blob/523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c/tests/e2e/workflows/mail.spec.ts#L1867)：请求已开始后期望“附件上传已取消。” | 19,527 ms；[原报告](native-mail-attachment-red-cases.json)，0/1 通过、1失败、0跳，原整份另23项本次未选 |
| [C06，声明224](https://github.com/NAMEWTA/huhu/blob/523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c/tests/e2e/knowledge/session-flush.spec.ts#L224) | [237](https://github.com/NAMEWTA/huhu/blob/523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c/tests/e2e/knowledge/session-flush.spec.ts#L237)：仅切换一次 Gateway 就预期 Notes DOM 不存在 | 9,994 ms；IME、磁盘写入、恢复体尚未执行 |
| [C06，声明293](https://github.com/NAMEWTA/huhu/blob/523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c/tests/e2e/knowledge/session-flush.spec.ts#L293) | [322](https://github.com/NAMEWTA/huhu/blob/523fa320b963da51cc24b3e5ce7dcf6f1d7fea2c/tests/e2e/knowledge/session-flush.spec.ts#L322)：同一提前卸载预期 | 9,701 ms；[两例原报告](native-parked-ime-red-cases.json)，0/2 通过、2失败、0跳，原整份另33项本次未选 |

两个原报告均 `coverage.verified:true`。诊断确认首败位置，不证明后段没有缺陷，更不代表已经修复。#446 仅在原 SHA 的范围可复用：原定向 2/2、Mail Vitest 24 文件181/181、native Mail 23/24、native session 33/35。

## 恢复顺序
1. 新 QA 修复叶从 `dddf248c6b0f49e29af0f9d894647ee6f8485486` 接续，该提交与原产品的差异限于五份开发文档。两个受影响测试文件与原产品完全相同。不得改写旧主线交接或将用户工作区文件带入。
2. Mail 保留 390px/9 MiB 原上传和哈希，并区分“未发出、真取消”与“已发出、提交状态不明”；后者须在同一草稿核对未提交和已提交/丢响应两个真实结果，不得假装一定未上传。Notes 保留单次切换后驻留真实行为；用四个真实不同模块实际将 Notes 淘汰后，再走原 IME、条件保存与磁盘冲突保护断言。
3. 变更后重新绑定准确产品 SHA，完整两原见证、Mail 24/24、Mail 单测、session 35/35。若到达更深处又失败，记录新精确断言分开排错；不能降低断言、吞错或以诊断代替全天候稳定性、原性能、A24 或两次正式主线推送。
