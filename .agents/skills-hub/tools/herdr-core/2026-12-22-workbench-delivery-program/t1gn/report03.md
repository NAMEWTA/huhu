# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gn`
- task — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report03.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\05-safe-master-pw-gc-and-legacy-removal.md`（Lead 独占维护）
- 执行结果 — done（待 Lead 独立验收）

## 成果与运行指针

Windows，Node.js v24.21.0，工作树 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a05-safe-master-pw-gc`。已核对 `HC_TERMINAL_ID=t1gn`、topic、manifest 中的 `task03.md active` 及初始工作区干净。

提交 `89dd994a5b01b3be080db8205587f365b3b37e27`，直接父提交 `0169d534dabb672d5949a4e146a07b5797c412f2`。共 22 个文件，新增 1250 行，删除 521 行。提交前已核对暂存清单。`git diff --cached --check` 和提交后 `git diff --check HEAD^ HEAD` 通过，`git status --short` 为空。未推送。验证针对本次提交对应的实现与测试差异，原始输出在本终端。

### 交付边界

- 修改范围为 `plugins/safe/**` 和 `tests/e2e/workflows/safe-tags.spec.ts`，另按 Lead 本轮明确授权修改 `packages/workbench-app/src/workbench.tsx` 和 `packages/workbench-app/test/settings-pages.test.ts`。命令改用工厂接入，由工作台提供当前引擎，连接更换或 Safe 停用时不继续向原引擎发起锁定。未保留静态入口或图标绑定。未拆解 PersonalWorkspace，未改共享 UI、依赖锁文件、其他插件或 Change 验收材料。
- 已按 Modern Web Guidance 执行 search 和 retrieve，核对登录和注册的自动填充、表单校验及错误播报、剪贴板与可访问性。参考固定原型 `32a9bf4d`。设置页新主密码要求至少 10 个字符且有大写字母、小写字母和数字，双框相同才可提交。初设及引擎原有长度规则保留。错误解锁保留输入。条目编辑使用 PasswordInput，存量密码不进入编辑器。删除、弃稿及重读替换使用 ConfirmDialog。
- 桌面通过现有宿主串行写入和 30 秒到期核对，视图只显示倒计时。Web 提供权限说明和手动清空，重新授权后核对剪贴板内容，拒权或内容改变时不报清空成功。读屏标签和状态不输出密码。操作说明见 `plugins/safe/README.md`。
- `safe.entries.summaryList` 仅供已授权的当前会话读取，禁止外部开放。保留标题、网址、账号、手机、邮箱、备注、标签检索，密码仅返回存在标记。`plugins/safe/src/engine/index.ts` 差异仅增加摘要类型、描述符及处理器注册三行，原访问判定及 reveal 前后复核均保留。模块运行凭据未改动。
- `safe.lock` 已在命令面板注册。手动、离场与全局锁定按连接、实例和代次阻断旧缓存，卸载敏感视图后发送锁定请求。引擎锁定递增代次，旧目录及显示、复制请求中止或丢弃。解锁态每 5 秒兜底仅精确刷新 `safe.status`。Safe 自有详情与密码类名统一为 `safe-*`，原样式层级在插件内保留。
- 已移除旧密钥环读取与解锁成功测试。仅旧环、新旧环并存、清单损坏均拒绝解锁、初始化和导出，回归逐文件核对字节。`legacy-fixture.ts` 仅构造拒绝与保全测试数据。发布、包导出及 Git 快照按真实资料库路径排队。发布后的回收仅比较已认证的前后两份清单，核验当前清单、对象所属库、类型、标识、版本、路径与文件身份。无发布记录、无法认证、多硬链接以及同步留存不明的对象均保留，清理失败不撤销已发布清单。

### 定向验证

每次启动前复测资源，使用 D 盘临时目录并隔离 Git 向上查找。在同一验证槽中每次只运行一个文件。收尾可用物理内存 34.2 GiB，C 盘余 43.2 GiB、使用 81.8%，D 盘余 249.3 GiB、使用 73.2%。Windows NTFS 无 inode 用量数据。

```powershell
$env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'
$env:GIT_CEILING_DIRECTORIES = 'D:\Document\code\huhu\temp'
$slot = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'
node "$slot\with-verify-slot.mjs" -- "$slot\bin\pnpm.cmd" --config.verify-deps-before-run=false exec vitest run $File
```

