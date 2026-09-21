# اجرای کامل داشبورد روی سرور شخصی (Ubuntu 22.04)

با این پوشه، کل برنامه + دیتابیس + سیستم ورود کاربران روی سرور خودتان اجرا می‌شود و
دیگر به اینترنت جهانی وابسته نیست.

## ۰) پیش‌نیاز روی سرور

```bash
sudo apt update && sudo apt install -y docker.io docker-compose-plugin git
sudo systemctl enable --now docker
```

## ۱) کپی پروژه روی سرور

پروژه را از Lovable دانلود (یا از GitHub کلون) کنید و در مسیر `/opt/gold` بگذارید:

```bash
sudo mkdir -p /opt/gold && cd /opt/gold
# کل فایل‌های پروژه اینجا کپی شود (شامل پوشه selfhost)
```

## ۲) ساخت کلیدها و فایل تنظیمات

```bash
cd /opt/gold/selfhost
cp .env.example .env
node scripts/gen-keys.mjs     # اگر node نصب نیست:  sudo apt install -y nodejs
```

خروجی دستور بالا را داخل `.env` بگذارید و این دو مقدار را هم با آدرس سرور خودتان پر کنید:

```
PUBLIC_API_URL=http://آی‌پی‌سرور:8000
SITE_URL=http://آی‌پی‌سرور
```

نکته مهم: مقدار `BROKER_CRED_KEY` را اگر می‌خواهید رمزهای کارگزاریِ ذخیره‌شده‌ی فعلی
قابل خواندن بمانند، باید **همان مقدار فعلی پروژه** باشد؛ در غیر این صورت رمز حساب‌های
کارگزاری را یک‌بار دیگر در صفحه «حساب معاملاتی» وارد کنید.

## ۳) بالا آوردن دیتابیس و بازگرداندن داده‌ها

```bash
bash scripts/restore-dump.sh
```

فایل `dump/public_full.sql` شامل ساختار و داده‌های فعلی است (قیمت‌ها، استراتژی‌ها،
ربات‌ها، سفارش‌ها، فوروارد تست‌ها). کاربران داشبورد منتقل نمی‌شوند؛ بعد از بالا آمدن،
اولین حسابی که ثبت‌نام کنید مدیر می‌شود.

## ۴) اجرای کل سیستم

```bash
docker compose up -d --build
docker compose ps
```

- داشبورد: `http://آی‌پی‌سرور`
- سرویس دیتابیس/ورود: `http://آی‌پی‌سرور:8000`

## ۵) به‌روزرسانی دیتاگیر و ربات روی VPS

در اسکریپت‌های پایتون این دو مقدار را عوض کنید:

```
INGEST_URL = "http://آی‌پی‌سرور/api/public/ingest"
TOKEN      = مقدار INGEST_TOKEN از فایل .env
```

## ۶) پشتیبان‌گیری روزانه

```bash
docker exec gold-db pg_dump -U postgres --schema=public postgres > /opt/backup/gold-$(date +%F).sql
```

می‌توانید همین خط را در crontab بگذارید.

## ۷) به‌روزرسانی بعد از تغییر کد

کد جدید را روی سرور کپی کنید و بزنید:

```bash
cd /opt/gold/selfhost && bash scripts/update.sh
```

## نکات

- اگر دامنه دارید، جلوی سرویس‌ها یک Nginx با گواهی SSL (certbot) بگذارید و
  `PUBLIC_API_URL` و `SITE_URL` را با `https://` بنویسید.
- فایروال: پورت‌های ۸۰ و ۸۰۰۰ باید باز باشند؛ پورت ۵۴۳۲ فقط روی لوکال باز است.
- برای بازیابی رمز از طریق ایمیل، مقادیر SMTP را در `.env` پر کنید.
