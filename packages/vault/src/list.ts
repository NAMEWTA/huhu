import { lstatSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import {
  archiveSegments,
  errors,
  type VaultListEntry,
  type VaultListOutput,
  VAULT_LIST_DEFAULT_LIMIT,
} from "@huhu/contracts";
import { isVaultLocalPath, normalizeRelPath, protectedKindOf, resolveInVault } from "./paths.js";

import { inWorkbenchAgents, checkedWorkbenchAgents, workbenchAgentsEntry } from "./workbench-agents.js";

export interface ListDirOptions {
  cursor?: string | undefined;
  limit?: number | undefined;
  includeProtected?: boolean | undefined;
  archive?: boolean;
  workbenchAgents?: true;
  allow?: (path: string) => boolean;
  /** The last page also discloses counts of earlier visible members. Keep their paths off the wire. */
  bindCountedPaths?: (paths: readonly string[]) => void;
}

const sortKey = (e: Pick<VaultListEntry, "kind" | "name">) => `${e.kind === "dir" ? 0 : 1}:${e.name}`;

/**
 * 列举一个目录的直接子项（读真实文件系统：点目录、未知扩展名、空目录照常返回；
 * 与监听忽略表（snapshot IGNORED_DIRS）、内容索引范围互相独立）。
 * 路径守卫 + 符号链接 realpath：越界 / 失效链接及指向祖先的链接保留为不可展开的 symlink。
 * 排序：目录在前，其后按名称码点序；游标 = 上一页最后一项的排序键，目录变化时仍稳定。
 */
export function listDir(vaultRoot: string, dir: string, opts: ListDirOptions = {}): VaultListOutput {
  const limit = opts.limit ?? VAULT_LIST_DEFAULT_LIMIT;
  const includeProtected = opts.includeProtected ?? false;
  const rel = /^(?:\.(?:\/+|$))*$/.test(dir) ? "" : normalizeRelPath(dir);
  const root = realpathSync(vaultRoot);
  const agentsDir = !!opts.workbenchAgents && inWorkbenchAgents(rel);
  if (agentsDir) {
    if (opts.allow && !opts.allow(rel)) throw errors.permissionDenied("工作台技能目录");
    if (!checkedWorkbenchAgents(root, rel).info.isDirectory()) throw errors.invalidInput("不是目录");
  }
  const abs = rel === "" ? root : resolveInVault(root, rel);
  let st;
  try {
    st = statSync(abs);
  } catch {
    throw errors.notFound(`目录不存在：${rel || "/"}`);
  }
  if (!st.isDirectory()) throw errors.invalidInput(`不是目录：${rel}`);
  const rootSep = root.endsWith(path.sep) ? root : root + path.sep;
  const realDir = realpathSync(abs);
  const ancestors = new Set([root]);
  let parent = root;
  let previousReal = root;
  for (const part of rel ? rel.split("/") : []) {
    parent = path.join(parent, part);
    const real = realpathSync(parent);
    if (ancestors.has(real) || previousReal.startsWith(real + path.sep))
      throw errors.invalidInput(`目录符号链接形成循环：${rel}`);
    ancestors.add(real);
    previousReal = real;
  }
  const targetDir = path.relative(root, realDir).split(path.sep).join("/");
  if (isVaultLocalPath(rel) || isVaultLocalPath(targetDir)) throw errors.permissionDenied(rel);
  const archive = opts.archive && rel === targetDir && (archiveSegments(rel)?.length ?? 0) >= 2;
  const dirProtected = archive ? undefined : (protectedKindOf(rel) ?? protectedKindOf(targetDir));
  if (dirProtected && !includeProtected && !agentsDir) throw errors.invalidInput(`受保护目录：${rel}`);

  const children = readdirSync(abs, { withFileTypes: true });
  const all: VaultListEntry[] = [];
  const collect = (ent: (typeof children)[number]) => {
    const childRel = rel === "" ? ent.name : `${rel}/${ent.name}`;
    if (opts.allow && !opts.allow(childRel)) return;
    if (opts.workbenchAgents && (agentsDir || (rel === "" && childRel === ".agents"))) {
      if (!inWorkbenchAgents(childRel)) return;
      try {
        all.push(workbenchAgentsEntry(root, childRel));
      } catch {
        /* unavailable or non-ordinary */
      }
      return;
    }
    if (isVaultLocalPath(childRel) || (archive && !archiveSegments(childRel))) return;
    let prot = archive ? undefined : (dirProtected ?? protectedKindOf(childRel));
    if (prot && !includeProtected) return;
    const p = path.join(abs, ent.name);
    let entry: VaultListEntry;
    try {
      const l = lstatSync(p);
      if (l.isSymbolicLink()) {
        let inside = false;
        let cycle = false;
        let kind: "file" | "dir" | null = null;
        let size: number | undefined;
        let mtimeMs: number | undefined;
        try {
          const real = realpathSync(p);
          inside = real === root || real.startsWith(rootSep);
          if (inside) {
            const target = path.relative(root, real).split(path.sep).join("/");
            if (
              archive ||
              isVaultLocalPath(target) ||
              target
                .split("/")
                .slice(0, -1)
                .some((s) => s.startsWith("."))
            )
              return;
            prot ??= protectedKindOf(target);
            const s = statSync(real);
            if (s.isDirectory() && path.basename(target).startsWith(".")) return;
            kind = s.isDirectory() ? "dir" : s.isFile() ? "file" : null;
            cycle = kind === "dir" && (ancestors.has(real) || realDir.startsWith(real + path.sep));
            if (kind === "file") {
              size = s.size;
              mtimeMs = s.mtimeMs;
            }
          }
        } catch {
          inside = false; // 失效或循环
        }
        // 目标在 Vault 内：按目标类型展示（仍带 linkTarget 标明是链接）；否则保持 symlink，不跟随
        entry = {
          name: ent.name,
          path: childRel,
          kind: inside && kind && !cycle ? kind : "symlink",
          linkTarget: { inside, ...(cycle ? { cycle: true } : {}) },
          ...(size !== undefined ? { size } : {}),
          ...(mtimeMs !== undefined ? { mtimeMs } : {}),
        };
      } else if (l.isDirectory()) {
        entry = { name: ent.name, path: childRel, kind: "dir", mtimeMs: l.mtimeMs };
      } else if (l.isFile()) {
        entry = { name: ent.name, path: childRel, kind: "file", size: l.size, mtimeMs: l.mtimeMs };
      } else return; // 套接字等：不列
    } catch {
      return; // 刚被删除
    }
    if (prot && !includeProtected) return;
    if (prot) entry = { ...entry, protected: prot };
    all.push(entry);
  };

  // 纯文件目录的名称顺序就是游标顺序。只读到下一条可见文件，末页再统计游标之前的条目。
  // 混合目录和链接可能改变排序分组，仍逐项核对。跨页不缓存权限或文件状态。
  if (limit > 0 && children.length > limit && children.every((child) => child.isFile())) {
    children.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    let first = 0;
    while (
      opts.cursor !== undefined &&
      first < children.length &&
      sortKey({ kind: "file", name: children[first]!.name }) <= opts.cursor
    )
      first++;
    for (let i = first; i < children.length; i++) {
      collect(children[i]!);
      if (all.length === limit + 1 && all.every((entry) => entry.kind === "file")) {
        all.pop();
        return { entries: all, nextCursor: sortKey(all[limit - 1]!) };
      }
    }
    for (let i = 0; i < first; i++) collect(children[i]!);
  } else {
    for (const child of children) collect(child);
  }
  all.sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0));
  let start = 0;
  if (opts.cursor !== undefined) {
    const after = opts.cursor;
    start = all.findIndex((e) => sortKey(e) > after);
    if (start < 0) start = all.length;
  }
  const page = all.slice(start, start + limit);
  const last = page[page.length - 1];
  const done = start + page.length >= all.length;
  const out: VaultListOutput = { entries: page };
  if (!done && last) out.nextCursor = sortKey(last);
  if (done) {
    if (start > 0) opts.bindCountedPaths?.(all.slice(0, start).map((entry) => entry.path));
    out.total = all.length;
    out.counts = {
      files: all.filter((e) => e.kind !== "dir").length,
      dirs: all.filter((e) => e.kind === "dir").length,
    };
  }
  return out;
}
