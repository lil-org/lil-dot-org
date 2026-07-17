import process from "node:process";

const baseArgument = process.argv[2];
const production = process.argv.includes("--production");

if (!baseArgument) {
  console.error(
    "Usage: npm run smoke -- <base-url> [--production]",
  );
  process.exit(2);
}

const baseUrl = new URL(baseArgument);
if (!baseUrl.pathname.endsWith("/")) {
  baseUrl.pathname = `${baseUrl.pathname}/`;
}

let passed = 0;
let failed = 0;

function record(ok, description, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`PASS ${description}`);
    return;
  }

  failed += 1;
  console.error(`FAIL ${description}${detail ? ` — ${detail}` : ""}`);
}

async function fetchManual(pathOrUrl, options = {}) {
  const url = new URL(pathOrUrl, baseUrl);
  return fetch(url, { redirect: "manual", ...options });
}

async function expectHtml(path, status, marker) {
  const response = await fetchManual(path);
  const body = await response.text();
  record(
    response.status === status,
    `${path} returns ${status}`,
    `received ${response.status}`,
  );
  record(
    body.includes(marker),
    `${path} contains ${JSON.stringify(marker)}`,
  );
}

async function expectRedirect(pathOrUrl, expectedLocation) {
  const response = await fetchManual(pathOrUrl);
  const location = response.headers.get("location");
  record(
    response.status === 301,
    `${pathOrUrl} returns 301`,
    `received ${response.status}`,
  );
  record(
    location === expectedLocation,
    `${pathOrUrl} redirects to ${expectedLocation}`,
    `received ${location}`,
  );
}

await expectHtml("/", 200, "<title>lil org</title>");
await expectHtml("/index.html", 200, "<title>lil org</title>");
await expectHtml("/extension.html", 200, "big wallet");
await expectHtml("/extension", 200, "big wallet");
await expectHtml("/extension/example", 200, "big wallet");
await expectHtml("/nft-folder-help", 200, "nft player / support");
await expectHtml("/nft-folder-help/example", 200, "nft player / support");
await expectHtml("/pp", 200, "we do not collect any data");
await expectHtml("/pp/", 404, "<title>lil org</title>");
await expectHtml("/README.md", 200, "# lil-dot-org");
await expectHtml("/docs.md", 200, "# lil org");
for (const path of [
  "/package.json",
  "/wrangler.jsonc",
  "/src/worker.js",
  "/scripts/smoke.mjs",
  "/node_modules/wrangler/package.json",
  "/.DS_Store",
]) {
  await expectHtml(path, 404, "<title>lil org</title>");
}

const manifestResponse = await fetchManual("/site.webmanifest");
record(
  manifestResponse.status === 200,
  "/site.webmanifest returns 200",
  `received ${manifestResponse.status}`,
);
record(
  manifestResponse.headers.get("content-type")?.includes("application/manifest+json") ??
    false,
  "/site.webmanifest has a manifest content type",
  `received ${manifestResponse.headers.get("content-type")}`,
);

const imageResponse = await fetchManual("/main.png");
record(
  imageResponse.status === 200,
  "/main.png returns 200",
  `received ${imageResponse.status}`,
);
record(
  imageResponse.headers.get("content-type")?.startsWith("image/png") ?? false,
  "/main.png is served as image/png",
  `received ${imageResponse.headers.get("content-type")}`,
);

for (const path of [
  "/apple-app-site-association",
  "/.well-known/apple-app-site-association",
]) {
  const response = await fetchManual(path);
  const association = await response.json();
  record(
    response.status === 200,
    `${path} returns 200`,
    `received ${response.status}`,
  );
  record(
    response.headers.get("content-type")?.includes("application/json") ?? false,
    `${path} is served as application/json`,
    `received ${response.headers.get("content-type")}`,
  );
  record(
    association.applinks?.details?.[0]?.appID ===
      "8DXC3N7E7P.org.lil.wallet",
    `${path} contains the expected app association`,
  );
}

const privacyResponse = await fetchManual("/privacy");
const privacyPrefix = Buffer.from(
  await privacyResponse.arrayBuffer(),
).subarray(0, 4).toString();
record(
  privacyResponse.status === 200,
  "/privacy returns 200",
  `received ${privacyResponse.status}`,
);
record(
  privacyResponse.headers.get("content-type")?.includes("application/pdf") ??
    false,
  "/privacy is served as a PDF",
  `received ${privacyResponse.headers.get("content-type")}`,
);
record(privacyPrefix === "%PDF", "/privacy contains PDF data");

const redirectCases = [
  [
    "/support/example?probe=1",
    "https://x.com/lildotorg?probe=1",
  ],
  [
    "/get/example?probe=1",
    "https://apps.apple.com/app/id6478607925?probe=1",
  ],
  ["/x/example?probe=1", "https://x.com/lildotorg?probe=1"],
  [
    "/github/example?probe=1",
    "https://github.com/lil-org/big-wallet?probe=1",
  ],
  [
    "/guide-ios/example?probe=1",
    "https://support.apple.com/guide/iphone/get-extensions-iphab0432bf6/ios?probe=1",
  ],
  [
    "/update?probe=1",
    "https://apps.apple.com/app/id6478607925?probe=1",
  ],
  [
    "/missing-route?probe=1",
    new URL("/missing-route/?probe=1", baseUrl).href,
  ],
  [
    "/update/example?probe=1",
    new URL("/update/example/?probe=1", baseUrl).href,
  ],
];

for (const [path, destination] of redirectCases) {
  await expectRedirect(path, destination);
}

await expectHtml(
  "/missing-route/?probe=1",
  404,
  "<title>lil org</title>",
);
await expectHtml("/update/", 404, "<title>lil org</title>");
await expectHtml("/missing.txt", 404, "<title>lil org</title>");

const headResponse = await fetchManual("/extension", { method: "HEAD" });
record(
  headResponse.status === 200,
  "HEAD /extension returns 200",
  `received ${headResponse.status}`,
);
record((await headResponse.text()) === "", "HEAD /extension has no body");

if (production) {
  await expectRedirect(
    "http://lil.org/path?x=1",
    "https://lil.org/path?x=1",
  );
  await expectRedirect(
    "https://www.lil.org/path?x=1",
    "https://lil.org/path?x=1",
  );
  await expectRedirect(
    "http://www.lil.org/path?x=1",
    "https://lil.org/path?x=1",
  );

  const productionResponse = await fetchManual("https://lil.org/");
  const cloudFrontHeaders = [
    "via",
    "x-amz-cf-id",
    "x-amz-cf-pop",
  ].filter((header) => productionResponse.headers.has(header));
  record(
    cloudFrontHeaders.length === 0,
    "production response has no CloudFront headers",
    `found ${cloudFrontHeaders.join(", ")}`,
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
