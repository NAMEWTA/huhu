import { validateWorkspacePackage } from "@huhu/plugin-homecli/engine";
import { validateMailPackage } from "@huhu/plugin-mail/engine";
import { prepareKnowledgeRestore } from "@huhu/plugin-notes/engine";
import { validateSafePackage } from "@huhu/plugin-safe/engine";
import { importPackage } from "@huhu/vault";
import { checkEmptyTarget, type OpenFailure } from "./vault-session.js";

/** 导入数据包到空目录；失败不留文件（importPackage 保证）。 */
export function importPackageTo(zipPath: string, target: string): OpenFailure | null {
  const bad = checkEmptyTarget(target);
  if (bad) return bad;
  try {
    importPackage(zipPath, target, {
      regenerateId: true,
      prepareStaging: (files) => prepareKnowledgeRestore(files, undefined, false),
      validateStaging(files, restored) {
        validateSafePackage(files);
        validateMailPackage(files, restored);
        validateWorkspacePackage(files, restored);
      },
    });
    return null;
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return { ok: false, code: err.code ?? "INVALID_INPUT", message: err.message ?? String(e) };
  }
}
