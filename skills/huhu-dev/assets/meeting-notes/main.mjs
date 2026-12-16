export function activate(api) {
  api.registerCommand("create", async ({ text } = {}, context) => {
    const body = text?.trim() || "整理本次会议的行动项";
    const name = body
      .split(/\r?\n/, 1)[0]
      .slice(0, 60)
      .replace(/[\\/:*?"<>|]/g, "-");
    const { id, path } = await context.call("notes.create", { name, body }, "create-meeting-note");
    return { id, path };
  });
}
