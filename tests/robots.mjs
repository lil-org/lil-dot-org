import assert from "node:assert/strict";

export function assertRobotsTxt(contents) {
  const rules = contents.split("\n").map((line) => line.split("#")[0].trim()).join("\n");
  assert.match(rules, /^User-agent:[ \t]*\*$/im);
  assert.match(rules, /^Allow:[ \t]*\/$/im);
  assert.doesNotMatch(rules, /^Disallow:[ \t]*\S|^Content-Signal:.*=[ \t]*no\b/im);
  assert.match(rules, /^Sitemap:[ \t]*https:\/\/lil\.org\/sitemap\.xml$/im);
}
