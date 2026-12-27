import { CapabilityError, createRequestId, queryKey } from "@huhu/workbench";
import type { RegisteredSpace } from "../engine/project-worktrees.js";
import { spaceCanLaunch, type Space } from "../shared/space.js";
import { closeWorkspace, describeCloseResults, type ClosePreview } from "./workspace-close.js";
import type { WorkspaceView } from "../shared/workspace-layout.js";
import { sessionsInSpace } from "./workspace-session-presentation.js";
import type { HomecliState } from "./useHomecliState.js";
import type { WorkspaceCatalog } from "./useWorkspaceCatalog.js";

export async function rememberTargetWorkspace(
  qc: HomecliState["qc"],
  vaultId: string,
  saved: WorkspaceView,
  spaceRevision: number | undefined,
) {
  const key = queryKey(vaultId, "homecli.layout.get", { spaceId: saved.spaceId, spaceRevision });
  await qc.cancelQueries({ queryKey: key, exact: true });
  return (
    qc.setQueryData<WorkspaceView>(key, (current) => (current && current.version > saved.version ? current : saved)) ??
    saved
  );
}

export function workspaceConfiguration(home: HomecliState, catalog: WorkspaceCatalog) {
  const { engine, qc, navigation, spaceForm, spaceDelete, deletePreview, liveTerminal, savingSpace } = home;
  const { refresh, remoteSpaces, targetView, toolSpace } = catalog;

  function rememberSpace(saved: Space, remote: boolean) {
    const key = queryKey(engine.vaultId, remote ? "homecli.workspaces.list" : "homecli.workspaces.local.list", {});
    if (
      remote &&
      home.remoteId === saved.id &&
      catalog.scope.spaceRevision !== saved.revision &&
      targetView.data &&
      catalog.machine?.id === saved.machineId &&
      spaceCanLaunch(saved)
    ) {
      qc.setQueryData(
        queryKey(engine.vaultId, "homecli.layout.get", { spaceId: saved.id, spaceRevision: saved.revision }),
        targetView.data,
      );
    }
    qc.setQueryData<Space[]>(key, (previous = []) =>
      previous.some(({ id }) => id === saved.id)
        ? previous.map((item) => (item.id === saved.id ? saved : item))
        : [...previous, saved],
    );
  }

  function clearSpaceSelection(id: string) {
    if ((liveTerminal?.owner.id ?? toolSpace?.id) !== id) return;
    ++navigation.current;
    home.setRemoteId(null);
    home.setSpaceId("");
    home.setActive(null);
    home.setRequestedSession(null);
    home.setMoveSource(null);
    home.setAux(null);
    home.clearLiveTerminal();
    home.dismissMenu(false);
  }

  async function setSpaceVisibility(item: Space, hidden: boolean) {
    const started = navigation.current;
    try {
      const saved = await engine.call<Space>(
        "homecli.workspaces.visibility",
        { id: item.id, revision: item.revision, hidden },
        { write: true },
      );
      if (hidden && started === navigation.current) clearSpaceSelection(item.id);
      rememberSpace(saved, isTargetSpace(item));
      if (!hidden && started === navigation.current) catalog.selectWorkbenchSpace(saved);
      void refresh();
      return saved;
    } catch (failure) {
      home.setError(failure instanceof Error ? failure.message : String(failure));
    }
  }

  function isTargetSpace(item: Space) {
    return (remoteSpaces.data ?? []).some(({ id }) => id === item.id);
  }

  const formMachine = spaceForm?.machine && catalog.hosts.data?.machines.find(({ id }) => id === spaceForm.machine?.id);
  async function saveSpaceConfiguration() {
    if (
      !spaceForm ||
      savingSpace.current ||
      !spaceForm.name.trim() ||
      !spaceForm.folder.trim() ||
      (spaceForm.machine && formMachine?.state !== "connected")
    )
      return;
    savingSpace.current = true;
    home.setSavingSpace(true);
    home.setSpaceError(null);
    try {
      if (spaceForm.discovered) {
        const discovered = spaceForm.discovered;
        const created = await engine.call<Space>(
          "homecli.workspaces.saveDiscovered",
          {
            id: discovered.spaceId,
            agentId: discovered.agentId,
            name: spaceForm.name.trim(),
            directory: spaceForm.folder.trim(),
          },
          { write: true },
        );
        home.lastLiveBySpace.current.set(created.id, discovered.agentId);
        const isRemote =
          (remoteSpaces.data ?? []).some(({ machineId }) => machineId === created.machineId) ||
          !!liveTerminal?.agent.machineId;
        const capability = isRemote ? "homecli.workspaces.list" : "homecli.workspaces.local.list";
        qc.setQueryData<Space[]>(queryKey(engine.vaultId, capability, {}), (previous = []) =>
          previous.some(({ id }) => id === created.id) ? previous : [...previous, created],
        );
        if (isRemote) home.setRemoteId(created.id);
        else {
          home.setRemoteId(null);
          home.setSpaceId(created.id);
        }
        home.setLiveTerminal((current) =>
          current && current.derivedId === discovered.spaceId
            ? { ...current, owner: created, derivedId: undefined, request: createRequestId() }
            : current,
        );
        home.setSpaceForm(null);
        void refresh();
        return;
      }
      const created = spaceForm.machine
        ? await engine.call<RegisteredSpace>(
            "homecli.workspaces.save",
            {
              name: spaceForm.name.trim(),
              directory: spaceForm.folder.trim(),
              machineId: spaceForm.machine.id,
              ...(spaceForm.id && { id: spaceForm.id, revision: spaceForm.revision }),
            },
            { write: true },
          )
        : await engine.call<RegisteredSpace>(
            "homecli.workspaces.local.save",
            {
              name: spaceForm.name.trim(),
              root: spaceForm.folder.trim(),
              ...(spaceForm.id && { id: spaceForm.id, expectedRevision: spaceForm.revision ?? 0 }),
            },
            { write: true },
          );
      if (!spaceForm.id) home.newSpaceDrafts.current.delete(spaceForm.machine?.id);
      rememberSpace(created, !!spaceForm.machine);
      let selectedSpace: Space | undefined = created;
      if (!spaceForm.id || created.hidden) {
        if (created.hidden) selectedSpace = await setSpaceVisibility(created, false);
        else if (spaceForm.machine) home.selectTarget(created);
        else home.selectSpace(created.id);
      }
      if (created.worktree && selectedSpace && (!spaceForm.id || toolSpace?.id === created.id)) {
        home.setCheckoutSelection({
          spaceId: selectedSpace.id,
          spaceRevision: selectedSpace.revision,
          worktree: created.worktree,
        });
      }
      home.setSpaceForm(null);
      void refresh();
    } catch (e) {
      home.setSpaceError(e instanceof CapabilityError || e instanceof Error ? e.message : String(e));
    } finally {
      savingSpace.current = false;
      home.setSavingSpace(false);
    }
  }

  async function confirmSpaceDelete(item: Space, stop?: { version: number; impact: ClosePreview }) {
    if (savingSpace.current) return;
    savingSpace.current = true;
    home.setSavingSpace(true);
    home.setSpaceError(null);
    const target = isTargetSpace(item);
    try {
      if (stop) {
        const result = await closeWorkspace(
          engine,
          target,
          { spaceId: item.id, spaceRevision: item.revision, baseVersion: stop.version, selection: { kind: "space" } },
          JSON.stringify(["homecli.close", engine.vaultId, item.machineId, item.id]),
          false,
          stop.impact.confirmation,
        );
        home.setDeletePreview(undefined);
        await refresh();
        if (result.results.some(({ state }) => state !== "ended")) {
          home.setSpaceError(describeCloseResults(result.results));
          return;
        }
      }
      if (target)
        await engine.call(
          "homecli.workspaces.delete",
          { spaceId: item.id, spaceRevision: item.revision },
          { write: true },
        );
      else
        await engine.call(
          "homecli.workspaces.local.delete",
          { id: item.id, expectedRevision: item.revision },
          { write: true },
        );
      clearSpaceSelection(item.id);
      const listCapability = target ? "homecli.workspaces.list" : "homecli.workspaces.local.list";
      qc.setQueryData<Space[]>(queryKey(engine.vaultId, listCapability, {}), (previous) =>
        previous?.filter(({ id }) => id !== item.id),
      );
      home.setSpaceDelete(undefined);
      void refresh();
    } catch (failure) {
      if (stop) home.setDeletePreview(undefined);
      home.setSpaceError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      savingSpace.current = false;
      home.setSavingSpace(false);
    }
  }

  const activeSpaceAgents = spaceDelete
    ? catalog.agentRows.filter(({ spaceId, activity }) => spaceId === spaceDelete.id && activity !== "ended")
    : [];
  const activeWithoutAgent = spaceDelete
    ? sessionsInSpace(catalog.allSessions, spaceDelete).filter(
        ({ id, state }) =>
          (state === "running" || state === "launching" || state === "unknown") &&
          !activeSpaceAgents.some(({ sessionId }) => sessionId === id),
      )
    : [];
  const knownActive = activeSpaceAgents.length + activeWithoutAgent.length > 0;
  const canStopSpace =
    deletePreview?.impact.terminals.some(({ action }) => action === "terminate" || action === "stop-task") &&
    !deletePreview.impact.terminals.some(({ action, state }) => action === "blocked" && state !== "ended");
  async function previewSpaceStop(item: Space) {
    if (savingSpace.current) return;
    savingSpace.current = true;
    home.setSavingSpace(true);
    home.setSpaceError(null);
    try {
      const remote = isTargetSpace(item);
      const prefix = remote ? "homecli.layout" : "homecli.layout.local";
      const scope = { spaceId: item.id, spaceRevision: item.revision };
      const current = await engine.call<WorkspaceView>(`${prefix}.get`, remote ? scope : { spaceId: item.id });
      const impact = await engine.call<ClosePreview>(`${prefix}.closePreview`, {
        ...scope,
        baseVersion: current.version,
        selection: { kind: "space" },
      });
      home.setDeletePreview({ version: current.version, impact });
    } catch (failure) {
      home.setSpaceError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      savingSpace.current = false;
      home.setSavingSpace(false);
    }
  }
  function closeSpaceDelete() {
    home.setSpaceDelete(undefined);
    home.setDeletePreview(undefined);
    home.setSpaceError(null);
  }
  return {
    setSpaceVisibility,
    isTargetSpace,
    formMachine,
    saveSpaceConfiguration,
    confirmSpaceDelete,
    activeSpaceAgents,
    activeWithoutAgent,
    knownActive,
    canStopSpace,
    previewSpaceStop,
    closeSpaceDelete,
  };
}
export type WorkspaceConfiguration = ReturnType<typeof workspaceConfiguration>;
