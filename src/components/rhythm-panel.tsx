import references from "@/data/rhythms.json";
import { GAME_FRAME, letter, total, type Beat } from "@/engine/timeline";

export interface Reference { name: string; game: string; character: string; pattern: string[]; steps_ms: number[]; sources: string[]; confidence: string; note?: string }
const rows = references as Reference[];
const colors = ["#d4a13e", "#22a3b8", "#b85c8a", "#5f9e58", "#7a6fd0", "#c4633a", "#4c7fc4", "#8b8f3a"];
const color = (name: string) => colors[[...name].reduce((sum, ch) => sum * 26 + ch.charCodeAt(0) - 64, 0) % colors.length];

/** Beats drawn at one scale, so two rhythms can be compared by eye. */
function Strip({ beats, longest }: { beats: { letter: string; ms: number }[]; longest: number }) {
  return <div className="flex h-5 overflow-hidden rounded-sm" aria-hidden>
    {beats.map((beat, i) => <span key={i} className="shrink-0 overflow-hidden border-r border-black/40 text-center font-mono text-[10px] leading-5 text-white"
      style={{ width: `${beat.ms / longest * 100}%`, background: color(beat.letter) }}>{beat.ms / longest > 0.05 && beat.letter}</span>)}
  </div>;
}
const range = (ms: number[]) => { const low = Math.round(Math.min(...ms)), high = Math.round(Math.max(...ms)); return low === high ? `${low} ms` : `${low}–${high} ms`; };

export function RhythmPanel({ beats }: { beats: Beat[] }) {
  const longest = Math.max(total(beats), ...rows.map(row => row.steps_ms.reduce((a, b) => a + b, 0)));
  const shown = beats.slice(0, 24);
  return <section className="space-y-3" aria-label="节奏">
    <div>
      <h2 className="text-sm font-semibold">当前节奏</h2>
      <p className="my-1 font-mono text-xs break-words" data-testid="rhythm">{shown.map(beat => beat.letter).join("→")}{beats.length > shown.length && ` … 共 ${beats.length} 拍`}</p>
      <Strip beats={beats} longest={longest} />
      <p className="text-muted-foreground mt-1 text-xs">{new Set(beats.map(beat => beat.letter)).size} 张图 · {beats.length} 拍 · 每拍 {range(beats.map(beat => beat.ms))} · 全长 {(total(beats) / 1000).toFixed(2)} 秒</p>
    </div>
    {rows.length > 0 && <div>
      <h2 className="text-sm font-semibold">经典游戏待机参考</h2>
      <p className="text-muted-foreground text-xs">字母代表不同的图，色块宽度和上面同一比例。仅供对照，不会改动你的动画。查到的原作数据大多每拍等长，靠往返顺序和图的数量产生起伏；两端长停目前只在爱好者的移植数据里见到。</p>
      <ul className="mt-2 space-y-3">{rows.map(row => <li key={row.name} className="text-xs" data-testid="reference">
        <div className="font-medium">{row.name}</div>
        <div className="text-muted-foreground">{row.game} · {row.character}</div>
        <p className="my-0.5 font-mono break-words">{row.pattern.join("→")}</p>
        <Strip beats={row.pattern.map((name, i) => ({ letter: name || letter(i), ms: row.steps_ms[i] }))} longest={longest} />
        <p className="text-muted-foreground mt-0.5">每拍 {range(row.steps_ms)}（约 {[...new Set([Math.min(...row.steps_ms), Math.max(...row.steps_ms)].map(ms => Math.round(ms / GAME_FRAME)))].join("–")} 游戏帧）
          · 一轮 {(row.steps_ms.reduce((a, b) => a + b, 0) / 1000).toFixed(2)} 秒 · 可信度{row.confidence}
          {row.sources.map((url, i) => <a key={url} className="ml-1 underline" href={url} target="_blank" rel="noreferrer">来源{row.sources.length > 1 ? i + 1 : ""}</a>)}</p>
        {row.note && <p className="text-muted-foreground">{row.note}</p>}
      </li>)}</ul>
    </div>}
  </section>;
}
