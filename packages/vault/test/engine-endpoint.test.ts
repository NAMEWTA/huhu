import { test, expect } from "vitest";
import { decodeControlResponse } from "../src/engine-endpoint.js";

test.each([
  [400, "INVALID_INPUT"],
  [409, "VERSION_CONFLICT"],
] as const)("本机管理 HTTP %i 保留错误码、消息与版本", (status, code) => {
  const error = { code, message: "拒绝修改", retryable: false, details: { revision: "current" } };
  expect(() => decodeControlResponse(status, JSON.stringify({ ok: false, error }))).toThrow(
    expect.objectContaining(error),
  );
  expect(() => decodeControlResponse(status, "<html>")).toThrow("HTTP " + status);
  expect(() => decodeControlResponse(status, '{"error":"private"}')).toThrow("HTTP " + status);
});
