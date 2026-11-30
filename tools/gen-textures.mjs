#!/usr/bin/env node
// Scoutcamp placeholder textures. No dependencies: writes 8-bit RGBA PNGs by hand
// (node:zlib deflate + CRC32). Deterministic: every pixel is derived from a hashed
// (x, y, seed) so re-running produces byte-identical files.
//
// Atlas layouts (pixels, origin top-left) — keep in sync with the geometries in
// Scoutcamp_RP/models/**:
//   textures/blocks/deck.png  64x64 : bark (0,0) | log end (16,0) | joist (32,0) | board (48,0)
//                                     rope (0,16) | nail (16,16) (nail tile: light 4x4 centre at 22..25)
//                                     rest = plain bark filler
//   textures/blocks/post.png  32x32 : bark (0,0) | log end (16,0) | dirt-bark (0,16) | dirt (16,16)
//   textures/blocks/stake.png 32x32 : light wood (0,0) | red ribbon (16,0) | rest dark filler
//   textures/entity/ground_log.png 128x32 : bark rows 0..15 full width | log end (0,16) and (16,16)
//   textures/entity/tent.png 128x128, big_tent.png 128x256 : layout in tent-atlas.mjs (shared with gen-tent-geo.mjs).
//                                      Canvas: u = along the slope (3 px hem at both u ends: ridge and
//                                      feet), v = along the ridge (2 px seams every 16 px, symmetric in v).
//   textures/items/*.png 16x16 RGBA icons, textures/particle/scoutcamp_dot.png 8x8
//   Scoutcamp_BP/pack_icon.png, Scoutcamp_RP/pack_icon.png 64x64

import { deflateSync, inflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TENTS } from './tent-atlas.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------- PNG encoder
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

class Img {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = Buffer.alloc(w * h * 4); // transparent black
  }
  set(x, y, [r, g, b, a = 255]) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.data[i] = clamp(r);
    this.data[i + 1] = clamp(g);
    this.data[i + 2] = clamp(b);
    this.data[i + 3] = clamp(a);
  }
  encode() {
    const { w, h, data } = this;
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0);
    ihdr.writeUInt32BE(h, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // colour type RGBA
    ihdr[10] = 0; // compression
    ihdr[11] = 0; // filter
    ihdr[12] = 0; // interlace
    const stride = w * 4 + 1;
    const raw = Buffer.alloc(stride * h);
    for (let y = 0; y < h; y++) {
      raw[y * stride] = 0; // filter: none
      data.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4);
    }
    return Buffer.concat([
      PNG_SIG,
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(raw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }
}

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));

// ---------------------------------------------------------------- deterministic noise
function hash(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296; // [0,1)
}
// colour helpers
const add = ([r, g, b], d) => [r + d, g + d, b + d];
const mix = ([r1, g1, b1], [r2, g2, b2], t) => [r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t];
function noisy(col, x, y, seed, amp) {
  const d = (hash(x, y, seed) - 0.5) * 2 * amp;
  return add(col, d);
}

// ---------------------------------------------------------------- palette
const C = {
  bark: [92, 62, 36],
  barkDark: [60, 40, 22],
  logEnd: [205, 172, 120],
  logRing: [170, 135, 85],
  joist: [186, 152, 100], // debarked pole: pale, smooth, with knots
  joistKnot: [110, 80, 46],
  board: [200, 165, 110],
  lightWood: [210, 180, 130],
  rope: [196, 164, 104],
  ropeDark: [160, 128, 72],
  nail: [70, 70, 74],
  nailHead: [150, 150, 155],
  ribbon: [205, 35, 35],
  earth: [105, 78, 48],
  dirt: [120, 85, 55],
  canvas: [98, 112, 62],
  canvasDark: [80, 92, 50],
  canvasHem: [58, 68, 38],
  pole: [132, 92, 52],
  poleEnd: [96, 66, 38],
  grey: [120, 120, 125],
  greyDark: [80, 80, 86],
  paper: [228, 208, 162],
  paperDark: [175, 145, 95],
  outline: [45, 32, 20],
  gold: [214, 168, 58],
  goldDark: [150, 110, 30],
  goldSpine: [112, 78, 22],
  goldMark: [255, 246, 196],
  pages: [236, 226, 192],
};

