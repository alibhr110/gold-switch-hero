#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ربات معامله‌گر اعتبار تابان
---------------------------
۱) لاگین در سایت کارگزاری (با خواندن کپچا) و برداشتن tokenapi از کوکی
۲) گرفتن سفارش‌های در انتظار از داشبورد
۳) ثبت سفارش روی کارگزاری و گزارش نتیجه

این فایل روی VPS ایرانی شما اجرا می‌شود. نام کاربری و رمز فقط همین‌جا می‌ماند.
"""

import io
import re
import time
import json
import traceback

import requests

# ---------------------------------------------------------------- تنظیمات
DASHBOARD = "https://gold-switch-hero.lovable.app"
INGEST_TOKEN = "PUT-YOUR-INGEST-TOKEN-HERE"

BROKER_BASE = "https://api.etebarrahnama.ir"          # ← آدرس پایه کارگزاری خودتان
LOGIN_URL = BROKER_BASE + "/api/Account/Login"         # ← آدرس لاگین
CAPTCHA_URL = BROKER_BASE + "/api/Account/Captcha"     # ← آدرس تصویر کپچا
ORDER_URL = BROKER_BASE + "/api/Order/Post"            # ← آدرس ثبت سفارش

USERNAME = "PUT-USERNAME"
PASSWORD = "PUT-PASSWORD"

POLL_SECONDS = 5          # فاصله بررسی سفارش‌های جدید
HEARTBEAT_SECONDS = 60    # فاصله گزارش سلامت
DRY_RUN = True            # تا وقتی True است سفارش واقعی ارسال نمی‌شود

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")

session = requests.Session()
session.headers.update({"User-Agent": UA, "Accept": "application/json"})

TOKEN = None
LAST_LOGIN = 0


# ------------------------------------------------------------- خواندن کپچا
def solve_captcha(image_bytes: bytes) -> str:
    """تشخیص ارقام کپچا. ابتدا tesseract؛ در صورت نیاز مدل آموزش‌دیده جایگزین شود."""
    from PIL import Image, ImageOps, ImageFilter
    import pytesseract

    img = Image.open(io.BytesIO(image_bytes)).convert("L")
    img = ImageOps.autocontrast(img)
    img = img.resize((img.width * 3, img.height * 3), Image.LANCZOS)
    img = img.filter(ImageFilter.MedianFilter(3))
    img = img.point(lambda p: 255 if p > 140 else 0)
    text = pytesseract.image_to_string(
        img, config="--psm 7 -c tessedit_char_whitelist=0123456789"
    )
    return re.sub(r"\D", "", text)


# ------------------------------------------------------------------ لاگین
def login() -> bool:
    """لاگین و برداشتن tokenapi از کوکی یا بدنه پاسخ."""
    global TOKEN, LAST_LOGIN
    for attempt in range(6):
        try:
            cap = session.get(CAPTCHA_URL, timeout=20)
            cap.raise_for_status()
            # بعضی پیاده‌سازی‌ها کپچا را به‌صورت base64 در JSON می‌دهند
            if cap.headers.get("content-type", "").startswith("application/json"):
                body = cap.json()
                import base64
                raw = base64.b64decode(re.sub(r"^data:.*?,", "", body.get("image", "")))
                captcha_key = body.get("key")
            else:
                raw = cap.content
                captcha_key = None

            code = solve_captcha(raw)
            if not code:
                continue

            payload = {"username": USERNAME, "password": PASSWORD, "captcha": code}
            if captcha_key:
                payload["captchaKey"] = captcha_key

            res = session.post(LOGIN_URL, json=payload, timeout=25)
            token = session.cookies.get("tokenapi")
            if not token:
                try:
                    data = res.json()
                    token = data.get("tokenapi") or data.get("token")
                except Exception:
                    token = None

            if token:
                TOKEN = token
                LAST_LOGIN = time.time()
                session.headers["Authorization"] = "BasicAuthentication " + token
                print("[login] ok")
                return True

            print(f"[login] failed ({attempt + 1}): {res.status_code} {res.text[:200]}")
        except Exception as exc:
            print("[login] error:", exc)
        time.sleep(3)
    return False


# ------------------------------------------------------------- داشبورد API
def dash_get(path):
    return session.get(
        DASHBOARD + path, headers={"X-Ingest-Token": INGEST_TOKEN}, timeout=25
    )


def dash_post(path, body):
    return session.post(
        DASHBOARD + path,
        headers={"X-Ingest-Token": INGEST_TOKEN, "Content-Type": "application/json"},
        data=json.dumps(body),
        timeout=25,
    )


def heartbeat(logged_in, error=None, note=None, fresh=False):
    try:
        dash_post("/api/public/bot/heartbeat",
                  {"loggedIn": logged_in, "error": error, "note": note, "freshLogin": fresh})
    except Exception as exc:
        print("[heartbeat] error:", exc)


def report(order_id, status, broker_order_id=None, error=None, raw=None):
    try:
        dash_post("/api/public/orders/report", {
            "id": order_id, "status": status,
            "brokerOrderId": broker_order_id, "error": error, "raw": raw,
        })
    except Exception as exc:
        print("[report] error:", exc)


# ------------------------------------------------------------- ثبت سفارش
def place_order(order, quotes, max_dev_pct):
    """قبل از ارسال، قیمت با قیمت لحظه‌ای مقایسه می‌شود."""
    live = next((q for q in quotes if q["symbol"] == order["symbol"]), None)
    ref = None
    if live:
        ref = live.get("ask") if order["side"] == "buy" else live.get("bid")
        ref = ref or live.get("last")
    if ref:
        dev = abs(float(order["price"]) / float(ref) - 1) * 100
        if dev > float(max_dev_pct):
            return None, f"price deviation {dev:.2f}% > {max_dev_pct}%"

    payload = {
        # ← این بدنه را با چیزی که در تب Network دیده‌اید تطبیق دهید
        "symbolName": order["symbol"],
        "price": int(float(order["price"])),
        "quantity": int(float(order["quantity"])),
        "side": 1 if order["side"] == "buy" else 2,
        "validity": "Day",
    }
    if DRY_RUN:
        print("[dry-run] would send:", payload)
        return "DRY-RUN", None

    res = session.post(ORDER_URL, json=payload, timeout=25)
    if res.status_code == 401:
        raise PermissionError("token expired")
    try:
        data = res.json()
    except Exception:
        data = {"text": res.text[:500]}
    if res.status_code >= 400:
        return None, f"HTTP {res.status_code}: {json.dumps(data, ensure_ascii=False)[:300]}"
    return str(data.get("orderId") or data.get("id") or "ok"), None


# ----------------------------------------------------------------- حلقه
def main():
    last_beat = 0
    if not login():
        heartbeat(False, error="login failed")

    while True:
        try:
            res = dash_get("/api/public/orders/pending")
            if res.status_code != 200:
                print("[pending]", res.status_code, res.text[:200])
                time.sleep(POLL_SECONDS)
                continue
            body = res.json()
            orders = body.get("orders", [])
            quotes = body.get("quotes", [])
            max_dev = body.get("maxPriceDevPct", 1)

            for order in orders:
                report(order["id"], "sent")
                try:
                    broker_id, err = place_order(order, quotes, max_dev)
                except PermissionError:
                    if login():
                        heartbeat(True, fresh=True)
                        broker_id, err = place_order(order, quotes, max_dev)
                    else:
                        broker_id, err = None, "re-login failed"
                if err:
                    print("[order] failed:", err)
                    report(order["id"], "failed", error=err)
                else:
                    print("[order] ok:", order["symbol"], order["side"], broker_id)
                    report(order["id"], "filled", broker_order_id=broker_id)

            if time.time() - last_beat > HEARTBEAT_SECONDS:
                heartbeat(TOKEN is not None, note="idle" if not orders else "working")
                last_beat = time.time()

        except Exception:
            traceback.print_exc()
            heartbeat(TOKEN is not None, error=traceback.format_exc()[-500:])

        time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
