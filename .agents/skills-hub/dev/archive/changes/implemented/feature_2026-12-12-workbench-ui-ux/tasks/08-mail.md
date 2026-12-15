# 08　从会话读信并回到草稿

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J09 · B10、B11、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

读未读邮件、搜索、回复、保存草稿并在测试邮箱核对投递状态。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 负责邮箱侧栏、会话、时间线、账号、写信、收发状态和离开保护。只使用隔离测试账户，禁止向真实地址写入。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[plugins/mail/src/ui](../../../../../../../../plugins/mail/src/ui)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [mail](../prototype/index.html#mail)、[mail-read](../prototype/index.html#mail-read)、[mail-compose](../prototype/index.html#mail-compose)、[mail-drafts](../prototype/index.html#mail-drafts)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

对应文件为[mail.js](../prototype/js/plugins/mail.js)、[modules.css](../prototype/css/modules.css)，定位到 `pages.mail`、`composeMail`、`deliver`、`.mail-row` 和 `.bubble`。正式产品功能的完整边界仍依规格验收。

## 验收

- [ ] 按[M04、M05](../motion.md)复核已确认的交互。将最后一封未读邮件读完并标回未读，功能栏圆点和提示数量与邮件列表同步。切换会话、打开更多菜单再返回，不丢草稿和原会话。
- [ ] 读信后检查未读标记与时间线。检索、添加收件人和附件，存草稿后切换文件夹再回到原内容。
- [ ] 取消发送后保留编辑状态。拒绝无效地址。仅向受控本地服务发送，检查投递成功、失败可重试且无重复。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [mail-ux10](../../../../../../../../tests/e2e/workflows/mail-ux10.spec.ts)、[mail](../../../../../../../../tests/e2e/workflows/mail.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
