# 04 Orca 式 CLI Skills 与删除 `.agents/skills` 自动同步

无前置任务。

boot-vault.ts 当前调用 syncBundledSkills。移除自动写入与过时测试，改测开库零写入、离线索引、显式指定不可达主机时拒绝回退。不得删除用户 Vault 目录。

扩展已有定向入口 `pnpm exec vitest run apps/engine/test/bundled-skills.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-4orca-式-cli-skills-按需获取彻底停止写入-agentsskills) · [design.md](../design.md#orca-式-cli-skills-交付与-host-gate-机制)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\huhu\temp\sources\orca` (`f4cacbba`) `src/cli/skills/{skills,skill-guide-get,skill-guide-host-gate,bundled-skill-guide-table}.ts` 与 `src/cli/specs/skills.ts`
交付：彻底删除 Engine 打开可写 Vault 自动向 `.agents/skills/` 同步随包技能的机制与旧 `huhu --skill`；在 `apps/cli` 实现版本匹配、离线可读、支持主机能力门控的 `huhu skills list` 与 `huhu skills get` 命令并重组 `skills/` 主题目录。
边界：写入 `skills/*`、`apps/cli/scripts/bundle-skills.ts`、`apps/cli/src/skills/*`、`packages/vault/src/bundled-skills.ts`（精简为纯源码校验器）；删除 `apps/engine/src/bundled-skills.ts` 及 `apps/engine/src/boot-vault.ts` / `boot-health.ts` 中的自动安装调用；核对并精简 `packages/kernel/src/capabilities/agents-owned-files.ts`。
当前代码指针：
- 已有：`apps/engine/src/bundled-skills.ts`（`syncBundledSkills`）、`packages/vault/src/bundled-skills.ts`（`SKILLS_ROOT = ".agents/skills"`、`guideManual`）、`apps/cli/src/main.ts`（L41 `--skill`）、`apps/cli/scripts/bundle-skills.ts`、`skills/{README.md,huhu-guide,huhu-dev}`（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`apps/cli/src/skills/{catalog,host-gate,command}.ts`、`skills/{huhu-cli,huhu-notes,huhu-memory,huhu-tasks,huhu-homecli,huhu-dev}/SKILL.md`

## 实施要点
- **彻底停止 Vault `.agents/skills` 写入**：删除 `apps/engine/src/bundled-skills.ts`、删除 `apps/engine/src/boot-vault.ts` 的启动同步及 `boot-health.ts` 的技能同步故障检查项；同步清理 `tests/e2e/shell.spec.ts`、`tests/e2e/packaged/packaged.spec.ts` 与 `apps/engine/test/bundled-skills.test.ts` 中的旧自动写入断言，改为断言“打开可写 Vault 不创建 `.agents/skills/huhu-*`”。
- **复刻 Orca CLI Skills 机制（严格纯读、不提供 `export`/`install` 落盘命令，确保文档永远跟随当前 CLI 版本）**：
  - `apps/cli/scripts/bundle-skills.ts` 在构建期扫描 `skills/` 目录、校验 frontmatter 与包内相对链接（复用 `discoverSkillIndex` 校验规则），生成版本匹配的内嵌指南表随 `apps/cli` 打包（不依赖运行期额外寻找散落文件）；
  - `huhu skills list [--json]`：按规范字母序输出 `{ topics: [{ name, description }] }`，无需启动 Engine；
  - `huhu skills get <topic> [--references | --reference <name> | --full] [--json]`：默认输出紧凑 `SKILL.md`；`--references` 列出参考文档名；`--reference <name>` 兼容 `foo` 与 `references/foo.md`；`--full` 拼接核心与全部未门控参考；互斥参数返回退出码 2；
  - `host-gate.ts`：当指南包含 `<!-- huhu-host-gate: plugin:<id> -->` 区块且用户传了 `--vault` / `--engine` 时，最多查询 1 次 Engine 已启用插件列表，自动裁剪已停用插件的段落；若某篇 reference 被全部裁剪则拒绝返回并说明所属插件已停用。
- 重组 `skills/` 主题目录，更新 `skills/README.md` 与 `docs/`，移除所有旧 `huhu --skill` 与 `.agents/skills` 自动同步说明。

## 验收
- [ ] 新建并打开可写 Vault 后，磁盘上不存在 `.agents/skills/huhu-guide` 或 `.agents/skills/huhu-dev`；`git grep syncBundledSkills` 结果为 0。
- [ ] 无 Engine 运行时离线执行 `huhu skills list --json` 返回全部 6 个主题；`huhu skills get huhu-cli` 返回紧凑 Markdown；`--references`、`--reference`（裸名与路径形式）与 `--full` 行为精确；同时传 `--full --reference` 返回退出码 2。
- [ ] 连接到停用了 `external-mcp` 或 `homecli` 的测试 Engine 时，`huhu skills get` 自动过滤对应门控段落，已全部被过滤的参考文档返回明确不可用提示。
- [ ] 构建独立 `cli.mjs` 后无外部 `skills/` 目录依赖仍可完整运行 `huhu skills list` 与 `huhu skills get`。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run apps/cli/test/cli-skills.test.ts`、`pnpm exec vitest run packages/vault/test/bundled-skills.test.ts`。

- [ ] 分别验证内置技能与用户个人技能同名、个人目录已有文件和无权限三种输入。`agents-owned-files.ts` 去除仅为随包下发预留的约束时，保留个人目录写权限、路径边界、冲突与失败恢复。离线获取只读版本匹配的内置内容，不从用户目录覆盖。

## HomeCLI 参考

在 `skills/huhu-homecli/references/collaboration.md` 交付未来的[同组文件核对说明](../../2026-12-27-homecli-unified-ai-herdr-substrate/collaboration.md)，保持 6 个主题。离线样本不引用真实绝对路径或凭据。开库无副本、无主题写入、用户模式不覆盖内置指南。分别核对 `apps/cli/test/startup-dependencies.test.ts`、`apps/engine/test/bundled-skills.test.ts` 和中断安装的只读诊断。实际运行态查询交 05。
