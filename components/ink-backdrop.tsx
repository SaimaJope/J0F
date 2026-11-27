"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import {
  adaptBoard,
  boardBounds,
  boardSvg,
  createState,
  drawCurrent,
  drawLight,
  emitNear,
  forgetTraces,
  freeze,
  generateBoard,
  makeGlow,
  step,
  type FieldState,
  type GenOptions,
  type Rect
} from "../lib/circuit-field";

// The circuit board behind an ink section. Place it as the first child of a
// `relative overflow-hidden` section whose content sits above it
// (`relative z-[1]`). It measures the text around it and routes clear of it.
//
// Before hydration, without JavaScript and while the canvases are being
// drawn, the CSS of .ink-backdrop (globals.css) shows a quiet glow and dot
// grid. The canvases fade in over it once the first screen has settled.
export function InkBackdrop({
  seed,
  fadeTop = 120
}: {
  /** Each surface gets its own board. */
  seed: number;
  /** How far the board fades in from the top edge from 1024px up, in px.
   *  The hero uses a long fade so it rises out of the header without a
   *  seam. Below 1024px the mobile menu's hairline already marks the edge,
   *  and the fade is 40px. */
  fadeTop?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    const host = root?.parentElement;
    if (!root || !host) return;
    return mountField(root, host, seed, fadeTop);
  }, [seed, fadeTop]);

  return (
    <div
      ref={ref}
      aria-hidden
      className="ink-backdrop"
      style={{ "--fade-top-lg": `${fadeTop}px` } as CSSProperties}
    >
      {/* Two layers, so a new drawing can cross-fade over the old one. */}
      <div className="ink-backdrop__board" />
      <div className="ink-backdrop__board" />
      <canvas />
    </div>
  );
}

// ---------------------------------------------------------------------------

const ENTRANCE_MS = 850; // the hero entrance (globals.css) ends within 900ms