// ---------------------------------------------------------------- tile painters (w x h at ox,oy)
function paintBark(img, ox, oy, w, h, seed, tint = null) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const streak = (hash(x, 0, seed) - 0.5) * 36; // vertical grain streaks
      let col = add(C.bark, streak);
      if (hash(x, y, seed + 1) < 0.08) col = add(col, -25); // cracks
      col = noisy(col, x, y, seed + 2, 8);
      if (tint) {
        col = mix(col, tint, 0.5);
        if (hash(x, y, seed + 3) < 0.15) col = [80, 60, 35]; // dirt specks
      }
      img.set(ox + x, oy + y, col);
    }
}
function paintLogEnd(img, ox, oy, seed, size = 16) {
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c);
      let col;
      if (d > c - 0.3) col = noisy(C.barkDark, x, y, seed, 6);
      else col = Math.floor(d * 1.1) % 2 === 0 ? C.logEnd : C.logRing;
      col = noisy(col, x, y, seed + 1, 6);
      img.set(ox + x, oy + y, col);
    }
}
function paintGrainWood(img, ox, oy, w, h, base, seed, rowDark, amp) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let col = base;
      if (hash(0, y, seed) < 0.3) col = add(col, -rowDark); // horizontal grain rows
      if (hash(x, y, seed + 7) < 0.04) col = add(col, -rowDark); // speckles
      img.set(ox + x, oy + y, noisy(col, x, y, seed + 1, amp));
    }
}
// A debarked pole: pale smooth wood, faint lengthwise grain and a few dark knots
function paintPole(img, ox, oy, w, h, seed) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let col = C.joist;
      if (hash(0, y, seed) < 0.25) col = add(col, -10); // faint grain rows
      img.set(ox + x, oy + y, noisy(col, x, y, seed + 1, 5));
    }
  for (const [kx, ky] of [[3, 4], [11, 10], [7, 13]]) {
    img.set(ox + kx, oy + ky, C.joistKnot);
    img.set(ox + kx + 1, oy + ky, C.joistKnot);
    img.set(ox + kx, oy + ky + 1, add(C.joistKnot, 20));
    img.set(ox + kx + 1, oy + ky + 1, C.joistKnot);
  }
}
function paintFlat(img, ox, oy, w, h, base, seed, amp) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) img.set(ox + x, oy + y, noisy(base, x, y, seed, amp));
}
function paintRope(img, ox, oy, w, h, seed) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const col = ((x + y) % 4) < 2 ? C.rope : C.ropeDark; // diagonal twist
      img.set(ox + x, oy + y, noisy(col, x, y, seed, 6));
    }
}
function paintNail(img, ox, oy, seed) {
  paintFlat(img, ox, oy, 16, 16, C.nail, seed, 5);
  paintFlat(img, ox + 6, oy + 6, 4, 4, C.nailHead, seed + 1, 6); // light centre at 22..25 in deck.png
}
function paintRibbon(img, ox, oy, w, h, seed) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const col = y % 8 === 3 ? add(C.ribbon, 30) : C.ribbon; // one lighter stripe
      img.set(ox + x, oy + y, noisy(col, x, y, seed, 10));
    }
}
// Tent canvas panel, 58 x H (a multiple of 16). u (x here) runs along the slope, v (y) along the ridge.
// Symmetric in both axes on purpose: a 3 px reinforced hem at both u ends (one is the
// ridge, the other the feet, whichever way the face UV maps) and 2 px seams at
// v = 15/16, 31/32, ... plus the v = 0 / H-1 edges, so a z-mirrored render is identical.
function paintTentCanvas(img, ox, oy, H, seed, inner) {
  const W = 58;
  const base = inner ? add(C.canvas, -16) : C.canvas;
  for (let y = 0; y < H; y++) {
    const thread = (hash(0, y, seed) - 0.5) * 8; // weft threads run along the slope
    const seam = y % 16 === 15 || y % 16 === 0;
    for (let x = 0; x < W; x++) {
      let col = add(base, thread + ((x + y) & 1 ? 3 : -3)); // faint weave
      const hem = x < 3 || x >= W - 3;
      if (hem) {
        col = mix(col, C.canvasHem, 0.8);
        if ((x === 2 || x === W - 3) && y % 3 === 1) col = add(col, 16); // stitches
      } else if (seam) {
        col = add(col, -14);
        if (x % 4 === 1) col = add(col, 10); // stitch dots
      }
      img.set(ox + x, oy + y, noisy(col, x, y, seed + 1, inner ? 3 : 5));
    }
  }
}
// Pole wood: grain lines along the long axis (x, or y when vertical).
function paintPoleWood(img, ox, oy, w, h, tint, seed, vertical = false) {
  const base = add(C.pole, tint);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const across = vertical ? x : y;
      const along = vertical ? y : x;
      let col = base;
      if (hash(0, across, seed) < 0.3) col = add(col, -16); // grain lines
      if (hash(along, across, seed + 7) < 0.05) col = add(col, -14); // knots / speckles
      img.set(ox + x, oy + y, noisy(col, x, y, seed + 1, 6));
    }
}

