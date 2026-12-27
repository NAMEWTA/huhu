import {
  DialogPresence,
  ActionMenu,
  Badge,
  Button,
  Dialog,
  EmptyState,
  Field,
  PageHead,
  SearchBox,
  Segmented,
  Select,
  SortableControls,
  SortableList,
} from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { Server } from "lucide-react";
import { useId, useRef, useState, type Ref } from "react";
import type { z } from "zod";
import type { DirectoryUpdate, DirectoryView } from "../engine/directory-schema.js";
import { maxRouteEditTargets } from "../shared/route.js";
import { directoryGroupPath, groupsInScope, hostSearchTerms, matchesHostSearch } from "../shared/host-directory.js";
import { MAX_WORKSPACE_PANES } from "../shared/workspace.js";
import type { ConnectionStatus } from "../shared/trust.js";
import { hostEndpoint } from "./HostKeyDialog.js";
import { type Host } from "./host-record.js";

type Directory = z.output<typeof DirectoryView>;
type Operation = z.input<typeof DirectoryUpdate>["operation"];
type DirectoryEntry = Directory["hosts"][number];
export type DirectoryReturnFocus = { groupId: DirectoryEntry["groupId"]; neighbours: string[] };
type DirectoryDialog =
  | { kind: "create-group"; version: string }
  | { kind: "move-hosts"; version: string; ids: string[] }
  | { kind: "rename-group" | "move-group" | "delete-group"; version: string; groupId: string };
const sortModes = {
  "name-asc": "名称升序",
  "name-desc": "名称降序",
  manual: "手动排序",
} satisfies Record<Directory["sort"], string>;
const dialogTitle: Record<DirectoryDialog["kind"], string> = {
  "create-group": "新建主机分组",
  "move-hosts": "移动所选主机",
  "rename-group": "重命名主机分组",
  "move-group": "移动主机分组",
  "delete-group": "删除主机分组",
};

