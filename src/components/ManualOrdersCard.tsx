import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { approveOrder, rejectOrder } from "@/lib/strategies.functions";

type Order = {
  id: number;
  symbol: string;
  side: string;
  quantity: number;
  price: number;
  source: string;
  created_at: string;
};

export function ManualOrdersCard({ orders, onDone }: { orders: Order[]; onDone: () => void }) {
  const approve = useServerFn(approveOrder);
  const reject = useServerFn(rejectOrder);
  const approveMut = useMutation({
    mutationFn: (v: { id: number; quantity: number; price: number }) => approve({ data: v }),
    onSuccess: onDone,
  });
  const rejectMut = useMutation({
    mutationFn: (id: number) => reject({ data: { id } }),
    onSuccess: onDone,
  });

  if (!orders.length) return null;

  return (
    <div className="rounded-lg border border-amber-500/40 bg-card p-4 space-y-3">
      <h2 className="text-sm font-semibold">✋ سیگنال‌های در انتظار تأیید دستی</h2>
      <div className="space-y-2">
        {orders.map((o) => (
          <ManualRow
            key={o.id}
            order={o}
            onApprove={(quantity, price) => approveMut.mutate({ id: o.id, quantity, price })}
            onReject={() => rejectMut.mutate(o.id)}
          />
        ))}
      </div>
    </div>
  );
}

function ManualRow({
  order,
  onApprove,
  onReject,
}: {
  order: Order;
  onApprove: (q: number, p: number) => void;
  onReject: () => void;
}) {
  const [qty, setQty] = useState(String(order.quantity));
  const [price, setPrice] = useState(String(order.price));
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-border p-2 text-xs">
      <span className={order.side === "buy" ? "text-emerald-500" : "text-rose-500"}>
        {order.side === "buy" ? "خرید" : "فروش"}
      </span>
      <span className="font-semibold">{order.symbol}</span>
      <input
        value={qty}
        dir="ltr"
        onChange={(e) => setQty(e.target.value)}
        className="w-28 rounded border border-border bg-background px-2 py-1 font-mono"
      />
      <input
        value={price}
        dir="ltr"
        onChange={(e) => setPrice(e.target.value)}
        className="w-28 rounded border border-border bg-background px-2 py-1 font-mono"
      />
      <button
        onClick={() => onApprove(Number(qty), Number(price))}
        className="rounded bg-primary px-3 py-1 font-semibold text-primary-foreground"
      >
        تأیید و ارسال
      </button>
      <button onClick={onReject} className="rounded border border-border px-3 py-1">
        رد
      </button>
      <span className="text-muted-foreground">{order.source}</span>
    </div>
  );
}
