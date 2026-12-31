// Adds a .riv file to the site, or updates one that is already there.
//   node add.mjs path/to/file.riv "Project title" path/to/thumbnail.png
// The last one is the gallery card: a picture, or a short looping .mp4 or .webm clip.
// The title and card are optional when updating.
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const stop = (message) => { console.error(message); process.exit(1); };

const [source, title, picture] = process.argv.slice(2);
if (!source) stop('Usage: node add.mjs path/to/file.riv "Project title" path/to/thumbnail.png');
if (extname(source).toLowerCase() !== ".riv") stop(`${source} is not a .riv file. Export it from Rive with "For runtime".`);

const bytes = await readFile(source).catch(() => stop(`Could not find ${source}`));
if (bytes.subarray(0, 4).toString("latin1") !== "RIVE") stop(`${source} does not look like a Rive runtime file.`);

const name = basename(source, extname(source));
const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
if (!id) stop("Rename the file using letters or numbers first.");

const listPath = here("projects.json");
const catalog = JSON.parse(await readFile(listPath, "utf8"));
const file = `projects/${id}.riv`;

let card = {};
if (picture) {
  const type = extname(picture).toLowerCase();
  const isClip = [".mp4", ".webm"].includes(type);
  if (!isClip && ![".png", ".jpg", ".jpeg", ".webp", ".gif"].includes(type)) stop("The gallery card must be a .png, .jpg, .webp or .gif picture, or an .mp4 or .webm clip.");
  const thumbnail = `thumbnails/${id}${type}`;
  await mkdir(here("thumbnails"), { recursive: true });
  if (resolve(picture).toLowerCase() !== here(thumbnail).toLowerCase()) {
    await copyFile(picture, here(thumbnail)).catch(() => stop(`Could not find ${picture}`));
  }
  card = isClip ? { clip: thumbnail } : { thumbnail };
}

if (resolve(source).toLowerCase() !== here(file).toLowerCase()) await copyFile(source, here(file));

const now = new Date();
const updated = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
const existing = catalog.projects.find((p) => p.id === id);
if (existing) {
  if (picture) { delete existing.thumbnail; delete existing.clip; }
  Object.assign(existing, { file, updated }, title ? { title } : {}, card);
} else {
  catalog.projects.unshift({ id, title: title || name.replace(/[-_]+/g, " "), file, ...card, description: "", tags: [], updated });
}
await writeFile(listPath, JSON.stringify(catalog, null, 2) + "\n");
console.log(`${existing ? "Updated" : "Added"} "${(existing || catalog.projects[0]).title}". Link: project.html?p=${id}`);
if (!existing) console.log("Open projects.json to write a description, tags, or friendlier control labels.");
