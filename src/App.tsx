import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CopyIcon, DownloadIcon, FolderOpenIcon, ImagesIcon, MoonIcon, PauseIcon, PencilIcon, PlayIcon, PlusIcon, Redo2Icon, SunIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AboutDialog } from "@/components/about-dialog";
import { CelView } from "@/components/cel-view";
import { Painter } from "@/components/painter";
import { RhythmPanel } from "@/components/rhythm-panel";
import { scoreText, Track, type Picked } from "@/components/track";
import { atlasZip, gifBytes, openFiles, projectZip, sequenceZip, webpBytes, type Picked as PickedFile } from "@/engine/files";
import { difference, figureArea } from "@/engine/score";
import { at, clampMs, GAME_FRAME, insert, move, remove, rhythm, sample, setMs, stretch, total, toSteps } from "@/engine/timeline";
import type { Clip, Raster, Step } from "@/engine/types";
import { connectHost, hostRequested, TOOL, type LoadMessage } from "@/lib/host";
import { download, readDrop, readFiles } from "@/lib/files";
import { cn } from "@/lib/utils";
import { UnitLoading, UnitLockup } from "slassgear-vi/sg-06";

interface History { past: Step[][]; steps: Step[]; future: Step[][] }
const backgrounds = [["checker", "棋盘"], ["dark", "深色"], ["light", "浅色"], ["green", "草地"]] as const;
const demos = [["knight-walk", "骑士行走"], ["knight-slash", "骑士挥斩"]] as const;
const docked = hostRequested();
const themeKey = "beat-cel/v1/theme";
const stepRow = (ids: Iterable<number>): Picked => ({ kind: "step", ids: new Set(ids) });
const message = (error: unknown) => error instanceof Error ? error.message : String(error);

function Transport({ raster, title, detail, zoom, background, testId }: { raster: Raster; title: string; detail: string; zoom: number; background: string; testId: string }) {
  return <figure className="flex min-h-0 min-w-0 flex-1 flex-col">
    <figcaption className="mb-1 flex justify-between gap-2 text-xs"><b>{title}</b><span className="text-muted-foreground" data-testid={testId}>{detail}</span></figcaption>
    <div className={cn("flex min-h-0 flex-1 overflow-auto rounded-md border p-2", `stage-${background}`)}>
      <CelView raster={raster} label={title} className="m-auto shrink-0" style={{ width: raster.width * zoom, height: raster.height * zoom }} /></div>
  </figure>;
}

