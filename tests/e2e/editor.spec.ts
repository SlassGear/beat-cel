import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { decode, encode } from "fast-png";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const COLOURS = [[200, 40, 40], [40, 200, 40], [40, 40, 200], [200, 200, 40], [40, 200, 200], [200, 40, 200]];
/** Six frames of 16×16: a 8×8 block that changes colour and moves one pixel each time. */
const frames = COLOURS.map((colour, i) => {
  const data = new Uint8Array(16 * 16 * 4);
  for (let y = 4; y < 12; y++) for (let x = i; x < i + 8; x++) data.set([...colour, 255], (y * 16 + x) * 4);
  return encode({ width: 16, height: 16, channels: 4, depth: 8, data });
});
const files = frames.map((buffer, i) => ({ name: `f${i + 1}.png`, mimeType: "image/png", buffer: Buffer.from(buffer) }));
const results = (page: Page) => page.getByRole("listbox", { name: "结果" }).getByRole("option");

async function open(page: Page) {
  await page.goto("./");
  await page.getByTestId("files").setInputFiles(files);
  await expect(results(page)).toHaveCount(6);
}
async function exported(page: Page, item: RegExp) {
  await page.getByRole("button", { name: "导出" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: item }).click()]);
  return { name: file.suggestedFilename(), bytes: new Uint8Array(await readFile(await file.path())) };
}
interface Manifest { frames: { source_index: number; duration_ms: number; path?: string; region?: number[] }[]; loop: boolean }
const manifest = (bytes: Uint8Array) => JSON.parse(strFromU8(unzipSync(bytes)["animation.json"])) as Manifest;

test.beforeEach(({ page }) => { page.on("pageerror", error => { throw error; }); });

test("lay out by frame rate, edit the steps, undo, and export each format", async ({ page }) => {
  await open(page);
  await page.getByLabel("倍速", { exact: true }).fill("0.5");
  await page.getByRole("button", { name: "铺帧" }).click();
  await expect(results(page)).toHaveCount(3);
  await expect(page.getByTestId("rhythm")).toHaveText("A→B→C");
  await expect(page.getByTestId("result-info")).toContainText("0.50 秒");

  await results(page).nth(1).click();
  await expect(page.getByTestId("picked")).toHaveText("第 2 步 · 原帧 3");
  await page.keyboard.press("d");
  await expect(results(page)).toHaveCount(4);
  await page.keyboard.press("Delete");
  await expect(results(page)).toHaveCount(3);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(results(page)).toHaveCount(3);
  await page.keyboard.press("Control+Shift+z");
  await expect(results(page)).toHaveCount(4);
  await page.keyboard.press("Control+z");

  await results(page).nth(0).click();
  await page.getByLabel("停留毫秒").fill("250");
  await page.getByLabel("停留毫秒").press("Enter");
  // Put frame 6 back after the first step.
  await page.getByRole("listbox", { name: "原帧" }).getByRole("option").nth(5).click();
  await results(page).nth(0).click();
  await page.getByRole("listbox", { name: "原帧" }).getByRole("option").nth(5).focus();
  await expect(results(page)).toHaveCount(3);

  const sequence = await exported(page, /PNG 序列/);
  expect(manifest(sequence.bytes).frames.map(row => [row.source_index, row.duration_ms])).toEqual([[0, 250], [2, 166], [4, 167]]);
  expect(decode(unzipSync(sequence.bytes)["frames/00001.png"]).data).toEqual(decode(frames[2]).data);
  const webp = await exported(page, /动画 WebP/), gif = await exported(page, /^GIF/), atlas = await exported(page, /图集/);
  expect([sequence.name, webp.name, gif.name].map(name => name.replace(/^.*?\./, "."))).toEqual([".frames.zip", ".webp", ".gif"]);
  expect(manifest(atlas.bytes).frames.every(row => row.region)).toBe(true);
  // Each one opens again with the same steps.
  for (const [name, bytes, times] of [["a.webp", webp.bytes, [250, 166, 167]], ["a.gif", gif.bytes, [250, 170, 160]], ["a.zip", atlas.bytes, [250, 166, 167]]] as const) {
    await page.getByTestId("files").setInputFiles({ name, mimeType: "application/octet-stream", buffer: Buffer.from(bytes) });
    await expect(page.getByTestId("source-info")).toContainText("/3");
    for (const [i, ms] of times.entries()) await expect(results(page).nth(i)).toHaveAccessibleName(new RegExp(`，${ms} 毫秒`));
  }
});

