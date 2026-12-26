import type { SyncScopeSelection } from "../../shared/sync-scope.js";

export const syncScopeOptions = [
  ["includeLedgerRecords", "账本正文"],
  ["includeLedgerAttachments", "账本附件原件"],
  ["includeMcpPortable", "MCP 可移植声明（仅命名空间和传输类型）"],
] as const satisfies readonly (readonly [keyof SyncScopeSelection, string])[];
export function SyncScopeOptions({
  selection,
  sending,
  change,
}: {
  selection: SyncScopeSelection;
  sending: boolean;
  change(key: keyof SyncScopeSelection, value: boolean): void;
}) {
  return (
    <fieldset>
      <legend>候选扩展范围（默认均不纳入）</legend>
      {syncScopeOptions.map(([key, label]) => (
        <label key={key}>
          <input
            type="checkbox"
            disabled={sending}
            checked={selection[key]}
            onChange={(event) => change(key, event.target.checked)}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
