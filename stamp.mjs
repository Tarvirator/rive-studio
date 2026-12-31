// Run after changing anything in assets/:  node stamp.mjs
// Browsers keep files for a while, so after an update a new page could load an old script.
// This puts a version on every script and style address. A new version is a new address,
// so each page always gets the files that belong to it.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const address = /(["'](?:assets|\.)\/[\w-]+\.(?:js|css))(?:\?v=\w+)?(?=["'])/g;

const names = (await readdir(here("assets"))).filter((n) => /\.(js|css)$/.test(n)).sort().map((n) => `assets/${n}`);
const files = await Promise.all(["index.html", "project.html", ...names].map(async (name) => ({ name, text: await readFile(here(name), "utf8") })));

const hash = createHash("sha256");
for (const { name, text } of files) hash.update(name + text.replace(address, "$1").replaceAll("\r", ""));
const version = hash.digest("hex").slice(0, 8);

for (const { name, text } of files) {
  const stamped = text.replace(address, `$1?v=${version}`);
  if (stamped !== text) await writeFile(here(name), stamped);
}
console.log(`Version ${version}`);