test("drag to reorder, resize and bring an original frame back", async ({ page }) => {
  await open(page);
  const centre = async (nth: number, list = "结果") => {
    const box = (await page.getByRole("listbox", { name: list }).getByRole("option").nth(nth).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width };
  };
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, to.y, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 4 });
    await page.mouse.up();
  };
  const first = await centre(0), third = await centre(2);
  await drag(first, { x: third.x + third.width / 4, y: third.y });
  await expect(results(page).nth(2)).toHaveAccessibleName(/原帧 1，/);
  await expect(results(page).nth(0)).toHaveAccessibleName(/原帧 2，/);

  await drag(await centre(5, "原帧"), { x: first.x - first.width / 4, y: first.y });
  await expect(results(page)).toHaveCount(7);
  await expect(results(page).nth(0)).toHaveAccessibleName(/原帧 6，83 毫秒/);

  const edge = (await page.getByTestId("resize-0").boundingBox())!;
  await drag({ x: edge.x + 4, y: edge.y + 40 }, { x: edge.x + 104, y: edge.y + 40 });
  const ms = Number(/，(\d+) 毫秒/.exec((await results(page).nth(0).getAttribute("aria-label"))!)![1]);
  expect(ms).toBeGreaterThan(90);
  await page.getByRole("button", { name: "撤销" }).click();
  await expect(results(page).nth(0)).toHaveAccessibleName(/83 毫秒/);
});

test("repair pixels in a copy, then reopen the project", async ({ page }) => {
  await open(page);
  await results(page).nth(1).click();
  await page.keyboard.press("d");
  await page.getByRole("button", { name: "修像素" }).click();
  await page.getByLabel("颜色").fill("#ffffff");
  await page.getByLabel("放大倍数").selectOption("8");
  await page.getByTestId("paint-area").click({ position: { x: 4, y: 4 } });
  await page.getByRole("button", { name: "框选" }).click();
  const area = (await page.getByTestId("paint-area").boundingBox())!;
  await page.mouse.move(area.x + 8, area.y + 8 * 13);
  await page.mouse.down();
  await page.mouse.move(area.x + 60, area.y + 8 * 15, { steps: 3 });
  await page.mouse.up();
  await page.getByRole("button", { name: "框内换成上一帧" }).click();
  await page.getByRole("button", { name: "完成" }).click();
  await expect(results(page).nth(1)).toHaveAttribute("title", /已修补/);
  await expect(results(page).nth(2)).toHaveAttribute("title", /已修补/);

  const project = await exported(page, /工程文件/);
  expect(project.name).toMatch(/\.beatcel$/);
  const inside = unzipSync(project.bytes);
  expect(decode(inside["cels/00001.png"]).data).toEqual(decode(frames[1]).data);
  expect([...decode(inside["cels/00006.png"]).data.slice(0, 4)]).toEqual([255, 255, 255, 255]);
  await page.getByTestId("files").setInputFiles({ name: project.name, mimeType: "application/zip", buffer: Buffer.from(project.bytes) });
  await expect(results(page)).toHaveCount(7);
  await expect(results(page).nth(2)).toHaveAttribute("title", /已修补/);
  await expect(page.getByRole("button", { name: "撤销" })).toBeDisabled();
});

