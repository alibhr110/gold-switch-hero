import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const DEFAULT_REGISTRY = "https://registry.npmjs.org/";

// منابع جایگزین داخل ایران؛ به ترتیب امتحان می‌شوند
export const REGISTRY_CANDIDATES = [
  DEFAULT_REGISTRY,
  "https://mirror-npm.runflare.com/",
  "https://mirror.gereh.net/repository/npm/",
  "https://mirror.kargadan.ir/repository/npm-group/",
  "https://mirror.rasanegaar.com/npm/",
];

export function normalizeRegistry(registry) {
  const value = String(registry || "").trim();
  if (!/^https?:\/\/[^\s"]+$/.test(value)) {
    throw new Error(`آدرس منبع بسته‌ها نامعتبر است: ${value}`);
  }
  return value.endsWith("/") ? value : `${value}/`;
}

// تنها آدرس دریافت عوض می‌شود؛ نسخه و شناسهٔ صحت بسته‌ها دست‌نخورده می‌مانند.
export function publicRegistryLock(lock, registry = DEFAULT_REGISTRY) {
  const target = normalizeRegistry(registry);
  const portable = lock
    .replace(/https:\/\/europe-west[14]-npm\.pkg\.dev\/lovable-core-prod\/sandbox-npm-cache\//g, target)
    .replace(/https:\/\/registry\.npmjs\.org\//g, target);
  if (portable.includes("npm.pkg.dev")) {
    throw new Error("آدرس داخلی ناشناخته در فایل قفل نصب وجود دارد؛ نصب متوقف شد.");
  }
  return portable;
}

// اولین منبعی که واقعاً فایل بسته را تحویل دهد انتخاب می‌شود
export async function pickRegistry(candidates = REGISTRY_CANDIDATES, probe = probeRegistry) {
  for (const candidate of candidates) {
    const registry = normalizeRegistry(candidate);
    if (await probe(registry)) return registry;
  }
  throw new Error("هیچ منبع دریافت بسته‌ای از این سرور در دسترس نیست؛ NPM_REGISTRY را دستی تنظیم کنید.");
}

async function probeRegistry(registry) {
  try {
    const response = await fetch(`${registry}react/-/react-18.3.1.tgz`, {
      signal: AbortSignal.timeout(15000),
    });
    const ok = response.ok && (await response.arrayBuffer()).byteLength > 1000;
    console.error(`${ok ? "در دسترس" : `پاسخ ${response.status}`}: ${registry}`);
    return ok;
  } catch (error) {
    console.error(`در دسترس نیست: ${registry} (${error.name})`);
    return false;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.argv[2] || "bun.lock";
  const requested = (process.argv[3] || "auto").trim();
  const registry = requested === "auto" ? await pickRegistry() : normalizeRegistry(requested);
  writeFileSync(path, publicRegistryLock(readFileSync(path, "utf8"), registry));
  // فقط آدرس منبع روی خروجی استاندارد چاپ می‌شود تا در Dockerfile استفاده شود
  console.error(`منبع انتخاب‌شده: ${registry} — نسخه‌های قفل‌شده تغییر نکردند.`);
  process.stdout.write(registry);
}
