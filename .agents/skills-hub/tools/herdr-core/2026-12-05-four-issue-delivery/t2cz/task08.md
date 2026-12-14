# #21 08 从 SSH 的授权工作台能力直接签发下载句柄

接续本目录 report07.md。真实公开的会话和通用传输已实测，但目前 prepareBrowserDownload 只有 SSH apply 的返回对象及测试调用。按 08 的“模块先校验资源、当前调用主体、预期版本…签发”交付实际 SSH 工作台能力，并在一个真实公开 HTTP 调用或当前 Dispatcher 上签发后走 GET。使用 SSH 现有文件会话、工作台能力组织与清单；核对当前用户对 host/fileSession 的访问边界和跨会话语义，签发/领取与实际的 Web session 信号相关。通过受信宿主端口注入对当前 caller+subject 对应的 Web session 的查询与句柄签发（可与 NotesOptions.preview 的现有风格一致）。未经授权的调用者/停用/资源版本有变时拒绝，一次性下行由上一分项消费。避免在业务公开输入接受 caller、Subject、凭据、Host 文件路径或自己提供的授权结果，不重复下载/句柄实现。落实这一正常入口后清掉仅供测试或未再消费的 export/绑定，保留确有调用的现有 SSH 接口。

你独占 plugins/ssh 的实际领域入口、清单、SSH 文件会话及定向用例，含前一轮未提交的同文件。不要改公共 index、boot、Router、WebSessions 或前端；其他三个及四项接线按 program 依次交接。Kernel 导出（TransferHandles、createTransferHttpHandler、AuthorizedDownload/Upload 嵌入的实际类型等）由 Lead 准备；需要接口时用此前确定的类型，及时说明。Remote SSH 在测试只使用仓库回环 SFTP fixture。本轮不新增外部工具能力。确保权限策略随实际 caller 走到现有领域，注明任何仍待统一工作台消费/生产 boot 的位置。上游会话查找由 t2cy 拥有，SHA 确认后 Lead 一起集成。

按 AGENTS，只用 runs/unit-one 串行逐份 Vitest；不跑 E2E、类型检查、构建，不操作 Git、不再派发。主检出，唯一 Lead t2cw。完成后回告本目录 report08.md。
