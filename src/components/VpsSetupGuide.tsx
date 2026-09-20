import { Download, Server } from "lucide-react";

export function VpsSetupGuide({ compact = false }: { compact?: boolean }) {
  return (
    <section className={compact ? "space-y-3" : "rounded-lg border border-border bg-card p-5"} dir="rtl">
      <div className="flex items-center gap-2">
        <Server className="size-5 text-primary" aria-hidden="true" />
        <h2 className="text-base font-bold">راه‌اندازی ربات روی VPS</h2>
      </div>
      <ol className="mt-4 list-decimal space-y-3 pr-5 text-sm leading-7 text-foreground">
        <li>
          سه فایل زیر را دانلود کنید و کنار هم روی VPS قرار دهید:
          <div className="mt-2 flex flex-wrap gap-2">
            <a href="/taban_bot.py" download className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-primary hover:bg-accent">
              <Download className="size-3.5" /> taban_bot.py
            </a>
            <a href="/solve_captcha.py" download className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-primary hover:bg-accent">
              <Download className="size-3.5" /> solve_captcha.py
            </a>
            <a href="/captcha_model.npz" download className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-primary hover:bg-accent">
              <Download className="size-3.5" /> captcha_model.npz
            </a>
          </div>
        </li>
        <li>
          ابزارهای لازم را نصب کنید:
          <pre className="mt-2 overflow-x-auto rounded-md bg-muted p-2 text-left text-xs" dir="ltr">pip install requests numpy pillow</pre>
        </li>
        <li>ربات اطلاعات حساب‌های کارگزاری را از داشبورد دریافت می‌کند؛ حساب را ابتدا در صفحه «حساب معاملاتی» تعریف کنید.</li>
        <li>
          ابتدا با حالت آزمایشی اجرا کنید و پس از بررسی، معامله واقعی را فعال کنید.
          <pre className="mt-2 overflow-x-auto rounded-md bg-muted p-2 text-left text-xs" dir="ltr">python3 taban_bot.py</pre>
        </li>
        <li>
          برای اجرای مداوم روی سرور:
          <pre className="mt-2 overflow-x-auto rounded-md bg-muted p-2 text-left text-xs" dir="ltr">nohup python3 taban_bot.py &gt; bot.log 2&gt;&amp;1 &amp;</pre>
        </li>
      </ol>
      <p className="mt-4 text-xs leading-6 text-muted-foreground">
        برای شروع، حالت آزمایشی را روشن نگه دارید و پس از مشاهده لاگین موفق و دریافت صحیح پرتفو، معامله واقعی را فعال کنید.
      </p>
    </section>
  );
}