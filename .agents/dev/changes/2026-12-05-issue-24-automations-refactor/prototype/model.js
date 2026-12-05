"use strict";

const zone = "Asia/Taipei";
const demoNow = Date.parse("2026-12-05T08:00:00Z");
const dateFormat = new Intl.DateTimeFormat("zh-CN", {
  timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const partsFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const duration = { seconds: 1000, minutes: 60_000, hours: 3_600_000 };
const units = { seconds: "秒", minutes: "分钟", hours: "小时" };
const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const triggerNames = { once: "一次", interval: "每隔", calendar: "按日历", cron: "高级 cron" };
const sourceNames = { tasks: "Tasks", mail: "Mail", notes: "Notes", homecli: "homecli", automations: "自动化", sample: "巡检示例" };
const statusNames = {
  enabled: "已启用", paused: "已暂停", global: "全局暂停", disabled: "来源停用",
  attention: "需处理", busy: "目标忙", unreachable: "目标不可达", done: "一次性已结束",
};
const resultNames = {
  success: ["成功", "success"], failed: ["失败", "danger"], partial: ["部分成功", "warning"],
  accepted: ["已受理", "accent"], running: ["原生运行中", "accent"], unknown: ["待核实", "warning"],
  skipped: ["已跳过", "neutral"], missed: ["错过", "warning"], unchanged: ["无变化", "neutral"],
  changed: ["有变化", "success"], cancelled: ["已取消", "neutral"],
};

const fixtures = {
  tasks: {
    "task-weekly": { name: "周会材料", description: "归纳本周交付、待决事项和下周计划，周一例会前发给项目组。", list: "工作 / 周会", tags: "会议 · 文档" },
    T2: { name: "核对分类任务卡片", description: "核对任务在父分类视图中的归属和普通标签。提交确认前补齐宽屏和窄屏走查结果。", list: "A/a1", tags: "待审", reference: "T2" },
    "task-release": { name: "复核发布清单", description: "检查发布说明、回滚入口和平台产物。", list: "工作 / 发布", tags: "发布" },
  },
  drafts: {
    "draft-weekly": { name: "周报交付确认", account: "项目邮箱 · work@…test", recipients: "y***@…test 等 2 位收件人", version: 7 },
    "draft-followup": { name: "供应商跟进", account: "项目邮箱 · work@…test", recipients: "o***@…test", version: 3 },
  },
  accounts: { "account-work": { name: "项目邮箱", address: "work@…test" } },
};
const objectOptions = (objects) => Object.entries(objects).map(([id, object]) => [id, object.name]);

const actions = {
  "tasks.scan": {
    name: "扫描可派遣任务", plugin: "tasks", objects: [["vault-scan", "当前 Vault · 可派遣任务"]],
    triggers: ["interval", "calendar", "cron"], preflight: "仅派遣符合范围且目标空闲的任务",
    miss: "宽限 30 分钟内仅补最近一次", run: true, creatable: true,
    fields: [{ key: "scope", label: "扫描范围", type: "enum", options: [["ready", "全部可派遣任务"], ["release", "发布清单"]], default: "ready" }],
  },
  "tasks.remind": {
    name: "待办提醒", plugin: "tasks", objects: objectOptions(fixtures.tasks), triggers: ["once"],
    preflight: "任务仍存在且尚未完成", miss: "过期记为错过", creatable: true, fields: [],
  },
  "tasks.dispatch": {
    name: "按模板派遣", plugin: "tasks", objects: [["template-release", "发布检查模板"]],
    triggers: ["calendar", "once", "cron"], preflight: "模板版本有效，目标项目会话可用",
    miss: "过期记为错过", run: true, creatable: true, fields: [],
  },
  "mail.sync": {
    name: "同步邮件", plugin: "mail", objects: objectOptions(fixtures.accounts), triggers: ["interval"],
    preflight: "账户已连接，且已授权同步所选文件夹", miss: "宽限内仅补最近一次",
    run: true, fields: [],
  },
  "mail.send": {
    name: "发送指定版本草稿", plugin: "mail", objects: objectOptions(fixtures.drafts), triggers: ["once"],
    preflight: "账户可用，确认的草稿版本仍有效，且处于有效发送窗口",
    miss: "超出有效窗口记为错过", run: true, creatable: true, confirmObject: "drafts",
    fields: [{ key: "window", label: "有效发送窗口（分钟）", type: "number", min: 1, max: 1440, default: 30 }],
  },
  "homecli.observe": {
    name: "观察会话状态", plugin: "homecli", objects: [["session-release", "发布检查 · Agent 会话"]],
    triggers: ["interval"], preflight: "会话仍可读取", miss: "跳过离线时隙", creatable: true, fields: [],
  },
  "notes.maintenance": {
    name: "知识索引校验", plugin: "notes", objects: [["index-docs", "知识索引 · 资料库"]],
    triggers: ["calendar"], preflight: "当前 Vault 知识索引可用", miss: "跳过离线时隙", fields: [],
  },
  "automations.remind": {
    name: "通用提醒", plugin: "automations", objects: [["inbox", "当前 Vault · 收件箱"]],
    triggers: ["once", "interval", "calendar", "cron"], preflight: "通知或任务服务可用",
    miss: "过期记为错过", run: true, creatable: true,
    fields: [
      { key: "message", label: "提醒内容", type: "text", default: "" },
      { key: "delivery", label: "递送方式", type: "enum", options: [["notification", "通知"], ["task", "新建任务"], ["both", "通知及任务"]], default: "notification" },
    ],
  },
  "sample.check": {
    name: "巡检资料", plugin: "sample", objects: [["resource-reference", "项目资料目录"], ["resource-inbox", "收集目录"]],
    triggers: ["interval", "calendar", "cron"], preflight: "注册模块仍启用且目录可读", miss: "跳过离线时隙",
    run: true, creatable: true,
    fields: [
      { key: "query", label: "检查说明", type: "text", default: "" },
      { key: "severity", label: "提示等级", type: "enum", options: [["info", "信息"], ["warn", "需要注意"]], default: "info" },
    ],
  },
};

const templates = {
  inbox: { label: "收件箱整理提醒", action: "automations.remind", params: { message: "整理本周收件箱中的待办和笔记", delivery: "both" } },
  release: { label: "发布检查派遣", action: "tasks.dispatch", params: {} },
};

const interval = (every, unit = "minutes") => ({ kind: "interval", every, unit });
const once = (at) => ({ kind: "once", at });
const calendar = (repeat = "daily", time = "09:00", start = "2026-12-06", day = 1) => ({ kind: "calendar", repeat, time, start, day });
function defaultTrigger(kind) {
  return ({ once: once("2026-12-07T09:00"), interval: interval(15), calendar: calendar(), cron: { kind: "cron", expression: "0 9 * * 1-5" } })[kind];
}

const initialPlan = (id, title, action, object, trigger, rest = {}) => ({
  id, title, action, object, trigger, kind: "user", revision: 1, intent: "enabled",
  owner: "本机 · studio-linux", params: {}, ...rest,
});
const seedPlans = [
  initialPlan("plan-scan", "Tasks 默认扫描", "tasks.scan", "vault-scan", interval(15), {
    kind: "builtin", revision: 4, defaultTrigger: interval(15), intervalPolicy: { values: [15, 30, 60], unit: "minutes" }, params: { scope: "ready" },
  }),
  initialPlan("plan-task-weekly", "周会材料 · 待办提醒", "tasks.remind", "task-weekly", once("2026-12-07T09:00"), { revision: 2 }),
  initialPlan("plan-task-t2", "任务提醒 · 核对分类任务卡片", "tasks.remind", "T2", once("2026-12-05T16:30")),
  initialPlan("plan-mail-weekly", "周报交付确认 · 定时发信", "mail.send", "draft-weekly", once("2026-12-07T09:30"), { revision: 3, confirmedVersion: 7, params: { window: 30 } }),
  initialPlan("plan-mail-sync", "项目邮箱 · 定时同步", "mail.sync", "account-work", interval(10), {
    kind: "builtin", revision: 2, defaultTrigger: interval(10), intervalPolicy: { min: 1, max: 1440, unit: "minutes" }, owner: "连接 · 项目邮箱",
  }),
  initialPlan("plan-dispatch", "发布检查 · 派遣", "tasks.dispatch", "template-release", calendar("weekly", "10:00", "2026-12-07", 1), { issue: "busy" }),
  initialPlan("plan-observe", "发布会话 · 状态观察", "homecli.observe", "session-release", interval(5), { intent: "paused" }),
  initialPlan("plan-knowledge", "知识索引 · 每日校验", "notes.maintenance", "index-docs", calendar("daily", "23:00"), {
    kind: "builtin", fixedSchedule: true, owner: "Vault · 田野手记",
  }),
  initialPlan("plan-mail-followup", "供应商跟进 · 定时发信", "mail.send", "draft-followup", once("2026-12-04T10:30"), {
    revision: 2, confirmedVersion: 3, params: { window: 30 }, finished: true,
  }),
  initialPlan("plan-rescan", "发布清单 · 自选扫描", "tasks.scan", "vault-scan", interval(60), { issue: "unreachable", params: { scope: "release" } }),
  initialPlan("plan-inbox", "收件箱 · 每周整理", "automations.remind", "inbox", calendar("weekly", "17:00", "2026-12-05", 5), { params: { message: "清点待办", delivery: "notification" } }),
];

function occurrence(id, planId, state, date, extra = {}) {
  const source = seedPlans.find((plan) => plan.id === planId);
  return { id, planId, title: source?.title, revision: source?.revision ?? 1,
    state, planned: date, actual: date, method: "auto", effects: [], ...extra };
}
const seedHistory = [
  occurrence("occ-scan-latest", "plan-scan", "success", "2026-12-05T15:45", { reason: "已检查 4 项任务，Tasks 受理 1 项。", effects: [{ text: "Tasks 已受理 · 派遣 run-scan-104", href: "#tasks/task-release/reminders" }] }),
  occurrence("occ-mail-partial", "plan-mail-weekly", "partial", "2026-12-05T15:10", {
    revision: 2, confirmedVersion: 6, acceptedAt: "2026-12-05T15:10", operation: "outbox-weekly-v6", reason: "1 位已送达，1 位明确未投递。",
    effects: [{ text: "y***@…test · 已送达" }, { text: "l***@…test · 明确未投递" }],
  }),
  occurrence("occ-dispatch-running", "plan-dispatch", "running", "2026-12-05T14:45", { acceptedAt: "2026-12-05T14:46", reason: "Tasks 已受理，等待原生会话结束。", effects: [{ text: "run-release-42 · 查看已派任务", href: "#tasks/task-release/reminders" }] }),
  occurrence("occ-scan-failure", "plan-rescan", "failed", "2026-12-05T14:00", { reason: "目标设备失联，未产生派遣回执。" }),
  occurrence("occ-observe-3", "plan-observe", "unchanged", "2026-12-05T13:55", { reason: "会话仍处于空闲。" }),
  occurrence("occ-observe-2", "plan-observe", "unchanged", "2026-12-05T13:50", { reason: "会话仍处于空闲。" }),
  occurrence("occ-observe-1", "plan-observe", "unchanged", "2026-12-05T13:45", { reason: "会话仍处于空闲。" }),
  occurrence("occ-observe-change", "plan-observe", "changed", "2026-12-05T13:40", { reason: "会话由运行中转为空闲。" }),
  occurrence("occ-task-success", "plan-task-weekly", "success", "2026-12-05T10:00", { revision: 1, reason: "已递送 1 条通知。", effects: [{ text: "通知 notification-041 · 查看周会材料", href: "#tasks/task-weekly/reminders" }] }),
  occurrence("occ-mail-unknown", "plan-mail-followup", "unknown", "2026-12-04T10:30", {
    confirmedVersion: 3, operation: "outbox-followup-v3", reason: "提交确认丢失，等待核对原 Outbox 操作。",
    effects: [{ text: "o***@…test · 投递结果未知" }],
  }),
  occurrence("occ-task-t2-01", "plan-task-t2", "success", "2026-12-04T16:30", { reason: "已发送一条提醒。", effects: [{ text: "查看核对分类任务卡片", href: "#tasks/T2/reminders" }] }),
  occurrence("occ-task-completed", "plan-task-weekly", "skipped", "2026-12-03T09:00", { revision: 1, reason: "当次检查时任务已完成，未递送通知。" }),
];

function freshState() {
  return {
    plans: structuredClone(seedPlans), history: structuredClone(seedHistory),
    filters: { kind: "all", query: "", plugin: "", action: "", status: "" },
    scene: "normal", nextWrite: "normal", globalPaused: false, draftVersion: 7, taskComplete: false,
    reads: "ready", historyPlan: "", page: 1, nextPlan: 1, nextOccurrence: 1, nextIntent: 1,
    selectedPlan: "plan-scan",
  };
}
let state = freshState();

const actionOf = (plan) => actions[plan.action];
const objectName = (plan) => actionOf(plan).objects.find(([id]) => id === plan.object)?.[1] ?? plan.object;
const planById = (id) => state.plans.find((plan) => plan.id === id);
const historyById = (id) => state.history.find((entry) => entry.id === id);
const draftVersion = (id) => id === "draft-weekly" ? state.draftVersion : fixtures.drafts[id]?.version;
const lastOccurrence = (plan) => state.history.find((entry) => entry.planId === plan.id);
const mailAvailable = () => !["mailDisabled", "mailNever"].includes(state.scene);
const readOnly = () => state.scene === "readonly";

function sourceHref(plan) {
  const action = actionOf(plan);
  if (action.plugin === "tasks" && Object.hasOwn(fixtures.tasks, plan.object)) return `#tasks/${plan.object}/reminders`;
  if (action.confirmObject === "drafts") return `#mail/${plan.object}`;
  if (action.plugin === "mail" && Object.hasOwn(fixtures.accounts, plan.object)) return `#mail/${plan.object}`;
  return null;
}

function planStatus(plan) {
  if (actionOf(plan).plugin === "mail" && !mailAvailable()) return "disabled";
  if (plan.finished) return "done";
  if (plan.confirmedVersion && plan.confirmedVersion !== draftVersion(plan.object)) return "attention";
  if (plan.action === "tasks.remind" && plan.object === "task-weekly" && state.taskComplete) return "attention";
  if (plan.issue) return plan.issue;
  if (plan.intent === "paused") return "paused";
  if (state.globalPaused) return "global";
  return "enabled";
}

function statusReason(plan) {
  return ({
    paused: "你已暂停此计划。恢复后从下一次符合条件的时刻开始。",
    global: "当前 Vault 已暂停自动调度。恢复后跳过暂停期间的时隙。",
    disabled: "Mail 插件已停用。保留计划、修订与历史，停用期间不排队补发。",
    attention: plan.confirmedVersion
      ? `计划确认的是草稿 v${plan.confirmedVersion}，当前为 v${draftVersion(plan.object)}。请到 Mail 确认当前版本。`
      : "任务已完成，当前不可递送提醒。",
    busy: "派遣目标正在运行另一任务。当前计划等待目标恢复可用。",
    unreachable: "执行设备当前不可达。请恢复连接后重试。",
    done: "一次性计划已结束。可查看该次发生和原业务结果。",
  })[planStatus(plan)] ?? "";
}

function canRun(plan) {
  return !readOnly() && actionOf(plan).run && !plan.deleted && ["enabled", "global"].includes(planStatus(plan));
}

function visiblePlans() {
  if (state.scene === "empty") return state.plans.filter((plan) => !plan.deleted && plan.added);
  return state.plans.filter((plan) => !plan.deleted && !(state.scene === "mailNever" && actionOf(plan).plugin === "mail"));
}

function timeValue(value) {
  if (!value) return NaN;
  // All editable wall-clock values use the displayed Asia/Taipei fixture timezone.
  return Date.parse(`${value}+08:00`);
}
function timeLabel(value) {
  const instant = typeof value === "number" ? value : timeValue(value);
  return Number.isFinite(instant) ? dateFormat.format(instant) : "—";
}
function timePart(value) {
  const parts = Object.fromEntries(partsFormat.formatToParts(value).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
function scheduleLabel(trigger) {
  if (trigger.kind === "once") return timeLabel(trigger.at);
  if (trigger.kind === "interval") return `每 ${trigger.every} ${units[trigger.unit]}`;
  if (trigger.kind === "cron") return `Cron · ${trigger.expression}`;
  const repeat = { daily: "每天", weekly: `每周${weekdays[trigger.day]}`, monthly: `每月 ${trigger.day} 日` }[trigger.repeat];
  return `${repeat} ${trigger.time}`;
}

function calendarTimes(trigger, count) {
  const dayMs = duration.hours * 24;
  const start = Date.parse(`${trigger.start}T00:00:00Z`);
  const today = Date.parse(`${timePart(demoNow).slice(0, 10)}T00:00:00Z`);
  const times = [];
  for (let day = Math.max(start, today); times.length < count && day < Math.max(start, today) + 400 * dayMs; day += dayMs) {
    const date = new Date(day);
    if (trigger.repeat === "weekly" && date.getUTCDay() !== trigger.day) continue;
    const monthEnd = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    if (trigger.repeat === "monthly" && date.getUTCDate() !== Math.min(monthEnd, trigger.day)) continue;
    const instant = timeValue(`${date.toISOString().slice(0, 10)}T${trigger.time}`);
    if (instant > demoNow) times.push(instant);
  }
  return times;
}

function nextTimes(trigger, count = 3) {
  if (trigger.kind === "once") {
    const at = timeValue(trigger.at);
    return at > demoNow ? [at] : [];
  }
  if (trigger.kind === "interval") {
    const step = trigger.every * duration[trigger.unit];
    return Array.from({ length: count }, (_, i) => (Math.floor(demoNow / step) + 1 + i) * step);
  }
  if (trigger.kind === "calendar") return calendarTimes(trigger, count);
  return new Cron(trigger.expression, { timezone: zone }).nextRuns(count, new Date(demoNow)).map(Number);
}

function nextLabel(plan) {
  return planStatus(plan) === "enabled" ? timeLabel(nextTimes(plan.trigger, 1)[0]) : "—";
}

function sourceObjects(kind, id) {
  return visiblePlans().filter((plan) => actionOf(plan).plugin === kind && plan.object === id);
}

function addRun(plan, method = "manual") {
  const id = `occ-demo-${state.nextOccurrence++}`;
  const actual = method === "manual" ? timePart(demoNow) : plan.trigger.at;
  const isMail = actionOf(plan).confirmObject === "drafts";
  const dispatch = plan.action === "tasks.dispatch" || plan.action === "tasks.scan";
  const common = {
    id, planId: plan.id, title: plan.title, revision: plan.revision, method,
    planned: method === "manual" ? null : plan.trigger.at, actual, effects: [], finishedAt: null,
  };
  const outbox = isMail ? `outbox-${plan.object}-v${plan.confirmedVersion}` : null;
  const oldOperation = outbox && state.history.find((entry) => entry.operation === outbox);
  if (oldOperation) return oldOperation;
  const result = isMail ? {
    state: "accepted", acceptedAt: actual, operation: outbox, confirmedVersion: plan.confirmedVersion,
    reason: "Outbox 已登记原操作，投递结果待返回。", effects: [{ text: "等待逐收件人投递回执" }],
  } : dispatch ? {
    state: "running", acceptedAt: actual, reason: "Tasks 已受理，等待原生会话结束。",
    effects: [{ text: `派遣 run-${id}`, href: "#tasks/task-release/reminders" }],
  } : { state: "success", finishedAt: actual, reason: "已记录本次模拟执行结果。", effects: [{ text: "处理结果已登记" }] };
  const entry = { ...common, ...result };
  state.history.unshift(entry);
  if (isMail && plan.trigger.kind === "once") plan.finished = true;
  return entry;
}

function simulateDue(plan) {
  const status = planStatus(plan);
  if (!["enabled", "attention"].includes(status) || plan.trigger.kind !== "once") return null;
  if (state.history.some((entry) => entry.planId === plan.id && entry.revision === plan.revision && entry.planned === plan.trigger.at)) return null;
  if (status === "attention" || (!actionOf(plan).confirmObject && plan.action === "tasks.remind")) {
    const skipped = status === "attention";
    const href = sourceHref(plan);
    const entry = {
      id: `occ-demo-${state.nextOccurrence++}`, planId: plan.id, title: plan.title, revision: plan.revision,
      method: "auto", planned: plan.trigger.at, actual: plan.trigger.at, state: skipped ? "skipped" : "success",
      reason: skipped ? `${statusReason(plan)} 本次未递送。` : "任务仍可提醒，已记录一条模拟通知。",
      effects: !skipped && href ? [{ text: "通知已递送 · 查看任务", href }] : [],
    };
    state.history.unshift(entry);
    plan.finished = !skipped;
    return entry;
  }
  return addRun(plan, "auto");
}
