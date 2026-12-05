import { identityColor } from "@huhu/ui";
import {
  Baby,
  Bike,
  BookOpen,
  Briefcase,
  Calculator,
  Camera,
  Car,
  Code,
  Coffee,
  Dumbbell,
  FileText,
  FlaskConical,
  Flag,
  Folder,
  FolderOpen,
  Gamepad2,
  GraduationCap,
  Gift,
  Heart,
  HeartPulse,
  House,
  Laptop,
  Leaf,
  Lightbulb,
  MapPin,
  Music,
  Palette,
  PawPrint,
  PenLine,
  Pill,
  PiggyBank,
  Plane,
  Rocket,
  Shirt,
  ShoppingCart,
  Star,
  Target,
  Trophy,
  Users,
  Utensils,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { FOLDER_ICONS } from "../shared/folder-look.js";

const ICONS: Record<(typeof FOLDER_ICONS)[number][2], LucideIcon> = {
  Briefcase,
  GraduationCap,
  BookOpen,
  PenLine,
  FileText,
  Laptop,
  Code,
  FlaskConical,
  Calculator,
  Lightbulb,
  Target,
  House,
  ShoppingCart,
  Utensils,
  Coffee,
  Shirt,
  Baby,
  PawPrint,
  Heart,
  Gift,
  Dumbbell,
  Bike,
  HeartPulse,
  Pill,
  Wallet,
  PiggyBank,
  Plane,
  Car,
  MapPin,
  Music,
  Camera,
  Palette,
  Gamepad2,
  Star,
  Flag,
  Rocket,
  Trophy,
  Wrench,
  Leaf,
  Users,
};
const byId = new Map<string, LucideIcon>(FOLDER_ICONS.map(([id, , name]) => [id, ICONS[name]]));

/** 分类图标与颜色（外观来自分类自身；根目录用打开的文件夹）。颜色只作用于图标，名称和计数保持主题文字色。 */
export function FolderGlyph({ icon, colorSlot = null, root = false, size = 14 }: { icon?: string | null; colorSlot?: number | null; root?: boolean; size?: number }) {
  const Icon = root ? FolderOpen : ((icon ? byId.get(icon) : undefined) ?? Folder);
  let style: CSSProperties | undefined;
  if (colorSlot !== null) {
    if (colorSlot < 8) style = { "--tasks-folder-ink-light": `var(--tag-${colorSlot + 1}-text)` } as CSSProperties;
    else {
      const [, light, dark] = identityColor(colorSlot);
      style = { "--tasks-folder-ink-light": light, "--tasks-folder-ink-dark": dark } as CSSProperties;
    }
  }
  return (
    <span className="tasks-folder-glyph" style={style} aria-hidden>
      <Icon size={size} />
    </span>
  );
}
