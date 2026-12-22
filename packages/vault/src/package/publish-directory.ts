import { lstatSync } from "node:fs";
import { errors, HuhuError } from "@huhu/contracts";
import { renameNoReplace } from "../rename.js";

// Windows can briefly deny moving a newly populated directory. Never replay a
// successful move or switch to a replacing rename. The caller owns cancellation
// and must verify its specific stage again after each wait.
export function* publishDirectory(stage: string, target: string, label: string, stillStaged: () => boolean) {
  for (let attempt = 0; ; attempt++) {
    try {
      renameNoReplace(stage, target, label);
      return;
    } catch (error) {
      if (process.platform !== "win32" || attempt >= 2 || !(error instanceof HuhuError) || error.code !== "INVALID_INPUT") throw error;
      yield 25 * (attempt + 1);
      if (lstatSync(target, { throwIfNoEntry: false })) throw errors.nameConflict(label);
      if (!stillStaged()) throw error;
    }
  }
}
