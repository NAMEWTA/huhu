import { errors, isWorkbenchCaller } from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import type { FileHistory } from "./history.js";
import { allowToolPath, assertToolPath } from "./repo.js";

/** An explicit selection on the existing history.read authority. Resolve the actual historical path on the server. */
export async function readSelectedNoteCheckpoint(
  context: CapabilityContext,
  root: string,
  history: FileHistory,
  path: string,
  id: string,
) {
  if (!isWorkbenchCaller(context.caller) || context.delegatedBy) throw errors.capabilityNotExposed("history.read");
  const unavailable = () => errors.notFound("此文件的所选版本不再可读");
  const check = (p: string) => {
    context.signal.throwIfAborted();
    context.assertCapabilityCurrent?.();
    const guard = context.currentKnowledge?.() ?? context.knowledge;
    if (
      !allowToolPath(p) ||
      !history.canReference(p) ||
      (guard ? !guard.allowPath(p, "evidence") : context.caller !== "desktop")
    )
      throw unavailable();
    return assertToolPath(root, p);
  };
  const locate = async () => {
    const rel = check(path);
    const entry = (await history.timeline(rel)).find((e) => e.id === id);
    if (!entry) throw unavailable();
    check(path);
    check(entry.path);
    return entry;
  };
  const entry = await locate();
  const text = await history.read(entry);
  const end = await locate();
  if (entry.path !== end.path || !history.canRecord(entry.path, Buffer.from(text))) throw unavailable();
  return { text };
}
