export type MailNotificationRequest = { vaultId: string; endpoint: string; id: string };
type MailScope = Pick<MailNotificationRequest, "vaultId" | "endpoint">;
let mounted: { scope: MailScope; open: (id: string) => void } | undefined;
let pending: { target: MailNotificationRequest; isCurrent: () => boolean } | undefined;

const matches = (left: MailScope, right: MailScope) =>
  left.vaultId === right.vaultId && left.endpoint === right.endpoint;

export async function requestMailNotification(
  target: MailNotificationRequest,
  openMail: () => boolean | void | Promise<boolean | void>,
  isCurrent: () => boolean,
) {
  if (!isCurrent() || !/^ntf-mail-[0-9a-f]{64}$/.test(target.id)) return false;
  const request = { target, isCurrent };
  pending = request;
  try {
    if ((await openMail()) !== false && isCurrent()) {
      if (pending === request && mounted && matches(mounted.scope, target)) {
        pending = undefined;
        mounted.open(target.id);
      }
      return true;
    }
  } catch {
    // A failed module open must not replay this notice in a later workspace.
  } finally {
    if (mounted && !matches(mounted.scope, target) && pending === request) pending = undefined;
  }
  if (pending === request) pending = undefined;
  return false;
}

export function discardInvalidMailNotification() {
  if (pending && !pending.isCurrent()) pending = undefined;
}

export function onMailNotificationRequest(scope: MailScope, open: (id: string) => void) {
  const listener = { scope, open };
  mounted = listener;
  const request = pending;
  pending = undefined;
  if (request?.isCurrent() && matches(scope, request.target)) open(request.target.id);
  return () => {
    if (mounted === listener) mounted = undefined;
  };
}
