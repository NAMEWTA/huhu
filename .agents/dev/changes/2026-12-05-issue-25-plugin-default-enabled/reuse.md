# Issue #25 复用台账（reuse）

- 观察基线：`b391f0a6993dc616db1ba985c9532411cac8a6f2`。
- 外部参考：本地 `temp/sources/deepseek-harness`，固定提交 `841f76d3c51966375ebed9b25512ebce4ac02079`（`git cat-file -t` 为 commit）。该仓库当前 HEAD 为 `fcc0ad4621`，与固定提交不同，**所有引用以 `841f76d3` 为准**。
- 复用顺序：① Huhu 现有实现 → ② `temp/sources` 中的成熟实现。③–⑥ 不在本任务范围内，未做外部检索；需要时由架构阶段补做。
- 许可证：AGENTS 与 dev-huhu-mode 规定参考项目可直接复制改写，不受许可证限制；落地时须符合 Huhu 的命名、目录与宿主接口规范。
- 引用格式：固定提交的文件 URL，前缀 `https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/`。

## ① Huhu 现有实现

| 能力 | 现有符号与位置 | 复用方式 | 边界与必须改动 |
|---|---|---|---|
| 偏好文件与读取 | `ExposureStore.pluginEnabled` / `setPluginEnabled`（`packages/kernel/src/exposure.ts:124-135`） | 扩展为三态（用户覆盖 / 跟随默认 / 无记录）并带版本 | 现格式无来源字段；`enabled !== false` 必须删除 |
| 启动筛选 | `PluginManager.enableAll` + `shouldEnable`（`plugin-manager.ts:218-223`）；`boot.ts:695` | 统一为一个期望状态计算函数 `desired = override ?? manifest.defaultEnabled ?? false` | 依赖递归（`plugin-manager.ts:102-105`）也要经过它 |
| 启停事务 | `enable` / `disable` / `doEnable` / `doDisable`（`plugin-manager.ts:83-167`） | 保留串行化、`dispose` 与 `confirmStopped` | 失败时的“意图保留”需要新增 |
| 运行态撤销 | `disable` 先置 `disabled` 再 `dispose`；Dispatcher 的 `isPluginEnabled`（`dispatcher.ts:85-87, 187, 295, 373-376`） | 保留 | 无 |
| 停用级联 | `doDisable` 停依赖者（`plugin-manager.ts:150-152`）；工作台停用确认（`PluginCenterModule.tsx:108-113`） | 保留 | **启用依赖的确认不存在**，需新增 |
| 管理能力 | `plugins.list` / `plugins.setEnabled`（`capabilities/system.ts:157-237`） | 扩展投影：期望、来源、实际、原因；保留 kernel 可达 | 外部入口的 `expectedVersion`、`alsoDisabled` 规则（L192-213）保留 |
| 外部登记与信任 | `ExternalPlugins.load / install / shouldEnable / setEnabled`（`plugins/external.ts:158-183, 329-382`） | 安装后期望态取清单默认；信任与启动分开 | `install` 写 `enabled: true`（L370）必须改 |
| 自动化的不可用原因 | `periodic-plans.ts:94-99` 的 `plugin-disabled`，其它来源见 research.md §2.9 | 复用，不新增词表 | 需与 #24 统一词表 |
| 工作台贡献过滤 | `ContributionRegistry.setEnabledPlugins`（`contributions.ts:153-169`）；`PluginFilter`（`apps/desktop/src/renderer/workbench.tsx:56-61`） | 保留；补“列表未到达前隐藏插件贡献” | Web 入口未核对；#21 迁移时一并移动 |
| 错误码 | `errors.pluginDisabled`（`packages/contracts/src/errors.ts:90`） | 复用 | 无 |
| 测试模板 | `apps/engine/test/tool-access.test.ts:47`（分 Vault 保存、未配置即关、损坏失败关闭）；`external-plugins.test.ts:288`（重启保持，未信任则停用） | 作为新用例的结构模板 | 无 |

## ② temp/sources/deepseek-harness @ 841f76d3

