import { expect, test } from "vitest";
import { sshCapabilityDescriptors as registry } from "../src/engine/capabilities.js";

function expectRegisteredOnce(
  group: Record<string, { name: string }>,
  before: keyof typeof registry,
  after: keyof typeof registry,
) {
  const names = Object.keys(registry);
  const start = names.indexOf(before);
  const end = names.indexOf(after);
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  expect(names.slice(start + 1, end)).toEqual(Object.keys(group));
  for (const [key, descriptor] of Object.entries(group)) {
    expect(registry[key as keyof typeof registry]).toBe(descriptor);
    expect(Object.values(registry).filter((item) => item.name === descriptor.name)).toHaveLength(1);
  }
}

test("the registered file contracts retain the private workbench and host resource boundaries", () => {
  expect(registry.fileSessionsLocalList).toMatchObject({ desktopOnly: true, exposable: false, defaultExposed: false });
  expect(registry.transferList).toMatchObject({
    scope: "read",
    exposable: true,
    resourceGuarded: "ssh.hosts",
    defaultExposed: false,
  });
  expect(registry.archiveRun).toMatchObject({
    desktopOnly: true,
    risk: "high",
    idempotency: "handler",
    timeoutMs: 120_000,
  });
  expect(registry.fileSessionsList.input.safeParse({}).success).toBe(true);
  expect(registry.fileSessionsList.input.safeParse({ fileSessionId: "not-a-session" }).success).toBe(false);
  expect(registry.fileSessionsClose.output.safeParse({ ok: true }).success).toBe(true);
  expect(registry.fileSessionsClose.output.safeParse({ ok: false }).success).toBe(false);
});

test("archive and queued transfer contracts have a single owner in their original registration order", async () => {
  const { sshArchiveTransferDescriptors } = await import("../src/engine/archive-transfer-capabilities.js");
  expectRegisteredOnce(sshArchiveTransferDescriptors, "forwardRunsStop", "workspaceRunsList");
});

test("file session and SFTP contracts have a single owner in their original registration order", async () => {
  const { sshFileSessionDescriptors } = await import("../src/engine/file-session-capabilities.js");
  expectRegisteredOnce(sshFileSessionDescriptors, "auditList", "shellsOpen");
});
