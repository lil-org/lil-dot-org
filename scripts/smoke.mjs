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
  return body;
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

const homepage = await expectHtml("/", 200, "<title>lil org</title>");
const homepageHead = homepage.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
const canonicalUrl = "https://lil.org/";
const description =
  "Open-source apps by lil org: Big Wallet, a crypto wallet for Safari, and NFT Player, an NFT art viewer for exploring full collections.";
const previewImageUrl = "https://cdn.lil.org/common/misc/avatar.jpeg";
const previewImageAlt =
  "Illustration of a character in a green alien costume sitting in a field.";

function attribute(tag, name) {
  return tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`, "i"))?.[1];
}

function expectCanonical(html, path, expectedUrl) {
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
  const links = Array.from(head.matchAll(/<link\b[^>]*>/gi), ([tag]) => tag)
    .filter((tag) => attribute(tag, "rel") === "canonical");
  record(
    links.length === 1 && attribute(links[0], "href") === expectedUrl,
    `${path} has one canonical link to ${expectedUrl}`,
  );
}

const metadata = new Map(
  Array.from(homepageHead.matchAll(/<meta\b[^>]*>/gi), ([tag]) => [
    attribute(tag, "name") ?? attribute(tag, "property"),
    attribute(tag, "content"),
  ]),
);
for (const [name, expected] of [
  ["description", description],
  ["og:type", "website"],
  ["og:url", canonicalUrl],
  ["og:title", "lil org"],
  ["og:site_name", "lil org"],
  ["og:description", description],
  ["og:image", previewImageUrl],
  ["og:image:type", "image/jpeg"],
  ["og:image:width", "1793"],
  ["og:image:height", "2698"],
  ["og:image:alt", previewImageAlt],
  ["twitter:card", "summary"],
  ["twitter:title", "lil org"],
  ["twitter:description", description],
  ["twitter:image", previewImageUrl],
  ["twitter:image:alt", previewImageAlt],
]) {
  record(metadata.get(name) === expected, `homepage has expected ${name} metadata`);
}
expectCanonical(homepage, "homepage", canonicalUrl);
const brandHeadings = Array.from(homepage.matchAll(/<h1\b([^>]*)>([\s\S]*?)<\/h1>/gi))
  .filter((match) => attribute(match[1], "class")?.split(/\s+/).includes("brand-logo__name"));
record(
  brandHeadings.length === 1 && brandHeadings[0][2].trim() === "lil org",
  "homepage brand is an h1 with the existing name and class",
);

const jsonLdBlocks = Array.from(
  homepageHead.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi),
  (match) => match[1],
);
record(jsonLdBlocks.length === 1, "homepage has one static JSON-LD block");
let structuredData;
try {
  structuredData = JSON.parse(jsonLdBlocks[0]);
  record(true, "homepage JSON-LD parses");
} catch (error) {
  record(false, "homepage JSON-LD parses", error.message);
}
const graph = Array.isArray(structuredData?.["@graph"]) ? structuredData["@graph"] : [];
const entities = new Map(graph.map((entity) => [entity?.["@id"], entity]));
const entityId = (fragment) => `${canonicalUrl}#${fragment}`;
record(
  structuredData?.["@context"] === "https://schema.org" && graph.length === 5 && entities.size === 5,
  "homepage JSON-LD has a Schema.org graph with five distinct entities",
);
for (const [fragment, type] of [
  ["organization", "Organization"],
  ["website", "WebSite"],
  ["webpage", "WebPage"],
  ["big-wallet", "SoftwareApplication"],
  ["nft-player", "SoftwareApplication"],
]) {
  const entity = entities.get(entityId(fragment));
  record(entity?.["@type"] === type, `JSON-LD #${fragment} has type ${type}`);
  if (fragment !== "organization") {
    record(
      entity?.publisher?.["@id"] === entityId("organization"),
      `JSON-LD #${fragment} identifies lil org as publisher`,
    );
  }
}
function referencesResolve(value) {
  if (!value || typeof value !== "object") return true;
  return (!value["@id"] || entities.has(value["@id"])) &&
    Object.values(value).every(referencesResolve);
}
record(referencesResolve(graph), "all JSON-LD entity references resolve");
const organization = entities.get(entityId("organization"));
record(
  organization?.name === "lil org" && organization?.url === canonicalUrl &&
    organization?.email === "support@lil.org" &&
    organization?.sameAs?.includes("https://github.com/lil-org") &&
    organization?.sameAs?.includes("https://x.com/lildotorg"),
  "JSON-LD organization includes existing identity and support details",
);
const webpage = entities.get(entityId("webpage"));
const mainEntities = Array.isArray(webpage?.mainEntity)
  ? webpage.mainEntity.map((entity) => entity?.["@id"])
  : [];
record(
  webpage?.url === canonicalUrl && webpage?.isPartOf?.["@id"] === entityId("website") &&
    mainEntities.length === 2 && mainEntities.includes(entityId("big-wallet")) &&
    mainEntities.includes(entityId("nft-player")),
  "JSON-LD homepage connects the website and both apps",
);
for (const [fragment, name, tagline, appId] of [
  ["big-wallet", "big wallet", "crypto wallet for safari", "6478607925"],
  ["nft-player", "nft player", "view full collections", "6472607192"],
]) {
  const app = entities.get(entityId(fragment));
  record(
    app?.name === name && app?.description === tagline &&
      homepage.includes(`<h2 class="app-name">${name}</h2>`) &&
      homepage.includes(`<p class="app-description">${tagline}</p>`),
    `JSON-LD #${fragment} matches its visible name and tagline`,
  );
  record(
    app?.url === `https://apps.apple.com/app/id${appId}` &&
      [app?.sameAs].flat().includes(`https://github.com/lil-org/${fragment}`),
    `JSON-LD #${fragment} links to its App Store listing and repository`,
  );
}

async function expectCrawlerAsset(path, contentTypes, { utf8 = false } = {}) {
  let body = "";
  for (const method of ["GET", "HEAD"]) {
    const response = await fetchManual(path, { method });
    const contentTypeHeader = response.headers.get("content-type") ?? "";
    const contentType = contentTypeHeader.split(";")[0].trim();
    const responseBody = await response.text();
    record(response.status === 200, `${method} ${path} returns 200`, `received ${response.status}`);
    record(
      contentTypes.includes(contentType),
      `${method} ${path} has the expected content type`,
      `received ${contentType}`,
    );
    if (utf8) {
      record(
        /\bcharset\s*=\s*utf-8\b/i.test(contentTypeHeader),
        `${method} ${path} declares UTF-8`,
        `received ${contentTypeHeader}`,
      );
    }
    if (method === "HEAD") {
      record(responseBody === "", `HEAD ${path} has no body`);
    } else {
      body = responseBody;
    }
  }
  return body;
}

const robots = (await expectCrawlerAsset("/robots.txt", ["text/plain"]))
  .split(/\r?\n/).map((line) => line.replace(/#.*$/, "").trim()).join("\n");
record(
  /^User-agent:\s*\*$/im.test(robots) && /^Allow:\s*\/$/im.test(robots),
  "robots.txt explicitly allows all crawlers",
);
record(
  !/^Disallow:[ \t]*\S+/im.test(robots) && !/^Content-Signal:.*=\s*no\b/im.test(robots),
  "robots.txt has no restrictive disallow or content-signal directives",
);
record(
  /^Sitemap:\s*https:\/\/lil\.org\/sitemap\.xml$/im.test(robots),
  "robots.txt advertises the canonical sitemap",
);
const sitemap = await expectCrawlerAsset("/sitemap.xml", ["application/xml", "text/xml"]);
const sitemapLocations = Array.from(sitemap.matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/g), (match) => match[1]);
record(
  /<urlset\b[^>]*xmlns=["']http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9["']/.test(sitemap) &&
    sitemapLocations.length === 1 && sitemapLocations[0] === canonicalUrl,
  "sitemap.xml lists only the canonical homepage",
);

const security = await expectCrawlerAsset("/.well-known/security.txt", ["text/plain"], { utf8: true });
const securityFields = Array.from(security.matchAll(/^([A-Za-z]+):[ \t]*(.*?)\r?$/gm));
for (const [name, expected] of [
  ["Contact", "mailto:support@lil.org"],
  ["Expires", "2027-09-11T00:00:00Z"],
  ["Canonical", "https://lil.org/.well-known/security.txt"],
]) {
  const values = securityFields.filter((match) => match[1] === name).map((match) => match[2]);
  record(
    values.length === 1 && values[0] === expected,
    `security.txt has one expected ${name} field`,
  );
}
const securityExpiry = securityFields.find((match) => match[1] === "Expires")?.[2];
record(
  Number.isFinite(Date.parse(securityExpiry)) && Date.parse(securityExpiry) > Date.now(),
  "security.txt has a valid future expiry",
);
record(security.endsWith("\n"), "security.txt ends with a newline");

await expectHtml("/index.html", 200, "<title>lil org</title>");
const helperPages = new Map();
for (const [path, marker, suffixes] of [
  ["/extension", "big wallet", ["", ".html", "/", "/example", "?probe=1", ".html?probe=1", "/example?probe=1"]],
  ["/nft-folder-help", "nft player / support", ["", ".html", "/", "/example", "?probe=1", ".html?probe=1", "/example?probe=1"]],
  ["/pp", "we do not collect any data", ["", ".html", "?probe=1", ".html?probe=1"]],
]) {
  for (const suffix of suffixes) {
    const body = await expectHtml(`${path}${suffix}`, 200, marker);
    expectCanonical(body, `${path}${suffix}`, `https://lil.org${path}`);
    if (suffix === "") helperPages.set(path, body);
  }
}
const privacyHtml = helperPages.get("/pp");
record(
  attribute(privacyHtml.match(/<html\b[^>]*>/i)?.[0] ?? "", "lang") === "en",
  "/pp declares the English language",
);
const privacyCharset = privacyHtml.match(/<meta\b[^>]*charset=["']UTF-8["'][^>]*>/i);
record(
  privacyCharset !== null &&
    Buffer.byteLength(privacyHtml.slice(0, privacyCharset.index + privacyCharset[0].length)) <= 1024,
  "/pp declares UTF-8 within the first 1024 bytes",
);
for (const [path, body] of [["/", homepage], ...helperPages].filter(([path]) => path !== "/pp")) {
  const socialLinks = Array.from(body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi))
    .filter((match) => attribute(match[1], "class")?.split(/\s+/).includes("social-link"));
  for (const [href, label, visibleText] of [
    ["https://github.com/lil-org", "lil-org on GitHub", "lil-org"],
    ["mailto:support@lil.org", "support by email", "support"],
    ["https://x.com/lildotorg", "lildotorg on X", "lildotorg"],
  ]) {
    const links = socialLinks.filter((match) => attribute(match[1], "href") === href);
    record(
      links.length === 1 && attribute(links[0][1], "aria-label") === label &&
        links[0][2].replace(/<[^>]*>/g, "").trim() === visibleText,
      `${path} has the expected ${JSON.stringify(label)} link and unchanged visible label`,
    );
  }
}
await expectHtml("/pp/", 404, "<title>lil org</title>");
const previewNoindex = !production && baseUrl.hostname.endsWith(".workers.dev");
for (const [path, marker, noindex] of [
  ["/README.md", "# lil-dot-org", true],
  ["/docs.md", "# lil org", previewNoindex],
  ["/", "<title>lil org</title>", previewNoindex],
]) {
  for (const method of ["GET", "HEAD"]) {
    const response = await fetchManual(path, { method });
    const body = await response.text();
    const robotsTag = response.headers.get("x-robots-tag") ?? "";
    record(response.status === 200, `${method} ${path} returns 200`, `received ${response.status}`);
    record(
      /\bnoindex\b/i.test(robotsTag) === noindex,
      `${method} ${path} ${noindex ? "has" : "has no"} noindex header`,
      `received ${JSON.stringify(robotsTag)}`,
    );
    record(
      method === "HEAD" ? body === "" : body.includes(marker),
      method === "HEAD" ? `HEAD ${path} has no body` : `${path} contains ${JSON.stringify(marker)}`,
    );
  }
}
for (const path of [
  "/package.json",
  "/cloudflare.config.ts",
  "/wrangler.config.ts",
  "/tsconfig.json",
  "/.cloudflare/types/index.d.ts",
  "/.cloudflare/output/v1/config.json",
  "/wrangler.jsonc",
  "/src/worker.js",
  "/scripts/smoke.mjs",
  "/node_modules/cf/package.json",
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
