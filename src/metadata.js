import { apps, artwork, email, github, language, site, x } from "./catalog.js";

// These JSON-LD identifiers share the same URL fragment namespace as app slugs.
export const siteSlugs = { publisher: "organization", site: "website", page: "webpage" };

export function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

const summaries = apps.map(({ title, summary }, index) => {
  const last = index > 0 && index === apps.length - 1;
  return `${last ? "and " : ""}${title}, ${summary}`;
});
export const description = `Open-source apps by ${site.name}: ${summaries.join(", ")}.`;

function escapeMarkdown(text) {
  return text.replace(/[\\`*_\[\]~&<>]/g, "\\$&");
}

const downloads = apps.map(({ name, url }) => `[${escapeMarkdown(name)}](${url})`);
export const docs = `# ${escapeMarkdown(site.name)}

download ${new Intl.ListFormat(language).format(downloads)}

follow on [github](${github}) and [x](${x})

contact [${escapeMarkdown(email)}](mailto:${email})

----

<img width="${artwork.width}" height="${artwork.height}" alt="${escapeHtml(artwork.title)}" src="${escapeHtml(artwork.docs)}" />
`;

export const icons = [
  { rel: "apple-touch-icon", sizes: "180x180", src: "/apple-touch-icon.png" },
  { rel: "icon", sizes: "32x32", src: "/favicon-32x32.png" },
  { rel: "icon", sizes: "16x16", src: "/favicon-16x16.png" },
];

export const manifest = {
  name: site.name,
  short_name: site.name,
  description: `open source. ${apps.map((app) => app.name).reverse().join(". ")}.`,
  start_url: "/",
  display: "standalone",
  background_color: "#2c2c2e",
  orientation: "portrait-primary",
  categories: ["productivity", "utilities"],
  lang: language,
  scope: "/",
  icons: icons.map(({ src, sizes }) => ({ src, sizes, type: "image/png" })),
};
