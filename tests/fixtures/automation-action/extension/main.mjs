import { createHash } from "node:crypto";

const noteName = (ref) => `automation-fixture-${createHash("sha256").update(ref).digest("hex")}`;
const allowed = (target) => target.kind === "fixture-object" && (target.id === "first" || target.id === "second");

function effect(operationRef, path) {
  return {
    state: "accepted",
    operationRef,
    domainRef: { kind: "note", id: path },
    safeSummary: "Fixture effect accepted",
  };
}

export function activate(api) {
  api.registerCommand("preflight", async ({ target, probeWrite }, context) => {
    if (probeWrite) await context.call("notes.create", { name: "automation-fixture-preflight-sentinel" });
    return allowed(target)
      ? { kind: "ready", safeSummary: "Fixture target is available" }
      : { kind: "skipped", reason: "unknown fixture target" };
  });

  api.registerCommand("execute", async ({ target, operationRef }, context) => {
    if (!allowed(target)) throw new Error("unknown fixture target");
    const name = noteName(operationRef);
    const body = JSON.stringify({ format: 1, operationRef, target, acceptedCount: 1 });
    const note = await context.call("notes.create", { name, body }, "accept-fixture-effect");
    return effect(operationRef, note.path);
  });

  api.registerCommand("inspect", async ({ operationRef, probeWrite }, context) => {
    if (probeWrite) await context.call("notes.create", { name: "automation-fixture-inspect-sentinel" });
    const path = `${noteName(operationRef)}.md`;
    try {
      const note = await context.call("notes.read", { path });
      const receipt = JSON.parse(note.text);
      if (
        receipt.format !== 1 ||
        receipt.operationRef !== operationRef ||
        receipt.acceptedCount !== 1 ||
        !allowed(receipt.target)
      ) {
        return { kind: "unknown", reason: "receipt does not match the fixture operation" };
      }
      return { kind: "accepted", effect: effect(operationRef, path) };
    } catch (error) {
      if (error?.code === "NOT_FOUND") return { kind: "confirmed-not-accepted", reason: "fixture receipt is absent" };
      return { kind: "unknown", reason: "fixture receipt could not be read" };
    }
  });
}
