import { errors, isWorkbenchCaller } from "@huhu/contracts";
import type { bindCapability, CapabilityContext, HuhuApi } from "@huhu/kernel";
import { authorizedDisplayEntry, visibleDisplayEntries } from "./display-external.js";
import { noteTools } from "./note-descriptors.js";
import type { NotesService } from "./service.js";

export function registerDisplayCapabilities(api: HuhuApi, svc: NotesService, bind: typeof bindCapability) {
  const { files } = api.vault;
  const displayRulesChanged = () =>
    api.events.publish("entity.changed", { kind: "notes-display-rules", id: "", op: "updated" });
  const directDisplayRules = (c: CapabilityContext) =>
    isWorkbenchCaller(c.caller) && !c.delegatedBy && !c.parentOperationId;
  api.defineCapability(
    bind(noteTools.hiddenGet, (c) => {
      c.signal.throwIfAborted();
      c.assertCapabilityCurrent?.();
      const prefs = svc.displayPreferences();
      if (directDisplayRules(c)) return prefs;
      return {
        kind: "literalPaths" as const,
        version: prefs.version,
        paths: visibleDisplayEntries(c, files, prefs.displayIgnore),
      };
    }),
  );
  api.defineCapability(
    bind(noteTools.hiddenSet, async (c, i) => {
      const current = () => {
        c.signal.throwIfAborted();
        c.assertCapabilityCurrent?.();
      };
      current();
      if (directDisplayRules(c)) {
        if (i.kind !== "displayRules") throw errors.invalidInput("请提交带版本的文件显示规则。");
        const next = await svc.setDisplayRules(i.displayIgnore, i.expectedVersion, current);
        displayRulesChanged();
        return next;
      }
      if (i.kind !== "literalPaths") throw errors.permissionDenied("仅可增删已授权的具体路径。");
      const verify = () => {
        current();
        for (const item of [...i.add, ...i.remove]) {
          const live = authorizedDisplayEntry(c, files, item.path);
          if (live.kind !== item.kind) throw errors.invalidInput("所选条目类型已变化，请刷新。");
        }
      };
      verify();
      const next = await svc.changeDisplayLiterals(i.add, i.remove, i.expectedVersion, verify);
      if (next.version !== i.expectedVersion) displayRulesChanged();
      // Durable external receipts never persist another rule, path list, or workbench text.
      return { kind: "literalPaths" as const, version: next.version };
    }),
  );
}
