import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker.js" with { type: "cf-worker" };

export default defineConfig({
  accountId: "e25f90fc073ea309b54b8b5144bf28e0",
  worker: {
    name: "lil-dot-org",
    entrypoint,
    compatibilityDate: "2026-07-17",
    compatibilityFlags: ["nodejs_compat"],
    workersDev: false,
    previewUrls: true,
    domains: ["lil.org"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
    },
    env: {
      ASSETS: bindings.assets(),
    },
  },
});
