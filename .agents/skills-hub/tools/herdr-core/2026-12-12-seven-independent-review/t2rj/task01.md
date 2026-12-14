# Wave 7 规格与工程规范独立复审

上次 t2ph 审查的旧候选为 4dd548fe3，见同主题 t2ph/report01.md。逐一复核 P1-01 至 P1-03 和 P2-01，并独立评估上述修订是否引入新问题。用户豁免第二台实体电脑，保留同机独立客户端及限制。用户 12 月 13 日确认 UX12 四环境十模块接受自动操作加逐项读图，明确未做人工手操。历史布局成本按可比窗口核对，逐项保留上升和缺失，当前版全部性能门槛不变。详见 /home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d/user-acceptance.md。按 Goal 第三段逐项核对全量基准后的影响重验与最终 SHA。

外部 Lead 在本机 Herdr Core 收取 t2rj 的回执。共享根 /home/wta/projects/huhu-qa7/.agents/system/herdr-core/2026-12-12-seven-independent-review。工作目录 /home/wta/projects/huhu-qa7。派发单 /home/wta/projects/huhu-qa7/.agents/system/herdr-core/2026-12-12-seven-independent-review/t2rj/task01.md。回执 /home/wta/projects/huhu-qa7/.agents/system/herdr-core/2026-12-12-seven-independent-review/t2rj/report01.md 由 CLI 写入，勿执行文件写入命令。请在最终答复写明终端身份、实际范围、原件路径与两个轴的独立结论。禁止派发。

本批 .agents/dev/changes/2026-12-05-program-issues-21-24-25/goal.md 和 program.md 为正式范围。按用户最新指令，当前及派遣全部为 GPT 6.3 Astra，取代较早的模型指定。终审采用 gpt-6.3-astra xhigh 独立只读会话。以 dev-review 的两轴方法核对 origin/main@c38e8c9443a3d79f3da9ec7da5ef9b243beccef8...6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d 的提交差异。只读该版本，忽略本次协调文件。证据目录 /home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d，从 review-index.md 和 historical-regressions.tsv 追到实际原件。过程文档中的开发期状态用最终候选重新核对。直接阅读代码及已有的合成场景证据。不要运行测试或新探测。按实标记抽查范围和缺口。

最新用户明确变更交付范围，优先于原 Goal。当前只认证代码开发与文档实现完成度，五单按开发范围关单，归拢到 batch/seven-validated-patch，不合入 main，不发版。复杂验证另立 Change。你只审查开发范围，以 t2ph 已审范围及其后改动为重点。明确区分仍有代码/文档缺陷和留待后续的性能、复杂测试及发行验证。按现有证据独立给出七项和规格、工程双轴结论。不对发布放行。禁止新测试。