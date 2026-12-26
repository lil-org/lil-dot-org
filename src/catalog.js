export const site = { name: "lil org", url: "https://lil.org/" };
export const language = "en";
export const artwork = {
  title: "Alien Kigurumi in a Dry Field",
  alt: "Illustration of a character in a green alien costume sitting in a field.",
  width: 1793,
  height: 2698,
  preview: "https://cdn.lil.org/common/misc/avatar.jpeg",
  docs: "https://github.com/user-attachments/assets/6caf177d-b87f-4812-a75f-72988cc3251a",
};

export const github = "https://github.com/lil-org";
export const x = "https://x.com/lildotorg";
export const email = "support@lil.org";
export const iosExtensionsGuide =
  "https://support.apple.com/guide/iphone/get-extensions-iphab0432bf6/ios";

export const apps = [
  {
    slug: "big-wallet",
    title: "Big Wallet",
    description: "crypto wallet for safari",
    summary: "a crypto wallet for Safari",
    url: "https://apps.apple.com/app/id6478607925",
  },
  {
    slug: "nft-player",
    title: "NFT Player",
    description: "view full collections",
    summary: "an NFT art viewer for exploring full collections",
    url: "https://apps.apple.com/app/id6472607192",
  },
].map((app) => ({
  name: app.title.toLowerCase(),
  repository: `${github}/${app.slug}`,
  ...app,
}));

export const bigWallet = apps.find((app) => app.slug === "big-wallet");
export const nftPlayer = apps.find((app) => app.slug === "nft-player");
