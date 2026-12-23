import { decode, encode } from "fast-png";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { assertClip, assertSize, crop, emptyRaster, MAX_FRAMES, paste } from "./raster";
import { MAX_STEPS, toSteps, uniformDurations } from "./timeline";
import type { Cel, Clip, Raster, Step } from "./types";

export interface Picked { path: string; bytes: Uint8Array }
/** What an import gives: `steps` is missing when the file has no arrangement of its own. */
export interface Opened { clip: Clip; steps?: Step[]; notice?: string }
export type Progress = (done: number, total: number) => void;

const budget = 512 * 1024 * 1024;
export const PROJECT = "beatcel.project/1";
const order = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });
const extension = (path: string) => path.slice(path.lastIndexOf(".") + 1).toLowerCase();
const base = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const safe = (path: string) => !path.startsWith("/") && !/[\\:]/.test(path) && !path.split("/").includes("..");
const pause = () => new Promise<void>(resolve => setTimeout(resolve));

export const pngBytes = ({ width, height, data }: Raster) =>
  encode({ width, height, channels: 4, depth: 8, data: new Uint8Array(data.buffer, data.byteOffset, data.length) });

async function readPng(bytes: Uint8Array): Promise<Raster> {
  // 8-bit PNGs are read exactly; the browser converts the rest (indexed, 16-bit, with a colour profile).
  const image = decode(bytes, { checkCrc: true });
  assertSize(image.width, image.height);
  if (image.depth === 8 && !image.palette && !image.transparency && !image.iccEmbeddedProfile) {
    const { width, height, channels, data } = image, out = emptyRaster(width, height);
    for (let i = 0, j = 0; i < out.data.length; i += 4, j += channels) {
      const colour = channels >= 3;
      out.data[i] = data[j];
      out.data[i + 1] = data[colour ? j + 1 : j];
      out.data[i + 2] = data[colour ? j + 2 : j];
      out.data[i + 3] = channels === 4 ? data[j + 3] : channels === 2 ? data[j + 1] : 255;
    }
    return out;
  }
  if (image.depth === 8 && image.palette) {
    const { width, height, palette, data } = image, out = emptyRaster(width, height);
    for (let i = 0; i < width * height; i++) {
      const [r, g, b, a = 255] = palette[data[i]];
      out.data.set([r, g, b, a], i * 4);
    }
    return out;
  }
  const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/png" }));
  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
  context.drawImage(bitmap, 0, 0);
  const { width, height, data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  bitmap.close();
  return { width, height, data: new Uint8ClampedArray(data) };
}

function unpack(bytes: Uint8Array): Picked[] {
  let size = 0, count = 0;
  try {
    const files = unzipSync(bytes, { filter(entry) {
      if (!safe(entry.name)) throw new Error("压缩包里有无效路径。");
      if (!/\.(png|json)$/i.test(entry.name)) return false;
      size += entry.originalSize;
      if (size > budget || ++count > MAX_FRAMES * 2 + 16) throw new Error("压缩包里的文件太多或太大。");
      return true;
    } });
    return Object.entries(files).map(([path, data]) => ({ path, bytes: data }));
  } catch (error) {
    throw new Error(`无法读取 ZIP：${error instanceof Error ? error.message : "文件损坏。"}`, { cause: error });
  }
}

function json(file: Picked) {
  try { return JSON.parse(strFromU8(file.bytes)) as Record<string, unknown>; }
  catch (error) { throw new Error(`${base(file.path)} 不是有效的 JSON。`, { cause: error }); }
}

function checked(clip: Omit<Clip, "width" | "height">): Clip {
  const { width, height } = clip.cels[0].raster;
  assertClip(width, height, clip.cels.length);
  const odd = clip.cels.findIndex(({ raster }) => raster.width !== width || raster.height !== height);
  if (odd >= 0) {
    const { raster } = clip.cels[odd];
    throw new Error(`第 ${odd + 1} 帧是 ${raster.width}×${raster.height}，其他帧是 ${width}×${height}。所有帧必须一样大。`);
  }
  return { ...clip, width, height };
}

const original = (raster: Raster, origin: number): Cel => ({ raster, origin, edited: false });

async function readAll(files: Picked[], progress: Progress) {
  const out: Raster[] = [];
  for (const file of files) {
    try { out.push(await readPng(file.bytes)); }
    catch (error) { throw new Error(`${base(file.path)} 无法读取：${error instanceof Error ? error.message : "文件损坏。"}`, { cause: error }); }
    assertClip(out[0].width, out[0].height, files.length);
    progress(out.length, files.length);
    if (out.length % 12 === 0) await pause();
  }
  return out;
}

async function openAnimated(file: Picked, kind: "webp" | "gif", progress: Progress): Promise<Opened> {
  const reader = kind === "webp" ? await (await import("../codec/webp")).openWebp(file.bytes)
    : { ...(await import("../codec/gif")).openGif(file.bytes), close() {} };
  try {
    assertClip(reader.width, reader.height, reader.count);
    const cels: Cel[] = [], durations: number[] = [];
    for (let i = 0; i < reader.count; i++) {
      const frame = reader.next();
      cels.push(original({ width: frame.width, height: frame.height, data: frame.data as Raster["data"] }, i));
      durations.push(frame.durationMs);
      progress(i + 1, reader.count);
      if (i % 12 === 11) await pause();
    }
    return { clip: checked({ name: base(file.path).replace(/\.\w+$/, ""), loop: reader.loop, durations, cels }) };
  } finally { reader.close(); }
}

/** `animation.json` of Rift Frame, Null Matte or this tool: frames as files, or as places in an atlas. */
async function openManifest(files: Picked[], manifest: Picked, progress: Progress): Promise<Opened> {
  const data = json(manifest), rows = data.frames, folder = manifest.path.slice(0, -base(manifest.path).length);
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_STEPS) throw new Error("animation.json 里没有可用的帧。");
  const find = (path: unknown) => {
    const file = typeof path === "string" ? files.find(row => row.path === folder + path || row.path === path) ??
      files.find(row => base(row.path) === base(path)) : undefined;
    if (!file) throw new Error(`缺少 animation.json 提到的文件：${String(path)}。请连同图片一起选择，或导入整个文件夹、ZIP。`);
    return file;
  };
  const times = rows.map((row: { duration_ms?: unknown }) => {
    if (!Number.isInteger(row?.duration_ms) || (row.duration_ms as number) < 1 || (row.duration_ms as number) > 60_000)
      throw new Error("animation.json 里有帧缺少有效的停留时间。");
    return row.duration_ms as number;
  });
  const usesFiles = rows.every((row: { path?: unknown }) => typeof row.path === "string" &&
    files.some(file => file.path === folder + row.path || file.path === row.path));
  let pictures: Raster[], keys: string[];
  if (usesFiles) {
    keys = rows.map((row: { path: string }) => row.path);
    pictures = await readAll(keys.map(find), progress);
  } else {
    const atlas = await readPng(find(data.atlas).bytes);
    keys = rows.map((row: { region?: unknown }) => {
      if (!Array.isArray(row.region) || row.region.length !== 4 || !row.region.every(Number.isInteger)) throw new Error("animation.json 里有帧缺少图集位置。");
      return row.region.join();
    });
    pictures = keys.map(key => { const [x, y, w, h] = key.split(",").map(Number); return crop(atlas, x, y, w, h); });
  }
  return { clip: checked({ name: String(data.name ?? "动画"), loop: data.loop !== false, durations: times, cels: pictures.map(original) }) };
}

