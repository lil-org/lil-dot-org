import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { DOMParser, parseHTML } from "linkedom";
import { marked } from "marked";
import { apps, bigWallet, iosExtensionsGuide, x } from "../src/catalog.js";
import { assertRobotsTxt } from "./robots.mjs";

const home = "https://lil.org/";
const dist = new URL("../dist/", import.meta.url);
const read = (file) => readFileSync(new URL(file, dist), "utf8");
const text = (element) => element.textContent.trim().replace(/\s+/g, " ");
const github = "https://github.com/lil-org";
const twitter = "https://x.com/lildotorg";
const email = "support@lil.org";

function one(root, selector) {
  const matches = root.querySelectorAll(selector);
  assert.equal(matches.length, 1, `Expected exactly one ${selector}`);
  return matches[0];
}

const pages = {};
for (const page of ["index", "extension", "nft-folder-help", "pp"]) {
  const html = read(`${page}.html`);
  const { document } = parseHTML(html);
  pages[page] = document;
  test(`${page} has a canonical URL, language and early encoding declaration`, () => {
    const canonical = one(document.head, 'link[rel="canonical"]');
    assert.equal(canonical.getAttribute("href"), home + (page === "index" ? "" : page));
    assert.equal(document.documentElement.lang, "en");
    const prefix = Buffer.from(html).subarray(0, 1024).toString();
    const charset = one(parseHTML(prefix).document, "meta[charset]").getAttribute("charset");
    assert.equal(charset.toLowerCase(), "utf-8");
  });
}

test("all required rewrites and redirects point to their intended destinations", () => {
  const routes = new Map();
  for (const rule of read("_redirects").trim().split(/\n+/)) {
    const [source, target, status] = rule.split(/\s+/);
    assert.ok(!routes.has(source), `Duplicate route: ${source}`);
    routes.set(source, target);
    if (status === "200") {
      assert.ok(existsSync(new URL(`.${target}`, dist)), rule);
    } else {
      assert.equal(status, "301", rule);
      assert.equal(new URL(target).protocol, "https:", rule);
    }
  }

  assert.deepEqual(routes, new Map([
    ["/", "/index.html"],
    ["/.well-known/apple-app-site-association", "/apple-app-site-association"],
    ["/privacy", "/privacy_policy.pdf"],
    ["/pp", "/pp.html"],
    ["/extension", "/extension.html"],
    ["/extension/*", "/extension.html"],
    ["/nft-folder-help", "/nft-folder-help.html"],
    ["/nft-folder-help/*", "/nft-folder-help.html"],
    ["/update", bigWallet.url],
    ["/get/*", bigWallet.url],
    ["/support/*", x],
    ["/x/*", x],
    ["/github/*", bigWallet.repository],
    ["/guide-ios/*", iosExtensionsGuide],
  ]));
});

test("helper pages retain their instructions and privacy policy", () => {
  assert.ok(text(pages.extension.body).includes('click the "open" button'));
  assert.ok(text(pages.extension.body).includes("restart your device"));
  assert.ok(text(pages["nft-folder-help"].body).includes("nft player / support"));
  assert.ok(text(pages.pp.body).includes("we do not collect any data"));
});

for (const page of ["index", "extension", "nft-folder-help"]) {
  test(`${page} has accessible contact links and all local assets`, () => {
    const document = pages[page];
    for (const [href, label, caption] of [
      [github, "lil-org on GitHub", "lil-org"],
      [`mailto:${email}`, "support by email", "support"],
      [twitter, "lildotorg on X", "lildotorg"],
    ]) {
      const link = one(document, `a.social-link[href="${href}"]`);
      assert.equal(link.getAttribute("aria-label"), label);
      assert.equal(link.getAttribute("target"), page === "nft-folder-help" ? null : "_blank");
      assert.equal(text(link), caption);
    }
    for (const asset of document.querySelectorAll('[src^="/"], link[href^="/"]')) {
      const path = asset.getAttribute("src") ?? asset.getAttribute("href");
      assert.ok(existsSync(new URL(`.${path}`, dist)), `Missing ${path}`);
    }
  });
}

