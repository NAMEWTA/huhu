import path from "node:path";
import { errors, isWorkbenchCaller } from "@huhu/contracts";
import { bindCapability } from "@huhu/kernel";
import { sshCapabilityDescriptors } from "./capabilities.js";
import { assertEntryRevision } from "./public-files.js";
import * as sftp from "./sftp.js";
import type { SshRuntime } from "./index.js";

export function registerSftp({
  api,
  manager,
  files,
  publicFiles,
  workbenchDownloads,
  browserDownload,
  webPrincipal,
  requireWebSession,
}: SshRuntime) {
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.sftpList, (context, input) => {
      if (isWorkbenchCaller(context.caller)) return manager.sftpList(files.source(input), input.path, context.signal);
      return publicFiles.withSftp(context, input.fileSessionId, (channel) => sftp.list(channel, input.path));
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.sftpRead, (context, input) => {
      if (isWorkbenchCaller(context.caller)) return manager.sftpRead(files.source(input), input.path);
      return publicFiles.withSftp(context, input.fileSessionId, (channel, signal) =>
        sftp.readText(channel, input.path, signal),
      );
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.sftpWrite, (context, input) => {
      if (isWorkbenchCaller(context.caller))
        return manager.sftpWrite(files.source(input), input.path, input.text, input.overwrite);
      return publicFiles.write(context, "ssh.sftp.write", input, input.path, Buffer.from(input.text, "utf8"));
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.sftpUpload, (context, input) => {
      if ("localPath" in input) {
        if (!isWorkbenchCaller(context.caller)) throw errors.invalidInput("外部 SFTP 上传不能访问 Engine 本机路径");
        if (context.caller !== "desktop") throw errors.permissionDenied("Engine 本机文件路径，需要桌面宿主");
        return manager.sftpUpload(
          files.source(input),
          input.localPath,
          input.remotePath,
          input.overwrite,
          context.signal,
        );
      }
      return publicFiles.write(
        context,
        "ssh.sftp.upload",
        input,
        input.remotePath,
        Buffer.from(input.dataBase64, "base64"),
      );
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.sftpDownload, (context, input) => {
      if ("localPath" in input) {
        if (!isWorkbenchCaller(context.caller)) throw errors.invalidInput("外部 SFTP 下载不能访问 Engine 本机路径");
        if (context.caller !== "desktop") throw errors.permissionDenied("Engine 本机文件路径，需要桌面宿主");
        return manager.sftpDownload(
          files.source(input),
          input.remotePath,
          input.localPath,
          input.overwrite,
          context.signal,
        );
      }
      if (isWorkbenchCaller(context.caller)) {
        return workbenchDownloads.read(context.caller, input, context.signal);
      }
      return publicFiles.download(context, input);
    }),
  );
  if (browserDownload && webPrincipal) {
    api.defineCapability(
      bindCapability(sshCapabilityDescriptors.sftpDownloadGrant, async (context, input) => {
        const session = requireWebSession(context);
        const { signal } = context;
        const download = await workbenchDownloads.prepareBrowserDownload(session, input, signal);
        signal.throwIfAborted();
        context.assertCapabilityCurrent?.();
        if (webPrincipal(session.caller, session.subject) !== session)
          throw errors.permissionDenied("SSH 浏览器下载会话");
        return { handle: browserDownload.issue(download) };
      }),
    );
  }
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.sftpCancel, (context, input) => {
      if ("transferId" in input)
        return isWorkbenchCaller(context.caller)
          ? workbenchDownloads.cancel(context.caller, input)
          : publicFiles.cancelTransfer(context, input);
      if (!isWorkbenchCaller(context.caller)) throw errors.invalidInput("外部 SFTP 取消需要原传输 ID");
      return { cancelled: manager.sftpCancel(files.source(input)) };
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.sftpMkdir, async (context, input) => {
      if (!isWorkbenchCaller(context.caller)) {
        const { fileSessionId } = input;
        return publicFiles.mutate(
          context,
          "ssh.sftp.mkdir",
          input,
          { path: input.path },
          sshCapabilityDescriptors.sftpMkdir.output,
          async (assertCurrent) => {
            await publicFiles.withSftp(context, fileSessionId, (channel) =>
              sftp.mkdir(channel, input.path, assertCurrent),
            );
            return { ok: true as const };
          },
        );
      }
      await manager.sftpMkdir(files.source(input), input.path);
      return { ok: true as const };
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.sftpRename, async (context, input) => {
      if (!isWorkbenchCaller(context.caller)) {
        const { fileSessionId } = input;
        const { from, to, overwrite, expectedRevision, expectedDestinationRevision } = input;
        if (!expectedRevision || (overwrite && !expectedDestinationRevision))
          throw errors.invalidInput("外部重命名需要原文件修订，覆盖时还需提供目标修订");
        return publicFiles.mutate(
          context,
          "ssh.sftp.rename",
          input,
          { from, to, overwrite, expectedRevision, expectedDestinationRevision },
          sshCapabilityDescriptors.sftpRename.output,
          async (assertCurrent) => {
            await publicFiles.withSftp(context, fileSessionId, async (channel) => {
              await assertEntryRevision(channel, from, expectedRevision);
              if (expectedDestinationRevision) await assertEntryRevision(channel, to, expectedDestinationRevision);
              await sftp.rename(channel, from, to, overwrite, assertCurrent);
            });
            return { ok: true as const };
          },
        );
      }
      await manager.sftpRename(files.source(input), input.from, input.to, input.overwrite);
      return { ok: true as const };
    }),
  );
  api.defineCapability(
    bindCapability(sshCapabilityDescriptors.sftpDelete, async (context, input) => {
      if (!isWorkbenchCaller(context.caller)) {
        const { fileSessionId } = input;
        const { path, expectedRevision } = input;
        if (!expectedRevision) throw errors.invalidInput("外部删除需要原文件修订");
        return publicFiles.mutate(
          context,
          "ssh.sftp.delete",
          input,
          { path, expectedRevision },
          sshCapabilityDescriptors.sftpDelete.output,
          async (assertCurrent) => {
            await publicFiles.withSftp(context, fileSessionId, async (channel) => {
              await assertEntryRevision(channel, path, expectedRevision);
              await sftp.remove(channel, path, assertCurrent);
            });
            return { ok: true as const };
          },
        );
      }
      await manager.sftpDelete(files.source(input), input.path);
      return { ok: true as const };
    }),
  );
}
