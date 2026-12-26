import { bigWallet, iosExtensionsGuide, x } from "./catalog.js";

// Keep exact matches before wildcard rules in Cloudflare's _redirects file.
export const redirects = `/ /index.html 200
/.well-known/apple-app-site-association /apple-app-site-association 200
/privacy /privacy_policy.pdf 200
/pp /pp.html 200
/extension /extension.html 200
/nft-folder-help /nft-folder-help.html 200
/update ${bigWallet.url} 301

/extension/* /extension.html 200
/nft-folder-help/* /nft-folder-help.html 200
/support/* ${x} 301
/get/* ${bigWallet.url} 301
/x/* ${x} 301
/github/* ${bigWallet.repository} 301
/guide-ios/* ${iosExtensionsGuide} 301
`;
