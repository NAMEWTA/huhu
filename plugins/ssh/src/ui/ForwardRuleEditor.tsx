import { type DialogPresentation, Select, Button, Dialog, Field } from "@huhu/ui";
import { useId, useRef, useState, type FormEvent } from "react";
import { FORWARD_BIND, ForwardMode, SaveForward, forwardLabels, type ForwardRule } from "../shared/forwarding.js";
import { hostEndpoint } from "./HostKeyDialog.js";
import type { Host } from "./host-record.js";

const forwardDraftFields = ["name", "hostId", "listenPort", "targetHost", "targetPort", "relay"] as const;
export type ForwardDraft = {
  mode: ForwardMode;
  automatic: boolean;
  resume: boolean;
  fields: Partial<Record<(typeof forwardDraftFields)[number], string>>;
};

export function ForwardRuleEditor({
  presentation,
  previous,
  draft,
  hosts,
  hostId,
  active,
  busy,
  error,
  cancel,
  save,
}: {
  previous?: ForwardRule;
  draft?: ForwardDraft | undefined;
  hosts: Host[];
  hostId?: string | undefined;
  active: boolean;
  busy: boolean;
  error: string;
  cancel(draft?: ForwardDraft): void;
  save(draft: SaveForward): void;
} & { presentation?: DialogPresentation }) {
  const [mode, setMode] = useState<ForwardMode>(draft?.mode ?? previous?.mode ?? "local");
  const [automatic, setAutomatic] = useState(draft?.automatic ?? previous?.listenPort === 0);
  const [resume, setResume] = useState(draft?.resume ?? previous?.resume ?? false);
  const fields = useRef({ ...draft?.fields });
  const [validation, setValidation] = useState("");
  const id = useId();
  const fixed = mode === "local" || mode === "remote";
  const target = previous && "target" in previous ? previous.target : undefined;
  const close = () => {
    if (!busy) cancel(previous ? undefined : { mode, automatic, resume, fields: fields.current });
  };
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = SaveForward.safeParse({
      name: data.get("name"),
      hostId: data.get("hostId"),
      mode,
      listenPort: automatic ? 0 : Number(data.get("listenPort")),
      resume: data.has("resume"),
      ...(data.get("relay") === "shell" && mode !== "remote" && { relay: "shell" }),
      ...(fixed && { target: { host: String(data.get("targetHost")).trim(), port: Number(data.get("targetPort")) } }),
      ...(previous && {
        previous: { id: previous.id, expectedRevision: previous.revision },
        rebind: data.has("rebind"),
      }),
    });
    if (!parsed.success) {
      setValidation("请核对名称、主机、监听端口和目的地址。目标主机可填写主机名或 IP。");
      return;
    }
    setValidation("");
    save(parsed.data);
  }
  return (
    <Dialog
      {...(presentation ?? { open: true })}
      compact
      layout="large-form"
      title={previous ? "编辑转发规则" : "新建转发规则"}
      dismissOnBackdrop={!previous}
      busy={busy}
      onClose={close}
      error={validation || error}
      actions={
        <>
          <Button disabled={busy} onClick={close}>
            取消
          </Button>
          <Button variant="primary" loading={busy} type="submit" form={id}>
            {active ? "停止并保存" : "保存规则"}
          </Button>
        </>
      }
    >
      <form
        id={id}
        className="hu-stack"
        onSubmit={submit}
        onChange={(event) => {
          const field = event.target;
          if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement)) return;
          const name = forwardDraftFields.find((key) => key === field.name);
          if (name) fields.current[name] = field.value;
        }}
      >
        <label className="hu-stack">
          规则名称
          <input
            className="hu-input"
            name="name"
            defaultValue={fields.current.name ?? previous?.name}
            maxLength={80}
            required
          />
        </label>
        <Field label="SSH 主机" htmlFor={`${id}-host`}>
          <Select
            id={`${id}-host`}
            name="hostId"
            defaultValue={hostId ?? fields.current.hostId ?? previous?.hostId ?? hosts[0]?.id}
            required
          >
            {hosts.map((host) => (
              <option key={host.id} value={host.id}>
                {host.name} · {hostEndpoint(host)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="转发模式" htmlFor={`${id}-mode`}>
          <Select
            id={`${id}-mode`}
            value={mode}
            onChange={(event) => {
              setValidation("");
              setMode(ForwardMode.parse(event.target.value));
            }}
          >
            {ForwardMode.options.map((key) => (
              <option key={key} value={key}>
                {forwardLabels[key]}
              </option>
            ))}
          </Select>
        </Field>
        <fieldset className="hu-stack">
          <legend>
            {mode === "remote" ? "远端主机" : "服务端"} · {FORWARD_BIND}
          </legend>
          <label className="row">
            <input
              type="checkbox"
              checked={automatic}
              onChange={(event) => setAutomatic(event.currentTarget.checked)}
            />
            自动分配监听端口
          </label>
          {!automatic && (
            <label className="hu-stack">
              固定监听端口
              <input
                className="hu-input"
                name="listenPort"
                type="number"
                min={1024}
                max={65535}
                defaultValue={fields.current.listenPort ?? (previous?.listenPort || 43190)}
                required
              />
            </label>
          )}
        </fieldset>
        {fixed ? (
          <fieldset className="hu-stack">
            <legend>{mode === "remote" ? "本机目的地" : "远端目的地"}</legend>
            <label className="hu-stack">
              目标主机
              <input
                className="hu-input"
                name="targetHost"
                defaultValue={fields.current.targetHost ?? target?.host ?? "127.0.0.1"}
                required
              />
            </label>
            <label className="hu-stack">
              目标端口
              <input
                className="hu-input"
                name="targetPort"
                type="number"
                min={1}
                max={65535}
                defaultValue={fields.current.targetPort ?? target?.port}
                required
              />
            </label>
          </fieldset>
        ) : (
          <p>由客户端逐连接选择目的地，流量通过所选 SSH 主机出站。</p>
        )}
        {mode === "remote" ? (
          <p className="muted">此模式使用 SSH 远端监听，无法配置 Shell 中继。</p>
        ) : (
          <Field label="出口中继" htmlFor={`${id}-relay`}>
            <Select id={`${id}-relay`} name="relay" defaultValue={fields.current.relay ?? previous?.relay ?? "ssh"}>
              <option value="ssh">SSH TCP 通道</option>
              <option value="shell">ViaShell（SSH 主机需要 Python 3.8+）</option>
            </Select>
          </Field>
        )}
        <label className="row">
          <input
            name="resume"
            type="checkbox"
            checked={resume}
            onChange={(event) => setResume(event.currentTarget.checked)}
          />
          断线后提供恢复操作
        </label>
        {previous && (
          <label className="row">
            <input name="rebind" type="checkbox" />
            重新绑定所选主机及路由
          </label>
        )}
        {active && <p>保存将先停止旧实例并回收监听。</p>}
      </form>
    </Dialog>
  );
}
