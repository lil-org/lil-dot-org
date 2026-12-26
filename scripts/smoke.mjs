import assert from "node:assert/strict";
import test from "node:test";
import { MIMEType } from "node:util";
import { parseHTML } from "linkedom";
import { assertRobotsTxt } from "../tests/robots.mjs";

const [address, mode] = process.argv.slice(2);
if (!address || address.startsWith("-") || (mode && mode !== "--production")) {
  console.error("Usage: npm run smoke -- <base-url> [--production]");
  process.exit(2);
}

const base = new URL(address);
const production = mode === "--production";
const preview = !production && base.hostname.endsWith(".workers.dev");

async function request(path, { method = "GET", status = 200, type } = {}) {
  const response = await fetch(new URL(path, base), { method, redirect: "manual" });
  assert.equal(response.status, status, `${method} ${path} returned ${response.status}`);
  if (type) {
    const mime = new MIMEType(response.headers.get("content-type"));
    assert.ok([type].flat().includes(mime.essence), `${method} ${path} served as ${mime}`);
    if (path === "/.well-known/security.txt") {
      assert.equal(mime.params.get("charset")?.toLowerCase(), "utf-8");
    }
  }
  if (method === "HEAD") assert.equal(await response.text(), "");
  return response;
}

function checkPage(path, canonical, status = 200) {
  test(`GET ${path} serves ${canonical} (${status})`, async () => {
    const response = await request(path, { status, type: "text/html" });
    const { document } = parseHTML(await response.text());
    const links = document.querySelectorAll('link[rel="canonical"]');
    assert.equal(links.length, 1);
    assert.equal(links[0].getAttribute("href"), `https://lil.org${canonical}`);
  });
}

checkPage("/", "/");
checkPage("/index.html", "/");
for (const page of ["/extension", "/nft-folder-help", "/pp"]) {
  const suffixes = ["", ".html", "?probe=1", ".html?probe=1"];
  if (page !== "/pp") suffixes.push("/", "/example", "/example?probe=1", "/example/nested?probe=1");
  for (const suffix of suffixes) checkPage(page + suffix, page);
}

for (const path of [
  "/pp/", "/missing-route/?probe=1", "/update/", "/missing.txt",
  "/privacy/", "/extension-other/", "/getaway/",
  "/package.json", "/cloudflare.config.ts", "/wrangler.config.ts", "/tsconfig.json",
  "/.cloudflare/types/index.d.ts", "/.cloudflare/output/v1/config.json", "/wrangler.jsonc",
  "/src/worker.js", "/src/site.css", "/scripts/smoke.mjs", "/tests/content.test.mjs",
  "/node_modules/cf/package.json", "/node_modules/wrangler/package.json", "/.DS_Store",
  "/logo-source.jpeg", "/Alien Kigurumi in a Dry Field.jpeg",
]) {
  checkPage(path, "/", 404);
}

for (const [path, status] of [["/extension", 200], ["/missing-route/", 404]]) {
  test(`HEAD ${path}`, () => request(path, { method: "HEAD", status, type: "text/html" }));
}

for (const path of ["/extension", "/extension/example"]) {
  test(`POST ${path} returns 405`, async () => {
    const response = await request(path, { method: "POST", status: 405 });
    await response.body?.cancel();
  });
}

for (const [path, type, noindex, marker] of [
  ["/robots.txt", "text/plain"],
  ["/sitemap.xml", ["application/xml", "text/xml"]],
  ["/.well-known/security.txt", "text/plain"],
  ["/README.md", null, true, "# lil-dot-org"],
  ["/docs.md", null, preview, "# lil org"],
  ["/", "text/html", preview],
]) {
  for (const method of ["GET", "HEAD"]) {
    test(`${method} ${path}`, async () => {
      const response = await request(path, { method, type });
      if (noindex !== undefined) {
        const robots = response.headers.get("x-robots-tag") ?? "";
        assert.equal(/\bnoindex\b/i.test(robots), noindex, `X-Robots-Tag: ${robots}`);
      }
      if (method === "GET") {
        const body = await response.text();
        assert.ok(body.length > 0);
        if (path === "/robots.txt") assertRobotsTxt(body);
        if (marker) assert.ok(body.includes(marker));
      }
    });
  }
}

for (const path of ["/apple-app-site-association", "/.well-known/apple-app-site-association"]) {
  test(`GET ${path}`, async () => {
    const response = await request(path, { type: "application/json" });
    const { applinks } = await response.json();
    assert.equal(applinks.details[0].appID, "8DXC3N7E7P.org.lil.wallet");
  });
}

for (const [path, type, prefix] of [
  ["/main.png", "image/png", "\x89PNG"],
  ["/privacy", "application/pdf", "%PDF"],
]) {
  test(`GET ${path}`, async () => {
    const response = await request(path, { type });
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.toString("latin1", 0, 4), prefix);
  });
}

test("GET /site.webmanifest", async () => {
  const response = await request("/site.webmanifest", { type: "application/manifest+json" });
  await response.json();
});

function checkRedirect(path, destination) {
  test(`301 ${path} to ${destination}`, async () => {
    const response = await request(path, { status: 301 });
    assert.equal(response.headers.get("location"), new URL(destination, base).href);
    await response.body?.cancel();
  });
}

const wallet = "https://apps.apple.com/app/id6478607925";
for (const [path, destination] of [
  ["/support/example", "https://x.com/lildotorg"],
  ["/get", "/get/"],
  ["/get/", wallet],
  ["/get/example", wallet],
  ["/x/example", "https://x.com/lildotorg"],
  ["/github/example", "https://github.com/lil-org/big-wallet"],
  ["/guide-ios/example", "https://support.apple.com/guide/iphone/get-extensions-iphab0432bf6/ios"],
  ["/update", wallet],
  ["/missing-route", "/missing-route/"],
  ["/update/example", "/update/example/"],
]) {
  checkRedirect(`${path}?probe=1`, `${destination}?probe=1`);
}
checkRedirect("/get/a/b?tag=a%2Fb&tag=c", `${wallet}?tag=a%2Fb&tag=c`);

if (production) {
  for (const origin of ["http://lil.org", "https://www.lil.org", "http://www.lil.org"]) {
    checkRedirect(`${origin}/path?x=1`, "https://lil.org/path?x=1");
  }
  test("production has no CloudFront headers", async () => {
    const response = await request("https://lil.org/");
    for (const name of ["via", "x-amz-cf-id", "x-amz-cf-pop"]) {
      assert.ok(!response.headers.has(name), `unexpected header ${name}`);
    }
    await response.body?.cancel();
  });
}
