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
test("در صورت مسدود بودن npm، آدرس‌ها به میرور داخلی می‌روند", async () => {
  const { pickRegistry } = await import("./public-registry.mjs");
  const mirror = "https://mirror-npm.runflare.com/";
  const picked = await pickRegistry(["https://registry.npmjs.org/", mirror], async (r) => r === mirror);
  assert.equal(picked, mirror);
  const source = '["a@1.0.0", "https://europe-west1-npm.pkg.dev/lovable-core-prod/sandbox-npm-cache/a/-/a-1.0.0.tgz", {}, "sha512-x"]';
  assert.equal(publicRegistryLock(source, mirror), '["a@1.0.0", "https://mirror-npm.runflare.com/a/-/a-1.0.0.tgz", {}, "sha512-x"]');
});

test("وقتی هیچ منبعی در دسترس نیست ساخت متوقف می‌شود", async () => {
  const { pickRegistry } = await import("./public-registry.mjs");
  await assert.rejects(pickRegistry(["https://a.example/"], async () => false), /NPM_REGISTRY/);
});
