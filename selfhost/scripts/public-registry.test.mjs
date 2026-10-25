import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { publicRegistryLock } from "./public-registry.mjs";

test("تبدیل هر دو آدرس داخلی با حفظ نسخه و شناسه صحت", () => {
  for (const region of [1, 4]) {
    const source = `["@scope/pkg@1.2.3", "https://europe-west${region}-npm.pkg.dev/lovable-core-prod/sandbox-npm-cache/@scope/pkg/-/pkg-1.2.3.tgz", {}, "sha512-example"]`;
    assert.equal(publicRegistryLock(source), '["@scope/pkg@1.2.3", "https://registry.npmjs.org/@scope/pkg/-/pkg-1.2.3.tgz", {}, "sha512-example"]');
  }
});

test("فایل واقعی قفل فقط از نظر آدرس دریافت تغییر می‌کند", () => {
  const source = readFileSync(new URL("../../bun.lock", import.meta.url), "utf8");
  const portable = publicRegistryLock(source);
  assert.ok(portable.includes("https://registry.npmjs.org/"));
  assert.equal(portable.includes("npm.pkg.dev"), false);
  const stripUrls = (value) => value.replace(/https:\/\/[^"\s]+/g, "URL");
  assert.equal(stripUrls(portable), stripUrls(source));
  assert.equal(publicRegistryLock(portable), portable);
});

test("آدرس داخلی ناشناخته مجاز نیست", () => {
  assert.throws(() => publicRegistryLock('"https://other-npm.pkg.dev/private/pkg.tgz"'), /ناشناخته/);
});