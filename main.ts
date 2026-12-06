// THE SUNDAY GLOBE — one-page newspaper for Sunday 6 December 2026.
// Renders a single 1024x1024 PNG to /output/entry.png (or $MAKEFUN_OUTPUT_DIR).
// Pure TypeScript + node:zlib. No network, no fonts on disk: text is drawn with
// a small 5x7 bitmap font defined below, and the PNG is encoded by hand.
import * as fs from "node:fs";
import * as path from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------- palette ---
const PAPER = [246, 241, 231];
const CARD = [255, 253, 246];
const INK = [26, 26, 26];
const RED = [176, 42, 32];
const BLUE = [31, 78, 121];
const GREY = [110, 105, 92];
const RULE = [200, 192, 172];
const GOLD = [196, 141, 38];

// ------------------------------------------------------------------ canvas --
const px = Buffer.alloc(W * H * 3);
function fillAll(c: number[]) {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0];
    px[i * 3 + 1] = c[1];
    px[i * 3 + 2] = c[2];
  }
}
function setPx(x: number, y: number, c: number[]) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}
function fillRect(x: number, y: number, w: number, h: number, c: number[]) {
  for (let yy = y; yy < y + h; yy++)
    for (let xx = x; xx < x + w; xx++) setPx(xx, yy, c);
}
function rect(x: number, y: number, w: number, h: number, c: number[], t = 1) {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}
function hline(x: number, y: number, w: number, c: number[], t = 1) {
  fillRect(x, y, w, t, c);
}
function disc(cx: number, cy: number, r: number, c: number[]) {
  for (let yy = cy - r; yy <= cy + r; yy++)
    for (let xx = cx - r; xx <= cx + r; xx++) {
      const dx = xx - cx;
      const dy = yy - cy;
      if (dx * dx + dy * dy <= r * r) setPx(xx, yy, c);
    }
}
function tri(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, c: number[]) {
  const minX = Math.min(x1, x2, x3);
  const maxX = Math.max(x1, x2, x3);
  const minY = Math.min(y1, y2, y3);
  const maxY = Math.max(y1, y2, y3);
  const d = (y2 - y3) * (x1 - x3) + (x3 - x2) * (y1 - y3);
  if (d === 0) return;
  for (let y = minY; y <= maxY; y++)
    for (let x = minX; x <= maxX; x++) {
      const a = ((y2 - y3) * (x - x3) + (x3 - x2) * (y - y3)) / d;
      const b = ((y3 - y1) * (x - x3) + (x1 - x3) * (y - y3)) / d;
      const cc = 1 - a - b;
      if (a >= 0 && b >= 0 && cc >= 0) setPx(x, y, c);
    }
}

// ------------------------------------------------------------- 5x7 font ----
// Each glyph: 7 rows, 5 bits each (bit 4 = leftmost pixel).
const FONT: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  a: [0, 0, 14, 1, 15, 17, 15], b: [16, 16, 22, 25, 17, 17, 30],
  c: [0, 0, 14, 17, 16, 17, 14], d: [1, 1, 13, 19, 17, 17, 15],
  e: [0, 0, 14, 17, 31, 16, 14], f: [6, 9, 8, 30, 8, 8, 8],
  g: [0, 15, 17, 17, 15, 1, 14], h: [16, 16, 22, 25, 17, 17, 17],
  i: [4, 0, 12, 4, 4, 4, 14], j: [2, 0, 6, 2, 2, 2, 12],
  k: [16, 16, 18, 20, 24, 20, 18], l: [12, 4, 4, 4, 4, 4, 14],
  m: [0, 0, 26, 21, 21, 21, 21], n: [0, 0, 22, 25, 17, 17, 17],
  o: [0, 0, 14, 17, 17, 17, 14], p: [0, 0, 22, 25, 17, 30, 16],
  q: [0, 0, 13, 19, 17, 15, 1], r: [0, 0, 22, 25, 16, 16, 16],
  s: [0, 0, 15, 16, 14, 1, 30], t: [4, 4, 14, 4, 4, 4, 3],
  u: [0, 0, 17, 17, 17, 19, 13], v: [0, 0, 17, 17, 17, 10, 4],
  w: [0, 0, 17, 21, 21, 21, 10], x: [0, 0, 17, 10, 4, 10, 17],
  y: [0, 0, 17, 17, 15, 1, 14], z: [0, 0, 31, 2, 4, 8, 31],
  "0": [14, 17, 19, 21, 25, 17, 14], "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 6, 8, 16, 31], "3": [31, 2, 4, 2, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2], "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [6, 8, 16, 30, 17, 17, 14], "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14], "9": [14, 17, 17, 15, 1, 2, 12],
  " ": [0, 0, 0, 0, 0, 0, 0], ".": [0, 0, 0, 0, 0, 12, 12],
  ",": [0, 0, 0, 0, 12, 4, 8], ":": [0, 12, 12, 0, 12, 12, 0],
  ";": [0, 12, 12, 0, 12, 4, 8], "'": [4, 4, 8, 0, 0, 0, 0],
  "!": [4, 4, 4, 4, 4, 0, 4], "?": [14, 17, 1, 2, 4, 0, 4],
  "-": [0, 0, 0, 14, 0, 0, 0], "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8], "%": [25, 26, 2, 4, 8, 11, 19],
  "/": [1, 2, 2, 4, 8, 8, 16], "+": [0, 4, 4, 31, 4, 4, 0],
  "=": [0, 0, 31, 0, 31, 0, 0], '"': [10, 10, 10, 0, 0, 0, 0],
  "&": [12, 18, 20, 8, 21, 18, 13], "$": [4, 15, 20, 14, 5, 30, 4],
  "*": [0, 4, 21, 14, 21, 4, 0], "#": [21, 21, 31, 21, 31, 21, 21],
};