function mountField(root: HTMLDivElement, host: HTMLElement, seed: number, fadeTop: number) {
  const layers = Array.from(root.querySelectorAll<HTMLElement>(".ink-backdrop__board"));
  const currentCanvas = root.querySelector("canvas");
  const ctx = currentCanvas?.getContext("2d");
  if (layers.length < 2 || !currentCanvas || !ctx) return;

  const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const glow = makeGlow();

  let disposed = false;
  let state: FieldState | null = null;
  let dpr = 1;
  let ox = 0; // where the current canvas sits in the section
  let oy = 0;
  let small = false;
  let frameStep = 0; // ms between frames; 0 = every display frame
  let raf = 0;
  let last = 0;
  let acc = 0;
  let visible = false;
  let built = "";
  let builtW = 0;
  let builtH = 0;
  let builtKeepouts: Rect[] = [];
  let timer = 0;
  let idle = 0;
  let front = 0; // the board layer on show
  let swapTimer = 0;
  let scrollingUntil = 0;

  // Pointer: a soft inspection light over the board, and current that
  // starts from the nearest terminal.
  let px = -1e4;
  let py = -1e4;
  let pointerAt = -1e4;
  let spotLevel = 0;
  let lastEmit = 0;

  const measure = (): Rect[] => {
    const base = host.getBoundingClientRect();
    const out: Rect[] = [];
    const add = (r: DOMRect, grow = 0) => {
      if (r.width < 1 || r.height < 1) return;
      out.push({
        x: r.left - base.left - grow,
        y: r.top - base.top - grow,
        w: r.width + grow * 2,
        h: r.height + grow * 2
      });
    };
    const range = document.createRange();
    const lines = new Set<Element>();
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.nodeValue?.trim()) continue;
      const el = n.parentElement;
      if (!el || root.contains(el)) continue;
      // Display lines are measured by their masks, which do not move while
      // the line inside rises.
      const line = el.closest(".enter-line");
      if (line) {
        if (!lines.has(line)) {
          lines.add(line);
          add(line.getBoundingClientRect());
          out[out.length - 1].kind = "display";
        }
        continue;
      }
      range.selectNodeContents(n);
      for (const r of Array.from(range.getClientRects())) add(r);
    }
    range.detach();
    for (const el of Array.from(host.querySelectorAll("form, dl, a, button, input, select, textarea, svg"))) {
      if (!root.contains(el)) add(el.getBoundingClientRect());
    }
    // Hairline rules: the board stops at them.
    for (const el of Array.from(host.querySelectorAll(".hair"))) {
      const r = el.getBoundingClientRect();
      out.push({ x: r.left - base.left, y: r.top - base.top - 2, w: r.width, h: 3, kind: "hair" });
    }
    return out;
  };

  // Shows a new drawing of the board. The first one fades in with the
  // canvas (globals.css); later ones cross-fade over the one on show, so a
  // change to the page never makes the board jump.
  const show = (svg: string, first: boolean) => {
    if (swapTimer) clearTimeout(swapTimer);
    const old = layers[front];
    if (first) {
      old.innerHTML = svg;
      return;
    }
    front = 1 - front;
    const next = layers[front];
    const instant = reducedQuery.matches;
    next.innerHTML = svg;
    next.style.transition = "none";
    next.style.opacity = "0";
    void next.offsetWidth;
    const fade = instant ? "none" : "opacity 600ms var(--ease)";
    next.style.transition = fade;
    old.style.transition = fade;
    next.style.opacity = "1";
    old.style.opacity = "0";
    swapTimer = window.setTimeout(
      () => {
        swapTimer = 0;
        old.textContent = "";
      },
      instant ? 0 : 700
    );
  };

  const placeCanvas = () => {
    if (!state) return;
    const area = boardBounds(state.board, builtW, builtH, 40);
    ox = area.x;
    oy = area.y;
    currentCanvas.style.left = `${area.x}px`;
    currentCanvas.style.top = `${area.y}px`;
    currentCanvas.style.width = `${area.w}px`;
    currentCanvas.style.height = `${area.h}px`;
    currentCanvas.width = Math.round(area.w * dpr);
    currentCanvas.height = Math.round(area.h * dpr);
  };

  // The part of the board on screen, so the current runs where it is seen.
  const updateView = () => {
    if (!state) return;
    const top = host.getBoundingClientRect().top;
    state.view = [-top, window.innerHeight - top];
  };

  const build = () => {
    timer = 0;
    idle = 0;
    if (disposed) return;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (w < 1 || h < 1) return;
    const keepouts = measure();
    const key = `${w}x${h}|${keepouts.map((k) => `${k.x | 0},${k.y | 0},${k.w | 0},${k.h | 0}`).join(";")}`;
    const reduced = reducedQuery.matches;
    if (key + reduced === built) return;
    const nudge = (window.devicePixelRatio || 1) < 1.5 ? 0.5 : 0;
    const fade = window.innerWidth >= 1024 ? fadeTop : Math.min(fadeTop, 40);
    const hostTop = host.getBoundingClientRect().top + window.scrollY;
    const opts: GenOptions = {
      width: w,
      height: h,
      keepouts,
      seed,
      fadeTop: fade,
      small,
      focus: hostTop < window.innerHeight ? window.innerHeight - hostTop : h
    };

    // Only the height changed, with the same reduced-motion setting: keep
    // the drawing, fit it to the new height.
    if (state && w === builtW && h !== builtH && built.endsWith(String(reduced))) {
      const oldH = builtH;
      const { removed, changed } = adaptBoard(state.board, opts, oldH, builtKeepouts);
      if (removed < 0.35) {
        built = key + reduced;
        builtH = h;
        builtKeepouts = keepouts;
        forgetTraces(state, changed);
        show(boardSvg(state.board, w, h, "#08232a", nudge), false);
        placeCanvas();
        updateView();
        paint();
        run();
        return;
      }
    }

    const first = !built;
    built = key + reduced;
    builtW = w;
    builtH = h;
    builtKeepouts = keepouts;

    small = Math.min(window.innerWidth, window.innerHeight) < 640 || window.matchMedia("(pointer: coarse)").matches;
    opts.small = small;
    const lowPower = (navigator.hardwareConcurrency || 8) <= 2;
    // The current is soft light, so 1.25x is enough even on 2x screens (the
    // board itself is SVG, sharp at any density), and it keeps the layer
    // cheap to composite while the page scrolls.
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    frameStep = small || lowPower ? 1000 / 30 : 0;

    const board = generateBoard(opts);
    state = createState(board, seed, small);
    updateView();

    // The board is still: SVG, painted once with the page. Only the
    // current moves, on a canvas covering just the board's own area.
    show(boardSvg(board, w, h, "#08232a", nudge), first);
    placeCanvas();

    if (reduced) {
      freeze(state);
      paint();
    } else {
      // A little current already on the board when it appears.
      for (let k = 0; k < 4; k++) step(state, 0.35);
      paint();
    }
    root.setAttribute("data-ready", "");
    run();
  };

  const SPOT = 170;

  const paint = () => {
    if (!state) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, currentCanvas.width, currentCanvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, -ox * dpr, -oy * dpr);
    if (spotLevel > 0.01) drawLight(ctx, state, px, py, SPOT, spotLevel);
    drawCurrent(ctx, state, glow);
  };

  const frame = (now: number) => {
    raf = 0;
    if (!shouldRun()) return;
    raf = requestAnimationFrame(frame);
    const dt = last ? now - last : 16;
    last = now;
    acc += dt;
    // While the page scrolls, half the frames are enough: the compositor
    // has the scroll to do.
    const every = frameStep || (now < scrollingUntil ? 1000 / 30 : 0);
    if (every && acc < every - 2) return;
    const elapsed = Math.min(acc, 50) / 1000;
    acc = 0;
    if (!state) return;
    updateView();
    if (finePointer) {
      const active = now - pointerAt < 2200;
      spotLevel += ((active ? 1 : 0) - spotLevel) * Math.min(1, elapsed * (active ? 3 : 1.5));
      if (active && now - lastEmit > 320) {
        if (emitNear(state, px, py, 150)) lastEmit = now;
      }
    }
    step(state, elapsed);
    paint();
  };

  const shouldRun = () => !disposed && visible && !document.hidden && !reducedQuery.matches && !!state;

  const run = () => {
    if (shouldRun()) {
      if (!raf) {
        last = 0;
        acc = 0;
        raf = requestAnimationFrame(frame);
      }
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  const schedule = (delay: number) => {
    if (timer) clearTimeout(timer);
    if (idle && "cancelIdleCallback" in window) window.cancelIdleCallback(idle);
    idle = 0;
    timer = window.setTimeout(() => {
      timer = 0;
      if ("requestIdleCallback" in window) idle = window.requestIdleCallback(build, { timeout: 600 });
      else build();
    }, delay);
  };

  // Start once the first screen has settled: after first paint, after the
  // web font, and after the entrance, which also keeps the measuring clear
  // of the lines still rising.
  const sinceMount = performance.now();
  const start = () => {
    if (disposed) return;
    const waited = performance.now() - sinceMount;
    schedule(Math.max(0, ENTRANCE_MS - waited));
  };
  if (document.fonts?.ready) document.fonts.ready.then(start, start);
  else start();

  const resize = new ResizeObserver(() => {
    if (built) schedule(200);
  });
  resize.observe(host);

  const io = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    run();
  });
  io.observe(host);

  const onVisibility = () => run();
  document.addEventListener("visibilitychange", onVisibility);

  const onReduced = () => {
    built = "";
    if (state) schedule(0);
  };
  reducedQuery.addEventListener("change", onReduced);

  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || !visible) return;
    const r = host.getBoundingClientRect();
    const x = event.clientX - r.left;
    const y = event.clientY - r.top;
    if (x < 0 || y < 0 || x > r.width || y > r.height) return;
    px = x;
    py = y;
    pointerAt = performance.now();
  };
  if (finePointer) window.addEventListener("pointermove", onPointer, { passive: true });

  const onScroll = () => {
    scrollingUntil = performance.now() + 150;
  };
  window.addEventListener("scroll", onScroll, { passive: true });

  return () => {
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    if (timer) clearTimeout(timer);
    if (idle && "cancelIdleCallback" in window) window.cancelIdleCallback(idle);
    resize.disconnect();
    io.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    reducedQuery.removeEventListener("change", onReduced);
    if (finePointer) window.removeEventListener("pointermove", onPointer);
    window.removeEventListener("scroll", onScroll);
    if (swapTimer) clearTimeout(swapTimer);
    // Hand the pixel memory back at once rather than at collection.
    currentCanvas.width = 0;
    currentCanvas.height = 0;
    for (const layer of layers) layer.textContent = "";
    state = null;
  };
}
