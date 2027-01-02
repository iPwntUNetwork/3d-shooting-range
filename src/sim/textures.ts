import * as THREE from "three";

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

type Ctx2D = CanvasRenderingContext2D;

function makeCanvas(w: number, h: number): { c: HTMLCanvasElement; ctx: Ctx2D } {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return { c, ctx };
}

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function rgba(r: number, g: number, b: number, a = 1): string {
  return `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}

/** fine grayscale grain, drawn scaled over a surface for photographic tooth */
export function noiseCanvas(size = 256, seed = 3, lo = 90, hi = 170): HTMLCanvasElement {
  const { c, ctx } = makeCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const rnd = rng(seed);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = lo + rnd() * (hi - lo);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function grain(ctx: Ctx2D, size: number, w: number, h: number, seed: number, alpha = 0.45, mode: GlobalCompositeOperation = "overlay") {
  const n = noiseCanvas(size, seed);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = mode;
  ctx.drawImage(n, 0, 0, w, h);
  ctx.restore();
}

function texture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ------------------------------------------------------------------ */
/* surfaces                                                            */
/* ------------------------------------------------------------------ */

export interface NoiseOpts {
  size?: number;
  base?: [number, number, number];
  dark?: [number, number, number];
  light?: [number, number, number];
  seed?: number;
  joints?: boolean;
  stains?: number;
}

/** poured, power-trowelled concrete slab (floor) */
export function concreteTexture(o: NoiseOpts = {}): THREE.CanvasTexture {
  const size = o.size ?? 1024;
  const base = o.base ?? [126, 124, 118];
  const dark = o.dark ?? [72, 71, 67];
  const light = o.light ?? [176, 174, 166];
  const rnd = rng(o.seed ?? 11);
  const { c, ctx } = makeCanvas(size, size);
  ctx.fillStyle = rgba(base[0], base[1], base[2]);
  ctx.fillRect(0, 0, size, size);

  // broad trowel blotches
  for (let i = 0; i < 90; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = size * (0.05 + rnd() * 0.2);
    const col = rnd() > 0.45 ? light : dark;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(col[0], col[1], col[2], 0.1 + rnd() * 0.12));
    g.addColorStop(1, rgba(col[0], col[1], col[2], 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // aggregate / pitting
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const s = 0.6 + rnd() * 1.9;
    ctx.fillStyle = rnd() > 0.5 ? rgba(light[0], light[1], light[2], 0.25) : rgba(dark[0], dark[1], dark[2], 0.3);
    ctx.beginPath();
    ctx.arc(x, y, s, 0, Math.PI * 2);
    ctx.fill();
  }
  // rubber marks & stains
  const stains = o.stains ?? 10;
  for (let i = 0; i < stains; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = size * (0.02 + rnd() * 0.08);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(dark[0] * 0.7, dark[1] * 0.7, dark[2] * 0.7, 0.18));
    g.addColorStop(1, rgba(0, 0, 0, 0));
    ctx.fillStyle = g;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.4 + rnd());
    ctx.translate(-x, -y);
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }
  grain(ctx, 512, size, size, (o.seed ?? 11) + 9, 0.35);

  // saw-cut control joints + slab seams
  if (o.joints) {
    ctx.strokeStyle = rgba(dark[0] * 0.55, dark[1] * 0.55, dark[2] * 0.55, 0.85);
    ctx.lineWidth = size * 0.007;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();
    ctx.strokeStyle = rgba(light[0], light[1], light[2], 0.22);
    ctx.lineWidth = size * 0.004;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5 + size * 0.006);
    ctx.lineTo(size, size * 0.5 + size * 0.006);
    ctx.moveTo(size * 0.5 + size * 0.006, 0);
    ctx.lineTo(size * 0.5 + size * 0.006, size);
    ctx.stroke();
  }
  return texture(c, 1, 1);
}

/** painted concrete masonry wall */
export function wallTexture(): THREE.CanvasTexture {
  const size = 1024;
  const rnd = rng(41);
  const { c, ctx } = makeCanvas(size, size);
  const base = [121, 123, 121];
  ctx.fillStyle = rgba(base[0], base[1], base[2]);
  ctx.fillRect(0, 0, size, size);

  // paint mottling
  for (let i = 0; i < 120; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const r = size * (0.04 + rnd() * 0.16);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const l = rnd() > 0.5;
    g.addColorStop(0, l ? rgba(150, 152, 148, 0.16) : rgba(86, 89, 88, 0.18));
    g.addColorStop(1, rgba(0, 0, 0, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // form / board marks
  ctx.strokeStyle = rgba(74, 76, 75, 0.5);
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const y = (size / 4) * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
    ctx.strokeStyle = rgba(168, 170, 166, 0.16);
    ctx.beginPath();
    ctx.moveTo(0, y + 2.5);
    ctx.lineTo(size, y + 2.5);
    ctx.stroke();
    ctx.strokeStyle = rgba(74, 76, 75, 0.5);
  }
  // tie holes
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 8; j++) {
      const x = (size / 8) * (i + 0.5) + (rnd() - 0.5) * 6;
      const y = (size / 4 / 2) * (j + 0.5) + (rnd() - 0.5) * 6;
      if (j % 2 === 0) continue;
      ctx.fillStyle = rgba(88, 90, 88, 0.55);
      ctx.beginPath();
      ctx.arc(x, y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // vertical water streaks
  for (let i = 0; i < 26; i++) {
    const x = rnd() * size;
    const w = 3 + rnd() * 22;
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, rgba(70, 72, 70, 0.16));
    g.addColorStop(0.7, rgba(70, 72, 70, 0.05));
    g.addColorStop(1, rgba(70, 72, 70, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, size * (0.4 + rnd() * 0.6));
  }
  grain(ctx, 512, size, size, 77, 0.3);
  return texture(c, 1, 1);
}

/** perforated acoustic panel fabric */
export function acousticPanelTexture(): THREE.CanvasTexture {
  const size = 512;
  const { c, ctx } = makeCanvas(size, size);
  ctx.fillStyle = "#2b2e31";
  ctx.fillRect(0, 0, size, size);
  grain(ctx, 256, size, size, 5, 0.5, "overlay");
  // perforations
  const step = 16;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const ox = (Math.floor(y / step) % 2) * (step / 2);
      const g = ctx.createRadialGradient(x + ox, y, 0, x + ox, y, 4.4);
      g.addColorStop(0, "rgba(6,7,8,0.95)");
      g.addColorStop(0.7, "rgba(14,15,17,0.8)");
      g.addColorStop(1, "rgba(30,32,34,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x + ox, y, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return texture(c, 1, 1);
}

/** ribbed steel roof deck */
export function ceilingDeckTexture(): THREE.CanvasTexture {
  const size = 512;
  const { c, ctx } = makeCanvas(size, size);
  ctx.fillStyle = "#5b5f63";
  ctx.fillRect(0, 0, size, size);
  const ribs = 8;
  const w = size / ribs;
  for (let i = 0; i < ribs; i++) {
    const x = i * w;
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, "#3c4044");
    g.addColorStop(0.18, "#7b8085");
    g.addColorStop(0.5, "#8a8f94");
    g.addColorStop(0.82, "#6a6f74");
    g.addColorStop(1, "#33373a");
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, w, size);
  }
  grain(ctx, 256, size, size, 13, 0.25);
  return texture(c, 1, 1);
}

/** brushed / galvanised steel */
export function brushedMetalTexture(): THREE.CanvasTexture {
  const size = 512;
  const { c, ctx } = makeCanvas(size, size);
  ctx.fillStyle = "#8d9195";
  ctx.fillRect(0, 0, size, size);
  const rnd = rng(21);
  for (let i = 0; i < 5200; i++) {
    const y = rnd() * size;
    const x = rnd() * size;
    const len = 30 + rnd() * 220;
    ctx.strokeStyle = rnd() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.07)";
    ctx.lineWidth = 0.6 + rnd();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (rnd() - 0.5) * 1.5);
    ctx.stroke();
  }
  return texture(c, 1, 1);
}

/** birch ply / laminate bench top */
export function woodTexture(): THREE.CanvasTexture {
  const size = 512;
  const { c, ctx } = makeCanvas(size, size);
  const rnd = rng(31);
  ctx.fillStyle = "#b99265";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 320; i++) {
    const y = rnd() * size;
    ctx.strokeStyle = rgba(120 + rnd() * 60, 88 + rnd() * 40, 52 + rnd() * 30, 0.28);
    ctx.lineWidth = 0.6 + rnd() * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= size; x += 24) {
      ctx.lineTo(x, y + Math.sin((x + i * 30) * 0.012) * 4 + (rnd() - 0.5) * 3);
    }
    ctx.stroke();
  }
  // knots
  for (let i = 0; i < 4; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 22);
    g.addColorStop(0, "rgba(76,52,28,0.75)");
    g.addColorStop(0.6, "rgba(110,76,42,0.35)");
    g.addColorStop(1, "rgba(140,100,60,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, 24, 13, rnd(), 0, Math.PI * 2);
    ctx.fill();
  }
  grain(ctx, 256, size, size, 3, 0.25);
  return texture(c, 1, 1);
}

/** rubber matting / deceleration granules */
export function rubberTexture(): THREE.CanvasTexture {
  const size = 256;
  const { c, ctx } = makeCanvas(size, size);
  ctx.fillStyle = "#18191a";
  ctx.fillRect(0, 0, size, size);
  const rnd = rng(8);
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    ctx.fillStyle = rnd() > 0.5 ? "rgba(60,62,64,0.6)" : "rgba(8,8,9,0.7)";
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + rnd() * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let y = 0; y < size; y += 32) {
    for (let x = 0; x < size; x += 32) {
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.beginPath();
      ctx.arc(x + 16, y + 16, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return texture(c, 1, 1);
}

/** perforated pegboard for the equipment wall */
export function pegboardTexture(): THREE.CanvasTexture {
  const size = 512;
  const { c, ctx } = makeCanvas(size, size);
  ctx.fillStyle = "#3f4448";
  ctx.fillRect(0, 0, size, size);
  grain(ctx, 256, size, size, 27, 0.3);
  for (let y = 16; y < size; y += 32) {
    for (let x = 16; x < size; x += 32) {
      ctx.fillStyle = "rgba(8,9,10,0.95)";
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(120,126,132,0.25)";
      ctx.beginPath();
      ctx.arc(x, y + 1.6, 4.6, 0.2, Math.PI - 0.2);
      ctx.fill();
    }
  }
  return texture(c, 1, 1);
}

/** diagonal hazard striping */
export function hazardTexture(): THREE.CanvasTexture {
  const size = 128;
  const { c, ctx } = makeCanvas(size, size);
  ctx.fillStyle = "#e0b21c";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#16171a";
  ctx.lineWidth = 0;
  for (let i = -size; i < size * 2; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 22, 0);
    ctx.lineTo(i + 22 - size, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }
  grain(ctx, 128, size, size, 17, 0.35);
  return texture(c, 1, 1);
}

/* ------------------------------------------------------------------ */
/* paper target                                                        */
/* ------------------------------------------------------------------ */

/**
 * Printed geometry of the silhouette target, in texture pixels.
 *
 * `targetTexture()` draws with these numbers and `scoring/Qualification.ts`
 * scores with them, so the ring the player sees and the ring we pay out for are
 * always the same ring. Canvas Y runs down from the top edge.
 */
export const TARGET_ART = {
  texW: 512,
  texH: 1024,
  /** centre of the ring stack */
  ringX: 256,
  ringY: 610,
  /** circle radii outwards: inside the first is the 10 band, then 9..6, and
   *  the paper beyond the last circle is a 5 */
  ringRadii: [86, 128, 170, 212, 254] as const,
  ringWidths: [5, 4, 4, 4, 4] as const,
  /** head ring, worth a full 10 */
  headX: 256,
  headY: 250,
  headR: 46,
} as const;

/** silhouette paper target: printed rings and a dark humanoid silhouette */
export function targetTexture(): THREE.CanvasTexture {
  const w = TARGET_ART.texW;
  const h = TARGET_ART.texH;
  const { c, ctx } = makeCanvas(w, h);
  const rnd = rng(63);

  // paper
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#efeade");
  bg.addColorStop(0.5, "#e6e1d3");
  bg.addColorStop(1, "#dcd6c6");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  grain(ctx, 256, w, h, 4, 0.2);

  // silhouette path (head + shoulders + torso)
  const cx = TARGET_ART.ringX;
  const drawSilhouette = () => {
    ctx.beginPath();
    ctx.arc(cx, 250, 78, Math.PI, 0); // cranium
    ctx.lineTo(cx + 78, 300);
    ctx.quadraticCurveTo(cx + 86, 340, cx + 60, 366); // neck right
    ctx.quadraticCurveTo(cx + 200, 392, cx + 208, 520); // shoulder right
    ctx.lineTo(cx + 168, 700);
    ctx.quadraticCurveTo(cx + 150, 900, cx + 132, 960);
    ctx.lineTo(cx - 132, 960);
    ctx.quadraticCurveTo(cx - 150, 900, cx - 168, 700);
    ctx.lineTo(cx - 208, 520);
    ctx.quadraticCurveTo(cx - 200, 392, cx - 60, 366);
    ctx.quadraticCurveTo(cx - 86, 340, cx - 78, 300);
    ctx.closePath();
  };
  drawSilhouette();
  ctx.fillStyle = "#8c8f92";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#2e3236";
  ctx.stroke();

  // rings
  const centreY = TARGET_ART.ringY;
  const rings: [number, string, number][] = TARGET_ART.ringRadii.map((r, i) => [
    r,
    "#2e3236",
    TARGET_ART.ringWidths[i],
  ]);
  ctx.save();
  // clip rings to the silhouette
  drawSilhouette();
  ctx.clip();
  for (const [r, col, lw] of rings) {
    ctx.beginPath();
    ctx.arc(cx, centreY, r, 0, Math.PI * 2);
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
  // inner bright centre
  ctx.beginPath();
  ctx.arc(cx, centreY, TARGET_ART.ringRadii[0], 0, Math.PI * 2);
  ctx.fillStyle = "rgba(233,228,214,0.75)";
  ctx.fill();
  ctx.restore();

  // head ring hint
  ctx.beginPath();
  ctx.arc(TARGET_ART.headX, TARGET_ART.headY, TARGET_ART.headR, 0, Math.PI * 2);
  ctx.strokeStyle = "#2e3236";
  ctx.lineWidth = 4;
  ctx.stroke();

  // print defects / creases
  for (let i = 0; i < 60; i++) {
    ctx.strokeStyle = rgba(150, 146, 132, 0.12);
    ctx.lineWidth = 1 + rnd() * 2;
    const x = rnd() * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (rnd() - 0.5) * 40, h);
    ctx.stroke();
  }
  // header print
  ctx.fillStyle = "#3a3e42";
  ctx.font = "600 30px 'Arial Narrow', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("RANGE TARGET", cx, 96);
  ctx.font = "400 20px Arial, sans-serif";
  ctx.fillStyle = "#6c7074";
  ctx.fillText("100 YD • SILHOUETTE", cx, 128);
  ctx.fillText("SERIES 12", cx, 1000);

  return texture(c, 1, 1);
}

/* ------------------------------------------------------------------ */
/* signage                                                             */
/* ------------------------------------------------------------------ */

export interface SignSpec {
  width?: number;
  height?: number;
  /** aliases for width / height */
  w?: number;
  h?: number;
  bg?: string;
  fg?: string;
  accent?: string;
  border?: boolean;
  lines: { text: string; size?: number; color?: string; weight?: string; spacing?: number }[];
  stripe?: boolean;
}

export function signTexture(spec: SignSpec): THREE.CanvasTexture {
  const w = spec.width ?? spec.w ?? 1024;
  const h = spec.height ?? spec.h ?? 512;
  const { c, ctx } = makeCanvas(w, h);
  ctx.fillStyle = spec.bg ?? "#e8e6df";
  ctx.fillRect(0, 0, w, h);
  grain(ctx, 256, w, h, 23, 0.14);

  if (spec.stripe) {
    ctx.save();
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = spec.accent ?? "#c8261f";
    ctx.fillRect(0, 0, w, h * 0.17);
    ctx.restore();
  }
  if (spec.border) {
    ctx.strokeStyle = spec.fg ?? "#17181a";
    ctx.lineWidth = Math.max(6, w * 0.012);
    ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth);
  }

  const lines = spec.lines;
  const totalH = h * 0.74;
  let y = spec.stripe ? h * 0.17 + (h * 0.83 - totalH) / 2 : (h - totalH) / 2 + h * 0.04;
  for (const l of lines) {
    const size = l.size ?? totalH / lines.length / 1.25;
    ctx.font = `${l.weight ?? "700"} ${size}px 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = l.color ?? spec.fg ?? "#17181a";
    ctx.fillText(l.text, w / 2, y + size * 0.62, w * 0.92);
    y += size * (l.spacing ?? 1.34);
  }
  return texture(c, 1, 1);
}

