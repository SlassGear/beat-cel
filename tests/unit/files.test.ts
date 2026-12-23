import { strToU8, unzipSync, zipSync } from "fflate";
import { describe, expect, test } from "vitest";
import { openGif } from "../../src/codec/gif";
import { palette, writeGif } from "../../src/codec/gif-write";
import { atlasZip, openFiles, pngBytes, projectZip, sequenceZip } from "../../src/engine/files";
import { emptyRaster } from "../../src/engine/raster";
import { toSteps } from "../../src/engine/timeline";
import type { Clip, Raster } from "../../src/engine/types";

function picture(value: number, width = 6, height = 5): Raster {
  const raster = emptyRaster(width, height);
  for (let i = 0; i < width; i++) raster.data.set([value, i * 20, 7, 255], (width + i) * 4);
  return raster;
}
const clip: Clip = { name: "idle", width: 6, height: 5, loop: true, durations: [42, 41, 42],
  cels: [0, 1, 2, 1].map((origin, i) => ({ raster: picture(i * 60), origin, edited: i > 2 })) };
const steps = toSteps([{ cel: 0, ms: 167 }, { cel: 3, ms: 83 }, { cel: 0, ms: 83 }]);
const file = (path: string, bytes: Uint8Array) => ({ path, bytes });
const shown = (opened: Awaited<ReturnType<typeof openFiles>>) => opened.clip.cels.map(cel => cel.raster.data[clip.width * 4]);

describe("import and export", () => {
  test("a sequence keeps order, times and pixels", async () => {
    const bytes = sequenceZip(clip, steps), opened = await openFiles([file("a.zip", bytes)], 24);
    expect(opened.clip.durations).toEqual([167, 83, 83]);
    expect(shown(opened)).toEqual([0, 180, 0]);
    expect(opened.clip.cels[1].raster.data).toEqual(clip.cels[3].raster.data);
    // The same content as a chosen folder, with other files around it.
    const loose = Object.entries(unzipSync(bytes)).map(([path, data]) => file("walk/" + path, data));
    expect(shown(await openFiles([...loose, file("walk/readme.txt", strToU8("x"))], 24))).toEqual([0, 180, 0]);
  });
  test("an atlas stores a repeated picture once", async () => {
    const files = unzipSync(atlasZip(clip, steps));
    const info = JSON.parse(new TextDecoder().decode(files["animation.json"]));
    expect(info.frames.map((row: { region: number[] }) => row.region)).toEqual([[1, 1, 6, 5], [9, 1, 6, 5], [1, 1, 6, 5]]);
    const opened = await openFiles([file("animation.json", files["animation.json"]), file("atlas.png", files["atlas.png"])], 24);
    expect(shown(opened)).toEqual([0, 180, 0]);
  });
  test("a project comes back with originals, repairs and steps, without unused repairs", async () => {
    const opened = await openFiles([file("a.beatcel", projectZip(clip, steps))], 24);
    expect(opened.steps?.map(({ cel, ms }) => [cel, ms])).toEqual([[0, 167], [3, 83], [0, 83]]);
    expect(opened.clip.cels.map(cel => [cel.origin, cel.edited])).toEqual([[0, false], [1, false], [2, false], [1, true]]);
    expect(opened.clip.durations).toEqual(clip.durations);
    expect((await openFiles([file("a.beatcel", projectZip(clip, toSteps([{ cel: 2, ms: 50 }])))], 24)).clip.cels).toHaveLength(3);
  });
  test("loose frames sort by number and take the frame rate", async () => {
    const opened = await openFiles([2, 10, 1].map(n => file(`f${n}.png`, pngBytes(picture(n)))), 24);
    expect(shown(opened)).toEqual([1, 2, 10]);
    expect(opened.clip.durations).toEqual([42, 41, 42]);
  });
  test("problems are named", async () => {
    const png = pngBytes(picture(1));
    const zip = (files: Record<string, Uint8Array>) => file("x.zip", zipSync(files));
    const manifest = (value: object) => strToU8(JSON.stringify(value));
    for (const [files, message] of [
      [[file("a.png", png), file("b.png", pngBytes(picture(1, 7)))], "所有帧必须一样大"],
      [[file("a.txt", png)], "没有找到可用的素材"],
      [[file("a.png", strToU8("no"))], "无法读取"],
      [[zip({ "../a.png": png })], "无效路径"],
      [[zip({ "a/animation.json": manifest({}), "b/animation.json": manifest({}) })], "2 个动画"],
      [[zip({ "animation.json": manifest({ frames: [{ path: "gone.png", duration_ms: 5 }] }) })], "缺少 animation.json"],
      [[zip({ "beatcel.json": manifest({ durations: [42], cels: [], steps: [] }) })], "不完整"],
    ] as const) await expect(openFiles([...files], 24), message).rejects.toThrow(message);
  });
});

describe("GIF", () => {
  test("keeps colours, transparency and the total time", () => {
    const { bytes, reduced } = writeGif(steps.map(step => ({ raster: clip.cels[step.cel].raster, ms: step.ms })), true);
    const gif = openGif(bytes);
    expect([gif.count, gif.loop, reduced]).toEqual([3, true, false]);
    const frames = [gif.next(), gif.next(), gif.next()];
    expect(frames.map(frame => frame.durationMs)).toEqual([170, 80, 80]);
    expect(frames[1].data).toEqual(clip.cels[3].raster.data);
  });
  test("too many colours are reduced to 255", () => {
    const raster = emptyRaster(40, 40);
    for (let i = 0; i < 1600; i++) raster.data.set([i % 256, i >> 3, i * 7 % 256, 255], i * 4);
    const { colors, index, reduced } = palette([raster]);
    expect([colors.length, reduced]).toEqual([255, true]);
    expect(Math.min(...index.values())).toBe(1);
    expect(openGif(writeGif([{ raster, ms: 100 }], false).bytes).count).toBe(1);
  });
});
