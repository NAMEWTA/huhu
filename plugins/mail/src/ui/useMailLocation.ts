import { useWebSelection } from "@huhu/workbench/web-location";
import { useEffect, useRef } from "react";
import type { LocatedMessage, MailLocationTarget } from "../engine/conversations.js";
import { isPublicMailFolder } from "../shared/mail-folder-visibility.js";
import { onMailNotificationRequest } from "./mail-notification-command.js";
import { conversationPageSize } from "./mail-module-model.js";
import type { MailModuleState } from "./MailModuleController.js";
import type { MailPresentationState } from "./useMailPresentation.js";
import type { MailAccountActions } from "./useMailAccountActions.js";

export function useMailLocation(
  state: MailModuleState,
  presentation: MailPresentationState,
  actions: MailAccountActions,
) {
  const {
    engine,
    cacheObservation,
    accounts,
    setPeriod,
    navigation,
    setNavigation,
    noticeNavigation,
    setLibrary,
    accountId,
    setAccountId,
    setSelectedFolder,
    setAccountsOpen,
    readingTarget,
    restoringTarget,
    setRestoringTarget,
    routeLookup,
  } = state;
  const { setError, rememberedConversations, rows } = presentation;
  const { expandProvider, chooseAccount } = actions;
  useWebSelection(
    "mail",
    restoringTarget ?? readingTarget ?? accountId,
    (path) => {
      routeLookup.current?.abort();
      setRestoringTarget(null);
      const [id, kind, object, identity, number, ...folders] = (path ?? "").split("/");
      const row = rows.find((item) => item.accountId === id);
      if (!row) {
        setAccountId(null);
        setSelectedFolder(null);
        return;
      }
      if (!kind) {
        chooseAccount(row);
        setNavigation(({ revision }) => ({ revision: revision + 1, location: null }));
        return;
      }
      const folder = folders.join("/");
      const source = { accountId: row.accountId, folder, localMessageId: object ?? "" };
      let target: MailLocationTarget;
      if (kind === "sent" && object) target = { source: "sent", accountId: row.accountId, operationId: object };
      else if (!identity || !row.definition.folders.some((item) => item.path === folder && isPublicMailFolder(item))) {
        chooseAccount(row);
        setNavigation(({ revision }) => ({ revision: revision + 1, location: null }));
        setError("此邮件目录不可访问。");
        return;
      } else if (kind === "imap") target = { ...source, source: kind, uidValidity: identity, uid: Number(number) };
      else if (kind === "gmail" || kind === "graph") {
        try {
          target = { ...source, source: kind, nativeId: decodeURIComponent(identity) };
        } catch {
          return;
        }
      } else return;
      const controller = new AbortController();
      routeLookup.current = controller;
      setRestoringTarget(path);
      void engine
        .capabilities(controller.signal)
        .then((caps) => {
          if (controller.signal.aborted || !caps.some(({ name }) => name === "mail.conversations.findMessage"))
            return null;
          return locate(target, controller.signal);
        })
        .then((open) => {
          if (controller.signal.aborted) return;
          if (open) open();
          else {
            setRestoringTarget(null);
            setError("此邮件不存在或当前身份无法访问。");
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setRestoringTarget(null);
            setError("无法读取邮件位置。");
          }
        });
    },
    accounts.isSuccess,
  );

  async function locate(target: MailLocationTarget, signal: AbortSignal) {
    const observedCache = cacheObservation.getSnapshot();
    const result = await engine.call<LocatedMessage | null>(
      "mail.conversations.findMessage",
      { target, limit: conversationPageSize },
      { signal },
    );
    const owner = rows.find(({ accountId }) => accountId === target.accountId);
    if (!result || !owner || signal.aborted || observedCache !== cacheObservation.getSnapshot()) return null;
    return () => {
      if (observedCache !== cacheObservation.getSnapshot()) return;
      rememberedConversations.current.set(JSON.stringify([target.accountId, undefined, observedCache]), {
        id: result.conversationId,
        offset: result.contactOffset,
        contactFilter: "",
      });
      expandProvider(owner.definition.settings.provider);
      setAccountId(owner.accountId);
      const message = result.message;
      if (message.source === "sent")
        setSelectedFolder((current) => (current?.accountId === owner.accountId ? current : null));
      else setSelectedFolder({ accountId: owner.accountId, path: message.folder });
      setAccountsOpen(false);
      setError("");
      setLibrary(null);
      setPeriod("all");
      setNavigation(({ revision }) => ({ revision: revision + 1, location: result, cacheRevision: observedCache }));
    };
  }

  const locateNotice = useRef(locate);
  locateNotice.current = locate;
  useEffect(() => {
    if (!accounts.isSuccess) return;
    const unregister = onMailNotificationRequest(
      { vaultId: engine.vaultId, endpoint: engine.endpoint.baseUrl },
      (id) => {
        noticeNavigation.current?.abort();
        const controller = new AbortController();
        noticeNavigation.current = controller;
        void (async () => {
          try {
            const target = await engine.call<MailLocationTarget | null>(
              "mail.notifications.target",
              { id },
              { signal: controller.signal },
            );
            const location = target && (await locateNotice.current(target, controller.signal));
            if (location && !controller.signal.aborted) {
              location();
              return;
            }
          } catch {
            // Show one unavailable state for a retired account, folder or message.
          }
          if (!controller.signal.aborted) setError("这条邮件通知的目标已不可用。");
        })();
      },
    );
    return () => {
      unregister();
      noticeNavigation.current?.abort();
    };
  }, [engine, accounts.isSuccess]);

  function clearLocation() {
    if (navigation.location) setNavigation(({ revision }) => ({ revision, location: null }));
  }

  return { locate, clearLocation };
}