| $File | 最终通过 | 重点 |
| --- | ---: | --- |
| `plugins/safe/test/safe.test.ts` | 30 | 格式拒绝及原件保全、解密前后撤权、发布与导出互斥、回收及 Git、同步、硬链接、未知对象保护 |
| `plugins/safe/test/safe.engine.test.ts` | 3 | 引擎生命周期与重开 |
| `plugins/safe/test/personal.engine.test.ts` | 11 | 账号、标签、摘要无密码、旧代次拒绝、中断发布及回读 |
| `plugins/safe/test/external.engine.test.ts` | 3 | 未开放、错身份、读取中撤权与晚到结果复核 |
| `plugins/safe/test/personal-workspace.test.tsx` | 36 | 双框及强度、认证回执、随机生成和三种保存语义、剪贴板、旧代次与锁前卸载、异常文件提示、精确刷新 |
| `packages/workbench-app/test/settings-pages.test.ts` | 8 | 插件设置页、命令与清单对齐、启停时显隐 |

最终 91 项通过，0 失败，0 跳过，无仍在执行的验证。首轮 `safe.test.ts` 24 通过、4 失败，分别暴露旧环可解锁、混合代错误信息不明确、旧对象未回收及不同文件服务未共享快照互斥。修正后 28 项通过，追加撤权和硬链接两例后 30 项通过。首轮界面测试 25 通过、5 失败。其中 4 项因复制提前在渲染时读取宿主，导致延迟请求没有启动，改回点击时读取。另 1 项点到了详情区的同名显隐按钮，改在编辑弹窗内定位。随后 30 项通过，补全命令、锁定与损坏状态测试后 36 项通过。

以下命令均通过。`$targets` 为本次提交涉及的 19 个 TS 和 TSX 文件。定向 oxlint 为 0 诊断。CSS 类检查覆盖 1739 个类，历史例外 55 个，重复检查 27 条与登记数一致。槽脚本提示 Node DEP0190，Vitest 提示 workspace 文件已弃用，均未影响退出码。

```powershell
$targets = @(git diff --name-only HEAD^ HEAD | Where-Object { $_ -match '\.tsx?$' })
node "$slot\with-verify-slot.mjs" -- node node_modules/oxlint/bin/oxlint -c oxlint.json --format json @targets
node "$slot\with-verify-slot.mjs" -- node scripts/check-css-classes.mjs
node "$slot\with-verify-slot.mjs" -- node scripts/check-css-duplicates.mjs
```

## 阻碍与接续

无实施阻碍。未执行 E2E、视觉取证、全量单测、构建、打包、类型检查、全仓 lint 或 knip。桌面单测覆盖宿主参数与倒计时，真实 Electron 队列和系统剪贴板仍待 Lead 验收。Web 端浏览器读写权限、关页及系统剪贴板并发变化不受页面控制，无法保证自动清空。Git 与同步未提供逐个对象的释放证明，因此存在 `.git` 或 `.huhu/sync/config.json` 的库保守保留被替换密文。该策略可能占用额外磁盘空间。

请 Lead 在隔离桌面按单 worker 串行执行 `pnpm e2e tests/e2e/workflows/safe-tags.spec.ts`，覆盖以下 9 个用例。

- 保险箱操作同排，行内编辑独立于选中项，账号字段顺序与回读
- 保险箱标签：复用、随条目保存、改名变色、冲突和解除关联
- 保险箱复制所选账号，连续复制不误清，剪贴板拒绝有反馈且锁定拦截迟到复制
- 保险箱标签：多标签交集、账号命中、无标签及锁定清除
- 保险箱条目行：直接删除先确认，取消保留条目，确认后行高收起，锁定后明文清空
- 保险箱离场当帧清除明文，锁库回执前快返也无法复用会话
- J14 初设、错误解锁与访问记录只使用隔离的演示库
- 保险箱改密校验与回读，在工作台使用全局命令锁定
- J14 追加移除、网址校验、第二账号三种密码处理与相邻账号选择

## Lead 验收

- 清单决定：已核对提交 `89dd994a5` 与独立审查报告 [t1gq/report01.md](../t1gq/report01.md)（`REQUEST_CHANGES`：1 Blocker + 4 Major + 1 Minor）。暂不合入整合分支，现派发 `t1gn/task04.md` 逐项返修后复审。
