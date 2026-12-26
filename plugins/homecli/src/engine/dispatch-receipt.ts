import { type StoredDispatch } from "./dispatch-store.js";

type Status = "accepted" | "busy" | "unsupported" | "unknown" | "not_sent";
export const receipt = (
  record: StoredDispatch | null,
  status: Status,
  reason: string | null = null,
  detail?: string,
) => ({
  status,
  reason,
  ...(detail && { detail }),
  acceptedAt: record?.acceptedAt ?? null,
  execution: record?.execution ?? null,
  ownerActive: record?.ownerActive ?? false,
  coreWrite:
    record?.transport === "native"
      ? ("not_sent" as const)
      : record?.write === "sending"
        ? ("unknown" as const)
        : (record?.write ?? "not_sent"),
  ...(record?.transport === "native" && {
    nativeWrite: record.providerAcceptance
      ? ("provider_accepted" as const)
      : record.write === "not_sent"
        ? ("not_sent" as const)
        : ("unknown" as const),
  }),
  providerAcceptance: record?.providerAcceptance ?? null,
});
export type DispatchResponse = ReturnType<typeof receipt>;
