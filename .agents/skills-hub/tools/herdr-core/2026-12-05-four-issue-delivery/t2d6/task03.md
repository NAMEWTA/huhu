# #25 04 真实安装、信任与卸载

在 Lead 发送的 03 提交 SHA 基础上完成 tasks/04-external-install-and-trust.md 全部剩余项目。02 的真实启动已在 791d7298 验收。发现预览 ed715901 和只读修复 2ae88596 提供现有入口。优先保持这些已验证行为，接入当前 03 的 reportInvalidManifest/removeInvalidManifest、contentDigest/trust 和 PluginPreferences 批量事务。安装选择须显式；先提交包/记录/权限/作用域及选择，再按需激活；安装前失败恢复原状态及名占，安装后 apply 失败保留安装和诊断，卸载仅删除本包选择与安装状态，保全用户数据。实现 P02、P21–P26、P42 与本票相关 P06/P07/P14/P34 的真实目录/ZIP、只读、篡改重信任、停用和故障/重试。

唯一写者接手本票的 boot.ts/PluginManager/ExternalPlugins/登记与能力真实安装段和对应 Engine/Kernel 定向用例。结束时一次移交 boot.ts、Dispatcher 和 ExternalPlugins 的具体 SHA 给 #24。无需接手 06 页面或其他人的 Tasks、Host、PlanRuntime。已有报告和任务逐条核对。单份定向 Vitest 均经 runs/unit-one，不运行打包、类型检查、E2E 或提交。不再派发。回执 report03.md 写明每个事务边界、跑过的用例、真实测试数据，以及 06 和 #24 的接口。