async function openProject(files: Picked[], file: Picked, progress: Progress): Promise<Opened> {
  const data = json(file) as { name?: unknown; loop?: unknown; durations?: unknown; cels?: unknown; steps?: unknown; source?: unknown };
  const cels = data.cels as { path: string; origin: number; edited: boolean }[], steps = data.steps as { cel: number; ms: number }[];
  const bad = () => new Error("工程文件内容不完整或已损坏。");
  if (!Array.isArray(data.durations) || !data.durations.length || !Array.isArray(cels) || !Array.isArray(steps) || !steps.length || steps.length > MAX_STEPS) throw bad();
  const count = data.durations.length;
  if (!data.durations.every(ms => Number.isInteger(ms) && ms > 0) || cels.length < count) throw bad();
  cels.forEach((cel, i) => { if (!Number.isInteger(cel?.origin) || cel.origin < 0 || cel.origin >= count || (i < count && cel.origin !== i)) throw bad(); });
  if (!steps.every(step => Number.isInteger(step?.cel) && step.cel >= 0 && step.cel < cels.length && Number.isInteger(step.ms) && step.ms > 0)) throw bad();
  const pictures = await readAll(cels.map(cel => { const found = files.find(row => row.path === cel.path); if (!found) throw bad(); return found; }), progress);
  return { clip: checked({ name: String(data.name ?? "动画"), loop: data.loop !== false, durations: data.durations as number[],
    ...(data.source && typeof data.source === "object" ? { source: data.source } : {}),
    cels: pictures.map((raster, i) => ({ raster, origin: cels[i].origin, edited: i >= count })) }), steps: toSteps(steps.map(({ cel, ms }) => ({ cel, ms }))) };
}