// ---------------------------------------------------------------- textures
function deckAtlas() {
  const img = new Img(64, 64);
  paintBark(img, 0, 0, 64, 64, 10); // filler everywhere first
  paintBark(img, 0, 0, 16, 16, 11);
  paintLogEnd(img, 16, 0, 12);
  paintPole(img, 32, 0, 16, 16, 13);
  paintGrainWood(img, 48, 0, 16, 16, C.board, 14, 20, 7);
  paintRope(img, 0, 16, 16, 16, 15);
  paintNail(img, 16, 16, 16);
  return img;
}
function postAtlas() {
  const img = new Img(32, 32);
  paintBark(img, 0, 0, 16, 16, 20);
  paintLogEnd(img, 16, 0, 21);
  paintBark(img, 0, 16, 16, 16, 22, C.earth);
  paintFlat(img, 16, 16, 16, 16, C.dirt, 23, 12);
  return img;
}
function stakeAtlas() {
  const img = new Img(32, 32);
  paintFlat(img, 0, 0, 32, 32, C.barkDark, 30, 6);
  paintGrainWood(img, 0, 0, 16, 16, C.lightWood, 31, 18, 6);
  paintRibbon(img, 16, 0, 16, 16, 32);
  return img;
}
function groundLogTexture() {
  const img = new Img(128, 32);
  paintFlat(img, 0, 0, 128, 32, C.barkDark, 40, 6);
  paintBark(img, 0, 0, 128, 16, 41);
  paintLogEnd(img, 0, 16, 42);
  paintLogEnd(img, 16, 16, 43);
  return img;
}
// One tent texture per entry of TENTS (tent-atlas.mjs): same tiles, longer canvas and ridge for the big tent.
function tentTexture({ width, height, canvas, ridge, end, hem, strips }) {
  const img = new Img(width, height);
  paintFlat(img, 0, 0, width, height, C.canvasDark, 50, 4); // filler: nothing transparent
  paintTentCanvas(img, 0, 0, canvas, 51, false); // outer A (right panel)
  paintTentCanvas(img, 58, 0, canvas, 52, false); // outer B (left panel)
  paintTentCanvas(img, 0, canvas, canvas, 53, true); // inner (down faces)
  // vertical strips for the ridge pole's up/down faces (2 x ridge each)
  paintPoleWood(img, 116, 0, 12, ridge, -10, 54, true); // filler cols 116..127
  paintPoleWood(img, 116, 0, 2, ridge, 14, 55, true); // ridge up (lit)
  paintPoleWood(img, 118, 0, 2, ridge, -22, 56, true); // ridge down (shaded)
  // wood end grain tile (2x2 used, painted 4x4) and canvas hem strips for panel edges
  paintFlat(img, end[0], end[1], 4, 4, C.poleEnd, 57, 8);
  paintFlat(img, hem.x, hem.y, hem.w, 4, C.canvasHem, 58, 4);
  // horizontal strips: ridge east/west, slope-pole & brace up/north/south/down
  paintPoleWood(img, strips.x, strips.y, strips.w, 16, -10, 59); // filler
  paintPoleWood(img, strips.x, strips.y, strips.w, 2, 0, 60); // ridge east
  paintPoleWood(img, strips.x, strips.y + 2, strips.w, 2, 0, 61); // ridge west
  paintPoleWood(img, strips.x, strips.y + 4, strips.w, 2, 14, 62); // pole up (outward, lit)
  paintPoleWood(img, strips.x, strips.y + 6, strips.w, 2, 0, 63); // pole north
  paintPoleWood(img, strips.x, strips.y + 8, strips.w, 2, 0, 64); // pole south
  paintPoleWood(img, strips.x, strips.y + 10, strips.w, 2, -22, 65); // pole down (faces the canvas)
  return img;
}

