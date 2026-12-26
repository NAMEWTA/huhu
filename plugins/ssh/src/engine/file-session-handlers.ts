import path from "node:path";
import { errors, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability, type CapabilityContext } from "@huhu/kernel";
import { sshCapabilityDescriptors } from "./capabilities.js";
import { FileSessions } from "./file-sessions.js";
import * as sftp from "./sftp.js";
import type { SshRuntime } from "./index.js";

export function registerFileSessions({
  api,
  publicFiles,
  files,
  archives,
  publicArchives,
  transfers,
  publicTransfers,
}: SshRuntime) {
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsOpen, (context, input) => {
      if ("attemptId" in input) return publicFiles.open(context, input);
      if (!isWorkbenchCaller(context.caller)) throw errors.invalidInput("打开外部 SSH 文件会话需要原连接和意图键");
      return "independent" in input ? files.openIndependent(input.hostId, context.signal) : files.open(input);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.archiveSupport, (context, { fileSessionId }) =>
      isWorkbenchCaller(context.caller)
        ? archives.support(fileSessionId, context.signal)
        : publicArchives.support(context, fileSessionId),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.archiveRun, (context, input) => {
      if (isWorkbenchCaller(context.caller)) return archives.run(input, context.signal);
      if (!("intentKey" in input)) throw errors.invalidInput("外部归档需要自有远端会话、原修订、大小上限和意图键");
      return publicArchives.run(context, input);
    }),
  );
  const desktopTransfers = ({ caller }: CapabilityContext) => {
    if (isWorkbenchCaller(caller) && caller !== "desktop") throw errors.permissionDenied("SSH 传输工作台");
    return caller === "desktop";
  };
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.transferStart, (context, input) =>
      desktopTransfers(context) ? transfers.start(input) : publicTransfers.start(context, input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.transferStartBatch, (context, input) =>
      desktopTransfers(context)
        ? transfers.startBatch(input, context.signal)
        : publicTransfers.startBatch(context, input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.transferList, (context) => {
      if (!desktopTransfers(context)) return publicTransfers.list(context);
      const local = transfers.list();
      const external = publicTransfers.workbenchList();
      return {
        ...local,
        jobs: [...local.jobs, ...external.flatMap((queue) => queue.jobs)],
        batches: [...local.batches, ...external.flatMap((queue) => queue.batches)],
      };
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.transferDecide, (context, input) =>
      desktopTransfers(context)
        ? transfers.decide(input.transferId, input.choice)
        : publicTransfers.control(context, "decide", input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.transferCancel, (context, input) =>
      desktopTransfers(context)
        ? (publicTransfers.workbenchCancel(input.transferId) ?? transfers.cancel(input.transferId))
        : publicTransfers.control(context, "cancel", input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.transferPause, (context, input) =>
      desktopTransfers(context) ? transfers.pause(input.transferId) : publicTransfers.control(context, "pause", input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.transferResume, (context, input) =>
      desktopTransfers(context)
        ? transfers.resume(input.transferId)
        : publicTransfers.control(context, "resume", input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.transferRetry, (context, input) =>
      desktopTransfers(context) ? transfers.retry(input.transferId) : publicTransfers.control(context, "retry", input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.transferRecheck, (context, input) =>
      desktopTransfers(context)
        ? transfers.recheck(input.transferId, context.signal)
        : publicTransfers.control(context, "recheck", input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.transferOrigin, (context, input) =>
      desktopTransfers(context) ? transfers.openOrigin(input.transferId) : publicTransfers.origin(context, input),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.transferClear, (context, input) =>
      desktopTransfers(context) ? transfers.clear() : publicTransfers.clear(context, input.intentKey),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsList, (context) =>
      isWorkbenchCaller(context.caller) ? [...files.list(), ...publicFiles.files.list()] : publicFiles.list(context),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsClose, (context, input) => {
      if (!isWorkbenchCaller(context.caller)) {
        if (input.attached !== undefined) throw errors.invalidInput("外部调用不能关闭工作台分栏");
        return publicFiles.close(context, input);
      }
      if (!publicFiles.closeWorkbench(input.fileSessionId)) files.close(input.fileSessionId, input.attached);
      return { ok: true as const };
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsLocalList, (_c, i) =>
      files.localList(i.fileSessionId, i.parts, i.root),
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsSearch, (context, { fileSessionId, path, query, searchId }) => {
      if (isWorkbenchCaller(context.caller)) return files.search(fileSessionId, path, query, context.signal);
      if (!searchId) throw errors.invalidInput("外部 SSH 搜索需要本主体的搜索 ID");
      return publicFiles.withSftp(
        context,
        fileSessionId,
        (channel, signal) => sftp.searchNames(channel, path, query, signal),
        { kind: "search", id: searchId },
      );
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsCancelSearch, (context, input) => {
      if (isWorkbenchCaller(context.caller)) return { cancelled: files.cancelSearch(input.fileSessionId) };
      if (!input.searchId) throw errors.invalidInput("取消外部 SSH 搜索需要原搜索 ID");
      return publicFiles.cancelRequest(context, "ssh.fileSessions.cancelSearch", input, "search", input.searchId);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsDocumentOpen, (context, i) => {
      if (isWorkbenchCaller(context.caller)) return files.readDocument(i.fileSessionId, i.path, context.signal);
      return publicFiles.use(context, i.fileSessionId, (owned) =>
        owned.readDocument(i.fileSessionId, i.path, context.signal),
      );
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsDocumentSave, async (context, input) => {
      const { fileSessionId, path, text, expectedVersion } = input;
      if (isWorkbenchCaller(context.caller))
        return files.writeDocument(fileSessionId, path, text, expectedVersion, context.signal);
      const capability = sshCapabilityDescriptors.fileSessionsDocumentSave;
      const digest = await publicFiles.seal(context, fileSessionId, capability.name, text);
      return publicFiles.mutate(
        context,
        capability.name,
        input,
        { path, digest, expectedVersion },
        capability.output,
        (check) =>
          publicFiles.use(context, fileSessionId, (owned) =>
            owned.writeDocument(fileSessionId, path, text, expectedVersion, context.signal, check),
          ),
      );
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsProperties, (context, i) => {
      if (isWorkbenchCaller(context.caller)) return files.properties(i.fileSessionId, i.path, context.signal);
      return publicFiles.use(context, i.fileSessionId, (owned) =>
        owned.properties(i.fileSessionId, i.path, context.signal),
      );
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsBindShell, ({ caller }, { fileSessionId, shellId }) => {
      if (caller !== "desktop") throw errors.permissionDenied("SSH 分栏目录跟随");
      return files.bindShell(fileSessionId, shellId);
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsDirectory, (context, { fileSessionId }) =>
      isWorkbenchCaller(context.caller)
        ? files.directoryState(fileSessionId)
        : publicFiles.use(context, fileSessionId, (owned) => owned.directoryState(fileSessionId)),
    ),
  );
  api.defineCapability(
    bindCapability(
      sshCapabilityDescriptors.fileSessionsPrepareDirectory,
      (context, { fileSessionId, path, revision, shellId }) => {
        const prepare = (sessions: FileSessions) =>
          sessions.prepareDirectory(fileSessionId, path, revision, context.signal, shellId);
        return isWorkbenchCaller(context.caller) ? prepare(files) : publicFiles.use(context, fileSessionId, prepare);
      },
    ),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsCommitDirectory, async (context, input) => {
      const { fileSessionId, follow } = input;
      context.signal.throwIfAborted();
      const commit = async (sessions: FileSessions) => ({
        applied: await sessions.commitDirectory(fileSessionId, follow),
      });
      if (isWorkbenchCaller(context.caller)) return commit(files);
      const { name, output } = sshCapabilityDescriptors.fileSessionsCommitDirectory;
      return publicFiles.mutate(context, name, input, { follow }, output, () =>
        publicFiles.use(context, fileSessionId, commit),
      );
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsChangeProperties, (context, input) => {
      const { fileSessionId, path, expectedRevision, change } = input;
      if (isWorkbenchCaller(context.caller))
        return files.changeProperties(fileSessionId, path, expectedRevision, change, context.signal);
      const capability = sshCapabilityDescriptors.fileSessionsChangeProperties;
      return publicFiles.mutate(
        context,
        capability.name,
        input,
        { path, expectedRevision, change },
        capability.output,
        (check) =>
          publicFiles.use(context, fileSessionId, (owned) =>
            owned.changeProperties(fileSessionId, path, expectedRevision, change, context.signal, check),
          ),
      );
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsCreateEntry, (context, input) => {
      const { fileSessionId, path, entry } = input;
      if (isWorkbenchCaller(context.caller)) return files.createEntry(fileSessionId, path, entry, context.signal);
      const capability = sshCapabilityDescriptors.fileSessionsCreateEntry;
      return publicFiles.mutate(context, capability.name, input, { path, entry }, capability.output, (check) =>
        publicFiles.use(context, fileSessionId, (owned) =>
          owned.createEntry(fileSessionId, path, entry, context.signal, check),
        ),
      );
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.fileSessionsMoveEntry, (context, input) => {
      const { fileSessionId, path, expectedRevision, destination } = input;
      if (isWorkbenchCaller(context.caller))
        return files.moveEntry(fileSessionId, path, expectedRevision, destination, context.signal);
      const capability = sshCapabilityDescriptors.fileSessionsMoveEntry;
      return publicFiles.mutate(
        context,
        capability.name,
        input,
        { path, expectedRevision, destination },
        capability.output,
        (check) =>
          publicFiles.use(context, fileSessionId, (owned) =>
            owned.moveEntry(fileSessionId, path, expectedRevision, destination, context.signal, check),
          ),
      );
    }),
  );
}
