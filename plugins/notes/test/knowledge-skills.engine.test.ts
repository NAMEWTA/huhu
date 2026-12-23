import { seedPluginPreferences } from "../../../apps/engine/test/fixtures/plugin-preferences.js";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { CapabilityResult, KnowledgeCapabilityName, KnowledgeCapabilityOutput } from "@huhu/contracts";
import { expect, test } from "vitest";
import { boot, type RunningEngine } from "../../../apps/engine/src/boot.js";
import { mcpRequest, mcpRpc, openMcpSession } from "../../../packages/kernel/test/fixtures/mcp-http.js";
import { createSkillContent, skillDiagnostics } from "../src/engine/knowledge/skill-content.js";
import { durableWait } from "./fixtures/durable-wait.js";

const procedures = [
  "## 适用场景\n校验本地验收工作。",
  "## 环境与前提\n使用隔离测试资料。",
  "## 步骤\n执行一次只读检查。",
  "## 禁用条件\n源记录不可用时停止。",
  "## 验证与成功判据\n核对检查结果完整并归档。",
  "## 失败案例\n输出缺字段时检查数据来源。",
].join("\n\n");

test("skill validation distinguishes the document signature from embedded format characters", () => {
  const id = "skill-workflow";
  const draft = createSkillContent(id, "Workflow", "\uFEFF---\nlicense: MIT\n---\n" + procedures)!;
  expect(draft.startsWith("\uFEFF")).toBe(true);
  expect(skillDiagnostics(draft, id)).toMatchObject({ diagnostics: [], license: "MIT" });
  expect(skillDiagnostics(draft + "\uFEFF", id).diagnostics).toContain("sensitive-data");
  expect(skillDiagnostics(draft.replace("Workflow", "Work\uFEFFflow"), id).diagnostics).toContain("sensitive-data");
});

function success<T>(result: CapabilityResult<T>) {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.data;
}

function desktop(engine: RunningEngine) {
  return async <C extends string>(capability: C, input: object = {}) =>
    engine.dispatcher.call("desktop", {
      capability,
      input,
      requestId: randomUUID(),
      idempotencyKey: randomUUID(),
    }) as Promise<CapabilityResult<C extends KnowledgeCapabilityName ? KnowledgeCapabilityOutput<C> : unknown>>;
}

