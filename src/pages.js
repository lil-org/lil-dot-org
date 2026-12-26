import { readFileSync } from "node:fs";
import { apps, artwork, email, github, language, nftPlayer, site, x } from "./catalog.js";
import { description as siteDescription, escapeHtml, icons, siteSlugs } from "./metadata.js";

const title = escapeHtml(site.name);
const home = site.url;
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const css = read("site.css");
const logo = Buffer.from(read("../public/clean logo.svg")).toString("base64");
const icon = (name) => read(`icons/${name}.svg`);
const iconLinks = icons.map(({ rel, sizes, src }) => {
  const type = rel === "icon" ? ' type="image/png"' : "";
  return `<link rel="${rel}"${type} sizes="${sizes}" href="${src}" />`;
}).join("\n    ");

function homepageMetadata() {
  const description = escapeHtml(siteDescription);
  const image = escapeHtml(artwork.preview);
  const imageAlt = escapeHtml(artwork.alt);
  const ref = (slug) => ({ "@id": `${home}#${slug}` });
  const publisher = ref(siteSlugs.publisher);
  const website = ref(siteSlugs.site);
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", ...publisher, ...site, email, sameAs: [github, x] },
      { "@type": "WebSite", ...website, ...site, publisher },
      {
        "@type": "WebPage", ...ref(siteSlugs.page), ...site, publisher,
        isPartOf: website,
        mainEntity: apps.map((app) => ref(app.slug)),
      },
      ...apps.map(({ slug, name, description, url, repository }) => ({
        "@type": "SoftwareApplication", ...ref(slug),
        name, description, url, sameAs: repository, publisher,
      })),
    ],
  };

  return `<meta name="description" content="${description}" />
    <meta property="og:type" content="website" />
    <meta property="og:url" content="${home}" />
    <meta property="og:title" content="${title}" />
    <meta property="og:site_name" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="${artwork.width}" />
    <meta property="og:image:height" content="${artwork.height}" />
    <meta property="og:image:alt" content="${imageAlt}" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
    <meta name="twitter:image:alt" content="${imageAlt}" />
    <script type="application/ld+json">${JSON.stringify(data, null, 2).replaceAll("<", "\\u003c")}</script>
    <script>${read("viewport.js")}</script>`;
}

function appCard({ slug, name, description, url }) {
  return `<a href="${escapeHtml(url)}" target="_blank" class="app-card">
          ${icon(slug)}
          <h2 class="app-name">${escapeHtml(name)}</h2>
          <p class="app-description">${escapeHtml(description)}</p>
        </a>`;
}

const grid = `<main class="app-grid">
        ${apps.map(appCard).join("\n        ")}
      </main>`;

function socialLinks(newTab) {
  const target = newTab ? ' target="_blank"' : "";
  function link(href, label, id, caption) {
    return `<a href="${escapeHtml(href)}"${target} class="social-link" aria-label="${label}">
          ${icon(id)}
          <span class="social-subtitle">${caption}</span>
        </a>`;
  }
  return `<div class="social-links">
        ${link(github, "lil-org on GitHub", "github", "lil-org")}
        ${link(`mailto:${email}`, "support by email", "email", "support")}
        ${link(x, "lildotorg on X", "x", "lildotorg")}
      </div>`;
}

function page(path, content, extraHead = "") {
  const heading = path === "" ? "h1" : "span";
  return `<!DOCTYPE html>
<html lang="${language}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <link rel="canonical" href="${home}${path}" />
    <link rel="icon" href="/favicon.ico" sizes="any" />
    ${iconLinks}
    <link rel="manifest" href="/site.webmanifest" />
    ${extraHead}
    <style>${css}</style>
  </head>
  <body${path === "" ? ' class="home"' : ""}>
    <div class="container">
      <header class="brand-logo">
        <img class="brand-logo__mark" src="data:image/svg+xml;base64,${logo}"
             width="30" height="30" alt="" aria-hidden="true" />
        <${heading} class="brand-logo__name">${title}</${heading}>
      </header>
      ${content}
      ${socialLinks(path !== "nft-folder-help")}
      <footer id="dateTime"></footer>
    </div>
    <script>
      const options = { weekday: "long", year: "numeric", month: "long", day: "numeric" };
      document.getElementById("dateTime").textContent =
        new Date().toLocaleString(undefined, options).toLowerCase();
    </script>
  </body>
</html>
`;
}

export const pages = {
  "index.html": page("", grid, homepageMetadata()),
  "extension.html": page(
    "extension",
    `<div class="qa-block">
        <p class="qa-question">how to proceed?</p>
        <p class="qa-answer">click the "open" button at the top of the page</p>
      </div>
      <div class="qa-block">
        <p class="qa-question">what if there is no button?</p>
        <p class="qa-answer">restart your device for a possible fix</p>
      </div>
      ${grid}`,
    '<meta name="theme-color" content="#ffffff" />',
  ),
  "nft-folder-help.html": page("nft-folder-help", `<header>${escapeHtml(nftPlayer.name)} / support</header>`),
};
