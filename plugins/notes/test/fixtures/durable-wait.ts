// These fixtures issue dozens of durable multi-file commits on Windows.
export const durableWait = (ms: number) => (process.platform === "win32" ? ms * 4 : ms);