export default function App() {
  const [clip, setClip] = useState<Clip>();
  const [history, setHistory] = useState<History>({ past: [], steps: [], future: [] });
  const [picked, setPicked] = useState<Picked>(stepRow([]));
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState<string>();
  const [notice, setNotice] = useState<{ text: string; bad?: boolean }>();
  const [importFps, setImportFps] = useState("24");
  const [fps, setFps] = useState("12");
  const [speed, setSpeed] = useState("1");
  const [keep, setKeep] = useState(true);
  const [zoom, setZoom] = useState(2);
  const [background, setBackground] = useState<string>("checker");
  const [scaleBy, setScaleBy] = useState(1);
  const [painting, setPainting] = useState(false);
  const [resizing, setResizing] = useState<Step[]>();
  const [rate, setRate] = useState(1);
  const [job, setJob] = useState<{ id: string; label: string }>();
  const [msText, setMsText] = useState<string>();
  const [dark, setDark] = useState(() => localStorage.getItem(themeKey) !== "light");
  const [width, setWidth] = useState(900);
  const [about, setAbout] = useState(false);
  const files = useRef<HTMLInputElement>(null), folder = useRef<HTMLInputElement>(null), importing = useRef(0);
  const steps = resizing ?? history.steps;
  const length = total(steps), sourceLength = useMemo(() => clip?.durations.reduce((a, b) => a + b, 0) ?? 0, [clip]);

  useEffect(() => { document.documentElement.classList.toggle("dark", dark); localStorage.setItem(themeKey, dark ? "dark" : "light"); }, [dark]);
  const observer = useRef<ResizeObserver>(undefined);
  const track = useCallback((node: HTMLDivElement | null) => {
    observer.current?.disconnect();
    if (!node) return;
    observer.current = new ResizeObserver(() => setWidth(node.clientWidth - 24));
    observer.current.observe(node);
  }, []);

  const change = useCallback((next: Step[] | ((steps: Step[]) => Step[])) => setHistory(now => {
    const steps = typeof next === "function" ? next(now.steps) : next;
    return steps === now.steps ? now : { past: [...now.past.slice(-199), now.steps], steps, future: [] };
  }), []);
  const attempt = (work: () => void) => { try { work(); } catch (error) { setNotice({ text: message(error), bad: true }); } };
  const undo = useCallback(() => { setHistory(now => now.past.length ? { past: now.past.slice(0, -1), steps: now.past[now.past.length - 1], future: [now.steps, ...now.future] } : now); }, []);
  const redo = useCallback(() => { setHistory(now => now.future.length ? { past: [...now.past, now.steps], steps: now.future[0], future: now.future.slice(1) } : now); }, []);

  const open = useCallback(async (reading: Promise<PickedFile[]>, name?: string) => {
    const turn = ++importing.current;
    setBusy("正在读取…");
    setNotice(undefined);
    try {
      const rate = Number(importFps);
      const opened = await openFiles(await reading, rate, (done, count) => { if (turn === importing.current) setBusy(`正在读取 ${done}/${count}`); });
      if (turn !== importing.current) return;
      const first = opened.steps ?? toSteps(opened.clip.durations.map((ms, cel) => ({ cel, ms: clampMs(ms) })));
      setClip(name ? { ...opened.clip, name } : opened.clip);
      setHistory({ past: [], steps: first, future: [] });
      setPicked(stepRow([first[0].id]));
      setTime(0);
      setPlaying(false);
      setPainting(false);
      setZoom(Math.max(1, Math.min(4, Math.floor(260 / opened.clip.height))));
      if (opened.notice) setNotice({ text: opened.notice });
    } catch (error) {
      if (turn === importing.current) setNotice({ text: message(error), bad: true });
    } finally { if (turn === importing.current) setBusy(undefined); }
  }, [importFps]);

  const demo = (id: string) => void open(fetch(`./demos/${id}.beatcel`).then(async answer => {
    if (!answer.ok) throw new Error("示例没有载入，请刷新后再试。");
    return [{ path: `${id}.beatcel`, bytes: new Uint8Array(await answer.arrayBuffer()) }];
  }));

  // ------------------------------------------------------------ inside Rift Frame
  const [host] = useState(() => connectHost());
  const receive = useRef<(message: LoadMessage) => void>(undefined);
  useEffect(() => {
    receive.current = message => {
      setJob({ id: message.job_id, label: message.label });
      setRate(message.rate);
      void open(Promise.resolve([{ path: "clip.beatcel", bytes: new Uint8Array(message.zip) }]));
    };
  });
  useEffect(() => {
    if (!host) return;
    const stop = host.listen(message => receive.current!(message));
    host.send({ type: "hello", tool: TOOL });
    return stop;
  }, [host]);
  const giveBack = () => {
    try {
      const zip = projectZip(clip!, history.steps);
      host!.send({ type: "result", job_id: job!.id, zip: new Uint8Array(zip).buffer, tool: TOOL });
      setHistory(now => ({ ...now, past: [], future: [] }));
      setNotice({ text: "已交回 Rift Frame。" });
    } catch (error) { setNotice({ text: message(error), bad: true }); }
  };

  // ------------------------------------------------------------ playback
  const last = useRef<number>(undefined);
  useEffect(() => {
    if (!playing || !length) return;
    let frame = requestAnimationFrame(function tick(now) {
      const passed = now - (last.current ?? now);
      last.current = now;
      setTime(before => before + passed * rate);
      frame = requestAnimationFrame(tick);
    });
    return () => { cancelAnimationFrame(frame); last.current = undefined; };
  }, [playing, length, rate]);
  const ended = playing && !clip?.loop && time >= Math.max(length, sourceLength);
  useEffect(() => { if (ended) { setPlaying(false); setTime(0); } }, [ended]);

  // ------------------------------------------------------------ scores
  const area = useMemo(() => clip ? figureArea(clip.cels.slice(0, clip.durations.length).map(cel => cel.raster)) : 1, [clip]);
  const score = useMemo(() => {
    const known = new Map<string, number>();
    return (a: number, b: number) => {
      if (!clip || a === b) return 0;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (!known.has(key)) known.set(key, difference(clip.cels[a].raster, clip.cels[b].raster, area));
      return known.get(key)!;
    };
  }, [clip, area]);
  const cels = steps.map(step => step.cel).join();
  const frameScores = useMemo(() => clip?.durations.map((_, i) => i || clip.loop ? score((i || clip.durations.length) - 1, i) : 0) ?? [], [clip, score]);
  const stepScores = useMemo(() => { const row = cels ? cels.split(",").map(Number) : []; return row.map((cel, i) => i || clip?.loop ? score(row[(i || row.length) - 1], cel) : 0); }, [cels, clip?.loop, score]);

  // ------------------------------------------------------------ selection and edits
  const ids = picked.kind === "step" ? picked.ids : undefined;
  const chosen = ids ? steps.filter(step => ids.has(step.id)) : [];
  const index = chosen.length === 1 ? steps.indexOf(chosen[0]) : -1;
  const pick = useCallback((next: Picked, start: number) => { setPicked(next); setPlaying(false); setTime(start); setMsText(undefined); }, []);
  const removeChosen = useCallback(() => {
    if (!ids?.size) return;
    if (ids.size >= history.steps.length) { setNotice({ text: "至少要留一步。", bad: true }); return; }
    const position = history.steps.findIndex(step => ids.has(step.id)), next = remove(history.steps, ids, keep);
    change(next);
    setPicked(stepRow([next[Math.min(Math.max(0, position - (keep ? 1 : 0)), next.length - 1)].id]));
  }, [ids, history.steps, keep, change]);
  const duplicate = useCallback(() => attempt(() => {
    if (!ids?.size) return;
    const rows = history.steps.filter(step => ids.has(step.id)), end = history.steps.findLastIndex(step => ids.has(step.id)) + 1;
    const next = insert(history.steps, end, rows);
    change(next);
    setPicked(stepRow(next.slice(end, end + rows.length).map(step => step.id)));
  }), [ids, history.steps, change]);
  const add = useCallback((frame: number, to: number) => attempt(() => {
    const next = insert(history.steps, to, [{ cel: frame, ms: Math.round(1000 / 12) }]);
    change(next);
    setPicked(stepRow([next[to].id]));
  }), [history.steps, change]);
  const place = useCallback((id: number, to: number) => change(now => move(now, id, to)), [change]);
  const resize = useCallback((id: number, ms: number, done: boolean) => {
    const next = setMs(history.steps, new Set([id]), ms);
    setResizing(done ? undefined : next);
    if (done && next.some((step, i) => step.ms !== history.steps[i].ms)) change(next);
  }, [history.steps, change]);
  const lay = () => attempt(() => {
    const f = Number(fps), s = Number(speed);
    if (!(f >= 1 && f <= 60) || !(s >= 0.1 && s <= 4)) throw new Error("帧率应在 1–60，倍速应在 0.1–4。");
    const next = toSteps(sample(clip!.durations, f, s));
    change(next);
    setPicked(stepRow([next[0].id]));
    setTime(0);
  });
  const repaired = (raster: Raster, everywhere: boolean) => {
    const step = chosen[0], cel = clip!.cels.length;
    setClip({ ...clip!, cels: [...clip!.cels, { raster, origin: clip!.cels[step.cel].origin, edited: true }] });
    change(now => now.map(row => row.id === step.id || everywhere && row.cel === step.cel ? { ...row, cel } : row));
    setPainting(false);
  };
  const save = async (name: string, type: string, work: () => Uint8Array | Promise<Uint8Array>, note?: () => string) => {
    setBusy("正在导出…");
    await new Promise(resolve => setTimeout(resolve));
    try { download(await work(), `${clip!.name.replace(/[^\p{L}\p{N}_-]+/gu, "-") || "animation"}${name}`, type); setNotice({ text: note?.() ?? "已导出。" }); }
    catch (error) { setNotice({ text: message(error), bad: true }); }
    finally { setBusy(undefined); }
  };

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!clip || painting || (event.target as Element).closest?.("input,select,textarea,[role=menu],[role=dialog]")) return;
      const command = event.ctrlKey || event.metaKey, name = event.key.toLowerCase();
      if (command && name === "z") (event.shiftKey ? redo : undo)();
      else if (command && name === "y") redo();
      else if (command && name === "a") pick(stepRow(history.steps.map(step => step.id)), 0);
      else if (command) return;
      else if (event.key === " ") setPlaying(now => !now);
      else if (event.key === "Delete" || event.key === "Backspace") removeChosen();
      else if (name === "d") duplicate();
      else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        const rows = history.steps, now = ids?.size ? rows.findIndex(step => ids.has(step.id)) : 0;
        const next = (now + (event.key === "ArrowLeft" ? -1 : 1) + rows.length) % rows.length;
        pick(stepRow([rows[next].id]), total(rows.slice(0, next)));
      } else return;
      event.preventDefault();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [clip, painting, undo, redo, removeChosen, duplicate, pick, history.steps, ids]);
  const dirty = history.past.length > 0;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, [dirty]);

  const beats = useMemo(() => rhythm(steps), [steps]);
  const choose = <>
    <Button size="sm" variant="outline" disabled={!!busy} onClick={() => files.current?.click()}><ImagesIcon />导入文件</Button>
    <Button size="sm" variant="outline" disabled={!!busy} onClick={() => folder.current?.click()}><FolderOpenIcon />导入文件夹</Button>
    <Label className="text-muted-foreground gap-1 text-xs" title="PNG 序列没有时间信息时按这个帧率读入">原片帧率<Input aria-label="原片帧率" className="h-8 w-14" inputMode="decimal" value={importFps} onChange={event => setImportFps(event.target.value)} /></Label>
  </>;
  const now = clip?.loop || !playing ? time % (length || 1) : Math.min(time, length - 1);
  const sourceNow = clip?.loop || !playing ? time % (sourceLength || 1) : Math.min(time, sourceLength - 1);
  const playingStep = clip && at(steps, now), playingFrame = clip && (picked.kind === "frame" && !playing ? picked.index : playing || index < 0 ? at(clip.durations.map(ms => ({ ms })), sourceNow) : clip.cels[steps[index].cel].origin);
  const scale = width / Math.max(length, sourceLength, 1) * scaleBy;

  return <div className="flex h-dvh flex-col" onDragOver={event => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
    onDrop={event => { if (docked) event.preventDefault(); else if (event.dataTransfer.types.includes("Files")) { event.preventDefault(); void open(readDrop(event.dataTransfer)); } }}>
    <input ref={files} type="file" multiple hidden accept=".png,.webp,.gif,.zip,.json,.beatcel" data-testid="files" onChange={event => { void open(readFiles(event.target.files!)); event.target.value = ""; }} />
    <input ref={folder} type="file" hidden data-testid="folder" {...{ webkitdirectory: "" }} onChange={event => { void open(readFiles(event.target.files!)); event.target.value = ""; }} />
    <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
      <h1 className="sr-only">Beat Cel — 像素动画节拍台</h1>
      <button type="button" onClick={() => setAbout(true)} aria-label="关于 SG-06 Beat Cel" title="关于 SG-06 Beat Cel" className="sg-host focus-visible:outline-ring mr-3 inline-flex items-center gap-2 rounded-md focus-visible:outline-2">
        <UnitLockup still={playing || !!busy} />
        <span className="text-muted-foreground rounded border px-1.5 py-0.5 font-mono text-[10px] leading-none">[SG-06]</span>
      </button>
      {docked ? <span className="rounded border border-cyan-500 px-2 py-0.5 font-mono text-xs text-cyan-600 dark:text-cyan-300">DOCKED · SG-01{job?.label && ` · ${job.label}`}</span> : clip && choose}
      <span className="ml-auto flex items-center gap-2">
        {clip && <>
          <Button size="icon-sm" variant="ghost" aria-label="撤销" title="撤销 Ctrl+Z" disabled={!history.past.length || painting} onClick={undo}><Undo2Icon /></Button>
          <Button size="icon-sm" variant="ghost" aria-label="重做" title="重做 Ctrl+Shift+Z" disabled={!history.future.length || painting} onClick={redo}><Redo2Icon /></Button>
          <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant={docked ? "outline" : "default"} disabled={!!busy || painting}><DownloadIcon />导出</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void save(".atlas.zip", "application/zip", () => atlasZip(clip, steps))}>图集 + animation.json（重复的图只存一份）</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void save(".frames.zip", "application/zip", () => sequenceZip(clip, steps))}>PNG 序列 ZIP</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void save(".webp", "image/webp", () => webpBytes(clip, steps))}>动画 WebP（无损）</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => { let reduced = false; void save(".gif", "image/gif", async () => { const gif = await gifBytes(clip, steps); reduced = gif.reduced; return gif.bytes; }, () => `已导出 GIF，停留时间按 10 毫秒取整${reduced ? "；颜色超出上限，已减少" : ""}。GIF 没有半透明。`); }}>GIF</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void save(".beatcel", "application/zip", () => projectZip(clip, steps))}>工程文件（可继续编辑）</DropdownMenuItem>
            </DropdownMenuContent></DropdownMenu>
          {docked && job && <><Button size="sm" variant="ghost" onClick={() => host?.send({ type: "cancel", job_id: job.id })}>取消</Button>
            <Button size="sm" disabled={!!busy || painting} onClick={giveBack}>用于 Rift Frame</Button></>}</>}
        <Button size="icon-sm" variant="ghost" aria-label={dark ? "浅色界面" : "深色界面"} onClick={() => setDark(!dark)}>{dark ? <SunIcon /> : <MoonIcon />}</Button>
      </span>
    </header>
    {notice && !busy && <p role={notice.bad ? "alert" : "status"} className={cn("border-b px-3 py-1.5 text-xs", notice.bad && "text-destructive")}>{notice.text}</p>}
    {busy && <div role="status" data-testid="working" className="bg-card/95 text-card-foreground animate-in fade-in fill-mode-backwards fixed right-4 bottom-4 z-50 flex items-center gap-3 rounded-md border border-[#f472b6]/45 p-3 text-xs font-medium shadow-lg delay-150">
      <span className="shrink-0 rounded border border-[#323946] bg-[#14171d] p-1"><UnitLoading size={72} once /></span>{busy}
    </div>}

    {!clip && docked ? <main className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-4 p-6 text-sm"><UnitLoading error={!host} />{host ? "正在等 Rift Frame 发来动画…" : "请从 Rift Frame 打开这个窗口。"}</main> : !clip ? <main className="flex flex-1 items-center justify-center p-6"><div className="max-w-lg space-y-4 text-center">
      <h2 className="text-xl font-semibold">让动画一顿一顿地动起来</h2>
      <p className="text-muted-foreground text-sm">抽掉多余的帧，让关键姿势停得更久，做出传统像素动画的节奏。只用你已有的帧，不生成新画面；素材只在浏览器里处理，不上传。</p>
      <div className="flex flex-wrap items-center justify-center gap-2">{choose}</div>
      <div className="flex items-center justify-center gap-2 text-xs">先试试：{demos.map(([id, name]) => <Button key={id} size="sm" variant="secondary" disabled={!!busy} onClick={() => demo(id)}>{name}</Button>)}</div>
      <p className="text-muted-foreground text-xs">可以直接拖进来：PNG 序列、文件夹、ZIP、动画 WebP、GIF、图集加 animation.json、.beatcel 工程。</p>
    </div></main> : <main className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-3">
          {painting && chosen[0] ? <Painter key={chosen[0].id} raster={clip.cels[chosen[0].cel].raster} shared={steps.filter(step => step.cel === chosen[0].cel).length}
            before={clip.cels[steps[(index - 1 + steps.length) % steps.length].cel].raster} after={clip.cels[steps[(index + 1) % steps.length].cel].raster}
            onCancel={() => setPainting(false)} onDone={repaired} /> : <>
            <div className="flex min-h-0 flex-1 gap-3">
              <Transport title="原版" raster={clip.cels[playingFrame!].raster} detail={`${playingFrame! + 1}/${clip.durations.length} · ${(sourceLength / 1000).toFixed(2)} 秒`} zoom={zoom} background={background} testId="source-info" />
              <Transport title="结果" raster={clip.cels[steps[playingStep!].cel].raster} detail={`${playingStep! + 1}/${steps.length} · ${(length / 1000).toFixed(2)} 秒`} zoom={zoom} background={background} testId="result-info" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" aria-label={playing ? "暂停" : "播放"} onClick={() => setPlaying(!playing)}>{playing ? <PauseIcon /> : <PlayIcon />}{playing ? "暂停" : "播放"}</Button>
              <Label className="gap-1 text-xs"><Switch checked={clip.loop} onCheckedChange={loop => setClip({ ...clip, loop })} aria-label="循环" />循环</Label>
              <Label className="gap-1 text-xs">放大<select aria-label="预览放大" value={zoom} onChange={event => setZoom(Number(event.target.value))} className="bg-background h-8 rounded border px-1">{[1, 2, 3, 4, 6].map(n => <option key={n} value={n}>{n}×</option>)}</select></Label>
              <Label className="gap-1 text-xs" title="只影响这里的播放，不改动画">预览速度<select aria-label="预览速度" value={rate} onChange={event => setRate(Number(event.target.value))} className="bg-background h-8 rounded border px-1">{[...new Set([0.25, 0.5, 1, 2, rate])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n}×</option>)}</select></Label>
              <Label className="gap-1 text-xs">背景<select aria-label="预览背景" value={background} onChange={event => setBackground(event.target.value)} className="bg-background h-8 rounded border px-1">{backgrounds.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Label>
              <span className="text-muted-foreground ml-auto text-xs">空格播放 · ←→ 选步 · D 复制 · Delete 删除</span>
            </div></>}
        </div>
        <aside className="w-72 shrink-0 space-y-4 overflow-y-auto border-l p-3">
          <section className="space-y-2" aria-label="选中"><h2 className="text-sm font-semibold" data-testid="picked">{picked.kind === "frame" ? `原帧 ${picked.index + 1}` : chosen.length === 1 ? `第 ${index + 1} 步 · 原帧 ${clip.cels[chosen[0].cel].origin + 1}` : `选中 ${chosen.length} 步`}</h2>
            {picked.kind === "frame" ? <>
              <p className="text-muted-foreground text-xs">和上一帧差异 {scoreText(frameScores[picked.index])}</p>
              <Button size="sm" disabled={painting} onClick={() => add(picked.index, playingStep! + 1)}><PlusIcon />插到当前步之后</Button>
            </> : chosen.length > 0 && <>
              <Label className="text-xs">停留<Input aria-label="停留毫秒" className="h-8 w-20" inputMode="numeric" disabled={painting} value={msText ?? (chosen.every(step => step.ms === chosen[0].ms) ? chosen[0].ms : "")} placeholder="不同"
                onChange={event => setMsText(event.target.value)} onKeyDown={event => { if (event.key === "Enter") event.currentTarget.blur(); }}
                onBlur={() => { const ms = Number(msText); if (msText?.trim() && ms > 0) change(rows => setMs(rows, ids!, ms)); setMsText(undefined); }} />毫秒
                {chosen.length === 1 && <span className="text-muted-foreground">≈ {(chosen[0].ms / GAME_FRAME).toFixed(1)} 游戏帧</span>}</Label>
              {index >= 0 && steps.length > 1 && <dl className="text-muted-foreground grid grid-cols-[1fr_auto] gap-x-2 text-xs" data-testid="step-scores">
                <dt>和上一步差异</dt><dd className="font-mono">{scoreText(stepScores[index])}</dd>
                <dt>和下一步差异</dt><dd className="font-mono">{scoreText(stepScores[(index + 1) % steps.length])}</dd>
                <dt>删掉它，前后两步相差</dt><dd className="font-mono">{scoreText(score(steps[(index - 1 + steps.length) % steps.length].cel, steps[(index + 1) % steps.length].cel))}</dd></dl>}
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="outline" disabled={painting} onClick={duplicate}><CopyIcon />复制</Button>
                <Button size="sm" variant="outline" disabled={painting} onClick={removeChosen}><Trash2Icon />删除</Button>
                {chosen.length === 1 && <Button size="sm" variant="outline" disabled={painting} onClick={() => { setPlaying(false); setPainting(true); }}><PencilIcon />修像素</Button>}
              </div>
              <Label className="text-xs"><Switch checked={keep} onCheckedChange={setKeep} aria-label="删除时保持总时长" />删除时把时间补给上一步</Label></>}
          </section>
          <section className="space-y-2 border-t pt-3" aria-label="重新铺帧"><h2 className="text-sm font-semibold">按帧率铺一遍</h2>
            <div className="flex items-end gap-2"><Label className="flex-col items-start gap-1 text-xs">取帧帧率<Input aria-label="取帧帧率" className="h-8 w-16" inputMode="decimal" value={fps} onChange={event => setFps(event.target.value)} /></Label>
              <Label className="flex-col items-start gap-1 text-xs">倍速<Input aria-label="倍速" className="h-8 w-16" inputMode="decimal" value={speed} onChange={event => setSpeed(event.target.value)} /></Label>
              <Button size="sm" disabled={painting} onClick={lay}>铺帧</Button></div>
            <p className="text-muted-foreground text-xs">会替换现在的结果，可以撤销。</p>
            <div className="flex gap-1.5"><Button size="sm" variant="outline" disabled={painting} onClick={() => change(rows => stretch(rows, 0.5))}>整体慢一倍</Button>
              <Button size="sm" variant="outline" disabled={painting} onClick={() => change(rows => stretch(rows, 2))}>整体快一倍</Button></div>
          </section>
          <div className="border-t pt-3"><RhythmPanel beats={beats} /></div>
          <p className="text-muted-foreground border-t pt-3 text-xs">差异分数表示画面变化有多大：接近 0 几乎没变，删掉影响小；越高动作跳得越大。仅供参考。</p>
        </aside>
      </div>
      <div ref={track} className={cn("shrink-0 overflow-x-auto border-t p-3", painting && "pointer-events-none opacity-50")} data-testid="track" inert={painting}>
        <div className="sticky left-0 mb-1 flex w-fit items-center gap-1 text-xs">时间轴缩放{[1, 2, 4, 8].map(n => <Button key={n} size="xs" variant={scaleBy === n ? "secondary" : "ghost"} aria-pressed={scaleBy === n} onClick={() => setScaleBy(n)}>{n}×</Button>)}</div>
        <div className="relative w-fit">
          <Track clip={clip} steps={steps} scale={scale} picked={picked} frameScores={frameScores} stepScores={stepScores} onPick={pick} onResize={resize} onMove={place} onInsert={add} />
          <span className="pointer-events-none absolute top-5 z-30 h-[84px] w-px bg-cyan-400" style={{ left: sourceNow * scale }} />
          <span className="pointer-events-none absolute bottom-0 z-30 h-[116px] w-px bg-cyan-400" style={{ left: now * scale }} />
        </div>
      </div>
    </main>}
    <AboutDialog open={about} onOpenChange={setAbout} />
  </div>;
}