/** painted floor lettering (transparent background) */
export function floorTextTexture(text: string, color = "#e9e6dd"): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const { c, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);
  ctx.font = "700 150px 'Arial Narrow', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, w / 2, h / 2, w * 0.9);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** small stenciled markings (transparent background) for wrapping around a tube */
export function stencilMarkingsTexture(marks: string[], color = "#d3201c"): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const { c, ctx } = makeCanvas(w, h);
  ctx.clearRect(0, 0, w, h);
  const slots: [number, number][] = [
    [512, 70], [512, 195], [512, 320], [512, 445],
  ];
  ctx.fillStyle = color;
  ctx.font = "800 200px 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < marks.length; i++) {
    const [x, y] = slots[i % slots.length];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(marks[i], 0, 0, 230);
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** big red plus inside a circle (transparent background) */
export function plusCircleTexture(color = "#d3201c"): THREE.CanvasTexture {
  const size = 512;
  const { c, ctx } = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineWidth = 34;
  ctx.beginPath();
  ctx.arc(cx, cy, 196, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 46;
  ctx.beginPath();
  ctx.moveTo(cx - 118, cy);
  ctx.lineTo(cx + 118, cy);
  ctx.moveTo(cx, cy - 118);
  ctx.lineTo(cx, cy + 118);
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** small backlit LED readout for the target control station */
export function ledTexture(text: string): THREE.CanvasTexture {
  const { c, ctx } = makeCanvas(256, 96);
  ctx.fillStyle = "#05090b";
  ctx.fillRect(0, 0, 256, 96);
  ctx.font = "700 54px 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffb545";
  ctx.fillText(text, 128, 50, 236);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ */
/* effects                                                                 */
/* ------------------------------------------------------------------ */

export function holeTexture(): THREE.CanvasTexture {
  const size = 128;
  const { c, ctx } = makeCanvas(size, size);
  ctx.clearRect(0, 0, size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(6,6,7,1)");
  g.addColorStop(0.3, "rgba(12,12,13,0.98)");
  g.addColorStop(0.52, "rgba(46,44,42,0.72)");
  g.addColorStop(0.72, "rgba(120,114,104,0.28)");
  g.addColorStop(1, "rgba(140,134,124,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // torn paper star
  ctx.strokeStyle = "rgba(215,208,192,0.5)";
  ctx.lineWidth = 2.4;
  const rnd = rng(91);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + rnd();
    ctx.beginPath();
    ctx.moveTo(size / 2 + Math.cos(a) * size * 0.1, size / 2 + Math.sin(a) * size * 0.1);
    ctx.lineTo(size / 2 + Math.cos(a) * size * (0.2 + rnd() * 0.16), size / 2 + Math.sin(a) * size * (0.2 + rnd() * 0.16));
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function flashTexture(): THREE.CanvasTexture {
  const size = 256;
  const { c, ctx } = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,246,1)");
  g.addColorStop(0.16, "rgba(255,238,190,0.96)");
  g.addColorStop(0.36, "rgba(255,186,86,0.55)");
  g.addColorStop(0.66, "rgba(220,120,34,0.18)");
  g.addColorStop(1, "rgba(120,60,10,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // star spikes
  ctx.globalCompositeOperation = "lighter";
  ctx.strokeStyle = "rgba(255,240,200,0.6)";
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.lineWidth = 5 - i * 0.3;
    ctx.beginPath();
    ctx.moveTo(size / 2, size / 2);
    ctx.lineTo(size / 2 + Math.cos(a) * size * 0.46, size / 2 + Math.sin(a) * size * 0.46);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowTexture(inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)"): THREE.CanvasTexture {
  const size = 128;
  const { c, ctx } = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function smokeTexture(): THREE.CanvasTexture {
  const size = 128;
  const { c, ctx } = makeCanvas(size, size);
  const rnd = rng(57);
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < 26; i++) {
    const x = size / 2 + (rnd() - 0.5) * size * 0.45;
    const y = size / 2 + (rnd() - 0.5) * size * 0.45;
    const r = size * (0.12 + rnd() * 0.24);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255,255,255,0.16)");
    g.addColorStop(0.5, "rgba(230,230,230,0.07)");
    g.addColorStop(1, "rgba(200,200,200,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // fade edges
  const mask = ctx.createRadialGradient(size / 2, size / 2, size * 0.18, size / 2, size / 2, size / 2);
  mask.addColorStop(0, "rgba(0,0,0,0)");
  mask.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** light-pool gradient used as a fake baked light on the floor */
export function lightPoolTexture(): THREE.CanvasTexture {
  const size = 256;
  const { c, ctx } = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,0.55)");
  g.addColorStop(0.45, "rgba(255,255,255,0.2)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ */
/* shared texture cache                                                */
/* ------------------------------------------------------------------ */

let cache: {
  floor: THREE.CanvasTexture;
  wall: THREE.CanvasTexture;
  acoustic: THREE.CanvasTexture;
  deck: THREE.CanvasTexture;
  metal: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  rubber: THREE.CanvasTexture;
  pegboard: THREE.CanvasTexture;
  hazard: THREE.CanvasTexture;
  target: THREE.CanvasTexture;
  hole: THREE.CanvasTexture;
  flash: THREE.CanvasTexture;
  smoke: THREE.CanvasTexture;
  pool: THREE.CanvasTexture;
} | null = null;

export function sharedTextures() {
  if (cache) return cache;
  cache = {
    floor: concreteTexture({ joints: true, seed: 11 }),
    wall: wallTexture(),
    acoustic: acousticPanelTexture(),
    deck: ceilingDeckTexture(),
    metal: brushedMetalTexture(),
    wood: woodTexture(),
    rubber: rubberTexture(),
    pegboard: pegboardTexture(),
    hazard: hazardTexture(),
    target: targetTexture(),
    hole: holeTexture(),
    flash: flashTexture(),
    smoke: smokeTexture(),
    pool: lightPoolTexture(),
  };
  return cache;
}