| 来源（固定提交） | 行号 | 可借鉴的做法 | 用于 Huhu 的位置 | 不照搬的边界 |
|---|---|---|---|---|
| `packages/boot/plugin-manager/src/index.ts` 的 `setPluginEnabled` | L974-985 | **先持久化选择，再应用运行态**；返回区分 `overridden` 的结果 | `plugins.setEnabled` 的启用路径：先保存意图，再 `plugins.enable`，失败时保留意图并报告原因 | Huhu 现状是先启用后写（`system.ts:222-226`），顺序需要调整。`overridden` 来自 DSH 的 profile 层级，Huhu 没有此层级 |
| 同文件 `setBundleEnabled` | L992-998 | 选择与运行态同一入口；关闭时保留依赖 | 停用保留数据与依赖者的设置 | Huhu 已有“停用不卸载”，无需新做 |
| `.agents/notes/implemented/process/2026-09-15-shipped-optional-bundles.zh.md` | L9-15 | “随产品提供、默认关闭、不可卸载”的内置可选项，列表由产品侧维护 | “内置但默认关”的插件概念 | DSH 列表写在 `apps/cli` 的产品清单（`OPTIONAL_BUNDLES`），与 Huhu 在清单中声明不同 |
| 同文件“考虑过的替代方案” | L18-24 | **拒绝了包自身的自标记**（`dsh.bundle.optional`），理由是任何已发布的包都能自称随安装提供 | 外部扩展的 `defaultEnabled: true` 风险：外部清单可自我声明。Huhu 应规定：外部 `defaultEnabled` 只影响期望启动意图，不影响信任（`external.ts:164-173` 的内容哈希绑定不变） | 无 |
| `packages/boot/plugin-manager/README.zh.md` | L40 | 开关只写与默认不同的覆盖项；与组合包层相同则**移除覆盖** | 仅作为对照 | **与 Issue 相反**：Issue 要求手动开关即使等于清单值也要保留，只有“恢复插件默认”才移除。必须在 decisions.md 明确 |
| 同文件 | L40 | 安装新组合包默认启用 | 对照 | Issue 要求外部安装可成功并保持关闭，不照搬 |
| 同文件 | L14、L31 | HMR 启用时即时生效，否则保留到重启 | 对照 | Huhu 不引入 HMR，无需照搬 |
| 同文件 | L44 | `listedByDefault` 只决定展示；不支持的包默认不进主列表，但已选择的仍可管理 | 对照 Issue 中“扫描可见但不启动” | Huhu 的默认值影响运行，不只是展示 |
| `packages/client/ui-plugin-manager/README.zh.md` | L83-85、L89 | 开关表示选择；加载失败时保持打开，并标“未运行”，卡片给出原因；没有存活条目的行带 Host 原因锁定 | 对应 Issue 的“开关显示意图，旁边显示实际状态与原因”，改 `PluginCenterModule.tsx:367` 的显示逻辑 | Huhu 的前端只消费 `plugins.list` 投影，不自行推断（Issue 的约定） |
| `apps/web/tests/preview-boot.e2e.ts` | L719-749 | 逐个开关可选项，断言 enable / disable 结果、`changed`、`inactive`、`restored`（关闭后恢复先前行） | 作为 Huhu 的“开→关→开，核对注册与计数、资源回收”用例结构 | 断言对象不同：DSH 断言 Loader 行，Huhu 断言能力注册与调用计数 |

## ③–⑥ 状态

- 未检索外部开源实现（npm、GitHub），按 task01 的范围只读仓库与 `temp/sources`。
- 本台账的结论不替代架构阶段的 ③–⑥ 评估。

## 不复用的部分

- DSH 的 profile YAML 补丁格式、`cordis.patch.yml`、HMR 子系统、`dsh-` 命名、`dsh.profile.bundles` 列表：Huhu 无对应概念，不引入。
- DSH 的“移除与默认相同的覆盖”（README L40）：与 Issue 的保留规则冲突，不采用。
- DSH 的 `listedByDefault`：Huhu 的默认值影响运行，语义不同，不照搬。

## 待架构阶段确认的复用点

1. 偏好格式：三态（覆盖 / 跟随 / 无记录）与版本字段，沿用 `ExposureStore` 的文件位置（`plugins.json`）还是新文件。
2. 失败时保存意图的顺序（DSH 的 persist-then-apply）与 `plugins.setEnabled` 现有的 enable-then-persist 之间的取舍。
3. 外部扩展的 `defaultEnabled` 是否允许为 `true`，以及它与信任绑定（`trustKey`）的关系。