test("Big Wallet and NFT Player retain their listings and copy", () => {
  for (const [slug, name, description, id] of [
    ["big-wallet", "big wallet", "crypto wallet for safari", "6478607925"],
    ["nft-player", "nft player", "view full collections", "6472607192"],
  ]) {
    const app = apps.find((app) => app.slug === slug);
    assert.ok(app, slug);
    assert.equal(app.name, name);
    assert.equal(app.description, description);
    assert.equal(app.url, `https://apps.apple.com/app/id${id}`);
    assert.equal(app.repository, `${github}/${slug}`);
  }
});

for (const page of ["index", "extension"]) {
  test(`${page} links each app card to its own App Store listing`, () => {
    const cards = pages[page].querySelectorAll("a.app-card");
    assert.equal(cards.length, apps.length);
    const listings = new Set();
    for (const [index, { name, description, url }] of apps.entries()) {
      const card = cards[index];
      const href = card.getAttribute("href");
      assert.equal(href, url);
      const listing = new URL(href);
      assert.equal(listing.origin, "https://apps.apple.com");
      assert.match(listing.pathname, /^\/app\/id[1-9]\d*$/);
      listings.add(listing.pathname);
      assert.equal(text(one(card, "h2.app-name")), name);
      assert.equal(text(one(card, ".app-description")), description);
      assert.equal(card.getAttribute("target"), "_blank");
    }
    assert.equal(listings.size, apps.length, "Duplicate App Store listing");
  });
}

const homepage = pages.index;

test("docs.md lists all downloads in catalog order, contacts and artwork", () => {
  const { document } = parseHTML(marked.parse(read("docs.md")));
  assert.equal(text(one(document, "h1")), homepage.title);
  const [downloads, social, contact] = document.querySelectorAll("p");
  assert.match(text(downloads), /^download /);
  assert.equal(text(social), "follow on github and x");
  assert.equal(text(contact), `contact ${email}`);
  const links = Array.from(document.querySelectorAll("a"), (link) => [
    link.textContent, link.getAttribute("href"),
  ]);
  assert.deepEqual(links, [
    ...apps.map(({ name, url }) => [name, url]),
    ["github", github],
    ["x", twitter],
    [email, `mailto:${email}`],
  ]);
  const image = one(document, "img");
  assert.equal(image.getAttribute("alt"), "Alien Kigurumi in a Dry Field");
  assert.equal(
    image.getAttribute("src"),
    "https://github.com/user-attachments/assets/6caf177d-b87f-4812-a75f-72988cc3251a",
  );
});

test("homepage title, search description and social previews agree", () => {
  function meta(key) {
    const attr = key.startsWith("og:") ? "property" : "name";
    return one(homepage.head, `meta[${attr}="${key}"]`).getAttribute("content");
  }
  assert.equal(text(one(homepage, "h1.brand-logo__name")), "lil org");
  assert.equal(homepage.title, "lil org");
  assert.equal(meta("og:site_name"), homepage.title);
  assert.equal(meta("og:type"), "website");
  assert.equal(meta("og:url"), home);
  assert.equal(meta("og:image"), "https://cdn.lil.org/common/misc/avatar.jpeg");
  assert.equal(meta("og:image:type"), "image/jpeg");
  assert.equal(meta("og:image:width"), "1793");
  assert.equal(meta("og:image:height"), "2698");
  assert.equal(meta("twitter:card"), "summary");
  assert.ok(meta("og:image:alt").trim());
  const description = meta("description");
  for (const { title, summary } of apps) {
    assert.ok(title?.trim() && summary?.trim());
    assert.ok(description.includes(`${title}, ${summary}`), title);
  }
  for (const prefix of ["og", "twitter"]) {
    assert.equal(meta(`${prefix}:title`), homepage.title);
    assert.equal(meta(`${prefix}:description`), description);
  }
  assert.equal(meta("twitter:image"), meta("og:image"));
  assert.equal(meta("twitter:image:alt"), meta("og:image:alt"));
});

