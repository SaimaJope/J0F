// Circuit field: the backdrop of the ink surfaces.
//
// A seeded board of hairline traces, routed on a 16px grid with 45° chamfered
// bends, drawn once to a static canvas. Light pulses ("current") run along
// the traces on a second canvas; nodes light up as a pulse passes and pulses
// can branch at junctions. The routing knows where the text is: every line
// of text, the form and the hairline rules are measured and kept clear, so
// the board fills the empty space around the copy the way a PCB routes
// around its components.
//
// Plain Canvas 2D, no dependencies. Everything here runs in the browser
// after hydration; the CSS in globals.css (.ink-backdrop) draws the static
// fallback underneath.

export type Rect = {
  x: number;
  y: number;
  w: number;
  h: number;
  /** "display": a line of the big heading; "hair": a hairline rule. */
  kind?: "display" | "hair";
};

/** The grid pitch, in CSS pixels. globals.css uses the same value for the
 *  fallback dot grid, so the dots sit on the trace vertices. */
export const PITCH = 16;

const TINT = "127, 200, 214"; // brand-light, #7fc8d6
const CORE = "214, 242, 247"; // pulse head, brand-light lifted towards white

// ---------------------------------------------------------------------------
// Random numbers: small, fast and seeded, so every visit draws the same board.

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---------------------------------------------------------------------------
// Board model

type Kind = "main" | "bus" | "fine" | "feeder";
type Shape = "pad" | "via" | "junction" | "pin" | "terminal";

interface BoardNode {
  x: number;
  y: number;
  shape: Shape;
  flash: number;
}

interface NodeRef {
  s: number;
  node: BoardNode;
}

interface Trace {
  xs: Float32Array;
  ys: Float32Array;
  cum: Float32Array; // arc length at each vertex
  length: number;
  kind: Kind;
  lw: number;
  alpha: number;
  nodes: NodeRef[]; // sorted by s
  branches: { s: number; trace: number }[];
  parent: { trace: number; s: number } | null;
  group: number; // traces of one bus share a group
  weight: number; // how often a pulse starts here
  box: [number, number, number, number]; // min x, min y, max x, max y
  gaps: [number, number][]; // where a breaker opens the line
  dead: boolean; // pruned after the page under it changed
}

type GlyphShape =
  | { type: "breaker"; x: number; y: number; dx: number; dy: number }
  | { type: "chip"; x: number; y: number; w: number; h: number }
  | { type: "busbar"; x0: number; y0: number; x1: number; y1: number }
  | { type: "connector"; x: number; y: number; w: number; h: number };

/** A symbol on the board, and the traces it belongs to. */
type Glyph = GlyphShape & { refs: number[]; dead?: boolean };

export interface Board {
  traces: Trace[];
  glyphs: Glyph[];
  nodes: BoardNode[];
  groups: number[][]; // group id -> trace indices
}

// Eight directions, clockwise from east. Odd indices are the diagonals.
const DX = [1, 1, 0, -1, -1, -1, 0, 1];
const DY = [0, 1, 1, 1, 0, -1, -1, -1];
const dirOf = (d: number) => ((d % 8) + 8) % 8;

export interface GenOptions {
  width: number;
  height: number;
  keepouts: Rect[];
  seed: number;
  fadeTop: number;
  small: boolean;
  /** How much of the board the first screen shows, from its top, in px. */
  focus?: number;
}

// Margins around the measured text, in px. Routing samples snap to the
// grid, so a line can come up to half a pitch closer than the margin; the
// margins allow for that and for the glow of a passing pulse.
const HARD = 1; // text, form, rules and their margins: nothing may cross
const SOFT = 2; // wider calm zones: generic routing stays out, motifs may not

/** The routing grid with the page's keepouts marked on it. */
function blockGrid(opts: GenOptions) {
  const { width: W, height: H, small } = opts;
  const P = PITCH;
  const C = Math.floor(W / P) + 1;
  const R = Math.floor(H / P) + 1;
  const blocked = new Uint8Array(C * R);
  const padX = small ? 16 : 40;
  const padY = small ? 14 : 26;
  const mark = (x0: number, y0: number, x1: number, y1: number, v: number) => {
    const i0 = Math.max(0, Math.ceil(x0 / P));
    const i1 = Math.min(C - 1, Math.floor(x1 / P));
    const j0 = Math.max(0, Math.ceil(y0 / P));
    const j1 = Math.min(R - 1, Math.floor(y1 / P));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) if (blocked[j * C + i] < v) blocked[j * C + i] = v;
  };
  for (const k of opts.keepouts) {
    // A trace running alongside a hairline rule would read as a second
    // rule, so lines keep well clear of the rules above and below.
    if (k.kind === "hair") mark(k.x - padX, k.y - 64, k.x + k.w + padX, k.y + k.h + 64, SOFT);
    // The ragged right end of a display line is no place for a stub that
    // points at the heading; on phones there is no room to spare for it.
    if (k.kind === "display" && !small) mark(k.x - padX, k.y - padY, k.x + k.w + padX + 120, k.y + k.h + padY, SOFT);
  }
  for (const k of opts.keepouts) mark(k.x - padX, k.y - padY, k.x + k.w + padX, k.y + k.h + padY, HARD);
  return { C, R, blocked };
}

/** Samples a polyline every half pitch; calls back with the grid cell and
 *  stops when the callback returns false. */
