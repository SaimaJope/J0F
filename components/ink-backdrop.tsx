"use client";

import { useEffect, useRef } from "react";

// Light across a grid.
//
// Behind the ink sections: long, soft bands of teal light drift slowly across
// the surface, the way light moves over brushed metal or a lit ceiling. A
// hairline grid with small squares at its crossings (the logo is built from
// squares) shows only where the light passes. A pointer adds one more light
// that follows lazily.
//
// Two passes in WebGL 1: the light is rendered at half resolution into a
// texture (the bands, the pointer, the quiet areas and the contrast
// ceiling), then a cheap full-resolution pass adds the hairline grid, the
// brushed sheen from a small tile and a fine grain that keeps the gradients
// from banding.
//
// Order of appearance: the CSS fallback (.ink-backdrop in globals.css) is
// there from the first paint, without JavaScript too. After hydration and
// once the browser is idle, the canvas draws its first frame and fades in
// over it, behind the hero's own entrance. With reduced motion, or when the
// browser renders WebGL in software, it draws one still frame. It stops
// completely while off screen or in a hidden tab.
//
// The header: the light fades out over the top 140px of the hero, so at the
// top of the page the header bar and the hero still read as one flat ink
// surface, and nothing changes when the header gets its hairline.
//
// Elements marked data-quiet inside the section (running text, the form)
// keep the light low behind them, so small text keeps its contrast.

export type InkBackdropVariant = "hero" | "contact";

type Shape = {
  // Start time in seconds: the composition of the first frame and of the
  // still frame with reduced motion.
  t0: number;
  // Angle of the bands, radians, y pointing down.
  angle: number;
  // Overall strength.
  gain: number;
  // How much the light keeps to the right (0 = even, 1 = right only).
  bias: number;
  // Fades at the top and bottom edge, CSS px, so the section meets the
  // header and the next surface without an edge in the light.
  fadeTop: number;
  fadeBottom: number;
  // Phase offset so two sections on one page do not look the same.
  seed: number;
  // Strength of the light below the hero's rule (or low in the section).
  below: number;
};

const shapes: Record<InkBackdropVariant, Shape> = {
  hero: { t0: 34, angle: 1.25, gain: 0.75, bias: 0.85, fadeTop: 140, fadeBottom: 0, seed: 0, below: 0.55 },
  // The form fills the right column here, so the light comes in along the
  // right edge and starts well below the white section above.
  contact: { t0: 61, angle: 1.42, gain: 0.68, bias: 0.7, fadeTop: 190, fadeBottom: 120, seed: 3.7, below: 0.7 }
};

// Quiet field, CSS px: a wide blur of the text blocks shapes the light, a
// tight one holds the contrast ceiling.
const FIELD_STEP = 8;
const WIDE = { margin: 48, blur: 110 };
const TIGHT = { margin: 72, blur: 28 };

