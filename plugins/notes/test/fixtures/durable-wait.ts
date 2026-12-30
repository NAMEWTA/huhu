// These fixtures issue dozens of durable multi-file commits on Windows.
// Multi-pass imports can exceed the usual Windows allowance on a rotational disk.
export const durableWait = (ms: number, windowsMs = ms * 4) => (process.platform === "win32" ? windowsMs : ms);