function sampleLine(
  xs: ArrayLike<number>,
  ys: ArrayLike<number>,
  visit: (i: number, j: number, n: number) => boolean
) {
  const P = PITCH;
  let n = 0;
  for (let v = 0; v + 1 < xs.length; v++) {
    const x0 = xs[v];
    const y0 = ys[v];
    const len = Math.hypot(xs[v + 1] - x0, ys[v + 1] - y0);
    const steps = Math.max(1, Math.ceil(len / (P / 2)));
    for (let s = v === 0 ? 0 : 1; s <= steps; s++) {
      const t = s / steps;
      const i = Math.round((x0 + (xs[v + 1] - x0) * t) / P);
      const j = Math.round((y0 + (ys[v + 1] - y0) * t) / P);
      if (!visit(i, j, n++)) return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Generation

export function generateBoard(opts: GenOptions): Board {
  const { width: W, height: H, seed, small } = opts;
  const P = PITCH;
  const rnd = mulberry32(seed * 7919 + 17);
  const { C, R, blocked } = blockGrid(opts);
  const occ = new Int32Array(C * R);

  // Where the board wants to be: toward the right and along the bottom,
  // thinning out under the header and toward the text column.
  const weight = (x: number, y: number) => {
    const xr = x / W;
    const yr = y / H;
    let w = small ? 0.3 + 0.7 * smoothstep(0.15, 1, xr) : smoothstep(0.4, 0.94, xr);
    // Along the bottom too, but only toward the right: the left column
    // stays nearly empty.
    w = Math.max(w, 0.6 * smoothstep(0.8, 1, yr) * xr * xr);
    w *= 0.25 + 0.75 * smoothstep(opts.fadeTop * 0.4, opts.fadeTop + 80, y);
    return Math.min(1, Math.max(0.02, w));
  };

  const inGrid = (i: number, j: number) => i >= 0 && j >= 0 && i < C && j < R;

  const rasterize = sampleLine;

  const fits = (lines: Line[], owner: number, ignore: number, ignoreSamples: number) =>
    lines.every((line) =>
      rasterize(line.xs, line.ys, (i, j, n) => {
        if (!inGrid(i, j)) return true;
        if (blocked[j * C + i]) return false;
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const ii = i + di;
            const jj = j + dj;
            if (!inGrid(ii, jj)) continue;
            const o = occ[jj * C + ii];
            if (o === 0 || o === owner) continue;
            if (o === ignore && n < ignoreSamples) continue;
            return false;
          }
        }
        return true;
      })
    );

  const claim = (lines: Line[], owner: number) => {
    for (const line of lines)
      rasterize(line.xs, line.ys, (i, j) => {
        if (inGrid(i, j) && occ[j * C + i] === 0) occ[j * C + i] = owner;
        return true;
      });
  };

  const claimRect = (i0: number, j0: number, i1: number, j1: number, owner: number) => {
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) if (inGrid(i, j)) occ[j * C + i] = owner;
  };

  const rectFree = (i0: number, j0: number, i1: number, j1: number) => {
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        if (!inGrid(i, j)) return false;
        if (blocked[j * C + i] || occ[j * C + i]) return false;
      }
    return true;
  };

  type Line = { xs: number[]; ys: number[] };

  // Offsets a centreline (in px) to the left by `o`, with mitred joins. All
  // angles are multiples of 45°, so the mitres stay short and the lines of
  // a bus keep their spacing through every bend.
  const offsetLine = (xs: number[], ys: number[], o: number): Line => {
    if (o === 0) return { xs: xs.slice(), ys: ys.slice() };
    const n = xs.length;
    const nx: number[] = [];
    const ny: number[] = [];
    for (let v = 0; v + 1 < n; v++) {
      const dx = xs[v + 1] - xs[v];
      const dy = ys[v + 1] - ys[v];
      const l = Math.hypot(dx, dy) || 1;
      nx.push(dy / l);
      ny.push(-dx / l);
    }
    const out: Line = { xs: [], ys: [] };
    for (let v = 0; v < n; v++) {
      let mx: number;
      let my: number;
      if (v === 0) {
        mx = nx[0] * o;
        my = ny[0] * o;
      } else if (v === n - 1) {
        mx = nx[v - 1] * o;
        my = ny[v - 1] * o;
      } else {
        const ax = nx[v - 1] + nx[v];
        const ay = ny[v - 1] + ny[v];
        const al = Math.hypot(ax, ay) || 1;
        const ux = ax / al;
        const uy = ay / al;
        const scale = o / (ux * nx[v - 1] + uy * ny[v - 1]);
        mx = ux * scale;
        my = uy * scale;
      }
      out.xs.push(xs[v] + mx);
      out.ys.push(ys[v] + my);
    }
    return out;
  };

  const linesFor = (pi: number[], pj: number[], count: number, side: number) => {
    const xs = pi.map((i) => i * P);
    const ys = pj.map((j) => j * P);
    const lines: Line[] = [];
    for (let k = 0; k < count; k++) lines.push(offsetLine(xs, ys, k * P * side));
    return lines;
  };

  interface RouteSpec {
    i: number;
    j: number;
    dir: number;
    count: number; // lines in the bus
    side: number; // which side the bus grows to, +1 or -1
    segments: number;
    ortho: [number, number];
    diag: [number, number];
    minCells: number;
    minVerts?: number; // 4 = at least one full bend
    owner: number;
    ignore?: number;
    ignoreSamples?: number;
    persist: number; // 0..1, how willingly the route goes on into thin areas
    floor?: number; // the route stops where the board's weight falls below this
  }

  const randInt = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

  // Routes a centreline: straight runs joined by short 45° runs, never
  // turning more than 90° from where it started, so no U-turns.
  const route = (spec: RouteSpec) => {
    const pi = [spec.i];
    const pj = [spec.j];
    let d = spec.dir;
    let net = 0;
    let lastTurn = 1;
    let cells = 0;
    // A bus needs room for its inner lines to turn.
    const minDiag = Math.max(spec.diag[0], Math.ceil((0.83 * (spec.count - 1)) / Math.SQRT2) + 1);
    const minOrtho = Math.max(2, Math.ceil(0.83 * (spec.count - 1)) + 1);
    for (let seg = 0; seg < spec.segments; seg++) {
      const diag = d % 2 === 1;
      const want = diag
        ? randInt(minDiag, Math.max(minDiag, spec.diag[1]))
        : randInt(Math.max(minOrtho, spec.ortho[0]), Math.max(minOrtho, spec.ortho[1]));
      const floor = diag ? minDiag : minOrtho;
      let placed = 0;
      for (let len = want; len >= floor; len = len > floor ? Math.max(floor, Math.floor(len * 0.62)) : floor - 1) {
        const ci = pi[pi.length - 1] + DX[d] * len;
        const cj = pj[pj.length - 1] + DY[d] * len;
        // A run that would end deep in the calm part of the board is tried
        // shorter, or not at all.
        if (weight(ci * P, cj * P) < (spec.floor ?? 0.12) * 0.5) continue;
        const lines = linesFor([...pi, ci], [...pj, cj], spec.count, spec.side);
        if (fits(lines, spec.owner, spec.ignore ?? -1, spec.ignoreSamples ?? 0)) {
          pi.push(ci);
          pj.push(cj);
          placed = len;
          break;
        }
      }
      if (!placed) break;
      cells += placed;
      const ex = pi[pi.length - 1] * P;
      const ey = pj[pj.length - 1] * P;
      if (!diag && seg > 0 && weight(ex, ey) < (spec.floor ?? 0.12)) break;
      if (!diag && rnd() > spec.persist + (1 - spec.persist) * weight(ex, ey)) break;
      // Next direction.
      if (diag) {
        // Mostly finish the 90° turn; sometimes jog back to the old heading.
        const sign = rnd() < 0.8 ? lastTurn : -lastTurn;
        if (Math.abs(net + sign) > 2) d = dirOf(d - sign);
        else d = dirOf(d + sign);
        net += Math.abs(net + sign) > 2 ? -sign : sign;
      } else {
        const options = [1, -1].filter((s) => Math.abs(net + 2 * s) <= 2 || Math.abs(net + s) <= 2);
        if (!options.length) break;
        // Lean toward the denser side of the board.
        const scores = options.map((s) => {
          const nd = dirOf(d + 2 * s);
          return weight(ex + DX[nd] * 8 * P, ey + DY[nd] * 8 * P) + 0.05;
        });
        const total = scores.reduce((a, b) => a + b, 0);
        const sign = rnd() * total < scores[0] ? options[0] : options[options.length - 1];
        d = dirOf(d + sign);
        net += sign;
        lastTurn = sign;
      }
    }
    // A route never ends on a diagonal.
    if (pi.length > 2 && isDiagonalEnd(pi, pj)) {
      pi.pop();
      pj.pop();
    }
    if (pi.length < (spec.minVerts ?? 2) || cells < spec.minCells) return null;
    return { pi, pj, lines: linesFor(pi, pj, spec.count, spec.side) };
  };

  const isDiagonalEnd = (pi: number[], pj: number[]) => {
    const n = pi.length;
    return pi[n - 1] !== pi[n - 2] && pj[n - 1] !== pj[n - 2];
  };

  // -------------------------------------------------------------------------
  const traces: Trace[] = [];
  const glyphs: Glyph[] = [];
  const nodes: BoardNode[] = [];
  const groups: number[][] = [];
  let nextOwner = 1;

  const makeNode = (x: number, y: number, shape: Shape) => {
    const node: BoardNode = { x, y, shape, flash: 0 };
    nodes.push(node);
    return node;
  };

  const onCanvas = (x: number, y: number) => x > 2 && y > 2 && x < W - 2 && y < H - 2;

  const addTrace = (line: Line, kind: Kind, group: number, parent: Trace["parent"]) => {
    const n = line.xs.length;
    const cum = new Float32Array(n);
    for (let v = 1; v < n; v++)
      cum[v] = cum[v - 1] + Math.hypot(line.xs[v] - line.xs[v - 1], line.ys[v] - line.ys[v - 1]);
    const style =
      kind === "main"
        ? { lw: 1.25, alpha: 0.42, weight: 3.2 }
        : kind === "feeder"
          ? { lw: 1, alpha: 0.34, weight: 2.2 }
          : kind === "bus"
            ? { lw: 1, alpha: 0.28, weight: 1.1 }
            : { lw: 1, alpha: 0.23, weight: 0.8 };
    const trace: Trace = {
      xs: Float32Array.from(line.xs),
      ys: Float32Array.from(line.ys),
      cum,
      length: cum[n - 1],
      kind,
      lw: style.lw,
      alpha: style.alpha,
      nodes: [],
      branches: [],
      parent,
      group,
      weight: style.weight * Math.min(2, 0.5 + cum[n - 1] / 400),
      box: [Math.min(...line.xs), Math.min(...line.ys), Math.max(...line.xs), Math.max(...line.ys)],
      gaps: [],
      dead: false
    };
    traces.push(trace);
    groups[group] = groups[group] ?? [];
    groups[group].push(traces.length - 1);
    return trace;
  };

  const addNode = (trace: Trace, s: number, node: BoardNode) => {
    trace.nodes.push({ s, node });
    trace.nodes.sort((a, b) => a.s - b.s);
  };

  // Finishes a routed bus: the traces and their terminals. A bus of two or
  // more lines that starts or ends inside the board does so in a connector
  // frame, so no bus just stops in the air.
  const commit = (
    r: { pi: number[]; pj: number[]; lines: Line[] },
    kind: Kind,
    owner: number,
    startShape: Shape | null,
    endStyle: "auto" | "via" | "terminal" | "none"
  ) => {
    claim(r.lines, owner);
    const group = groups.length;
    groups.push([]);
    const made: Trace[] = [];
    const first = traces.length;
    const count = r.lines.length;
    for (const line of r.lines) {
      const t = addTrace(line, kind, group, null);
      made.push(t);
      const x0 = line.xs[0];
      const y0 = line.ys[0];
      if (startShape && onCanvas(x0, y0)) addNode(t, 0, makeNode(x0, y0, startShape));
      const xn = line.xs[line.xs.length - 1];
      const yn = line.ys[line.ys.length - 1];
      if (onCanvas(xn, yn) && endStyle !== "none") {
        const shape: Shape = endStyle === "terminal" ? "terminal" : endStyle === "via" || count === 1 ? "via" : "pad";
        addNode(t, t.length, makeNode(xn, yn, shape));
      }
    }
    const refs = made.map((_, k) => first + k);
    // Vias at a few bends of single traces.
    if (count === 1 && kind !== "main") {
      const t = made[0];
      for (let v = 1; v < t.xs.length - 1; v++)
        if (rnd() < 0.18 && onCanvas(t.xs[v], t.ys[v])) addNode(t, t.cum[v], makeNode(t.xs[v], t.ys[v], "via"));
    }
    const frame = (pts: { x: number; y: number }[]) => {
      if (!pts.every((e) => onCanvas(e.x, e.y))) return;
      const minX = Math.min(...pts.map((e) => e.x));
      const maxX = Math.max(...pts.map((e) => e.x));
      const minY = Math.min(...pts.map((e) => e.y));
      const maxY = Math.max(...pts.map((e) => e.y));
      glyphs.push({ type: "connector", x: minX - 6, y: minY - 6, w: maxX - minX + 12, h: maxY - minY + 12, refs });
    };
    if (count >= 2 && endStyle === "auto") frame(r.lines.map((l) => ({ x: l.xs[l.xs.length - 1], y: l.ys[l.ys.length - 1] })));
    if (count >= 2 && startShape === "pad") frame(r.lines.map((l) => ({ x: l.xs[0], y: l.ys[0] })));
    return made;
  };

  const area = (W * H) / (1440 * 820);
  const scale = Math.max(0.35, Math.min(1.6, area)) * (small ? 0.8 : 1);

  // Picks a free grid point, favouring the dense side of the board.
  const pickPoint = (sharp = 1.6) => {
    for (let tries = 0; tries < 400; tries++) {
      const i = randInt(1, C - 2);
      const j = randInt(1, R - 2);
      if (blocked[j * C + i]) continue;
      if (!rectFree(i - 1, j - 1, i + 1, j + 1)) continue;
      const w = weight(i * P, j * P);
      if (w < 0.15 || rnd() > Math.pow(w, sharp)) continue;
      return { i, j };
    }
    return null;
  };

  // A heading for a route that starts at (i, j): toward the open side.
  const pickDir = (i: number, j: number) => {
    const ds = [0, 2, 4, 6];
    const scores = ds.map((d) => {
      let free = 0;
      for (let k = 1; k <= 6; k++) {
        const ii = i + DX[d] * k;
        const jj = j + DY[d] * k;
        if (!inGrid(ii, jj) || blocked[jj * C + ii] || occ[jj * C + ii]) break;
        free++;
      }
      return free * (weight((i + DX[d] * 6) * P, (j + DY[d] * 6) * P) + 0.1);
    });
    const total = scores.reduce((a, b) => a + b, 0);
    if (total <= 0) return -1;
    let x = rnd() * total;
    for (let k = 0; k < 4; k++) {
      x -= scores[k];
      if (x <= 0) return ds[k];
    }
    return ds[3];
  };

  // 1. Components: a few chip footprints, placed first so the routing has
  //    something to come from.
  const chipCount = small ? 1 : Math.round(1 + rnd() * 1.2 * scale);
  for (let c = 0; c < chipCount; c++) {
    for (let tries = 0; tries < 60; tries++) {
      const p = pickPoint(2.2);
      if (!p) break;
      const cw = randInt(3, 5);
      const ch = randInt(2, 4);
      if (!rectFree(p.i - 3, p.j - 3, p.i + cw + 3, p.j + ch + 3)) continue;
      // On a phone the one chip belongs on the first screen, if it fits.
      if (small && opts.focus && tries < 45 && (p.j + ch + 2) * P > opts.focus) continue;
      const owner = nextOwner++;
      claimRect(p.i, p.j, p.i + cw, p.j + ch, owner);
      const chip: Glyph = { type: "chip", x: p.i * P, y: p.j * P, w: cw * P, h: ch * P, refs: [] };
      glyphs.push(chip);
      // Pins along the two long sides, each side leaving as a bus.
      const horizontal = cw >= ch;
      const sides = horizontal ? [6, 2] : [4, 0];
      for (const sd of sides) {
        const pins = horizontal ? cw - 1 : ch - 1;
        const count = Math.min(pins, randInt(2, 4));
        const first = randInt(1, Math.max(1, pins - count + 1));
        // Start one cell out from the body, on the first pin.
        const si = horizontal ? p.i + first : sd === 0 ? p.i + cw + 1 : p.i - 1;
        const sj = horizontal ? (sd === 2 ? p.j + ch + 1 : p.j - 1) : p.j + first;
        // Lines of the bus spread toward +x (horizontal) or +y (vertical).
        const side = sd === 6 || sd === 0 ? -1 : 1;
        const r = route({
          i: si,
          j: sj,
          dir: sd,
          count,
          side,
          segments: randInt(2, 4),
          ortho: [3, 12],
          diag: [1, 3],
          minCells: 3,
          owner,
          persist: 0.5
        });
        if (!r) continue;
        const made = commit(r, "bus", owner, "pin", "auto");
        // The pin stub between body and the first grid point.
        for (const t of made) {
          chip.refs.push(traces.indexOf(t));
          const bx = horizontal ? t.xs[0] : sd === 0 ? (p.i + cw) * P : p.i * P;
          const by = horizontal ? (sd === 2 ? (p.j + ch) * P : p.j * P) : t.ys[0];
          prepend(t, bx, by);
        }
      }
      break;
    }
  }

  function prepend(t: Trace, x: number, y: number) {
    const add = Math.hypot(t.xs[0] - x, t.ys[0] - y);
    const xs = new Float32Array(t.xs.length + 1);
    const ys = new Float32Array(t.ys.length + 1);
    const cum = new Float32Array(t.cum.length + 1);
    xs[0] = x;
    ys[0] = y;
    xs.set(t.xs, 1);
    ys.set(t.ys, 1);
    for (let v = 0; v < t.cum.length; v++) cum[v + 1] = t.cum[v] + add;
    t.xs = xs;
    t.ys = ys;
    t.cum = cum;
    t.length += add;
    t.box = [Math.min(t.box[0], x), Math.min(t.box[1], y), Math.max(t.box[2], x), Math.max(t.box[3], y)];
    for (const n of t.nodes) n.s += add;
    for (const b of t.branches) b.s += add;
  }

  // 2. A busbar with feeders, drawn like a single-line diagram: a heavy bar
  //    near the right edge, feeders leaving it through breakers.
  if (!small) {
    for (let tries = 0; tries < 50; tries++) {
      const len = randInt(5, 8);
      const i = C - randInt(3, 6);
      const j = randInt(Math.ceil(R * 0.25), Math.floor(R * 0.85) - len);
      if (!rectFree(i - 1, j - 1, i + 1, j + len + 1)) continue;
      if (weight(i * P, j * P) < 0.5) continue;
      // Room for at least two feeders to leave it, so a failed bar leaves
      // no stray lines behind.
      let room = 0;
      for (let k = 1; k < len; k += 2) if (rectFree(i - 6, j + k, i - 1, j + k)) room++;
      if (room < 2) continue;
      const owner = nextOwner++;
      claimRect(i, j, i, j + len, owner);
      const breakers: Glyph[] = [];
      const feederRefs: number[] = [];
      let feeders = 0;
      for (let k = 1; k < len; k += 2) {
        const r = route({
          i,
          j: j + k,
          dir: 4,
          count: 1,
          side: 1,
          segments: randInt(1, 3),
          ortho: [5, 16],
          diag: [1, 3],
          minCells: 5,
          owner: nextOwner,
          ignore: owner,
          ignoreSamples: 5,
          persist: 0.6
        });
        if (!r) continue;
        const fo = nextOwner++;
        const [t] = commit(r, "feeder", fo, null, "auto");
        feederRefs.push(traces.length - 1);
        addNode(t, 0, makeNode(t.xs[0], t.ys[0], "junction"));
        if (t.cum.length > 1 && t.cum[1] > 4 * P) {
          breakers.push({ type: "breaker", x: t.xs[0] - 2 * P, y: t.ys[0], dx: -1, dy: 0, refs: [traces.length - 1] });
          t.gaps.push([2 * P + 3, 4 * P - 1]);
        }
        feeders++;
      }
      if (feeders >= 2) {
        glyphs.push({ type: "busbar", x0: i * P, y0: j * P, x1: i * P, y1: (j + len) * P, refs: feederRefs }, ...breakers);
        break;
      }
      // Too few feeders to read as a board: the feeders stay as plain lines,
      // the bar goes.
      for (let jj = j; jj <= j + len; jj++) if (occ[jj * C + i] === owner) occ[jj * C + i] = 0;
      for (const t of traces) if (t.kind === "feeder" && t.nodes[0]?.node.shape === "junction" && t.xs[0] === i * P) t.kind = "fine";
    }
  }

  // A breaker on the first long straight of a line inside the board, `from`
  // cells in from where the straight enters the board.
  function addBreaker(t: Trace, index: number, from: number) {
    for (let v = 0; v + 1 < t.xs.length; v++) {
      const dx = t.xs[v + 1] - t.xs[v];
      const dy = t.ys[v + 1] - t.ys[v];
      const len = Math.hypot(dx, dy);
      if ((dx !== 0 && dy !== 0) || len < (from + 4) * P) continue;
      const ux = dx / len;
      const uy = dy / len;
      let s = from;
      let bx = t.xs[v] + ux * s * P;
      let by = t.ys[v] + uy * s * P;
      // At least `from - 1` cells clear of the board's edge.
      while (!onCanvas(bx - ux * (from - 1) * P, by - uy * (from - 1) * P) && s < len / P - 3) {
        s++;
        bx = t.xs[v] + ux * s * P;
        by = t.ys[v] + uy * s * P;
      }
      if (onCanvas(bx, by) && onCanvas(bx + ux * 2 * P, by + uy * 2 * P)) {
        glyphs.push({ type: "breaker", x: bx, y: by, dx: ux, dy: uy, refs: [index] });
        const g0 = t.cum[v] + s * P;
        t.gaps.push([g0 + 3, g0 + 2 * P - 1]);
      }
      return;
    }
  }

  // 2b. Phones: the gutter between the heading and the rule under it gets
  //     one designed line, a feeder from the right edge through a breaker
  //     to a terminal, so the first screen has a clear piece of the board.
  if (small) {
    for (const hair of opts.keepouts) {
      if (hair.kind !== "hair") continue;
      const above = opts.keepouts.filter((k) => k.kind === "display" && k.y + k.h <= hair.y && hair.y - (k.y + k.h) < 96);
      if (!above.length) continue;
      const top = Math.max(...above.map((k) => k.y + k.h));
      // The free rows of the gutter; the one nearest its middle.
      let best = -1;
      let bestRun = 0;
      for (let j = Math.ceil(top / P); j * P < hair.y; j++) {
        let run = 0;
        for (let i = C - 1; i >= 0 && blocked[j * C + i] !== HARD && !occ[j * C + i]; i--) run++;
        const mid = Math.abs(j * P - (top + hair.y) / 2);
        if (run >= 8 && (best < 0 || mid < Math.abs(best * P - (top + hair.y) / 2))) {
          best = j;
          bestRun = run;
        }
      }
      if (best < 0) continue;
      const len = Math.min(bestRun, Math.max(8, Math.round(C * 0.48)));
      const owner = nextOwner++;
      const line = { pi: [C + 1, C - len], pj: [best, best], lines: [] as Line[] };
      line.lines = linesFor(line.pi, line.pj, 1, 1);
      const [t] = commit(line, "main", owner, null, "terminal");
      addBreaker(t, traces.length - 1, 2);
      break;
    }
  }

  // 3. Main lines: long, few turns, entering from the right edge or the
  //    bottom.
  const mains = small ? 2 : Math.round(2 + 1.2 * scale);
  for (let m = 0, tries = 0; m < mains && tries < 80; tries++) {
    const fromRight = m === 0 || rnd() < 0.6;
    const i = fromRight ? C + 1 : randInt(Math.floor(C * 0.45), C - 2);
    const j = fromRight ? randInt(Math.ceil(R * 0.2), R - 2) : R + 1;
    const owner = nextOwner++;
    const r = route({
      i,
      j,
      dir: fromRight ? 4 : 6,
      count: 1,
      side: 1,
      segments: randInt(3, 5),
      ortho: [6, 26],
      diag: [1, 4],
      minCells: 16,
      minVerts: 4,
      owner,
      persist: 0.8,
      floor: 0.04
    });
    if (!r) continue;
    const [t] = commit(r, "main", owner, null, "terminal");
    if (rnd() < 0.7) addBreaker(t, traces.length - 1, 3);
    m++;
  }

  // 4. Buses: two to five traces running together, from the board edges.
  const buses = small ? 4 : Math.round(8 * scale);
  for (let b = 0, tries = 0; b < buses && tries < 220; tries++) {
    const edge = rnd();
    let i: number;
    let j: number;
    let dir: number;
    if (edge < 0.55) {
      i = C + 1;
      j = randInt(Math.ceil(R * 0.15), R - 3);
      dir = 4;
    } else if (edge < 0.85) {
      i = randInt(Math.floor(C * (small ? 0.1 : 0.5)), C - 4);
      j = R + 1;
      dir = 6;
    } else {
      const p = pickPoint();
      if (!p) continue;
      i = p.i;
      j = p.j;
      dir = pickDir(i, j);
      if (dir < 0) continue;
    }
    const count = randInt(2, small ? 3 : 5);
    const owner = nextOwner++;
    const r = route({
      i,
      j,
      dir,
      count,
      side: rnd() < 0.5 ? 1 : -1,
      segments: randInt(3, 5),
      ortho: [5, 20],
      diag: [1, 4],
      minCells: 14,
      minVerts: 4,
      owner,
      persist: 0.7
    });
    if (!r) continue;
    commit(r, "bus", owner, edge >= 0.85 ? "pad" : null, "auto");
    b++;
  }

  // 5. Fine traces between terminals, and branches off the lines already
  //    laid, joined with a junction.
  const fines = small ? 14 : Math.round(20 * scale);
  for (let f = 0, tries = 0; f < fines && tries < fines * 8; tries++) {
    const branch = traces.length > 0 && rnd() < 0.62;
    if (branch) {
      const candidates = traces
        .map((t, index) => ({ t, index }))
        .filter(({ t }) => t.kind !== "bus" && t.length > 6 * P);
      if (!candidates.length) continue;
      const { t, index } = candidates[Math.floor(rnd() * candidates.length)];
      // A grid point on an orthogonal run, away from its ends.
      const v = Math.floor(rnd() * (t.xs.length - 1));
      const dx = t.xs[v + 1] - t.xs[v];
      const dy = t.ys[v + 1] - t.ys[v];
      if (dx !== 0 && dy !== 0) continue;
      const len = Math.hypot(dx, dy) / P;
      if (len < 4) continue;
      const k = randInt(2, Math.floor(len) - 2);
      const ux = dx / (len * P);
      const uy = dy / (len * P);
      const bx = Math.round((t.xs[v] + ux * k * P) / P);
      const by = Math.round((t.ys[v] + uy * k * P) / P);
      if (!onCanvas(bx * P, by * P)) continue;
      // Trees only where the board is meant to be dense.
      if (weight(bx * P, by * P) < 0.3) continue;
      // Perpendicular to the run.
      const base = ux !== 0 ? (rnd() < 0.5 ? 2 : 6) : rnd() < 0.5 ? 0 : 4;
      const parentOwner = inGrid(bx, by) ? occ[by * C + bx] : 0;
      const owner = nextOwner++;
      const r = route({
        i: bx,
        j: by,
        dir: base,
        count: 1,
        side: 1,
        segments: randInt(1, 4),
        ortho: [3, 10],
        diag: [1, 3],
        minCells: 5,
        owner,
        ignore: parentOwner,
        ignoreSamples: 4,
        persist: 0.3
      });
      if (!r) continue;
      const [bt] = commit(r, "fine", owner, null, "auto");
      const s = t.cum[v] + k * P;
      const junction = makeNode(bx * P, by * P, "junction");
      addNode(bt, 0, junction);
      addNode(t, s, junction);
      bt.parent = { trace: index, s };
      t.branches.push({ s, trace: traces.length - 1 });
      t.branches.sort((a, b) => a.s - b.s);
      f++;
    } else {
      const p = pickPoint();
      if (!p) continue;
      const dir = pickDir(p.i, p.j);
      if (dir < 0) continue;
      const owner = nextOwner++;
      const r = route({
        i: p.i,
        j: p.j,
        dir,
        count: rnd() < 0.25 ? 2 : 1,
        side: rnd() < 0.5 ? 1 : -1,
        segments: randInt(3, 5),
        ortho: [3, 12],
        diag: [1, 3],
        minCells: 8,
        minVerts: 4,
        owner,
        persist: 0.5
      });
      if (!r) continue;
      commit(r, "fine", owner, rnd() < 0.5 ? "via" : "pad", "auto");
      f++;
    }
  }

  return { traces, glyphs, nodes, groups };
}

