// One Image: A Snowman Waiting in Line for Hot Coffee (make.fun micro bounty).
// Pure-Node shape rasterizer + zlib PNG encoder, zero dependencies.
// Wordless by construction: the program draws shapes only, no lettering path exists.
// Device: "next-in-line melt puddle" — the snowman is next to be served, hands
// clasped politely, while a melt puddle and a falling drip show what the wait
// is costing him; the barista waves him forward over a steaming cup.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const OUT = 1024;
const SS = 2; // supersample factor
const W = OUT * SS;
const H = OUT * SS;

type RGBA = [number, number, number, number];
const buf = new Uint8ClampedArray(W * H * 4);

function hex(h: string, a = 1): RGBA {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a];
}
function blend(x: number, y: number, c: RGBA): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  const a = c[3];
  buf[i] = Math.round(c[0] * a + buf[i] * (1 - a));
  buf[i + 1] = Math.round(c[1] * a + buf[i + 1] * (1 - a));
  buf[i + 2] = Math.round(c[2] * a + buf[i + 2] * (1 - a));
  buf[i + 3] = 255;
}
// All scene coordinates are in 1024-space; S() scales them to the supersampled grid.
const S = (v: number) => v * SS;

function fillRect(x: number, y: number, w: number, h: number, c: RGBA): void {
  const x0 = Math.round(S(x)), y0 = Math.round(S(y));
  const x1 = Math.round(S(x + w)), y1 = Math.round(S(y + h));
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) blend(xx, yy, c);
}
function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGBA): void {
  const X = S(cx), Y = S(cy), RX = S(rx), RY = S(ry);
  const x0 = Math.floor(X - RX), x1 = Math.ceil(X + RX);
  const y0 = Math.floor(Y - RY), y1 = Math.ceil(Y + RY);
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const dx = (xx - X) / RX, dy = (yy - Y) / RY;
      if (dx * dx + dy * dy <= 1) blend(xx, yy, c);
    }
  }
}
function fillPoly(pts: Array<[number, number]>, c: RGBA): void {
  const p = pts.map(([x, y]) => [S(x), S(y)] as [number, number]);
  let minY = Infinity, maxY = -Infinity;
  for (const [, y] of p) { if (y < minY) minY = y; if (y > maxY) maxY = y; }
  for (let yy = Math.floor(minY); yy <= Math.ceil(maxY); yy++) {
    const xs: number[] = [];
    for (let i = 0; i < p.length; i++) {
      const [x1, y1] = p[i];
      const [x2, y2] = p[(i + 1) % p.length];
      if ((y1 <= yy && y2 > yy) || (y2 <= yy && y1 > yy)) {
        xs.push(x1 + ((yy - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let xx = Math.ceil(xs[k]); xx <= Math.floor(xs[k + 1]); xx++) blend(xx, yy, c);
    }
  }
}
function capsule(x1: number, y1: number, x2: number, y2: number, w: number, c: RGBA): void {
  const X1 = S(x1), Y1 = S(y1), X2 = S(x2), Y2 = S(y2), R = S(w) / 2;
  const dx = X2 - X1, dy = Y2 - Y1;
  const len2 = dx * dx + dy * dy || 1;
  const x0 = Math.floor(Math.min(X1, X2) - R), x1b = Math.ceil(Math.max(X1, X2) + R);
  const y0 = Math.floor(Math.min(Y1, Y2) - R), y1b = Math.ceil(Math.max(Y1, Y2) + R);
  for (let yy = y0; yy <= y1b; yy++) {
    for (let xx = x0; xx <= x1b; xx++) {
      let t = ((xx - X1) * dx + (yy - Y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = X1 + t * dx - xx, py = Y1 + t * dy - yy;
      if (px * px + py * py <= R * R) blend(xx, yy, c);
    }
  }
}
function arcStroke(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, c: RGBA): void {
  const steps = Math.max(8, Math.floor(Math.abs(a1 - a0) * Math.max(rx, ry) / 2));
  let px = cx + rx * Math.cos(a0), py = cy + ry * Math.sin(a0);
  for (let i = 1; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
    capsule(px, py, x, y, w, c);
    px = x; py = y;
  }
}
function quadStroke(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w: number, c: RGBA): void {
  let px = x0, py = y0;
  for (let i = 1; i <= 24; i++) {
    const t = i / 24, u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
    const y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    capsule(px, py, x, y, w, c);
    px = x; py = y;
  }
}
function steamCurl(x: number, yBase: number, height: number, c: RGBA): void {
  let px = x, py = yBase;
  for (let i = 1; i <= 20; i++) {
    const t = i / 20;
    const xx = x + Math.sin(t * Math.PI * 1.6) * 12 * (1 - t * 0.3);
    const yy = yBase - height * t;
    capsule(px, py, xx, yy, 9 - t * 4, c);
    px = xx; py = yy;
  }
}

// ---------- palette ----------
const WALL = hex("#f3ddba");
const FLOOR = hex("#c98f5f");
const FLOOR_LINE = hex("#b57e52");
const WOOD_DARK = hex("#7a4a2b");
const WOOD_TOP = hex("#9c6a3f");
const SNOW = hex("#ffffff");
const SNOW_SHADE = hex("#cfe6f7");
const SNOW_OUT = hex("#8fb8d8");
const SCARF = hex("#d63b2f");
const SCARF_DARK = hex("#b02a20");
const CARROT = hex("#f07f13");
const CARROT_DARK = hex("#d96a0a");
const COAL = hex("#2b2b33");
const PUDDLE = hex("#a8d4f0");
const DRIP = hex("#7db9e8");
const COFFEE = hex("#6b3a1e");
const CUP = hex("#ffffff");
const SAUCER = hex("#e8e2d4");
const GLOW = hex("#ffd98a", 0.16);
const STEAM = hex("#ffffff", 0.85);
const TWIG = hex("#6b4a2a");
const CHEEK = hex("#f7a8a8", 0.55);
const SHADOW = hex("#3a2413", 0.14);

// ---------- room ----------
fillRect(0, 0, 1024, 700, WALL);
fillRect(0, 700, 1024, 324, FLOOR);
for (const y of [762, 832, 906, 986]) fillRect(0, y, 1024, 4, FLOOR_LINE);
fillEllipse(845, 470, 210, 210, GLOW); // warm glow around the coffee

// pendant lamps
for (const lx of [300, 770]) {
  fillRect(lx - 3, 0, 6, 88, WOOD_DARK);
  fillPoly([[lx - 42, 128], [lx + 42, 128], [lx + 18, 88], [lx - 18, 88]], WOOD_DARK);
  fillEllipse(lx, 140, 26, 26, hex("#ffd98a"));
  fillEllipse(lx, 140, 60, 60, hex("#ffd98a", 0.18));
}

// wall clock, 11:55 — he has waited nearly the whole hour
fillEllipse(150, 185, 60, 60, WOOD_DARK);
fillEllipse(150, 185, 50, 50, hex("#fffaf0"));
capsule(150, 185, 128, 160, 8, COAL);
capsule(150, 185, 138, 145, 6, COAL);
fillEllipse(150, 185, 6, 6, COAL);

// menu board (chalk lines only, no lettering)
fillRect(735, 150, 268, 152, hex("#3a3a42"));
fillRect(735, 150, 268, 10, WOOD_TOP);
for (const [ly, lw] of [[196, 150], [232, 190], [268, 120]] as Array<[number, number]>) {
  fillRect(765, ly, lw, 9, hex("#e8e2d4", 0.75));
}
fillPoly([[945, 250], [975, 250], [970, 282], [950, 282]], hex("#e8e2d4", 0.9));
steamCurl(960, 244, 26, hex("#e8e2d4", 0.8));

// ---------- barista (behind the counter) ----------
fillEllipse(925, 362, 45, 48, hex("#c68863")); // head
arcStroke(925, 356, 45, 47, Math.PI * 1.02, Math.PI * 1.98, 20, hex("#3a2a1e")); // hair
fillEllipse(908, 366, 5, 6, COAL);
fillEllipse(938, 366, 5, 6, COAL);
arcStroke(923, 382, 16, 10, Math.PI * 0.15, Math.PI * 0.85, 5, COAL); // smile
fillEllipse(925, 478, 62, 78, hex("#f5f0e6")); // shirt
fillRect(886, 440, 78, 120, hex("#3f6d4e")); // apron
capsule(878, 452, 828, 398, 26, hex("#f5f0e6")); // raised waving arm
fillEllipse(824, 392, 15, 15, hex("#c68863")); // open hand: "next!"
capsule(816, 380, 808, 366, 7, hex("#c68863"));
capsule(826, 376, 824, 360, 7, hex("#c68863"));
capsule(836, 380, 840, 366, 7, hex("#c68863"));

// ---------- counter ----------
fillRect(716, 548, 308, 30, WOOD_TOP);
fillRect(716, 578, 308, 342, WOOD_DARK);
for (const px of [776, 856, 936]) fillRect(px, 600, 6, 300, hex("#6a3f23"));
// stacked takeaway cups with sleeve bands
fillPoly([[736, 548], [784, 548], [778, 500], [742, 500]], CUP);
fillRect(739, 516, 42, 12, hex("#c98f5f"));
fillRect(741, 492, 38, 10, hex("#c98f5f"));
fillPoly([[744, 492], [776, 492], [771, 458], [749, 458]], CUP);
fillRect(747, 470, 26, 9, hex("#c98f5f"));
fillRect(748, 450, 24, 9, hex("#c98f5f"));
// the big steaming cup — the prize
fillEllipse(838, 552, 98, 13, SAUCER);
fillPoly([[766, 452], [910, 452], [892, 546], [784, 546]], CUP);
fillEllipse(838, 452, 72, 16, COFFEE);
fillEllipse(838, 452, 44, 9, hex("#8a5a34"));
arcStroke(918, 496, 26, 30, -Math.PI * 0.45, Math.PI * 0.45, 11, CUP);
steamCurl(812, 436, 108, STEAM);
steamCurl(862, 436, 92, STEAM);

// ---------- the queue behind him (receding left) ----------
function human(cx: number, headY: number, r: number, skin: RGBA, coat: RGBA, baseY: number): void {
  fillEllipse(cx, baseY + 8, r * 1.5, 10, SHADOW);
  fillRect(cx - r * 0.62, baseY - 150, r * 0.5, 150, hex("#4a4038")); // legs
  fillRect(cx + r * 0.12, baseY - 150, r * 0.5, 150, hex("#4a4038"));
  fillPoly( // coat
    [[cx - r * 1.05, baseY - 120], [cx + r * 1.05, baseY - 120], [cx + r * 0.8, headY + r * 0.9], [cx - r * 0.8, headY + r * 0.9]],
    coat,
  );
  fillEllipse(cx, headY, r, r * 1.05, skin);
}
human(92, 482, 32, hex("#c68863"), hex("#7c4d8c"), 772);
arcStroke(92, 478, 32, 33, Math.PI * 1.05, Math.PI * 1.95, 14, hex("#2b2118"));
fillEllipse(84, 488, 4, 5, COAL);
fillEllipse(102, 488, 4, 5, COAL);
arcStroke(93, 498, 10, 7, Math.PI * 0.15, Math.PI * 0.85, 4, COAL);
fillRect(70, 514, 44, 14, SCARF);
human(188, 458, 37, hex("#8a5a3b"), hex("#e0a81c"), 802);
arcStroke(188, 452, 37, 38, Math.PI * 1.02, Math.PI * 1.98, 16, hex("#1e1a16"));
fillEllipse(196, 468, 4, 5, COAL);
fillEllipse(214, 468, 4, 5, COAL);
arcStroke(205, 480, 11, 7, Math.PI * 0.15, Math.PI * 0.85, 4, COAL);
capsule(214, 540, 232, 566, 16, hex("#e0a81c")); // arm to phone
fillRect(224, 548, 26, 46, hex("#2b2b33")); // phone
fillRect(229, 554, 16, 30, hex("#9fd4f0"));
human(302, 432, 41, hex("#f2c79b"), hex("#2e7f86"), 834);
fillEllipse(302, 396, 17, 15, hex("#5a3a22")); // bun
arcStroke(302, 428, 41, 42, Math.PI * 1.05, Math.PI * 1.95, 16, hex("#5a3a22"));
fillEllipse(314, 438, 5, 6, COAL);
fillEllipse(334, 438, 5, 6, COAL);
arcStroke(324, 452, 12, 8, Math.PI * 0.15, Math.PI * 0.85, 4, COAL);
capsule(332, 548, 338, 528, 17, hex("#2e7f86")); // arm lifting her cup clear of the snowman
fillPoly([[318, 500], [354, 500], [349, 540], [323, 540]], CUP);
fillRect(317, 493, 38, 8, hex("#c98f5f"));
steamCurl(336, 488, 32, STEAM);

// queue rope — he stands just past its end, at the front
fillRect(114, 762, 11, 112, WOOD_DARK);
fillRect(389, 802, 11, 112, WOOD_DARK);
fillEllipse(119, 758, 12, 12, hex("#c9a227"));
fillEllipse(394, 798, 12, 12, hex("#c9a227"));
quadStroke(119, 766, 256, 836, 394, 806, 10, SCARF_DARK);

// ---------- the snowman, next in line ----------
fillEllipse(480, 920, 200, 26, SHADOW);
fillEllipse(480, 906, 205, 31, PUDDLE); // the melt puddle the wait has made
fillEllipse(480, 902, 150, 20, hex("#c4e4f7"));
fillEllipse(318, 928, 42, 10, PUDDLE);
fillEllipse(648, 920, 32, 9, PUDDLE);
arcStroke(562, 902, 20, 6, 0, Math.PI * 2, 4, DRIP); // drip splash ring

function snowball(cx: number, cy: number, r: number): void {
  fillEllipse(cx + 14, cy + 12, r, r, SNOW_SHADE);
  fillEllipse(cx, cy, r, r, SNOW);
  arcStroke(cx, cy, r, r, 0, Math.PI * 2, 5, SNOW_OUT);
}
snowball(480, 748, 165);
snowball(480, 548, 118);
snowball(490, 388, 86);

// coal buttons
for (const by of [522, 578, 634]) fillEllipse(478, by, 10, 10, COAL);

// twig arms clasped politely in front
capsule(392, 562, 456, 642, 15, TWIG);
capsule(568, 562, 504, 642, 15, TWIG);
capsule(456, 642, 438, 660, 7, TWIG);
capsule(456, 642, 462, 664, 7, TWIG);
capsule(504, 642, 522, 660, 7, TWIG);
capsule(504, 642, 498, 664, 7, TWIG);

// scarf
fillRect(410, 450, 156, 40, SCARF);
fillPoly([[548, 482], [590, 482], [582, 586], [542, 570]], SCARF);
fillRect(544, 566, 38, 8, SCARF_DARK);
capsule(552, 574, 550, 590, 5, SCARF_DARK);
capsule(568, 576, 566, 592, 5, SCARF_DARK);

// face: patient, hopeful, glancing at the cup
fillEllipse(463, 374, 9, 10, COAL);
fillEllipse(515, 374, 9, 10, COAL);
fillEllipse(466, 370, 3, 3, SNOW);
fillEllipse(518, 370, 3, 3, SNOW);
arcStroke(460, 354, 16, 9, Math.PI * 1.12, Math.PI * 1.88, 6, COAL); // raised brows
arcStroke(512, 354, 16, 9, Math.PI * 1.12, Math.PI * 1.88, 6, COAL);
fillEllipse(428, 404, 15, 11, CHEEK);
fillEllipse(544, 404, 15, 11, CHEEK);
arcStroke(486, 398, 27, 15, Math.PI * 0.12, Math.PI * 0.88, 6, COAL); // gentle smile
// carrot nose, pointing at the coffee
fillPoly([[490, 386], [578, 398], [490, 404]], CARROT);
capsule(516, 392, 520, 400, 4, CARROT_DARK);
capsule(542, 395, 545, 401, 4, CARROT_DARK);
// melt: a drip falls from the nose tip, a streak runs down his cheek
fillEllipse(578, 452, 8, 13, DRIP);
fillPoly([[570, 449], [586, 449], [578, 430]], DRIP);
fillEllipse(592, 492, 5, 8, DRIP);
fillEllipse(420, 424, 8, 24, hex("#a8d4f0", 0.8));
fillEllipse(420, 452, 6, 8, DRIP);

// top hat, slightly tilted with hope
fillPoly([[448, 318], [536, 306], [530, 238], [454, 248]], COAL);
fillRect(452, 290, 82, 20, SCARF);
fillEllipse(492, 316, 76, 15, COAL);

// ---------- downsample 2x (box) ----------
const out = new Uint8Array(OUT * OUT * 3);
for (let y = 0; y < OUT; y++) {
  for (let x = 0; x < OUT; x++) {
    const i = (y * OUT + x) * 3;
    for (let ch = 0; ch < 3; ch++) {
      let sum = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          sum += buf[((y * SS + dy) * W + (x * SS + dx)) * 4 + ch];
        }
      }
      out[i + ch] = Math.round(sum / (SS * SS));
    }
  }
}

// ---------- PNG encode (zlib, filter 0) ----------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = crcTable[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, data.length);
  const body = new Uint8Array(4 + data.length);
  for (let i = 0; i < 4; i++) body[i] = type.charCodeAt(i);
  body.set(data, 4);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32(body));
  const whole = new Uint8Array(4 + body.length + 4);
  whole.set(len, 0);
  whole.set(body, 4);
  whole.set(crc, 4 + body.length);
  return whole;
}
const raw = new Uint8Array(OUT * (OUT * 3 + 1));
for (let y = 0; y < OUT; y++) {
  raw[y * (OUT * 3 + 1)] = 0;
  raw.set(out.subarray(y * OUT * 3, (y + 1) * OUT * 3), y * (OUT * 3 + 1) + 1);
}
const ihdr = new Uint8Array(13);
const dv = new DataView(ihdr.buffer);
dv.setUint32(0, OUT);
dv.setUint32(4, OUT);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // color type RGB
const png = new Uint8Array(
  8 + 25 + 12 + deflateSync(raw, { level: 9 }).length + 12,
);
const idat = deflateSync(raw, { level: 9 });
const parts: Uint8Array[] = [
  new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", idat),
  chunk("IEND", new Uint8Array(0)),
];
let total = 0;
for (const p of parts) total += p.length;
const pngBytes = new Uint8Array(total);
let off = 0;
for (const p of parts) { pngBytes.set(p, off); off += p.length; }
void png;

function assertGate(png: Uint8Array): void {
  // Sealed gate: whole PNG, 1024x1024, at most 1 MiB. Fail loudly, never ship invalid.
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (png[i] !== sig[i]) throw new Error("gate: bad PNG signature");
  }
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (width !== 1024 || height !== 1024) throw new Error(`gate: ${width}x${height}, need 1024x1024`);
  if (png.length > 1048576) throw new Error(`gate: ${png.length} bytes, over 1 MiB`);
  if (png.length < 1000) throw new Error("gate: suspiciously small PNG");
}

assertGate(pngBytes);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/entry.png`, pngBytes);
console.log(`entry.png written: ${pngBytes.length} bytes, ${OUT}x${OUT}`);