test("homepage JSON-LD connects the publisher, website, page and all apps", () => {
  const script = one(homepage.head, 'script[type="application/ld+json"]');
  const references = new Set();
  const data = JSON.parse(script.textContent, (key, value) => {
    if (key === "@id") references.add(value);
    return value;
  });
  assert.equal(data["@context"], "https://schema.org");
  const graph = data["@graph"];
  const id = (slug) => `${home}#${slug}`;
  const entities = new Map(graph.map((entry) => [entry["@id"], entry]));
  assert.equal(graph.length, apps.length + 3);
  assert.equal(entities.size, graph.length);
  assert.deepEqual(references, new Set(entities.keys()), "Every JSON-LD reference must resolve");
  const org = entities.get(id("organization"));
  assert.equal(org["@type"], "Organization");
  assert.equal(org.name, homepage.title);
  assert.equal(org.url, home);
  assert.equal(org.email, email);
  assert.ok(org.sameAs.includes(github) && org.sameAs.includes(twitter));
  for (const entity of graph) {
    if (entity !== org) assert.equal(entity.publisher["@id"], id("organization"));
  }
  const site = entities.get(id("website"));
  assert.equal(site["@type"], "WebSite");
  assert.equal(site.url, home);
  const page = entities.get(id("webpage"));
  assert.equal(page["@type"], "WebPage");
  assert.equal(page.url, home);
  assert.equal(page.isPartOf["@id"], id("website"));
  const entitiesOnPage = page.mainEntity.map((ref) => ref["@id"]);
  assert.deepEqual(entitiesOnPage, apps.map(({ slug }) => id(slug)));
  for (const { slug, name, description, url, repository } of apps) {
    const app = entities.get(id(slug));
    assert.equal(app["@type"], "SoftwareApplication");
    assert.equal(app.name, name);
    assert.equal(app.description, description);
    assert.equal(app.url, url);
    assert.ok([app.sameAs].flat().includes(repository));
  }
});

test("robots.txt permits crawling and the sitemap lists only the homepage", () => {
  assertRobotsTxt(read("robots.txt"));
  const xml = new DOMParser().parseFromString(read("sitemap.xml"), "application/xml");
  assert.equal(xml.documentElement.getAttribute("xmlns"), "http://www.sitemaps.org/schemas/sitemap/0.9");
  assert.equal(text(one(xml, "urlset > url > loc")), home);
});

test("security.txt has a contact, canonical URL and future expiry", () => {
  const contents = read(".well-known/security.txt");
  assert.ok(contents.endsWith("\n"));
  function field(name) {
    const lines = contents.split("\n").filter((line) => line.startsWith(`${name}:`));
    assert.equal(lines.length, 1, name);
    return lines[0].slice(name.length + 1).trim();
  }
  assert.equal(field("Contact"), `mailto:${email}`);
  assert.equal(field("Canonical"), `${home}.well-known/security.txt`);
  assert.ok(Date.parse(field("Expires")) > Date.now(), "Renew security.txt");
});

test("Apple association opens the extension", () => {
  const { applinks } = JSON.parse(read("apple-app-site-association"));
  const wallet = applinks.details.find((entry) => entry.appID === "8DXC3N7E7P.org.lil.wallet");
  assert.ok(wallet?.paths.includes("/extension"));
});

test("the manifest describes the site and all apps and points to existing icons", () => {
  const manifest = JSON.parse(read("site.webmanifest"));
  assert.equal(manifest.name, homepage.title);
  assert.equal(manifest.short_name, homepage.title);
  const names = apps.toReversed().map(({ name }) => name);
  assert.equal(manifest.description, `open source. ${names.join(". ")}.`);
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.lang, homepage.documentElement.lang);
  assert.equal(manifest.icons.length, 3);
  for (const { src, sizes, type } of manifest.icons) {
    assert.ok(existsSync(new URL(`.${src}`, dist)), src);
    assert.equal(type, "image/png");
    assert.equal(one(homepage.head, `link[href="${src}"]`).getAttribute("sizes"), sizes);
  }
});
