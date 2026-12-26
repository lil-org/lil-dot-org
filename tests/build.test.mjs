import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";

test("the build excludes local files at every depth and keeps public metadata", (t) => {
  const root = mkdtempSync(join(tmpdir(), "lil-build-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const inputs = [
    "package.json", "scripts/build.mjs", "src", "public", "README.md", "docs.md", "LICENSE.txt",
  ];
  for (const name of inputs) {
    cpSync(join(import.meta.dirname, "..", name), join(root, name), { recursive: true });
  }

  const excluded = [
    ".env", ".env.local", ".dev.vars", ".dev.vars.staging",
    ".cloudflare/output/v1/marker.txt", ".DS_Store",
  ];
  const paths = ["", "assets/nested"].flatMap((dir) => excluded.map((name) => join(dir, name)));
  for (const path of paths) {
    const file = join(root, "public", path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, "fixture");
  }
  writeFileSync(join(root, "public/assets/nested/example.txt"), "public");
  execFileSync(process.execPath, ["scripts/build.mjs"], { cwd: root });

  const dist = join(root, "dist");
  for (const path of paths) assert.ok(!existsSync(join(dist, path)), path);
  assert.ok(existsSync(join(dist, ".well-known/security.txt")));
  assert.ok(existsSync(join(dist, "assets/nested/example.txt")));
});
