// قرارداد گزارش اجراکننده: ثبت سفارش با اجرای کامل یکی نیست.
export const RUNNER_REPORT_STATUSES = ["sent", "failed", "canceled"] as const;

export function isRunnerReportStatus(status: string) {
  return (RUNNER_REPORT_STATUSES as readonly string[]).includes(status);
}

/** شناسه‌های آزمایشی یا placeholder مدرک ثبت واقعی سفارش نیستند. */
export function validBrokerOrderReference(value: unknown) {
  if (value == null) return null;
  const reference = String(value).trim();
  if (!reference) return null;
  const ids = reference.split(",").map((part) => part.trim().split("@")[0]?.trim().toLowerCase());
  if (ids.some((id) => !id || id === "0" || id === "ok" || id === "dry-run")) return null;
  return reference;
}

type RejectableOrder = {
  source: string;
  status: string;
  needs_approval: boolean;
  ledger_applied?: boolean;
  broker_order_id: string | null;
};

/** فقط پیشنهاد منتظر تأیید آزاد می‌شود؛ سفارش ارسال‌شده دوباره تأیید نمی‌شود. */
export function canApproveOrder(order: { status: string; needs_approval: boolean }) {
  return order.status === "pending" && order.needs_approval;
}

/** رد پیشنهاد یا اصلاح رکورد انجام‌شدهٔ فاقد مدرک؛ سفارش واقعی قابل رد از داشبورد نیست. */
export function canRejectOrder(order: RejectableOrder) {
  if (order.status === "pending" && order.needs_approval) return true;
  return order.source.startsWith("bot:") && order.status === "filled" &&
    order.ledger_applied === false && !validBrokerOrderReference(order.broker_order_id);
}