export function InkBackdrop({ variant = "hero" }: { variant?: InkBackdropVariant }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    const section = host?.parentElement;
    if (!host || !canvas || !section) return;
    return startBackdrop(host, canvas, section, shapes[variant]);
  }, [variant]);

  return (
    <div ref={hostRef} aria-hidden className="ink-backdrop" data-variant={variant}>
      <canvas ref={canvasRef} className="ink-backdrop-canvas" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shaders

const head = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
`;

const vertexSource = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

// Light, at reduced resolution. Everything that varies slowly across the
// surface happens here, at a quarter of the pixels: the bands, the pointer,
// the quiet field and the contrast ceiling.
// r: weight of the deep teal, g: weight of the light tint (x2),
// b: how strongly the grid catches the light.
const lightSource = `${head}
uniform vec2 uRes;
uniform vec2 uSize;
uniform float uTime;
uniform vec3 uPointer;
uniform sampler2D uField; // r: wide quiet field, g: tight quiet field
uniform vec4 uShape;   // angle, gain, bias, seed
uniform vec3 uFade;    // top, bottom, quiet level
uniform vec3 uFall;    // the light falls off between these heights (CSS px), to this level
uniform vec2 uCap;     // luminance ceiling: anywhere, behind quiet text
uniform vec4 uAnchor;  // main blade: x, y (CSS px), drift (px), offset of the thin blade (px)
uniform vec3 uUpper;   // broad blade: x, y (CSS px), drift (px)

const vec3 ink = vec3(8.0, 35.0, 42.0) / 255.0;  // #08232a
const vec3 deep = vec3(0.059, 0.412, 0.486);     // #0f697c
const vec3 tint = vec3(0.498, 0.784, 0.839);     // #7fc8d6

// A long blade of light through point c, along direction d, width w. The
// edge that faces the text (left) is sharp, the side toward the edge of the
// section falls off slowly, like light through a slot. Returns (halo, core,
// edge): edge is a thin bright line along the blade, like a reflection on a
// metal edge.
vec3 band(vec2 q, vec2 d, vec2 c, float w, float t, float seed) {
  vec2 n = vec2(-d.y, d.x);
  vec2 r = q - c;
  float s = dot(r, d);
  float u = dot(r, n);
  // A gentle bend, like a sheet of light over a vaulted ceiling.
  u += 0.03 * sin(s * 1.9 + t * 0.09 + seed) + 0.01 * sin(s * 4.3 - t * 0.07 + seed * 1.7);
  float x = u / w;
  float halo = exp(-x * x * mix(1.0, 7.0, step(0.0, x)));
  float core = exp(-x * x * 40.0);
  float edge = exp(-(x + 0.08) * (x + 0.08) * 500.0);
  // Brightness travels along the blade.
  float travel = 0.35 + 0.65 * smoothstep(0.15, 0.85, noise(vec2(s * 1.4 - t * 0.2, seed * 7.0)));
  return vec3(halo, core, edge) * travel;
}

float luminance(vec3 c) {
  vec3 lin = pow((c + 0.055) / 1.055, vec3(2.4));
  return dot(lin, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes * uSize;
  float unit = max(uSize.x, 560.0);
  vec2 q = css / unit;
  float t = uTime;
  float seed = uShape.w;
  float a = uShape.x;
  float xr = css.x / uSize.x;

  vec2 d1 = vec2(cos(a), sin(a));
  vec2 d2 = vec2(cos(a + 0.12), sin(a + 0.12));
  vec2 d3 = vec2(cos(a - 0.2), sin(a - 0.2));

  // The anchors are planned on the CPU from the layout: the main blade and
  // its thin companion run through the empty lane beside the text, the
  // broad one through the empty space above it. They drift within it.
  vec2 c1 = vec2(uAnchor.x + uAnchor.z * sin(t * 0.045 + seed), uAnchor.y) / unit;
  vec2 c2 = vec2(uAnchor.x + uAnchor.w + uAnchor.z * 0.8 * sin(t * 0.06 + 1.3 + seed), uAnchor.y) / unit;
  vec2 c3 = vec2(uUpper.x + uUpper.z * sin(t * 0.037 + 2.6 + seed), uUpper.y) / unit;

  vec3 b1 = band(q, d1, c1, 0.15, t, seed + 0.0);
  vec3 b2 = band(q, d2, c2, 0.06, t * 1.2, seed + 2.0);
  vec3 b3 = band(q, d3, c3, 0.22, t * 0.9, seed + 4.0);

  // A broad cool spill from beyond the top right corner.
  vec2 o = (css - vec2(uSize.x * 1.02, -uSize.y * 0.1)) / unit;
  float spill = exp(-dot(o, o) * 2.4);

  // Quiet field: the text blocks, blurred wide (r) for the look and tight
  // (g) for the contrast ceiling. Computed on the CPU when the layout
  // changes.
  vec2 field = texture2D(uField, css / uSize).rg;

  // The pointer's own light: a soft pool that mostly shows the grid, never
  // behind the text.
  vec2 pd = (css - uPointer.xy) / max(unit, 1100.0);
  float pl = exp(-dot(pd, pd) * 60.0) * uPointer.z * (1.0 - field.r);

  float mid = b2.x * 0.15 + b1.y * 0.17;
  float A = b1.x * 0.34 + spill * 0.22 + b3.x * 0.14 + mid * 0.5 + pl * 0.09;
  float B = mid * 0.5 + b2.y * 0.12 + (b1.z + b2.z) * 0.12 + pl * 0.05;
  // The grid shows only inside the blades (and under the pointer).
  float grip = (b1.y * 0.8 + b2.y + b1.x * 0.35 + b2.x * 0.3 + (b1.z + b2.z) * 0.5)
             * smoothstep(0.2, 0.6, b1.x + b2.x) + pl * 1.3;

  // Keep the left side, where the text column is, calmer.
  float side = mix(1.0, smoothstep(-0.05, 0.85, xr), uShape.z);
  float fade = smoothstep(0.0, max(uFade.x, 1.0), css.y)
             * smoothstep(0.0, max(uFade.y, 1.0), uSize.y - css.y + step(uFade.y, 0.5) * 1e4);
  // The light falls from the top: below the hero's rule, where the small
  // text is, it gets less.
  float fall = mix(1.0, uFall.z, smoothstep(uFall.x, uFall.y, css.y));
  float hush = smoothstep(0.0, 1.0, field.r);
  float k = side * fade * fall * uShape.y * mix(1.0, uFade.z, hush);
  A *= k;
  B *= k;
  // The grid fades out well before the text, never at the ceiling's edge.
  grip = min(grip * k * (1.0 - hush), 1.0);

  // Contrast guard, in two steps. The brightest colour the full-resolution
  // pass can make here (sheen at its peak, grain) stays under a luminance
  // ceiling, with a soft knee so the light flattens out instead of
  // clipping. Then the grid is held back so that a grid square on top of
  // that still stays under the second ceiling. Behind quiet text both are
  // uCap.y, so #93a7ab text keeps 4.5:1; elsewhere the light may reach
  // uCap.x and a grid square 0.28, so large white text keeps 3:1.
  float near = smoothstep(0.05, 0.93, field.g);
  float cap = mix(uCap.x, uCap.y, near);
  float capGrid = mix(0.28, uCap.y, near);
  vec3 base = ink + 0.7 / 255.0;
  vec3 light = (deep * A + tint * B) * 1.07;
  float y = luminance(base + light);
  float knee = cap * 0.6;
  if (y > knee) {
    float target = knee + (cap - knee) * (1.0 - exp(-(y - knee) / (cap - knee)));
    float lo = 0.0;
    float hi = 1.0;
    for (int i = 0; i < 7; i++) {
      float m = 0.5 * (lo + hi);
      if (luminance(base + light * m) > target) hi = m; else lo = m;
    }
    A *= lo;
    B *= lo;
    light *= lo;
  }
  vec3 square = tint * 0.65 * grip;
  if (luminance(base + light + square) > capGrid) {
    float lo = 0.0;
    float hi = 1.0;
    for (int i = 0; i < 6; i++) {
      float m = 0.5 * (lo + hi);
      if (luminance(base + light + square * m) > capGrid) hi = m; else lo = m;
    }
    grip *= lo;
  }
  gl_FragColor = vec4(A, B * 2.0, grip, 1.0);
}
`;

// Full resolution, per pixel only what needs to be sharp: the grid, the
// brushed sheen (from a small tile), the grain.
const compositeSource = `${head}
uniform sampler2D uLight;
uniform sampler2D uSheen;
uniform vec2 uCanvas;   // device px
uniform float uDpr;
uniform float uCell;    // grid cell, device px
uniform vec2 uOffset;   // grid offset, device px
uniform vec2 uDir;      // band direction
uniform float uTime;

const vec3 ink = vec3(8.0, 35.0, 42.0) / 255.0;
const vec3 deep = vec3(0.059, 0.412, 0.486);
const vec3 tint = vec3(0.498, 0.784, 0.839);

void main() {
  vec4 l = texture2D(uLight, gl_FragCoord.xy / uCanvas);
  vec3 light = deep * l.r + tint * (l.g * 0.5);
  float grip = l.b;

  // Pixel index, y down. Hairlines one device pixel wide, a small square
  // where they cross.
  vec2 px = floor(vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y));
  vec2 g = mod(px - uOffset, uCell);
  float line = max(step(g.x, 0.5), step(g.y, 0.5));
  float ns = floor(2.0 * uDpr + 0.5);
  vec2 gn = mod(px - uOffset + floor(ns * 0.5), uCell);
  float node = step(gn.x, ns - 0.5) * step(gn.y, ns - 0.5);
  float grid = max(line * 0.5, node * 1.3);

  // Brushed sheen: fine streaks along the bands, and broader ones.
  vec2 css = px / uDpr;
  vec2 r = vec2(dot(css, uDir), dot(css, vec2(-uDir.y, uDir.x)));
  float sheen = texture2D(uSheen, vec2(r.x / 512.0, r.y / 128.0)).r * 0.5
              + texture2D(uSheen, vec2(r.x / 4096.0 + 0.37, r.y / 1536.0)).r * 0.5;

  vec3 col = ink + light * (0.93 + 0.14 * sheen) + tint * grid * grip * 0.5;

  // Grain: dithers the gradients, a touch more where it is lit.
  float lum = dot(light, vec3(0.3, 0.6, 0.1));
  float n = hash(px + fract(uTime * 7.31) * 113.0) - 0.5;
  col += n * (1.4 / 255.0 + lum * 0.10) * step(0.0015, lum);

  gl_FragColor = vec4(col, 1.0);
}
`;

// Brushed metal, as a small repeating tile: streaks along x, a random
// brightness per row, varying slowly along its length.
function sheenTile(size: number) {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const rows = Array.from({ length: size }, random);
  const phase = Array.from({ length: size }, random);
  const data = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = (rows[(y + size - 1) % size] + 2 * rows[y] + rows[(y + 1) % size]) / 4;
    for (let x = 0; x < size; x++) {
      const along = 0.7 + 0.3 * Math.cos(2 * Math.PI * (x / size + phase[y]) * 2);
      data[y * size + x] = Math.round(255 * Math.min(1, v * along * 1.25));
    }
  }
  return data;
}

// ---------------------------------------------------------------------------
// Runtime

type Programs = {
  light: WebGLProgram;
  composite: WebGLProgram;
  buffer: WebGLBuffer;
  texture: WebGLTexture;
  sheen: WebGLTexture;
  fbo: WebGLFramebuffer;
  field: WebGLTexture;
  u: Record<string, WebGLUniformLocation | null>;
};

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function link(gl: WebGLRenderingContext, vs: WebGLShader, source: string) {
  const fs = compile(gl, gl.FRAGMENT_SHADER, source);
  const program = gl.createProgram();
  if (!fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.bindAttribLocation(program, 0, "aPos");
  gl.linkProgram(program);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

function createPrograms(gl: WebGLRenderingContext): Programs | null {
  const vs = compile(gl, gl.VERTEX_SHADER, vertexSource);
  if (!vs) return null;
  const light = link(gl, vs, lightSource);
  const composite = link(gl, vs, compositeSource);
  gl.deleteShader(vs);
  const buffer = gl.createBuffer();
  const texture = gl.createTexture();
  const sheen = gl.createTexture();
  const fbo = gl.createFramebuffer();
  const field = gl.createTexture();
  if (!light || !composite || !buffer || !texture || !sheen || !fbo || !field) return null;

  // One triangle that covers the viewport.
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const tile = 128;
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, sheen);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, tile, tile, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, sheenTile(tile));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);

  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, field);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.activeTexture(gl.TEXTURE0);

  const u: Programs["u"] = {};
  for (const name of ["uRes", "uSize", "uTime", "uPointer", "uField", "uShape", "uFade", "uCap", "uAnchor", "uUpper", "uFall"]) {
    u[`l.${name}`] = gl.getUniformLocation(light, name);
  }
  for (const name of ["uLight", "uSheen", "uCanvas", "uDpr", "uCell", "uOffset", "uDir", "uTime"]) {
    u[`c.${name}`] = gl.getUniformLocation(composite, name);
  }
  return { light, composite, buffer, texture, sheen, fbo, field, u };
}

function deletePrograms(gl: WebGLRenderingContext, p: Programs) {
  gl.deleteProgram(p.light);
  gl.deleteProgram(p.composite);
  gl.deleteBuffer(p.buffer);
  gl.deleteTexture(p.texture);
  gl.deleteTexture(p.sheen);
  gl.deleteFramebuffer(p.fbo);
  gl.deleteTexture(p.field);
}

// Smooth step of a Gaussian blur across an edge (logistic approximation of
// the normal CDF).
const blurStep = (z: number) => 1 / (1 + Math.exp(-1.702 * z));

// One axis of a blurred box, sampled at the centres of the field's cells.
function blurAxis(out: Float32Array, from: number, to: number, margin: number, blur: number) {
  for (let i = 0; i < out.length; i++) {
    const x = (i + 0.5) * FIELD_STEP;
    out[i] = blurStep((x - from + margin) / blur) * blurStep((to + margin - x) / blur);
  }
}

// The quiet field as RGBA bytes: r the wide blur, g the tight one, each the
// union of the blurred boxes (1 - product of their complements).
function quietField(rects: number[][], w: number, h: number) {
  const restWide = new Float32Array(w * h).fill(1);
  const restTight = new Float32Array(w * h).fill(1);
  const wx = new Float32Array(w);
  const wy = new Float32Array(h);
  const tx = new Float32Array(w);
  const ty = new Float32Array(h);
  for (const [x0, y0, x1, y1] of rects) {
    blurAxis(wx, x0, x1, WIDE.margin, WIDE.blur);
    blurAxis(wy, y0, y1, WIDE.margin, WIDE.blur);
    blurAxis(tx, x0, x1, TIGHT.margin, TIGHT.blur);
    blurAxis(ty, y0, y1, TIGHT.margin, TIGHT.blur);
    for (let j = 0; j < h; j++) {
      if (wy[j] < 1e-3 && ty[j] < 1e-3) continue;
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        restWide[k] *= 1 - wx[i] * wy[j];
        restTight[k] *= 1 - tx[i] * ty[j];
      }
    }
  }
  const data = new Uint8Array(w * h * 4);
  for (let k = 0; k < w * h; k++) {
    data[k * 4] = Math.round(255 * (1 - restWide[k]));
    data[k * 4 + 1] = Math.round(255 * (1 - restTight[k]));
  }
  return data;
}

function whenIdle(callback: () => void, timeout: number) {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(callback, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(callback, 200);
  return () => clearTimeout(id);
}

function startBackdrop(
  host: HTMLElement,
  canvas: HTMLCanvasElement,
  section: HTMLElement,
  shape: Shape
): () => void {
  const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  let reduce = reduceQuery.matches;

  let gl: WebGLRenderingContext | null = null;
  let programs: Programs | null = null;
  let failed = false;
  let lost = false;
  let lowPower = false;
  let near = false;
  let visible = false;
  let disposed = false;

  let raf = 0;
  let last = 0;
  let time = shape.t0;
  let fps30 = false;

  let cssW = 0;
  let cssH = 0;
  let dpr = 1;
  let lightW = 1;
  let lightH = 1;
  let sizeDirty = true;

  // Layout, in CSS px from the top left of the section.
  let rule = 0;
  const register = { x: 0, y: 0 };
  const anchor = [0, 0, 0, 0];
  const upper = [0, 0, 0];
  const fall = [0, 0, 1];
  let field = { w: 1, h: 1, data: new Uint8Array(4) };

  // The pointer light rests here until a pointer arrives.
  const pointer = { x: 0, y: 0, amount: 0, clientX: 0, clientY: 0, seen: false, placed: false };

  let cancelStart: (() => void) | null = null;
  let resizeTimer = 0;
  let readyFrame = 0;

  const smallScreen = () => Math.min(window.innerWidth, window.screen.width || Infinity) < 768;

  // The extent of the text inside an element, which is often much smaller
  // than the element's own box.
  function textExtent(element: Element, range: Range, box: DOMRect) {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue;
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      left = Math.min(left, r.left);
      top = Math.min(top, r.top);
      right = Math.max(right, r.right);
      bottom = Math.max(bottom, r.bottom);
    }
    if (left === Infinity) return null;
    return [left - box.left - 8, top - box.top - 8, right - box.left + 8, bottom - box.top + 8];
  }

  function measure() {
    const box = host.getBoundingClientRect();
    cssW = Math.max(1, Math.round(box.width));
    cssH = Math.max(1, Math.round(box.height));
    const small = smallScreen();
    // Each canvas pixel covers a whole number of device pixels, so the
    // hairlines stay crisp on 2.625x and 2.75x phones too.
    const device = window.devicePixelRatio || 1;
    const cap = lowPower ? 1 : small ? 1.5 : 2;
    dpr = device <= cap ? device : device / Math.ceil(device / cap);
    fps30 = small || lowPower || (navigator.hardwareConcurrency || 8) <= 4;

    // The hero's hairline rule: the grid is registered to it, and the light
    // falls off below it.
    const ruleElement = section.querySelector("[data-rule]");
    const marked = section.querySelectorAll("[data-quiet]");
    const ruleBox = ruleElement?.getBoundingClientRect();
    rule = ruleBox ? ruleBox.top - box.top : 0;
    const frame = ruleBox ?? marked[marked.length - 1]?.getBoundingClientRect();
    register.x = frame ? frame.left - box.left : 0;
    register.y = frame ? frame.top - box.top : 0;

    const range = document.createRange();
    const rects: number[][] = [];
    marked.forEach((element) => {
      const r = textExtent(element, range, box);
      if (r) rects.push(r);
    });
    field = {
      w: Math.ceil(cssW / FIELD_STEP),
      h: Math.ceil(cssH / FIELD_STEP),
      data: new Uint8Array(4)
    };
    field.data = quietField(rects, field.w, field.h);

    // Plan the composition. The main blade runs down the empty lane right
    // of the text that sits below the rule (in the hero) or of the form;
    // where there is no room for it, it moves up into the space above.
    let laneLeft = 0;
    let laneMiddle = cssH * 0.6;
    for (const [x0, y0, x1, y1] of rects) {
      if (rule && y1 < rule) continue;
      if (x1 > laneLeft && x0 > cssW * 0.3) {
        laneLeft = x1;
        laneMiddle = (y0 + y1) / 2;
      }
    }
    const lane = cssW - laneLeft;
    const room = rule ? rule : cssH * 0.45;
    // Below the rule the light gets less; where it has no lane beside the
    // text, it is gone before the text begins.
    if (rule) fall.splice(0, 3, rule - 80, rule + 340, shape.below);
    else fall.splice(0, 3, cssH * 0.3, cssH, shape.below);
    if (laneLeft && lane >= 200) {
      anchor.splice(0, 4, laneLeft + lane * 0.56, laneMiddle, lane * 0.13, lane * 0.24);
    } else if (rule) {
      anchor.splice(0, 4, cssW * 0.8, room * 0.5, cssW * 0.05, cssW * 0.09);
      fall.splice(0, 3, rule * 0.7, rule + 48, 0.1);
    } else {
      anchor.splice(0, 4, cssW - Math.max(lane * 0.45, 40), laneMiddle, Math.min(lane * 0.12, 24), 36);
    }
    upper.splice(0, 3, cssW * (rule ? 0.74 : 0.86), room * 0.45, cssW * 0.05);

    if (!pointer.placed) {
      pointer.x = cssW * 0.78;
      pointer.y = cssH * 0.4;
      pointer.placed = true;
    }
    sizeDirty = true;
  }

  function applySize(g: WebGLRenderingContext, p: Programs) {
    sizeDirty = false;
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const scale = lowPower ? 0.35 : 0.5;
    lightW = Math.max(1, Math.round(cssW * scale));
    lightH = Math.max(1, Math.round(cssH * scale));
    g.bindTexture(g.TEXTURE_2D, p.texture);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, lightW, lightH, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    g.activeTexture(g.TEXTURE2);
    g.bindTexture(g.TEXTURE_2D, p.field);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, field.w, field.h, 0, g.RGBA, g.UNSIGNED_BYTE, field.data);
    g.activeTexture(g.TEXTURE0);

    // Grid: 56px squares (40px on phones), registered to the layout: a line
    // lies exactly on the hero's rule and on the left edge of the content.
    const cell = Math.round((cssW < 640 ? 40 : 56) * dpr);
    const wrap = (v: number) => ((Math.round(v * dpr) % cell) + cell) % cell;

    g.useProgram(p.light);
    g.uniform1i(p.u["l.uField"], 2);
    g.uniform2f(p.u["l.uRes"], lightW, lightH);
    g.uniform2f(p.u["l.uSize"], cssW, cssH);
    g.uniform4f(p.u["l.uShape"], shape.angle, shape.gain, cssW < 640 ? 0.35 : shape.bias, shape.seed);
    g.uniform3f(p.u["l.uFade"], shape.fadeTop, shape.fadeBottom, 0.2);
    g.uniform3f(p.u["l.uFall"], fall[0], fall[1], fall[2]);
    // Ceilings of relative luminance for the light: 0.2 anywhere, 0.036
    // behind quiet text (#93a7ab keeps 4.5:1).
    g.uniform2f(p.u["l.uCap"], 0.15, 0.036);
    g.uniform4f(p.u["l.uAnchor"], anchor[0], anchor[1], anchor[2], anchor[3]);
    g.uniform3f(p.u["l.uUpper"], upper[0], upper[1], upper[2]);

    g.useProgram(p.composite);
    g.uniform1i(p.u["c.uLight"], 0);
    g.uniform1i(p.u["c.uSheen"], 1);
    g.uniform2f(p.u["c.uCanvas"], w, h);
    g.uniform1f(p.u["c.uDpr"], dpr);
    g.uniform1f(p.u["c.uCell"], cell);
    g.uniform2f(p.u["c.uOffset"], wrap(register.x), wrap(register.y));
    g.uniform2f(p.u["c.uDir"], Math.cos(shape.angle), Math.sin(shape.angle));
  }

  function draw() {
    const g = gl;
    const p = programs;
    if (!g || !p || lost) return;
    if (sizeDirty) applySize(g, p);

    g.bindFramebuffer(g.FRAMEBUFFER, p.fbo);
    g.viewport(0, 0, lightW, lightH);
    g.useProgram(p.light);
    g.uniform1f(p.u["l.uTime"], time);
    g.uniform3f(p.u["l.uPointer"], pointer.x, pointer.y, pointer.amount);
    g.drawArrays(g.TRIANGLES, 0, 3);

    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, canvas.width, canvas.height);
    g.useProgram(p.composite);
    g.activeTexture(g.TEXTURE0);
    g.bindTexture(g.TEXTURE_2D, p.texture);
    g.uniform1f(p.u["c.uTime"], time);
    g.drawArrays(g.TRIANGLES, 0, 3);
  }

  function updatePointer(dt: number) {
    if (!finePointer || !pointer.seen) return;
    const box = host.getBoundingClientRect();
    const x = pointer.clientX - box.left;
    const y = pointer.clientY - box.top;
    const inside = x >= 0 && y >= 0 && x <= box.width && y <= box.height;
    // Heavy easing: the light takes a second or two to arrive.
    const follow = 1 - Math.exp(-dt * 1.2);
    pointer.x += (x - pointer.x) * follow;
    pointer.y += (y - pointer.y) * follow;
    pointer.amount += ((inside ? 1 : 0) - pointer.amount) * (1 - Math.exp(-dt * 0.9));
  }

  const running = () =>
    !!programs && !lost && !reduce && !lowPower && visible && !document.hidden && !disposed;

  function frame(now: number) {
    raf = 0;
    if (!running()) return;
    raf = window.requestAnimationFrame(frame);
    // The light moves slowly: 60 frames a second at most, 30 on small or
    // modest devices, whatever the display's refresh rate.
    const minInterval = fps30 ? 1000 / 30 - 3 : 1000 / 60 - 2;
    if (last && now - last < minInterval) return;
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / 60;
    last = now;
    time += dt;
    updatePointer(dt);
    draw();
  }

  function schedule() {
    if (running()) {
      if (!raf) {
        last = 0;
        raf = window.requestAnimationFrame(frame);
      }
    } else if (raf) {
      window.cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  function showWhenDrawn() {
    // One frame at opacity 0 first, so the fade always runs.
    readyFrame = window.requestAnimationFrame(() => {
      readyFrame = 0;
      host.setAttribute("data-ready", "");
    });
  }

  function init() {
    cancelStart = null;
    if (disposed || failed || gl) return;
    const attributes: WebGLContextAttributes = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: "low-power",
      failIfMajorPerformanceCaveat: true
    };
    let context = canvas.getContext("webgl", attributes);
    if (!context) {
      // Software rendering: one still frame at a lower resolution, no loop.
      context = canvas.getContext("webgl", { ...attributes, failIfMajorPerformanceCaveat: false });
      lowPower = true;
    }
    const p = context ? createPrograms(context) : null;
    if (!context || !p) {
      // The CSS fallback stays.
      context?.getExtension("WEBGL_lose_context")?.loseContext();
      failed = true;
      return;
    }
    gl = context;
    programs = p;
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    measure();
    draw();
    showWhenDrawn();
    schedule();
  }

  function onLost(event: Event) {
    event.preventDefault();
    lost = true;
    programs = null;
    host.removeAttribute("data-ready");
    schedule();
  }

  function onRestored() {
    if (!gl) return;
    programs = createPrograms(gl);
    lost = !programs;
    if (!programs) return;
    sizeDirty = true;
    draw();
    showWhenDrawn();
    schedule();
  }

  // Start once the section is near the screen, after first paint and when
  // the browser has a moment.
  const startObserver = new IntersectionObserver(
    (entries) => {
      near = entries[entries.length - 1].isIntersecting;
      if (near && !gl && !failed && !cancelStart) {
        cancelStart = whenIdle(init, 900);
      }
    },
    { rootMargin: "120px 0px" }
  );
  startObserver.observe(host);

  // Draw only while some of the section is actually on screen: not in the
  // margin above, and not while all that is left of it is under the opaque
  // sticky header.
  let viewObserver: IntersectionObserver | null = null;
  let headerHeight = -1;
  function observeView() {
    const header = document.querySelector(".site-header");
    const height = header ? Math.round(header.getBoundingClientRect().height) : 0;
    if (height === headerHeight) return;
    headerHeight = height;
    viewObserver?.disconnect();
    viewObserver = new IntersectionObserver(
      (entries) => {
        visible = entries[entries.length - 1].isIntersecting;
        schedule();
      },
      { rootMargin: `-${height}px 0px 0px 0px` }
    );
    viewObserver.observe(host);
  }
  observeView();

  // Size changes (window, fonts, a form message) arrive debounced; until
  // then the canvas simply stretches.
  const resizeObserver = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      observeView();
      if (!programs) return;
      measure();
      if (!running()) draw();
    }, 150);
  });
  resizeObserver.observe(host);
  // Text settles after the entrance and the web font; measure the quiet
  // areas again then.
  const settleTimer = window.setTimeout(() => {
    if (programs) {
      measure();
      if (!running()) draw();
    }
  }, 1400);

  const onVisibility = () => schedule();
  document.addEventListener("visibilitychange", onVisibility);

  const onMotionPreference = () => {
    reduce = reduceQuery.matches;
    schedule();
    if (!running() && programs) draw();
  };
  reduceQuery.addEventListener("change", onMotionPreference);

  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    pointer.clientX = event.clientX;
    pointer.clientY = event.clientY;
    pointer.seen = true;
  };
  const onLeave = (event: MouseEvent) => {
    if (event.relatedTarget) return;
    pointer.clientX = -1e5;
    pointer.clientY = -1e5;
  };
  if (finePointer) {
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("mouseout", onLeave, { passive: true });
  }

  return () => {
    disposed = true;
    cancelStart?.();
    if (raf) window.cancelAnimationFrame(raf);
    if (readyFrame) window.cancelAnimationFrame(readyFrame);
    window.clearTimeout(resizeTimer);
    window.clearTimeout(settleTimer);
    startObserver.disconnect();
    viewObserver?.disconnect();
    resizeObserver.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    reduceQuery.removeEventListener("change", onMotionPreference);
    window.removeEventListener("pointermove", onPointer);
    document.removeEventListener("mouseout", onLeave);
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    if (gl) {
      if (programs && !gl.isContextLost()) deletePrograms(gl, programs);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    gl = null;
    programs = null;
    host.removeAttribute("data-ready");
  };
}
