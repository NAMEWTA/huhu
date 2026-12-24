import { expect, test, vi } from "vitest";
import { onMailSearchRequest, requestMailSearch } from "../src/ui/mail-search-command.js";

test("切换到邮件被拒绝后，后来打开邮件不会显示此前的搜索", async () => {
  await requestMailSearch(
    async () => false,
    () => true,
  );
  const search = vi.fn();
  const off = onMailSearchRequest(search);
  expect(search).not.toHaveBeenCalled();
  off();
  await requestMailSearch(
    async () => true,
    () => true,
  );
  const stop = onMailSearchRequest(search);
  try {
    expect(search).toHaveBeenCalledOnce();
  } finally {
    stop();
  }
});

test("迟到的按需邮件页不消费旧来源的搜索意图", async () => {
  let valid = true;
  await requestMailSearch(
    async () => true,
    () => valid,
  );
  valid = false;
  const search = vi.fn();
  const off = onMailSearchRequest(search);
  try {
    expect(search).not.toHaveBeenCalled();
  } finally {
    off();
  }
});