function drawChar(x: number, y: number, s: number, c: number[], ch: string) {
  const g = FONT[ch] ?? FONT["?"];
  for (let r = 0; r < 7; r++)
    for (let col = 0; col < 5; col++)
      if ((g[r] >> (4 - col)) & 1)
        fillRect(x + col * s, y + r * s, s, s, c);
}
function textW(t: string, s: number) {
  return t.length * 6 * s - s;
}
function drawText(x: number, y: number, s: number, c: number[], t: string) {
  for (let i = 0; i < t.length; i++) drawChar(x + i * 6 * s, y, s, c, t[i]);
  return x + textW(t, s);
}
function drawTextC(cx: number, y: number, s: number, c: number[], t: string) {
  drawText(cx - Math.floor(textW(t, s) / 2), y, s, c, t);
}
function wrap(t: string, maxW: number, s: number): string[] {
  const words = t.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (textW(test, s) <= maxW) {
      cur = test;
    } else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
function drawPara(x: number, y: number, maxW: number, s: number, c: number[], t: string, lh?: number) {
  const lines = wrap(t, maxW, s);
  const step = lh ?? 7 * s + 3;
  lines.forEach((ln, i) => drawText(x, y + i * step, s, c, ln));
  return lines.length;
}

// ------------------------------------------------------------ PNG encode ----
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    px.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------ news ----
type Story = { kicker: string; head: string; body: string; src: string; bar: number[] };

const LEAD: Story = {
  kicker: "LEAD STORY  -  CHINA",
  head: "TUNNEL BLAZE KILLS 26 IN CHINA",
  body: "A lorry caught fire inside an expressway tunnel in Guangdong province, killing 26 people as drivers fled through thick smoke. Rescue teams worked through the night at the scene.",
  src: "Xinhua  -  6 December 2026",
  bar: RED,
};

const STORIES: Story[] = [
  {
    kicker: "PAKISTAN",
    head: "GOLD MINE RAID KILLS 8",
    body: "Militants hit the Reko Diq mine, killing 8, among them Australian and South African staff.",
    src: "Reuters - 6 Dec 2026",
    bar: BLUE,
  },
  {
    kicker: "UKRAINE",
    head: "ZELENSKY OFFERS CEASEFIRE",
    body: "Ukraine is ready to halt fighting along the front line and turn to diplomacy, Zelensky said.",
    src: "Reuters - 6 Dec 2026",
    bar: GOLD,
  },
  {
    kicker: "UKRAINE",
    head: "600,000 RUSSIAN TROOPS KILLED",
    body: "More than 600,000 Russian troops have been killed in Ukraine, Britain's spy chief said.",
    src: "BBC - 6 Dec 2026",
    bar: RED,
  },
  {
    kicker: "SPAIN",
    head: "FEIJOO WINS SPAIN ELECTION",
    body: "Spain's Popular Party won Sunday's general election, putting Feijoo in line to be PM.",
    src: "AP - 6 Dec 2026",
    bar: BLUE,
  },
  {
    kicker: "MIDDLE EAST",
    head: "SAUDI HITS BACK AT HOUTHIS",
    body: "A Saudi-led coalition launched a response after Houthi forces threatened Riyadh.",
    src: "Reuters - 6 Dec 2026",
    bar: GOLD,
  },
  {
    kicker: "SPACE",
    head: "CHINA TESTS MISSILE SHIELD",
    body: "China tested a satellite-based missile interception system, Reuters reported.",
    src: "Reuters - 6 Dec 2026",
    bar: RED,
  },
  {
    kicker: "MARKETS",
    head: "BITCOIN SLIDES BELOW $41,000",
    body: "Bitcoin traded below $41,000, cut in half in one month as AI encryption fears shook crypto.",
    src: "Reuters - 6 Dec 2026",
    bar: BLUE,
  },
  {
    kicker: "SPORT",
    head: "ENGLAND CLINCH T20 SERIES 3-1",
    body: "England beat Australia by seven runs to clinch the T20 series 3-1 in a final-over finish.",
    src: "BBC Sport - 6 Dec 2026",
    bar: GOLD,
  },
  {
    kicker: "WEATHER",
    head: "LA BRACES FOR WINTER STORM",
    body: "Los Angeles braced for a life-threatening winter storm and flash floods, officials warned.",
    src: "AP - 6 Dec 2026",
    bar: RED,
  },
];

// ------------------------------------------------------------- lead scene ---
function drawLeadScene(x: number, y: number, w: number, h: number) {
  // Night sky, tunnel mouth, road, flames and smoke.
  fillRect(x, y, w, h, [24, 28, 40]);
  disc(x + w - 40, y + 34, 16, [232, 220, 180]); // moon
  fillRect(x, y + h - 46, w, 46, [48, 48, 52]); // road
  hline(x, y + h - 24, w, [232, 196, 60], 3); // centre line dashes
  fillRect(x + 12, y + h - 24, 40, 3, [24, 28, 40]);
  fillRect(x + 92, y + h - 24, 40, 3, [24, 28, 40]);
  fillRect(x + 172, y + h - 24, 40, 3, [24, 28, 40]);
  // Tunnel mouth
  fillRect(x + 30, y + 44, w - 60, h - 90, [12, 12, 16]);
  // Flames
  const fx = x + Math.floor(w / 2);
  const fy = y + h - 52;
  tri(fx - 52, fy, fx - 8, fy - 74, fx + 6, fy, [230, 90, 20]);
  tri(fx - 26, fy, fx + 4, fy - 96, fx + 30, fy, [245, 160, 30]);
  tri(fx - 12, fy, fx + 8, fy - 58, fx + 26, fy, [250, 215, 90]);
  // Smoke
  disc(x + 52, y + 40, 16, [120, 118, 112]);
  disc(x + 78, y + 28, 20, [140, 138, 130]);
  disc(x + 112, y + 20, 14, [120, 118, 112]);
  // Rescue lights
  disc(x + 22, y + h - 58, 5, [220, 40, 30]);
  disc(x + w - 22, y + h - 58, 5, [40, 110, 220]);
}

// ------------------------------------------------------------------ page ----
function render() {
  fillAll(PAPER);
  const M = 28;
  const CW = W - 2 * M;

  // Masthead
  drawTextC(W / 2, M + 2, 7, INK, "THE SUNDAY GLOBE");
  drawTextC(W / 2, M + 58, 3, RED, "SUNDAY 6 DECEMBER 2026");
  drawTextC(W / 2, M + 82, 2, GREY, "THE WORLD IN ONE PAGE  -  ALL STORIES DATED TODAY");
  hline(M, M + 104, CW, INK, 3);
  hline(M, M + 110, CW, INK, 1);

  // Lead story
  const ly = M + 122;
  const lh = 236;
  fillRect(M, ly, CW, lh, CARD);
  rect(M, ly, CW, lh, RULE, 1);
  fillRect(M, ly, CW, 6, RED);
  drawLeadScene(M + CW - 316, ly + 14, 300, lh - 28);
  const lx = M + 18;
  const lw = CW - 316 - 36;
  drawText(lx, ly + 20, 2, RED, LEAD.kicker);
  const headLines = wrap(LEAD.head, lw, 4);
  headLines.forEach((ln, i) => drawText(lx, ly + 48 + i * 32, 4, INK, ln));
  const bodyY = ly + 48 + headLines.length * 32 + 8;
  drawPara(lx, bodyY, lw, 2, INK, LEAD.body, 17);
  drawText(lx, ly + lh - 26, 2, BLUE, "Source: " + LEAD.src);

  // Story grid 3 x 3
  const gy = ly + lh + 16;
  const gap = 14;
  const gw = Math.floor((CW - 2 * gap) / 3);
  const gh = 180;
  STORIES.forEach((st, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = M + col * (gw + gap);
    const y = gy + row * (gh + gap);
    fillRect(x, y, gw, gh, CARD);
    rect(x, y, gw, gh, RULE, 1);
    fillRect(x, y, gw, 5, st.bar);
    drawText(x + 12, y + 14, 2, st.bar, st.kicker);
    const hl = wrap(st.head, gw - 24, 3);
    hl.slice(0, 2).forEach((ln, j) => drawText(x + 12, y + 38 + j * 24, 3, INK, ln));
    const by = y + 38 + Math.min(hl.length, 2) * 24 + 6;
    const bl = wrap(st.body, gw - 24, 2).slice(0, 4);
    bl.forEach((ln, j) => drawText(x + 12, by + j * 16, 2, INK, ln));
    drawText(x + 12, y + gh - 20, 2, BLUE, st.src);
  });

  // Footer
  const fy = gy + 3 * gh + 2 * gap + 12;
  hline(M, fy, CW, INK, 2);
  drawTextC(W / 2, fy + 10, 2, GREY, "ALL STORIES DATED SUNDAY 6 DECEMBER 2026  -  SOURCES AS NAMED");
}

function main() {
  render();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, "entry.png");
  fs.writeFileSync(out, encodePNG());
  const sz = fs.statSync(out).size;
  console.log(`wrote ${out} ${sz} bytes`);
}

main();
