#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ربات معامله‌گر اعتبار تابان — نسخه چندحسابی
--------------------------------------------
۱) اطلاعات ورود حساب‌ها را رمزگشایی‌شده از داشبورد می‌گیرد (با INGEST_TOKEN)
۲) برای هر حساب یک نشست کاملاً مستقل می‌سازد (کوکی، توکن، وضعیت جدا)
۳) سفارش‌ها را در عمق بازار پلکانی ارسال می‌کند (هر سطح صف یک سفارش جدا)
۴) موجودی، موجودی قابل معامله و پرتفو را به داشبورد گزارش می‌دهد
۵) بین هر درخواست به کارگزاری حداقل ۱ ثانیه فاصله می‌گذارد
۶) کد ISIN فقط یک‌بار گرفته و در دیتابیس داشبورد کش می‌شود

پیش‌نیاز:
    pip install requests numpy pillow
    فایل‌های کنار هم: taban_bot.py ، solve_captcha.py ، captcha_model.npz
"""

import json
import os
import threading
import time
import traceback

import requests

from solve_captcha import solve_with_confidence

# ---------------------------------------------------------------- تنظیمات
DASHBOARD = os.environ.get("DASHBOARD_URL", "https://jambodashboard.ir").rstrip("/")
INGEST_TOKEN = os.environ.get("INGEST_TOKEN", "").strip()

# کارگزاری پیش‌فرض (اگر روی حساب چیزی ثبت نشده باشد).
# همه‌ی کارگزاری‌های سامانه‌ی تدبیر همین ساختار آدرس را دارند:
#   https://online.<broker>.ir  و  https://api2.<broker>.ir
# مثال: etebartaban (اعتبار تابان) ، ipb (ایساتیس پویا)
DEFAULT_BROKER = "etebartaban"


def broker_urls(broker):
    slug = (broker or DEFAULT_BROKER).strip().lower()
    api = f"https://api2.{slug}.ir"
    return {
        "slug": slug,
        "online": f"https://online.{slug}.ir",
        "api": api,
        "captcha": f"{api}/Web/V1/Authenticate/GetCaptchaImage/Captcha",
        "login": f"{api}/Web/V2/Authenticate/Login",
        "order": f"{api}/Web/V1/Order/Post",
        "portfolio": f"{api}/Web/V1/RealtimePortfolio/Get/RealtimePortfolio?GetJustHasRemain=true",
        "remain": f"{api}/Web/V1/Accounting/Remain",
        "cancel": f"{api}/Web/V1/Order/Delete",
    }

ORDER_SIDE_BUY = 65
ORDER_SIDE_SELL = 86
ORDER_VALIDITY_DAY = 74

# ---------------------------------------------------------------------------
# استخراج انعطاف‌پذیر فیلدها (نام فیلدهای کارگزاری ثابت نیست)
DEBUG_SNAPSHOT = os.environ.get("DEBUG_SNAPSHOT", "0") not in ("0", "", "false", "False")

BALANCE_KEYS = ("realbalance", "accountbalance", "remain", "balance", "accountremain",
                "creditremain", "realremain", "customerremain", "totalremain", "amount",
                "cashbalance")
TRADEABLE_KEYS = ("purchasingpower", "purchasepower", "buypower", "tradeableremain",
                  "tradablebalance", "availableremain", "available", "freeremain",
                  "usableremain", "remainforbuy", "creditlimit")
SYMBOL_KEYS = ("symbolfa", "symbolfaname", "symbolname", "symbol", "instrumentname",
               "instrumenttitle", "name", "title", "symboltitle")
QUANTITY_KEYS = ("remainquantity", "remain", "count", "quantity", "assetcount",
                 "totalcount", "shares", "volume", "remaincount", "tedad")
# ارزش روز و بهای تمام‌شده جدا هستند؛ میانگین خرید هرگز قیمت روز نیست.
MARKET_VALUE_KEYS = ("marketvalue", "totalmarketvalue", "currentvalue", "lastvalue", "finalvalue")
MARKET_PRICE_KEYS = ("lasttradeprice", "lastprice", "closingprice", "closeprice",
                     "currentprice", "finalprice", "price")
AVERAGE_PRICE_KEYS = ("averageprice", "avgprice", "purchaseprice", "buyaverageprice", "costprice")
COST_VALUE_KEYS = ("totalremainprice", "totalvalue", "value", "assetvalue", "totalprice",
                   "purchasevalue", "costvalue")
ISIN_KEYS = ("symbolisin", "isin", "instrumentid", "cisin")



def _norm(key):
    return "".join(ch for ch in str(key).lower() if ch.isalnum())


def _flatten(node, out=None, depth=0):
    """همه‌ی جفت‌های کلید/مقدار ساده را از ساختار تو‌درتو بیرون می‌کشد."""
    if out is None:
        out = {}
    if depth > 6:
        return out
    if isinstance(node, dict):
        for k, v in node.items():
            if isinstance(v, (dict, list)):
                _flatten(v, out, depth + 1)
            else:
                out.setdefault(_norm(k), v)
    elif isinstance(node, list):
        for item in node[:50]:
            _flatten(item, out, depth + 1)
    return out


def _to_number(value):
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        cleaned = value.replace(",", "").replace("٬", "").strip()
        try:
            return float(cleaned)
        except ValueError:
            return None
    return None


def pick_number(node, keys):
    flat = _flatten(node)
    for key in keys:
        if key in flat:
            num = _to_number(flat[key])
            if num is not None:
                return num
    return None


def pick_text(node, keys):
    flat = _flatten(node) if not isinstance(node, dict) else {
        _norm(k): v for k, v in node.items() if not isinstance(v, (dict, list))
    }
    for key in keys:
        val = flat.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return None


def find_order_id(node):
    """شناسه واقعی سفارش را از Data دیکشنری یا آرایه استخراج می‌کند."""
    if isinstance(node, dict):
        for wanted in ("orderid", "id"):
            for key, value in node.items():
                if _norm(key) != wanted or isinstance(value, (dict, list, bool)) or value is None:
                    continue
                text = str(value).strip()
                if text and text != "0" and text.lower() not in ("ok", "dry-run"):
                    return text
        for value in node.values():
            if isinstance(value, (dict, list)):
                found = find_order_id(value)
                if found:
                    return found
    elif isinstance(node, list):
        for value in node:
            found = find_order_id(value)
            if found:
                return found
    return None


def find_rows(payload):
    """بلندترین آرایه‌ای از دیکشنری‌ها را در پاسخ پیدا می‌کند (ردیف‌های پرتفو)."""
    best = []

    def walk(node, depth=0):
        nonlocal best
        if depth > 6:
            return
        if isinstance(node, list):
            dicts = [x for x in node if isinstance(x, dict)]
            if len(dicts) > len(best):
                best = dicts
            for item in node[:50]:
                walk(item, depth + 1)
        elif isinstance(node, dict):
            for v in node.values():
                walk(v, depth + 1)

    walk(payload)
    return best


def portfolio_holding(row):
    """یک ردیف پرتفو با ارزش روز؛ در نبود قیمت بازار، بهای خرید جایگزین نمی‌شود."""
    symbol = pick_text(row, SYMBOL_KEYS)
    quantity = pick_number(row, QUANTITY_KEYS)
    if not symbol and quantity is None:
        return None
    market_price = pick_number(row, MARKET_PRICE_KEYS)
    value = market_price * quantity if market_price is not None and quantity is not None else None
    if value is None:
        value = pick_number(row, MARKET_VALUE_KEYS)
        if value is not None and market_price is None and quantity:
            market_price = value / quantity
    average_price = pick_number(row, AVERAGE_PRICE_KEYS)
    cost_value = average_price * quantity if average_price is not None and quantity is not None else None
    if cost_value is None:
        cost_value = pick_number(row, COST_VALUE_KEYS)
    isin = pick_text(row, ISIN_KEYS)
    if symbol and isin:
        ISIN_CACHE[symbol] = isin
    return {
        "symbol": symbol,
        "quantity": quantity or 0,
        "value": value,
        "marketPrice": market_price,
        "averagePrice": average_price,
        "costValue": cost_value,
    }

POLL_SECONDS = 5
HEARTBEAT_SECONDS = 60
RELOGIN_SECONDS = 20 * 60
MIN_CAPTCHA_CONFIDENCE = 0.45
MIN_REQUEST_GAP = 1.0        # حداقل فاصله بین درخواست‌های کارگزاری (ثانیه)
MAX_DEPTH_LEVELS = 5         # حداکثر سطح صف برای سفارش پلکانی
REORDER_WAIT_SECONDS = 10    # اگر سفارش تا این مدت پر نشد، لغو و با قیمت جدید ثبت می‌شود
MAX_REORDER_ROUNDS = 3       # حداکثر دفعات لغو و ثبت مجدد (سفارش‌های دستی)
MAX_FILL_ROUNDS = 200        # سقف دورهای تکمیل سفارش ربات؛ هر دور ۱۰ ثانیه
DRY_RUN = True               # تا وقتی True است سفارش واقعی ارسال نمی‌شود

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")

TSE_CDN = "http://cdn.tsetmc.com"
ISIN_CACHE = {}       # symbol -> isin (از داشبورد پر می‌شود و همان‌جا ذخیره می‌ماند)
INS_CODE_CACHE = {}   # symbol -> insCode (برای خواندن عمق بازار)


# ------------------------------------------------------------- داشبورد API
def dash_get(path):
    return requests.get(DASHBOARD + path,
                        headers={"X-Ingest-Token": INGEST_TOKEN, "User-Agent": UA}, timeout=25)


def dash_post(path, body):
    return requests.post(DASHBOARD + path,
                         headers={"X-Ingest-Token": INGEST_TOKEN, "User-Agent": UA,
                                  "Content-Type": "application/json"},
                         data=json.dumps(body), timeout=25)


def report_order(order_id, status, broker_order_id=None, error=None, raw=None):
    try:
        response = dash_post("/api/public/orders/report", {
            "id": order_id, "status": status,
            "brokerOrderId": broker_order_id, "error": error, "raw": raw,
        })
        if response.status_code != 200:
            print("[report] server rejected:", response.status_code, response.text[:300])
            return False
        return True
    except Exception as exc:
        print("[report] error:", exc)
        return False


# ------------------------------------------------------------ TSETMC / ISIN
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


def _find_instrument(symbol):
    target = _tse_norm(symbol)
    data = _tse_get(f"{TSE_CDN}/api/Instrument/GetInstrumentSearch/{requests.utils.quote(symbol)}")
    items = data.get("instrumentSearch") or []
    return (
        next((x for x in items if _tse_norm(x.get("lVal18AFC")) == target and x.get("lastDate") == 1), None)
        or next((x for x in items if _tse_norm(x.get("lVal18AFC")) == target), None)
        or (items[0] if items else None)
    )


def resolve_isin(symbol):
    """کد ISIN: اول کش، بعد TSETMC. نتیجه‌ی جدید به داشبورد گزارش و آنجا ذخیره می‌شود."""
    if symbol in ISIN_CACHE:
        return ISIN_CACHE[symbol]

    match = _find_instrument(symbol)
    if not match:
        raise RuntimeError(f"نماد {symbol} در TSETMC پیدا نشد")
    ins_code = str(match.get("insCode") or "").strip()
    if ins_code:
        INS_CODE_CACHE[symbol] = ins_code

    isin = (match.get("insCode_C") or match.get("instrumentID") or "").strip()
    if not isin and ins_code:
        info = _tse_get(f"{TSE_CDN}/api/Instrument/GetInstrumentInfo/{ins_code}")
        inner = info.get("instrumentInfo") or {}
        isin = str(inner.get("instrumentID") or inner.get("cIsin") or "").strip()
    if not isin:
        raise RuntimeError(f"کد ISIN برای {symbol} پیدا نشد")

    ISIN_CACHE[symbol] = isin
    print(f"[isin] {symbol} -> {isin}")
    return isin


def ins_code_for(symbol):
    if symbol not in INS_CODE_CACHE:
        match = _find_instrument(symbol)
        if not match:
            raise RuntimeError(f"نماد {symbol} در TSETMC پیدا نشد")
        INS_CODE_CACHE[symbol] = str(match.get("insCode"))
    return INS_CODE_CACHE[symbol]


def order_book(symbol):
    """سطوح صف خرید و فروش: [{'buyPrice','buyQty','sellPrice','sellQty'}, ...]"""
    code = ins_code_for(symbol)
    data = _tse_get(f"{TSE_CDN}/api/BestLimits/{code}")
    rows = data.get("bestLimits") or data.get("bestLimitsRealTimeTinyModel") or []
    levels = []
    for r in rows[:MAX_DEPTH_LEVELS]:
        levels.append({
            "buyPrice": float(r.get("pMeDem") or 0),   # بهترین قیمت خرید (تقاضا)
            "buyQty": float(r.get("qTitMeDem") or 0),
            "sellPrice": float(r.get("pMeOf") or 0),   # بهترین قیمت فروش (عرضه)
            "sellQty": float(r.get("qTitMeOf") or 0),
        })
    return levels


def ladder(symbol, side, quantity):
    """تقسیم حجم روی سطوح صف؛ خروجی: [(price, qty), ...]"""
    try:
        levels = order_book(symbol)
    except Exception as exc:
        print(f"[depth] {symbol}: {exc}")
        return []
    need = int(quantity)
    out = []
    for lv in levels:
        price = lv["sellPrice"] if side == "buy" else lv["buyPrice"]
        avail = int(lv["sellQty"] if side == "buy" else lv["buyQty"])
        if price <= 0 or avail <= 0:
            continue
        take = min(need, avail)
        out.append((price, take))
        need -= take
        if need <= 0:
            break
    return out


# ------------------------------------------------------------ نشست هر حساب
class BrokerSession:
    """یک حساب کارگزاری با کوکی، توکن، قفل و محدودیت نرخ کاملاً مستقل."""

    def __init__(self, account):
        self.id = account["id"]
        self.label = account.get("label") or account["id"]
        self.username = account.get("username")
        self.password = account.get("password")
        self.urls = broker_urls(account.get("broker"))
        self.http = requests.Session()
        self.token = None
        self.last_login = 0.0
        self.last_request = 0.0
        self.lock = threading.Lock()   # هیچ دو سفارشی هم‌زمان روی یک حساب نمی‌رود

    # --- محدودیت نرخ: حداقل ۱ ثانیه فاصله بین درخواست‌ها
    def _throttle(self):
        gap = time.time() - self.last_request
        if gap < MIN_REQUEST_GAP:
            time.sleep(MIN_REQUEST_GAP - gap)
        self.last_request = time.time()

    def _headers(self, json_body=False, auth=True):
        h = {
            "User-Agent": UA,
            "Accept": "*/*",
            "Accept-Language": "fa-IR,fa;q=0.9,en;q=0.8",
            "Origin": self.urls["online"],
            "Referer": self.urls["online"] + "/",
            "X-Requested-With": "XMLHttpRequest",
        }
        if json_body:
            h["Content-Type"] = "application/json"
        if auth and self.token:
            h["Lstoken"] = self.token
        return h

    def get(self, url, **kw):
        self._throttle()
        return self.http.get(url, headers=self._headers(), timeout=25, **kw)

    def post(self, url, body, auth=True):
        self._throttle()
        return self.http.post(url, data=json.dumps(body),
                              headers=self._headers(json_body=True, auth=auth), timeout=25)

    # ------------------------------------------------------------- کپچا
    def _get_captcha(self):
        self._throttle()
        res = self.http.get(self.urls["captcha"], headers=self._headers(auth=False), timeout=20)
        res.raise_for_status()
        if "image" in res.headers.get("Content-Type", ""):
            key = (res.headers.get("Captcha-Key") or res.headers.get("CaptchaKey")
                   or self.http.cookies.get("CaptchaKey"))
            return key, res.content

        import base64
        data = res.json()
        inner = data.get("Data", data)
        if not isinstance(inner, dict):
            raise RuntimeError("ساختار پاسخ کپچا شناخته نشد")

        key = None
        for k, v in inner.items():
            if isinstance(v, (str, int)) and ("key" in k.lower() or k.lower().endswith("id")):
                key = str(v)
                break

        image_b64 = None
        for k in ("Captcha", "CaptchaImage", "Image", "Base64Image", "ImageBase64"):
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
            raise RuntimeError("ساختار پاسخ کپچا شناخته نشد")

        raw = image_b64.split(",")[-1].strip()
        raw += "=" * (-len(raw) % 4)
        return key, base64.b64decode(raw)

    # ------------------------------------------------------------ لاگین
    def login(self, max_attempts=12):
        last_error = None
        for attempt in range(1, max_attempts + 1):
            try:
                key, image = self._get_captcha()
                code, conf = solve_with_confidence(image)
                if conf < MIN_CAPTCHA_CONFIDENCE or len(code) != 4:
                    continue

                payload = {"UserName": self.username, "Password": self.password, "Captcha": code}
                if key:
                    payload["CaptchaKey"] = key
                res = self.post(self.urls["login"], payload, auth=False)
                try:
                    data = res.json()
                except ValueError:
                    last_error = res.text[:300]
                    continue

                token = (data.get("Data") or {}).get("Token")
                if isinstance(token, str):
                    token = token.strip().strip('"')
                if data.get("IsSuccessfull") and token:
                    self.token = token
                    self.last_login = time.time()
                    print(f"[{self.label}] login ok (تلاش {attempt})")
                    return True
                last_error = json.dumps(data, ensure_ascii=False)[:300]
            except Exception as exc:
                last_error = str(exc)
            time.sleep(2)

        self.token = None
        print(f"[{self.label}] login failed:", last_error)
        self.report(False, error=last_error)
        return False

    def ensure_login(self):
        if self.token is None or time.time() - self.last_login > RELOGIN_SECONDS:
            return self.login()
        return True

    # ------------------------------------------------ موجودی و پرتفو
    def snapshot(self):
        balance = tradeable = None
        holdings = []
        portfolio_valid = False
        try:
            res = self.get(self.urls["remain"])
            payload = res.json() or {}
            if DEBUG_SNAPSHOT:
                print(f"[{self.label}] remain raw:", json.dumps(payload, ensure_ascii=False)[:1500])
            balance = pick_number(payload, BALANCE_KEYS)
            tradeable = pick_number(payload, TRADEABLE_KEYS)
            if tradeable is None:
                blocked = pick_number(payload, ("blockedamount", "blocked", "blockamount"))
                if balance is not None and blocked is not None:
                    tradeable = balance - blocked
            if tradeable is None:
                tradeable = balance
        except Exception as exc:
            print(f"[{self.label}] remain:", exc)
        try:
            res = self.get(self.urls["portfolio"])
            payload = res.json() or {}
            portfolio_valid = res.status_code == 200 and payload.get("IsSuccessfull") is not False and "Data" in payload
            if DEBUG_SNAPSHOT:
                print(f"[{self.label}] portfolio raw:", json.dumps(payload, ensure_ascii=False)[:2000])
            for r in find_rows(payload):
                holding = portfolio_holding(r)
                if holding:
                    holdings.append(holding)

        except Exception as exc:
            print(f"[{self.label}] portfolio:", exc)
        return balance, tradeable, holdings, portfolio_valid

    def report(self, logged_in, error=None, with_snapshot=False, fresh=False):
        body = {"accountId": self.id, "loggedIn": logged_in, "error": error, "freshLogin": fresh}
        if with_snapshot and logged_in:
            balance, tradeable, holdings, portfolio_valid = self.snapshot()
            body.update({"balance": balance, "tradeableBalance": tradeable})
            if portfolio_valid:
                body["portfolio"] = holdings
        if ISIN_CACHE:
            body["isin"] = ISIN_CACHE
        try:
            dash_post("/api/public/accounts/report", body)
        except Exception as exc:
            print(f"[{self.label}] report:", exc)

    def holding_qty(self, symbol):
        """تعداد فعلی یک نماد در پرتفوی واقعی کارگزاری؛ None یعنی پاسخ نامعتبر."""
        try:
            res = self.get(self.urls["portfolio"])
            payload = res.json() or {}
            if res.status_code != 200 or payload.get("IsSuccessfull") is False or "Data" not in payload:
                return None
            target = _tse_norm(symbol)
            for r in find_rows(payload):
                if _tse_norm(pick_text(r, SYMBOL_KEYS) or "") == target:
                    return pick_number(r, QUANTITY_KEYS) or 0
            return 0
        except Exception as exc:
            print(f"[{self.label}] holding:", exc)
            return None

    # ---------------------------------------------------------- سفارش
    def send_one(self, isin, side, price, quantity):
        payload = {
            "isin": isin,
            "orderPrice": int(round(price)),
            "orderCount": int(quantity),
            "orderSide": ORDER_SIDE_BUY if side == "buy" else ORDER_SIDE_SELL,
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
            print(f"[{self.label}][dry-run]", json.dumps(payload, ensure_ascii=False))
            return "DRY-RUN", None

        res = self.post(self.urls["order"], payload)
        if res.status_code in (401, 403):
            raise PermissionError("نشست منقضی شده")
        try:
            data = res.json()
        except ValueError:
            if 200 <= res.status_code < 300:
                return None, "UNCERTAIN: پاسخ کارگزاری قابل خواندن نیست؛ ابتدا ثبت سفارش را در کارگزاری بررسی کنید"
            return None, f"HTTP {res.status_code}: {res.text[:300]}"
        if res.status_code >= 400 or data.get("IsSuccessfull") is False:
            return None, f"HTTP {res.status_code}: {json.dumps(data, ensure_ascii=False)[:300]}"
        broker_order_id = find_order_id(data.get("Data"))
        if not broker_order_id:
            # ممکن است کارگزاری سفارش را گرفته باشد؛ بدون شناسه نباید مجدد سفارش فرستاد.
            return None, "UNCERTAIN: پاسخ موفق کارگزاری شناسه سفارش ندارد؛ ابتدا در کارگزاری بررسی کنید"
        return broker_order_id, None

    def place(self, order, quotes, max_dev_pct):
        """سفارش پلکانی روی سطوح صف؛ هر سطح یک سفارش جدا."""
        with self.lock:
            try:
                isin = resolve_isin(order["symbol"])
            except Exception as exc:
                return None, f"کد ISIN {order['symbol']} پیدا نشد: {exc}"

            live = next((q for q in quotes if q["symbol"] == order["symbol"]), None)
            ref = None
            if live:
                ref = live.get("ask") if order["side"] == "buy" else live.get("bid")
                ref = ref or live.get("last")
            if ref:
                dev = abs(float(order["price"]) / float(ref) - 1) * 100
                if dev > float(max_dev_pct):
                    return None, f"انحراف قیمت {dev:.2f}٪ بیشتر از {max_dev_pct}٪"

            slices = ladder(order["symbol"], order["side"], order["quantity"])
            if not slices:
                slices = [(float(order["price"]), int(float(order["quantity"])))]

            if order.get("source", "").startswith("bot:"):
                # قیمت خرید بالاتر از قیمت رزروشده خرج اضافی ایجاد نکند.
                slices = [(price, qty) for price, qty in slices
                          if (order["side"] == "buy" and price <= float(order["price"]))
                          or (order["side"] == "sell" and price >= float(order["price"]))]

            done, errors, live_orders = [], [], []
            for price, qty in slices:
                broker_id, err = self.send_one(isin, order["side"], price, qty)
                if err:
                    errors.append(f"{int(price)}×{qty}: {err}")
                else:
                    done.append(f"{broker_id}@{int(price)}×{qty}")
                    live_orders.append((broker_id, int(qty)))

            is_bot = order.get("source", "").startswith("bot:")

            if not DRY_RUN and is_bot:
                # تکمیل سفارش ربات بر اساس پرتفوی واقعی:
                # هر ۱۰ ثانیه پرتفو خوانده می‌شود؛ هرچه انجام شده از هدف کم می‌شود،
                # باقی سفارش‌ها لغو و مانده با قیمت جدید صف دوباره ثبت می‌شود
                # تا کل حجم هدف در پرتفو دیده شود.
                target_qty = int(float(order["quantity"]))
                before = order.get("position_before")
                before = float(before) if before is not None else None
                filled_qty = 0
                waiting_for_snapshot = False
                for round_no in range(1, MAX_FILL_ROUNDS + 1):
                    if not live_orders and not waiting_for_snapshot:
                        break
                    time.sleep(REORDER_WAIT_SECONDS)
                    actual = self.holding_qty(order["symbol"])
                    if actual is None or before is None:
                        # سفارش‌های باز لغو می‌شوند؛ تعداد نامعلوم را صفر فرض نمی‌کنیم.
                        live_orders = [(bid, qty) for bid, qty in live_orders
                                       if not self.cancel_order(bid)]
                        waiting_for_snapshot = True
                        continue
                    if order["side"] == "buy":
                        filled_qty = max(0, int(actual - before))
                    else:
                        filled_qty = max(0, int(before - actual))
                    remaining = target_qty - filled_qty
                    if remaining <= 0:
                        live_orders = []
                        break
                    # لغو همه‌ی سفارش‌های باز؛ هرکدام لغو نشد یعنی در حال انجام است
                    still = []
                    for broker_id, qty in live_orders:
                        if not self.cancel_order(broker_id):
                            still.append((broker_id, qty))
                    live_orders = still
                    waiting_for_snapshot = True
                    if live_orders:
                        continue  # تا تأیید لغو همه سفارش‌ها، سفارش جایگزین نمی‌فرستیم.
                    # ممکن است هنگام لغو بخشی دیگر انجام شده باشد؛ دوباره تعداد می‌گیریم.
                    actual = self.holding_qty(order["symbol"])
                    if actual is None:
                        continue
                    filled_qty = max(0, int(actual - before) if order["side"] == "buy"
                                     else int(before - actual))
                    remaining = target_qty - filled_qty
                    if remaining <= 0:
                        break
                    # برای ثبت مجدد فقط قیمت تازه صف معتبر است، نه قیمت قدیمی سفارش.
                    new_slices = ladder(order["symbol"], order["side"], remaining)
                    if not new_slices:
                        continue
                    if order["side"] == "buy":
                        new_slices = [(p, q) for p, q in new_slices if p <= float(order["price"])]
                    else:
                        new_slices = [(p, q) for p, q in new_slices if p >= float(order["price"])]
                    for price, qty in new_slices:
                        broker_id, err = self.send_one(isin, order["side"], price, qty)
                        if err:
                            errors.append(f"تکمیل دور {round_no} {int(price)}×{qty}: {err}")
                        else:
                            done.append(f"{broker_id}@{int(price)}×{qty} (تکمیل)")
                            live_orders.append((broker_id, int(qty)))
                if filled_qty and filled_qty < target_qty:
                    errors.append(f"فقط {filled_qty} از {target_qty} واحد انجام شد")

            # لغو و ثبت مجدد: اگر سفارش تا ۱۰ ثانیه پر نشد، لغو می‌شود و
            # با قیمت جدیدِ صف دوباره ارسال می‌گردد.
            if not DRY_RUN and not is_bot:
                for _ in range(MAX_REORDER_ROUNDS):
                    if not live_orders:
                        break
                    time.sleep(REORDER_WAIT_SECONDS)
                    pending_qty = 0
                    still = []
                    for broker_id, qty in live_orders:
                        if self.cancel_order(broker_id):
                            pending_qty += qty     # لغو موفق یعنی هنوز پر نشده بود
                        else:
                            still.append((broker_id, qty))
                    live_orders = []
                    if pending_qty <= 0:
                        live_orders = still
                        break
                    new_slices = ladder(order["symbol"], order["side"], pending_qty) or [
                        (float(order["price"]), pending_qty)
                    ]
                    for price, qty in new_slices:
                        broker_id, err = self.send_one(isin, order["side"], price, qty)
                        if err:
                            errors.append(f"ثبت مجدد {int(price)}×{qty}: {err}")
                        else:
                            done.append(f"{broker_id}@{int(price)}×{qty} (ثبت مجدد)")
                            live_orders.append((broker_id, int(qty)))

            if done:
                return ", ".join(done), ("؛ ".join(errors) if errors else None)
            return None, "؛ ".join(errors) or "هیچ سفارشی ثبت نشد"

    def cancel_order(self, broker_order_id):
        """لغو یک سفارش باز؛ True یعنی سفارش لغو شد (یعنی هنوز پر نشده بود)."""
        if not broker_order_id or broker_order_id == "DRY-RUN":
            return False
        try:
            res = self.post(self.urls["cancel"], [str(broker_order_id)])
            data = res.json()
        except Exception as exc:
            print(f"[{self.label}] cancel:", exc)
            return False
        if not data.get("IsSuccessfull"):
            return False
        rows = data.get("Data") or []
        if isinstance(rows, list) and rows:
            return bool(rows[0].get("SuccessCancel"))
        return False


# ----------------------------------------------------------------- حلقه
def load_accounts(sessions):
    res = dash_get("/api/public/accounts/credentials")
    if res.status_code != 200:
        print("[accounts]", res.status_code, res.text[:200])
        return
    body = res.json()
    for sym, isin in (body.get("isin") or {}).items():
        ISIN_CACHE.setdefault(sym, isin)

    seen = set()
    for acc in body.get("accounts", []):
        if acc.get("error") or not acc.get("username"):
            continue
        seen.add(acc["id"])
        if acc["id"] not in sessions:
            sessions[acc["id"]] = BrokerSession(acc)
            print("[accounts] new session:", acc.get("label"))
        else:
            sessions[acc["id"]].password = acc.get("password")
            sessions[acc["id"]].username = acc.get("username")
    for gone in [k for k in sessions if k not in seen]:
        sessions.pop(gone, None)


def main():
    if not INGEST_TOKEN:
        raise RuntimeError("INGEST_TOKEN تنظیم نشده است")

    print(f"[startup] dashboard={DASHBOARD}", flush=True)
    sessions = {}
    last_beat = 0.0
    last_accounts = 0.0

    while True:
        try:
            if time.time() - last_accounts > 60:
                load_accounts(sessions)
                last_accounts = time.time()
            if not sessions:
                time.sleep(POLL_SECONDS)
                continue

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
                acc_id = order.get("account_id")
                session = sessions.get(acc_id)
                if session is None:
                    print("[order] حساب مخصوص سفارش در دسترس نیست")
                    continue
                if DRY_RUN and order.get("source", "").startswith("bot:"):
                    print("[dry-run] خرید صندوق مبنا آماده است؛ ارسال واقعی خاموش است")
                    continue
                if not session.ensure_login():
                    report_order(order["id"], "failed", error="لاگین ناموفق")
                    continue

                if not report_order(order["id"], "sent"):
                    continue
                try:
                    broker_id, err = session.place(order, quotes, max_dev)
                except PermissionError:
                    if session.login():
                        session.report(True, with_snapshot=True, fresh=True)
                        broker_id, err = session.place(order, quotes, max_dev)
                    else:
                        broker_id, err = None, "لاگین دوباره ناموفق"
                except Exception as exc:
                    # پس از شروع ارسال، خطای نامشخص مجوز تلاش مجدد خودکار نیست.
                    broker_id, err = None, f"UNCERTAIN: وضعیت ارسال نامعلوم است؛ در کارگزاری بررسی کنید ({exc})"
                if broker_id:
                    print(f"[order] ok {order['symbol']} {order['side']} -> {broker_id}")
                    # ثبت سفارش به معنی انجام کامل نیست؛ reconcile از پرتفو filled می‌کند.
                    report_order(order["id"], "sent", broker_order_id=broker_id, error=err)
                    session.report(True, with_snapshot=True)
                elif err and "UNCERTAIN:" in err:
                    print("[order] needs manual broker check:", err)
                    report_order(order["id"], "sent", error=err)
                else:
                    print("[order] failed:", err)
                    report_order(order["id"], "failed", error=err)

            if time.time() - last_beat > HEARTBEAT_SECONDS:
                for s in sessions.values():
                    s.ensure_login()
                    s.report(s.token is not None, with_snapshot=True)
                last_beat = time.time()

        except Exception:
            traceback.print_exc()

        time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
