# 10　从主机选择到连接确认

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J11 · C03、C04、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

能辨认目标主机、连接前确认对象，完成后进入相应的会话和文件视图。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责远程模块的列表、信息、表单、首次确认与分栏。不改变信任、认证、凭据和文件传输规则。取证限于隔离测试端。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[plugins/ssh/src/ui](../../../../../../../../plugins/ssh/src/ui)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [ssh](../prototype/index.html#ssh)、[ssh-create](../prototype/index.html#ssh-create)、[ssh-trust](../prototype/index.html#ssh-trust)、[ssh-transfer](../prototype/index.html#ssh-transfer)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[ssh.js](../prototype/js/plugins/ssh.js)、[workspaces.css](../prototype/css/workspaces.css)，定位到 `pages.ssh`、`editHost`、`actions.connect`、`sshSettings` 与 `.facts`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 按[会话](../prototype/index.html#ssh-session)复现连接后进入概况的路径。依次切终端、文件子目录、并排、监控、设置、另一主机和其他模块，从「已连接」返回。核实原会话 ID、未发送输入、输出、SFTP 目录与传输来源，建连数不增加。再验同机多连接、拒绝信任、改目标、断线与显式断开，其他会话不受误操作。
- [ ] 按[M04、M05](../motion.md)复核已确认的交互。从窄栏进入连接页，在锚点菜单和主机确认框间逐层返回。核对长地址、指纹、焦点、原主机与连接结果，关闭过程不能触发连接。
- [ ] 选主机后核对地址、用户、端口和指纹未被遮盖。首次确认先拒绝，返回无已连接假象。重新打开后连接受控端。
- [ ] 验证会话、文件和传输页可达。编辑草稿取消后原值保留。失败、指纹变化或配置不全时保持原错误、取消和重试。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [ssh-workspaces](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts)、[t3-ui-05-workspaces](../../../../../../../../tests/e2e/workflows/t3-ui-05-workspaces.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
