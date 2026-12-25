// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import {
  deviceDefaults,
  saveDevicePreferences,
  useDevicePreferences,
  type DevicePreferences,
} from "../src/ui/device-preferences.js";

const calls = vi.hoisted(() => ({ legacyStringConstructor: vi.fn() }));
// Keep every real Zod schema and parse. Observe only construction through the ordinary z.string API;
// the implementation can no longer build a stored-record validator for an absent record unnoticed.
vi.mock("zod", async (importOriginal) => {
  const actual = await importOriginal<typeof import("zod")>();
  return {
    ...actual,
    z: {
      ...actual.z,
      string: (...args: Parameters<typeof actual.z.string>) => {
        calls.legacyStringConstructor();
        return actual.z.string(...args);
      },
    },
  };
});
const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const key = "huhu.ssh.device-preferences.v1";

afterEach(() => {
  localStorage.removeItem(key);
  vi.unstubAllGlobals();
});

function mountProbe() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let observed: DevicePreferences | undefined;
  function Probe() {
    observed = useDevicePreferences();
    return <output>{observed.fileSort + ":" + observed.fontSize}</output>;
  }
  return {
    render: () => act(() => root.render(<Probe />)),
    current: () => observed!,
    text: () => host.textContent,
    replaceStorage: (next: string | null) =>
      act(() => {
        if (next === null) localStorage.removeItem(key);
        else localStorage.setItem(key, next);
        window.dispatchEvent(new StorageEvent("storage", { key, newValue: next }));
      }),
    close: async () => {
      await act(() => root.unmount());
      host.remove();
    },
  };
}

test("cold actual absent device preferences retain the shared defaults without constructing stored-record validators", async () => {
  localStorage.removeItem(key);
  calls.legacyStringConstructor.mockClear();
  const probe = mountProbe();
  try {
    await probe.render();
    expect(probe.current()).toBe(deviceDefaults);
    expect(probe.text()).toBe("name:13");
    expect(localStorage.getItem(key)).toBeNull();
    expect(calls.legacyStringConstructor).not.toHaveBeenCalled();
  } finally {
    await probe.close();
  }
});

test("actual subscription still parses persisted records, migrates the original rule and handles invalid/cleared storage", async () => {
  localStorage.setItem(key, JSON.stringify({ fileSort: "size", fontSize: 17, terminalHighlight: "error" }));
  const probe = mountProbe();
  try {
    await probe.render();
    expect(probe.current()).toMatchObject({ fileSort: "size", fontSize: 17 });
    expect(probe.current().terminalHighlightRules).toEqual([
      { id: "00000000-0000-4000-8000-000000000001", pattern: "error", mode: "literal", enabled: true },
    ]);
    expect(probe.text()).toBe("size:17");
    await probe.replaceStorage(JSON.stringify({ fileSort: "modified", fontSize: 16, terminalHighlight: "warn" }));
    expect(probe.current()).toMatchObject({ fileSort: "modified", fontSize: 16 });
    expect(probe.current().terminalHighlightRules[0]?.pattern).toBe("warn");
    expect(probe.text()).toBe("modified:16");
    await act(() => saveDevicePreferences({ fileColumnWidths: { name: 300 } }));
    expect(probe.current().fileColumnWidths).toEqual({ name: 300 });
    const persisted = localStorage.getItem(key);
    expect(persisted).not.toBeNull();
    expect(() => saveDevicePreferences({ fontSize: 100 })).toThrow();
    expect(localStorage.getItem(key)).toBe(persisted);
    for (const invalid of ["", "{invalid", JSON.stringify({ fontSize: 100 })]) {
      await probe.replaceStorage(invalid);
      expect(probe.current()).toBe(deviceDefaults);
      expect(probe.text()).toBe("name:13");
      expect(localStorage.getItem(key)).toBe(invalid);
    }
    await probe.replaceStorage(JSON.stringify({ fileSort: "size" }));
    expect(probe.current().fileSort).toBe("size");
    await probe.replaceStorage(null);
    expect(probe.current()).toBe(deviceDefaults);
    expect(localStorage.getItem(key)).toBeNull();
  } finally {
    await probe.close();
  }
});

test("successive records use the same pure validation schema but freshly parse each real new value", async () => {
  localStorage.setItem(key, JSON.stringify({ fontSize: 12, terminalHighlight: "first" }));
  const probe = mountProbe();
  try {
    await probe.render();
    expect(probe.current().fontSize).toBe(12);
    expect(probe.current().terminalHighlightRules[0]?.pattern).toBe("first");
    // First stored record has already initialized the validator. Neither its parsed values nor the
    // old record may be reused when a genuinely new string arrives.
    calls.legacyStringConstructor.mockClear();
    await probe.replaceStorage(JSON.stringify({ fontSize: 19, terminalHighlight: "second" }));
    expect(probe.current().fontSize).toBe(19);
    expect(probe.current().terminalHighlightRules[0]?.pattern).toBe("second");
    await probe.replaceStorage(JSON.stringify({ fontSize: 15, terminalHighlight: "third" }));
    expect(probe.current().fontSize).toBe(15);
    expect(probe.current().terminalHighlightRules[0]?.pattern).toBe("third");
    expect(calls.legacyStringConstructor).not.toHaveBeenCalled();
  } finally {
    await probe.close();
  }
});