/** Open whatever was chosen: a project, a ZIP or folder of frames, an atlas with its manifest, an animated WebP or GIF. */
export async function openFiles(picked: Picked[], fps: number, progress: Progress = () => {}): Promise<Opened> {
  if (picked.reduce((sum, file) => sum + file.bytes.length, 0) > budget) throw new Error("一次最多导入 512 MiB。");
  const packed = picked.filter(file => ["zip", "beatcel"].includes(extension(file.path)));
  if (packed.length && picked.length > 1) throw new Error("ZIP 或工程文件请单独导入。");
  const files = packed.length ? unpack(packed[0].bytes) : picked;
  const project = files.find(file => base(file.path) === "beatcel.json");
  if (project) return openProject(files, project, progress);
  const manifests = files.filter(file => base(file.path) === "animation.json" || (files.length <= 3 && extension(file.path) === "json"));
  if (manifests.length > 1) throw new Error(`里面有 ${manifests.length} 个动画。请只选一个动画、一个尺寸的文件夹。`);
  if (manifests.length) return openManifest(files, manifests[0], progress);
  const moving = files.filter(file => ["webp", "gif"].includes(extension(file.path)));
  if (moving.length) {
    if (files.length > 1) throw new Error("动画 WebP 或 GIF 请单独导入，一次一个。");
    return openAnimated(moving[0], extension(moving[0].path) as "webp" | "gif", progress);
  }
  const frames = files.filter(file => extension(file.path) === "png").sort((a, b) => order.compare(a.path, b.path));
  if (!frames.length) throw new Error("没有找到可用的素材。支持 PNG 序列、ZIP、动画 WebP、GIF、图集加 animation.json。");
  if (frames.length > MAX_FRAMES) throw new Error(`最多 ${MAX_FRAMES} 帧。`);
  const pictures = await readAll(frames, progress);
  const name = packed.length ? base(packed[0].path).replace(/\.\w+$/, "") : frames[0].path.includes("/") ? frames[0].path.split("/").at(-2)! : `${frames.length} 帧`;
  return { clip: checked({ name, loop: true, durations: uniformDurations(frames.length, fps), cels: pictures.map(original) }),
    notice: `按 ${fps} FPS 读入。原片帧率不同时，请改帧率后重新导入。` };
}

// ---------------------------------------------------------------- export

