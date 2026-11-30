// Generates Scoutcamp_RP/models/entity/tent.geo.json and big_tent.geo.json: a ridge pole at y=0 with two canvas
// panels sloping down to the feet at y=-48 (4 blocks wide, x -32..32), a pair of slope poles under every arch and a
// brace between them. Only the length along z differs (TENTS in tent-atlas.mjs): an arch every 4 blocks at most.
//
// Usage: node tools/gen-tent-geo.mjs
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { TENTS } from "./tent-atlas.mjs";

const root = join(new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"), "..");

const SLOPE = 57.7; // foot to ridge: hypotenuse of 32 x 48
const ANGLE = 56.31; // atan(48 / 32)
const POLE = 63.2; // slope pole, overhanging the canvas at both ends

const face = (uv, uv_size) => ({ uv, uv_size });

function tentGeometry(name, a) {
  const { half, canvas, ridge, hem, strips } = a;
  const end = face(a.end, [2, 2]);
  const strip = (row, w, x = strips.x) => face([x, strips.y + row], [w, 2]);
  const arches = Math.ceil(canvas / 64) + 1;
  const archesZ = Array.from({ length: arches }, (_, i) => -(half + 1) + (i * canvas) / (arches - 1));
  const panel = (side) => ({
    name: side < 0 ? "left" : "right",
    pivot: [0, 0, 0],
    rotation: [0, 0, side * ANGLE],
    cubes: [
      {
        origin: [side < 0 ? -SLOPE : 0, -1, -half],
        size: [SLOPE, 1, canvas],
        uv: {
          up: face([side < 0 ? 58 : 0, 0], [SLOPE, canvas]),
          down: face([0, canvas], [SLOPE, canvas]),
          north: face([hem.x, hem.y], [58, 1]),
          south: face([hem.x, hem.y + 1], [58, 1]),
          east: face([hem.x, hem.y + 2], [canvas, 1]),
          west: face([hem.x, hem.y + 3], [canvas, 1]),
        },
      },
    ],
  });
  const poleUv = (w, x) => ({ north: strip(6, w, x), south: strip(8, w, x), east: end, west: end, up: strip(4, w, x), down: strip(10, w, x) });
  const poles = (side) => ({
    name: side < 0 ? "poles_left" : "poles_right",
    pivot: [0, 0, 0],
    rotation: [0, 0, side * ANGLE],
    cubes: archesZ.map((z) => ({ origin: [side < 0 ? -59.2 : -4, 0.5, z], size: [POLE, 2, 2], uv: poleUv(POLE, strips.x) })),
  });
  return {
    description: {
      identifier: `geometry.scoutcamp.${name}`,
      texture_width: a.width,
      texture_height: a.height,
      visible_bounds_width: Math.max(6, Math.ceil(ridge / 16)),
      visible_bounds_height: 4,
      visible_bounds_offset: [0, -1.5, 0],
    },
    bones: [
      {
        name: "ridge",
        pivot: [0, 0, 0],
        cubes: [
          {
            origin: [-1, -1, -(half + 2)],
            size: [2, 2, ridge],
            uv: { north: end, south: end, east: strip(0, ridge), west: strip(2, ridge), up: face([116, 0], [2, ridge]), down: face([118, 0], [2, ridge]) },
          },
        ],
      },
      panel(-1),
      panel(1),
      poles(-1),
      poles(1),
      {
        name: "braces",
        pivot: [0, 0, 0],
        cubes: archesZ.map((z) => ({ origin: [-11.5, -17, z], size: [23, 2, 2], uv: poleUv(23, strips.x + 32) })),
      },
    ],
  };
}

// Same layout as a hand-written Bedrock geometry: number arrays and face uv objects stay on one line.
const numbers = (v) => Array.isArray(v) && v.every((n) => typeof n === "number");
function format(v, indent = "") {
  if (numbers(v)) return `[${v.join(", ")}]`;
  if (Array.isArray(v)) return `[\n${v.map((e) => `${indent}  ${format(e, indent + "  ")}`).join(",\n")}\n${indent}]`;
  if (v && typeof v === "object") {
    const entries = Object.entries(v);
    if (entries.every(([, e]) => numbers(e))) return `{ ${entries.map(([k, e]) => `${JSON.stringify(k)}: ${format(e)}`).join(", ")} }`;
    return `{\n${entries.map(([k, e]) => `${indent}  ${JSON.stringify(k)}: ${format(e, indent + "  ")}`).join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(v);
}

for (const [name, atlas] of Object.entries(TENTS)) {
  const out = join(root, "Scoutcamp_RP", "models", "entity", `${name}.geo.json`);
  const geo = { format_version: "1.21.0", "minecraft:geometry": [tentGeometry(name, atlas)] };
  writeFileSync(out, format(geo) + "\n");
  console.log(`${out}: ${atlas.canvas / 16} blocks long, ${Math.ceil(atlas.canvas / 64) + 1} arches`);
}
