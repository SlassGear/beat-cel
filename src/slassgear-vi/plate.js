/* Generated from slassgear-vi-motion-lab by tools/export-app.mjs. Do not edit by hand. */
import { SGVI, UNIT } from './mark.js';
const scope = { SGVI, matchMedia: globalThis.matchMedia?.bind(globalThis) };
if ('IntersectionObserver' in globalThis) scope.IntersectionObserver = globalThis.IntersectionObserver;
(root => {
  const V = root.SGVI, K = V.STEEL, NS = 'http://www.w3.org/2000/svg';
  V.MECHS = V.MECHS || {};

  /* ---------- 颜色 ---------- */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)); };
  V.mix = mix;
  const STEPS = 9;
  const ramp = (a, b, c) => Array.from({ length: STEPS + 1 }, (_, i) => { const t = i / STEPS; return t < .5 ? mix(a, b, t * 2) : mix(b, c, t * 2 - 1); });
  const mats = u => ({
    steel: ramp('#1b1f28', '#3a4353', '#66748b'), dark: ramp('#10131a', '#20262f', '#3d4757'), light: ramp('#3b4557', '#7485a0', '#c3cfdf'),
    sig: ramp(mix(u.c, '#0b0d11', .45), u.c, u.h), glow: ramp(u.c, mix(u.c, u.h, .5), u.h), brass: ramp('#4a3514', '#a06f22', '#e2ac52'), glass: ramp('#141c26', '#243240', '#47596d'),
  });

  /* ---------- 向量 ---------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const LIGHT = norm([-.5, .78, .52]);
  const euler = (rx, ry, rz) => { // Ry · Rx · Rz
    const r = Math.PI / 180, a = Math.sin(rx * r), b = Math.cos(rx * r), c = Math.sin(ry * r), d = Math.cos(ry * r), e = Math.sin(rz * r), f = Math.cos(rz * r);
    return [d * f + c * a * e, -d * e + c * a * f, c * b, b * e, b * f, -a, -c * f + d * a * e, c * e + d * a * f, d * b];
  };
  const mul = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const mm = (a, b) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[j + 3] + a[i * 3 + 2] * b[j + 6]); return o; };

  /* ---------- 凸包：给点就出面，共面三角自动合并 ---------- */
  const hullFaces = pts => {
    const faces = [], seen = new Set(), n = pts.length, eps = 1e-3;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      let nn = cross(sub(pts[j], pts[i]), sub(pts[k], pts[i]));
      if (Math.hypot(...nn) < 1e-6) continue;
      nn = norm(nn);
      const d = dot(nn, pts[i]);
      let pos = 0, neg = 0; const on = [];
      for (let m = 0; m < n; m++) { const s = dot(nn, pts[m]) - d; if (s > eps) pos++; else if (s < -eps) neg++; else on.push(m); if (pos && neg) break; }
      if (pos && neg) continue;
      const key = on.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      if (pos) nn = nn.map(v => -v);
      const c = [0, 1, 2].map(a => on.reduce((s, m) => s + pts[m][a], 0) / on.length);
      const e1 = norm(sub(pts[on[0]], c)), e2 = cross(nn, e1);
      const idx = on.map(m => { const q = sub(pts[m], c); return [Math.atan2(dot(q, e2), dot(q, e1)), m]; }).sort((a, b) => a[0] - b[0]).map(a => a[1]);
      faces.push({ idx, n: nn, decals: [] });
    }
    return faces;
  };

  /* 二维凸包（单调链），逆时针，外侧法线为 (dy, -dx) */
  const outline = P => {
    const p = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = L => { const h = []; for (const q of L) { while (h.length > 1 && turn(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
    return [...half(p), ...half(p.reverse())];
  };

  const DIR = { front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0], top: [0, 1, 0], bottom: [0, -1, 0] };
  class Solid {
    constructor(node, verts, faces, mat, o = {}) { Object.assign(this, { node, verts, faces, mat, op: 1, on: true }, o); node.solids.push(this); }
    face(dir) {
      const d = norm(typeof dir === 'string' ? DIR[dir] : dir);
      const f = this.faces.reduce((a, b) => (dot(b.n, d) > dot(a.n, d) ? b : a));
      if (!f.u) {
        f.u = Math.abs(f.n[1]) > .999 ? [1, 0, 0] : norm(cross([0, 1, 0], f.n));
        f.v = cross(f.n, f.u);
        const P = f.idx.map(i => this.verts[i]), U = P.map(p => dot(p, f.u)), W = P.map(p => dot(p, f.v)), mid = a => (Math.min(...a) + Math.max(...a)) / 2;
        const h = dot(P[0], f.n), a = mid(U), b = mid(W);
        f.o = [0, 1, 2].map(i => f.u[i] * a + f.v[i] * b + f.n[i] * h);
      }
      return f;
    }
    /* 贴花坐标：以该面中心为原点，u 向右、v 向上（从外面看）。返回贴花对象，可在 pose 里改 op / fill / rot / dx / dy */
    decal(dir, d) { const f = this.face(dir); const o = { op: 1, rot: 0, c: [0, 0], dx: 0, dy: 0, ...d }; f.decals.push(o); return o; }
    uv(dir, p) { const f = this.face(dir), q = sub(p, f.o); return [dot(q, f.u), dot(q, f.v)]; }
  }
  class Node {
    constructor(at = [0, 0, 0], rot = [0, 0, 0]) { this.at = at.slice(); this.rot = rot.slice(); this.kids = []; this.solids = []; }
  }

  /* ---------- 建模小工具 ---------- */
  const S = {
    R: (u, v, w, h) => [[u - w / 2, v - h / 2], [u + w / 2, v - h / 2], [u + w / 2, v + h / 2], [u - w / 2, v + h / 2]],
    C: (u, v, r, n = 12, off = 0) => V.ngon(n, r, off, u, v),
    /* 斜条警示纹 */
    hazard: (w, h, n, sl = .8) => Array.from({ length: n }, (_, i) => { const s = w / n, x = -w / 2 + i * s; return [[x, -h / 2], [x + s * .5, -h / 2], [x + s * .5 + s * sl * .5, h / 2], [x + s * sl * .5, h / 2]]; }),
    grid: (g, ch, s, u = 0, v = 0) => { const W = g[0].length, H = g.length; return V.pixelRuns(g, { [ch]: 1 }).map(r => S.R(u + (r.x + r.w / 2 - W / 2) * s, v + (H / 2 - r.y - r.h / 2) * s, r.w * s, r.h * s)); },
    g(p, at, rot) { const n = new Node(at, rot); p.kids.push(n); return n; },
    hull: (p, pts, mat = 'steel', o) => new Solid(p, pts, hullFaces(pts), mat, o),
    box(p, [x, y, z], [w, h, d], mat = 'steel', o = {}) {
      const [tx, tz] = Array.isArray(o.top) ? o.top : [o.top ?? 1, o.top ?? 1], pts = [];
      for (const [sy, kx, kz] of [[-1, 1, 1], [1, tx, tz]]) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pts.push([x + (sx * w * kx) / 2, y + (sy * h) / 2, z + (sz * d * kz) / 2 + (sy > 0 ? o.sz || 0 : 0)]);
      return S.hull(p, pts, mat);
    },
    /* 挤出：axis z 用 (x,y)；axis x 用 (z,y)；axis y 用 (x,z) */
    prism(p, poly, axis, a, b, mat, o) { const at = { z: (q, t) => [q[0], q[1], t], x: (q, t) => [t, q[1], q[0]], y: (q, t) => [q[0], t, q[1]] }[axis]; return S.hull(p, [...poly.map(q => at(q, a)), ...poly.map(q => at(q, b))], mat, o); },
    cyl(p, [x, y, z], axis, r, h, n = 10, mat = 'steel', o = {}) {
      const r2 = o.r2 ?? r, pts = [];
      for (const [s, rr] of [[-1, r], [1, r2]]) for (const [a, b] of V.ngon(n, rr, o.off ?? 180 / n)) pts.push(axis === 'z' ? [x + a, y + b, z + (s * h) / 2] : axis === 'x' ? [x + (s * h) / 2, y + a, z + b] : [x + a, y + (s * h) / 2, z + b]);
      return S.hull(p, pts, mat);
    },
    seg(p, a, b, r, n = 6, mat = 'light') {
      const d = norm(sub(b, a)), e = norm(cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), g = cross(d, e), pts = [];
      for (const c of [a, b]) for (const [s, t] of V.ngon(n, r, 180 / n)) pts.push([0, 1, 2].map(i => c[i] + e[i] * s + g[i] * t));
      return S.hull(p, pts, mat);
    },
    tube: (p, pts, r, mat, n = 6) => pts.slice(1).map((b, i) => S.seg(p, pts[i], b, r, n, mat)),
    ball(p, [x, y, z], r, mat) { const pts = [[x, y + r, z], [x, y - r, z]]; for (const l of [-45, 0, 45]) for (const [a, b] of V.ngon(8, r * Math.cos((l * Math.PI) / 180), 22.5)) pts.push([x + a, y + r * Math.sin((l * Math.PI) / 180), z + b]); return S.hull(p, pts, mat); },
    /* 双面薄片：玻璃、全息、光束。flat 为固定颜色，不受光 */
    plane(p, pts, flat, o = {}) { const n = norm(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), idx = pts.map((_, i) => i); return new Solid(p, pts, [{ idx, n, decals: [] }, { idx: idx.slice().reverse(), n: n.map(v => -v), decals: [] }], null, { flat, ...o }); },
    line: (p, pts, stroke, sw = 1.4, o = {}) => new Solid(p, pts, [], null, { line: true, stroke, sw, ...o }),
  };

  /* ---------- 节奏 ---------- */
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const T = {
    clamp,
    seg: (t, a, b) => clamp((t - a) / (b - a)),
    ease: x => x * x * (3 - 2 * x),
    // 0→1，先快后慢冲过头 11% 再回落，和母徽拨齿同一条曲线
    snap: x => (x <= 0 ? 0 : x >= 1 ? 1 : x < .7 ? 1.11 * (1 - (1 - x / .7) ** 3) : 1.11 - .11 * T.ease((x - .7) / .3)),
    // 拨齿：每 beat 秒走 1 格，只在开头 40% 动
    tick: (t, beat = 1.4) => Math.floor(t / beat) + T.snap((t % beat) / (beat * .4)),
    // a 升到 1，停住，c–d 回 0
    hold: (t, a, b, c, d) => T.snap(clamp((t - a) / (b - a))) * (1 - T.ease(clamp((t - c) / (d - c)))),
    pulse: (t, beat, w = .3) => { const x = (((t % beat) + beat) % beat) / beat; return x < w ? 1 - x / w : 0; },
  };
  V.S3 = S; V.T3 = T;

  /* ---------- 渲染器 ---------- */
  class Mech {
    constructor(id, host, o = {}) {
      const def = V.MECHS[id], u = V.unit(id);
      Object.assign(this, { id, def, u, o, host, mats: mats(u) });
      this.home = { yaw: -28, pitch: 14, ...def.view, ...o.view };
      this.yaw = this.home.yaw; this.pitch = this.home.pitch; this.ty = this.yaw; this.tp = this.pitch;
      this.lean = [0, 0]; this.leanTo = [0, 0]; this.vy = 0;
      this.t = 0; this.a = -1; this.open = false; this.pool = []; this.last = 0; this.raf = 0; this.visible = true;
      this.root = new Node(); this.under = [];
      this.pose = def.build({ ...S, root: this.root, under: (pts, stroke, sw = 1, op = 1, close = false) => { const l = { pts, stroke, sw, op, close }; this.under.push(l); return l; } }, u, T);
      this.list = []; const walk = n => { this.list.push(...n.solids); n.kids.forEach(walk); }; walk(this.root);
      const s = (this.svg = document.createElementNS(NS, 'svg'));
      s.setAttribute('viewBox', o.viewBox || '-160 -160 320 320'); s.setAttribute('class', 'sg-mech');
      // 嵌在铭牌里时，铭牌自己的标签已经说清楚了
      if (o.interactive === false) s.setAttribute('aria-hidden', 'true');
      else { s.setAttribute('role', 'button'); s.setAttribute('aria-label', `SG-${id} ${u.name} 3D 机体。拖拽或方向键旋转，点击或回车：${u.act}`); }
      if (o.interactive !== false) s.setAttribute('tabindex', '0');
      if (o.box) ['x', 'y', 'width', 'height'].forEach((k, i) => s.setAttribute(k, o.box[i])); // 嵌进另一张 SVG 里用
      host.appendChild(s);
      if (o.interactive !== false) this.bind();
      if ('IntersectionObserver' in root) { this.io = new IntersectionObserver(e => { this.visible = e[e.length - 1].isIntersecting; this.wake(); }); this.io.observe(s); }
      this.frame(); this.wake();
    }
    reduced() { return V.reduced(this.svg); }
    /* 触发机械动作；减少动态时直接切到「展开」定格，再点一次收回 */
    act() {
      if (this.reduced()) { this.open = !this.open; this.a = this.open ? this.def.hold : -1; this.frame(); return; }
      if (this.a < 0) { this.a = 0; this.wake(); }
    }
    look(yaw, pitch) {
      // 就近转过去，不绕远路
      this.ty = this.yaw + ((((yaw - this.yaw) % 360) + 540) % 360) - 180; this.tp = pitch; this.vy = 0;
      if (this.reduced()) { this.yaw = this.ty; this.pitch = this.tp; this.frame(); } else this.wake();
    }
    reset() { this.look(this.home.yaw, this.home.pitch); }
    bind() {
      const s = this.svg; let drag = null;
      s.addEventListener('pointerdown', e => { if (e.button) return; drag = { x: e.clientX, y: e.clientY, moved: 0 }; s.setPointerCapture(e.pointerId); s.classList.add('is-drag'); this.vy = 0; });
      s.addEventListener('pointermove', e => {
        if (drag) {
          const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
          if (drag.moved > 5) { this.yaw = this.ty = this.ty + dx * .55; this.pitch = this.tp = clamp(this.tp + dy * .4, -18, 62); this.vy = dx * .55; this.lean = [0, 0]; this.leanTo = [0, 0]; if (this.reduced()) this.frame(); }
        } else { const r = s.getBoundingClientRect(); this.leanTo = this.reduced() ? [0, 0] : [((e.clientX - r.left) / r.width - .5) * 16, ((e.clientY - r.top) / r.height - .5) * 9]; }
        this.wake();
      });
      const end = e => { if (!drag) return; const tap = drag.moved <= 5 && e.type === 'pointerup'; drag = null; s.classList.remove('is-drag'); if (tap) this.act(); else if (!this.reduced()) this.ty += clamp(this.vy * 6, -70, 70); this.wake(); };
      s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end);
      s.addEventListener('pointerleave', () => { this.leanTo = [0, 0]; this.wake(); });
      s.addEventListener('keydown', e => {
        const k = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
        if (k) { e.preventDefault(); this.ty += k[0]; this.tp = clamp(this.tp + k[1], -18, 62); if (this.reduced()) { this.yaw = this.ty; this.pitch = this.tp; this.frame(); } else this.wake(); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.act(); } else if (e.key === 'Home') { e.preventDefault(); this.reset(); }
      });
    }
    wake() { if (!this.raf && !this.dead) { this.last = 0; this.raf = requestAnimationFrame(n => this.step(n)); } }
    step(now) {
      this.raf = 0;
      if (this.dead || !this.visible) return;
      const red = this.reduced(), moving = Math.abs(this.ty - this.yaw) + Math.abs(this.tp - this.pitch) + Math.abs(this.leanTo[0] - this.lean[0]) + Math.abs(this.leanTo[1] - this.lean[1]) > .05;
      if (red) { if (this.a >= 0 && !this.open) this.a = -1; this.lean = [0, 0]; this.leanTo = [0, 0]; this.yaw = this.ty; this.pitch = this.tp; this.frame(); return; }
      if (this.open) { this.open = false; this.a = -1; }
      const busy = moving || this.a >= 0, idle = this.o.idle !== false;
      const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : 0;
      // 待机只要约 20 帧；有人在转它或正在做动作时才跑满
      if (busy || !this.last || now - this.last >= 48) {
        const real = this.last ? Math.min(.1, (now - this.last) / 1000) : 0;
        this.last = now;
        if (idle) this.t += real;
        if (this.a >= 0) { this.a += real; if (this.a >= this.def.dur) this.a = -1; }
        const k = 1 - Math.exp(-dt * 9);
        this.yaw += (this.ty - this.yaw) * k; this.pitch += (this.tp - this.pitch) * k;
        for (const i of [0, 1]) this.lean[i] += (this.leanTo[i] - this.lean[i]) * k;
        this.frame();
      }
      if (busy || idle) this.raf = requestAnimationFrame(n => this.step(n));
    }
    frame() {
      const { def } = this;
      this.pose(this.t, this.a);
      const D = 1000, sc = def.scale || 1, cy = def.cy || 0;
      const R = mm(euler(this.pitch + this.lean[1], 0, 0), euler(0, this.yaw + this.lean[0], 0));
      const cam = [R[6] * D, R[7] * D, R[8] * D], off = [0, cy, 0];
      const proj = p => { const q = mul(R, p), k = (sc * D) / (D - q[2]); return [q[0] * k, -q[1] * k]; };
      // 场景图 → 世界坐标
      const walk = (n, M, P) => {
        const m = mm(M, euler(...n.rot)), p = mul(M, n.at).map((v, i) => v + P[i]);
        for (const s of n.solids) {
          if (!s.on || s.op <= .01) { s.live = false; continue; }
          s.live = true; s.m = m; s.p = p;
          s.w = s.verts.map(v => { const q = mul(m, v); return [q[0] + p[0], q[1] + p[1], q[2] + p[2]]; });
          s.s = s.w.map(proj);
          let a = 1e9, b = 1e9, c = -1e9, d = -1e9, x = 0, y = 0, z = 0;
          for (const q of s.s) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; }
          for (const q of s.w) { x += q[0]; y += q[1]; z += q[2]; }
          s.bb = [a - 1, b - 1, c + 1, d + 1];
          const L = s.w.length; s.far = Math.hypot(x / L - cam[0], y / L - cam[1], z / L - cam[2]);
          for (const f of s.faces) { f.wn = mul(m, f.n); f.wd = dot(f.wn, s.w[f.idx[0]]); f.cam = dot(f.wn, cam) - f.wd; }
        }
        for (const k of n.kids) walk(k, m, p);
      };
      walk(this.root, [1, 0, 0, 0, 1, 0, 0, 0, 1], off);

      const L = this.list.filter(s => s.live).sort((a, b) => b.far - a.far);
      for (const s of L) { s.pre = []; s.mark = 0; s.h = null; }
      const apart = (A, B) => { // 投影轮廓的分离轴：A 的某条边把 B 整个隔在外面
        const h = (A.h ||= outline(A.s)), n = h.length;
        if (n < 3) return false;
        for (let i = 0; i < n; i++) {
          const p = h[i], q = h[(i + 1) % n], x = q[1] - p[1], y = p[0] - q[0], lim = .3 * Math.hypot(x, y); let out = true;
          for (const v of B.s) if ((v[0] - p[0]) * x + (v[1] - p[1]) * y < -lim) { out = false; break; }
          if (out) return true;
        }
        return false;
      };
      const best = (A, B) => { // A 的哪张面把 B 分得最开
        let top = -1e9, f0 = null;
        for (const f of A.faces) { let lo = 1e9; for (const v of B.w) { const d = f.wn[0] * v[0] + f.wn[1] * v[1] + f.wn[2] * v[2] - f.wd; if (d < lo) { lo = d; if (lo <= top) break; } } if (lo > top) { top = lo; f0 = f; } }
        return [top, f0];
      };
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const A = L[i], B = L[j], a = A.bb, b = B.bb;
        if (a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3]) continue;
        if (apart(A, B) || apart(B, A)) continue; // 包围盒相交但轮廓没碰到：不产生约束，免得凑出假的环
        const [da, fa] = best(A, B), [db, fb] = best(B, A);
        if (!fa && !fb) { B.pre.push([A, 0]); continue; }
        const bInFront = da >= db ? fa.cam > 0 : fb.cam <= 0;
        const w = A.mat && B.mat ? Math.max(da, db) : Math.min(0, da, db); // 间隙越大越可信；光面、线条这类半透明的排不下时先让步
        if (bInFront) B.pre.push([A, w]); else A.pre.push([B, w]);
      }
      // 拓扑排序：远的优先；遇到互相遮挡的环，剪掉环里间隙最小（最不可信）的那条
      const order = [], left = new Set(L); let cut = 0;
      const free = s => { for (const e of s.pre) if (e[0].mark === 0) return false; return true; };
      while (left.size) {
        let go = false;
        for (const s of left) if (free(s)) { s.mark = 1; order.push(s); left.delete(s); go = true; break; }
        if (go) continue;
        const trail = [], at = new Map(); let s = left.values().next().value;
        while (!at.has(s)) { at.set(s, trail.length); const e = s.pre.find(x => x[0].mark === 0); trail.push([s, e]); s = e[0]; }
        const [o, e] = trail.slice(at.get(s)).reduce((x, y) => (y[1][1] < x[1][1] ? y : x));
        if (e[1] > 1) cut++; // 自检用：本来可信却只能剪掉的遮挡关系
        o.pre.splice(o.pre.indexOf(e), 1);
      }

      // 出图
      const F = V.f, path = (P, close = true) => { let d = 'M'; for (let i = 0; i < P.length; i++) d += (i ? 'L' : '') + F(P[i][0]) + ' ' + F(P[i][1]); return close ? d + 'Z' : d; };
      let n = 0;
      const put = (d, fill, stroke, sw, op) => {
        let e = this.pool[n];
        if (!e) { e = this.pool[n] = { el: document.createElementNS(NS, 'path') }; e.el.setAttribute('stroke-linejoin', 'round'); e.el.setAttribute('stroke-linecap', 'round'); this.svg.appendChild(e.el); }
        n++;
        const set = (k, v) => { if (e[k] !== v) { e[k] = v; e.el.setAttribute(k, v); } };
        set('d', d); set('fill', fill || 'none'); set('stroke', stroke || 'none'); if (stroke) set('stroke-width', sw); set('opacity', op >= 1 ? '1' : op.toFixed(2)); set('display', 'inline');
      };
      for (const l of this.under) if (l.op > .01) put(path(l.pts.map(p => proj([p[0], p[1] + cy, p[2]])), l.close), l.fill, l.stroke, l.sw, l.op);
      const lit = mul([R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8]], LIGHT); // 光固定在画面上
      for (const s of order) {
        if (s.line) { put(path(s.s, !!s.close), 'none', s.stroke, s.sw, s.op); continue; }
        const vis = s.faces.filter(f => f.cam > 0);
        if (s.mat && s.op >= 1) put(vis.map(f => path(f.idx.map(i => s.s[i]))).join(''), K.edge, K.edge, 2.6, 1); // 硬朗外轮廓
        for (const f of vis) {
          let fill = s.flat, edge = s.stroke, sw = s.sw || 1;
          if (s.mat) { const i = clamp(Math.round((dot(f.wn, lit) * .52 + .46) * STEPS), 0, STEPS), r = this.mats[s.mat]; fill = r[i]; edge = r[Math.min(STEPS, i + 1)]; sw = .7; }
          put(path(f.idx.map(i => s.s[i])), fill, edge, sw, s.op);
          for (const d of f.decals) {
            if (d.op <= .01) continue;
            const c = Math.cos((d.rot * Math.PI) / 180), q = Math.sin((d.rot * Math.PI) / 180);
            const at = ([a, b]) => {
              let x = a - d.c[0], y = b - d.c[1]; [x, y] = [x * c - y * q + d.c[0] + d.dx, x * q + y * c + d.c[1] + d.dy];
              const w = mul(s.m, [0, 1, 2].map(i => f.o[i] + f.u[i] * x + f.v[i] * y));
              return proj([w[0] + s.p[0], w[1] + s.p[1], w[2] + s.p[2]]);
            };
            if (d.line) put((Array.isArray(d.line[0][0]) ? d.line : [d.line]).map(l => path(l.map(at), !!d.close)).join(''), 'none', d.stroke, d.sw || 1.2, d.op * s.op);
            else put(d.polys.map(p => path(p.map(at))).join(''), d.fill, d.stroke, d.sw || 1, d.op * s.op);
          }
        }
      }
      for (let i = n; i < this.pool.length; i++) { const e = this.pool[i]; if (e.display !== 'none') { e.display = 'none'; e.el.setAttribute('display', 'none'); } }
      this.count = { solids: order.length, paths: n, cut };
    }
    destroy() { this.dead = true; cancelAnimationFrame(this.raf); this.io?.disconnect(); this.svg.remove(); }
  }
  /* 减少动态：系统设置，或任一祖先带 data-motion="reduce"（展厅的模拟开关） */
  const mq = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  V.reduced = el => mq.matches || !!el.closest('[data-motion="reduce"]');
  V.mech = (id, host, o) => new Mech(id, host, o);
})(scope);
SGVI.MECHS['06'] = {
  view: { yaw: -30, pitch: 15 }, scale: 1.1, cy: -2, dur: 7, hold: 3.2,
  build(S, u, T) {
    const V = SGVI, { box, R, C } = S, r = S.root, pk = u.c;
    const bolts = (s, f, pts, k = 1.5) => s.decal(f, { polys: pts.map(([x, y]) => C(x, y, k, 6)), fill: '#9fb0c7', stroke: '#0b0d11', sw: .7 }), four = (x, y) => [[-x, -y], [x, -y], [x, y], [-x, y]];
    // 八角底座，正面是长短不一的停留格
    const foot = S.cyl(r, [0, -103, 4], 'y', 84, 13, 8, 'steel', { r2: 78 }), deck = S.cyl(r, [0, -91, 4], 'y', 73, 11, 8, 'dark', { r2: 70 });
    foot.decal('front', { polys: [R(0, 0, 56, 8)], fill: '#0f1218', stroke: '#66748b', sw: .8 });
    const W = [3, 1, 3, 1]; let at = -26; const holds = W.map(w => { const c = at + w * 3.25; at += w * 6.5; return foot.decal('front', { polys: [R(c, 0, w * 6.5 - 2, 5)], fill: pk }); });
    for (const d of [[1, 0, 1], [-1, 0, 1], [1, 0, 0], [-1, 0, 0], [0, 0, -1], [1, 0, -1], [-1, 0, -1]]) { foot.decal(d, { polys: [R(0, 0, 26, 5)], fill: '#1b1f28' }); bolts(foot, d, four(27, 3.6), 1.1); }
    deck.decal('back', { line: [-3, 0, 3].map(y => [[-18, y], [18, y]]), stroke: '#4a5568', sw: 1.4 });
    // 四根节拍活塞：长 短 长 短
    const bars = [0, 1, 2, 3].map(i => { const x = -42 + i * 28, h = i % 2 ? 22 : 46; const seat = box(r, [x, -77, 44], [23, 18, 22], 'steel'); for (const f of ['front', 'back']) { seat.decal(f, { polys: [R(0, -2, 13, 3.4)], fill: '#14171d' }); bolts(seat, f, four(8.6, 6), 1); } if (i < 3) box(r, [x + 14, -79, 44], [3.4, 8, 14], 'sig'); const n = S.g(r, [x, -68, 44]); const b = box(n, [0, h / 2, 0], [16, h, 15], 'dark'); const cap = box(n, [0, h + 3, 0], [20, 7, 18], 'sig'); for (const f of ['front', 'back']) cap.decal(f, { polys: [C(-6, 0, 1.2, 6), C(6, 0, 1.2, 6)], fill: '#5b2443' }); n.lit = ['front', 'back', 'left', 'right'].map(f => { const d = b.decal(f, { polys: Array.from({ length: Math.floor((h - 4) / 6) }, (_, k) => R(0, -h / 2 + 6 + k * 6, 9, 3.6)), fill: pk }); return d; }); return n; });
    box(r, [0, -84, 58], [112, 4, 5], 'sig');
    // 赛璐珞架：两侧齿轨立柱，五张半透明原画前后叠着，本身就是洋葱皮
    const cogs = [];
    for (const s of [-1, 1]) {
      const post = box(r, [s * 58, -24, -14], [12, 123, 64], 'steel', { top: [1, .8] }), f = s < 0 ? 'left' : 'right';
      post.decal(f, { polys: [V.chamfer(-22, -42, 22, 42, 9)], fill: '#66748b', stroke: '#0b0d11', sw: 1 }); post.decal(f, { polys: [V.chamfer(-18.5, -38, 18.5, 38, 7)], fill: '#10131a' }); bolts(post, f, [...four(15, 33), ...four(27, 56)], 1.5);
      // 两枚齿轮咬合：中心距 = 齿顶加齿根，小轮错开半齿
      for (const [w, v, k, q] of [[0, 12, 14, 1], [4 * s, -8.4, 10, -1]]) { const c = [w, v]; const d = post.decal(f, { polys: [V.gear(k - 3.4, k, 8, ...c)], ph: q > 0 ? 0 : 11.4 * s, fill: q > 0 ? '#8494ad' : pk, stroke: '#0b0d11', c }); post.decal(f, { polys: [C(...c, 4, 8)], fill: '#1b1f28' }); d.dir = q * s; cogs.push(d); }
      post.decal('front', { polys: Array.from({ length: 9 }, (_, i) => R(0, -48 + i * 12, 5, 5)), fill: '#14171d' }); post.decal('back', { polys: Array.from({ length: 9 }, (_, i) => R(0, -48 + i * 12, 5, 5)), fill: '#14171d' });
    }
    const POSE = [[0, 24, 1], [0, 8, .94], [0, -10, 1], [0, -26, .62], [0, -10, 1]].map(([x, y, q], i) => ({ x: -26 + i * 13, y, q }));
    const cels = POSE.map((p, i) => { const n = S.g(r, [0, -26, 8 - i * 11]); const pl = S.plane(n, [[-48, -40, 0], [48, -40, 0], [48, 44, 0], [-48, 44, 0]], '#35506a', { op: .26, stroke: '#9fb0c7', sw: 1.2 }); const e = ['front', 'back'].map(f => { const m = f === 'front' ? 1 : -1; pl.decal(f, { polys: [R(0, 40.5, 96, 3.4)], fill: '#434c5e', op: 2 }); pl.decal(f, { polys: [-34, -11.5, 11.5, 34].map(x => R(x, 39, 5, 6)), fill: '#0b0d11', op: 2 }); if (i === 0 || i === 4) pl.decal(f, { polys: [[[-46, 4], [-14, 36], [-9, 36], [-46, -1]], [[-6, -38], [44, 12], [44, 2], [4, -38]]], fill: '#8fb3cc', op: .7 }); return pl.decal(f, { polys: [V.ngon(8, 1, 22.5).map(([a, b]) => [p.x * m + a * 11 * (2 - p.q), p.y - 2 + b * 11 * p.q])], fill: pk, op: 1, stroke: u.h, sw: 1 }); }); return { n, pl, e }; });
    const rail = box(r, [0, 42, -14], [132, 12, 60], 'steel', { top: [.92, .9] }); rail.decal('front', { polys: [R(0, 0, 100, 4)], fill: '#0f1218', stroke: '#66748b', sw: .7 }); for (const f of ['front', 'back']) bolts(rail, f, [[-57, -2.4], [57, -2.4], [-55, 3], [55, 3]], 1.2); const cue = rail.decal('front', { polys: [R(-40, 0, 14, 3)], fill: pk });
    // 节拍器机芯
    S.hull(r, [[-28, 47, -30], [28, 47, -30], [28, 47, 4], [-28, 47, 4], [-13, 108, -24], [13, 108, -24], [13, 108, -4], [-13, 108, -4]]).decal('front', { polys: [[[-20, -26], [20, -26], [10, 25], [-10, 25]]], fill: '#101722', stroke: '#66748b', sw: 1 });
    const core = r.solids.at(-1); core.decal('front', { polys: [[[-15, -24], [-10, -24], [3, 20], [-1, 20]]], fill: '#47596d', op: .55 }); bolts(core, 'front', [[-23.4, -28], [23.4, -28], [-11, 28], [11, 28]], 1.4); bolts(core, 'back', [[-23, -27], [23, -27], [-11, 27], [11, 27]], 1.4); core.decal('front', { line: Array.from({ length: 6 }, (_, i) => [[-5, -14 + i * 7], [5, -14 + i * 7]]), stroke: '#434c5e', sw: 1.2 }); core.decal('back', { polys: [R(0, -4, 24, 26)], fill: '#14171d' }); core.decal('back', { line: [-12, -6, 0, 6].map(y => [[-9, y], [9, y]]), stroke: '#4a5568', sw: 1.6 });
    box(r, [0, 111, -14], [18, 5, 14], 'light');
    const arm = S.g(r, [0, 54, 7]); S.seg(arm, [0, 0, 0], [0, 58, -8], 1.5, 5, 'light'); const bob = box(arm, [0, 38, -5], [13, 11, 6], 'sig', { top: .7 }); S.cyl(r, [0, 53, 8], 'z', 6, 5, 8, 'light');
    S.under(V.ngon(8, 120, 22.5).map(([x, z]) => [x, -110, z]), pk, 1, .22, true);
    // 停留 3-1-3-1（秒）
    const B = [[0, 0], [1.05, 1], [1.4, 2], [2.45, 3]], CY = 2.8;
    return (t, a) => {
      const on = a >= 0, idleBeat = Math.floor(t / 1.4) % 4, loc = on ? (a % CY) : 0, cur = on ? B.filter(q => q[0] <= loc).at(-1) : [0, idleBeat], since = on ? loc - cur[0] : t % 1.4, k = cur[1], live = !on || a < 5.6;
      bars.forEach((n, i) => { const hit = live && i === k ? 1 - T.snap(T.clamp(since / .3)) : 0; n.at[1] = -68 - (on ? 13 : 4) * hit; const h = live && i === k; n.solids[1].mat = h ? 'glow' : 'sig'; n.lit.forEach(d => { d.fill = h ? u.h : pk; d.op = h ? 1 : .5; }); });
      holds.forEach((d, i) => { d.op = live && i === k ? 1 : .32; d.fill = d.op === 1 ? u.h : pk; });
      // 摆臂在两端停一停，手感像一格一格的原画
      const sw = Math.sin(((on ? a * 1.4 : t) * Math.PI) / 1.4); arm.rot[2] = (on ? 24 : 13) * Math.sign(sw) * Math.min(1, Math.abs(sw) * 1.5); bob.mat = Math.abs(sw) < .25 ? 'glow' : 'sig';
      cogs.forEach(d => (d.rot = d.ph + d.dir * T.tick(on ? a : t, on ? .7 : 1.4) * 45));
      const pull = on ? T.hold(a, 1.7, 2.5, 4.9, 5.7) : 0, close = on ? T.hold(a, 2.6, 3.1, 4.5, 4.9) : 0, seq = [0, 2, 3, 4], show = on ? (close > .5 ? seq[k] : [0, 1, 2, 3][k]) : idleBeat;
      cels.forEach((c, i) => { c.n.at[1] = -26 + (i === 1 ? 78 * pull : 0); c.n.at[2] = 8 - i * 11 + (i === 1 ? 27 * pull : i > 1 ? 11 * close : 0); c.n.rot[0] = i === 1 ? 10 * pull : 0; const h = i === show; c.pl.op = h ? .5 : .24; c.pl.stroke = h ? u.h : '#7b8fa6'; c.e.forEach(d => { d.op = h ? 2 : 1.3; d.fill = h ? u.h : pk; }); });
      cue.dx = [0, 24, 48, 72][k];
    };
  },
};
(root => {
  const V = root.SGVI, { poly, rect } = V, K = V.STEEL;
  const MONO = 'font-family="ui-monospace,Cascadia Mono,Consolas,monospace"', SANS = 'font-family="system-ui,PingFang SC,Noto Sans CJK SC,Microsoft YaHei,sans-serif"';

  V.badgeSVG = (id, o = {}) => {
    const n0 = V.unit(id), en = o.lang === 'en', u = en ? { ...n0, zh: n0.en.role, hull: n0.en.hull, core: n0.en.core, lore: n0.en.lore } : n0;
    const k = V.uid(), card = V.chamfer(1, 1, 459, 249, [18, 6, 18, 6]);
    const w = V.wordmark(u.word, 22, 58, 2, '#e5e9f0', u.c), n = V.digits('SG-' + id, 60, 16, 2.6, '#e5e9f0');
    const row = (i, a, b, extra = '') => `<g class="b-row" style="--i:${i}"><text x="22" y="${113 + i * 19}" ${MONO} font-size="10" fill="${K.steel}">${a}</text><text x="76" y="${113 + i * 19}" ${SANS} font-size="12" fill="#c3cfdf">${b}</text>${extra}</g>`;
    const beat = 'M22 197H78L83 191 88 197H98L103 176 110 211 115 193 119 197H150L155 191 160 197H236';
    const br = [[256, 34, 1, 1], [442, 34, -1, 1], [256, 212, 1, -1], [442, 212, -1, -1]].map(([x, y, a, b]) => `<g class="b-lock-kick" style="--x:${a};--y:${b}"><path class="b-lock" style="--x:${a};--y:${b}" d="M${x} ${y + b * 16}V${y}H${x + a * 16}" fill="none" stroke="${u.c}" stroke-width="2.4"/></g>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" class="sgvi sg-badge u${id}" viewBox="0 0 460 250" role="img" aria-label="SG-${id} ${u.name}${en ? '. ' : ' '}${u.zh}${en ? '. ' : '。'}${u.lore}" style="--c:${u.c};--h:${u.h}">
<defs><clipPath id="${k}-c">${poly(card)}</clipPath><pattern id="${k}-p" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M14 0H0V14" fill="none" stroke="#2a3344" stroke-width=".6"/></pattern><clipPath id="${k}-l">${rect(20, 220, 420, 22)}</clipPath></defs>
${poly(card, `fill="#12161d" stroke="${K.edge}" stroke-width="2"`)}<g clip-path="url(#${k}-c)">${rect(250, 28, 198, 190, `fill="url(#${k}-p)"`)}<path d="M0 41H206L219 28H460" fill="none" stroke="${K.hi}" stroke-width="1"/><path d="M0 219H460" stroke="${K.hi}" stroke-width="1"/></g>
${poly(V.chamfer(1.6, 1.6, 458.4, 248.4, [17.6, 5.6, 17.6, 5.6]), `fill="none" stroke="${K.steel}" stroke-width="1"`)}
<path d="M22 34 30 16h5L27 34ZM33 34 41 16h5L38 34ZM44 34 52 16h5L49 34Z" fill="${u.c}"/>${n.svg}
<text x="444" y="20" text-anchor="end" ${MONO} font-size="9" fill="${K.steel}">SLASSGEAR // UNIT NAMEPLATE</text>
<g class="b-row" style="--i:-1">${w.svg}<text x="22" y="91" ${SANS} font-size="13" fill="${u.c}">${u.zh}</text></g>
${row(0, 'HULL', u.hull)}${row(1, 'CORE', u.core)}${row(2, 'SIGNAL', '', `${rect(76, 142.4, 10, 10, `fill="${u.c}"`)}<text x="92" y="151" ${MONO} font-size="11" fill="#c3cfdf">${u.c.toUpperCase()}</text>`)}
<path d="M22 197H236" stroke="${K.shade}" stroke-width="1"/><path class="b-beat" pathLength="1" d="${beat}" fill="none" stroke="${u.c}" stroke-width="1.6" stroke-linejoin="round" opacity=".55"/><path class="b-pulse" pathLength="100" d="${beat}" fill="none" stroke="${u.h}" stroke-width="2.2" stroke-linejoin="round"/>
${br}<g class="b-bay"></g>
<g clip-path="url(#${k}-l)"><g class="b-swap"><text x="22" y="235" ${MONO} font-size="10" fill="${K.steel}">slassgear.com</text><text x="22" y="257" ${SANS} font-size="${en ? 11.5 : 12}" fill="${u.h}">${u.lore}</text></g></g>
</svg>`.replace(/\n/g, '');
  };

  V.badge = (id, host, o = {}) => {
    let mech, el;
    const mount = () => {
      mech?.destroy(); host.innerHTML = V.badgeSVG(id, o); el = host.firstElementChild; el.setAttribute('tabindex', '0');
      mech = V.mech(id, el.querySelector('.b-bay'), { box: [250, 26, 198, 194], interactive: false, idle: false });
      const on = () => { el.classList.add('is-on'); if (!mech.reduced()) mech.act(); }, off = () => el.classList.remove('is-on');
      el.addEventListener('pointerenter', on); el.addEventListener('pointerleave', off); el.addEventListener('focus', on); el.addEventListener('blur', off);
    };
    mount();
    return { get el() { return el; }, get mech() { return mech; }, replay: mount, destroy() { mech.destroy(); host.innerHTML = ''; } };
  };
})(scope);

export const mountPlate = (host, options) => SGVI.badge(UNIT, host, options);
