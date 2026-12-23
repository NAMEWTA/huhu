import { Terminal } from "lucide-react";

const icons = {
  claude: new URL("./agent-icons/claude.svg", import.meta.url).href,
  codex: new URL("./agent-icons/codex.svg", import.meta.url).href,
  pi: new URL("./agent-icons/pi.svg", import.meta.url).href,
  agy: new URL("./agent-icons/agy.svg", import.meta.url).href,
};

export function AgentIcon({ id, size = 16, name }: { id: string; size?: number; name?: string }) {
  const provider = id.trim().toLowerCase();
  const normalized =
    provider === "claude-code"
      ? "claude"
      : provider === "antigravity"
        ? "agy"
        : /^(bash|zsh|fish|sh|pwsh|powershell|cmd)$/.test(provider)
          ? "shell"
          : provider;
  if (normalized === "shell")
    return <Terminal size={size} className="homecli-icon" data-provider-icon="shell" aria-hidden />;
  const src = Object.hasOwn(icons, normalized) ? icons[normalized as keyof typeof icons] : undefined;
  if (src)
    return <img src={src} alt="" width={size} height={size} className="homecli-icon" data-provider-icon={normalized} />;
  return (
    <span className="homecli-icon-fallback" style={{ inlineSize: size, blockSize: size }} aria-hidden>
      <span>{(name ?? id).slice(0, 1).toUpperCase()}</span>
    </span>
  );
}
