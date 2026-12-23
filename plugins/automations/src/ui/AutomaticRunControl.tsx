import {
  Badge,
  Banner,
  Button,
  Dialog,
  IconButton,
  SettingsGroup,
  SettingsRow,
  useRetainedValue,
  useWorkbenchFeedback,
} from "@huhu/ui";
import { useCapability, useEngine, useQueryClient } from "@huhu/workbench";
import { Pause, Play } from "lucide-react";
import { useRef, useState } from "react";
import { planIntentId } from "./PlanScheduleControls.js";

type State = { paused: boolean; revision: string; writable: boolean };
type Change = { paused: boolean; expectedRevision: string; key: string };

export function AutomaticRunControl({ compact = false }: { compact?: boolean }) {
  const engine = useEngine();
  const cache = useQueryClient();
  const state = useCapability<State>("automations.plans.automationState", {});
  const [change, setChange] = useState<Change | null>(null);
  const shown = useRetainedValue(change);
  const feedback = useWorkbenchFeedback(`automation-run:${engine.vaultId}`);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const label = state.data?.paused ? "恢复自动运行" : "暂停自动运行";
  const confirmLabel = shown?.paused ? "暂停自动运行" : "恢复自动运行";
  const Icon = state.data?.paused ? Play : Pause;

  function requestChange() {
    if (!state.data?.writable) return;
    setError("");
    setChange({ paused: !state.data.paused, expectedRevision: state.data.revision, key: planIntentId() });
  }

  async function submit(input: Change) {
    if (submitting.current || state.error || !state.data?.writable || state.data.revision !== input.expectedRevision)
      return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await engine.call<State>(
        "automations.plans.setAutomationState",
        { paused: input.paused, expectedRevision: input.expectedRevision },
        { write: true, idempotencyKey: input.key, intentKey: input.key },
      );
      if (result.paused !== input.paused) {
        setError("自动运行回执与请求不符，请重新核对。");
        return;
      }
      setChange(null);
      feedback(input.paused ? "自动运行已全局暂停" : "自动运行已恢复");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "暂时无法修改自动运行设置。");
    } finally {
      await cache.invalidateQueries({
        queryKey: [engine.vaultId],
        predicate: ({ queryKey }) => String(queryKey[1]).startsWith("automations.plans."),
      });
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="automations-run-control" data-testid="automatic-run-control">
      {state.error ? <Banner tone="danger">{state.error.message}</Banner> : null}
      {!state.error && state.data ? (
        <>
          {!compact || state.data.paused ? (
            <span role="status">
              <Badge tone={state.data.paused ? "warning" : "success"}>
                {state.data.paused ? "自动运行已全局暂停" : "自动运行已开启"}
              </Badge>
            </span>
          ) : null}
          {state.data.writable ? (
            compact ? (
              <IconButton icon={Icon} label={label} disabled={busy} onClick={requestChange} />
            ) : (
              <Button icon={Icon} disabled={busy} onClick={requestChange}>
                {label}
              </Button>
            )
          ) : null}
        </>
      ) : null}
      {shown ? (
        <Dialog
          open={change !== null}
          busy={busy}
          title={confirmLabel}
          initialFocusRef={cancel}
          onClose={() => {
            if (!busy) setChange(null);
          }}
          actions={
            <>
              <Button ref={cancel} disabled={busy} onClick={() => setChange(null)}>
                取消
              </Button>
              <Button
                variant={shown.paused ? "danger" : "primary"}
                loading={busy}
                disabled={
                  !change || !!state.error || !state.data?.writable || state.data.revision !== shown.expectedRevision
                }
                onClick={() => {
                  if (change) void submit(change);
                }}
              >
                {confirmLabel}
              </Button>
            </>
          }
        >
          <p>
            {shown.paused ? "暂停后，所有计划停止自动触发。" : "恢复后，已启用的计划将按排期自动触发。"}
            各计划的启用设置会保留。手动运行与已经发出的动作可以继续。
          </p>
          {state.data && state.data.revision !== shown.expectedRevision && !busy && change ? (
            <Banner tone="warning">自动运行状态已变化，请关闭后重新确认。</Banner>
          ) : null}
          {error ? <Banner tone="danger">{error}</Banner> : null}
        </Dialog>
      ) : null}
    </div>
  );
}

export function AutomaticRunSettings() {
  return (
    <SettingsGroup title="计划运行">
      <SettingsRow title="自动运行">
        <AutomaticRunControl />
      </SettingsRow>
    </SettingsGroup>
  );
}
