# task06.md 全量 E2E 追加失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c6；Lead 为 `t2br`
- 当前任务 — task06.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/task06.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c6/report06.md
- 工作目录、背景、要求（根因优先、共用检出只按具体文件提交、锁被全量占用时先分析修改并在回执列出待跑单测与 E2E）与回执格式同你上一份 task。

## 本次失败（全量日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e.log`，产物在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`）

Lead 复跑 49 例 45 过。你负责：
- `tests/e2e/knowledge/editor-s3-parity.spec.ts:75`「B06：鼠标拖选（段内与跨段）与上下行光标…」— 你的 `5629c521` 修正后仍失败。

错误摘录：
```
  2) tests/e2e/knowledge/editor-s3-parity.spec.ts:75:1 › B06：鼠标拖选（段内与跨段）与上下行光标，不错位、不反向、不原地不动 ───────

    Error: expect(received).toBeGreaterThan(expected)

    Expected: > 0
    Received:   0

      107 |       const want = (await page.evaluate(([a, b, c, d]) => (window as unknown as { __p: { oracle(...n: number[]): string | null } }).__p.oracle(a!, b!, c!, d!), [x1, y, x2, y])) ?? "";
      108 |       expect(want.length).toBeGreaterThan(0);
    > 109 |       expect(got.length).toBeGreaterThan(0);
          |                          ^
      110 |       expect(Math.abs(got.length - want.length)).toBeLessThanOrEqual(2);
      111 |     }
      112 |
        at /home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/tests/e2e/knowledge/editor-s3-parity.spec.ts:109:26

    
```
完整日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e-rerun2.log`，产物 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/rerun2-results/`。你此前判定为基线已有的间歇失败：请用证据确认（例如对照 `23e6baf1` 是否同样失败的记录），若属本 Change 无关的既有缺陷，在回执写明并不要再改动；若可在测试或产品中给出确定修复则修复。M06（sqlite-vec）由 Lead 在基线构建上复核。
