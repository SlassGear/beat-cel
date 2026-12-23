import type { Raster } from "./types";

export const MAX_PIXELS = 16_777_216;
export const MAX_FRAMES = 600;
/** Every frame stays decoded while editing, so the whole clip has to fit. */
export const MAX_CLIP_BYTES = 768 * 1024 * 1024;

export function assertSize(width: number, height: number) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      width > 8192 || height > 8192 || width * height > MAX_PIXELS) {
    throw new Error("画布尺寸无效，或超出单边 8192 像素、总共 1600 万像素的范围。");
  }
}

export function assertClip(width: number, height: number, frames: number) {
  assertSize(width, height);
  if (frames < 1 || frames > MAX_FRAMES) throw new Error(`帧数应在 1–${MAX_FRAMES} 之间。`);
  if (width * height * 4 * frames > MAX_CLIP_BYTES) throw new Error("素材展开后太大。请缩小画布，或分段处理。");
}

export const emptyRaster = (width: number, height: number): Raster =>
  ({ width, height, data: new Uint8ClampedArray(width * height * 4) });

export function crop(input: Raster, x: number, y: number, width: number, height: number): Raster {
  if (x < 0 || y < 0 || x + width > input.width || y + height > input.height) throw new Error("图集里的帧位置超出了图片。");
  const out = emptyRaster(width, height);
  for (let row = 0; row < height; row++) {
    const from = ((y + row) * input.width + x) * 4;
    out.data.set(input.data.subarray(from, from + width * 4), row * width * 4);
  }
  return out;
}

export function paste(target: Raster, input: Raster, x: number, y: number) {
  for (let row = 0; row < input.height; row++) {
    const from = row * input.width * 4;
    target.data.set(input.data.subarray(from, from + input.width * 4), ((y + row) * target.width + x) * 4);
  }
}
