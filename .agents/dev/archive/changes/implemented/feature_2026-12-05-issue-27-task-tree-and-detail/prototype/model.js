"use strict";

const ROOT = "@root";
const TODAY = "2026-12-05";
const DEMO_NOW = TODAY + "T12:00";
const ZONE = "Asia/Taipei";
const STORAGE_KEY = "huhu.prototype.issue-27.v1";
const FIELD_LABELS = {
  title: "标题", body: "描述", folderId: "直属分类", tags: "普通标签", startAt: "开始时间", due: "截止日期",
};
const NEW_FIELDS = { title: "", body: "", folderId: ROOT, tags: "", startAt: "", due: "" };
const DEFAULT_FILTER = { type: "", folders: [], tags: [] };
const MAX_TAGS = 20;
const MAX_TAG_LEN = 40;

function initialData(vault) {
  const settings = { mode: "light", theme: "claude", density: "default" };
  if (vault === "empty") {
    return { settings, nextColor: 0, folderSequence: 1, taskSequence: 1, folders: [], tasks: [], reminder: null };
  }
  const folders = [
    ["a", ROOT, "A", 0],
    ["a-a1", "a", "a1", 1],
    ["a-deep", "a-a1", "deep", 2],
    ["a-a2", "a", "a2", 3],
    ["a-a3", "a", "a3", 4],
    ["b", ROOT, "B", 5],
    ["b-a1", "b", "a1", 6],
    ["c", ROOT, "C", 7],
  ].map(([id, parentId, name, color]) => ({ id, parentId, name, color }));
  const task = (id, title, folderId, body, extra = {}) => ({
    id, title: id + " " + title, folderId, body, tags: [], status: "open", type: "human",
    startAt: "", due: "", dependencies: [], comments: [], revision: 1, ...extra,
  });
  return {
    settings,
    nextColor: folders.length, folderSequence: 1, taskSequence: 7,
    folders,
    tasks: [
      task("T1", "整理发布清单", "a", "整理本轮发布的文件、验收证据和版本说明。", { type: "agent", tags: ["发布"], due: "2026-12-07" }),
      task("T2", "核对分类任务卡片", "a-a1", "核对任务在父分类视图中的归属和普通标签。\n提交确认前补齐宽屏和窄屏走查结果。", {
        tags: ["待审"], startAt: "2026-12-04T09:00", due: TODAY, comments: ["先确认父分类里能直接看到子分类任务。"],
      }),
      task("T3", "归档深层任务", "a-deep", "已核对并归档任务清单。", { status: "done", tags: ["待审"], due: TODAY }),
      task("T4", "汇总验收结果", "a-a2", "依赖 B/a1 的复核结论和已完成的归档任务。", { dependencies: ["T3", "T5"], due: "2026-12-08" }),
      task("T5", "复核交付材料", "b-a1", "独立分类中的前置任务。完成后 T4 可以继续。", { tags: ["待审"], due: TODAY }),
      task("T6", "保留交接记录", ROOT, "由外部来源同步，此任务只读。", { readOnly: true, due: TODAY }),
    ],
    reminder: { id: "plan-task-t2", taskId: "T2", revision: 1, enabled: true, at: "2026-12-05T16:30", name: "任务提醒 · 核对分类任务卡片",
      latest: { id: "occ-task-t2-01", at: "2026-12-04T16:30", status: "已发送" },
    },
  };
}

function readData(vault, onError) {
  try {
    const saved = localStorage.getItem(STORAGE_KEY + "." + vault);
    return saved ? JSON.parse(saved) : initialData(vault);
  } catch {
    onError();
    return initialData(vault);
  }
}

function folderPath(folders, id) {
  const path = [];
  while (id !== ROOT) {
    const folder = folders.find((entry) => entry.id === id);
    if (!folder || path.includes(folder)) break;
    path.unshift(folder);
    id = folder.parentId;
  }
  return path;
}

function pathLabel(folders, id, rootLabel = "根目录") {
  return folderPath(folders, id).map(({ name }) => name).join(" / ") || rootLabel;
}

function folderScope(folders, id) {
  const scope = new Set([id]);
  for (const parent of scope) {
    for (const folder of folders) if (folder.parentId === parent) scope.add(folder.id);
  }
  return scope;
}

function tasksInFolder(data, id) {
  const scope = folderScope(data.folders, id);
  return data.tasks.filter((task) => scope.has(task.folderId));
}

function nextTasks(data) {
  return data.tasks.filter((task) => task.status === "open" && !isWaiting(data, task));
}

function waitFor(data, task) {
  return task.dependencies.map((id) => data.tasks.find((candidate) => candidate.id === id))
    .filter((candidate) => candidate && candidate.status !== "done");
}

function isWaiting(data, task) {
  return task.status === "open" && (waitFor(data, task).length > 0 || task.startAt > DEMO_NOW);
}

