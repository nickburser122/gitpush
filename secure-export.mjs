import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
// Hash Next's build-specific Flight and bootstrap blocks for each exported document.
for (const name of readdirSync("out", { recursive: true }).filter((n) =>
  n.endsWith(".html"),
)) {
  const path = "out/" + name;
  const html = readFileSync(path, "utf8");
  const hashes = new Set();
  for (const [, attributes, block] of html.matchAll(
    /<script([^>]*)>([\s\S]*?)<\/script>/gi,
  )) {
    if (!/\bsrc=/.test(attributes))
      hashes.add(
        `'sha256-${createHash("sha256").update(block).digest("base64")}'`,
      );
  }
  const policy = JSON.parse(readFileSync("vercel.json", "utf8"))
    .headers[0].headers.find((h) => h.key === "Content-Security-Policy")
    .value.replace("'unsafe-inline'", [...hashes].join(" "))
    .replace("; frame-ancestors 'none'", "");
  const callback =
    name === "oauth.html" &&
    !hashes.size &&
    html.includes('<script src="/oauth.js"></script>') &&
    policy.includes("script-src 'self' ;");
  if (
    !html.includes("<head>") ||
    (!callback &&
      (!hashes.size || !policy.includes("script-src 'self' 'sha256-")))
  ) {
    throw new Error(`Cannot secure ${path}: inspect Next bootstrap output.`);
  }
  writeFileSync(
    path,
    html.replace(
      "<head>",
      `<head><meta http-equiv="Content-Security-Policy" content="${policy}">`,
    ),
  );
}

writeFileSync("out/icon.svg", readFileSync("src/app/icon.svg"));
