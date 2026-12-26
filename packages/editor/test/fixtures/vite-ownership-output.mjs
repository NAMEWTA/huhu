// All owners supply Vite's real locked builder with write:false and no watch.
// A watcher cannot yield an emitted ownership proof. Keep the failure explicit.
/** @param {Awaited<ReturnType<typeof import("vite").build>>} result */
export function emittedOwnershipChunks(result) {
  const outputs = Array.isArray(result) ? result : [result];
  return outputs.flatMap((output) => {
    if (!("output" in output)) throw new Error("Expected emitted Vite output, not a watcher");
    return output.output.filter((entry) => entry.type === "chunk");
  });
}
