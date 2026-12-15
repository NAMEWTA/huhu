# 七项遗留验证 · Windows 结算

[验收要求](spec.md) · [同批冻结与制品](../process_2026-12-13-program-system-alignment/evidences/04-acceptance.md)

1. [Web 1280](evidences/01-web.md) 保留旧失败、重现和修复过程。Windows 7ea92b923 的独立 Chromium 明暗 22 组共 440 次，最高含边界慢帧 0.227%，无非 GC 长任务。H5 390 单列 320 次，最高 0.279%。100 ms 逆向、减少动效和五秒后退场分别采样。60 Hz 结论限于本机隔离桌面。
2. [同窗分析和 SSH](evidences/02-traces.md) 按相同动作复核布局与样式成本，保留首轮 AppImage 超时与同版重试差异。受控顺序能重现创建先返回、旧空列表随后覆盖的问题，修正刷新后恢复同一 ID 与代次。未证实旧包当时的唯一原因。Windows 成品的凭据持久化受系统限制，改走本次密码的补验通过。Linux 包留给 CI/CD。
3. [首轮和复验](evidences/03-acceptance.md) 记录早期首扫、Wiki、原生窗口、Pi、大库、历史与专项去向。现行 1,438 条 E2E 逐名核对。原生、隔离凭据副本、P7 分批取证分开。全部异常与条件跳过保留 [逐项去向](../process_2026-12-13-program-system-alignment/source/windows-e2e.tsv)。

无法执行项按[本批范围](../process_2026-12-13-program-system-alignment/validation.md#本批测试范围)列为条件缺口。旧版 Linux 现场只用于追因。
