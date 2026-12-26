import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { apps } from "../src/catalog.js";
import { docs, manifest, siteSlugs } from "../src/metadata.js";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");

const reservedSlugs = new Set(Object.values(siteSlugs));
const appSlugs = new Set();
const slugByUrl = new Map();
for (const { slug, url, summary } of apps) {
  if (reservedSlugs.has(slug)) throw new Error(`Reserved app slug: ${slug}`);
  if (appSlugs.has(slug)) throw new Error(`Duplicate app slug: ${slug}`);
  appSlugs.add(slug);
  if (typeof summary !== "string" || !summary.trim()) {
    throw new Error(`Invalid summary for ${slug}: expected a non-empty string`);
  }
  if (!/^https:\/\/apps\.apple\.com\/app\/id[1-9]\d*$/.test(url)) {
    throw new Error(`Invalid App Store URL for ${slug}: ${url}`);
  }
  if (slugByUrl.has(url)) {
    throw new Error(`Duplicate App Store URL for ${slugByUrl.get(url)} and ${slug}: ${url}`);
  }
  slugByUrl.set(url, slug);
}

// Validate the catalog before loading app icons and resolving redirect targets.
const { pages } = await import("../src/pages.js");
const { redirects } = await import("../src/redirects.js");

// Remove stale assets without deleting the directory watched by the dev server.
mkdirSync(dist, { recursive: true });
for (const name of readdirSync(dist)) {
  rmSync(join(dist, name), { recursive: true });
}

cpSync(join(root, "public"), dist, {
  recursive: true,
  filter(file) {
    const name = basename(file);
    return name !== ".DS_Store" && name !== ".cloudflare" &&
      !name.startsWith(".env") && !name.startsWith(".dev.vars");
  },
});
for (const name of ["README.md", "LICENSE.txt"]) {
  cpSync(join(root, name), join(dist, name));
}
for (const [name, html] of Object.entries(pages)) {
  writeFileSync(join(dist, name), html);
}
writeFileSync(join(dist, "_redirects"), redirects);
writeFileSync(join(dist, "docs.md"), docs);
writeFileSync(join(dist, "site.webmanifest"), JSON.stringify(manifest, null, 2) + "\n");