// ---------------------------------------------------------------- 16x16 item icons
// Diagonal helper: d = x + y - 15 is the signed distance (in px, roughly) from the
// bottom-left -> top-right diagonal.
function diagonalBar(img, half, from, to, colour, seed, amp, outline, grain = 0) {
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      if (x < from || x > to || y < 15 - to || y > 15 - from) continue;
      const d = x + y - 15;
      if (Math.abs(d) > half) continue;
      let col = colour;
      if (Math.abs(d) === half || x === from || x === to || y === 15 - to || y === 15 - from) col = outline;
      else if (grain && Math.abs(d) === grain) col = add(colour, -22);
      img.set(x, y, noisy(col, x, y, seed, amp));
    }
}
function iconLongLog() {
  const img = new Img(16, 16);
  diagonalBar(img, 3, 0, 15, C.bark, 60, 10, C.outline);
  // end grain at the two ends
  img.set(1, 14, C.logEnd);
  img.set(2, 13, C.logRing);
  img.set(14, 1, C.logEnd);
  img.set(13, 2, C.logRing);
  return img;
}
function iconJoist() {
  const img = new Img(16, 16);
  // a thin pale pole with a forked end and two knots, so it reads differently from the log
  diagonalBar(img, 1, 2, 13, C.joist, 61, 6, C.joistKnot);
  img.set(12, 1, C.joistKnot);
  img.set(13, 0, C.joist);
  img.set(14, 2, C.joistKnot);
  img.set(15, 1, C.joist);
  img.set(6, 8, C.joistKnot);
  img.set(9, 6, C.joistKnot);
  return img;
}
function iconBoard() {
  const img = new Img(16, 16);
  diagonalBar(img, 2, 1, 14, C.board, 62, 8, [120, 90, 50], 0);
  return img;
}
function iconRope() {
  const img = new Img(16, 16);
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d < 3.2 || d > 7.3) continue;
      let col = ((x + y) % 3) === 0 ? C.ropeDark : C.rope;
      if (d < 3.9 || d > 6.6) col = add(col, -45); // inner/outer edge
      img.set(x, y, noisy(col, x, y, 63, 6));
    }
  return img;
}
function iconNail() {
  const img = new Img(16, 16);
  for (let y = 4; y <= 13; y++) {
    img.set(7, y, noisy(C.grey, 7, y, 64, 8));
    img.set(8, y, noisy(C.greyDark, 8, y, 64, 8));
  }
  img.set(7, 14, C.greyDark); // tip
  for (let x = 5; x <= 10; x++) {
    img.set(x, 2, noisy(add(C.grey, 25), x, 2, 65, 6));
    img.set(x, 3, noisy(C.greyDark, x, 3, 65, 6));
  }
  return img;
}
function iconHammer() {
  const img = new Img(16, 16);
  for (let y = 2; y <= 5; y++)
    for (let x = 3; x <= 12; x++) {
      let col = C.grey;
      if (y === 2) col = add(C.grey, 35);
      if (y === 5 || x === 3 || x === 12) col = C.greyDark;
      img.set(x, y, noisy(col, x, y, 66, 6));
    }
  for (let y = 6; y <= 14; y++) {
    img.set(7, y, noisy([130, 85, 45], 7, y, 67, 10));
    img.set(8, y, noisy([105, 68, 35], 8, y, 67, 10));
  }
  return img;
}
// A roll lying on its side: rows 4..11, one strap. pad = 1 makes it a fatter roll with two straps.
function iconRoll(body, bodyDark, strap, seed, pad = 0) {
  const img = new Img(16, 16);
  const top = 4 - pad, bottom = 11 + pad;
  for (let y = top; y <= bottom; y++)
    for (let x = 1; x <= 14; x++) {
      let col = body;
      if (y === top || y === bottom || x === 1 || x === 14) col = bodyDark;
      else if (y === top + 1) col = add(body, 18);
      img.set(x, y, noisy(col, x, y, seed, 6));
    }
  // rolled end spiral on the left
  img.set(3, 7, bodyDark);
  img.set(3, 8, bodyDark);
  img.set(4, 8, bodyDark);
  img.set(2, 6, add(body, 18));
  // strap / tie
  for (const sx of pad ? [5, 10] : [8])
    for (let y = top - 1; y <= bottom + 1; y++) {
      img.set(sx, y, noisy(strap, sx, y, seed + 1, 8));
      img.set(sx + 1, y, noisy(add(strap, -30), sx + 1, y, seed + 1, 8));
    }
  return img;
}
const iconTentPlan = () => iconRoll(C.paper, C.paperDark, C.ribbon, 70);
const iconRolledTent = () => iconRoll(C.canvas, [55, 65, 35], C.rope, 71);
const iconRolledBigTent = () => iconRoll(add(C.canvas, -18), [40, 48, 26], C.rope, 73, 1);
// An unrolled sheet with the big tent sketched in ink: three arches on a long platform over its posts
function iconBigTentPlan() {
  const img = new Img(16, 16);
  for (let y = 1; y <= 14; y++)
    for (let x = 1; x <= 14; x++) {
      const edge = y === 1 || y === 14 || x === 1 || x === 14;
      img.set(x, y, noisy(edge ? C.paperDark : C.paper, x, y, 72, 6));
    }
  for (let x = 3; x <= 13; x++) img.set(x, 9, C.outline); // platform
  for (const cx of [4, 8, 12]) {
    img.set(cx, 4, C.outline); // arch peak
    for (const lx of [cx - 1, cx + 1]) for (let y = 5; y <= 12; y++) if (y !== 9) img.set(lx, y, C.outline); // legs and posts
  }
  img.set(8, 3, C.ribbon); // ridge pennant
  return img;
}
// A closed book seen from the front cover: gold cloth, darker spine on the left, page edges right and below, a star mark
function iconGoldenBook() {
  const img = new Img(16, 16);
  for (let y = 2; y <= 13; y++)
    for (let x = 2; x <= 13; x++) {
      let col = C.gold;
      if (x <= 3) col = C.goldSpine;
      else if (y === 2 || y === 13 || x === 13) col = C.goldDark;
      else if (y === 3) col = add(C.gold, 20);
      img.set(x, y, noisy(col, x, y, 74, 6));
    }
  for (let y = 3; y <= 13; y++) img.set(14, y, noisy(C.pages, 14, y, 75, 8)); // page edge, right
  for (let x = 4; x <= 14; x++) img.set(x, 14, noisy(add(C.pages, -20), x, 14, 75, 8)); // page edge, below
  for (const [dx, dy] of [[0, 0], [0, -1], [0, -2], [0, 1], [0, 2], [-1, 0], [-2, 0], [1, 0], [2, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) img.set(8 + dx, 7 + dy, C.goldMark); // star
  return img;
}

function particleDot() {
  const img = new Img(8, 8);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const d = Math.hypot(x - 3.5, y - 3.5);
      const a = Math.max(0, Math.min(1, 4 - d)) * 255; // soft 1 px edge
      if (a > 0) img.set(x, y, [255, 255, 255, a]);
    }
  return img;
}

function packIcon() {
  const img = new Img(64, 64);
  paintFlat(img, 0, 0, 64, 64, [186, 152, 110], 80, 5);
  paintFlat(img, 0, 54, 64, 10, [120, 95, 60], 81, 8); // ground
  for (let y = 10; y <= 54; y++) {
    const hw = ((y - 10) / 44) * 26;
    for (let x = 0; x < 64; x++) {
      const dx = Math.abs(x - 32);
      if (dx > hw) continue;
      let col = C.canvas;
      if (hw - dx < 1.2) col = [55, 65, 35]; // edge
      if (y >= 34 && dx <= ((y - 34) / 20) * 7) col = [50, 58, 32]; // door
      img.set(x, y, noisy(col, x, y, 82, 5));
    }
  }
  img.set(32, 9, [120, 80, 40]); // ridge tip
  return img;
}

// ---------------------------------------------------------------- outputs
const OUT = [
  ['Scoutcamp_RP/textures/blocks/deck.png', deckAtlas],
  ['Scoutcamp_RP/textures/blocks/post.png', postAtlas],
  ['Scoutcamp_RP/textures/blocks/stake.png', stakeAtlas],
  ['Scoutcamp_RP/textures/entity/ground_log.png', groundLogTexture],
  ['Scoutcamp_RP/textures/entity/tent.png', () => tentTexture(TENTS.tent)],
  ['Scoutcamp_RP/textures/entity/big_tent.png', () => tentTexture(TENTS.big_tent)],
  ['Scoutcamp_RP/textures/items/tent_plan.png', iconTentPlan],
  ['Scoutcamp_RP/textures/items/big_tent_plan.png', iconBigTentPlan],
  ['Scoutcamp_RP/textures/items/golden_book.png', iconGoldenBook],
  ['Scoutcamp_RP/textures/items/long_log.png', iconLongLog],
  ['Scoutcamp_RP/textures/items/joist.png', iconJoist],
  ['Scoutcamp_RP/textures/items/board.png', iconBoard],
  ['Scoutcamp_RP/textures/items/rope.png', iconRope],
  ['Scoutcamp_RP/textures/items/nail.png', iconNail],
  ['Scoutcamp_RP/textures/items/hammer.png', iconHammer],
  ['Scoutcamp_RP/textures/items/rolled_tent.png', iconRolledTent],
  ['Scoutcamp_RP/textures/items/rolled_big_tent.png', iconRolledBigTent],
  ['Scoutcamp_RP/textures/particle/scoutcamp_dot.png', particleDot],
  ['Scoutcamp_RP/pack_icon.png', packIcon],
  ['Scoutcamp_BP/pack_icon.png', packIcon],
];

// ---------------------------------------------------------------- verify (re-read + decode)
function verifyPNG(path, w, h) {
  const buf = readFileSync(path);
  if (!buf.subarray(0, 8).equals(PNG_SIG)) throw new Error(`${path}: bad PNG signature`);
  let off = 8;
  let gotW = -1, gotH = -1;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('latin1', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    const crc = buf.readUInt32BE(off + 8 + len);
    if (crc !== crc32(buf.subarray(off + 4, off + 8 + len))) throw new Error(`${path}: CRC mismatch in ${type}`);
    if (type === 'IHDR') {
      gotW = data.readUInt32BE(0);
      gotH = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6) throw new Error(`${path}: not 8-bit RGBA`);
    } else if (type === 'IDAT') idat.push(data);
    off += 12 + len;
    if (type === 'IEND') break;
  }
  if (gotW !== w || gotH !== h) throw new Error(`${path}: expected ${w}x${h}, got ${gotW}x${gotH}`);
  const raw = inflateSync(Buffer.concat(idat));
  if (raw.length !== (w * 4 + 1) * h) throw new Error(`${path}: decoded size ${raw.length} != ${(w * 4 + 1) * h}`);
}

let failed = 0;
for (const [rel, make] of OUT) {
  const img = make();
  const abs = join(ROOT, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, img.encode());
  try {
    verifyPNG(abs, img.w, img.h);
    console.log(`ok  ${rel}  ${img.w}x${img.h}`);
  } catch (e) {
    failed++;
    console.error(`FAIL ${rel}: ${e.message}`);
  }
}
if (failed) {
  console.error(`${failed} texture(s) failed verification`);
  process.exitCode = 1;
} else console.log(`${OUT.length} textures written under ${ROOT}`);
