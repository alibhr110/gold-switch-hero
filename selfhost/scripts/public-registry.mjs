import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// تنها آدرس دریافت عوض می‌شود؛ نسخه و شناسهٔ صحت بسته‌ها دست‌نخورده می‌مانند.
export function publicRegistryLock(lock) {
  const portable = lock.replace(
    /https:\/\/europe-west[14]-npm\.pkg\.dev\/lovable-core-prod\/sandbox-npm-cache\//g,
    "https://registry.npmjs.org/",
  );
  if (portable.includes("npm.pkg.dev")) {
    throw new Error("آدرس داخلی ناشناخته در فایل قفل نصب وجود دارد؛ نصب متوقف شد.");
  }
  return portable;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const path = process.argv[2] || "bun.lock";
  const original = readFileSync(path, "utf8");
  const portable = publicRegistryLock(original);
  writeFileSync(path, portable);
  console.log("آدرس‌های دریافت بسته‌ها عمومی شدند؛ نسخه‌های قفل‌شده تغییر نکردند.");
}