import { createServer } from "node:http";
import { createReadStream, statSync, readFileSync } from "node:fs";
import { extname, resolve } from "node:path";
const types = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};
const headers = Object.fromEntries(
  JSON.parse(readFileSync("vercel.json", "utf8")).headers[0].headers.map(
    ({ key, value }) => [key, value],
  ),
);
const port =
  Number(process.argv[process.argv.indexOf("-p") + 1]) ||
  Number(process.env.PORT) ||
  3000;
createServer((req, res) => {
  const path = (req.url || "/").split("?")[0];
  const file = resolve("out", "." + (path === "/" ? "/index.html" : path));
  if (
    !file.startsWith(resolve("out") + "/") ||
    !statSync(file, { throwIfNoEntry: false })?.isFile()
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    ...headers,
    "Content-Type":
      types[extname(file)] ||
      (path === "/api/health" ? "application/json" : "text/plain"),
  });
  createReadStream(file)
    .on("error", () => res.destroy())
    .pipe(res);
}).listen(port, "0.0.0.0");
