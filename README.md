# lil-dot-org

The static website for [lil.org](https://lil.org), hosted on Cloudflare Workers
Static Assets.

## Development

Use Node.js 24.22.0 or newer in the 24.x series, or another version supported
by `package.json`. Install the pinned Cloudflare CLI (`cf`) and start the Worker.

```sh
npm ci
npm run dev
```

Run `npm test` to generate the site and check page content, links and metadata
offline. With the dev server running, check routing and HTTP headers in
another terminal.

```sh
npm run smoke -- http://127.0.0.1:8787
```

## Editing the site

- Edit site details, apps and contact links in `src/catalog.js`. To add an app,
  add one entry to `apps` and its SVG at `src/icons/<slug>.svg`. Each slug
  must be unique. The site reserves `organization`, `website` and `webpage`
  for structured data.
- Use the proper spelling in `title`, a short card tagline in `description`
  and a phrase like "a crypto wallet for Safari" in `summary`. Give each app
  a unique `url` in the format `https://apps.apple.com/app/id<digits>`.
  The build requires a nonblank summary and derives the lowercase label and
  GitHub repository URL from the title and slug.
- The catalog feeds the app cards, search and social metadata, structured
  data, redirects, `/docs.md` and `/site.webmanifest`. Edit `src/metadata.js`
  to change the Markdown layout, description formatting or manifest settings.
- Edit route patterns in `src/redirects.js`. The build writes the rules to
  `dist/_redirects`.
- Edit the three branded pages in `src/pages.js`. The build inlines
  `src/site.css`, the SVGs in `src/icons/` and the homepage viewport script.
- Place static files in `public/`, including the standalone privacy page
  and `_headers`. The build also publishes the root `README.md` and
  `LICENSE.txt` at their existing URLs.

`cloudflare.config.ts` defines the Worker, domain and bindings.
`wrangler.config.ts` runs `scripts/build.mjs` during development and builds.
Only the generated `dist/` directory is served as static assets.

`npm run check` builds and validates the deployment without uploading anything.
`npm run dev` and `npm run build` generate types in `.cloudflare/types/`. Run
`npm run types` to refresh them separately.

## Deployment

Sign in with `npx cf auth login` or set `CLOUDFLARE_API_TOKEN` in the environment.
Keep the token out of the repository and configuration files.

Build once and use the same output for validation, preview, and production.

```sh
npm run build &&
  node --test &&
  npm run check -- --prebuilt &&
  npm run preview -- --prebuilt &&
  npm run smoke -- https://migration-lil-dot-org.lil-org.workers.dev &&
  npm run deploy -- --prebuilt &&
  npm run smoke -- https://lil.org --production
```

The `migration` preview alias uploads a version without moving production
traffic. Production deploys attach the `lil.org` custom domain. Rebuild after
any changes before reusing `--prebuilt`.

Cloudflare Workers Builds runs `npm run deploy` (`cf deploy`) on pushes to
`main`. Non-production branch builds are disabled.

## Routing

Workers Static Assets applies the generated `_redirects` rules. A `200` rule
serves a local file at the requested URL for `GET` and `HEAD` requests.
Other methods receive `405`. A `301` rule redirects to an external
destination and preserves the query string.

Only unmatched paths reach `src/worker.js`. It adds a trailing slash to
extensionless paths and otherwise returns the homepage with status `404`.
For example, `/get` redirects to `/get/`, which redirects to the App Store.

The zone-level Cloudflare redirect rule handles HTTP-to-HTTPS and `www`-to-apex
canonicalization before requests reach the Worker.

## Rollback

Before removing the previous origin, detach the Worker custom domain and restore
the captured proxied apex DNS records to send traffic back to Amplify. After
Amplify has been deleted, find the last known good deployment and replace
`<VERSION_ID>` below with its Worker version ID to restore all traffic to it.

```sh
npx cf workers deployments list
npx cf workers deployments create --strategy percentage \
  --versions '[{"version_id":"<VERSION_ID>","percentage":100}]'
```