/** Fits an existing board to a section whose height changed while its
 *  width did not (a form message appeared, a textarea was resized), so the
 *  drawing stays the same: the part of the board below the change moves
 *  with the content there, the traces the content now covers go, together
 *  with what hangs off them, and the lines that ran off the bottom edge
 *  follow it. Returns the share of the trace length that went, and the
 *  traces that changed, whose current has to go too. */
export function adaptBoard(board: Board, opts: GenOptions, oldHeight: number, oldKeepouts: Rect[]) {
  const { C, R, blocked } = blockGrid(opts);
  const ts = board.traces;
  const changed = new Set<number>();
  const dh = opts.height - oldHeight;

  // Where the page changed: the top of the first keepout that is new or
  // has moved. Families of traces (a line and its branches) wholly below
  // it move down with the content.
  const same = (a: Rect, b: Rect) =>
    Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.w - b.w) < 1 && Math.abs(a.h - b.h) < 1;
  let split = Infinity;
  for (const k of opts.keepouts) if (!oldKeepouts.some((o) => same(o, k))) split = Math.min(split, k.y);
  const moved = new Set<number>();
  if (dh !== 0 && split < Infinity) {
    const rootOf = (i: number): number => {
      const p = ts[i].parent;
      return p ? rootOf(p.trace) : i;
    };
    const top = new Map<number, number>();
    ts.forEach((t, i) => {
      const r = rootOf(i);
      top.set(r, Math.min(top.get(r) ?? Infinity, t.box[1]));
    });
    const nodes = new Set<BoardNode>();
    ts.forEach((t, i) => {
      if (t.dead || (top.get(rootOf(i)) ?? 0) < split - 32) return;
      moved.add(i);
      changed.add(i);
      for (let v = 0; v < t.ys.length; v++) t.ys[v] += dh;
      t.box[1] += dh;
      t.box[3] += dh;
      for (const ref of t.nodes) nodes.add(ref.node);
    });
    for (const n of nodes) n.y += dh;
    for (const g of board.glyphs) {
      if (g.dead) continue;
      const gy = g.type === "busbar" ? g.y0 : g.y;
      const refsMoved = g.refs.length ? g.refs.every((i) => moved.has(i)) : gy >= split - 32;
      if (!refsMoved) {
        if (g.refs.some((i) => moved.has(i))) g.dead = true;
        continue;
      }
      if (g.type === "busbar") {
        g.y0 += dh;
        g.y1 += dh;
      } else g.y += dh;
    }
  }
  const kill = (i: number) => {
    const t = ts[i];
    if (!t || t.dead) return;
    t.dead = true;
    changed.add(i);
    for (const b of t.branches) kill(b.trace);
  };
  const covered = (xs: ArrayLike<number>, ys: ArrayLike<number>) =>
    !sampleLine(xs, ys, (i, j) => !(i >= 0 && j >= 0 && i < C && j < R && blocked[j * C + i] === HARD));
  ts.forEach((t, i) => {
    if (!t.dead && covered(t.xs, t.ys)) kill(i);
  });
  for (const g of board.glyphs) {
    if (g.dead) continue;
    let box: Rect | null = null;
    if (g.type === "chip") box = { x: g.x, y: g.y, w: g.w, h: g.h };
    if (g.type === "busbar") box = { x: g.x0, y: g.y0, w: 0, h: g.y1 - g.y0 };
    if (box && covered([box.x, box.x + box.w, box.x + box.w, box.x], [box.y, box.y, box.y + box.h, box.y + box.h])) {
      g.dead = true;
      g.refs.forEach(kill);
    }
  }
  for (const g of board.glyphs) {
    if (g.dead) continue;
    const gone = g.refs.filter((i) => ts[i]?.dead).length;
    if (g.type === "busbar" ? gone === g.refs.length : g.type !== "chip" && gone > 0) g.dead = true;
  }

  // Lines that left through the bottom edge go on to the new one.
  if (dh > 0) {
    ts.forEach((t, i) => {
      if (t.dead || moved.has(i)) return;
      const n = t.xs.length;
      if (n < 2) return;
      if (t.ys[n - 1] >= oldHeight && t.xs[n - 1] === t.xs[n - 2] && t.ys[n - 1] > t.ys[n - 2]) {
        t.ys[n - 1] += dh;
        t.cum[n - 1] += dh;
        t.length += dh;
        t.box[3] = Math.max(t.box[3], t.ys[n - 1]);
        changed.add(i);
      }
      if (t.ys[0] >= oldHeight && t.xs[0] === t.xs[1] && t.ys[0] > t.ys[1]) {
        t.ys[0] += dh;
        for (let v = 1; v < n; v++) t.cum[v] += dh;
        t.length += dh;
        t.box[3] = Math.max(t.box[3], t.ys[0]);
        for (const ref of t.nodes) ref.s += dh;
        for (const b of t.branches) b.s += dh;
        for (const g of t.gaps) {
          g[0] += dh;
          g[1] += dh;
        }
        for (const b of t.branches) {
          const child = ts[b.trace];
          if (child.parent) child.parent.s += dh;
        }
        changed.add(i);
      }
    });
  }

  // Only the terminals of the traces still there.
  const live = new Set<BoardNode>();
  for (const t of ts) if (!t.dead) for (const ref of t.nodes) live.add(ref.node);
  board.nodes = board.nodes.filter((n) => live.has(n));

  let total = 0;
  let gone = 0;
  for (const t of ts) {
    total += t.length;
    if (t.dead) gone += t.length;
  }
  return { removed: total ? gone / total : 0, changed };
}

