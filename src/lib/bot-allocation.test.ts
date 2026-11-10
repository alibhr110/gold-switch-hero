import { describe, expect, it } from "vitest";
import { allocatedLiquidationAllowed } from "./bot-allocation";

describe("مجوز تحویل فروش اولیه به ربات", () => {
  const sale = { symbol: "دسینا1", source: "bot:liquidate:دسینا1", side: "sell", quantity: 100 };
  it("سفارش قدیمی فروش دسینا با تخصیص نقد ارسال نمی‌شود", () => {
    expect(allocatedLiquidationAllowed({ allocation_mode: "cash", seed_assets: [] }, sale, [])).toBe(false);
  });
  it("فروش ۱۰۰ واحد بیشتر از تخصیص ۴۰ واحد ارسال نمی‌شود", () => {
    expect(allocatedLiquidationAllowed({ allocation_mode: "assets", seed_assets: [{ symbol: "دسینا1", units: 40 }] }, sale, [])).toBe(false);
  });
  it("فروش ۱۰۰ واحد تخصیص‌یافته ارسال می‌شود", () => {
    expect(allocatedLiquidationAllowed({ allocation_mode: "assets", seed_assets: [{ symbol: "دسینا1", units: 100 }] }, sale, [])).toBe(true);
  });
  it("فروش قبلاً تأییدشده دوباره ارسال نمی‌شود", () => {
    expect(allocatedLiquidationAllowed({ allocation_mode: "assets", seed_assets: [{ symbol: "دسینا1", units: 100 }] }, sale, [{ ...sale, status: "filled", ledger_applied: true }])).toBe(false);
  });
});