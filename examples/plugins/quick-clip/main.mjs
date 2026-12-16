export function activate(api) {
  api.registerCommand("clip", async ({ text } = {}, context) => {
    const body = text?.trim() || "来自快速剪藏的想法";
    const name = body
      .split(/\r?\n/, 1)[0]
      .slice(0, 60)
      .replace(/[\\/:*?"<>|]/g, "-");
    const { id, path } = await context.call("notes.create", { name, body }, "create-clip-note");
    return { id, path };
  });
}
