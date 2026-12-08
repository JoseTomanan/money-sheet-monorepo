import { readdir, copyFile } from "node:fs/promises";
import path from "node:path";

// Next 16.5 on Windows leaves native separators in static segment filenames.
// Copy the segments to the dotted URLs requested by the Next client, preserving
// the original export. On platforms with already-flattened segments this is a no-op.
async function visit(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const child = path.join(directory, entry.name);
    if (entry.name.startsWith("__next."))
      await flatten(child, directory, entry.name);
    else await visit(child);
  }
}
async function flatten(directory, destination, prefix) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const source = path.join(directory, entry.name);
    const name = `${prefix}.${entry.name}`;
    if (entry.isDirectory()) await flatten(source, destination, name);
    else if (entry.isFile() && entry.name.endsWith(".txt"))
      await copyFile(source, path.join(destination, name));
  }
}
await visit(path.resolve("out"));
