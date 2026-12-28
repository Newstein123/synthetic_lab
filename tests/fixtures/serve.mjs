// Static server for the usability-test fixture websites (tests only).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

// SITE selects the fixture: "site" (default, e2e) or "shop" (reliability evaluation).
const root = path.join(import.meta.dirname, process.env.SITE ?? "site");
const port = Number(process.env.PORT ?? 4173);
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript" };

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  // Redirect chain for the link checker: /moved → /moved-again → /pricing.html.
  const redirects = { "/moved": "/moved-again", "/moved-again": "/pricing.html" };
  if (redirects[url.pathname]) return res.writeHead(301, { location: redirects[url.pathname] }).end();
  const file = path.normalize(path.join(root, url.pathname === "/" ? "index.html" : url.pathname));
  if (!file.startsWith(root)) return res.writeHead(403).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, () => console.log(`fixture site on http://localhost:${port}`));
