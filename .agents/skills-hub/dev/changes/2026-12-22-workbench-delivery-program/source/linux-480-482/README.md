# Linux #480–482：有证据的进展与三个不同的失败

## [#480：原始 B13 网页与桌面旅程](https://github.com/NAMEWTA/huhu/actions/runs/51718075417)

24+4个原单测通过，产品构建成功。网页真实鼠标已由 07:15 拖至 13:30；原生输出了两张 320×276 的合成夹具截图（共要求六张），已逐张核对 PNG 字节和原报告摘要。之后同一个 aria-valuetext 断言第233行失败；原件未给出失败的准确期待/实值，不推测是量化或后续哪一次拖动。桌面普通打开/保存/重开时钟、读取计划19:03和创建测试任务已发生；第26步在第306行打开任务模块超时，尚未进入该任务的提醒表单，更未验 DST。原报告仍严格失败。[完整 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-480-482/480.zip)。

## [#481：原默认 2,000 文件监听与单独启用历史后的取证](https://github.com/NAMEWTA/huhu/actions/runs/51719094206)

原与派生均在同机同输入收到所有2000个独立外部变更，可检索2000/2000，重复和漏报均为零，普通功能11/11各自通过。原默认配置20ms心跳的最大间隔192.0938ms、超额172.0938ms，两种口径均未达严格的 <50ms；末项可检索834.257ms。独立端在计时前通过真正的插件设置将 Versioning 从默认关 rev0 切为用户启用 rev1；该端最大超额1931.927ms，2000份观察原字节在 pending 中可查，正常关闭后全部进 Git。诊断调用为嵌套，不能叠加；不是原默认配置的成本分解或原指标过关。[完整 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-480-482/481.zip)。

## [#482：没有采到性能样本](https://github.com/NAMEWTA/huhu/actions/runs/51719534237)

创建产品工作树前，命令守卫仍绑定前一 QA 引用，实际主动退出125；收据未初始化，随后5阶段未运行。没有45个真实测量，也没有32个模型测量；两类样本数均为零。错误在这次 QA 编制，不是文件系统、产品代码或安全限定失败。[完整 ZIP](https://github.com/NAMEWTA/huhu/blob/e39ebed9837c907720598d0b2973623c03ff6b5c/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/linux-480-482/482.zip)。

[B07 受限本机普通检查](b07-node24-git.json)：七类有序规则在19个已知普通文件和目录上的真实 Git 判定与显示匹配器一致；另有14个字面往返，不代表完整应用验收。[运行身份与摘要](index.json)。
