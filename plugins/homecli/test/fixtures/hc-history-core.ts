import { startHcMachineCore } from "./hc-machine-core.js";

const session = "019a7c31-2b9e-7c12-85fd-98abc0123500";
const file = `/home/user/.codex/sessions/rollout-2026-${session}.jsonl`;
const machineIds = ["host-box", "host-lab"];
const line = (value: unknown) => `${JSON.stringify(value)}\n`;
const event = (text: string, id: string) => ({
  type: "response_item",
  id,
  payload: { type: "message", role: "user", content: [{ type: "input_text", text }] },
});

export function startHcHistoryCore() {
  return startHcMachineCore(({ method, params }) => {
    if (method !== "machine.exec") return undefined;
    if (!machineIds.some((id) => id === params.on))
      return { error: { kind: "unavailable", message: "an explicit host is required" } };
    const argv = params.argv as string[];
    if (argv[0] === "git") {
      return {
        result: {
          code: 128,
          stdout: "",
          stderr: Buffer.from("fatal: not a git repository\n").toString("base64"),
          truncated: false,
          timed_out: false,
        },
      };
    }
    const body = Buffer.from(
      line({ type: "session_meta", payload: { id: session, cwd: "/srv/app" } }) +
        line(event(`${params.on} 原句`, "e0")) +
        line(event("第二条", "e1")),
    );
    const script = argv[2] ?? "";
    let output: string;
    if (argv[0] === "uname") output = "Linux x86_64\n";
    else if (argv[0] === "/opt/fixture/codex") output = "Usage: codex resume [SESSION_ID]\n";
    else if (script.startsWith("CDPATH=")) output = `${argv[4]}\n`;
    else if (script.includes("command -v")) output = "/opt/fixture/codex\n\n\n";
    else if (script.includes("find")) output = `/home/user/.codex\n${file}\n`;
    else {
      const start = Number(argv[5]) * 4096;
      const length = Number(argv[6]) * 4096;
      output = `1:1:${body.length}:1796000000:1796000000:1795990000\n${body.subarray(start, start + length).toString("base64")}\n`;
    }
    return {
      result: {
        code: 0,
        stdout: Buffer.from(output).toString("base64"),
        stderr: "",
        truncated: false,
        timed_out: false,
      },
    };
  });
}
