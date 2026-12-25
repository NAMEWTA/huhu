import { expect, test } from "vitest";
import { DocumentSession, type SessionEngine } from "../src/ui/documents/DocumentSession.js";
import { agentsSessionEngine } from "../src/ui/documents/agents-session-engine.js";

test("显式技能文本沿原 DocumentSession 版本保存与离场草稿，仅调用专用端点", async () => {
  const path = ".agents/personal/SKILL.md";
  const calls: string[] = [];
  let text = "initial";
  let version = "v1";
  let draft: { text: string; baseVersion: string; savedAt: string; version: string } | null = null;
  const transport: SessionEngine = {
    async call<T>(capability: string, input: unknown): Promise<T> {
      calls.push(capability);
      const value = input as { path: string; text: string; expectedVersion: string; baseVersion: string };
      expect(value.path).toBe(path);
      switch (capability) {
        case "vault.agents.readText":
          return { path, text, version } as T;
        case "vault.agents.saveText":
          expect(value.expectedVersion).toBe(version);
          text = value.text;
          version = "v2";
          return { version } as T;
        case "vault.agents.draft.get":
          return draft as T;
        case "vault.agents.draft.save":
          draft = {
            text: value.text,
            baseVersion: value.baseVersion,
            savedAt: "2026-12-25T00:00:00.000Z",
            version: "draft-v1",
          };
          return { ok: true, version: draft.version } as T;
        default:
          throw new Error("unexpected endpoint");
      }
    },
  };
  const engine = agentsSessionEngine(transport);
  const session = new DocumentSession({
    id: { vaultId: "fixture", path, epoch: 1 },
    engine,
    autosave: () => false,
    pollMs: 0,
  });
  try {
    expect(await session.load()).toBe(true);
    session.setText("confirmed", "plain");
    expect(await session.save()).toBe(true);
    expect(text).toBe("confirmed");
    session.setText("draft-only", "plain");
    expect(await session.flushForExit()).toBe("draft");
    expect(text).toBe("confirmed");
    expect(draft).toMatchObject({ text: "draft-only", baseVersion: "v2" });
    expect(calls).toContain("vault.agents.saveText");
    expect(calls).toContain("vault.agents.draft.save");
    expect(calls.every((name) => name.startsWith("vault.agents."))).toBe(true);
    await expect(engine.call("notes.delete", { path })).rejects.toThrow("不支持");
  } finally {
    session.releaseResources();
  }
});
