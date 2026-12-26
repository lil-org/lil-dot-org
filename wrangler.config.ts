import { mkdirSync } from "node:fs";
import { defineWranglerConfig } from "wrangler/experimental-config";

// Wrangler checks the assets directory before running the custom build.
mkdirSync("dist", { recursive: true });

export default defineWranglerConfig({
  assetsDirectory: "dist",
  build: {
    command: "node scripts/build.mjs",
    watchDir: ["src", "public", "scripts/build.mjs", "README.md", "docs.md", "LICENSE.txt"],
  },
});
