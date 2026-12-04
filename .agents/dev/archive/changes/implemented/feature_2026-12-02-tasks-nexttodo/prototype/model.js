/* Isolated fixture for the Change prototype. Times in the model are wall times in Asia/Taipei. */
const TodoModel = (() => {
  const initialTime = "2026-12-02T10:00";
  const folder = (id, name, parent, icon, color, order) => ({ id, name, parent, icon, color, order });
  function task(id, title, folderId, fields = {}) {
    return {
      id,
      title,
      folderId,
      body: "",
      tags: [],
      due: "",
      start: "",
      earliest: "",
      before: [],
      type: "human",
      source: "工作台",
      done: "",
      dispatch: "none",
      prior: "",
      configured: true,
      history: [],
      reminders: [],
      comments: [],
      order: 1,
      ...fields,
    };
  }
  function seed() {
    return {
      now: initialTime,
      serial: 100,
      readOnly: false,
      failWrite: false,
      loadState: "ready",
      folders: [
        folder("work", "工作", null, "Briefcase", "blue", 1),
        folder("site", "网站改版", "work", "Laptop", "green", 1),
        folder("review", "周报", "work", "FileText", "blue", 2),
        folder("study", "学习", null, "BookOpen", "purple", 2),
        folder("life", "生活", null, "Coffee", "amber", 3),
        folder("ideas", "灵感", "study", "Lightbulb", "amber", 1),
      ],
      tasks: [
        task("receipt", "报销十一月的差旅费", "life", { due: "2026-12-01", body: "核对发票金额，把回执存进账本。" }),
        task("copy", "核对首页文案", "site", {
          body: "核对导航、首页首屏和行动按钮的文字。\n\n参照 [[首页文案.md]]，确认后交给 Agent 生成预览。",
          tags: ["发布"],
          order: 1,
        }),
        task("preview", "生成首页预览", "site", {
          before: ["copy"],
          due: "2026-12-02",
          type: "agent",
          tags: ["发布"],
          body: "根据确认后的文案生成首页预览并返回链接。",
          order: 2,
        }),
        task("publish", "发布预览链接", "site", {
          before: ["preview"],
          due: "2026-12-05",
          order: 3,
          body: "把预览链接发给评审同事。",
        }),
        task("minutes", "整理评审纪要", "review", {
          due: "2026-12-02",
          type: "agent",
          dispatch: "running",
          history: ["09:18　Agent 已接收输入"],
          body: "按议题归纳反馈，交付 Markdown 摘要。",
          tags: ["复盘"],
          source: "自动化",
        }),
        task("slides", "准备周五的读书分享", "study", {
          due: "2026-12-04",
          source: "外部 CLI",
          body: "选两段摘录，写下讨论题。",
          tags: ["阅读"],
        }),
        task("walk", "安排周末徒步路线", "life", { due: "2026-12-06", body: "查路线、集合点和返程时间。", order: 2 }),
        task("winter", "整理冬季阅读清单", "study", { due: "2026-12-15", order: 3 }),
        task("old", "归档访谈素材", "site", {
          done: "2026-12-01T16:20",
          due: "2026-12-01",
          order: 4,
          body: "原始录音已经归档。",
        }),
        task("desk", "整理桌面的收件", "review", { source: "收件箱", order: 3 }),
        task("timer", "预约后续复盘", "review", { start: "2026-12-03T09:00", due: "2026-12-09", order: 4 }),
        task("unknown", "核实外部数据更新", "work", {
          type: "agent",
          dispatch: "unknown",
          earliest: "",
          order: 6,
          body: "核对供应方给出的差异。",
          history: ["09:42　发送后失去连接，等待原回执"],
        }),
      ],
    };
  }
  const get = (s, id) => s.tasks.find((t) => t.id === id);
  const getFolder = (s, id) => s.folders.find((f) => f.id === id);
  const nextId = (s) => "example-" + ++s.serial;
  const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const byOrder = (a, b) => a.order - b.order || compare(a.id, b.id);
  const children = (s, id) => s.folders.filter((f) => f.parent === id).sort(byOrder);
  function ancestors(s, id) {
    const chain = [];
    for (let f = getFolder(s, id); f && !chain.includes(f); f = getFolder(s, f.parent)) chain.unshift(f);
    return chain;
  }
  const path = (s, id) =>
    ancestors(s, id)
      .map((f) => f.name)
      .join(" / ") || "根目录";
  const within = (s, id, root) => root === null || ancestors(s, id).some((f) => f.id === root);
  const folderTree = (s, root = null) => children(s, root).flatMap((f) => [f, ...folderTree(s, f.id)]);
  const nextTasks = (s, id) => s.tasks.filter((t) => t.before.includes(id));
  function whyWait(s, t) {
    const waiting = t.before.filter((id) => !get(s, id)?.done);
    const timed = !!t.start && t.start > s.now;
    return { waiting, timed, ready: !t.done && !waiting.length && !timed };
  }
  const ready = (s, t) => whyWait(s, t).ready;
  function descendants(s, t, onlyOpen = true) {
    const seen = new Set(),
      todo = nextTasks(s, t.id).slice();
    while (todo.length) {
      const n = todo.shift();
      if (seen.has(n.id) || (onlyOpen && n.done)) continue;
      seen.add(n.id);
      todo.push(...nextTasks(s, n.id));
    }
    return [...seen].map((id) => get(s, id));
  }
  function effective(s, t) {
    const after = descendants(s, t)
      .filter((n) => n.due)
      .sort((a, b) => compare(a.due, b.due) || compare(a.id, b.id))[0];
    return after && (!t.due || after.due < t.due) ? after : t;
  }
  function unlocks(s, t) {
    return nextTasks(s, t.id).filter(
      (n) => !n.done && (!n.start || n.start <= s.now) && n.before.every((id) => id === t.id || !!get(s, id)?.done),
    );
  }
  function step(s, t) {
    if (!t.before.length && !nextTasks(s, t.id).length) return "";
    const length = (row, parents) => {
      const near = parents ? row.before.map((id) => get(s, id)).filter(Boolean) : nextTasks(s, row.id);
      return 1 + Math.max(0, ...near.map((other) => length(other, parents)));
    };
    const depth = length(t, true);
    return depth + "/" + (depth + length(t, false) - 1);
  }
  function plusDay(day, n) {
    const date = new Date(day + "T12:00:00Z");
    date.setUTCDate(date.getUTCDate() + n);
    return date.toISOString().slice(0, 10);
  }
  function bucket(s, t) {
    const day = s.now.slice(0, 10),
      due = effective(s, t).due;
    if (!due) return "无截止时间";
    if (due < day) return "已逾期";
    if (due === day) return "今天";
    return due <= plusDay(day, 7) ? "7 天内" : "以后";
  }
  const groups = ["已逾期", "今天", "7 天内", "以后", "无截止时间"];
  function treeOrder(s, a, b) {
    const folders = [null, ...folderTree(s).map((f) => f.id)];
    return folders.indexOf(a.folderId) - folders.indexOf(b.folderId) || byOrder(a, b);
  }
  function sortedNext(s) {
    return s.tasks
      .filter((t) => ready(s, t))
      .sort((a, b) => compare(effective(s, a).due || "9999", effective(s, b).due || "9999") || treeOrder(s, a, b));
  }
  function ordered(s, rows) {
    const all = s.tasks.slice().sort((a, b) => treeOrder(s, a, b));
    const seen = new Set(),
      result = [],
      member = new Set(rows.map((t) => t.id));
    function visit(t) {
      if (!t || seen.has(t.id)) return;
      seen.add(t.id);
      t.before
        .map((id) => get(s, id))
        .filter(Boolean)
        .sort((a, b) => treeOrder(s, a, b))
        .forEach(visit);
      if (member.has(t.id)) result.push(t);
    }
    all.filter((t) => member.has(t.id)).forEach(visit);
    return result;
  }
  function link(s, before, after) {
    const a = get(s, before),
      b = get(s, after);
    if (!a || !b) throw Error("关联的任务已不存在。");
    if (b.before.includes(a.id)) return;
    function route(node, seen) {
      if (node.id === a.id) return [node.title];
      if (seen.has(node.id)) return null;
      seen.add(node.id);
      for (const n of nextTasks(s, node.id)) {
        const found = route(n, seen);
        if (found) return [node.title, ...found];
      }
      return null;
    }
    const loop = route(b, new Set());
    if (loop) throw Error("会形成循环：" + [a.title, ...loop].join(" → "));
    b.before.push(a.id);
  }
  const dispatchLabel = {
    none: "未派发",
    pending: "待派发",
    sending: "发送中",
    unknown: "待核实",
    running: "已派发",
    result: "已返回结果",
    failed: "执行失败",
    blocked: "未送达",
  };
  function eligibility(s, t) {
    if (t.type !== "agent") return "人工任务";
    if (t.done) return "任务已完成";
    const wait = whyWait(s, t);
    if (wait.waiting.length) return "等待前置";
    if (wait.timed) return "未到可做时间";
    if (t.earliest && t.earliest > s.now) return "未到最早派发时间";
    if (t.prior) return "上一版输入仍占用任务";
    if (t.dispatch !== "none") return dispatchLabel[t.dispatch];
    return t.configured ? "可派发" : "缺少执行配置";
  }
  function copyName(s, original, parent) {
    let name = original,
      suffix = 0;
    while (children(s, parent).some((f) => f.name === name))
      name = original + " 副本" + (++suffix > 1 ? " " + suffix : "");
    return name;
  }
  function copyFolder(s, id, parent, name) {
    const original = getFolder(s, id);
    const group = [original, ...folderTree(s, id)];
    const folderIds = new Map(group.map((f) => [f.id, nextId(s)]));
    if (!name || /[\\/]/.test(name)) throw Error("请输入不含路径分隔符的名称。");
    if (children(s, parent).some((f) => f.name === name)) throw Error("目标已有同名文件夹。");
    const rows = s.tasks.filter((t) => folderIds.has(t.folderId));
    const taskIds = new Map(rows.map((t) => [t.id, nextId(s)]));
    for (const f of group)
      s.folders.push({
        ...f,
        id: folderIds.get(f.id),
        parent: f.id === id ? parent : folderIds.get(f.parent),
        name: f.id === id ? name : f.name,
        order: f.id === id ? Math.max(0, ...children(s, parent).map((n) => n.order)) + 1 : f.order,
      });
    for (const t of rows)
      s.tasks.push(
        task(taskIds.get(t.id), t.title, folderIds.get(t.folderId), {
          body: t.body,
          tags: [...t.tags],
          due: t.due,
          start: t.start,
          earliest: t.earliest,
          type: t.type,
          order: t.order,
          configured: t.configured,
          before: t.before.filter((b) => taskIds.has(b)).map((b) => taskIds.get(b)),
        }),
      );
    if (original.parent === parent) {
      const peers = children(s, parent).filter((f) => f.id !== folderIds.get(id));
      peers.splice(peers.indexOf(original) + 1, 0, getFolder(s, folderIds.get(id)));
      peers.forEach((f, i) => (f.order = i + 1));
    }
    return folderIds.get(id);
  }
  function removeTasks(s, ids) {
    s.tasks = s.tasks.filter((t) => !ids.has(t.id));
    s.tasks.forEach((t) => {
      t.before = t.before.filter((id) => !ids.has(id));
    });
  }
  return {
    seed,
    task,
    get,
    getFolder,
    nextId,
    children,
    ancestors,
    path,
    within,
    folderTree,
    nextTasks,
    whyWait,
    ready,
    descendants,
    effective,
    unlocks,
    step,
    plusDay,
    bucket,
    groups,
    sortedNext,
    ordered,
    link,
    dispatchLabel,
    eligibility,
    copyName,
    copyFolder,
    removeTasks,
  };
})();
