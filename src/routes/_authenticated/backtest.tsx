import { createFileRoute } from "@tanstack/react-router";

import { VpsSetupGuide } from "@/components/VpsSetupGuide";

export const Route = createFileRoute("/_authenticated/backtest")({
  head: () => ({
    meta: [
      { title: "راه‌اندازی ربات روی VPS — داشبورد صندوق‌های طلا" },
      {
        name: "description",
        content: "راهنمای دانلود فایل‌ها، نصب پیش‌نیازها و اجرای ربات معامله‌گر روی VPS.",
      },
      { property: "og:title", content: "راه‌اندازی ربات روی VPS" },
      {
        property: "og:description",
        content: "راهنمای آماده‌سازی و اجرای ربات معامله‌گر صندوق‌های طلا روی VPS.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VpsSetupPage,
});

function VpsSetupPage() {
  return (
    <main className="mx-auto max-w-3xl p-4 sm:py-8">
      <VpsSetupGuide />
    </main>
  );
}