export function activate(api) {
  api.registerCommand("capture", async ({ text }, context) => {
    const body = text?.trim() || "整理本次会议的行动项";
    const item = await context.call("inbox.capture", { body }, "capture-meeting-item");
    return { id: item.id, title: item.title };
  });
}
