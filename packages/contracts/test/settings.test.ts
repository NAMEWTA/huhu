import { expect, test } from "vitest";
import { mergeSettings, SettingsSchema } from "../src/settings.js";

test("邮件中栏缺省或无效时使用 336px，已设置的有效宽度继续生效", () => {
  const defaults = SettingsSchema.parse({});
  expect(defaults.mail).toEqual({ accountWidth: 260, contactWidth: 336 });
  expect(SettingsSchema.parse({ mail: { accountWidth: 320, contactWidth: 400 } }).mail).toEqual({
    accountWidth: 320,
    contactWidth: 336,
  });
  expect(mergeSettings(defaults, { mail: { contactWidth: 280 } }).mail).toEqual({
    accountWidth: 260,
    contactWidth: 280,
  });
});