// ---------------------------------------------------------------------------
// Drawing

function strokeTrace(ctx: CanvasRenderingContext2D, t: Trace, from = 0, to = t.length) {
  ctx.beginPath();
  let started = false;
  const n = t.xs.length;
  for (let v = 0; v < n; v++) {
    const s = t.cum[v];
    if (s < from) continue;
    if (!started) {
      const p = pointAt(t, from);
      ctx.moveTo(p.x, p.y);
      started = true;
    }
    if (s >= to) break;
    ctx.lineTo(t.xs[v], t.ys[v]);
  }
  const end = pointAt(t, to);
  if (!started) {
    const p = pointAt(t, from);
    ctx.moveTo(p.x, p.y);
  }
  ctx.lineTo(end.x, end.y);
  ctx.stroke();
}

function pointAt(t: Trace, s: number) {
  const n = t.xs.length;
  if (s <= 0) return { x: t.xs[0], y: t.ys[0] };
  if (s >= t.length) return { x: t.xs[n - 1], y: t.ys[n - 1] };
  // Binary search for the segment.
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t.cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const seg = t.cum[hi] - t.cum[lo] || 1;
  const k = (s - t.cum[lo]) / seg;
  return { x: t.xs[lo] + (t.xs[hi] - t.xs[lo]) * k, y: t.ys[lo] + (t.ys[hi] - t.ys[lo]) * k };
}