test(
  "skill approval pins exact bytes while source withdrawal and forgetting hide and clean derivatives",
  { timeout: durableWait(35_000) },
  async () => {
    using tmp = mkdtempDisposableSync(path.join(tmpdir(), "huhu-skills-"));
    const privateText = "Synthetic private original aurora-marker-3f2.";
    writeFileSync(path.join(tmp.path, "Record.md"), privateText);
    seedPluginPreferences(tmp.path, { mcp: true });
    const engine = await boot({ vaultPath: tmp.path, create: true });
    const call = desktop(engine);
    try {
      const scope = { scopeId: "scope-skills", projectId: "skills" };
      const permissions = { recall: true, evidence: true, export: true };
      const source = success(
        await call("knowledge.sources.configure", {
          registration: { kind: "vault", path: "Record.md" },
          scope,
          expectedRevision: "r0",
          permissions,
        }),
      );
      const hit = success(await call("knowledge.search", { query: "aurora-marker", view: "raw" })).hits[0]!;
      const saved = success(
        await call("memory.remember", {
          statement: "We measured the read-only verification workflow",
          type: "experience",
          scope,
          sourceRefs: [hit.ref],
        }),
      );
      const credential = success(await call("access.keys.create", { purpose: "tool", name: "Skills fixture" })) as {
        id: string;
        token: string;
      };
      success(await call("gateway.mcp.update", { enabled: true }));
      const policy = success(await call("knowledge.policy.read"));
      success(
        await call("knowledge.policy.update", {
          expectedRevision: policy.revision,
          grants: [{ subject: "mcp:" + credential.id, scope, purposes: ["recall", "evidence", "export"] }],
        }),
      );
      const resources = { "knowledge.scopes": [scope.scopeId] };
      const preview = success(await call("gateway.policy.preview", { resources })) as {
        revision: number;
        catalogRevision: string;
      };
      success(
        await call("gateway.policy.update", {
          resources,
          expectedRevision: preview.revision,
          catalogRevision: preview.catalogRevision,
        }),
      );
      for (const capability of ["memory.skills.list", "memory.skills.read", "memory.skills.export"])
        success(await call("gateway.update", { capability, exposed: true }));
      const endpoint = "http://127.0.0.1:" + engine.port + "/mcp";
      const session = await openMcpSession(endpoint, credential.token);
      async function external(tool: string, args: object) {
        const response = await mcpRequest(
          endpoint,
          credential.token,
          mcpRpc("tools/call", { name: "memory_skills_" + tool, arguments: args }),
          session,
        );
        expect(response.status).toBe(200);
        const body = (await response.json()) as {
          result: { isError?: boolean; content: { text: string }[]; structuredContent?: { data: unknown } };
        };
        return body.result.isError
          ? { ok: false, error: JSON.parse(body.result.content[0]!.text) }
          : { ok: true, data: body.result.structuredContent?.data };
      }

      expect(
        await call("memory.skills.propose", {
          title: "Secret",
          draft: "-----BEGIN PRIVATE KEY-----",
          experienceRef: saved.ref,
        }),
      ).toMatchObject({ ok: false });
      const draft = success(
        await call("memory.skills.propose", {
          title: "Workflow",
          experienceRef: saved.ref,
          draft: "\uFEFF---\nlicense: MIT\n---\n" + procedures,
        }),
      );
      const skillId = draft.skillId;
      expect(success(await call("memory.skills.list")).skills[0]).toMatchObject({ skillId, state: "draft" });
      expect(await external("list", {})).toMatchObject({ ok: true, data: { skills: [] } });
      expect(await external("read", { skillId })).toMatchObject({ ok: false, error: { code: "NOT_FOUND" } });

      const revision = { skillId, expectedRevision: draft.revision, contentHash: draft.contentHash };
      const approved = success(await call("memory.skills.review", { ...revision, action: "approve" }));
      const approval = { skillId, revision: approved.revision, contentHash: approved.contentHash };
      expect(await external("read", { skillId })).toMatchObject({
        ok: true,
        data: {
          revision: approved.revision,
          contentHash: approved.contentHash,
          content: expect.stringContaining("执行一次只读检查"),
        },
      });
      expect(await external("read", { skillId, edition: "draft" })).toMatchObject({ ok: false });
      const file = path.join(tmp.path, ".huhu/knowledge/skill-drafts", skillId, "SKILL.md");
      const original = readFileSync(file, "utf8");
      expect(original.startsWith("\uFEFF")).toBe(true);
      writeFileSync(file, original.replace("执行一次只读检查", "改用另一流程"));
      const modified = success(await call("memory.skills.read", { skillId, edition: "draft" }));
      expect(modified).toMatchObject({
        content: expect.stringContaining("改用另一流程"),
        reason: "unapproved-edit",
        approved: { contentHash: approved.contentHash },
      });
      expect(
        (await call("memory.skills.review", { ...revision, expectedRevision: modified.revision, action: "approve" }))
          .ok,
      ).toBe(false);
      expect(await external("export", approval)).toMatchObject({
        ok: true,
        data: { files: [{ path: skillId + "/SKILL.md", content: original }] },
      });
      expect(original).not.toContain(privateText);

      const dirty = success(
        await call("memory.skills.update", {
          skillId,
          expectedRevision: modified.revision,
          contentHash: modified.contentHash,
          draft: original + "\n" + privateText,
        }),
      );
      const unsafe = success(
        await call("memory.skills.review", {
          skillId,
          expectedRevision: dirty.revision,
          contentHash: dirty.contentHash,
          action: "approve",
        }),
      );
      expect(
        await call("memory.skills.export", { skillId, revision: unsafe.revision, contentHash: unsafe.contentHash }),
      ).toMatchObject({ ok: false });
      const disabled = success(
        await call("memory.skills.review", {
          skillId,
          expectedRevision: unsafe.revision,
          contentHash: unsafe.contentHash,
          action: "disable",
        }),
      );
      expect(await external("list", {})).toMatchObject({ ok: true, data: { skills: [] } });
      success(
        await call("memory.skills.review", {
          skillId,
          expectedRevision: disabled.revision,
          contentHash: unsafe.contentHash,
          action: "enable",
        }),
      );
      const withdrawn = success(
        await call("knowledge.sources.configure", {
          sourceId: source.sourceId,
          expectedRevision: source.configurationRevision,
          permissions: {},
        }),
      );
      expect(success(await call("memory.skills.list")).skills[0]).toMatchObject({
        state: "suspended",
        reason: "evidence-unavailable",
      });
      expect(await external("read", { skillId })).toMatchObject({ ok: false });
      expect(await external("list", {})).toMatchObject({ ok: true, data: { skills: [] } });

      success(
        await call("knowledge.sources.configure", {
          sourceId: source.sourceId,
          expectedRevision: withdrawn.configurationRevision,
          permissions,
        }),
      );
      expect(success(await call("memory.skills.list")).skills[0]).toMatchObject({
        state: "suspended",
        reason: "evidence-changed",
      });
      const experience = success(await call("knowledge.read", { ref: saved.ref }));
      const forgotten = success(
        await call("memory.forget", { mode: "apply", ref: experience.ref, expectedRevision: experience.revision }),
      );
      expect(forgotten).toMatchObject({ mode: "apply", deletionEpoch: 1 });
      expect(success(await call("memory.skills.list")).skills).toEqual([]);
      expect(await external("read", { skillId })).toMatchObject({ ok: false });
      await expect.poll(() => existsSync(file), { timeout: 10_000 }).toBe(false);
    } finally {
      await engine.shutdown();
    }
  },
);
