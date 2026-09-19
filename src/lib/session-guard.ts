// نگهبان نشست داشبورد:
// ۱) «مرا به خاطر بسپار» پیش‌فرض خاموش است؛ اگر خاموش باشد با بسته‌شدن کامل مرورگر
//    نشست پاک می‌شود (نشانه‌ی sessionStorage از بین می‌رود).
// ۲) پس از ۳۰ دقیقه بی‌کاری (بدون کلیک/تایپ/اسکرول) کاربر خودکار خارج می‌شود.

import { supabase } from "@/integrations/supabase/client";

const REMEMBER_KEY = "auth:remember-me";
const TAB_KEY = "auth:tab-alive";
export const INACTIVITY_MS = 30 * 60 * 1000;

export function setRememberMe(remember: boolean) {
  if (typeof window === "undefined") return;
  if (remember) localStorage.setItem(REMEMBER_KEY, "1");
  else localStorage.removeItem(REMEMBER_KEY);
  sessionStorage.setItem(TAB_KEY, "1");
}

export function isRememberMe() {
  return typeof window !== "undefined" && localStorage.getItem(REMEMBER_KEY) === "1";
}

/** اگر «مرا به خاطر بسپار» خاموش بوده و مرورگر بسته شده، نشست را پاک می‌کند. */
export async function enforceBrowserSessionPolicy() {
  if (typeof window === "undefined") return false;
  if (isRememberMe()) {
    sessionStorage.setItem(TAB_KEY, "1");
    return false;
  }
  if (sessionStorage.getItem(TAB_KEY) === "1") return false;
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    await supabase.auth.signOut();
    return true;
  }
  return false;
}

/** شمارش بی‌کاری؛ با هر فعالیت کاربر ریست می‌شود. onTimeout پس از ۳۰ دقیقه اجرا می‌شود. */
export function startInactivityWatch(onTimeout: () => void) {
  if (typeof window === "undefined") return () => {};
  let timer: ReturnType<typeof setTimeout>;
  const reset = () => {
    clearTimeout(timer);
    timer = setTimeout(onTimeout, INACTIVITY_MS);
  };
  const events = ["click", "keydown", "mousemove", "touchstart", "scroll", "visibilitychange"];
  for (const e of events) window.addEventListener(e, reset, { passive: true });
  reset();
  return () => {
    clearTimeout(timer);
    for (const e of events) window.removeEventListener(e, reset);
  };
}