function drawNodeShape(
  ctx: CanvasRenderingContext2D,
  n: BoardNode,
  color: string | CanvasGradient,
  bright = false
) {
  const { x, y } = n;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  switch (n.shape) {
    case "pad":
      ctx.fillRect(x - 2.5, y - 2.5, 5, 5);
      break;
    case "pin":
      ctx.fillRect(x - 2, y - 2, 4, 4);
      break;
    case "junction":
      ctx.fillRect(x - 2, y - 2, 4, 4);
      break;
    case "via":
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 3.5, y - 3.5, 7, 7);
      if (bright) ctx.fillRect(x - 1, y - 1, 2, 2);
      break;
    case "terminal":
      ctx.lineWidth = 1;
      ctx.strokeRect(x - 4.5, y - 4.5, 9, 9);
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      break;
  }
}

const f1 = (n: number) => (Math.round(n * 10) / 10).toString();

// Path data for the part of a trace between two arc lengths.
function pathOf(t: Trace, from: number, to: number) {
  const a = pointAt(t, from);
  let d = `M${f1(a.x)} ${f1(a.y)}`;
  for (let v = 0; v < t.xs.length; v++) {
    if (t.cum[v] <= from) continue;
    if (t.cum[v] >= to) break;
    d += `L${f1(t.xs[v])} ${f1(t.ys[v])}`;
  }
  const b = pointAt(t, to);
  return d + `L${f1(b.x)} ${f1(b.y)}`;
}

