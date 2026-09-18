import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/pending")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "در انتظار تأیید — داشبورد چرخش صندوق‌های طلا" },
      {
        name: "description",
        content: "حساب شما ساخته شد و در انتظار تأیید مدیر داشبورد است.",
      },
      { property: "og:title", content: "در انتظار تأیید — داشبورد چرخش صندوق‌های طلا" },
      {
        property: "og:description",
        content: "حساب شما ساخته شد و در انتظار تأیید مدیر داشبورد است.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PendingPage,
});

function PendingPage() {
  const navigate = useNavigate();
  return (
    <div dir="rtl" className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6 space-y-4 text-center">
        <h1 className="text-lg font-bold">در انتظار تأیید</h1>
        <p className="text-sm text-muted-foreground">
          حساب شما ساخته شد ولی هنوز توسط مدیر تأیید نشده است. پس از تأیید، با همین ایمیل و رمز
          می‌توانید وارد داشبورد شوید.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="w-full rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
        >
          بررسی دوباره
        </button>
        <button
          type="button"
          onClick={async () => {
            await supabase.auth.signOut();
            navigate({ to: "/", replace: true });
          }}
          className="w-full text-xs text-muted-foreground underline"
        >
          خروج
        </button>
      </div>
    </div>
  );
}
