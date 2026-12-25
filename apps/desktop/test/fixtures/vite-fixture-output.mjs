// Use the actual Vite build result union; no watcher can certify emitted files.
/** @param {Awaited<ReturnType<typeof import("vite").build>>} result */
export function fixtureOutputs(result) {
  return (Array.isArray(result) ? result : [result]).flatMap((entry) => {
    if (!("output" in entry)) throw new Error("Expected emitted Vite output, not a watcher");
    return entry.output;
  });
}

/** @param {Awaited<ReturnType<typeof import("vite").build>>} result */
export function fixtureFirstOutput(result) {
  const first = Array.isArray(result) ? result[0] : result;
  if (first === undefined || !("output" in first)) throw new Error("Expected first emitted Vite output");
  return first.output;
}

/** @param {Awaited<ReturnType<typeof import("vite").build>>} result */
export function fixtureChunks(result) {
  return fixtureOutputs(result).filter((entry) => entry.type === "chunk");
}

/** @param {string} id */
export function withoutQuery(id) {
  return id.replace(/\?[\s\S]*$/u, "");
}
