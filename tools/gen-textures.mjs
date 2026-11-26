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
//   textures/entity/tent.png 64x64 : olive canvas, darker band rows 48..63
//   textures/items/*.png 16x16 RGBA icons, textures/particle/scoutcamp_dot.png 8x8
//   Scoutcamp_BP/pack_icon.png, Scoutcamp_RP/pack_icon.png 64x64

import { deflateSync, inflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
  joist: [140, 98, 56],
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
  grey: [120, 120, 125],
  greyDark: [80, 80, 86],
  paper: [228, 208, 162],
  paperDark: [175, 145, 95],
  outline: [45, 32, 20],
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
function paintCanvas(img, ox, oy, w, h, seed, bandFrom) {
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const base = y >= bandFrom ? C.canvasDark : C.canvas;
      img.set(ox + x, oy + y, noisy(base, x, y, seed, 5));
    }
}

// ---------------------------------------------------------------- textures
function deckAtlas() {
  const img = new Img(64, 64);
  paintBark(img, 0, 0, 64, 64, 10); // filler everywhere first
  paintBark(img, 0, 0, 16, 16, 11);
  paintLogEnd(img, 16, 0, 12);
  paintGrainWood(img, 32, 0, 16, 16, C.joist, 13, 15, 8);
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
function tentTexture() {
  const img = new Img(64, 64);
  paintCanvas(img, 0, 0, 64, 64, 50, 48);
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
  diagonalBar(img, 1, 2, 13, C.joist, 61, 10, C.outline);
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
function iconRoll(body, bodyDark, strap, seed) {
  const img = new Img(16, 16);
  for (let y = 4; y <= 11; y++)
    for (let x = 1; x <= 14; x++) {
      let col = body;
      if (y === 4 || y === 11 || x === 1 || x === 14) col = bodyDark;
      else if (y === 5) col = add(body, 18);
      img.set(x, y, noisy(col, x, y, seed, 6));
    }
  // rolled end spiral on the left
  img.set(3, 7, bodyDark);
  img.set(3, 8, bodyDark);
  img.set(4, 8, bodyDark);
  img.set(2, 6, add(body, 18));
  // strap / tie
  for (let y = 3; y <= 12; y++) {
    img.set(8, y, noisy(strap, 8, y, seed + 1, 8));
    img.set(9, y, noisy(add(strap, -30), 9, y, seed + 1, 8));
  }
  return img;
}
const iconTentPlan = () => iconRoll(C.paper, C.paperDark, C.ribbon, 70);
const iconRolledTent = () => iconRoll(C.canvas, [55, 65, 35], C.rope, 71);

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
  ['Scoutcamp_RP/textures/entity/tent.png', tentTexture],
  ['Scoutcamp_RP/textures/items/tent_plan.png', iconTentPlan],
  ['Scoutcamp_RP/textures/items/long_log.png', iconLongLog],
  ['Scoutcamp_RP/textures/items/joist.png', iconJoist],
  ['Scoutcamp_RP/textures/items/board.png', iconBoard],
  ['Scoutcamp_RP/textures/items/rope.png', iconRope],
  ['Scoutcamp_RP/textures/items/nail.png', iconNail],
  ['Scoutcamp_RP/textures/items/hammer.png', iconHammer],
  ['Scoutcamp_RP/textures/items/rolled_tent.png', iconRolledTent],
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
