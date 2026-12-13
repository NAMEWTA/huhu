# Wave 7 规格与工程规范独立复审

上次 t2n3 审查的旧候选为 758a21e44，见同主题 t2n3/report01.md。逐一复核 P1-01 至 P1-04、P2-01 和 P2-02，并独立评估上述修订是否引入新问题。用户豁免第二台实体电脑，保留同机独立客户端及限制。按 Goal 第三段逐项核对全量基准后的影响重验与最终 SHA。

外部 Lead 在本机 Herdr Core 收取 t2ph 的回执。共享根 /home/wta/projects/huhu-qa7/.agents/system/herdr-core/2026-12-12-seven-independent-review。工作目录 /home/wta/projects/huhu-qa7。派发单 /home/wta/projects/huhu-qa7/.agents/system/herdr-core/2026-12-12-seven-independent-review/t2ph/task01.md。回执 /home/wta/projects/huhu-qa7/.agents/system/herdr-core/2026-12-12-seven-independent-review/t2ph/report01.md 由 CLI 写入，勿执行文件写入命令。请在最终答复写明终端身份、实际范围、原件路径与两个轴的独立结论。禁止派发。

本批 .agents/dev/changes/2026-12-05-program-issues-21-24-25/goal.md 和 program.md 为正式范围。按用户最新指令，当前及派遣全部为 GPT 6.3 Astra，取代较早的模型指定。终审采用 gpt-6.3-astra xhigh 独立只读会话。以 dev-review 的两轴方法核对 origin/main@c38e8c9443a3d79f3da9ec7da5ef9b243beccef8...4dd548fe348335774c415177152b738d995b0886 的提交差异。只读该版本，忽略本次协调文件。证据目录 /home/wta/projects/huhu/temp/dev/2026-12-10-seven-release/frozen-4dd548fe348335774c415177152b738d995b0886，从 review-index.md 和 historical-regressions.tsv 追到实际原件。过程文档中的开发期状态用最终候选重新核对。直接阅读代码及已有的合成场景证据。不要运行测试或新探测。按实标记抽查范围和缺口。

# 七项变更冻结候选独立终审

由独立 GPT 6.3 Astra（`gpt-6.3-astra`，xhigh）复核。Lead 在派发时提供完整候选 SHA、证据目录、复核的远端基线及自己的 HC 地址。只读候选源码、文档、Git 历史、原始日志、截图和 trace。仅回执可写，禁止派发、跑构建/测试、修改候选、远程写入或发布。

1. 首先以 git rev-parse HEAD、构建元数据、Linux 安装包和服务包摘要、原始日志核对证据对应的源码。列出同一源码或由不同提交提供的结果，辨别收集、跳过、历史记录、测试替身和真实入口。
2. 逐份读取 program.md 列出的七项规格、签收、验收票及各成员根目录下的 evidences。对照 origin/main 到冻结提交的实际产品代码、门控和真实调用者，指出尚未闭合的用户行为或回归，给出文件行号、复现条件和原件，不用票据数量推导通过。
3. 按 program.md 原清单检查 11 条组合旅程。对 1–9 列出原始日志与实际结果，本次独立审查构成第 10 条。第 11 条列出发布前能核实的条件及仍需发布后回读的项目。核对 Linux 实包及部署、发布前可验证的构建来源、UX 真实动效与三端矩阵，以及 UI09 AC1–AC6。用户 12 月 12 日另行豁免 A01 第二台实体电脑，须保留同机独立 LAN 证据和限制。G05 豁免手机真机，Android、iPhone 分列。使用 G01–03 已签决定及 12 月 10 日普通变量定案。若可复验窗口、慢帧、长任务或资产矩阵不全，请指明样本、条件与缺失项。
4. 工程规范轴核实现有接口和架构、公共组件、唯一数据源、权限边界、重启和并发、可达性、旧代码和依赖退出、证据/实现对应。全套 CI、三平台资产和关单属未来发布操作，检查本地前提与发布路径是否可用。不要把尚未发生的远端结果写为通过。
5. 回执含审查模型与档位、SHA 与基线、实际检查范围、规格与工程规范两轴结论、七项各自结论、逐项 P0/P1 或其他发现、对应证据与可执行放行意见。若复审，逐条核实上一轮问题，报告最终 SHA。
