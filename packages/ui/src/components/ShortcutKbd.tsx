export interface ShortcutKbdProps {
  /** Shortcut from the registry, e.g. Mod+Shift+N. */
  keys: string;
  platform?: string;
}

function browserPlatform() {
  const browser = globalThis.navigator as (Navigator & { userAgentData?: { platform?: string } }) | undefined;
  return browser?.userAgentData?.platform ?? browser?.platform ?? "";
}

function keyCap(key: string, mac: boolean) {
  switch (key.toLowerCase()) {
    case "mod":
      return mac ? { text: "⌘", name: "Command" } : { text: "Ctrl" };
    case "alt":
    case "option":
      return mac ? { text: "⌥", name: "Option" } : { text: "Alt" };
    case "shift":
      return mac ? { text: "⇧", name: "Shift" } : { text: "Shift" };
    default:
      return { text: key };
  }
}

export function ShortcutKbd({ keys, platform = browserPlatform() }: ShortcutKbdProps) {
  const mac = /^(darwin|mac|iphone|ipad)/i.test(platform);
  const caps = keys
    .split("+")
    .map((key) => key.trim())
    .filter(Boolean)
    .map((key) => keyCap(key, mac));
  if (keys.endsWith("+")) caps.push({ text: "+" });
  return (
    <span className="hu-shortcut-kbd" role="img" aria-label={caps.map(({ name, text }) => name ?? text).join(" + ")}>
      {caps.map(({ text }, index) => (
        <kbd key={index}>{text}</kbd>
      ))}
    </span>
  );
}
