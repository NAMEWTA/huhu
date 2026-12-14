# task12.md 全量 E2E 追加失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c5；Lead 为 `t2br`
- 当前任务 — task12.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task12.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report12.md
- 工作目录、背景、要求（根因优先、共用检出只按具体文件提交、锁被全量占用时先分析修改并在回执列出待跑单测与 E2E）与回执格式同你上一份 task。

## 本次失败（全量日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e.log`，产物在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`）

Lead 用新构建、带固定 provider（`HUHU_CODEX_DISPATCH_BIN=/home/wta/projects/huhu/temp/dev/codex-0.170.0/codex-x86_64-unknown-linux-musl`）与 `HUHU_HOMECLI_HC_BIN=/home/wta/.local/bin/herdr-core` 按标题复跑全部 49 个失败：45 过，余 4。你负责：

- `tests/e2e/agents/homecli-machines.spec.ts:766`「hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space」（你的 `7eb8bf4c` 修正后仍失败）
- `tests/e2e/workflows/task-journey.spec.ts:77`「T7.2 AU13 Linux 定时与手动运行共享 Tasks 派遣，待处理可定位受阻子运行」（此次带 provider，28.7s 失败，是真实失败）

错误摘录：
```
  1) tests/e2e/agents/homecli-machines.spec.ts:766:1 › hc01 A16 同名远端菜单的键盘、右键、标题与取消焦点都指向原 Space ─────

    Error: expect(locator).toBeFocused() failed

    Locator:  getByTestId('homecli-module').locator('.homecli-space-heading').getByRole('button', { name: '同名 的 Space 操作' })
    Expected: focused
    Received: inactive
    Timeout:  5000ms

    Call log:
      - Expect "toBeFocused" getByTestId('homecli-module').locator('.homecli-space-heading').getByRole('button', { name: '同名 的 Space 操作' }) with timeout 5000ms
      - waiting for getByTestId('homecli-module').locator('.homecli-space-heading').getByRole('button', { name: '同名 的 Space 操作' })
        14 × locator resolved to <button type="button" data-state="closed" aria-haspopup="menu" aria-expanded="false" title="同名 的 Space 操作" aria-label="同名 的 Space 操作" class="hu-icon-btn homecli-chrome-button">…</button>
           - unexpected value "inactive"


      837 |     await expect(page.getByTestId("space-delete-confirm")).toBeDisabled();
      838 |     await page.keyboard.press("Escape");
    > 839 |     await expect(module.locator(".homecli-space-heading").getByRole("button", { name: "同名 的 Space 操作" })).toBeFocused();
          |     
----
  4) tests/e2e/workflows/task-journey.spec.ts:77:1 › T7.2 AU13 Linux 定时与手动运行共享 Tasks 派遣，待处理可定位受阻子运行 

    Error: locator.click: Error: strict mode violation: getByTestId('activation-row').filter({ hasText: '任务旅程定时规则' }).getByRole('button', { name: '任务旅程定时规则' }) resolved to 2 elements:
        1) <button type="button" aria-haspopup="dialog" class="automations-table-title">任务旅程定时规则</button> aka getByRole('button', { name: '任务旅程定时规则', exact: true })
        2) <button type="button" aria-haspopup="dialog" aria-label="查看 任务旅程定时规则" class="hu-btn hu-btn-ghost" data-control-size="compact">…</button> aka getByRole('button', { name: '查看 任务旅程定时规则' })

    Call log:
      - waiting for getByTestId('activation-row').filter({ hasText: '任务旅程定时规则' }).getByRole('button', { name: '任务旅程定时规则' })


      152 |       await expect(attention).toContainText("按排期触发");
      153 |       await expect(attention).toContainText("子运行待处理");
    > 154 |       await attention.getByRole("button", { name: "任务旅程定时规则" }).click();
          |                                                                 ^
      155 |       await expect(page.getByTestId("occurrence-child-run")).toContainText("无法派遣");
      156 |       a
```
完整日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e-rerun2.log`，产物 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/rerun2-results/`。锁现在空闲，可逐个加锁跑受影响单测。
