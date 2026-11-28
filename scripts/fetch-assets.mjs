import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const root = process.cwd();
const assetRoot = join(root, "public", "assets", "kenney");
const manifestPath = join(assetRoot, "catalog.json");
const licensePath = join(assetRoot, "LICENSE");
const sourceCommit = "e5bd31ec8b339b25d66dd5816a21dd517bd1ae87";
const sourceBase = "https://raw.githubusercontent.com/Hidencod/tge-assets/" + sourceCommit + "/";
const concurrency = 10;
const retries = 3;

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
const includedPacks = new Set([
  "prototype-kit", "nature-kit", "car-kit", "city-kit-commercial",
  "city-kit-suburban", "city-kit-roads", "food-kit", "furniture-kit",
  "cube-pets", "mini-characters", "blocky-characters"
]);
const models = manifest.packs
  .filter(pack => includedPacks.has(pack.id))
  .flatMap(pack => pack.models
    .filter(model => !/(weapon|sword|shield|knife|gun|rifle|pistol|bullet|ammo|bow|arrow|spear|axe)/i.test(model.id))
    .map(model => ({ ...model, pack: pack.id, packName: pack.name, license: pack.license })));
const totalBytes = models.reduce((sum, model) => sum + model.size, 0);

await mkdir(assetRoot, { recursive: true });
await writeFile(licensePath, await readFile(licensePath, "utf8"));

let cursor = 0;
let downloaded = 0;
let skipped = 0;
let completed = 0;
const started = Date.now();

async function ensureModel(model) {
  const destination = join(assetRoot, model.file);
  await mkdir(dirname(destination), { recursive: true });
  try {
    const existing = await stat(destination);
    if (existing.size >= 12) {
      const handle = await (await import("node:fs/promises")).open(destination, "r");
      const header = Buffer.alloc(12);
      try {
        const { bytesRead } = await handle.read(header, 0, 12, 0);
        if (bytesRead === 12 && header.toString("ascii", 0, 4) === "glTF" &&
            header.readUInt32LE(4) === 2 && header.readUInt32LE(8) === existing.size) {
          skipped++;
          completed++;
          return;
        }
      } finally {
        await handle.close();
      }
    }
  } catch {}

  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(sourceBase + model.file, {
        signal: AbortSignal.timeout(90000),
        headers: { "user-agent": "SchoolPrincipalSimulator-AssetBuilder/1.0" }
      });
      if (!response.ok) throw new Error("HTTP " + response.status + " for " + model.file);
      const bytes = Buffer.from(await response.arrayBuffer());
      // The upstream catalog's byte counts can be a few bytes out of date.
      // Validate the GLB header and its own declared length instead of trusting
      // the catalog size as an exact checksum.
      if (bytes.length < 12 ||
          bytes.toString("ascii", 0, 4) !== "glTF" ||
          bytes.readUInt32LE(4) !== 2 ||
          bytes.readUInt32LE(8) !== bytes.length) {
        throw new Error("Invalid or truncated GLB file: " + model.file +
          " (received " + bytes.length + " bytes)");
      }
      if (bytes.length !== model.size) {
        console.warn("[Kenney assets] Catalog size differs for " + model.file +
          ": catalog " + model.size + ", actual " + bytes.length + " bytes; GLB header is valid.");
      }
      await writeFile(destination, bytes);
      downloaded += bytes.length;
      completed++;
      return;
    } catch (error) {
      lastError = error;
      if (attempt < retries) await new Promise(resolve => setTimeout(resolve, attempt * 1200));
    }
  }
  throw lastError;
}

async function worker() {
  while (true) {
    const index = cursor++;
    if (index >= models.length) return;
    await ensureModel(models[index]);
    if (completed % 100 === 0 || completed === models.length) {
      const percent = (completed / models.length * 100).toFixed(1);
      console.log("[Kenney assets] " + completed + "/" + models.length + " (" + percent + "%)");
    }
  }
}

console.log("[Kenney assets] " + models.length + " CC0 GLB models; " + (totalBytes / 1048576).toFixed(1) + " MiB source data.");
console.log("[Kenney assets] Pinned source: " + sourceCommit);
await Promise.all(Array.from({ length: concurrency }, () => worker()));
console.log("[Kenney assets] Complete. Downloaded " + (downloaded / 1048576).toFixed(1) + " MiB; reused " + skipped + " existing files in " + ((Date.now() - started) / 1000).toFixed(1) + "s.");
