import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import test from "node:test";

const script = fileURLToPath(new URL("./docker-image.sh", import.meta.url));

function select(image, fakeDocker) {
  const directory = mkdtempSync(join(tmpdir(), "docker-image-test-"));
  try {
    const docker = join(directory, "docker");
    writeFileSync(docker, fakeDocker);
    chmodSync(docker, 0o755);
    return spawnSync("bash", [script, image], {
      env: { ...process.env, PATH: `${directory}:${process.env.PATH}` },
      encoding: "utf8",
      timeout: 5000,
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const noLocalImages = `#!/bin/sh
if [ "$1" = image ]; then exit 1; fi
`;

test("تصویر موجود روی سرور بدون بررسی شبکه انتخاب می‌شود", () => {
  const image = "supabase/postgres:15.8.1.060";
  const result = select(image, `#!/bin/sh
if [ "$1" = image ] && [ "$3" = "${image}" ]; then exit 0; fi
exit 99
`);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), image);
});

test("تصویر غیررسمی هم به میرور عمومی می‌رود", () => {
  const result = select("supabase/gotrue:v2.158.1", `${noLocalImages}
case "$3" in
  mirror.gcr.io/*) exit 0 ;;
  *) exit 1 ;;
esac
`);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "mirror.gcr.io/supabase/gotrue:v2.158.1");
});

test("برای تصویر رسمی، میرور AWS نیز امتحان می‌شود", () => {
  const result = select("node:22-bookworm-slim", `${noLocalImages}
case "$3" in
  public.ecr.aws/*) exit 0 ;;
  *) exit 1 ;;
esac
`);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), "public.ecr.aws/docker/library/node:22-bookworm-slim");
});
