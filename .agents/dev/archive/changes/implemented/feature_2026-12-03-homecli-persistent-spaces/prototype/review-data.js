"use strict";

// Local examples for the design review. All paths are relative to the selected source.
const vaultExample = { key: "vault:research", title: "研究笔记", root: "/vaults/research", branch: "main", vault: true };
const changeNames = { M: "修改", A: "新增", D: "删除", R: "重命名", U: "冲突" };
const projectColors = [
  ["靛蓝", "#385ca0", "#94b7ff"], ["紫藤", "#805498", "#d2a6ee"],
  ["赭石", "#856020", "#e4bf72"], ["青绿", "#237365", "#78cbbb"],
  ["莓红", "#9b4868", "#eb9dbb"], ["松绿", "#537332", "#accb82"],
  ["陶橙", "#a45134", "#efa588"], ["石青", "#367084", "#80c3d6"],
];
function spaceColor(slot) {
  if (slot < projectColors.length) return projectColors[slot];
  const hue = ((slot - projectColors.length) * 137.508 + 24) % 360;
  return [`色号 ${slot + 1}`, `hsl(${hue} 52% 33%)`, `hsl(${hue} 59% 73%)`];
}
function spaceMark(s, open) {
  const [name, light, dark] = spaceColor(s.colorSlot);
  return `<span class="space-mark" title="${esc(name)}" style="--space-light:${light};--space-dark:${dark}">${icon(open ? "FolderOpen" : "Folder")}</span>`;
}
function workContext(s) {
  const w = selectedCheckout(s);
  return { key: JSON.stringify([s.host, s.id, w.root]), title: s.name, root: w.root, branch: w.branch, machine: hostById(s.host).name, project: s.id };
}
function item(path, before, after, extra = {}) {
  return { path, before, after, status: before === null ? "A" : after === null ? "D" : "M", ...extra };
}
function workChanges(c) {
  if (!c.branch || c.project === "atlas") return [];
  return c.branch === "main"
    ? [item("README.md", "# " + c.title, "# " + c.title + "\n开发环境使用 main。")]
    : [
        item("src/workspace.ts", 'export const view = "tabs";', 'export const view = "panes";'),
        item("src/ui/Pane.tsx", null, 'export const title = "当前工作树";'),
        item("README.md", "# " + c.title, "# " + c.title + "\n当前工作树 " + c.branch),
      ];
}
function workFiles(c) {
  if (!c.branch) return [];
  const entries = [
    { path: "docs", dir: true },
    { path: "README.md", text: "# " + c.title + "\n\n" + c.machine + " · " + c.branch + "\n" + c.root },
    { path: "package.json", text: JSON.stringify({ name: c.project, private: true, worktree: c.branch }, null, 2) },
    { path: ".gitignore", text: "dist/\nnode_modules/" },
    { path: "src/workspace.ts", text: c.branch === "main" ? 'export const view = "single";' : 'export const view = "panes";' },
    { path: "src/ui/index.ts", text: 'export const checkout = ' + JSON.stringify(c.branch) + ";" },
    { path: "assets/mark.png", binary: true },
  ];
  if (c.branch !== "main") entries.push({ path: "src/ui/Pane.tsx", text: 'export const title = "当前工作树";' });
  for (const edited of workChanges(c)) {
    const file = entries.find(e => e.path === edited.path);
    if (file && edited.after != null) file.text = edited.after;
  }
  return entries;
}
function vaultChanges(group) {
  switch (group) {
    case "pull": return [item("notes/review.md", "# 评审\n待讨论", "# 评审\n已记录结论"), item("assets/cover.png", null, null, { status: "A", binary: true })];
    case "skip": return [{ path: "private/draft.md", info: "命中此 Vault 的同步排除规则 private/。此文件保留在本地。" }];
    case "conflict": return [item("notes/agenda.md", "周三 10:00", "周四 14:00", { status: "U", base: "周三待定" })];
    default: return [item("notes/plan.md", "# 计划\n整理材料", "# 计划\n完成第一轮评审"), item("index.md", "# 索引", "# 索引\n- [[notes/plan]]")];
  }
}
// Rows are in Git topological order. References, parent IDs and file pairs drive both displays.
function historyExample(c) {
  if (c.vault) {
    const outgoing = [item("notes/roadmap.md", "# 路线图", "# 路线图\\n立项评审")], incoming = vaultChanges("pull");
    return {
      head: "8e41c3a", refs: { main: "8e41c3a", "origin/main": "a6bf072", "v0.3": "3dd8ae2" },
      rows: [
        ["8e41c3a", ["c18f9e4"], "记录立项评审", "Lin", "12-03 09:10", outgoing],
        ["a6bf072", ["c18f9e4"], "归档评审结论和封面", "Mia", "12-03 08:45", incoming],
        ["c18f9e4", ["55c7ab1", "79aff80"], "合并资料索引", "Lin", "12-02 17:24", [item("index.md", "# 资料", "# 索引")]],
        ["55c7ab1", ["3dd8ae2"], "更新项目首页", "Lin", "12-02 15:36", [item("README.md", "# 工作", "# 研究笔记")]],
        ["79aff80", ["3dd8ae2"], "新增阅读目录", "Mia", "12-02 14:02", [item("reading/index.md", null, "# 阅读")]],
        ["3dd8ae2", [], "建立笔记仓库", "Lin", "12-01 10:18", [item("README.md", null, "# 工作")]],
      ],
    };
  }
  const topic = c.branch === "main" ? "feat/review" : c.branch;
  const head = c.branch === "main" ? "b50ac1d" : "a7c8f62";
  return {
    head, refs: { [topic]: "a7c8f62", ["origin/" + topic]: "51ec438", main: "b50ac1d", "v0.1": "19dd5be" },
    rows: [
      ["a7c8f62", ["b50ac1d", "811dd34"], "合并工作树面板", "Wen", "12-03 09:16", [item("src/workspace.ts", 'export const view = "single";', 'export const view = "tabs";'), item("src/ui/index.ts", null, 'export const panel = "worktree";')]],
      ["51ec438", ["811dd34"], "补全远端检出说明", "Lin", "12-03 08:55", [item("docs/guide.md", "# 工作树", "# 工作树\n支持远端检出。")]],
      ["b50ac1d", ["19dd5be"], "更新项目说明", "Wen", "12-02 17:31", [item("README.md", "# 项目", "# " + c.title)]],
      ["811dd34", ["19dd5be"], "显示每个分栏的工作树", "Ada", "12-02 16:08", [item("src/ui/Pane.tsx", null, 'export const scope = "worktree";')]],
      ["19dd5be", ["40b95aa"], "收纳终端工作区", "Wen", "12-02 11:42", [item("src/workspace.ts", null, 'export const view = "single";')]],
      ["40b95aa", [], "初始化项目", "Ada", "12-01 09:03", [item("package.json", null, '{ "private": true }')]],
    ],
  };
}