test("play, errors, and the demos", async ({ page }) => {
  await page.goto("./");
  await page.getByTestId("files").setInputFiles({ name: "bad.zip", mimeType: "application/zip", buffer: Buffer.from("no") });
  await expect(page.getByRole("alert")).toContainText("无法读取 ZIP");
  await page.getByRole("button", { name: "骑士挥斩" }).click();
  await expect(results(page)).toHaveCount(56);
  await page.getByRole("button", { name: "播放" }).click();
  await expect(page.getByTestId("result-info")).not.toContainText(/^1\//);
  // It does not loop, so it stops by itself.
  await expect(page.getByRole("button", { name: "播放" })).toBeVisible({ timeout: 8000 });
});

test("the [SG-06] badge opens the nameplate", async ({ page }) => {
  await page.goto("./");
  const badge = page.getByRole("button", { name: "关于 SG-06 Beat Cel" });
  await expect(badge.getByRole("img", { name: "Beat Cel" })).toBeVisible();
  await badge.click();
  const about = page.getByRole("dialog", { name: /SG-06 Beat Cel/ });
  await expect(about.getByRole("img", { name: /^SG-06 Beat Cel/ })).toBeVisible();
  // The machine draws itself once the nameplate has loaded.
  await expect(about.locator(".sg-mech path").first()).toBeAttached();
  await expect(about).toContainText("FSL-1.1-MIT · Offline-First");
  await expect(about.getByRole("link", { name: /SG-0/ })).toHaveCount(6);
  await page.keyboard.press("Escape");
  await expect(about).toBeHidden();
});

test("the cartridge loads while a clip is read, and pops up without a host", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/*.beatcel", async route => { await held; await route.continue(); });
  await page.goto("/");
  await page.getByRole("button", { name: "骑士行走" }).click();
  const working = page.getByTestId("working");
  await expect(working).toContainText("正在读取");
  await expect(working.locator(".sg-loading")).toBeVisible();
  release();
  await expect(page.getByTestId("result-info")).toBeVisible();
  await expect(working).toHaveCount(0);
  await page.goto("about:blank");
  await page.goto("/#host=h3studio");
  await expect(page.getByText("请从 Rift Frame 打开这个窗口。")).toBeVisible();
  await expect(page.locator(".sg-loading.is-error")).toBeVisible();
});

test("inside Rift Frame: load, edit, give back", async ({ page, baseURL }) => {
  const zip = zipSync({
    ...Object.fromEntries(frames.map((data, i) => [`cels/${i}.png`, data])),
    "beatcel.json": strToU8(JSON.stringify({ schema: "beatcel.project/1", source: { render: "r1", size: 128 }, name: "idle", loop: true, durations: [42, 41, 42, 42, 41, 42],
      cels: frames.map((_, i) => ({ path: `cels/${i}.png`, origin: i, edited: false })), steps: [{ cel: 0, ms: 83 }, { cel: 2, ms: 84 }] })),
  });
  await page.route("**/host.html", route => route.fulfill({ contentType: "text/html; charset=utf-8", body: `<iframe src="./#host=h3studio" style="width:1200px;height:680px"></iframe>
    <script>window.got=[];addEventListener("message",e=>{got.push(e.data);if(e.data.type==="hello"){const zip=Uint8Array.from(${JSON.stringify([...zip])}).buffer;
    e.source.postMessage({protocol:"h3studio.cadence/1",type:"load",job_id:"j1",label:"待机 · 正面",zip,rate:0.5},e.origin)}})</script>` }));
  await page.goto(new URL("host.html", baseURL).href);
  const tool = page.frameLocator("iframe"), steps = tool.getByRole("listbox", { name: "结果" }).getByRole("option");
  await expect(steps).toHaveCount(2);
  await expect(tool.getByText("DOCKED · SG-01 · 待机 · 正面")).toBeVisible();
  await expect(tool.getByLabel("预览速度")).toHaveValue("0.5");
  await expect(tool.getByRole("button", { name: "导入文件", exact: true })).toHaveCount(0);
  await steps.nth(1).click();
  await tool.getByRole("button", { name: "复制" }).click();
  await tool.getByRole("button", { name: "用于 Rift Frame" }).click();
  await expect(tool.getByRole("status")).toHaveText("已交回 Rift Frame。");
  const result = await page.evaluate(() => {
    const row = (window as unknown as { got: { type: string; protocol: string; job_id: string; zip: ArrayBuffer }[] }).got.at(-1)!;
    return { ...row, zip: [...new Uint8Array(row.zip)] };
  });
  expect(result).toMatchObject({ type: "result", protocol: "h3studio.cadence/1", job_id: "j1" });
  expect(JSON.parse(strFromU8(unzipSync(new Uint8Array(result.zip))["beatcel.json"]))).toMatchObject({
    source: { render: "r1", size: 128 }, steps: [{ cel: 0, ms: 83 }, { cel: 2, ms: 84 }, { cel: 2, ms: 84 }] });
});

test("播放时顶栏卡带停住，暂停后恢复", async ({ page }) => {
  // Without a GPU an endless SVG loop takes CPU time from playback.
  const loops = () => page.evaluate(() => document.getAnimations().filter((animation) => {
    const effect = animation.effect as KeyframeEffect | null;
    return effect?.getTiming().iterations === Infinity && !!effect.target?.closest(".sgvi");
  }).length);
  await page.goto("./");
  await expect.poll(loops).toBeGreaterThan(0);
  await page.getByRole("button", { name: /挥斩/ }).first().click();
  await page.getByRole("button", { name: "播放", exact: true }).click();
  await expect(page.getByRole("button", { name: "暂停", exact: true })).toBeVisible();
  await expect.poll(loops).toBe(0);
  await page.getByRole("button", { name: "暂停", exact: true }).click();
  await expect.poll(loops).toBeGreaterThan(0);
});
