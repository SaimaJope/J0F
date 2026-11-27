// Field engine for the ink backdrop (components/ink-backdrop.tsx).
//
// Electric field lines, drawn like a fine engraving. A few charges wander
// very slowly in the empty part of an ink section. Field lines are traced
// from seed points around the positive charges (a 2D field, E ~ q/r),
// resampled to a fixed number of points and drawn as hairlines in the logo
// teal. Small lights travel along them in the direction of the field. The
// mouse pointer is a weak, softened extra charge that parts the lines
// around it.
//
// Tracing is the expensive part, so it runs in time-boxed slices across
// frames into a back buffer, and the frame on screen interpolates between
// the two most recent snapshots (which also eases the pointer). The strands
// drift by a fraction of a pixel per frame, so their canvas is redrawn at
// 20-30 fps; only the small lights are drawn every frame.
//
// No DOM here: the engine runs in a worker on OffscreenCanvas where the
// browser can, and on the page's own thread otherwise.

export type InkFieldLayout = "hero" | "contact";

type Surface = HTMLCanvasElement | OffscreenCanvas;
type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type FieldMessage =
  | {
      type: "init";
      layout: InkFieldLayout;
      lines: Surface;
      lights: Surface;
      width: number;
      height: number;
      dpr: number;
      lowPower: boolean;
      reduced: boolean;
    }
  | { type: "resize"; width: number; height: number; dpr: number }
  | { type: "pointer"; x: number; y: number; inside: boolean }
  | { type: "run"; running: boolean }
  // Where the field may show: white, faded behind text (any size; it is
  // stretched over the canvas).
  | { type: "mask"; mask: ImageBitmap | HTMLCanvasElement }
  | { type: "dispose" };

// ready: the first frame with its mask is drawn. still: a still frame
// (reduced motion) has been drawn and will not change until the next one.
export type FieldEvent = { type: "ready" } | { type: "still" };

export type FieldScheduler = {
  request: (callback: (now: number) => void) => number;
  cancel: (handle: number) => void;
};

type ChargeSpec = {
  // Anchor, as fractions of the section's width and height.
  x: number;
  y: number;
  // Wander amplitude (fractions) and frequency (cycles per second).
  ax: number;
  ay: number;
  fx: number;
  fy: number;
  phase: number;
  q: number;
};

type Scene = {
  charges: ChargeSpec[];
  // Seed lines per unit of positive charge.
  density: number;
  // Narrow scenes place charges against the first screen of the section
  // (about a phone's height) rather than the whole of a long section.
  firstScreen?: boolean;
  // Strand opacity multiplier: phones show the field in narrow gaps beside
  // the text, so their strands are a little stronger.
  gain?: number;
};

