import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { pages } from "../src/pages.js";
import { redirects } from "../src/redirects.js";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");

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
for (const name of ["README.md", "docs.md", "LICENSE.txt"]) {
  cpSync(join(root, name), join(dist, name));
}
for (const [name, html] of Object.entries(pages)) {
  writeFileSync(join(dist, name), html);
}
writeFileSync(join(dist, "_redirects"), redirects);
