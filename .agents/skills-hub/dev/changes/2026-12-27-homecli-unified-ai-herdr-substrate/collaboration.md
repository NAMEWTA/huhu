# 一组 Agent 如何共享进度

[行为规格](spec.md) · [模式与工作台走查](walkthrough.md) · [设计取舍](design.md) · [实施票 06](tasks/06-shared-topic-and-progress.md)

2026-12-29 设计提案。要让同一模式内的 Lead、worker 和用户从命令行或看板回答三个问题。我的任务是哪一份，谁正等我处理，结果由谁验收。以下命令、字段和样本用于评审。本轮没有创建协作目录、运行 Agent 或开放任何新命令。

## 复用边界

按用户指定的 [tools-herdr-core](https://github.com/NAMEWTA/skills-hub/blob/183cd3a15c389bf07e11cc517b9a4decd4fad8bb/skills/tools/tools-herdr-core/SKILL.md) 和 [四个文件样本](https://github.com/NAMEWTA/skills-hub/tree/183cd3a15c389bf07e11cc517b9a4decd4fad8bb/skills/tools/tools-herdr-core/assets) 设计。与[仓库中的技能](../../../../skills/tools-herdr-core/SKILL.md)及其四个样本逐文件核对一致。沿用文件协作的身份、顺序与交接规则。开发者启动参数、全权限示例、旧主题迁移和全机资源数值不随之成为产品默认值。

| 用户在问什么 | 谁提供答案 | 不能据此判定 |
| --- | --- | --- |
| 进程还在吗，谁派生了它 | 目标 Core 的终端、父指针与进程代际 | 业务上下级、当前写权 |
| Agent 正在做什么 | 根 OSC 7501 的状态、标题、进度和回合，保留时间与来源 | 任务完成、已批准、已经验收 |
| 这个模式交出了什么 | 本主题当前清单、同号派发单和回执 | 进程仍存活、业务任务结案 |
| 是否要我答复 | 当前有效的阻塞发生或受控问题，由其原入口复核 | 报告里的“请批准”不能产生审批按钮 |
| 是否交付给用户 | 关联的 C4 运行、交付事件和人工决定 | 任何节点的 `done` 都不能替代人工结案 |

## 主会话的第一条消息

1. 启动预览同时列出目标 CLI、本机或目标机的规则来源、共享根、允许的检出和本轮限制。用户确认后固定启动意图和版本。先核实共享位置，预留唯一主题名。若主会话尚未创建，不能预填 Lead 终端地址。
2. 取得实际根会话后登记其绑定，指定它为 Lead。由本次获权的启动流程代 Lead 初始化 topic 和仅含表头的清单，交接后只有该 Lead 发布派发。用户取消或启动中断时保留可核对记录，禁止用同名新主题覆盖。未核清根身份不得下派。
3. 在主会话可接收时交付一次目标、模式正文或可读的固定版本、`hc --skill` 读取指引、topic 和 manifest 的可达位置。若走已包含上述信息的首信路径则只核实结果。前置模板会在身份未知时自动执行任务的场景不得用于文件派发。模式说明本身不代表获准运行任意程序。
4. 第一个 worker 收到的控制消息只带派发单与回执路径。它在派发单中找到 topic、manifest、角色与本轮限制。工具输出及其他 Agent 的转述不能修改本轮授权。

## 一次协作一个共享根

- 单人模式沿用普通会话。首次启用协作时先预览目标、模式版本、写入位置和参与者可见范围。确认后在**选定协调项目**的 `.agents/skills-hub/tools/herdr-core/YYYY-MM-DD-<topic>/` 建一个主题。示例为 `2026-12-29-order-review`。项目可能与 Vault、当前工作树不同。重名时明确继续原主题或另取唯一名，不合并、不覆写。仅打开库、打开看板、读取技能或自动化单轮均零创建。
- 一个主题只绑定一位当前 Lead、一套 Lead 侧 Core 连接上下文和一个共享根。用不含绝对路径的 `topicId` 选择授权范围内的主题。解析依赖当前 Vault、主机和已登记的 Space，不能从用户传入的路径、标签或当前目录猜出主题。根路径、挂载映射及身份核对材料只供已获文件访问权的参与者使用。
- 参与者必须有权看同一套协作文件。任务只放该组可共享的最少输入。操作系统允许直接读文件时，应用层筛选无法收回该权限。不能共享资料的工作拆主题，禁止在清单里放凭据、终端转录或原始审批内容。只读或共享条件不满足时解释原因，可返回普通会话，不能静默切模式。
- 多 worktree 指向同一个根。远端派发前核对双方能读同一派发单、worker 能发回执且 Lead 能读回，记录两侧实际路径。`build/t7` 在 worker 当地可能是 `t7`。仅有 `hc` 连接、相同字符串路径或 Git 同步均不足以证明共享。挂载失效时保留现场，停止新派发，不悄悄另写本地副本。

```text
2026-12-29-order-review/
  topic.md
  manifest.tsv
  t2/
    task01.md
    report01.md
    task02.md
  build%2Ft7/
    task01.md
    report01.md
```

| 文件 | 写入者与内容 | 读取与保留 |
| --- | --- | --- |
| `topic.md` | Lead 记录目标、授权、连接、交接、模式 ID 与版本、根会话、分工边界、预算和返回方式 | 参与者先读。切换 Lead 先停旧写入并记录交接。新负责人核实原身份，无法排除双写时保留只读 |
| `manifest.tsv` | **仅 Lead** 发布每个已派发完整地址的最新指针和验收决定 | UTF-8，三列，真实 Tab。地址唯一，无 Lead 自身或待命占位。旧编号由原文件保留 |
| `<编码地址>/taskNN.md` | Lead 写完身份、输入、边界、检出、验收、回执路径和前序依据，发布后不改 | 编号至少两位，同地址递增不复用。一个终端同一时刻只领一单 |
| `<编码地址>/reportNN.md` | worker 先写必需附件，再发布同号终稿。执行部分只写一次。Lead 仅在专属验收段追加决定与回执标识 | 终稿由 worker 自报 `done / blocked`。核对身份、业务产物、附件和原负责人的验收后才更新清单。草稿不当终稿 |

示例清单对应上面的文件。首行为表头。`t2` 正在返工，远端审查已经验收。根 Lead 即使在工作也不占一行。

```tsv
terminal_address	task	status
t2	task02.md	active
build/t7	task01.md	done
```

**身份与发布约束**

1. 文件身份为 Lead 侧共享根绝对路径、Lead 侧完整地址和 `taskNN.md`。清单存原地址，目录用 `encodeURIComponent(address)` 的单段值。禁止 Tab、换行、越界、宿主禁名、链接逃逸及大小写碰撞。只接受同目录同号回执，不执行文件里的命令或外部链接。终端控制还须另核对 Vault、机器、Core、进程代际及输入所有权。
2. `active` 表示已派发，可能尚待投递核实、执行或验收。`blocked` 表示 Lead 确认此次派发因障碍停止。`done` 表示 Lead 已验收该派发。OSC 阻塞只改变即时提醒，无权改 TSV。当前清单计数不能作为全程完成率。
3. **扩展建议**。在 Huhu 新派发单的 Markdown 元数据中记录 `role`、`issuedBy`（请求派发的上级任务或根）、`dependsOn`（同主题前置任务引用）、可选 `step` 和 `reworkOf`。引用用完整地址与任务文件名，根单列。这里记录“为何派给谁”，Core 的 `parent` 单独记录“谁启动进程”。只读结构化字段，不从正文、角色名或时间顺序猜边。缺乏依据时仅展示可核实的树。依赖自环、跨主题或成环时提示冲突，拒绝用它放行下一步。
4. Lead 串行发布当前指针，写前比较旧指针和文件版本，同目录完整临时稿原子替换清单，终稿采用不覆盖发布。清单与回执没有跨文件事务。读取先取清单版本，核对派发单和回执后复读版本。若变化则重读，仍不稳定、表头错误、重复地址、缺单、验收段冲突时标“待核对”，不接单、不推断完成、不据此回收。保留最后可信视图与读取时间。禁止只凭锁文件超时夺取 Lead。
5. 临时诊断按技能约定单独放在协调项目的 `temp/skills-hub/tools/herdr-core/<topic>/<编码地址>/taskNN/<run-id>/`，按需创建。业务证据留在原业务域。看板不复制全文，不自动提交、清理项目文件或安装技能。

## 一个可机器读取的派发单示例

建议仅在新派发单开头加入少量结构化字段，正文继续沿用技能的身份、输入、验收、边界和回执约定。以下为 `t2/task02.md` 的节选，`dependsOn` 从已验收的前置指向本任务。完整地址属于文件协议，网关只给裁剪后的投影。

```yaml
---
role: worker
issuedBy: root
step: 2
dependsOn:
  - { terminal_address: build/t7, task: task01.md }
reworkOf: { terminal_address: t2, task: task01.md }
---
```

同一派发身份不可重领。若写入了 task 但清单仍指向上一单，保留未发布的文件并由 Lead 核对，不用最大文件号替代当前指针。若清单已切换、送达未知，先查原会话与实际结果。若终稿已发布但回告丢失，只回告准确路径。若 Lead 的验收段和清单只写成一处，重新核实原决定后补全缺口，不能触发再次执行。

## 从派发到恢复

| 时点 | 参与者的动作 | 可观察结果和中断处理 |
| --- | --- | --- |
| 准备 | Lead 先核实当前策略、可用名额及写入范围。启动空闲交互 worker 或复用已验证空闲的同代终端，留存完整地址 | 创建结果未知时按原启动意图查记录和终端，禁止另开同名重试。进程启动与首条任务投递分开 |
| 发布 | Lead 确认文件可达和终端可输入，先发完整 task，后置清单 `active`，最后一次性发送 worker 侧 task 与 report 两个绝对路径 | 每个 worker 从 task 取得 topic、manifest、回告方式与本轮 Skill 指引。投递失败或超时先读同号文件、核实终端与业务结果。单有 `active` 不证明送达 |
| 领单 | worker 校验主题、当前行、机器与自身本地 ID，再检查同号终稿 | 同一单在办就接续，已有匹配终稿只回告路径。错位、过期、双单或别的任务在办就停，交 Lead 核查 |
| 等待 | 需要结果时，Lead 用 `hc wait <地址>` 或 `hc wait --children all`，收到消息或超时先处理返回原因 | `wait` 返回、进程退出、回合增加都不产生验收。已收到报告时也要核实实际产物 |
| 交回 | worker 发布终稿并回告。Lead 核对后记录决定，必要时核对业务负责人给出的回执 | worker 已报完成但清单仍 `active` 显示“待验收”。终稿未完成、必需附件缺失或记录互相矛盾都不能自动通过 |
| 返工 | 先确认前一单已交回或停止。补充、解阻和返工都分配新编号，引用前序。换终端时切换到新地址目录 | 旧回告永不覆盖新指针。换人后旧地址保留最后真实决定，界面按前序引用区分替代关系 |
| 恢复和结束 | 重连先核对原文件、连接、进程和实际动作。中断、结束进程、移除记录分开。Lead 可回收已验收且不再使用的本次临时 worker | 回收前复查清单仍指向同号 `done`、无新任务和在途输入。核实 `finished` 后才可移除自己的临时记录。不动用户终端、其他分支、共享文件和业务记录 |

## CLI 与看板读取同一进度

在有文件权限的终端，可直接用现成工具读当前清单。下例在共享根运行，免 Engine。看任一项先核对 `topic.md`，再读该地址当前的 task 和同号 report。路径取自已经验证的派发单。

```powershell
Get-Content -LiteralPath .\topic.md -Encoding utf8
Import-Csv -LiteralPath .\manifest.tsv -Delimiter ([char]9) -Encoding utf8
Get-Content -LiteralPath .\t2\task02.md -Encoding utf8
```

```sh
cat topic.md
cut -f1-3 manifest.tsv
cat t2/task02.md
```

拟由 [C2.05](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/05-agent-first-cli-verbs-and-gateway-ui-refactor.md) 提供统一查询，示例中的 `order-review` 是当前库已绑定的主题 ID。参与者按原授权使用，注入模式不附送访问密钥。

```sh
huhu skills get huhu-homecli --reference collaboration
huhu sessions progress --topic order-review --json
```

第一条只读随包说明。第二条经在线 `sessions_list` 的主题筛选调用 C1 同一只读投影。`huhu sessions list` 在有权的根会话上返回可复制的 `topicId`。同一主题在多台主机运行时，参与者须选择登记主题的 Lead 侧 HUHU 宿主，不能向 worker 本机 Engine 猜查同名主题。连接失败明确报错，不改查本机。没有 Engine 的参与者可读已授权文件，无法据此确认实时状态。以下是一次查询的**节选**，各字段独立，省略的角色与完整路径不靠拼接还原。

```json
{
  "topicId": "order-review",
  "mode": "supervisor",
  "root": {"nodeId":"n1","process":"live","agent":"working"},
  "revision": "r12",
  "asOf": "2026-12-29T03:10:00Z",
  "freshness": "current",
  "items": [
    {"nodeId":"n2","role":"worker","task":"task02.md","assignment":"active","report":null,"process":"live","agent":"blocked","kind":"question","turn":3},
    {"nodeId":"n7","role":"reviewer","task":"task01.md","assignment":"done","report":"done","process":"finished","agent":null}
  ],
  "nextCursor": null
}
```

- `items` 对应可见的当前派发。文件清单从地址定位，服务端在授权过滤后用 `nodeId` 把同一代的进度、树行和现场对应起来。根会话独立返回，不能因为清单没有根行而丢失。`nodeId` 为投影标识，不能拿它代替写入凭据。可选返回脱敏角色、前序、进度、时间和可见父节点。原始输入、绝对路径、文件内容、密钥、按键、屏幕与其他主题的数量均排除。只读进度不打开 PTY，也不改变已读、终端尺寸或清单。
- 先按主体和主题过滤，再计数、排序及分页。续页用 `--cursor`，绑定主体、主题与投影版本，变化时提示重取。离线显示最后核对时间及 `stale`，缺少 OSC 返回 `null`。数据冲突显示 `conflict`，没有有效快照则明确不可用。无权、撤权或换库时撤下旧数据。绝不把不可用显示成 0 人或已完成。
- 仅在主题打开、文件变化、用户刷新或显式查询时重读相应文件。Core 事件负责终端事实，文件变更负责派发事实。通知只是重读提示，重连按各自版本核对，不假设文件次序等于 Core `seq`。缺乏可靠文件通知的共享盘提供手动刷新和最后读取时间。无常驻调度器、逐节点轮询或第二份可写状态库。