const square = (x: number, y: number, size: number) =>
  `M${f1(x - size / 2)} ${f1(y - size / 2)}h${size}v${size}h${-size}z`;

/** The board as SVG markup: traces, terminals and the few symbols. It is
 *  drawn once and stays still, so it lives in the page's own paint rather
 *  than in a canvas the compositor has to carry every frame. */
export function boardSvg(board: Board, width: number, height: number, ink: string, nudge: number) {
  const strokes = new Map<string, string>(); // "width|alpha" -> path data
  const add = (lw: number, alpha: number, d: string) => {
    const key = `${lw}|${alpha}`;
    strokes.set(key, (strokes.get(key) ?? "") + d);
  };
  for (const t of board.traces) {
    if (t.dead) continue;
    let from = 0;
    for (const [g0, g1] of [...t.gaps].sort((a, b) => a[0] - b[0])) {
      if (g0 > from) add(t.lw, t.alpha, pathOf(t, from, g0));
      from = g1;
    }
    if (from < t.length) add(t.lw, t.alpha, pathOf(t, from, t.length));
  }
  const fills = new Map<number, string>(); // alpha -> path data
  const fill = (alpha: number, d: string) => fills.set(alpha, (fills.get(alpha) ?? "") + d);
  let chips = "";
  for (const g of board.glyphs) {
    if (g.dead) continue;
    switch (g.type) {
      case "chip": {
        const inset = Math.round(Math.min(g.w, g.h) * 0.28);
        chips += `<rect x="${g.x + 0.5}" y="${g.y + 0.5}" width="${g.w - 1}" height="${g.h - 1}" fill="${ink}" stroke="rgba(${TINT},0.34)"/>`;
        add(1, 0.16, `M${g.x + inset + 0.5} ${g.y + inset + 0.5}h${g.w - inset * 2 - 1}v${g.h - inset * 2 - 1}h${-(g.w - inset * 2 - 1)}z`);
        // Pin 1: a small square, the logo's own unit.
        fill(0.4, `M${g.x + 5} ${g.y + 5}h4v4h-4z`);
        break;
      }
      case "busbar":
        add(3, 0.42, `M${g.x0} ${g.y0 - 4}L${g.x1} ${g.y1 + 4}`);
        break;
      case "connector":
        add(1, 0.22, `M${g.x + 0.5} ${g.y + 0.5}h${g.w - 1}v${g.h - 1}h${-(g.w - 1)}z`);
        break;
      case "breaker": {
        // The switch blade, lifted off the line, and the breaker's cross at
        // the fixed contact.
        const L = 2 * PITCH;
        const nx = -g.dy;
        const ny = g.dx;
        add(1.25, 0.5, `M${f1(g.x)} ${f1(g.y)}L${f1(g.x + g.dx * (L - 2) + nx * 11)} ${f1(g.y + g.dy * (L - 2) + ny * 11)}`);
        const cx = g.x + g.dx * L;
        const cy = g.y + g.dy * L;
        add(1, 0.5, `M${f1(cx - 3)} ${f1(cy - 3)}l6 6M${f1(cx + 3)} ${f1(cy - 3)}l-6 6`);
        fill(0.5, square(g.x, g.y, 4));
        break;
      }
    }
  }
  let vias = "";
  let terminals = "";
  for (const n of board.nodes) {
    if (n.shape === "via") vias += square(n.x, n.y, 7);
    else if (n.shape === "terminal") {
      // The logo's unit: a square in a square.
      terminals += square(n.x, n.y, 9);
      fill(0.6, square(n.x, n.y, 3));
    } else fill(n.shape === "junction" ? 0.5 : 0.46, square(n.x, n.y, n.shape === "pad" ? 5 : 4));
  }
  if (terminals) add(1, 0.5, terminals);
  if (vias) add(1, 0.42, vias);
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" stroke-linejoin="miter" stroke-miterlimit="4"><g transform="translate(${nudge} ${nudge})">`;
  for (const [key, d] of strokes) {
    const [lw, alpha] = key.split("|");
    out += `<path d="${d}" stroke="rgba(${TINT},${alpha})" stroke-width="${lw}"/>`;
  }
  out += chips;
  for (const [alpha, d] of fills) out += `<path d="${d}" fill="rgba(${TINT},${alpha})"/>`;
  return out + "</g></svg>";
}