export function HostDirectory({
  directory,
  hosts,
  statuses,
  directoryRef,
  onOpen,
  onConnect,
  onFiles,
  onWorkspace,
  onRoute,
  onHostAction,
  onChanged,
}: {
  directory: Directory | undefined;
  hosts: Host[];
  statuses: ReadonlyMap<string, ConnectionStatus>;
  directoryRef?: Ref<HTMLElement>;
  onOpen(host: Host, returnFocus: DirectoryReturnFocus): void;
  onConnect(host: Host): void;
  onFiles(host: Host): void;
  onWorkspace(ids: string[], temporary: boolean): void;
  onRoute?: ((ids: string[]) => void) | undefined;
  onHostAction?: ((kind: "edit" | "copy" | "remove", host: Host) => void) | undefined;
  onChanged(): Promise<unknown>;
}) {
  const engine = useEngine();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const [layout, setLayout] = useState<"list" | "grid">("list");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const cancelGroupDelete = useRef<HTMLButtonElement>(null);
  const [dialog, setDialog] = useState<DirectoryDialog>();
  const [menu, setMenu] = useState<{ id: string; open: boolean; point?: { x: number; y: number } }>();
  const menuTriggers = useRef(new Map<string, HTMLButtonElement>());
  const cancelRemove = useRef<HTMLButtonElement>(null);
  const [removing, setRemoving] = useState<Host[]>();
  const working = useRef(false);
  const [groupName, setGroupName] = useState("");
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const formId = useId();
  const groups = directory?.groups ?? [];
  const groupById = new Map(groups.map((item) => [item.groupId, item]));
  const hostById = new Map(hosts.map((host) => [host.id, host]));
  const terms = hostSearchTerms(query);
  const scope = group && group !== "all" && groupById.has(group) ? groupsInScope(groups, group) : null;
  const currentGroup = groupById.get(group);
  const entries = (directory?.hosts ?? []).filter((entry) => hostById.has(entry.hostId));
  const visible = entries.filter((entry) => {
    if (!matchesHostSearch(entry, terms)) return false;
    if (group === "") return entry.groupId === null;
    return !scope || (entry.groupId !== null && scope.has(entry.groupId));
  });
  function openDetails(host: Host, entry: DirectoryEntry) {
    const siblings = visible.filter(({ groupId }) => groupId === entry.groupId);
    const index = siblings.indexOf(entry);
    const neighbours = siblings
      .map(({ hostId }, i) => ({ hostId, i }))
      .filter(({ hostId }) => hostId !== host.id)
      .sort((a, b) => Math.abs(a.i - index) - Math.abs(b.i - index) || b.i - a.i);
    onOpen(host, { groupId: entry.groupId, neighbours: neighbours.map(({ hostId }) => hostId) });
  }
  const selected = entries.filter(({ hostId }) => checked.has(hostId)).map(({ hostId }) => hostId);
  const selectedPinned =
    selected.length > 0 && entries.filter(({ hostId }) => checked.has(hostId)).every(({ pinned }) => pinned);
  const visibleIds = new Set(visible.map(({ hostId }) => hostId));
  const hiddenSelected = selected.filter((hostId) => !visibleIds.has(hostId)).length;
  const hasSelection = selected.length > 0;
  const canStart = hasSelection && selected.length <= MAX_WORKSPACE_PANES;
  const manual = directory?.sort === "manual" && terms.length === 0;
  const sortableGroups = new Map<string, DirectoryEntry[]>();
  for (const entry of visible) {
    const key = manual ? JSON.stringify([entry.groupId, entry.pinned]) : "";
    const list = sortableGroups.get(key);
    if (list) list.push(entry);
    else sortableGroups.set(key, [entry]);
  }
  const managedGroup = dialog && "groupId" in dialog ? groupById.get(dialog.groupId) : undefined;
  const groupNameField = dialog?.kind === "create-group" || dialog?.kind === "rename-group";
  const destinationField =
    dialog?.kind === "create-group" || dialog?.kind === "move-group" || dialog?.kind === "move-hosts";
  const destinationLabel = dialog?.kind === "move-hosts" ? "目标分组" : "父分组";

  function toggle(id: string, active: boolean) {
    setChecked((current) => {
      const next = new Set(current);
      if (active) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function open(kind: DirectoryDialog["kind"], ids = selected) {
    if (!directory) return;
    setError("");
    setGroupName(kind === "rename-group" ? (currentGroup?.name ?? "") : "");
    setDestination(
      kind === "create-group"
        ? (currentGroup?.groupId ?? "")
        : kind === "move-group"
          ? (currentGroup?.parentId ?? "")
          : "",
    );
    if (kind === "move-hosts") {
      setDialog({ kind, version: directory.version, ids });
    } else if (kind === "create-group") {
      setDialog({ kind, version: directory.version });
    } else if (currentGroup) {
      setDialog({ kind, version: directory.version, groupId: currentGroup.groupId });
    }
  }

  async function organize(operation: Operation, expectedVersion = directory?.version) {
    if (!expectedVersion || working.current) return;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      await engine.call("ssh.hosts.organize", { expectedVersion, operation }, { write: true });
      setDialog(undefined);
      if (operation.type === "group.delete") setGroup("all");
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  function groupOptions(excluded?: ReadonlySet<string>) {
    return groups
      .filter(({ groupId }) => !excluded?.has(groupId))
      .map(({ groupId }) => (
        <option key={groupId} value={groupId}>
          {directoryGroupPath(groupById, groupId)}
        </option>
      ));
  }

  function submit() {
    if (!dialog) return;
    const parentId = destination || null;
    const name = groupName.trim();
    switch (dialog.kind) {
      case "create-group":
        return organize({ type: "group.create", parentId, name }, dialog.version);
      case "rename-group":
        return organize({ type: "group.rename", groupId: dialog.groupId, name }, dialog.version);
      case "move-group":
        return organize({ type: "group.move", groupId: dialog.groupId, parentId }, dialog.version);
      case "delete-group":
        return organize({ type: "group.delete", groupId: dialog.groupId }, dialog.version);
      case "move-hosts":
        return organize({ type: "hosts.move", hostIds: dialog.ids, groupId: parentId }, dialog.version);
    }
  }

  function reorder(entries: DirectoryEntry[], ids: string[]) {
    if (!manual || !directory || !entries[0]) return;
    const groupId = entries[0].groupId;
    const moving = new Set(ids);
    const order = ids.values();
    const hostIds = directory.hosts
      .filter((entry) => entry.groupId === groupId)
      .map(({ hostId }) => (moving.has(hostId) ? order.next().value! : hostId));
    void organize({ type: "hosts.reorder", groupId, hostIds });
  }

  function confirmRemoval(ids: string[]) {
    setError("");
    setRemoving(ids.map((id) => hostById.get(id)).filter((host) => host !== undefined));
  }

  async function removeHosts() {
    if (!removing || working.current) return;
    working.current = true;
    setBusy(true);
    const removed = new Set<string>();
    const errors: string[] = [];
    try {
      for (const host of removing) {
        try {
          await engine.call("ssh.hosts.remove", { hostId: host.id, expectedRevision: host.revision }, { write: true });
          removed.add(host.id);
        } catch (cause) {
          errors.push(`${host.name}：${cause instanceof Error ? cause.message : String(cause)}`);
        }
      }
      setChecked((current) => new Set([...current].filter((id) => !removed.has(id))));
      setRemoving(undefined);
      setError(errors.length ? `已删除 ${removed.size} 台。请核对其余主机：${errors.join("；")}` : "");
      await onChanged();
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  return (
    <section ref={directoryRef} className="hu-view-content" aria-label="SSH 主机目录">
      <PageHead title="分组管理" />
      <div className="ssh-directory-controls row">
        <SearchBox
          value={query}
          onChange={setQuery}
          placeholder="搜索主机名称、地址、用户或标签…"
          data-testid="ssh-directory-search"
        />
        <Select
          aria-label="按主机分组筛选"
          value={scope || group === "" ? group : "all"}
          onChange={(event) => setGroup(event.target.value)}
        >
          <option value="all">全部分组</option>
          <option value="">未分组</option>
          {groupOptions()}
        </Select>
        <Select
          aria-label="主机排序"
          value={directory?.sort ?? "name-asc"}
          disabled={!directory || busy}
          onChange={(event) =>
            void organize({ type: "sort.set", sort: event.currentTarget.value as Directory["sort"] })
          }
        >
          {Object.entries(sortModes).map(([value, label]) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </Select>
        {!manual && (
          <Segmented<"list" | "grid">
            label="主机视图"
            value={layout}
            onChange={setLayout}
            options={[
              { value: "list", label: "列表" },
              { value: "grid", label: "网格" },
            ]}
          />
        )}
      </div>
      <div className="ssh-directory-controls row">
        <span role="status">
          已选 {selected.length} 台{hiddenSelected ? `（其中 ${hiddenSelected} 台在筛选结果之外）` : ""}
        </span>
        <Button disabled={!directory} onClick={() => open("create-group")}>
          新建分组
        </Button>
        {currentGroup ? (
          <>
            <Button onClick={() => open("rename-group")}>重命名分组</Button>
            <Button onClick={() => open("move-group")}>移动分组</Button>
            <Button onClick={() => open("delete-group")}>删除分组</Button>
          </>
        ) : null}
        <Button disabled={!selected.length || busy} onClick={() => open("move-hosts")}>
          移动所选
        </Button>
        <Button
          disabled={!selected.length || busy}
          onClick={() => void organize({ type: "hosts.pin", hostIds: selected, pinned: !selectedPinned })}
        >
          {selectedPinned ? "取消置顶所选" : "置顶所选"}
        </Button>
        <Button disabled={!canStart} onClick={() => onWorkspace(selected, true)}>
          连接所选
        </Button>
        <Button disabled={!canStart} onClick={() => onWorkspace(selected, false)}>
          从选择建立工作区
        </Button>
        {onRoute ? (
          <Button disabled={!hasSelection || selected.length > maxRouteEditTargets} onClick={() => onRoute(selected)}>
            为所选关联跳板
          </Button>
        ) : null}
        {onHostAction ? (
          <Button disabled={!hasSelection || busy} onClick={() => confirmRemoval(selected)}>
            删除所选
          </Button>
        ) : null}
      </div>
      {error && !dialog && !removing ? <p role="alert">{error}</p> : null}
      {visible.length ? (
        <div className="ssh-directory-lists" data-layout={manual ? "list" : layout}>
          {[...sortableGroups].map(([key, entries]) => (
            <SortableList
              key={key}
              className="ssh-directory-hosts"
              itemClassName="ssh-directory-host"
              aria-label="主机"
              items={entries}
              getId={(entry) => entry.hostId}
              getLabel={(entry) => hostById.get(entry.hostId)!.name}
              disabled={!manual || busy}
              onReorder={(ids) => reorder(entries, ids)}
              renderItem={(entry, controls) => {
                const host = hostById.get(entry.hostId)!;
                const state = statuses.get(host.id)?.state;
                const reconnect = statuses.get(host.id)?.reconnect;
                const openConnection =
                  Boolean(reconnect) ||
                  state === "connected" ||
                  state === "connecting" ||
                  state === "waiting" ||
                  state === "auth-waiting" ||
                  state === "key-changed";
                const menuIds = checked.has(host.id) ? selected : [host.id];
                const one = menuIds.length === 1;
                const pin = entries.some(({ hostId, pinned }) => menuIds.includes(hostId) && !pinned);
                return (
                  <div
                    className="ssh-directory-row-content"
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setMenu({
                        id: host.id,
                        open: true,
                        ...(event.clientX || event.clientY ? { point: { x: event.clientX, y: event.clientY } } : {}),
                      });
                    }}
                  >
                    <div className="row">
                      <input
                        type="checkbox"
                        aria-label={`选择 ${host.name}`}
                        checked={checked.has(host.id)}
                        onChange={(event) => toggle(host.id, event.target.checked)}
                      />
                      <strong>{host.name}</strong>
                      {entry.pinned ? <Badge>已置顶</Badge> : null}
                      {openConnection ? (
                        <Badge>{state === "connected" ? "已连接" : reconnect ? "自动重连" : "连接待处理"}</Badge>
                      ) : null}
                    </div>
                    <code>
                      {host.user}@{hostEndpoint(host)}
                    </code>
                    <div className="row">
                      <span>{directoryGroupPath(groupById, entry.groupId) || "未分组"}</span>
                      {entry.tags.map((tag) => (
                        <Badge key={tag}>{tag}</Badge>
                      ))}
                    </div>
                    <div className="row">
                      <Button
                        variant="ghost"
                        aria-label={`打开主机详情 ${host.name}`}
                        data-host-detail={host.id}
                        onClick={() => openDetails(host, entry)}
                      >
                        详情
                      </Button>
                      {!openConnection ? (
                        <Button variant="ghost" aria-label={`连接 ${host.name}`} onClick={() => onConnect(host)}>
                          连接
                        </Button>
                      ) : null}
                      {manual && entries.length > 1 && <SortableControls controls={controls} label={host.name} />}
                      <Button
                        variant="ghost"
                        aria-label={`更多操作 ${host.name}`}
                        aria-haspopup="menu"
                        aria-expanded={menu?.id === host.id && menu.open}
                        ref={(trigger) => {
                          if (trigger) menuTriggers.current.set(host.id, trigger);
                          else menuTriggers.current.delete(host.id);
                        }}
                        onClick={() => setMenu({ id: host.id, open: !(menu?.id === host.id && menu.open) })}
                        onKeyDown={(event) => {
                          if (event.key !== "ArrowDown") return;
                          event.preventDefault();
                          setMenu({ id: host.id, open: true });
                        }}
                      >
                        更多操作
                      </Button>
                      <ActionMenu
                        open={menu?.id === host.id && menu.open}
                        anchor={menuTriggers.current.get(host.id) ?? null}
                        {...(menu?.id === host.id && menu.point ? { point: menu.point } : {})}
                        align={menu?.point ? "start" : "end"}
                        label={`${host.name}的操作`}
                        onOpenChange={(shown) => {
                          if (!shown)
                            setMenu((current) => (current?.id === host.id ? { ...current, open: false } : current));
                        }}
                        items={[
                          { id: "details", label: "详情", disabled: !one, run: () => openDetails(host, entry) },
                          { id: "files", label: "打开独立文件管理", disabled: !one, run: () => onFiles(host) },
                          {
                            id: "connect",
                            label: "连接",
                            disabled: menuIds.length > MAX_WORKSPACE_PANES || (one && openConnection),
                            run: () => (one ? onConnect(host) : onWorkspace(menuIds, true)),
                          },
                          { id: "move", label: "移动分组", disabled: busy, run: () => open("move-hosts", menuIds) },
                          {
                            id: "pin",
                            label: pin ? "置顶" : "取消置顶",
                            disabled: busy,
                            run: () => void organize({ type: "hosts.pin", hostIds: menuIds, pinned: pin }),
                          },
                          {
                            id: "workspace",
                            label: "建立工作区",
                            disabled: menuIds.length > MAX_WORKSPACE_PANES,
                            run: () => onWorkspace(menuIds, false),
                          },
                          ...(onRoute
                            ? [
                                {
                                  id: "route",
                                  label: "关联跳板",
                                  disabled: menuIds.length > maxRouteEditTargets,
                                  run: () => onRoute(menuIds),
                                },
                              ]
                            : []),
                          ...(onHostAction
                            ? ([
                                { id: "edit", label: "编辑", disabled: !one, run: () => onHostAction("edit", host) },
                                { id: "copy", label: "复制", disabled: !one, run: () => onHostAction("copy", host) },
                                {
                                  id: "delete",
                                  label: "删除",
                                  tone: "danger",
                                  disabled: busy,
                                  run: () => (one ? onHostAction("remove", host) : confirmRemoval(menuIds)),
                                },
                              ] as const)
                            : []),
                        ]}
                      />
                    </div>
                  </div>
                );
              }}
            />
          ))}
        </div>
      ) : (
        <EmptyState icon={Server} title={directory ? "没有符合条件的主机" : "等待读取主机目录"} />
      )}
      <DialogPresence>
        {(presentation) =>
          dialog ? (
            <Dialog
              {...presentation}
              title={dialogTitle[dialog.kind]}
              {...(dialog.kind === "delete-group" && { initialFocusRef: cancelGroupDelete })}
              error={error}
              onClose={() => {
                if (!busy) setDialog(undefined);
              }}
              actions={
                <>
                  <Button
                    ref={dialog.kind === "delete-group" ? cancelGroupDelete : null}
                    disabled={busy}
                    onClick={() => setDialog(undefined)}
                  >
                    取消
                  </Button>
                  <Button type="submit" form={formId} loading={busy} disabled={groupNameField && !groupName.trim()}>
                    {dialog.kind === "delete-group" ? "确认删除" : "保存"}
                  </Button>
                </>
              }
            >
              <form
                id={formId}
                onSubmit={(event) => {
                  event.preventDefault();
                  void submit();
                }}
              >
                {groupNameField ? (
                  <Field label="分组名称">
                    <input
                      aria-label="分组名称"
                      required
                      value={groupName}
                      onChange={(event) => setGroupName(event.target.value)}
                    />
                  </Field>
                ) : null}
                {destinationField ? (
                  <Field label={destinationLabel}>
                    <Select
                      aria-label={destinationLabel}
                      value={destination}
                      onChange={(event) => setDestination(event.target.value)}
                    >
                      <option value="">{dialog.kind === "move-hosts" ? "未分组" : "顶层"}</option>
                      {groupOptions(dialog.kind === "move-group" ? groupsInScope(groups, dialog.groupId) : undefined)}
                    </Select>
                  </Field>
                ) : null}
                {dialog.kind === "delete-group" ? (
                  <p>删除「{managedGroup?.name}」前请移出该分组的主机与子分组。</p>
                ) : null}
              </form>
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          removing ? (
            <Dialog
              {...presentation}
              title="删除所选主机"
              initialFocusRef={cancelRemove}
              onClose={() => {
                if (!busy) setRemoving(undefined);
              }}
              actions={
                <>
                  <Button ref={cancelRemove} disabled={busy} onClick={() => setRemoving(undefined)}>
                    取消
                  </Button>
                  <Button variant="danger" loading={busy} onClick={() => void removeHosts()}>
                    确认删除
                  </Button>
                </>
              }
            >
              <p>从当前资料库删除以下主机配置和为这些主机保存的凭据。仍被引用的主机会保留。</p>
              <ul>
                {removing.map((host) => (
                  <li key={host.id}>
                    {host.name} · {hostEndpoint(host)}
                  </li>
                ))}
              </ul>
            </Dialog>
          ) : null
        }
      </DialogPresence>
    </section>
  );
}
