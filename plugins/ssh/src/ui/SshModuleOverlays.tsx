import { Button, Dialog, DialogPresence, SearchBox } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import type { useEngine } from "@huhu/workbench";
import type { RefObject } from "react";
import type { z } from "zod";
import type { ConfigureHost } from "../engine/auth-profile.js";
import type { DirectoryView } from "../engine/directory-schema.js";
import type { TransferLocation } from "../shared/transfers.js";
import type { ConnectionStatus, HostKeyPrompt, SshAuthenticationPrompt } from "../shared/trust.js";
import { AuthenticationDialog } from "./AuthenticationDialog.js";
import { HostEditorDialog, type HostCreateDraft } from "./HostEditorDialog.js";
import { HostImportDialog } from "./HostImportDialog.js";
import { HostKeyDialog } from "./HostKeyDialog.js";
import { HostRecordActionDialog } from "./HostRecordActionDialog.js";
import type { HostAction } from "./HostSidebar.js";
import { QuickConnectionDialog } from "./QuickConnectionDialog.js";
import { TransferCenter } from "./TransferCenter.js";
import { UnlockCredentials } from "./UnlockCredentials.js";
import { connectionTarget, message, type WorkspaceTab } from "./ssh-module-sessions.js";
import type { Host } from "./host-record.js";

/** Return each original sibling separately so DialogPresence keeps its owner,
 * focus target, and teardown timing without an extra wrapper or remount. */
export function renderSshAuxiliaryOverlays({
  palette,
  commandQuery,
  setCommandQuery,
  commandResults,
  showPalette,
  transfers,
  showTransfers,
  desktop,
  openTransferOrigin,
  vaultId,
  importOpen,
  importInvoker,
  drawerButton,
  commandButton,
  setImportOpen,
  setImportResult,
  refresh,
}: {
  palette: boolean;
  commandQuery: string;
  setCommandQuery(value: string): void;
  commandResults: readonly { label: string; run(): void }[];
  showPalette(value: boolean): void;
  transfers: boolean;
  showTransfers(value: boolean): void;
  desktop: boolean;
  openTransferOrigin(session: TransferLocation): void;
  vaultId: string;
  importOpen: boolean;
  importInvoker: RefObject<HTMLElement | null>;
  drawerButton: RefObject<HTMLButtonElement | null>;
  commandButton: RefObject<HTMLButtonElement | null>;
  setImportOpen(value: boolean): void;
  setImportResult(value: { text: string; pending: boolean }): void;
  refresh(): Promise<void>;
}) {
  function runCommand(run: () => void) {
    showPalette(false);
    run();
  }

  const command = (
    <DialogPresence>
      {(presentation) =>
        palette && (
          <Dialog
            {...presentation}
            title="SSH 命令"
            onClose={() => showPalette(false)}
            dismissOnBackdrop
            onKeyDown={(event) => {
              if (
                event.defaultPrevented ||
                event.nativeEvent.isComposing ||
                event.keyCode === 229 ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                event.shiftKey
              )
                return;
              const target = event.target;
              const input = event.currentTarget.querySelector("input");
              if (target === input && event.key === "Enter") {
                event.preventDefault();
                if (!event.repeat && commandResults[0]) runCommand(commandResults[0].run);
                return;
              }
              if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
              const rows = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(".ssh-command-results button")];
              const index = rows.findIndex((item) => item === target);
              if (!rows.length || (target !== input && index === -1)) return;
              event.preventDefault();
              if (index === 0 && event.key === "ArrowUp") input?.focus();
              else {
                const next =
                  event.key === "ArrowDown" ? (index + 1) % rows.length : index < 0 ? rows.length - 1 : index - 1;
                rows[next]?.focus();
              }
            }}
          >
            <SearchBox value={commandQuery} onChange={setCommandQuery} placeholder="搜索命令或主机" />
            <ul className="ssh-command-results">
              {commandResults.map(({ label, run }, index) => (
                <li key={index}>
                  <ContentButton variant="navigation" onClick={() => runCommand(run)}>
                    {label}
                  </ContentButton>
                </li>
              ))}
            </ul>
            {!commandResults.length && <p>没有匹配项</p>}
          </Dialog>
        )
      }
    </DialogPresence>
  );
  const transfer = (
    <DialogPresence>
      {(presentation) =>
        transfers && (
          <Dialog
            {...presentation}
            wide
            title="传输中心"
            onClose={() => showTransfers(false)}
            actions={
              <Button variant="primary" onClick={() => showTransfers(false)}>
                完成
              </Button>
            }
          >
            {desktop ? (
              <TransferCenter onOrigin={openTransferOrigin} />
            ) : (
              <p>请在文件视图上传或下载。传输队列仅在桌面应用可用。</p>
            )}
          </Dialog>
        )
      }
    </DialogPresence>
  );
  const hostImport = desktop && (
    <HostImportDialog
      key={vaultId}
      open={importOpen}
      returnFocusRef={importInvoker}
      resolveReturnFocus={() => drawerButton.current ?? commandButton.current}
      onClose={() => setImportOpen(false)}
      onResult={async ({ imported, groups }) => {
        const pending = groups.state === "pending";
        setImportResult({
          text: pending ? `已保存 ${imported.length} 台主机，分组待补齐。` : `已导入 ${imported.length} 台主机。`,
          pending,
        });
        await refresh();
      }}
    />
  );

  return { command, transfer, hostImport };
}

