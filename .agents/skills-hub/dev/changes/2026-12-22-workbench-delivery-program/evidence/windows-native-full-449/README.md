# Windows #449：真实四槽和邮件恢复后的完整复验

**结论：未通过。** 输入为 [bdb38da11](https://github.com/NAMEWTA/huhu/commit/bdb38da116d58b340109bf50f53df9a6d21a0763)；[CI 包装 8c35939be](https://github.com/NAMEWTA/huhu/commit/8c35939be549592324a3f4d4ed8cf3f35058054a) 唯一父即该提交。[实际运行 #449](https://github.com/NAMEWTA/huhu/actions/runs/51704153455) 的 Windows job [159832423050](https://github.com/NAMEWTA/huhu/actions/runs/51704153455/job/159832423050) 失败，其他四个作业跳过。安装、普通构建及下载合成浏览器均过；本次不是三平台成品或最终主线验收。

| 实际入口 | 通过 / 总数 | 首败与严格边界 |
| --- | --- | --- |
| [两个历史原生回归](a04-native-witnesses-cases.json) | 2/2 | 路由切换/重试原用例均过；其余 22 个未在此小阶段选择，另在下一组完整运行。 |
| [完整 Mail E2E](a04-native-mail-full-cases.json) | 23/24 | 9 MiB 用例 @1805 首次在修复后的两种“请求已开始但结果未知”场景中完整通过 (10,780 ms)。另一个既有桌面合成 OAuth 用例 @861 在 886 行未能观测到主进程浏览器回调 (2,479 ms)，后面的取消/端口释放在这次未验到。 |
| [原 24 文件 Mail 单测](a04-mail-project-full-cases.json) | 181/182 | 新增的实际文件选择处于 POST 前的真取消用例通过。唯一失败是 `plugins/mail/test/conversations-engine.test.ts` 的“真实 IMAP 缓存先归并再分页，保持公开联系人和原来源且零 SMTP”（2,552.64 ms）。原脱敏 JSON 没有该单元测试的断言行或原始错误内容，不能猜根因。 |
| [完整 session-flush](a04-native-session-flush-full-cases.json) | 33/35 | 四槽真实卸载与恢复、目标读取在途、真实 CDP 拼音在 DOM 和 ProseMirror 内可见已越过。原生用例 @246→287、@314→371 的首败均为“候选字尚未提交时，已提交正文的保存标签”；耗时 11,455/11,937 ms。原件没有实际标签文字，不能凭源码推测 assert 的实际值。之后条件保存、外部冲突、撤回和唯一写盘未在本次两例中验到。 |

四份收据均 `coverage.verified: true`，0 skip、0 todo。确定两处产品契约需同时保护：A06 要求立即把每次编辑及候选文字交给会话；未提交的拼音不得抢先写盘、掩盖已有冲突、吞外部版本或丢失撤销。不能为绿灯回退同步保护，也不能删除旧断言。桌面 OAuth 测试仅使用合成凭证、合成 shell 探针；源码明确异步传递打开请求。新的测试候选 [90f964658](https://github.com/NAMEWTA/huhu/commit/90f9646580546be46584c86c1213a41994038d20) 等待真正的主进程调用并限定一次，保留授权地址保护、取消与原回调释放；本报告不签该候选的新结果。

**出处与资源。** [GitHub 原件 17816472902](https://github.com/NAMEWTA/huhu/actions/runs/51704153455/artifacts/17816472902)，64,558 B，SHA-256 `b4eac60272dbad1441cdf318f9cdffa1103af8e4e05443b0369a8bb610b7ad4c`；21 个 ZIP 条目的 CRC 已核对。本页四个 JSON 是该 ZIP 原字节，只含用例名、文件、位置、时长、状态等脱敏收据，不含 OAuth 地址和令牌、附件内容、用户文件或日志。三个完整阶段的内存最低值依次 11.13/11.84/11.93 GiB，37/42/62 个资源样本，卷始终符合本批守卫，host OOM 均 0；此处不能据此排除任何软件时序问题。继续按实际失败执行受控修复、完整 Windows 复验及后续跨平台同源验收。
