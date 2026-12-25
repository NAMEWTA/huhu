import { createHash } from "node:crypto";

/** @typedef {{kind:string,id:string}} FixtureTarget */
/**
 * @typedef {{
 *   preflight:{target:FixtureTarget,params:Record<string,never>,probeWrite?:boolean},
 *   execute:{target:FixtureTarget,params:Record<string,never>,operationRef:string},
 *   inspect:{operationRef:string,probeWrite?:boolean}
 * }} FixtureCommandArguments
 */
/**
 * Host-script sends actual delegated capability data, not a statically promised result.
 * @typedef {{call:{
 *   (capability:"notes.create",input:{name:string,body?:string},step?:string):Promise<unknown>;
 *   (capability:"notes.read",input:{path:string}):Promise<unknown>
 * }}} FixtureContext
 */
/**
 * The three input shapes above mirror this synthetic extension's manifest.
 * @typedef {{registerCommand:<K extends keyof FixtureCommandArguments>(
 *   id:K, handler:(args:FixtureCommandArguments[K],context:FixtureContext)=>Promise<unknown>
 * )=>void}} FixtureApi
 */
/** @param {string} ref */
const noteName = (ref) => `automation-fixture-${createHash("sha256").update(ref).digest("hex")}`;
/** @param {unknown} target */
const allowed = (target) => {
  if (target === undefined || target === null) throw new Error("missing fixture target");
  return (
    typeof target === "object" &&
    "kind" in target &&
    "id" in target &&
    target.kind === "fixture-object" &&
    (target.id === "first" || target.id === "second")
  );
};

/**
 * @param {string} operationRef
 * @param {string} path
 */
function effect(operationRef, path) {
  return {
    state: "accepted",
    operationRef,
    domainRef: { kind: "note", id: path },
    safeSummary: "Fixture effect accepted",
  };
}

/** @param {FixtureApi} api */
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
    if (typeof note !== "object" || note === null || !("path" in note) || typeof note.path !== "string")
      throw new Error("missing actual fixture note path");
    return effect(operationRef, note.path);
  });

  api.registerCommand("inspect", async ({ operationRef, probeWrite }, context) => {
    if (probeWrite) await context.call("notes.create", { name: "automation-fixture-inspect-sentinel" });
    const path = `${noteName(operationRef)}.md`;
    try {
      const note = await context.call("notes.read", { path });
      if (typeof note !== "object" || note === null || !("text" in note) || typeof note.text !== "string")
        throw new Error("missing actual fixture receipt text");
      /** @type {unknown} */
      const receipt = JSON.parse(note.text);
      if (receipt === null) throw new Error("missing fixture receipt");
      if (
        typeof receipt !== "object" ||
        !("format" in receipt) ||
        receipt.format !== 1 ||
        !("operationRef" in receipt) ||
        receipt.operationRef !== operationRef ||
        !("acceptedCount" in receipt) ||
        receipt.acceptedCount !== 1 ||
        !allowed("target" in receipt ? receipt.target : undefined)
      ) {
        return { kind: "unknown", reason: "receipt does not match the fixture operation" };
      }
      return { kind: "accepted", effect: effect(operationRef, path) };
    } catch (error) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "NOT_FOUND")
        return { kind: "confirmed-not-accepted", reason: "fixture receipt is absent" };
      return { kind: "unknown", reason: "fixture receipt could not be read" };
    }
  });
}
