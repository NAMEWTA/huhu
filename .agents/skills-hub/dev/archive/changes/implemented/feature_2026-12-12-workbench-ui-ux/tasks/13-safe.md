# 13　保险箱多账号与锁定

**P7 已确认，待实施。** 依据[原始要求](../source/request.md)、[行为规格](../spec.md) J14 · C11、E01、E02、[设计细则](../design.md)和[项目约束](../plan.md)。[用户确认记录](../prototype-review.md#用户反馈与决定)覆盖本票。

初设或解锁后管理演示条目、标签与记录，锁定后内容不可见。

## 开工条件和范围

- 直接依赖[01](01-controls.md) 的公共控件、表面、字级和密度定义，供本页实际布局。
- 只负责保险箱 UI。禁止改变凭据读写、加密、锁定、剪贴板保护或权限。取景和日志不得记录真实密钥与输入值。
- 按[整合基线](../decisions.md#d20-跨-change-的体验与功能)核对开工日入口。[plugins/safe/src/ui](../../../../../../../../plugins/safe/src/ui)

## 体验基准

按 [P7 资源版本与确认范围](../prototype-review.md)打开 [safe](../prototype/index.html#safe)、[safe-list](../prototype/index.html#safe-list)、[safe-new](../prototype/index.html#safe-new)、[safe-tags](../prototype/index.html#safe-tags)、[safe-logs](../prototype/index.html#safe-logs)。上述场景共用一个[入口](../prototype/index.html)。移动时按[操作说明](../prototype/README.md)保留完整目录。

首选[多个账号](../prototype/index.html#safe-multi)、[两组录入](../prototype/index.html#safe-batch)、[编辑账号](../prototype/index.html#safe-account-edit)、[搜索命中](../prototype/index.html#safe-search)、[最后一项](../prototype/index.html#safe-last-account)和[触屏详情](../prototype/index.html#phone-safe-detail)。对应 [safe.js](../prototype/js/plugins/safe.js)、[safe.css](../prototype/css/safe.css) 与[初设样式](../prototype/css/workspaces.css)。定位 `renderEntries`、`renderDetail`、`actions.safeEntry`、`actions.svAccountForm`、`lockVault` 与 `.sv-inner`。

## 验收

- [ ] 按[M04](../motion.md)复核已确认的交互。在[多账号](../prototype/index.html#safe-multi)和[手机列表](../prototype/index.html#phone-safe-accounts)连续换项、锁定和返回。先遮蔽旧密码，移动层只含首字。中断后不残留原详情，复制和编辑使用当前账号。
- [ ] 新建条目时追加和移除账号，保留至少一组。已有条目新增账号后选中新账号。只改条目元数据不改变账号内容。
- [ ] 针对第二个账号分别演练保留、替换与清空密码，再核对第一、第三个账号。取消表单保留原值。最后一个账号不能留下空条目。
- [ ] 两个标签取交集，无标签排他。按邮箱、手机或备注找到匹配账号，密码不纳入搜索。删除标签不影响原条目与账号。
- [ ] 桌面嵌套栏与触屏逐层返回均清除旧明文。手动、超时、离开锁定以及弹层取消路径不得留下可见秘密或陈旧编辑权限。

- [ ] 在独立测试库中检查错误口令、两次输入不符、确认提示、键盘提交。完成初设后添加虚构条目，检查字段、标签和检索。
- [ ] 取消编辑，重新锁定并检查列表与详情已收起。解锁后核对保留内容与访问记录。长说明、窄窗和焦点不能泄露遮蔽内容。
- [ ] 同视口、主题、字号和密度与已确认设计逐项对齐。按 J18–J20 复核键盘、可访问名称、可点击区域、紧凑与触摸布局。记录未覆盖条件。

现有定向验收入口为 [safe-tags](../../../../../../../../tests/e2e/workflows/safe-tags.spec.ts)、[ops-ux11](../../../../../../../../tests/e2e/workflows/ops-ux11.spec.ts)。按[执行边界](../plan.md)选择相关用例，缺少的行为检查在本项补齐。
