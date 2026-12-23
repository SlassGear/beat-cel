// Package the built tool for Rift Frame: one ZIP plus studio-manifest.json.
// Rift Frame downloads the manifest from the website, checks protocol and SHA-256, and caches the ZIP.
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = path.join(root, "dist");
const out = path.join(root, "output", "studio");
const { version } = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));
// Fixed timestamps keep the ZIP byte-identical for the same build output.
const stamp = { mtime: new Date("2026-01-01T00:00:00Z") };

async function walk(dir, prefix = "") {
  const rows = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix + entry.name;
    if (entry.isDirectory()) rows.push(...await walk(path.join(dir, entry.name), rel + "/"));
    else if (entry.isFile()) rows.push(rel);
  }
  return rows;
}

const files = {};
for (const rel of (await walk(dist)).sort()) {
  // Demo clips stay on the website; Rift Frame loads the user's own frames.
  if (rel.startsWith("demos/")) continue;
  files[rel] = [new Uint8Array(await readFile(path.join(dist, rel))), stamp];
}
if (!files["index.html"]) throw new Error("dist/index.html is missing; run pnpm build first");

const zip = zipSync(files, { level: 9 });
const name = `cadence-web-${version}.zip`;
const manifest = {
  schema: "h3studio.cadence-tool", schema_version: 1,
  name: "beat-cel", title: "Beat Cel — 像素动画节拍台", version,
  protocol: "h3studio.cadence/1", entry: "index.html",
  zip: name, size: zip.byteLength, sha256: createHash("sha256").update(zip).digest("hex"),
};
await mkdir(out, { recursive: true });
await writeFile(path.join(out, name), zip);
await writeFile(path.join(out, "studio-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`${name} · ${(zip.byteLength / 1024).toFixed(0)} KiB · ${manifest.sha256}`);
