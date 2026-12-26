import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { parseHTML } from "linkedom";
import { marked } from "marked";
import { bigWallet } from "../src/catalog.js";

function copySite(t) {
  const root = mkdtempSync(join(tmpdir(), "lil-build-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const inputs = [
    "package.json", "scripts/build.mjs", "src", "public", "README.md", "LICENSE.txt",
  ];
  for (const name of inputs) {
    cpSync(join(import.meta.dirname, "..", name), join(root, name), { recursive: true });
  }
  return root;
}

test("the build excludes local files at every depth and keeps public metadata", (t) => {
  const root = copySite(t);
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

function addFixtureApp(root, overrides = {}) {
  const title = "Fixture *Pro* [Beta] & Co";
  const app = {
    slug: "fixture-app",
    title,
    name: title.toLowerCase(),
    description: "write </script> as text",
    summary: 'a "pocket" notebook',
    url: "https://apps.apple.com/app/id1234567890",
    repository: "https://example.invalid/repository",
    ...overrides,
  };
  appendFileSync(join(root, "src/catalog.js"), `\napps.push(${JSON.stringify(app)});\n`);
  if (app.slug === "fixture-app") {
    writeFileSync(join(root, "src/icons/fixture-app.svg"), '<svg class="app-icon"></svg>');
  }
  return app;
}

const invalidUrl = /Invalid App Store URL for fixture-app/;
const invalidSummary = /Invalid summary for fixture-app/;
for (const [problem, overrides, error] of [
  ["a relative URL", { url: "apps.apple.com/app/id123" }, invalidUrl],
  ["an HTTP URL", { url: "http://apps.apple.com/app/id123" }, invalidUrl],
  ["a different host", { url: "https://example.invalid/app/id123" }, invalidUrl],
  ["a nonnumeric ID", { url: "https://apps.apple.com/app/idabc" }, invalidUrl],
  ["a missing summary", { summary: undefined }, invalidSummary],
  ["a blank summary", { summary: " \t " }, invalidSummary],
  ["a non-string summary", { summary: 42 }, invalidSummary],
  ["a duplicate listing", { url: bigWallet.url }, /Duplicate App Store URL for big-wallet and fixture-app/],
  ["a duplicate slug", { slug: bigWallet.slug }, /Duplicate app slug: big-wallet/],
  ["the organization slug", { slug: "organization" }, /Reserved app slug: organization/],
  ["the website slug", { slug: "website" }, /Reserved app slug: website/],
  ["the webpage slug", { slug: "webpage" }, /Reserved app slug: webpage/],
]) {
  test(`the build rejects ${problem} before replacing existing output`, (t) => {
    const root = copySite(t);
    addFixtureApp(root, overrides);
    const dist = join(root, "dist");
    mkdirSync(dist);
    writeFileSync(join(dist, "index.html"), "previous build");
    writeFileSync(join(dist, "_redirects"), "previous redirects");
    assert.throws(
      () => execFileSync(process.execPath, ["scripts/build.mjs"], { cwd: root, stdio: "pipe" }),
      error,
    );
    assert.equal(readFileSync(join(dist, "index.html"), "utf8"), "previous build");
    assert.equal(readFileSync(join(dist, "_redirects"), "utf8"), "previous redirects");
  });
}

test("adding an app carries its text through Markdown, JSON and HTML", (t) => {
  const root = copySite(t);
  const app = addFixtureApp(root);
  execFileSync(process.execPath, ["scripts/build.mjs"], { cwd: root });

  const read = (file) => readFileSync(join(root, "dist", file), "utf8");
  const docs = parseHTML(marked.parse(read("docs.md"))).document;
  const download = docs.querySelector(`a[href="${app.url}"]`);
  assert.equal(download.textContent, app.name);
  assert.equal(download.childElementCount, 0);
  assert.ok(JSON.parse(read("site.webmanifest")).description.includes(app.name));
  const { document } = parseHTML(read("index.html"));
  const meta = document.querySelector('meta[name="description"]').getAttribute("content");
  assert.ok(meta.includes(`${app.title}, ${app.summary}`));
  const card = document.querySelector(`a[href="${app.url}"] .app-description`);
  assert.equal(card.textContent, app.description);
  const graph = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent);
  assert.equal(graph["@graph"].find((item) => item.url === app.url).description, app.description);
});