// Wide screens (landscape sections) and narrow ones (phones, portrait).
const scenes: Record<InkFieldLayout, { wide: Scene; narrow: Scene }> = {
  hero: {
    // A dipole in the open space right of the heading, a source beyond the
    // right edge and a sink above the top, so long strands sweep in.
    wide: {
      charges: [
        { x: 0.76, y: 0.4, ax: 0.03, ay: 0.05, fx: 1 / 97, fy: 1 / 71, phase: 0.4, q: 1 },
        { x: 0.93, y: 0.16, ax: 0.025, ay: 0.04, fx: 1 / 83, fy: 1 / 109, phase: 2.1, q: -0.85 },
        { x: 1.07, y: 0.72, ax: 0.02, ay: 0.08, fx: 1 / 113, fy: 1 / 89, phase: 4.2, q: 0.5 },
        { x: 0.5, y: -0.14, ax: 0.06, ay: 0.03, fx: 1 / 131, fy: 1 / 101, phase: 1.3, q: -0.5 }
      ],
      density: 50
    },
    // Phones: every charge just beyond the right edge, so the screen shows
    // the sweeping loops between them rather than the bright centre of a
    // charge. A source level with the heading and a weaker one low in the
    // open space beside the contact block both loop into a sink between
    // them; a sink above the top draws a few long strands over the top.
    narrow: {
      charges: [
        { x: 1.04, y: 0.1, ax: 0.012, ay: 0.02, fx: 1 / 97, fy: 1 / 71, phase: 0.4, q: 1 },
        { x: 1.1, y: 0.58, ax: 0.02, ay: 0.04, fx: 1 / 113, fy: 1 / 89, phase: 4.2, q: -1 },
        { x: 1.04, y: 0.9, ax: 0.015, ay: 0.03, fx: 1 / 89, fy: 1 / 103, phase: 2.6, q: 0.55 },
        { x: 0.45, y: -0.1, ax: 0.08, ay: 0.02, fx: 1 / 131, fy: 1 / 101, phase: 1.3, q: -0.3 }
      ],
      density: 34,
      firstScreen: true,
      gain: 1.5
    }
  },
  contact: {
    // A source in the open space under the contact details, close enough
    // to the top to be seen as the section arrives. Its strands sweep up
    // through the gutter to a sink above the top and out to one beyond the
    // left edge; no charge sits beside the form. A weaker source beyond the
    // right edge bends the arcs.
    wide: {
      charges: [
        { x: 0.28, y: 0.7, ax: 0.035, ay: 0.03, fx: 1 / 97, fy: 1 / 79, phase: 0.9, q: 1 },
        { x: -0.06, y: 0.86, ax: 0.02, ay: 0.05, fx: 1 / 121, fy: 1 / 83, phase: 5.0, q: -0.7 },
        { x: 0.55, y: -0.16, ax: 0.04, ay: 0.03, fx: 1 / 89, fy: 1 / 107, phase: 3.1, q: -0.6 },
        { x: 1.07, y: 0.42, ax: 0.02, ay: 0.08, fx: 1 / 103, fy: 1 / 127, phase: 2.2, q: 0.45 }
      ],
      density: 46
    },
    narrow: {
      charges: [
        { x: 1.07, y: 0.12, ax: 0.015, ay: 0.02, fx: 1 / 97, fy: 1 / 79, phase: 0.9, q: 1 },
        { x: 1.1, y: 0.6, ax: 0.02, ay: 0.03, fx: 1 / 121, fy: 1 / 83, phase: 5.0, q: -0.9 }
      ],
      density: 30,
      firstScreen: true,
      gain: 1.5
    }
  }
};

// Resampled points per line, chunks per line for varying the opacity, and
// opacity levels the chunks are batched into.
const POINTS = 120;
const CHUNKS = 40;
const BUCKETS = 10;
// A strand is shown only in runs at least this long (px): the mask would
// otherwise leave short, crisp pieces of long strands between text blocks,
// which read as stray scratches rather than field.
const MIN_RUN = 220;
// Opacity below which a strand chunk is not drawn.
const MIN_ALPHA = 0.1;
// Brightest stroke opacity (brand-light over ink-900).
const LINE_ALPHA = 0.8;
// The scene starts from this moment of its slow cycle, a balanced frame.
const T0 = 37;

type Snapshot = {
  pts: Float32Array; // lines * POINTS * 2
  inten: Float32Array; // lines * POINTS, 0..1, field strength
  weight: Float32Array; // lines, 0..1
  len: Float32Array; // lines, px
  charges: Float32Array; // charges * 2
};

type Particle = {
  line: number;
  s: number;
  speed: number;
  age: number;
  life: number;
  size: number;
};

