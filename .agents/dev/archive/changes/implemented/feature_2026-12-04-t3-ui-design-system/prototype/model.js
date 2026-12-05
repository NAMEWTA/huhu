const scenes = {
  home: ["工作台／欢迎", "A05 · 打开命令面板，输入 SSH，使用方向键、Enter 或 Esc。", "House"],
  homecli: ["homecli", "A02、A05、A07 · 打开长标题的会话，切换面板、固定与复制状态，再关掉标签检查焦点。", "SquareTerminal"],
  ssh: ["SSH", "A01、A02、A07 · 比较主机、下拉和搜索的上下边线。进入 SFTP，缩窄后展开主机列表。", "Server"],
  settings: ["设置", "A01、A04、A05 · 查看界面密度，拖动设置内容宽度，并在窄屏打开左侧抽屉。", "Settings"],
  tables: ["运行记录／账本流水", "A01、A04、A07 · 验证双表间距、列宽拖动、五种状态和 199／200／201 阈值。", "Workflow"],
  notes: ["笔记 · 文档阅读", "A01、A04 · 观察表格首末列、中文换行和段落边线。", "NotebookPen"],
  components: ["组件样板", "A02、A05 · 操作真实状态控件，单独放大圆角和接缝，关闭菜单及对话框。", "Blocks"],
  icons: ["图标图谱", "A02、A03 · 用模块筛选并切换命中层。对照可切回现有图。", "SlidersHorizontal"]
};

const modules = [
  ["home", "工作台", "House"], ["notes", "知识库", "NotebookPen"],
  ["tasks", "任务", "ListTodo"], ["inbox", "收件箱", "Inbox"],
  ["ledger", "账本", "BookOpen", "tables"], ["mail", "邮件", "Mail"],
  ["homecli", "homecli", "SquareTerminal"], ["ssh", "SSH", "Server"],
  ["automations", "自动化", "Workflow", "tables"], ["plugins", "插件中心", "Blocks"],
  ["gateway", "能力网关", "Plug"], ["safe", "保险箱", "ShieldCheck"],
  ["versioning", "版本历史", "History"], ["health", "健康中心", "HeartPulse"],
  ["settings", "设置", "Settings"],
];

const moduleSamples = {
  tasks: ["检查东港访问记录并归档现场测量照片", "整理计划：接收回执并核对负责人", "完成"],
  inbox: ["来自浏览器的资料：上下游命名与间距记录", "抄送到项目核验列表的会议信息", "归档"],
  mail: ["海岸踏查 · 星期五行程与经费确认", "现场设备借用清单（含安全说明）", "回复"],
  plugins: ["笔记", "版本历史", "查看设置"],
  gateway: ["MCP · 工作台能力", "CLI · 命令入口", "查看详情"],
  safe: ["测试条目 · 设备凭据", "测试条目 · Vault 备份", "锁定"],
  versioning: ["同步成功 · 增补现场踏查记录", "工作副本 · 更新账本筛选条件", "查看差异"],
  health: ["系统状态 · 本地引擎可用", "事件日志 · Vault 已打开", "查看诊断"],
};

const sessions = [
  ["review", "设计系统 · 核对工作台与移动端设定分组的共同边线", "codex", "12 分钟前"],
  ["notes", "田野手记 · 整理东港水位与观测设备清单", "claude", "09:42"],
  ["terminal", "Shell · /home/wta/projects/田野手记", "shell", "昨天"],
];
const projectPath = "/home/wta/projects/田野手记/workbench-ui-review";
const autoNames = ["备份 Vault 的索引与同步状态", "汇总待办事项与邮件回执", "同步东港调查照片的日期索引", "更新项目提醒与收件箱"];
const amountNames = ["交通 · 东港现场通勤", "资料采购 · 存储介质与离线备份", "调研经费 · 第二批入账", "设备维护 · 移动采样电源"];
const tableStates = [["normal","正常"],["empty","空"],["loading","加载"],["error","失败"],["filtered","筛选无结果"]];
const densityOptions = [["standard","默认"],["compact","紧凑"],["touch","触摸"]];
const settingsTabs = registry.filter(([group]) => group === "设置");
const copyMarks = { idle: "Copy", pending: "LoaderCircle", success: "Check", error: "Copy" };
const initialPreferences = { theme: "vercel", mode: "light", density: "standard", size: "14", width: "auto", version: "compare", reduced: false, measure: false };

function initialState() {
  return {
    preferences: { ...initialPreferences }, active: "home", shellTabs: ["home"],
    homecli: { tabs: ["review", "terminal"], active: "review", pinned: [], expanded: true, left: true, bottom: false, right: false, focus: false, copy: "idle", copyFail: false },
    ssh: { host: "东港采样主机", files: false, sidebar: true, query: "" },
    settings: { selected: "外观", failure: false, message: "", width: 720, mode: "system", examples: {} },
    table: { state: "normal", count: 4, query: "", selected: "" },
    atlas: { group: "全部", hits: true },
    sample: { selected: false, saving: "", forceError: false, room: "all" },
  };
}

function reduce(state, action) {
  switch (action.type) {
    case "reset":
      return initialState();
    case "preference":
      return { ...state, preferences: { ...state.preferences, ...action.values } };
    case "navigate": {
      const { key } = action;
      return { ...state, active: key, shellTabs: state.shellTabs.includes(key) ? state.shellTabs : [...state.shellTabs, key] };
    }
    case "close-shell": {
      const index = state.shellTabs.indexOf(action.key);
      const shellTabs = state.shellTabs.filter((key) => key !== action.key);
      return { ...state, shellTabs, active: state.active === action.key ? (shellTabs[index] ?? shellTabs.at(-1) ?? "home") : state.active };
    }
    case "close-session": {
      const index = state.homecli.tabs.indexOf(action.key);
      const tabs = state.homecli.tabs.filter((key) => key !== action.key);
      return { ...state, homecli: { ...state.homecli, tabs, active: state.homecli.active === action.key ? (tabs[index] ?? tabs.at(-1) ?? "") : state.homecli.active } };
    }
    case "open-session": {
      const tabs = state.homecli.tabs.includes(action.key) ? state.homecli.tabs : [...state.homecli.tabs, action.key];
      return { ...state, homecli: { ...state.homecli, tabs, active: action.key } };
    }
    case "pin": {
      const pinned = state.homecli.pinned.includes(action.key)
        ? state.homecli.pinned.filter((key) => key !== action.key) : [...state.homecli.pinned, action.key];
      return { ...state, homecli: { ...state.homecli, pinned } };
    }
    case "update":
      return { ...state, [action.area]: { ...state[action.area], ...action.values } };
    default:
      return state;
  }
}

function moduleInfo(key) {
  const mod = modules.find(([id]) => id === key);
  return mod ? [mod[1], mod[2], mod[3] || key] : [scenes[key][0], scenes[key][2], key];
}

