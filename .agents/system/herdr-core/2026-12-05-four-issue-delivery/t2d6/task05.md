# #25 07 真实桌面、Web、外部调用与回调回归

06 的界面、安装摘要和真实目录/ZIP 测试已固定于 3cf8a859da33a79b6427744e7d7f523d4e1e191c。Lead 核了 6、11、29 项共 46 项定向结果。03 a9217546、04 24125ae9、05 原型 99e66069。按 tasks/07-fixtures-and-e2e-regression.md及 P36–P42 交付本票全套测试和替换：按用例声明所需 K2 偏好，替换所有受默认关闭影响及旧格式夹具。原型按固定指纹。三个历史旧格式样本仅用于证明不读与数据保全。

你是本票所需 E2E specs、插件偏好夹具，以及 shell.spec.ts、workflows/web-share.spec.ts 和 workflows/automation-center.spec.ts 此阶段唯一写者。完成后逐个交接后两文件给 #21 10 / #24 09。#24 worker 写独立的 automation-tasks-chain.spec.ts，勿覆盖；#21 文件处理另写 web-file-transfer.spec.ts。需要稳定的 Web 访问夹具时以新会话和真实创建 Key 为准。Host 管理和鉴权正常接口是 host.configure、access.keys.create({name,purpose:"web"})、publicHost 的 /api/v1/session，正式 boot 接线归 Lead，不在测试伪造能力结果。真实 CLI、SDK、作用域退出和到期投递使用实际收条/计数，按任务对每个退出、重启、并发或只读用例准备准确先决条件。保留已验收的原场景。按 unit-one 逐个运行受影响单测，只写 E2E，不跑类型、构建、E2E 或截图，不提交、不再派发。report05.md 列全文件/用例/归属、可逐项执行的命令和待 Lead 验收项。