const stamp = { mtime: new Date("2026-01-01T00:00:00Z") };
const zip = (files: Record<string, Uint8Array>) =>
  zipSync(Object.fromEntries(Object.entries(files).map(([path, data]) => [path, [data, { ...stamp, level: path.endsWith(".png") ? 0 : 9 }]])));

/** The same atlas as Rift Frame: up to eight columns, two pixels apart, one place per different picture. */
export function atlasOf(clip: Clip, steps: Step[]) {
  const used = [...new Set(steps.map(step => step.cel))], columns = Math.min(8, used.length);
  const w = clip.width + 2, h = clip.height + 2;
  const atlas = emptyRaster(columns * w, Math.ceil(used.length / columns) * h);
  const places = new Map(used.map((cel, i) => {
    const x = i % columns * w + 1, y = Math.floor(i / columns) * h + 1;
    paste(atlas, clip.cels[cel].raster, x, y);
    return [cel, [x, y, clip.width, clip.height]];
  }));
  return { atlas, places };
}

const manifestOf = (clip: Clip, steps: Step[], extra: (step: Step, i: number) => object, top = {}) => strToU8(JSON.stringify({
  version: 1, name: clip.name, size: [clip.width, clip.height], loop: clip.loop, ...top,
  frames: steps.map((step, i) => ({ ...extra(step, i), duration_ms: step.ms, source_index: clip.cels[step.cel].origin })),
}, null, 2) + "\n");

export function sequenceZip(clip: Clip, steps: Step[]) {
  const pictures = new Map<number, Uint8Array>(), files: Record<string, Uint8Array> = {};
  const name = (i: number) => `frames/${String(i).padStart(5, "0")}.png`;
  steps.forEach((step, i) => {
    if (!pictures.has(step.cel)) pictures.set(step.cel, pngBytes(clip.cels[step.cel].raster));
    files[name(i)] = pictures.get(step.cel)!;
  });
  return zip({ ...files, "animation.json": manifestOf(clip, steps, (_, i) => ({ path: name(i) })) });
}

export function atlasZip(clip: Clip, steps: Step[]) {
  const { atlas, places } = atlasOf(clip, steps);
  return zip({ "atlas.png": pngBytes(atlas), "animation.json": manifestOf(clip, steps, step => ({ region: places.get(step.cel) }), { atlas: "atlas.png" }) });
}

export function projectZip(clip: Clip, steps: Step[]) {
  const count = clip.durations.length;
  // Repairs nobody uses any more stay in the undo history only.
  const kept = clip.cels.map((_, i) => i).filter(i => i < count || steps.some(step => step.cel === i));
  const place = new Map(kept.map((cel, i) => [cel, i])), files: Record<string, Uint8Array> = {};
  const cels = kept.map((cel, i) => {
    const path = `cels/${String(i).padStart(5, "0")}.png`;
    files[path] = pngBytes(clip.cels[cel].raster);
    return { path, origin: clip.cels[cel].origin, edited: clip.cels[cel].edited };
  });
  return zip({ ...files, "beatcel.json": strToU8(JSON.stringify({ schema: PROJECT, name: clip.name, loop: clip.loop,
    durations: clip.durations, ...(clip.source && { source: clip.source }), cels, steps: steps.map(step => ({ cel: place.get(step.cel), ms: step.ms })) }, null, 2) + "\n") });
}

export async function webpBytes(clip: Clip, steps: Step[]) {
  const encoder = await (await import("../codec/webp")).createWebpEncoder(clip.width, clip.height, clip.loop);
  try {
    for (const [i, step] of steps.entries()) {
      encoder.push(clip.cels[step.cel].raster, step.ms);
      if (i % 12 === 11) await pause();
    }
    return new Uint8Array(await encoder.finish().arrayBuffer());
  } finally { encoder.close(); }
}

export async function gifBytes(clip: Clip, steps: Step[]) {
  return (await import("../codec/gif-write")).writeGif(steps.map(step => ({ raster: clip.cels[step.cel].raster, ms: step.ms })), clip.loop);
}
