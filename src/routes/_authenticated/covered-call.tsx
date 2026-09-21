import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Calculator as CalcIcon, ScanLine } from "lucide-react";

import { CoveredCallCalculator } from "@/components/cc/CoveredCallCalculator";
import { OpportunityScanner } from "@/components/cc/OpportunityScanner";
import type { CoveredCallInputs } from "@/lib/cc/covered-call";
import type { OptionRow } from "@/lib/cc/sample-options";

export const Route = createFileRoute("/_authenticated/covered-call")({
  head: () => ({
    meta: [
      { title: "داشبورد کاوردکال — داشبورد صندوق‌های طلا" },
      {
        name: "description",
        content:
          "اسکنر فرصت‌ها و ماشین‌حساب استراتژی کاوردکال (فروش اختیار خرید پوششی) برای بازار اختیار معامله بورس تهران.",
      },
      { property: "og:title", content: "داشبورد کاوردکال — داشبورد صندوق‌های طلا" },
      {
        property: "og:description",
        content:
          "اسکنر فرصت‌ها و ماشین‌حساب استراتژی کاوردکال برای اختیار معامله بورس تهران.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CoveredCallPage,
});

type Tab = "scanner" | "calculator";

function CoveredCallPage() {
  const [tab, setTab] = useState<Tab>("scanner");
  const [calcInitial, setCalcInitial] = useState<Partial<CoveredCallInputs>>();

  const sendToCalculator = (row: OptionRow) => {
    setCalcInitial({
      symbol: row.symbol,
      underlyingPrice: row.underlyingAsk || row.underlyingPrice,
      strikePrice: row.strikePrice,
      premium: row.ask,
      contractSize: row.contractSize,
      expiryDate: row.expiryDate,
    });
    setTab("calculator");
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6" dir="rtl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">داشبورد کاوردکال</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            استراتژی فروش اختیار خرید پوششی — بورس تهران. داده‌های شما در مرورگر ذخیره می‌شود.
          </p>
        </div>
        <div className="flex gap-1 rounded-md border border-border bg-card p-1">
          <TabBtn active={tab === "scanner"} onClick={() => setTab("scanner")}>
            <ScanLine className="h-4 w-4" />
            اسکنر فرصت‌ها
          </TabBtn>
          <TabBtn active={tab === "calculator"} onClick={() => setTab("calculator")}>
            <CalcIcon className="h-4 w-4" />
            ماشین‌حساب
          </TabBtn>
        </div>
      </div>

      {tab === "scanner" ? (
        <OpportunityScanner onSendToCalculator={sendToCalculator} />
      ) : (
        <CoveredCallCalculator initial={calcInitial} />
      )}
    </main>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
        active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}
