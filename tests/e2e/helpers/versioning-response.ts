import { expect, test, type Locator } from "@playwright/test";

type GitAction =
  | "git.stage"
  | "git.unstage.approved"
  | "git.commit.approved"
  | "sync.preview"
  | "sync.pushHead.preview"
  | "sync.pushHead"
  | "sync.scope.preview"
  | "sync.scope.prepare"
  | "sync.scope.receive.preview";

// A Git operation can still be in progress when the UI assertion window ends.
// Observe the click's real response first. Callers still verify the UI and repository independently.
export async function clickGitAction(button: Locator, capability: GitAction) {
  const [request] = await Promise.all([
    button.page().waitForRequest((request) => {
      if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/v1/call") return false;
      const call = request.postDataJSON();
      return call?.capability === capability && (capability !== "sync.preview" || call.input?.mode === "push");
    }),
    button.click(),
  ]);
  const response = await request.response();
  if (!response) throw new Error(capability + " 未收到引擎响应");
  const result = await response.json();
  const { requestStart, responseEnd } = request.timing();
  test.info().annotations.push({
    type: "git-call",
    description: capability + " " + Math.round(responseEnd - requestStart) + " ms",
  });
  expect(result.ok, capability).toBe(true);
}
