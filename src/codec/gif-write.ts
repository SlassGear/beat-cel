import { GifWriter } from "omggif";
import type { Raster } from "../engine/types";

const key = (data: Uint8ClampedArray, i: number) => data[i] << 16 | data[i + 1] << 8 | data[i + 2];

/** At most `limit` colours: exact when they fit, else the clip's colours split by median cut. */
export function palette(rasters: Raster[], limit = 255) {
  const counts = new Map<number, number>();
  for (const { data } of rasters) for (let i = 0; i < data.length; i += 4)
    if (data[i + 3] >= 128) counts.set(key(data, i), (counts.get(key(data, i)) ?? 0) + 1);
  const channel = (color: number, c: number) => color >> (16 - 8 * c) & 255;
  let groups = [[...counts.keys()]];
  if (counts.size > limit) {
    const spread = (group: number[]) => [0, 1, 2].map(c => {
      let low = 255, high = 0;
      for (const color of group) { const v = channel(color, c); if (v < low) low = v; if (v > high) high = v; }
      return high - low;
    });
    const rows = groups.map(group => ({ group, spread: spread(group) }));
    while (rows.length < limit) {
      rows.sort((a, b) => Math.max(...b.spread) - Math.max(...a.spread));
      const { group, spread: size } = rows.shift()!;
      const c = size.indexOf(Math.max(...size));
      group.sort((a, b) => channel(a, c) - channel(b, c));
      const middle = group.length >> 1;
      for (const half of [group.slice(0, middle), group.slice(middle)]) rows.push({ group: half, spread: spread(half) });
    }
    groups = rows.map(row => row.group);
  } else groups = [...counts.keys()].map(color => [color]);
  const index = new Map<number, number>();
  const colors = groups.map((group, i) => {
    let weight = 0;
    const sum = [0, 0, 0];
    for (const color of group) {
      const n = counts.get(color)!;
      weight += n;
      for (let c = 0; c < 3; c++) sum[c] += channel(color, c) * n;
      index.set(color, i + 1);
    }
    return Math.round(sum[0] / weight) << 16 | Math.round(sum[1] / weight) << 8 | Math.round(sum[2] / weight);
  });
  return { colors, index, reduced: counts.size > limit };
}

/** GIF stores hundredths of a second and has no partial transparency; browsers play anything under 20 ms slowly. */
export function writeGif(frames: { raster: Raster; ms: number }[], loop: boolean) {
  const { width, height } = frames[0].raster;
  const { colors, index, reduced } = palette([...new Set(frames.map(frame => frame.raster))]);
  const table = [0, ...colors];
  while (table.length < 2 || table.length & table.length - 1) table.push(0);
  const buffer = new Uint8Array(frames.length * (Math.ceil(width * height * 1.6) + 1024) + 2048);
  const writer = new GifWriter(buffer, width, height, { palette: table, ...(loop ? { loop: 0 } : {}) });
  let exact = 0, written = 0;
  for (const { raster: { data }, ms } of frames) {
    const pixels = new Uint8Array(width * height);
    for (let i = 0; i < pixels.length; i++) pixels[i] = data[i * 4 + 3] >= 128 ? index.get(key(data, i * 4))! : 0;
    exact += ms / 10;
    const delay = Math.max(2, Math.round(exact) - written);
    written += delay;
    writer.addFrame(0, 0, width, height, pixels as unknown as number[], { delay, transparent: 0, disposal: 2 });
  }
  return { bytes: buffer.slice(0, writer.end()), reduced };
}