/** The area the board covers, with room for the glow of its current. */
export function boardBounds(board: Board, width: number, height: number, margin: number) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const t of board.traces) {
    if (t.dead) continue;
    x0 = Math.min(x0, t.box[0]);
    y0 = Math.min(y0, t.box[1]);
    x1 = Math.max(x1, t.box[2]);
    y1 = Math.max(y1, t.box[3]);
  }
  if (x0 > x1) return { x: 0, y: 0, w: 0, h: 0 };
  const x = Math.max(0, Math.floor(x0 - margin));
  const y = Math.max(0, Math.floor(y0 - margin));
  return { x, y, w: Math.min(width, Math.ceil(x1 + margin)) - x, h: Math.min(height, Math.ceil(y1 + margin)) - y };
}

// ---------------------------------------------------------------------------
// Current

interface Pulse {
  trace: number;
  s: number;
  dir: 1 | -1;
  speed: number;
  tail: number;
  life: number; // 0..1 fade in at birth
  dying: boolean;
  fade: number; // 1..0 once the head has stopped
  delay: number; // seconds before it starts
  gen: number; // branching depth
}

export interface FieldState {
  board: Board;
  pulses: Pulse[];
  lit: BoardNode[];
  spawnClock: number;
  busClock: number; // until the next time a whole bus carries current
  fillClock: number;
  rnd: () => number;
  maxPulses: number;
  rate: number; // random starts per second, on top of the steady minimum
  minLive: number; // pulses that should always be running in view
  /** The part of the board on screen, top and bottom, in board px. */
  view: [number, number];
}

export function createState(board: Board, seed: number, small: boolean): FieldState {
  return {
    board,
    pulses: [],
    lit: [],
    spawnClock: 0.3,
    busClock: 1.2,
    fillClock: 0,
    rnd: mulberry32(seed * 31 + 5),
    maxPulses: small ? 12 : 26,
    rate: small ? 0.8 : 1,
    minLive: small ? 4 : 5,
    view: [-Infinity, Infinity]
  };
}

/** Drops the current on traces that changed under it (see adaptBoard). */
export function forgetTraces(st: FieldState, changed: Set<number>) {
  st.pulses = st.pulses.filter((p) => !changed.has(p.trace));
}

const inView = (st: FieldState, t: Trace) => !t.dead && t.box[3] > st.view[0] + 8 && t.box[1] < st.view[1] - 8;

// Current starts mostly where it can be seen.
function pickTrace(st: FieldState) {
  const ts = st.board.traces;
  const w = (t: Trace) => (t.dead ? 0 : t.weight * (inView(st, t) ? 1 : 0.06));
  let total = 0;
  for (const t of ts) total += w(t);
  if (total <= 0) return -1;
  let x = st.rnd() * total;
  for (let i = 0; i < ts.length; i++) {
    x -= w(ts[i]);
    if (x <= 0) return i;
  }
  return ts.length - 1;
}

function newPulse(st: FieldState, trace: number, s: number, dir: 1 | -1, delay = 0, gen = 0): Pulse {
  const t = st.board.traces[trace];
  const main = t.kind === "main" || t.kind === "feeder";
  return {
    trace,
    s,
    dir,
    speed: (main ? 230 : 170) + st.rnd() * 110,
    tail: main ? 160 + st.rnd() * 60 : t.kind === "bus" ? 130 + st.rnd() * 50 : 90 + st.rnd() * 40,
    life: 0,
    dying: false,
    fade: 1,
    delay,
    gen
  };
}

export function spawn(st: FieldState) {
  if (!st.board.traces.length || st.pulses.length >= st.maxPulses) return;
  const index = pickTrace(st);
  if (index < 0) return;
  const t = st.board.traces[index];
  // Current mostly flows from where a trace comes from: the board edge, a
  // pin, the busbar.
  const dir: 1 | -1 = st.rnd() < 0.8 ? 1 : -1;
  if (t.kind === "bus" && st.rnd() < 0.4) {
    busWord(st, t.group, dir);
    return;
  }
  st.pulses.push(newPulse(st, index, dir === 1 ? 0 : t.length, dir));
}

// A word on the bus: every line at once, slightly staggered.
function busWord(st: FieldState, group: number, dir: 1 | -1) {
  const lines = st.board.groups[group] ?? [];
  const speed = 200 + st.rnd() * 70;
  lines.forEach((ti, k) => {
    const gt = st.board.traces[ti];
    if (gt.dead) return;
    const p = newPulse(st, ti, dir === 1 ? 0 : gt.length, dir, k * 0.07);
    p.speed = speed;
    p.tail = 150 + st.rnd() * 30;
    st.pulses.push(p);
  });
}

// Every few seconds a whole bus in view carries current: the moment the
// board reads as alive.
function busEvent(st: FieldState) {
  const ts = st.board.traces;
  const options: number[] = [];
  st.board.groups.forEach((g, gi) => {
    if (g.length < 2) return;
    const t = ts[g[0]];
    if (t.kind !== "bus" || t.dead || !inView(st, t)) return;
    if (st.pulses.some((p) => ts[p.trace].group === gi && !p.dying)) return;
    options.push(gi);
  });
  if (!options.length) return;
  busWord(st, options[Math.floor(st.rnd() * options.length)], st.rnd() < 0.8 ? 1 : -1);
}

/** Starts a pulse at the board node nearest to (x, y), if one is close. */
export function emitNear(st: FieldState, x: number, y: number, radius: number) {
  let best = -1;
  let bestS = 0;
  let bestD = radius * radius;
  const ts = st.board.traces;
  for (let i = 0; i < ts.length; i++) {
    if (ts[i].dead) continue;
    for (const ref of ts[i].nodes) {
      const dx = ref.node.x - x;
      const dy = ref.node.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
        bestS = ref.s;
      }
    }
  }
  if (best < 0 || st.pulses.length >= st.maxPulses + 4) return false;
  const t = ts[best];
  const dir: 1 | -1 = bestS < t.length / 2 ? 1 : -1;
  const ref = t.nodes.find((r) => r.s === bestS);
  if (ref) light(st, ref.node);
  st.pulses.push(newPulse(st, best, bestS, dir));
  return true;
}

function light(st: FieldState, n: BoardNode) {
  if (n.flash <= 0) st.lit.push(n);
  n.flash = 1;
}

