import { describe, expect, it } from "vitest";
import { botMarketOpen, buyQuantity, entryTarget, rotationTarget } from "./bot-start";
const bot = { funds: ["عیار", "جواهر"], ref_symbol: "جواهر", holding: null, units: 0 };
describe("خرید صندوق مبنا", () => {
  it("جفت عیار جواهر با جواهر آغاز می‌شود", () => expect(entryTarget(bot, [])).toBe("جواهر"));
  it("چندصندوقی با عیار آغاز می‌شود", () => expect(entryTarget({ ...bot, funds: ["مثقال", "کهربا", "طلا", "عیار", "جواهر", "گنج"], ref_symbol: "عیار" }, [])).toBe("عیار"));
  it("روشن کردن دوباره موجودی را تغییر نمی‌دهد", () => expect(entryTarget({ ...bot, holding: "عیار", units: 100 }, [])).toBeNull());
  it("سفارش دستی منتظر تأیید تکرار نمی‌شود", () => expect(entryTarget(bot, [{ source: "bot:initial", status: "pending", side: "buy" }])).toBeNull());
  it("ثبت سفارش خرید انجام‌شده محسوب نمی‌شود", () => expect(entryTarget(bot, [{ source: "bot:initial", status: "filled", side: "buy", ledger_applied: false }])).toBeNull());
  it("پس از فروش مقصد چرخش انتخاب می‌شود", () => expect(entryTarget(bot, [{ source: "bot:rotation:جواهر", status: "filled", side: "sell", ledger_applied: true }])).toBe("جواهر"));
  it("کارمزد خرید ۰٫۱۲ درصد در حجم لحاظ می‌شود", () => expect(buyQuantity(100120, 0, 1000)).toBe(100));
  it("نقد رزروشده قابل خرید نیست", () => expect(buyQuantity(100120, 100120, 1000)).toBe(0));
  it("بدون ask خرید ندارد", () => expect(buyQuantity(100120, 0, 0)).toBe(0));
  it("خارج ساعت بازار خرید ندارد", () => expect(botMarketOpen(new Date("2026-10-20T06:00:00Z"))).toBe(false));
  it("ساعت ۱۳:۳۲ تهران بازار باز است", () => expect(botMarketOpen(new Date("2026-10-20T10:02:00Z"))).toBe(true));
  it("چرخش از صندوق فعلی جواهر به عیار", () => {
    const rows = [0,1,2].flatMap((i) => [{ symbol: "جواهر", t: `2026-10-20T10:0${i}:00Z`, price: i===2 ? 110 : 100 }, { symbol: "عیار", t: `2026-10-20T10:0${i}:00Z`, price: 100 }]);
    expect(rotationTarget({ ...bot, holding: "جواهر", units: 100 }, rows, 3, 0.4)).toBe("عیار");
  });
});