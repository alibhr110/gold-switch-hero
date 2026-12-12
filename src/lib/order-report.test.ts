import { describe, expect, it } from "vitest";
import { canApproveOrder, canRejectOrder, isRunnerReportStatus, validBrokerOrderReference } from "./order-report";

describe("گزارش سفارش کارگزاری", () => {
  it("پیشنهاد منتظر تأیید قابل آزادسازی است ولی سفارش ارسال‌شده یا بسته دست‌نخورده می‌ماند", () => {
    expect(canApproveOrder({ status: "pending", needs_approval: true })).toBe(true);
    expect(canApproveOrder({ status: "pending", needs_approval: false })).toBe(false);
    for (const status of ["sent", "filled", "failed", "canceled"]) {
      expect(canApproveOrder({ status, needs_approval: true })).toBe(false);
    }
  });
  it("اجرا کننده نمی‌تواند بدون تطبیق پرتفو وضعیت انجام‌شده بسازد", () => {
    expect(isRunnerReportStatus("filled")).toBe(false);
    expect(isRunnerReportStatus("sent")).toBe(true);
  });

  it("شناسه آزمایشی یا جایگزین به‌عنوان سفارش واقعی پذیرفته نمی‌شود", () => {
    expect(validBrokerOrderReference("DRY-RUN@100×142")).toBeNull();
    expect(validBrokerOrderReference("ok")).toBeNull();
    expect(validBrokerOrderReference("0")).toBeNull();
  });

  it("شناسه‌های واقعی سفارش پلکانی پذیرفته می‌شوند", () => {
    expect(validBrokerOrderReference("12345@702000×100, 12346@702000×42")).toBe(
      "12345@702000×100, 12346@702000×42",
    );
  });

  it("فقط رکورد انجام‌شدهٔ بدون مدرک و تطبیق‌نیافته قابل اصلاح است", () => {
    expect(canRejectOrder({ source: "bot:initial", status: "filled", needs_approval: false, ledger_applied: false, broker_order_id: null })).toBe(true);
    expect(canRejectOrder({ source: "bot:initial", status: "filled", needs_approval: false, ledger_applied: false, broker_order_id: "12345@100×10" })).toBe(false);
    expect(canRejectOrder({ source: "bot:initial", status: "filled", needs_approval: false, ledger_applied: true, broker_order_id: null })).toBe(false);
  });
});