export function renderSshConnectionOverlays({
  reviewAllowed,
  trust,
  dismissed,
  root,
  currentHost,
  challenge,
  setDismissed,
  openReview,
  refetchConnections,
  openingFiles,
  engine,
  disconnect,
  setError,
  unlockHostId,
  setUnlockHostId,
  hostQuery,
  connect,
  auth,
  rounds,
}: {
  reviewAllowed: boolean;
  trust: HostKeyPrompt | undefined;
  dismissed: string | null;
  root: RefObject<HTMLDivElement | null>;
  currentHost: Host | null;
  challenge: ConnectionStatus | undefined;
  setDismissed(value: string | null): void;
  openReview(prompt: HostKeyPrompt): void;
  refetchConnections(): Promise<unknown>;
  openingFiles: { hostId: string; controller: AbortController } | undefined;
  engine: ReturnType<typeof useEngine>;
  disconnect(hostId: string, attemptId?: string): Promise<void>;
  setError(value: string): void;
  unlockHostId: string | undefined;
  setUnlockHostId(value: string | undefined): void;
  hostQuery: { refetch(): Promise<unknown> };
  connect(host: Pick<Host, "id">, justUnlocked?: boolean): Promise<void>;
  auth: SshAuthenticationPrompt | undefined;
  rounds: ReadonlyMap<string, { promptId: string; round: number }>;
}) {
  const hostKey = reviewAllowed && trust && (
    <DialogPresence key={trust.promptId}>
      {(presentation) =>
        dismissed !== trust.promptId && (
          <HostKeyDialog
            presentation={presentation}
            key={trust.promptId}
            prompt={trust}
            resolveReturnFocus={() =>
              root.current?.querySelector<HTMLElement>(
                '[data-testid="ssh-session-tab"][aria-selected="true"], .ssh-sidebar-toggle button',
              ) ?? null
            }
            targetUser={currentHost ? connectionTarget(challenge, currentHost)?.user : undefined}
            changed={challenge?.state === "key-changed"}
            onClose={() => setDismissed(trust.promptId)}
            onReview={() => openReview(trust)}
            onRefresh={refetchConnections}
            {...(challenge?.state === "waiting" && {
              onCancel: () => {
                if (openingFiles) openingFiles.controller.abort();
                else if (challenge?.purpose === "shell") {
                  void engine
                    .call(
                      "ssh.hostKey.decide",
                      { attemptId: trust.attemptId, promptId: trust.promptId, hop: trust.hop, accept: false },
                      { write: true },
                    )
                    .then(
                      () => refetchConnections(),
                      (cause: unknown) => setError(message(cause)),
                    );
                } else void disconnect(trust.target.id).catch((cause) => setError(message(cause)));
                setDismissed(trust.promptId);
              },
            })}
          />
        )
      }
    </DialogPresence>
  );
  const unlock = unlockHostId && (
    <UnlockCredentials
      onClose={() => setUnlockHostId(undefined)}
      onUnlocked={() => {
        setUnlockHostId(undefined);
        void hostQuery.refetch();
        void connect({ id: unlockHostId }, true);
      }}
    />
  );
  const authentication = reviewAllowed && auth && (
    <DialogPresence key={auth.promptId}>
      {(presentation) =>
        dismissed !== auth.promptId && (
          <AuthenticationDialog
            presentation={presentation}
            key={auth.promptId}
            prompt={auth}
            round={rounds.get(`${auth.attemptId}:${auth.hop}`)?.round}
            onClose={() => setDismissed(auth.promptId)}
            onAnswered={refetchConnections}
          />
        )
      }
    </DialogPresence>
  );

  return { hostKey, unlock, authentication };
}
export function renderSshHostOverlays({
  hostAction,
  latestHost,
  hosts,
  directory,
  hostDraft,
  setHostDraft,
  setHostAction,
  hostApplied,
  connect,
  setError,
  connectTemporary,
  refresh,
  quickTarget,
  setQuickTarget,
  openTab,
}: {
  hostAction: HostAction | null;
  latestHost: Host | null;
  hosts: Host[];
  directory: { readonly data?: z.output<typeof DirectoryView> | undefined };
  hostDraft: HostCreateDraft | undefined;
  setHostDraft(value: HostCreateDraft | undefined): void;
  setHostAction(value: HostAction | null): void;
  hostApplied(hostId: string | null): Promise<void>;
  connect(host: Pick<Host, "id">, justUnlocked?: boolean): Promise<void>;
  setError(value: string): void;
  connectTemporary(input: ConfigureHost, password: string | undefined): Promise<void>;
  refresh(): Promise<void>;
  quickTarget: string | undefined;
  setQuickTarget(value: string | undefined): void;
  openTab(tab: WorkspaceTab): void;
}) {
  const editor = (
    <DialogPresence>
      {(presentation) =>
        (hostAction?.kind === "create" || hostAction?.kind === "edit") && (
          <HostEditorDialog
            presentation={presentation}
            key={latestHost?.id ?? "new"}
            editing={latestHost}
            hosts={hosts}
            directory={directory.data}
            routeMode={hostAction.kind === "edit" && hostAction.route ? "parent" : "address"}
            {...(hostAction.kind === "create" && { createDraft: hostDraft, onKeepDraft: setHostDraft })}
            onClose={() => setHostAction(null)}
            onSaved={async (id, connectAfterSave, warning) => {
              if (hostAction.kind === "create") setHostDraft(undefined);
              await hostApplied(id);
              if (connectAfterSave) await connect({ id });
              if (warning) setError(warning);
            }}
            onTemporary={connectTemporary}
          />
        )
      }
    </DialogPresence>
  );
  const record = (
    <DialogPresence>
      {(presentation) =>
        latestHost &&
        (hostAction?.kind === "copy" || hostAction?.kind === "remove") && (
          <HostRecordActionDialog
            presentation={presentation}
            action={hostAction.kind}
            host={latestHost}
            hosts={hosts}
            onClose={() => setHostAction(null)}
            onApplied={hostApplied}
            onEdit={(host) => setHostAction({ kind: "edit", host })}
            onRefresh={refresh}
          />
        )
      }
    </DialogPresence>
  );
  const quick = (
    <DialogPresence>
      {(presentation) =>
        quickTarget !== undefined && (
          <QuickConnectionDialog
            presentation={presentation}
            initial={quickTarget}
            onClose={() => setQuickTarget(undefined)}
            onStarted={(session) => {
              setQuickTarget(undefined);
              openTab({ id: session.id, hostId: session.hostId, quick: session });
            }}
          />
        )
      }
    </DialogPresence>
  );
  return { editor, record, quick };
}
