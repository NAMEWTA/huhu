import { expect, test } from "vitest";
import { displayGroupedMoney, displayMoney } from "../src/shared/money.js";

test("界面金额整数部分按千分位分组，小数与负号保持", () => {
  expect(displayGroupedMoney("123456", "CNY")).toBe("CNY 1,234.56");
  expect(displayGroupedMoney("-1500000050", "TWD")).toBe("TWD -15,000,000.50");
  expect(displayGroupedMoney("42", "TWD")).toBe("TWD 0.42");
  expect(displayGroupedMoney("999", "JPY")).toBe("JPY 999");
  expect(displayGroupedMoney("1234567", "JPY")).toBe("JPY 1,234,567");
  expect(displayGroupedMoney("9007199254740993123", "TWD")).toBe("TWD 90,071,992,547,409,931.23");
});

test("引擎与图表使用的 displayMoney 不加分隔符", () => {
  expect(displayMoney("123456", "CNY")).toBe("CNY 1234.56");
});
