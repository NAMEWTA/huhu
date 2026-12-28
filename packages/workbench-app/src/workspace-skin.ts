import { enableFeatureSkin } from "./feature-skin.js";
import style19 from "@huhu/ui/style-parts/workbench-workspace-frames.css?url";
import style26 from "@huhu/ui/style-parts/workbench-workspace-motion.css?url";
import style31 from "@huhu/ui/style-parts/workbench-workspace-page-content.css?url";
import style35 from "@huhu/ui/style-parts/workbench-workspace-settings.css?url";
import style40 from "@huhu/ui/style-parts/workbench-workspace-inputs.css?url";
import style55 from "@huhu/ui/style-parts/workbench-workspace-popovers.css?url";
import style58 from "@huhu/ui/style-parts/workbench-workspace-dialog-layouts.css?url";
import style60 from "@huhu/ui/style-parts/workbench-workspace-tabs.css?url";
import style77 from "@huhu/ui/style-parts/workbench-workspace-quick-actions.css?url";
import style80 from "@huhu/ui/style-parts/workbench-workspace-details.css?url";
import style100 from "@huhu/workbench/style-parts/workbench-workspace-shell.css?url";
import { ensureRendererStyles, type RendererStyleSlot } from "./renderer-style-slots.js";
const slots = [
  [19, style19],
  [26, style26],
  [31, style31],
  [35, style35],
  [40, style40],
  [55, style55],
  [58, style58],
  [60, style60],
  [77, style77],
  [80, style80],
  [100, style100],
] as const satisfies readonly RendererStyleSlot[];
// Only a real selected Vault / authenticated browser imports this module.
export async function installWorkspaceSkin() {
  await ensureRendererStyles(slots);
  enableFeatureSkin(document);
}
