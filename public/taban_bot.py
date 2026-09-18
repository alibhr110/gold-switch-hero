#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ربات معامله‌گر اعتبار تابان
---------------------------
۱) لاگین در online.etebartaban.ir با حل خودکار کپچا (مدل captcha_model.npz)
۲) گرفتن سفارش‌های در انتظار از داشبورد
۳) ثبت سفارش روی کارگزاری و گزارش نتیجه

روی VPS ایرانی اجرا می‌شود. نام کاربری و رمز فقط همین‌جا می‌ماند.

پیش‌نیاز:
    pip install requests numpy pillow
    فایل‌های کنار هم: taban_bot.py ، solve_captcha.py ، captcha_model.npz
"""

import json
import time
import traceback

import requests

from solve_captcha import solve_with_confidence

# ---------------------------------------------------------------- تنظیمات
DASHBOARD = "https://gold-switch-hero.lovable.app"
INGEST_TOKEN = "PUT-YOUR-INGEST-TOKEN-HERE"

BROKER = "etebartaban"
ONLINE_ORIGIN = f"https://online.{BROKER}.ir"
API_BASE = f"https://api2.{BROKER}.ir"
AUTH_COOKIE_NAME = "AuthCookie_OnlineCookie"

CAPTCHA_URL = f"{API_BASE}/Web/V1/Authenticate/GetCaptchaImage/Captcha"
LOGIN_URL = f"{API_BASE}/Web/V2/Authenticate/Login"
ORDER_URL = f"{API_BASE}/Web/V1/Order/Post"
PORTFOLIO_URL = f"{API_BASE}/Web/V1/RealtimePortfolio/Get/RealtimePortfolio?GetJustHasRemain=true"
REMAIN_URL = f"{API_BASE}/Web/V1/Accounting/Remain"

USERNAME = "PUT-USERNAME"
PASSWORD = "PUT-PASSWORD"

ORDER_SIDE_BUY = 65
ORDER_SIDE_SELL = 86
ORDER_VALIDITY_DAY = 74

# کد ISIN به‌صورت خودکار از TSETMC پیدا می‌شود.
# اگر برای نمادی خواستید دستی تعیین کنید، این‌جا مقدار بدهید (اولویت با همین است).
ISIN_OVERRIDE = {
    # "طلا": "IRTKGOLD0001",
}

TSE_CDN = "http://cdn.tsetmc.com"
_isin_cache = {}


def _tse_norm(s):
    return (s or "").replace("ي", "ی").replace("ك", "ک").replace(" ", "").replace("\u200c", "").strip()


def _tse_get(url):
    res = requests.get(url, headers={
        "User-Agent": UA,
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "fa,en;q=0.9",
        "Referer": "http://www.tsetmc.com/",
    }, timeout=20)
    res.raise_for_status()
    return res.json()


def resolve_isin(symbol):
    """نماد فارسی ←→ کد ISIN، مستقیماً از دیتای TSETMC."""
    if symbol in ISIN_OVERRIDE and ISIN_OVERRIDE[symbol].strip():
        return ISIN_OVERRIDE[symbol].strip()
    if symbol in _isin_cache:
        return _isin_cache[symbol]

    target = _tse_norm(symbol)
    data = _tse_get(f"{TSE_CDN}/api/Instrument/GetInstrumentSearch/{requests.utils.quote(symbol)}")
    items = data.get("instrumentSearch") or []
    match = (
        next((x for x in items if _tse_norm(x.get("lVal18AFC")) == target and x.get("lastDate") == 1), None)
        or next((x for x in items if _tse_norm(x.get("lVal18AFC")) == target), None)
        or (items[0] if items else None)
    )
    if not match:
        raise RuntimeError(f"نماد {symbol} در TSETMC پیدا نشد")

    # بعضی پاسخ‌های جست‌وجو خودشان کد ISIN دارند
    isin = (match.get("insCode_C") or match.get("instrumentID") or "").strip()
    if not isin:
        ins_code = str(match.get("insCode") or "").strip()
        if not ins_code:
            raise RuntimeError(f"insCode برای {symbol} پیدا نشد")
        info = _tse_get(f"{TSE_CDN}/api/Instrument/GetInstrumentInfo/{ins_code}")
        inner = info.get("instrumentInfo") or {}
        isin = str(inner.get("instrumentID") or inner.get("cIsin") or "").strip()
    if not isin:
        raise RuntimeError(f"کد ISIN برای {symbol} پیدا نشد")

    _isin_cache[symbol] = isin
    print(f"[isin] {symbol} -> {isin}")
    return isin

POLL_SECONDS = 5           # فاصله بررسی سفارش‌های جدید
HEARTBEAT_SECONDS = 60     # فاصله گزارش سلامت
RELOGIN_SECONDS = 20 * 60  # لاگین دوباره پیشگیرانه
MIN_CAPTCHA_CONFIDENCE = 0.45
DRY_RUN = True             # تا وقتی True است سفارش واقعی ارسال نمی‌شود

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")

session = requests.Session()
TOKEN = None
LAST_LOGIN = 0.0


def _headers(json_body=False, auth=True):
    h = {
        "User-Agent": UA,
        "Accept": "*/*",
        "Accept-Language": "fa-IR,fa;q=0.9,en;q=0.8",
        "Origin": ONLINE_ORIGIN,
        "Referer": ONLINE_ORIGIN + "/",
        "X-Requested-With": "XMLHttpRequest",
    }
    if json_body:
        h["Content-Type"] = "application/json"
    if auth and TOKEN:
        h["Lstoken"] = TOKEN
    return h


# ------------------------------------------------------------------ لاگین
def _get_captcha():
    """خروجی: (captcha_key یا None, بایت‌های تصویر)"""
    res = session.get(CAPTCHA_URL, headers=_headers(auth=False), timeout=20)
    res.raise_for_status()
    if "image" in res.headers.get("Content-Type", ""):
        key = (res.headers.get("Captcha-Key") or res.headers.get("CaptchaKey")
               or session.cookies.get("CaptchaKey"))
        return key, res.content

    import base64
    data = res.json()
    inner = data.get("Data", data)
    if not isinstance(inner, dict):
        raise RuntimeError("ساختار پاسخ کپچا شناخته نشد: " + json.dumps(data, ensure_ascii=False)[:300])

    # کلید کپچا: هر فیلدی که در نامش Key یا Id باشد
    key = None
    for k, v in inner.items():
        if isinstance(v, (str, int)) and ("key" in k.lower() or k.lower().endswith("id")):
            key = str(v)
            break

    # تصویر: هر رشته طولانی که base64 معتبر باشد (معمولاً فیلد Captcha)
    image_b64 = None
    for k in ("Captcha", "CaptchaImage", "Image", "Base64Image", "ImageBase64", "CaptchaImageBase64"):
        v = inner.get(k)
        if isinstance(v, str) and len(v) > 100:
            image_b64 = v
            break
    if image_b64 is None:
        for v in inner.values():
            if isinstance(v, str) and len(v) > 100:
                image_b64 = v
                break
    if image_b64 is None:
        raise RuntimeError("ساختار پاسخ کپچا شناخته نشد: " + json.dumps(data, ensure_ascii=False)[:300])

    raw = image_b64.split(",")[-1].strip()
    raw += "=" * (-len(raw) % 4)
    return key, base64.b64decode(raw)


def _decode_token(raw):
    if raw is None:
        return None
    token = str(raw).strip()
    if token.startswith('"') and token.endswith('"'):
        try:
            token = json.loads(token)
        except json.JSONDecodeError:
            token = token.strip('"')
    return token


def login(max_attempts=12):
    """لاگین با حل کپچا. کوکی AuthCookie_OnlineCookie در session می‌ماند."""
    global TOKEN, LAST_LOGIN
    last_error = None
    for attempt in range(1, max_attempts + 1):
        try:
            key, image = _get_captcha()
            code, conf = solve_with_confidence(image)
            if conf < MIN_CAPTCHA_CONFIDENCE or len(code) != 4:
                print(f"[login] کپچای کم‌اطمینان ({code}, {conf:.2f}) — تصویر جدید")
                continue

            payload = {"UserName": USERNAME, "Password": PASSWORD, "Captcha": code}
            if key:
                payload["CaptchaKey"] = key

            res = session.post(LOGIN_URL, data=json.dumps(payload),
                               headers=_headers(json_body=True, auth=False), timeout=25)
            try:
                data = res.json()
            except ValueError:
                last_error = res.text[:300]
                print(f"[login] پاسخ JSON نبود: {last_error}")
                continue

            token = _decode_token((data.get("Data") or {}).get("Token"))
            if data.get("IsSuccessfull") and token:
                TOKEN = token
                LAST_LOGIN = time.time()
                print(f"[login] ok (تلاش {attempt}، کپچا {code})")
                return True

            last_error = json.dumps(data, ensure_ascii=False)[:300]
            print(f"[login] ناموفق (تلاش {attempt}): {last_error}")
        except Exception as exc:
            last_error = str(exc)
            print("[login] خطا:", exc)
        time.sleep(2)

    TOKEN = None
    print("[login] شکست نهایی:", last_error)
    return False


def ensure_login():
    if TOKEN is None or time.time() - LAST_LOGIN > RELOGIN_SECONDS:
        return login()
    return True


# ------------------------------------------------------------- داشبورد API
def dash_get(path):
    return requests.get(DASHBOARD + path,
                        headers={"X-Ingest-Token": INGEST_TOKEN, "User-Agent": UA}, timeout=25)


def dash_post(path, body):
    return requests.post(DASHBOARD + path,
                         headers={"X-Ingest-Token": INGEST_TOKEN, "User-Agent": UA,
                                  "Content-Type": "application/json"},
                         data=json.dumps(body), timeout=25)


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
    try:
        isin = resolve_isin(order["symbol"])
    except Exception as exc:
        return None, f"کد ISIN نماد {order['symbol']} پیدا نشد: {exc}"

    # مقایسه قیمت سفارش با قیمت لحظه‌ای
    live = next((q for q in quotes if q["symbol"] == order["symbol"]), None)
    ref = None
    if live:
        ref = live.get("ask") if order["side"] == "buy" else live.get("bid")
        ref = ref or live.get("last")
    if ref:
        dev = abs(float(order["price"]) / float(ref) - 1) * 100
        if dev > float(max_dev_pct):
            return None, f"انحراف قیمت {dev:.2f}% بیشتر از {max_dev_pct}%"

    payload = {
        "isin": isin,
        "orderPrice": int(round(float(order["price"]))),
        "orderCount": int(float(order["quantity"])),
        "orderSide": ORDER_SIDE_BUY if order["side"] == "buy" else ORDER_SIDE_SELL,
        "orderValidity": ORDER_VALIDITY_DAY,
        "orderValiditydate": None,
        "orderId": 0,
        "minimumQuantity": 0,
        "maxShow": 0,
        "shortSellIsEnabled": False,
        "shortSellIncentivePercent": 0,
        "FinancialProviderId": 1,
        "IsSymbolCautionAgreement": False,
        "CautionAgreementSelected": False,
        "IsSymbolSepahAgreement": False,
        "SepahAgreementSelected": False,
    }

    if DRY_RUN:
        print("[dry-run] ارسال نشد:", json.dumps(payload, ensure_ascii=False))
        return "DRY-RUN", None

    res = session.post(ORDER_URL, data=json.dumps(payload),
                       headers=_headers(json_body=True), timeout=25)
    if res.status_code in (401, 403):
        raise PermissionError("نشست منقضی شده")
    try:
        data = res.json()
    except ValueError:
        return None, f"HTTP {res.status_code}: {res.text[:300]}"
    if res.status_code >= 400 or data.get("IsSuccessfull") is False:
        return None, f"HTTP {res.status_code}: {json.dumps(data, ensure_ascii=False)[:300]}"
    inner = data.get("Data") or {}
    return str(inner.get("OrderId") or inner.get("Id") or data.get("Data") or "ok"), None


# ----------------------------------------------------------------- حلقه
def main():
    last_beat = 0.0
    for sym in ("مثقال", "کهربا", "طلا", "عیار", "جواهر", "گنج"):
        try:
            resolve_isin(sym)
        except Exception as exc:
            print(f"[isin] {sym}: {exc}")
    ok = login()
    heartbeat(ok, error=None if ok else "login failed", fresh=ok)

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

            if orders and not ensure_login():
                heartbeat(False, error="login failed")
                time.sleep(POLL_SECONDS)
                continue

            for order in orders:
                report(order["id"], "sent")
                try:
                    broker_id, err = place_order(order, quotes, max_dev)
                except PermissionError:
                    if login():
                        heartbeat(True, fresh=True)
                        broker_id, err = place_order(order, quotes, max_dev)
                    else:
                        broker_id, err = None, "لاگین دوباره ناموفق"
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
