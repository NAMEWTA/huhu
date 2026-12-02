// NextTodo folder-look.tsx, folder-color.ts and color.ts at 6d9f93169e39d186b02be752bd1e374c4bd7dcb7.
export const DEFAULT_FOLDER_COLOR = "#2071f3";

export const FOLDER_COLORS = [
  ["red", "红", "#f52027"],
  ["orange", "橙", "#fb7c05"],
  ["amber", "琥珀", "#f1a201"],
  ["yellow", "黄", "#e5d513"],
  ["lime", "草绿", "#96d507"],
  ["green", "绿", "#05b047"],
  ["teal", "青绿", "#0eb09e"],
  ["cyan", "青", "#03b5e4"],
  ["blue", "蓝", DEFAULT_FOLDER_COLOR],
  ["indigo", "靛蓝", "#5e44e6"],
  ["purple", "紫", "#a23de4"],
  ["pink", "粉", "#f43d99"],
  ["brown", "棕", "#8c5c3a"],
  ["gray", "灰", "#868686"],
] as const;

export const FOLDER_ICONS = [
  ["briefcase", "公文包", "Briefcase"],
  ["graduation-cap", "学士帽", "GraduationCap"],
  ["book", "书", "BookOpen"],
  ["pen", "笔", "PenLine"],
  ["file", "文档", "FileText"],
  ["laptop", "笔记本电脑", "Laptop"],
  ["code", "代码", "Code"],
  ["flask", "烧瓶", "FlaskConical"],
  ["calculator", "计算器", "Calculator"],
  ["lightbulb", "灯泡", "Lightbulb"],
  ["target", "靶心", "Target"],
  ["house", "房子", "House"],
  ["cart", "购物车", "ShoppingCart"],
  ["utensils", "餐具", "Utensils"],
  ["coffee", "咖啡", "Coffee"],
  ["shirt", "衣服", "Shirt"],
  ["baby", "婴儿", "Baby"],
  ["paw", "爪印", "PawPrint"],
  ["heart", "心", "Heart"],
  ["gift", "礼物", "Gift"],
  ["dumbbell", "哑铃", "Dumbbell"],
  ["bike", "自行车", "Bike"],
  ["heart-pulse", "心跳", "HeartPulse"],
  ["pill", "药丸", "Pill"],
  ["wallet", "钱包", "Wallet"],
  ["piggy-bank", "存钱罐", "PiggyBank"],
  ["plane", "飞机", "Plane"],
  ["car", "汽车", "Car"],
  ["map-pin", "地点", "MapPin"],
  ["music", "音乐", "Music"],
  ["camera", "相机", "Camera"],
  ["palette", "调色板", "Palette"],
  ["gamepad", "游戏手柄", "Gamepad2"],
  ["star", "星", "Star"],
  ["flag", "旗", "Flag"],
  ["rocket", "火箭", "Rocket"],
  ["trophy", "奖杯", "Trophy"],
  ["wrench", "扳手", "Wrench"],
  ["leaf", "叶子", "Leaf"],
  ["users", "人群", "Users"],
] as const;

export function parseFolderHex(s: string): `#${string}` | null {
  const hex = /^#?([0-9a-f]{6})$/i.exec(s.trim())?.[1];
  return hex ? `#${hex.toLowerCase()}` : null;
}

const presetColors = new Map<string, string>(FOLDER_COLORS.map(([id, , value]) => [id, value]));
const iconIds = new Set<string>(FOLDER_ICONS.map(([id]) => id));

export function normalizeFolderColor(color: string): string | null {
  return presetColors.has(color) ? color : parseFolderHex(color);
}

export function folderColorHex(color: string | null): string | null {
  return color === null ? null : (presetColors.get(color) ?? parseFolderHex(color));
}

export function isFolderIcon(icon: string): boolean {
  return iconIds.has(icon);
}
