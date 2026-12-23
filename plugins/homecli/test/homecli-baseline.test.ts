import { describe, expect, test } from "vitest";
import { processBinding, sameCore, sameProcess } from "../src/engine/launch-binding.js";
import { SpaceSchema } from "../src/shared/space.js";
import { sessionPlacement, WorkspaceViewSchema } from "../src/shared/workspace-layout.js";
import { homecliBaseline } from "./fixtures/homecli-baseline.js";

const { ubuntu26, box } = homecliBaseline.workspaces;

describe("homecli target identity baseline", () => {
  test("resolves the same view IDs in the selected workspace", () => {
    for (const workspace of [ubuntu26, box]) {
      const space = SpaceSchema.parse(workspace.space);
      const view = WorkspaceViewSchema.parse(workspace.view);
      expect(space.machineId).toBe(workspace.host.id);
      expect(space.root).toBe(workspace.terminal.cwd);
      expect(view.spaceId).toBe(space.id);
      expect(sessionPlacement(view.layout, workspace.view.layout.tabs[0].pane.sessionId)).toEqual({
        tab: "tab-app",
        leaf: "pane-main",
      });
    }
    const boxView = WorkspaceViewSchema.parse(box.view);
    expect(sessionPlacement(boxView.layout, ubuntu26.task.sessionId)).toBeNull();
  });

  test("distinguishes Core and process even when both machines report the same bare terminal ID and PID", () => {
    const first = processBinding(ubuntu26.terminal);
    const second = processBinding(box.terminal);
    if (!first || !second) throw new Error("Both fixture processes must have an observable binding");

    expect(ubuntu26.terminal.id).toBe(box.terminal.id);
    expect(first.pid).toBe(second.pid);
    expect(first.createdMs).toBe(second.createdMs);
    expect(sameCore(ubuntu26.core, box.core)).toBe(false);
    expect(sameProcess(first, second)).toBe(false);
  });

  test("accepts another observation of the same process and rejects a reused address", () => {
    const terminal = ubuntu26.terminal;
    const before = processBinding(terminal);
    const reattached = processBinding({ ...terminal });
    const replaced = processBinding({ ...terminal, created_ms: terminal.created_ms + 1000 });
    if (!before || !reattached || !replaced) throw new Error("All fixture processes must have an observable binding");

    expect(sameProcess(before, reattached)).toBe(true);
    expect(sameProcess(before, replaced)).toBe(false);
  });

  test("keeps the two native history inputs distinct even when provider, profile and native ID match", () => {
    expect(ubuntu26.history.nativeSessionId).toBe(box.history.nativeSessionId);
    expect(ubuntu26.history).toMatchObject({ provider: box.history.provider, profile: box.history.profile });
    expect(ubuntu26.history.revision).not.toBe(box.history.revision);
    expect(ubuntu26.history.body).not.toBe(box.history.body);
  });
});