// Same normalization, validation and limits as packages/contracts/src/tags.ts.
function normalizeTag(raw) {
  if (typeof raw !== "string") return null;
  const tag = raw.normalize("NFC").trim().replace(/^#+/, "").trim();
  if (tag.length < 1 || tag.length > MAX_TAG_LEN || /[\r\n,]/.test(tag)) return null;
  return tag;
}

function parseTags(text) {
  const tags = new Set();
  for (const part of text.split(/[,，、\n]/)) {
    const tag = normalizeTag(part);
    if (tag !== null) tags.add(tag);
    if (tags.size >= MAX_TAGS) break;
  }
  return [...tags];
}

function tagColor(name) {
  let hash = 0;
  for (const char of normalizeTag(name) ?? "") hash = (Math.imul(31, hash) + char.codePointAt(0)) >>> 0;
  return hash % 8;
}

function applyColor(element, slot) {
  if (slot === undefined || slot === null) return;
  element.dataset.colorSlot = slot;
  if (slot < 8) {
    const themeSlot = slot + 1;
    element.style.setProperty("--chip-dot", `var(--tag-${themeSlot})`);
    element.style.setProperty("--chip-ink", `var(--tag-${themeSlot}-text)`);
    element.style.setProperty("--chip-fill", `var(--tag-${themeSlot}-bg)`);
    return;
  }
  // Huhu identity-palette.ts uses the golden-angle hue step after the eight presets.
  const hue = ((slot - 8) * 137.508 + 24) % 360;
  element.style.setProperty("--slot-light", `hsl(${hue} 52% 33%)`);
  element.style.setProperty("--slot-dark", `hsl(${hue} 59% 73%)`);
  element.classList.add("extended-color");
}

function editingFields(task) {
  return {
    title: task.title, body: task.body, folderId: task.folderId,
    tags: task.tags.join(", "), startAt: task.startAt, due: task.due,
  };
}

function validateFields(fields) {
  if (!fields.title.trim()) return { field: "title", message: "请填写任务标题。" };
  return null;
}

function applyFields(task, fields) {
  Object.assign(task, fields, { title: fields.title.trim(), tags: parseTags(fields.tags), revision: task.revision + 1 });
}

function generateTask(data, fields) {
  const task = { id: `T${data.taskSequence++}`, status: "open", type: "human", dependencies: [], comments: [], revision: 0 };
  applyFields(task, fields);
  data.tasks.push(task);
  return task;
}

function graphScope(data, inside, completed) {
  const eligible = completed ? data.tasks : data.tasks.filter(({ status }) => status !== "done");
  const visibleIds = new Set(eligible.map(({ id }) => id));
  const ids = new Set(inside.map(({ id }) => id));
  const edges = eligible.flatMap((task) => task.dependencies
    .filter((before) => visibleIds.has(before) && (ids.has(before) || ids.has(task.id)))
    .map((before) => ({ before, after: task.id })));
  const endpoints = new Set(edges.flatMap(({ before, after }) => [before, after]));
  return {
    nodes: [...inside, ...eligible.filter((task) => endpoints.has(task.id) && !ids.has(task.id))],
    ids,
    edges,
  };
}

function graphLayout({ nodes, edges }) {
  const incoming = new Set(edges.map(({ after }) => after));
  const dependent = new Set(edges.flatMap(({ before, after }) => [before, after]));
  const points = new Map();
  const heights = [0, 0];
  for (const task of [...nodes].sort((a, b) => Number(dependent.has(b.id)) - Number(dependent.has(a.id)))) {
    const lane = incoming.has(task.id) ? 1 : 0;
    points.set(task.id, { x: 14 + lane * 250, y: 14 + heights[lane] * 105 });
    heights[lane] += 1;
  }
  return { points, width: heights[1] ? 478 : 238, height: Math.max(...heights, 1) * 105 + 6 };
}

function matchesFilter(data, task, filter, query) {
  if (filter.type && task.type !== filter.type) return false;
  if (filter.folders.length && !filter.folders.some((id) => folderScope(data.folders, id).has(task.folderId))) return false;
  if (!filter.tags.every((tag) => task.tags.includes(tag))) return false;
  const text = [task.title, task.body, pathLabel(data.folders, task.folderId, "")].join("\n").toLowerCase();
  return query.split(/\s+/).every((term) => text.includes(term));
}

function nextGroups(data, tasks) {
  const labels = ["已逾期", "今天", "7 天内", "以后", "无截止时间"];
  const groups = labels.map(() => []);
  const latestInWeek = "2026-12-12";
  const due = new Map(data.tasks.map((task) => [task.id, task.due]));
  // A ready task may inherit an earlier date from an open dependent.
  for (let pass = 0; pass < data.tasks.length; pass += 1) {
    let changed = false;
    for (const task of data.tasks) {
      if (task.status !== "open" || !due.get(task.id)) continue;
      for (const id of task.dependencies) if (!due.get(id) || due.get(task.id) < due.get(id)) {
        due.set(id, due.get(task.id));
        changed = true;
      }
    }
    if (!changed) break;
  }
  const rank = new Map([[ROOT, 0], ...data.folders.map(({ id }, index) => [id, index + 1])]);
  const sort = (a, b) => (due.get(a.id) || "9999").localeCompare(due.get(b.id) || "9999")
    || rank.get(a.folderId) - rank.get(b.folderId);
  for (const task of [...tasks].sort(sort)) {
    const date = due.get(task.id);
    const group = !date ? 4 : date < TODAY ? 0 : date === TODAY ? 1 : date <= latestInWeek ? 2 : 3;
    groups[group].push(task);
  }
  return groups.map((rows, index) => [labels[index], rows]).filter(([, rows]) => rows.length);
}

function chainWouldCycle(data, tasks) {
  const dependencies = new Map(data.tasks.map((task) => [task.id, new Set(task.dependencies)]));
  tasks.slice(1).forEach((task, index) => dependencies.get(task.id).add(tasks[index].id));
  const finished = new Set();
  const visiting = new Set();
  function visits(id) {
    if (visiting.has(id)) return true;
    if (finished.has(id)) return false;
    visiting.add(id);
    for (const before of dependencies.get(id) ?? []) if (visits(before)) return true;
    visiting.delete(id);
    finished.add(id);
    return false;
  }
  return tasks.some((task) => visits(task.id));
}

function displayDateTime(value) {
  return value.replace("T", " ");
}
