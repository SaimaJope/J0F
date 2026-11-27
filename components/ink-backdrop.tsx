"use client";

import { useEffect, useRef } from "react";
import {
  createInkField,
  type FieldEvent,
  type FieldMessage,
  type InkFieldLayout
} from "../lib/ink-field";

// Ink backdrop: electric field lines behind the content of an ink section
// (the field itself is lib/ink-field.ts).
//
// Place it as the first child of a section that is `relative isolate
// overflow-hidden`, with the content above it (`relative z-[1]`).
//
// - Before hydration, without JavaScript and while the field fades in, the
//   section shows a static teal glow from CSS (.ink-backdrop, globals.css).
// - The field starts after the first paint and the heading's entrance, when
//   the browser is idle, and fades in over the glow.
// - It draws in a worker on OffscreenCanvas where the browser can, so the
//   page's own thread only measures the layout and forwards the pointer.
// - It stops when the section is off screen or the tab is hidden.
// - Behind text and form fields it is faded with a soft mask built from the
//   text's own line boxes, so it lives in the empty space.
// - With reduced motion it draws one still frame, and so does the fallback
//   on the page's own thread (no OffscreenCanvas, or the worker failed), so
//   the field never competes with the page for its main thread.

export function InkBackdrop({ layout = "hero" }: { layout?: InkFieldLayout }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const field = fieldRef.current;
    if (!host || !field) return;

    let stop = () => {};
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const start = () => {
      stop();
      stop = runBackdrop(host, field, layout, motionQuery.matches);
    };
    start();
    motionQuery.addEventListener("change", start);
    return () => {
      motionQuery.removeEventListener("change", start);
      stop();
    };
  }, [layout]);

  return (
    <div ref={hostRef} aria-hidden className={`ink-backdrop ink-backdrop--${layout}`}>
      <div ref={fieldRef} className="ink-backdrop__field" />
    </div>
  );
}

type Engine = {
  send: (message: FieldMessage) => void;
  setMask: (mask: HTMLCanvasElement) => void;
  stop: () => void;
};