// Pulses running with their head on screen.
function liveInView(st: FieldState) {
  let n = 0;
  for (const p of st.pulses) {
    if (p.dying || p.delay > 0) continue;
    const t = st.board.traces[p.trace];
    if (!inView(st, t)) continue;
    const y = pointAt(t, p.s).y;
    if (y > st.view[0] && y < st.view[1]) n++;
  }
  return n;
}

export function step(st: FieldState, dt: number) {
  const ts = st.board.traces;
  st.spawnClock -= dt;
  if (st.spawnClock <= 0) {
    spawn(st);
    st.spawnClock = (0.4 + st.rnd() * 1.2) / st.rate;
  }
  st.busClock -= dt;
  if (st.busClock <= 0) {
    busEvent(st);
    st.busClock = 4 + st.rnd() * 2;
  }
  // Keep a steady few on screen, started one at a time.
  st.fillClock -= dt;
  if (st.fillClock <= 0 && liveInView(st) < st.minLive) {
    spawn(st);
    st.fillClock = 0.18 + st.rnd() * 0.2;
  }
  const born: Pulse[] = [];
  for (const p of st.pulses) {
    if (p.delay > 0) {
      p.delay -= dt;
      continue;
    }
    p.life = Math.min(1, p.life + dt * 4);
    const t = ts[p.trace];
    if (p.dying) {
      p.fade -= dt * 2.2;
      // The tail drains into the terminal.
      p.tail = Math.max(0, p.tail - p.speed * dt);
      continue;
    }
    const prev = p.s;
    p.s += p.dir * p.speed * dt;
    const lo = Math.min(prev, p.s);
    const hi = Math.max(prev, p.s);
    for (const ref of t.nodes) if (ref.s > lo && ref.s <= hi) light(st, ref.node);
    if (p.gen < 2 && t.branches.length) {
      for (const b of t.branches) {
        if (ts[b.trace].dead) continue;
        if (b.s > lo && b.s <= hi && st.rnd() < 0.55 && st.pulses.length + born.length < st.maxPulses + 6) {
          const np = newPulse(st, b.trace, 0, 1, 0, p.gen + 1);
          np.speed = p.speed * 0.9;
          born.push(np);
        }
      }
    }
    if (p.s >= t.length || p.s <= 0) {
      p.s = Math.max(0, Math.min(t.length, p.s));
      // Back through the junction onto the parent line, sometimes.
      if (p.s <= 0 && t.parent && !ts[t.parent.trace].dead && p.gen < 2 && st.rnd() < 0.5) {
        const np = newPulse(st, t.parent.trace, t.parent.s, st.rnd() < 0.5 ? 1 : -1, 0, p.gen + 1);
        np.life = 1;
        born.push(np);
      }
      p.dying = true;
    }
  }
  for (const p of born) st.pulses.push(p);
  st.pulses = st.pulses.filter((p) => !(p.dying && (p.fade <= 0 || p.tail <= 0)));
  for (const n of st.lit) n.flash = Math.max(0, n.flash - dt * 1.4);
  st.lit = st.lit.filter((n) => n.flash > 0);
}

export function drawCurrent(ctx: CanvasRenderingContext2D, st: FieldState, glow: HTMLCanvasElement) {
  const ts = st.board.traces;
  ctx.lineJoin = "miter";
  ctx.lineCap = "butt";
  for (const p of st.pulses) {
    if (p.delay > 0) continue;
    const t = ts[p.trace];
    const a = p.life * Math.max(0, p.fade);
    if (a <= 0.01) continue;
    const headS = p.s;
    const tailS = Math.max(0, Math.min(t.length, p.s - p.dir * p.tail));
    if (Math.abs(headS - tailS) > 1) {
      const h = pointAt(t, headS);
      const tl = pointAt(t, tailS);
      const from = Math.min(headS, tailS);
      const to = Math.max(headS, tailS);
      // A wide, faint bloom under a fine bright line.
      const bloom = ctx.createLinearGradient(tl.x, tl.y, h.x, h.y);
      bloom.addColorStop(0, `rgba(${TINT}, 0)`);
      bloom.addColorStop(1, `rgba(${TINT}, ${0.26 * a})`);
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = bloom;
      ctx.lineWidth = 6;
      strokeTrace(ctx, t, from, to);
      ctx.globalCompositeOperation = "source-over";
      const g = ctx.createLinearGradient(tl.x, tl.y, h.x, h.y);
      g.addColorStop(0, `rgba(${TINT}, 0)`);
      g.addColorStop(0.6, `rgba(${TINT}, ${0.55 * a})`);
      g.addColorStop(1, `rgba(${CORE}, ${a})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = t.lw + 0.75;
      strokeTrace(ctx, t, from, to);
    }
    if (!p.dying) {
      const h = pointAt(t, headS);
      const r = t.kind === "main" || t.kind === "feeder" ? 30 : 24;
      ctx.globalAlpha = a;
      ctx.globalCompositeOperation = "lighter";
      ctx.drawImage(glow, h.x - r, h.y - r, r * 2, r * 2);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = a;
      ctx.fillStyle = `rgb(${CORE})`;
      ctx.fillRect(h.x - 2, h.y - 2, 4, 4);
      ctx.globalAlpha = 1;
    }
  }
  for (const n of st.lit) {
    const f = n.flash * n.flash;
    ctx.globalAlpha = 0.8 * f;
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(glow, n.x - 26, n.y - 26, 52, 52);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    drawNodeShape(ctx, n, `rgba(${CORE}, ${0.95 * f})`, true);
  }
}

/** The inspection light: the traces near (x, y) drawn again, brighter at
 *  the centre, with a stroke whose colour is a radial gradient. Vector
 *  strokes only, so nothing is copied between canvases. */
export function drawLight(ctx: CanvasRenderingContext2D, st: FieldState, x: number, y: number, r: number, level: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${TINT}, ${0.75 * level})`);
  g.addColorStop(0.5, `rgba(${TINT}, ${0.3 * level})`);
  g.addColorStop(1, `rgba(${TINT}, 0)`);
  ctx.strokeStyle = g;
  ctx.fillStyle = g;
  ctx.lineJoin = "miter";
  ctx.lineCap = "butt";
  for (const t of st.board.traces) {
    if (t.dead) continue;
    const b = t.box;
    if (b[0] > x + r || b[2] < x - r || b[1] > y + r || b[3] < y - r) continue;
    ctx.lineWidth = t.lw;
    strokeTrace(ctx, t);
  }
  for (const n of st.board.nodes) {
    if (Math.abs(n.x - x) < r && Math.abs(n.y - y) < r) drawNodeShape(ctx, n, g);
  }
}

/** A still frame for reduced motion: a few pulses caught mid-flight. */
export function freeze(st: FieldState) {
  const ts = st.board.traces;
  const order = ts
    .map((t, i) => ({ i, w: t.dead ? 0 : t.weight * (inView(st, t) ? 1 : 0.1) * (0.6 + st.rnd()) }))
    .filter((o) => o.w > 0)
    .sort((a, b) => b.w - a.w)
    .slice(0, Math.min(7, ts.length));
  for (const { i } of order) {
    const t = ts[i];
    const p = newPulse(st, i, t.length * (0.35 + st.rnd() * 0.4), 1);
    p.life = 1;
    st.pulses.push(p);
    // The node it last passed is still glowing.
    const passed = t.nodes.filter((r) => r.s < p.s).pop();
    if (passed) {
      light(st, passed.node);
      passed.node.flash = 0.7;
    }
  }
}

/** The soft round light every pulse head and lit node carries. */
export function makeGlow(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  if (!g) return c;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${TINT}, 0.55)`);
  grad.addColorStop(0.25, `rgba(${TINT}, 0.22)`);
  grad.addColorStop(0.6, `rgba(${TINT}, 0.05)`);
  grad.addColorStop(1, `rgba(${TINT}, 0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}
