import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import test from "node:test";

const script = fileURLToPath(new URL("./node-image.sh", import.meta.url));

function runSelector(fakeDocker, nodeImage) {
  const directory = mkdtempSync(join(tmpdir(), "node-image-test-"));
  try {
    const docker = join(directory, "docker");
    writeFileSync(docker, fakeDocker);
    chmodSync(docker, 0o755);
    const env = { ...process.env, PATH: `${directory}:${process.env.PATH}` };
    delete env.NODE_IMAGE;
    if (nodeImage !== undefined) env.NODE_IMAGE = nodeImage;
    return spawnSync("bash", [script], { env, encoding: "utf8", timeout: 5000 });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

test("با خطای Docker Hub، میرور سالم بعدی انتخاب می‌شود", () => {
  const result = runSelector(`#!/bin/sh
case "$3" in
  mirror.gcr.io/*) exit 0 ;;
  *) exit 1 ;;
esac
`);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "mirror.gcr.io/library/node:22-bookworm-slim");
});

test("انتخاب دستی تصویر پایه بدون بررسی شبکه حفظ می‌شود", () => {
  const result = runSelector("#!/bin/sh\nexit 99\n", "registry.example/node:22-bookworm-slim");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "registry.example/node:22-bookworm-slim");
});

test("نبود هیچ منبع سالم با پیام روشن متوقف می‌شود", () => {
  const result = runSelector("#!/bin/sh\nexit 1\n");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /هیچ منبعی برای تصویر node:22-bookworm-slim پاسخ نداد/);
});
