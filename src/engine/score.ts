import type { Raster } from "./types";

// How different two frames look. Rift Frame has the same function (src/rift_frame/studio/cadence.py); both read
// tests/fixtures/cadence-cases.json, so a number means the same in either tool. Integers only.

export function visiblePixels(raster: Raster) {
  let count = 0;
  for (let i = 3; i < raster.data.length; i += 4) if (raster.data[i]) count++;
  return count;
}

/** Average number of visible pixels per frame: scores are relative to the size of the figure. */
export const figureArea = (rasters: Raster[]) =>
  Math.max(1, Math.floor(rasters.reduce((sum, raster) => sum + visiblePixels(raster), 0) / rasters.length));

function isqrt(value: number) {
  let root = Math.floor(Math.sqrt(value));
  while (root * root > value) root--;
  while ((root + 1) ** 2 <= value) root++;
  return root;
}

/** Root mean square over the figure, in hundredths of a colour step. */
export function difference(a: Raster, b: Raster, area: number) {
  if (a.width !== b.width || a.height !== b.height) throw new Error("两帧的画布大小不同。");
  if (a === b) return 0;
  let sum = 0;
  const x = a.data, y = b.data;
  for (let i = 0; i < x.length; i += 4) {
    const p = x[i + 3], q = y[i + 3];
    if (!p && !q) continue;
    for (let c = 0; c < 3; c++) {
      const d = Math.floor((x[i + c] * p + 127) / 255) - Math.floor((y[i + c] * q + 127) / 255);
      sum += d * d;
    }
    sum += (p - q) ** 2;
  }
  // BigInt only for the product, which can pass 2**53 on large canvases.
  return isqrt(Number(BigInt(sum) * 10000n / BigInt(area)));
}
