// NextTodo folder-look.tsx at 6d9f93169e39d186b02be752bd1e374c4bd7dcb7.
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

const iconIds = new Set<string>(FOLDER_ICONS.map(([id]) => id));

export function isFolderIcon(icon: string): boolean {
  return iconIds.has(icon);
}