function runBackdrop(
  host: HTMLElement,
  field: HTMLElement,
  layout: InkFieldLayout,
  reduced: boolean
): () => void {
  const section = host.parentElement ?? host;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const small = window.innerWidth < 768;
  const lowPower = coarse || small || (navigator.hardwareConcurrency || 8) <= 4;
  const maxDpr = coarse || small ? 1.5 : 2;

  let engine: Engine | null = null;
  let canvases: HTMLCanvasElement[] = [];
  let visible = false;
  let scheduled = false;
  let started = false;
  let disposed = false;
  let size = { width: 0, height: 0, dpr: 1 };
  let pointerInside = false;
  let startTimer = 0;
  let idleHandle = 0;
  let resizeTimer = 0;
  let settleTimer = 0;
  let moveTimer = 0;

  const mask = document.createElement("canvas");

  const measure = () => {
    const rect = host.getBoundingClientRect();
    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      dpr: Math.min(window.devicePixelRatio || 1, maxDpr)
    };
  };

  // The field fades in over the CSS glow once it has drawn its first
  // frame with its mask.
  const onEvent = (event: FieldEvent) => {
    if (event.type === "ready" && !disposed) host.setAttribute("data-ready", "");
  };

  // On this thread the field is a still frame, shown as an image: two
  // full-size canvases on the page's own thread cost noticeably on every
  // repaint (pointer moves, scrolling) in some browsers, an image does not.
  let still: HTMLImageElement | null = null;
  let stillUrl = "";
  let stillVersion = 0;
  const showStill = () => {
    const [lines, lights] = canvases;
    if (!lines || !lights || !lines.width || !lines.height) return;
    const version = ++stillVersion;
    const merged = document.createElement("canvas");
    merged.width = lines.width;
    merged.height = lines.height;
    const g = merged.getContext("2d");
    if (!g) return;
    g.drawImage(lines, 0, 0);
    g.globalCompositeOperation = "lighter";
    g.drawImage(lights, 0, 0, merged.width, merged.height);
    merged.toBlob((blob) => {
      merged.width = 0;
      merged.height = 0;
      if (!blob || disposed || version !== stillVersion) return;
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.alt = "";
      img.src = url;
      img.decode().then(
        () => {
          if (disposed || version !== stillVersion) {
            URL.revokeObjectURL(url);
            return;
          }
          still?.remove();
          if (stillUrl) URL.revokeObjectURL(stillUrl);
          still = img;
          stillUrl = url;
          field.append(img);
          for (const c of canvases) c.style.display = "none";
        },
        () => URL.revokeObjectURL(url)
      );
    });
  };
  const dropStill = () => {
    stillVersion++;
    still?.remove();
    still = null;
    if (stillUrl) URL.revokeObjectURL(stillUrl);
    stillUrl = "";
  };

  const freshCanvases = () => {
    for (const c of canvases) c.remove();
    canvases = [document.createElement("canvas"), document.createElement("canvas")];
    field.append(...canvases);
    return canvases;
  };

  // The engine on this thread: the fallback where OffscreenCanvas or
  // workers are missing, or the worker fails to load.
  const localEngine = (): Engine => {
    const [lines, lights] = freshCanvases();
    const timers = new Set<number>();
    const inner = createInkField(
      (event) => (event.type === "still" ? showStill() : onEvent(event)),
      {
        request: (callback) => requestAnimationFrame(callback),
        cancel: (handle) => cancelAnimationFrame(handle)
      },
      {
        set: (fn, ms) => {
          const id = window.setTimeout(() => {
            timers.delete(id);
            fn();
          }, ms);
          timers.add(id);
          return id;
        },
        clear: (id) => {
          window.clearTimeout(id);
          timers.delete(id);
        }
      }
    );
    return {
      send: (message) =>
        inner.handle(message.type === "init" ? { ...message, lines, lights } : message),
      // The engine reads the mask canvas only when told it changed.
      setMask: (canvas) => inner.handle({ type: "mask", mask: canvas }),
      stop: () => {
        inner.handle({ type: "dispose" });
        for (const id of timers) window.clearTimeout(id);
      }
    };
  };

  const workerEngine = (): Engine | null => {
    if (
      typeof Worker === "undefined" ||
      !("transferControlToOffscreen" in HTMLCanvasElement.prototype)
    ) {
      return null;
    }
    let worker: Worker;
    try {
      worker = new Worker(new URL("../lib/ink-field.worker.ts", import.meta.url));
    } catch {
      return null;
    }
    const [lines, lights] = freshCanvases();
    let fallback: Engine | null = null;
    let init: FieldMessage | null = null;
    let lastRun: FieldMessage | null = null;
    let lastResize: FieldMessage | null = null;
    let maskVersion = 0;
    worker.onmessage = (event: MessageEvent<FieldEvent>) => onEvent(event.data);
    // A worker that cannot load hands over to this thread with fresh
    // canvases (the transferred ones cannot be drawn to from here).
    worker.onerror = (event) => {
      event.preventDefault();
      worker.terminate();
      if (disposed || fallback) return;
      fallback = localEngine();
      if (init?.type === "init") fallback.send({ ...init, lowPower: true, reduced: true });
      for (const message of [lastResize, lastRun]) if (message) fallback.send(message);
      fallback.setMask(mask);
    };
    return {
      send: (message) => {
        if (fallback) {
          fallback.send(message);
          return;
        }
        if (message.type === "init") {
          init = message;
          const offLines = lines.transferControlToOffscreen();
          const offLights = lights.transferControlToOffscreen();
          worker.postMessage({ ...message, lines: offLines, lights: offLights }, [
            offLines,
            offLights
          ]);
          return;
        }
        if (message.type === "run") lastRun = message;
        if (message.type === "resize") lastResize = message;
        worker.postMessage(message);
      },
      setMask: (canvas) => {
        if (fallback) {
          fallback.setMask(canvas);
          return;
        }
        const version = ++maskVersion;
        createImageBitmap(canvas).then(
          (bitmap) => {
            if (disposed || fallback || version !== maskVersion) bitmap.close();
            else worker.postMessage({ type: "mask", mask: bitmap }, [bitmap]);
          },
          () => {}
        );
      },
      stop: () => {
        fallback?.stop();
        worker.postMessage({ type: "dispose" });
        worker.terminate();
      }
    };
  };

  // Mask: opaque where the field may show, faded behind each line of text
  // and each form control. Drawn at a quarter of the resolution; the engine
  // stretches it over its canvases. The section's edges fade in CSS.
  const buildMask = () => {
    const g = mask.getContext("2d");
    if (!g) return;
    const scale = 0.25;
    const { width: W, height: H } = size;
    mask.width = Math.max(1, Math.round(W * scale));
    mask.height = Math.max(1, Math.round(H * scale));
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#fff";
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "destination-out";

    const origin = host.getBoundingClientRect();
    const cut = (r: DOMRect, keep: number, padX: number, padY: number, soft: number) => {
      if (r.width < 1 || r.height < 1) return;
      const x = r.left - origin.left;
      const y = r.top - origin.top;
      // Stacked rectangles make a soft edge without canvas filters, which
      // not every browser supports.
      const layers = 6;
      g.fillStyle = `rgba(0,0,0,${1 - Math.pow(keep, 1 / layers)})`;
      for (let i = 0; i < layers; i++) {
        const grow = soft * (1 - i / (layers - 1));
        g.fillRect(
          x - padX - grow,
          y - padY - grow,
          r.width + 2 * (padX + grow),
          r.height + 2 * (padY + grow)
        );
      }
    };

    // Line boxes, not whole blocks, so the space beside short lines stays
    // alive. Large type keeps more of the field than body text.
    const range = document.createRange();
    const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) =>
        node.nodeValue?.trim() && !host.contains(node)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent) continue;
      const style = getComputedStyle(parent);
      const fontSize = parseFloat(style.fontSize) || 16;
      const large =
        fontSize >= 24 || (fontSize >= 18.66 && parseInt(style.fontWeight, 10) >= 700);
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (large) cut(r, 0.35, fontSize * 0.2, fontSize * 0.05, fontSize * 0.5);
        else cut(r, 0.08, fontSize * 0.6, fontSize * 0.35, 22);
      }
    }
    for (const control of section.querySelectorAll("input, select, textarea, button")) {
      if (!host.contains(control)) cut(control.getBoundingClientRect(), 0.08, 4, 4, 22);
    }

    engine?.setMask(mask);
  };

  const setRunning = () => {
    engine?.send({ type: "run", running: visible && !document.hidden });
  };

  const begin = () => {
    idleHandle = 0;
    if (disposed || started) return;
    started = true;
    size = measure();
    const worker = workerEngine();
    engine = worker ?? localEngine();
    engine.send({
      type: "init",
      layout,
      // Each engine puts in its own canvases.
      lines: canvases[0],
      lights: canvases[1],
      ...size,
      lowPower,
      // On this thread, one still frame: no loop on the page's own thread.
      reduced: reduced || !worker
    });
    setRunning();
    // The mask follows the text's line boxes, so it waits for the heading's
    // entrance (and any reveal) to finish moving them.
    whenSettled().then(() => {
      if (!disposed) buildMask();
    });
  };

  // Resolves once the section's running entrance animations and
  // transitions have finished (at most 3s).
  const whenSettled = () => {
    const moving =
      typeof section.getAnimations === "function"
        ? section
            .getAnimations({ subtree: true })
            .filter((a) => a.playState === "running")
            .filter((a) => {
              const end = a.effect?.getComputedTiming().endTime;
              return typeof end === "number" && Number.isFinite(end);
            })
        : [];
    if (!moving.length) return Promise.resolve();
    return new Promise<void>((resolve) => {
      settleTimer = window.setTimeout(resolve, 3000);
      Promise.all(moving.map((a) => a.finished.catch(() => undefined))).then(() => {
        window.clearTimeout(settleTimer);
        resolve();
      });
    });
  };

  // After the first paint (at least 900ms into the page's load, and 300ms
  // after this section mounted, which matters after a client-side
  // navigation), when idle.
  const mountedAt = performance.now();
  const scheduleStart = () => {
    if (scheduled) return;
    scheduled = true;
    const delay = Math.max(0, 900 - performance.now(), mountedAt + 300 - performance.now());
    startTimer = window.setTimeout(() => {
      startTimer = 0;
      if (typeof window.requestIdleCallback === "function") {
        idleHandle = window.requestIdleCallback(begin, { timeout: 600 });
      } else {
        begin();
      }
    }, delay);
  };

  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (!started || disposed) return;
      const next = measure();
      const changed =
        next.width !== size.width || next.height !== size.height || next.dpr !== size.dpr;
      size = next;
      buildMask();
      if (changed) engine?.send({ type: "resize", ...size });
    }, 200);
  };

  // Content that moves into place later (a scroll reveal, an entrance that
  // ran before the field) moves its line boxes: rebuild the mask after it.
  const onMoved = (event: AnimationEvent | TransitionEvent) => {
    if (host.contains(event.target as Node)) return;
    if ("propertyName" in event && !/transform|translate|opacity/.test(event.propertyName)) return;
    window.clearTimeout(moveTimer);
    moveTimer = window.setTimeout(() => {
      if (started && !disposed) buildMask();
    }, 150);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!engine || (event.pointerType !== "mouse" && event.pointerType !== "pen")) return;
    const rect = host.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
    if (!inside && !pointerInside) return;
    pointerInside = inside;
    engine.send({ type: "pointer", x, y, inside });
  };
  const onPointerOut = (event: PointerEvent) => {
    if (event.relatedTarget || !pointerInside) return;
    pointerInside = false;
    engine?.send({ type: "pointer", x: 0, y: 0, inside: false });
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) visible = entry.isIntersecting;
      if (visible) scheduleStart();
      setRunning();
    },
    { rootMargin: "80px 0px" }
  );
  io.observe(host);
  const ro = new ResizeObserver(onResize);
  ro.observe(host);
  // Web fonts move the line boxes the mask follows.
  document.fonts?.ready.then(onResize);

  section.addEventListener("animationend", onMoved, { passive: true });
  section.addEventListener("transitionend", onMoved, { passive: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.addEventListener("pointerout", onPointerOut, { passive: true });
  document.addEventListener("visibilitychange", setRunning);

  return () => {
    disposed = true;
    io.disconnect();
    ro.disconnect();
    window.clearTimeout(startTimer);
    window.clearTimeout(resizeTimer);
    window.clearTimeout(settleTimer);
    window.clearTimeout(moveTimer);
    section.removeEventListener("animationend", onMoved);
    section.removeEventListener("transitionend", onMoved);
    if (idleHandle) window.cancelIdleCallback?.(idleHandle);
    window.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerout", onPointerOut);
    document.removeEventListener("visibilitychange", setRunning);
    engine?.stop();
    engine = null;
    for (const c of canvases) c.remove();
    canvases = [];
    dropStill();
    host.removeAttribute("data-ready");
    mask.width = 0;
    mask.height = 0;
  };
}
