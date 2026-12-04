import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const root = path.resolve("out");
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".txt": "text/x-component",
  ".svg": "image/svg+xml",
};
createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
    let name = path.resolve(root, "." + pathname);
    if (!name.startsWith(root + path.sep) && name !== root)
      throw Error("invalid path");
    if (pathname.endsWith("/")) name = path.join(name, "index.html");
    const data = await readFile(name);
    res.writeHead(200, {
      "Content-Type": types[path.extname(name)] || "application/octet-stream",
    });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}).listen(Number(process.env.NEXT_TEST_PORT || 3112), "127.0.0.1");