export function createInkField(
  emit: (event: FieldEvent) => void,
  scheduler: FieldScheduler,
  timer: { set: (fn: () => void, ms: number) => number; clear: (handle: number) => void }
) {
  let lines: Surface | null = null;
  let lights: Surface | null = null;
  let lc: Context2D | null = null;
  let pc: Context2D | null = null;
  let layout: InkFieldLayout = "hero";
  let lowPower = false;
  let reduced = false;

  // Lights: every frame, or 30 fps on phones and low-power machines.
  let lightInterval = 0;
  // Tracing time per frame (ms).
  let sliceBudget = 1.4;

  let W = 0;
  let H = 0;
  let dpr = 1;
  let scene: Scene = scenes.hero.wide;
  let nLines = 0;
  let nCharges = 0;
  let lineCharge = new Int16Array(0); // seed charge per line
  let lineAngle = new Float32Array(0); // seed angle per line
  let lineBase = new Float32Array(0); // individual opacity per line
  let chunkAlpha = new Float32Array(0); // lines * CHUNKS, last drawn opacity
  let snapA = makeSnapshot(0, 0);
  let snapB = makeSnapshot(0, 0);
  let snapC = makeSnapshot(0, 0);
  let cur = makeSnapshot(0, 0); // the frame on screen

  // Field evaluation arrays: scene charges, then the pointer.
  let cx = new Float64Array(0);
  let cy = new Float64Array(0);
  let cq = new Float64Array(0);
  let csoft = new Float64Array(0);

  const maxSteps = 1400;
  const rawX = new Float32Array(maxSteps + 2);
  const rawY = new Float32Array(maxSteps + 2);
  const rawE = new Float32Array(maxSteps + 2);
  const rawS = new Float32Array(maxSteps + 2);

  let glow: Surface | null = null;

  let sceneTime = T0;
  const pointer = { tx: 0, ty: 0, inside: false, x: 0, y: 0, s: 0 };

  // Tracing job into snapC; snapA -> snapB is the blend on screen.
  let jobLine = -1;
  let jobStart = 0;
  let jobDuration = 160;
  let jobReady = false;
  let blendStart = 0;
  let blendDuration = 1;

  let particles: Particle[] = [];
  const rand = mulberry32(7);

  let raf = 0;
  let wantRun = false;
  let running = false;
  let drawn = false;
  let ready = false;
  // The mask as a small grid of opacities (0..1), read once per mask.
  let mask: Float32Array | null = null;
  let maskW = 0;
  let maskH = 0;
  let disposed = false;
  let lastNow = 0;
  let lastLights = 0;
  let lastLines = 0;
  let sliceTimer = 0;
  // Bumped on every reconfigure, so an older first-frame job stops.
  let generation = 0;

  function makeSnapshot(lineCount: number, chargeCount: number): Snapshot {
    return {
      pts: new Float32Array(lineCount * POINTS * 2),
      inten: new Float32Array(lineCount * POINTS),
      weight: new Float32Array(lineCount),
      len: new Float32Array(lineCount),
      charges: new Float32Array(chargeCount * 2)
    };
  }

  function configure(width: number, height: number, ratio: number) {
    W = Math.max(1, Math.round(width));
    H = Math.max(1, Math.round(height));
    dpr = ratio;
    if (lines && lights) {
      lines.width = Math.round(W * dpr);
      lines.height = Math.round(H * dpr);
      // The lights are soft; one pixel per CSS pixel is plenty and keeps
      // the per-frame canvas small.
      const lightRatio = Math.min(dpr, 1);
      lights.width = Math.round(W * lightRatio);
      lights.height = Math.round(H * lightRatio);
    }
    // Wide from the two-column layout up (lg, 1024px), or any landscape
    // section from 900px.
    scene =
      W >= 1000 || (W / H > 1.15 && W >= 900) ? scenes[layout].wide : scenes[layout].narrow;
    nCharges = scene.charges.length;
    cx = new Float64Array(nCharges + 1);
    cy = new Float64Array(nCharges + 1);
    cq = new Float64Array(nCharges + 1);
    csoft = new Float64Array(nCharges + 1);

    // Seeds: evenly spaced around each positive charge, with a little
    // irregularity so the strands read as drawn by hand.
    const seeded = mulberry32(11);
    const density = scene.density * (lowPower ? 0.75 : 1);
    const seedCharge: number[] = [];
    const seedAngle: number[] = [];
    scene.charges.forEach((c, k) => {
      if (c.q <= 0) return;
      const n = Math.max(6, Math.round(c.q * density));
      const offset = k * 0.37;
      for (let i = 0; i < n; i++) {
        seedCharge.push(k);
        seedAngle.push(offset + ((i + (seeded() - 0.5) * 0.35) / n) * Math.PI * 2);
      }
    });
    nLines = seedCharge.length;
    lineCharge = Int16Array.from(seedCharge);
    lineAngle = Float32Array.from(seedAngle);
    lineBase = new Float32Array(nLines);
    for (let i = 0; i < nLines; i++) {
      // Every fifth line is a touch stronger, like the guide lines of an
      // engraving; the rest vary gently.
      lineBase[i] = i % 5 === 0 ? 1 : 0.42 + seeded() * 0.38;
    }
    chunkAlpha = new Float32Array(nLines * CHUNKS);
    snapA = makeSnapshot(nLines, nCharges);
    snapB = makeSnapshot(nLines, nCharges);
    snapC = makeSnapshot(nLines, nCharges);
    cur = makeSnapshot(nLines, nCharges);
    jobLine = -1;
    jobReady = false;

    particles = [];
    const count = Math.round(Math.min(90, nLines * 0.9) * (lowPower ? 0.6 : 1));
    for (let i = 0; i < count; i++) particles.push(spawn(true));
  }

  function spawn(anywhere: boolean): Particle {
    return {
      line: Math.floor(rand() * Math.max(1, nLines)),
      s: anywhere ? rand() * 0.9 : rand() * 0.08,
      speed: 26 + rand() * 30,
      age: anywhere ? rand() * 0.6 : 0,
      life: 5 + rand() * 7,
      size: 0.6 + rand() * 0.7
    };
  }

  function placeCharges(time: number, out: Float32Array) {
    const { charges } = scene;
    const tau = Math.PI * 2;
    const refH = scene.firstScreen ? Math.min(H, W * 2.2) : H;
    for (let k = 0; k < nCharges; k++) {
      const c = charges[k];
      cx[k] = (c.x + c.ax * Math.sin(tau * c.fx * time + c.phase)) * W;
      cy[k] = (c.y + c.ay * Math.sin(tau * c.fy * time + c.phase * 1.7)) * refH;
      // Strength breathes a little.
      cq[k] = c.q * (1 + 0.08 * Math.sin(tau * c.fx * 0.7 * time + c.phase * 2.3));
      csoft[k] = 9;
      out[k * 2] = cx[k];
      out[k * 2 + 1] = cy[k];
    }
    // Pointer: a weak positive charge, heavily softened, so lines part
    // around it like hair under a comb and nothing ends on it.
    cx[nCharges] = pointer.x;
    cy[nCharges] = pointer.y;
    cq[nCharges] = 0.32 * pointer.s;
    csoft[nCharges] = Math.min(W, H) * 0.09;
  }

  // Field at (x, y): components in fx, fy; nearest scene charge in fd, fk.
  let fx = 0;
  let fy = 0;
  let fd = 0;
  let fk = -1;
  function evaluate(x: number, y: number) {
    let ex = 0;
    let ey = 0;
    let best = 1e12;
    let bestK = -1;
    const n = cq[nCharges] !== 0 ? nCharges + 1 : nCharges;
    for (let k = 0; k < n; k++) {
      const dx = x - cx[k];
      const dy = y - cy[k];
      const r2 = dx * dx + dy * dy;
      const soft = csoft[k];
      const f = cq[k] / (r2 + soft * soft);
      ex += f * dx;
      ey += f * dy;
      if (k < nCharges && r2 < best) {
        best = r2;
        bestK = k;
      }
    }
    fx = ex;
    fy = ey;
    fd = Math.sqrt(best);
    fk = bestK;
  }

  // Traces one line (midpoint method, step size by distance to the nearest
  // charge) and resamples it by arc length into the snapshot.
  function traceLine(snap: Snapshot, l: number) {
    const k0 = lineCharge[l];
    const a = lineAngle[l];
    let x = cx[k0] + Math.cos(a) * 7;
    let y = cy[k0] + Math.sin(a) * 7;
    const margin = 60;
    const scale = Math.max(W, H);
    const rNear = scale * 0.012;
    const logSpan = Math.log(0.6 / 0.012);

    let n = 1;
    let length = 0;
    rawX[0] = x;
    rawY[0] = y;
    rawS[0] = 0;
    rawE[0] = 1;
    for (let step = 0; step < maxSteps; step++) {
      evaluate(x, y);
      const m1 = Math.hypot(fx, fy);
      if (m1 < 1e-12) break;
      let ended = false;
      if (fk >= 0 && cq[fk] < 0 && fd < 7) {
        x = cx[fk];
        y = cy[fk];
        ended = true;
        rawE[n] = rawE[n - 1];
      } else {
        const h = Math.min(14, Math.max(1.5, fd * 0.22));
        evaluate(x + (0.5 * h * fx) / m1, y + (0.5 * h * fy) / m1);
        const m2 = Math.hypot(fx, fy);
        if (m2 < 1e-12) break;
        x += (h * fx) / m2;
        y += (h * fy) / m2;
        // Intensity from the effective distance 1/|E|, on a log scale.
        const t = 1 - Math.log(Math.max(rNear, 1 / m1) / rNear) / logSpan;
        rawE[n] = t < 0 ? 0 : t;
      }
      const dx = x - rawX[n - 1];
      const dy = y - rawY[n - 1];
      length += Math.sqrt(dx * dx + dy * dy);
      rawX[n] = x;
      rawY[n] = y;
      rawS[n] = length;
      n++;
      if (
        ended ||
        x < -margin ||
        y < -margin ||
        x > W + margin ||
        y > H + margin ||
        length > scale * 2.4
      ) {
        break;
      }
    }
    snap.len[l] = length;
    snap.weight[l] = n > 3 ? 1 : 0;

    const base = l * POINTS;
    let j = 1;
    for (let i = 0; i < POINTS; i++) {
      const target = (length * i) / (POINTS - 1);
      while (j < n - 1 && rawS[j] < target) j++;
      const s0 = rawS[j - 1];
      const s1 = rawS[j];
      const u = s1 > s0 ? Math.min(1, Math.max(0, (target - s0) / (s1 - s0))) : 0;
      snap.pts[(base + i) * 2] = rawX[j - 1] + (rawX[j] - rawX[j - 1]) * u;
      snap.pts[(base + i) * 2 + 1] = rawY[j - 1] + (rawY[j] - rawY[j - 1]) * u;
      snap.inten[base + i] = rawE[j - 1] + (rawE[j] - rawE[j - 1]) * u;
    }
  }

  function beginJob(now: number) {
    // Trace for the moment this snapshot will be fully on screen.
    placeCharges(sceneTime + (jobDuration * 2) / 1000, snapC.charges);
    jobLine = 0;
    jobReady = false;
    jobStart = now;
  }

  function stepJob(now: number, budget: number) {
    if (jobLine < 0 || jobReady) return;
    const t0 = performance.now();
    while (jobLine < nLines) {
      traceLine(snapC, jobLine++);
      if (performance.now() - t0 > budget) break;
    }
    if (jobLine >= nLines) {
      jobReady = true;
      jobDuration = jobDuration * 0.7 + Math.max(90, now - jobStart) * 0.3;
    }
  }

  // Swaps in the finished job once the current blend has arrived.
  function advance(now: number) {
    if (!jobReady || now - blendStart < blendDuration) return;
    const old = snapA;
    snapA = snapB;
    snapB = snapC;
    snapC = old;
    blendStart = now;
    blendDuration = Math.max(110, jobDuration * 1.05);
    beginJob(now);
  }

  function interpolate(now: number) {
    const u = Math.min(1, Math.max(0, (now - blendStart) / blendDuration));
    const v = 1 - u;
    const lerp = (a: Float32Array, b: Float32Array, out: Float32Array) => {
      for (let i = 0; i < out.length; i++) out[i] = a[i] * v + b[i] * u;
    };
    lerp(snapA.pts, snapB.pts, cur.pts);
    lerp(snapA.inten, snapB.inten, cur.inten);
    lerp(snapA.weight, snapB.weight, cur.weight);
    lerp(snapA.len, snapB.len, cur.len);
    lerp(snapA.charges, snapB.charges, cur.charges);
  }

  const paths: Path2D[] = [];
  function drawLines() {
    const g = lc;
    if (!g || !glow) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.clearRect(0, 0, W, H);

    // Strands, batched into a few opacity levels: brighter where the field
    // is strong, never quite gone.
    for (let b = 0; b < BUCKETS; b++) paths[b] = new Path2D();
    const per = (POINTS - 1) / CHUNKS;
    const { pts, inten, weight, len } = cur;
    const gain = scene.gain ?? 1;
    for (let l = 0; l < nLines; l++) {
      const w = weight[l] * lineBase[l] * gain;
      const base = l * POINTS;
      const row = l * CHUNKS;
      for (let c = 0; c < CHUNKS; c++) {
        if (w < 0.02) {
          chunkAlpha[row + c] = 0;
          continue;
        }
        const i0 = Math.round(c * per);
        const i1 = Math.round((c + 1) * per);
        const e = (inten[base + i0] + inten[base + i1]) * 0.5;
        // The quietest of the chunk's ends and middle, so no chunk reaches
        // into the space behind text.
        const a0 = (base + i0) * 2;
        const a1 = (base + i1) * 2;
        const am = (base + ((i0 + i1) >> 1)) * 2;
        const quiet = Math.min(
          maskAt(pts[a0], pts[a0 + 1]),
          maskAt(pts[am], pts[am + 1]),
          maskAt(pts[a1], pts[a1 + 1])
        );
        const alpha = Math.min(1, w * (0.22 + 0.78 * e * e)) * quiet;
        chunkAlpha[row + c] = alpha < MIN_ALPHA ? 0 : alpha;
      }
      // Drop short runs between quiet stretches (a strand that is visible
      // from end to end stays, however short).
      const chunkLength = len[l] / CHUNKS;
      let c = 0;
      while (c < CHUNKS) {
        if (!chunkAlpha[row + c]) {
          c++;
          continue;
        }
        let end = c;
        while (end < CHUNKS && chunkAlpha[row + end]) end++;
        const whole = c === 0 && end === CHUNKS;
        if (!whole && (end - c) * chunkLength < MIN_RUN) {
          for (let k = c; k < end; k++) chunkAlpha[row + k] = 0;
        } else {
          // Where the mask cuts a strand, its last chunks taper off rather
          // than stop crisply.
          for (let k = 0; k < 3; k++) {
            const f = 0.3 + 0.25 * k;
            if (c > 0 && c + k < end) chunkAlpha[row + c + k] *= f;
            if (end < CHUNKS && end - 1 - k >= c) chunkAlpha[row + end - 1 - k] *= f;
          }
        }
        c = end;
      }
      for (let c = 0; c < CHUNKS; c++) {
        const alpha = chunkAlpha[row + c];
        if (!alpha) continue;
        const i0 = Math.round(c * per);
        const i1 = Math.round((c + 1) * per);
        const p = paths[Math.min(BUCKETS - 1, Math.floor(alpha * BUCKETS))];
        p.moveTo(pts[(base + i0) * 2], pts[(base + i0) * 2 + 1]);
        for (let i = i0 + 1; i <= i1; i++) p.lineTo(pts[(base + i) * 2], pts[(base + i) * 2 + 1]);
      }
    }
    g.lineWidth = 0.75;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = "rgb(127, 200, 214)";
    for (let b = 1; b < BUCKETS; b++) {
      g.globalAlpha = ((b + 0.5) / BUCKETS) * LINE_ALPHA;
      g.stroke(paths[b]);
    }

    // A soft light at each charge, and the charge itself as a small square,
    // the shape the logo is built from. Charges outside the frame show only
    // their strands.
    g.globalCompositeOperation = "lighter";
    g.fillStyle = "rgb(190, 232, 240)";
    for (let k = 0; k < nCharges; k++) {
      const x = cur.charges[k * 2];
      const y = cur.charges[k * 2 + 1];
      if (x < -40 || y < -40 || x > W + 40 || y > H + 40) continue;
      const q = Math.abs(scene.charges[k].q);
      const r = 70 * Math.sqrt(q);
      const quiet = maskAt(x, y) ** 2;
      g.globalAlpha = 0.22 * q * quiet;
      g.drawImage(glow, x - r, y - r, r * 2, r * 2);
      g.globalAlpha = 0.85 * quiet;
      g.fillRect(Math.round(x) - 1.5, Math.round(y) - 1.5, 3, 3);
    }
  }

  // Quiet behind text: the mask's opacity at (x, y), bilinear. Applied to
  // each strand chunk and each light as it is drawn, so no full-canvas
  // compositing pass is needed.
  function maskAt(x: number, y: number) {
    if (!mask) return 1;
    const gx = Math.min(maskW - 1, Math.max(0, (x / W) * maskW - 0.5));
    const gy = Math.min(maskH - 1, Math.max(0, (y / H) * maskH - 0.5));
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const x1 = Math.min(maskW - 1, x0 + 1);
    const y1 = Math.min(maskH - 1, y0 + 1);
    const u = gx - x0;
    const v = gy - y0;
    const top = mask[y0 * maskW + x0] * (1 - u) + mask[y0 * maskW + x1] * u;
    const bottom = mask[y1 * maskW + x0] * (1 - u) + mask[y1 * maskW + x1] * u;
    return top * (1 - v) + bottom * v;
  }

  function readMask(source: ImageBitmap | HTMLCanvasElement) {
    const w = source.width;
    const h = source.height;
    const c: Surface =
      typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(w, h)
        : Object.assign(document.createElement("canvas"), { width: w, height: h });
    const g = c.getContext("2d", { willReadFrequently: true }) as Context2D | null;
    if (!g || !w || !h) return;
    g.drawImage(source, 0, 0);
    const data = g.getImageData(0, 0, w, h).data;
    const grid = new Float32Array(w * h);
    for (let i = 0; i < grid.length; i++) grid[i] = data[i * 4 + 3] / 255;
    // A wide feather (about 64 CSS px on desktop, narrower on phones, where
    // the text spans nearly the whole width) so a strand dims gradually
    // along its length as it nears text. Taking the lower of the sharp and
    // the blurred mask keeps it at least as quiet behind the text itself as
    // the sharp cut-outs.
    const feather = Math.min(32, Math.max(8, W * 0.022));
    const radius = Math.max(1, Math.round((w / Math.max(1, W)) * feather));
    const soft = boxBlur(boxBlur(grid, w, h, radius), w, h, radius);
    for (let i = 0; i < grid.length; i++) if (soft[i] < grid[i]) grid[i] = soft[i];
    mask = grid;
    maskW = w;
    maskH = h;
    c.width = 0;
    c.height = 0;
  }

  const head = { x: 0, y: 0, e: 0 };
  const tail = { x: 0, y: 0, e: 0 };
  function pointAt(line: number, s: number, out: { x: number; y: number; e: number }) {
    const f = Math.min(POINTS - 1.001, Math.max(0, s * (POINTS - 1)));
    const i = Math.floor(f);
    const u = f - i;
    const b = line * POINTS + i;
    const { pts, inten } = cur;
    out.x = pts[b * 2] + (pts[b * 2 + 2] - pts[b * 2]) * u;
    out.y = pts[b * 2 + 1] + (pts[b * 2 + 3] - pts[b * 2 + 1]) * u;
    out.e = inten[b] + (inten[b + 1] - inten[b]) * u;
  }

  const tails: Path2D[] = [];
  function drawLights(dt: number, still: boolean) {
    const g = pc;
    if (!g || !glow) return;
    const ratio = Math.min(dpr, 1);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = 1;
    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = "lighter";
    // Tails: three fading steps, at three opacity levels of their light.
    for (let t = 0; t < 9; t++) tails[t] = new Path2D();

    for (const p of particles) {
      const len = Math.max(40, cur.len[p.line]);
      if (!still) {
        // Faster where the field is strong, in the direction of the field.
        p.age += dt / p.life;
        pointAt(p.line, p.s, head);
        p.s += (p.speed * (0.55 + head.e * 0.9) * dt) / len;
        if (p.s >= 1 || p.age >= 1 || cur.weight[p.line] < 0.05) {
          Object.assign(p, spawn(false));
          continue;
        }
      }
      pointAt(p.line, p.s, head);
      const fade = Math.sin(Math.PI * Math.min(1, p.age)) * Math.min(1, (1 - p.s) * 12);
      // Lights are the brightest marks, so they go quieter behind text
      // than the strands do.
      // and not at all where the strand itself is not drawn.
      const shown = chunkAlpha[p.line * CHUNKS + Math.min(CHUNKS - 1, Math.floor(p.s * CHUNKS))];
      const quiet = shown ? maskAt(head.x, head.y) : 0;
      const a = fade * cur.weight[p.line] * quiet * quiet;
      if (a < 0.02) continue;
      const level = Math.min(2, Math.floor(a * 3)) * 3;
      // A short tail behind the light, in three fading steps.
      const step = 9 / len;
      let px = head.x;
      let py = head.y;
      for (let t = 0; t < 3; t++) {
        pointAt(p.line, Math.max(0, p.s - step * (t + 1)), tail);
        tails[level + t].moveTo(px, py);
        tails[level + t].lineTo(tail.x, tail.y);
        px = tail.x;
        py = tail.y;
      }
      const r = 7 * p.size;
      g.globalAlpha = Math.min(1, a * 0.9);
      g.drawImage(glow, head.x - r, head.y - r, r * 2, r * 2);
    }
    g.strokeStyle = "rgb(170, 225, 235)";
    g.lineWidth = 1;
    for (let t = 0; t < 9; t++) {
      g.globalAlpha = 0.32 * (1 - (t % 3) / 3) * (Math.floor(t / 3) + 1) / 3;
      g.stroke(tails[t]);
    }
  }

  function updatePointer(dt: number) {
    if (pointer.inside) {
      if (pointer.s < 0.01) {
        pointer.x = pointer.tx;
        pointer.y = pointer.ty;
      }
      const k = 1 - Math.exp(-dt / 0.5);
      pointer.x += (pointer.tx - pointer.x) * k;
      pointer.y += (pointer.ty - pointer.y) * k;
    }
    pointer.s += ((pointer.inside ? 1 : 0) - pointer.s) * (1 - Math.exp(-dt / 0.9));
    if (pointer.s < 0.002) pointer.s = 0;
  }

  function frame(now: number) {
    raf = 0;
    if (!running) return;
    raf = scheduler.request(frame);
    if (lightInterval && now - lastLights < lightInterval - 2) {
      // Off-beat frames on low-power screens only trace.
      stepJob(now, sliceBudget * 0.5);
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    lastLights = now;
    sceneTime += dt;
    updatePointer(dt);
    stepJob(now, sliceBudget);
    advance(now);
    interpolate(now);
    // Strands move by a fraction of a pixel per frame: 20 fps at rest,
    // 30 while the pointer bends them.
    if (now - lastLines >= (pointer.s > 0.01 ? 1000 / 30 : 1000 / 20) - 2) {
      lastLines = now;
      drawLines();
    }
    drawLights(dt, false);
  }

  function setRunning() {
    const should = drawn && wantRun && !reduced && !disposed;
    if (should === running) return;
    running = should;
    if (running) {
      lastNow = performance.now();
      lastLights = 0;
      raf = scheduler.request(frame);
    } else if (raf) {
      scheduler.cancel(raf);
      raf = 0;
    }
  }

  function drawFirst(now: number) {
    snapA.pts.set(snapB.pts);
    snapA.inten.set(snapB.inten);
    snapA.weight.set(snapB.weight);
    snapA.len.set(snapB.len);
    snapA.charges.set(snapB.charges);
    blendStart = now;
    blendDuration = 1;
    interpolate(now);
    if (reduced) {
      // Lights held still along the strands.
      for (const p of particles) p.age = 0.25 + rand() * 0.5;
    } else {
      beginJob(now);
    }
    drawLines();
    drawLights(0, true);
    lastLines = now;
  }

  // Traces the first snapshot in slices (no long task on the page's own
  // thread), draws it, and starts the loop.
  function start(width: number, height: number, ratio: number) {
    running = false;
    if (raf) scheduler.cancel(raf);
    raf = 0;
    timer.clear(sliceTimer);
    const gen = ++generation;
    configure(width, height, ratio);
    placeCharges(sceneTime, snapB.charges);
    let l = 0;
    const slice = () => {
      sliceTimer = 0;
      if (disposed || gen !== generation) return;
      const t0 = performance.now();
      while (l < nLines && performance.now() - t0 < 6) traceLine(snapB, l++);
      if (l < nLines) {
        sliceTimer = timer.set(slice, 16);
        return;
      }
      drawFirst(performance.now());
      drawn = true;
      announce();
      if (reduced) emit({ type: "still" });
      setRunning();
    };
    slice();
  }

  // Ready to be seen: a first frame, with its mask.
  function announce() {
    if (ready || !drawn || !mask) return;
    ready = true;
    emit({ type: "ready" });
  }

  function handle(message: FieldMessage) {
    if (disposed) return;
    switch (message.type) {
      case "init": {
        lines = message.lines;
        lights = message.lights;
        lc = lines.getContext("2d") as Context2D | null;
        pc = lights.getContext("2d") as Context2D | null;
        if (!lc || !pc) return;
        layout = message.layout;
        lowPower = message.lowPower;
        reduced = message.reduced;
        lightInterval = lowPower ? 1000 / 30 : 0;
        sliceBudget = lowPower ? 2 : 1.4;
        glow = makeGlowSprite();
        start(message.width, message.height, message.dpr);
        break;
      }
      case "resize":
        if (lc) start(message.width, message.height, message.dpr);
        break;
      case "pointer":
        pointer.tx = message.x;
        pointer.ty = message.y;
        pointer.inside = message.inside;
        break;
      case "mask":
        readMask(message.mask);
        if ("close" in message.mask) message.mask.close();
        if (drawn) {
          // Redraw at once; the loop may be paused or (reduced motion)
          // never run.
          drawLines();
          drawLights(0, true);
        }
        announce();
        if (drawn && reduced) emit({ type: "still" });
        break;
      case "run":
        wantRun = message.running;
        setRunning();
        break;
      case "dispose":
        running = false;
        if (raf) scheduler.cancel(raf);
        raf = 0;
        timer.clear(sliceTimer);
        disposed = true;
        // Release the backing stores.
        mask = null;
        for (const c of [lines, lights, glow]) {
          if (c) {
            c.width = 0;
            c.height = 0;
          }
        }
        break;
    }
  }

  return { handle };
}

function makeGlowSprite(): Surface {
  const size = 64;
  const c: Surface =
    typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(size, size)
      : Object.assign(document.createElement("canvas"), { width: size, height: size });
  const g = c.getContext("2d") as Context2D | null;
  if (g) {
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, "rgba(225, 248, 252, 1)");
    grad.addColorStop(0.12, "rgba(170, 228, 238, 0.75)");
    grad.addColorStop(0.35, "rgba(90, 175, 192, 0.22)");
    grad.addColorStop(1, "rgba(15, 105, 124, 0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  return c;
}

// Separable box blur of a w x h grid (running sums, clamped at the edges).
function boxBlur(src: Float32Array, w: number, h: number, r: number) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const span = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[row + Math.min(w - 1, Math.max(0, k))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / span;
      sum += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / span;
      sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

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
