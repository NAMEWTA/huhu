import { errors, isWorkbenchCaller } from "@huhu/contracts";
import {
  bindCapability,
  ExposureStore,
  systemDeletionOptions,
  toolSelection,
  type CapabilityContext,
  type HuhuApi,
} from "@huhu/kernel";
import { type TasksService } from "./service.js";
import { TaskPicker } from "./task-picker.js";
import { taskToolDescriptors } from "./task-descriptors.js";
import { originOf, validateWorkspaceWriteSelection, fence } from "./task-caller.js";

export function registerTaskOrganization(api: HuhuApi, svc: TasksService) {
  api.defineCapability(
    bindCapability(taskToolDescriptors.list, (_c, i) =>
      svc.list({
        category: i.category,
        ...(i.status ? { status: i.status } : {}),
        ...(i.type ? { type: i.type } : {}),
        ...(i.tags ? { tags: i.tags } : {}),
        ...(i.query ? { query: i.query } : {}),
        folderId: i.folderId,
        includeDescendants: i.includeDescendants,
      }),
    ),
  );
  const picker = new TaskPicker(() => svc.dependencies.listEntities(), {
    vaultId: api.vault.vaultId,
    root: api.vault.files.root,
    readOnly: api.vault.files.readOnly,
  });
  api.defineCapability(bindCapability(taskToolDescriptors.picker, (caller, input) => picker.page(caller, input)));
  api.defineCapability(bindCapability(taskToolDescriptors.foldersList, () => svc.folderTree()));
  const deletionOptions = (context: CapabilityContext) =>
    systemDeletionOptions(context, taskToolDescriptors.delete.name, {});
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersCopy, (c, input) => {
      if (!isWorkbenchCaller(c.caller)) throw errors.permissionDenied("复制任务分类");
      return svc.batch.copy(
        input,
        originOf(c.caller),
        (execution) => validateWorkspaceWriteSelection(c, execution),
        fence(c),
      );
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersDeletePreview, (c, { folderId }) =>
      svc.removal.preview(folderId, undefined, undefined, c.signal),
    ),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersDelete, (c, input) => svc.removal.folder(input, deletionOptions(c))),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.batchSetStatus, (c, input) => svc.batch.setStatus(input, fence(c))),
  );
  api.defineCapability(bindCapability(taskToolDescriptors.batchMove, (c, input) => svc.batch.move(input, fence(c))));
  api.defineCapability(
    bindCapability(taskToolDescriptors.batchReorder, (c, input) => svc.batch.reorder(input, fence(c))),
  );
  api.defineCapability(bindCapability(taskToolDescriptors.batchChain, (c, input) => svc.batch.chain(input, fence(c))));
  api.defineCapability(
    bindCapability(taskToolDescriptors.batchDelete, (c, input) => svc.removal.batch(input, deletionOptions(c))),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.deletionList, (c) => svc.removal.list(deletionOptions(c).owner)),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.deletionResume, (c, input) =>
      svc.removal.resume(input, deletionOptions(c), (kind) => {
        if (isWorkbenchCaller(c.caller)) return;
        const cap =
          kind === "folder"
            ? taskToolDescriptors.foldersDelete.name
            : kind === "batch"
              ? taskToolDescriptors.batchDelete.name
              : taskToolDescriptors.delete.name;
        const access = new ExposureStore(api.vault.files).snapshot();
        if (toolSelection(access, cap) !== true) throw errors.capabilityNotExposed(cap);
      }),
    ),
  );
  api.defineCapability(bindCapability(taskToolDescriptors.dependenciesGraph, () => svc.dependencyGraph()));
  api.defineCapability(bindCapability(taskToolDescriptors.dependenciesReachable, (_c, i) => svc.reachable(i.id)));
  api.defineCapability(
    bindCapability(taskToolDescriptors.dependenciesAdd, (c, i) => svc.editDependency(i, "add", fence(c))),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.dependenciesRemove, (c, i) => svc.editDependency(i, "remove", fence(c))),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersCreate, (context, input) => {
      if (!isWorkbenchCaller(context.caller)) throw errors.permissionDenied("新建任务分类");
      return svc.folders.create(input, () => context.signal.throwIfAborted());
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersUpdate, (context, input) => {
      if (!isWorkbenchCaller(context.caller)) throw errors.permissionDenied("编辑任务分类");
      return svc.folders.update(input, () => context.signal.throwIfAborted());
    }),
  );
  api.defineCapability(
    bindCapability(taskToolDescriptors.foldersMove, (context, input) => {
      if (!isWorkbenchCaller(context.caller)) throw errors.permissionDenied("移动任务分类");
      return svc.folders.move(input, () => context.signal.throwIfAborted());
    }),
  );
  api.defineCapability(bindCapability(taskToolDescriptors.read, (_c, i) => svc.read(i.id)));
}
