// Generates Scoutcamp_RP/models/blocks/deck.geo.json: every piece of the platform layer as a bone, in all four
// orientations, so the block JSON picks what to show with bone_visibility and no minecraft:transformation is needed.
//
// Model space: x and z from -8 to 8, y from 0 to 16 (nails poke out to 17). Pixel stacking: post tip base 0..2,
// beam 1..7, post cheeks 2..7, joist 7..12, boards 12..16, nails 16..17.
// Axis naming: a "px" bone is the variant built for the local +u axis being world +x (beam along x, pointing +x).
//   px/nx: along world x, extending toward +x / -x.   pz/nz: along world z.   x / z: full-length along that axis.
//
// Usage: node tools/gen-deck-geo.mjs
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"), "..");
const out = join(root, "Scoutcamp_RP", "models", "blocks", "deck.geo.json");

// Atlas deck.png 64x64: bark (0,0) | log end (16,0) | joist (32,0) | board (48,0) | rope (0,16) | nail (16,16)
const TEX = {
  bark: [0, 0],
  end: [16, 0],
  joist: [32, 0],
  board: [48, 0],
  rope: [0, 16],
  nail: [16, 16],
};

// A face uv that samples a w x h region of a 16x16 tile (clamped to the tile)
function face(tile, w, h, ox = 0, oy = 0) {
  const [tx, ty] = TEX[tile];
  return { uv: [tx + ox, ty + oy], uv_size: [Math.min(16 - ox, w), Math.min(16 - oy, h)] };
}

// Cube with per-face uvs: sides use `side` tile, up/down use `cap` tile (defaults to side)
function cube(origin, size, side, cap = side) {
  const [sx, sy, sz] = size;
  return {
    origin,
    size,
    uv: {
      north: face(side, sx, sy),
      south: face(side, sx, sy),
      east: face(side, sz, sy),
      west: face(side, sz, sy),
      up: face(cap, sx, sz),
      down: face(cap, sx, sz),
    },
  };
}

// Mirror / rotate a cube built for "+x" into the other three orientations.
// Each returns a new cube: origin/size transformed, uv rebuilt with the same tiles.
function withTiles(c, side, cap) {
  return { c, side, cap };
}
function rotate(entry, orientation) {
  const { c, side, cap } = entry;
  const [x, y, z] = c.origin;
  const [sx, sy, sz] = c.size;
  switch (orientation) {
    case "px":
      return cube([x, y, z], [sx, sy, sz], side, cap);
    case "nx": // mirror x
      return cube([-x - sx, y, z], [sx, sy, sz], side, cap);
    case "pz": // +x -> +z  (x,z) -> (-z? no: rotate 90° so that +x maps to +z): new x = z, new z = x
      return cube([z, y, x], [sz, sy, sx], side, cap);
    case "nz": // +x -> -z
      return cube([z, y, -x - sx], [sz, sy, sx], side, cap);
  }
  throw new Error(orientation);
}

const bones = [];
function bone(name, cubes) {
  bones.push({ name, pivot: [0, 0, 0], cubes });
}

// ---- Post tip (orientation-free) ----
bone("tip_base", [cube([-4, 0, -4], [8, 2, 8], "bark", "end")]);

// ---- Cheeks of the half-lap notch: perpendicular to the beam. For a beam along x the cheeks sit at z = ±(3..4)
const cheeksX = [cube([-4, 2, -4], [8, 5, 1], "bark", "end"), cube([-4, 2, 3], [8, 5, 1], "bark", "end")];
const cheeksZ = [cube([-4, 2, -4], [1, 5, 8], "bark", "end"), cube([3, 2, -4], [1, 5, 8], "bark", "end")];
bone("cheeks_x", cheeksX);
bone("cheeks_z", cheeksZ);

// ---- Beam: full length (no post in the cell), or leaving the post toward one side, with the notch back wall
const beamFullX = cube([-8, 1, -3], [16, 6, 6], "bark", "end");
const beamFullZ = cube([-3, 1, -8], [6, 6, 16], "bark", "end");
bone("beam_x", [beamFullX]);
bone("beam_z", [beamFullZ]);
const beamSide = withTiles(cube([-3, 1, -3], [11, 6, 6], "bark", "end"), "bark", "end"); // x -3..8
const notchBack = withTiles(cube([-4, 2, -3], [1, 5, 6], "bark", "end"), "bark", "end"); // x -4..-3
for (const o of ["px", "nx", "pz", "nz"]) bone(`beam_${o}`, [rotate(beamSide, o), rotate(notchBack, o)]);

// ---- Square lashing: a ring around the post tip plus a band around the beam just outside the post
const postRing = [
  withTiles(cube([-5, 3, -5], [10, 3, 1], "rope"), "rope"),
  withTiles(cube([-5, 3, 4], [10, 3, 1], "rope"), "rope"),
  withTiles(cube([-5, 3, -4], [1, 3, 8], "rope"), "rope"),
  withTiles(cube([4, 3, -4], [1, 3, 8], "rope"), "rope"),
];
const beamBand = [
  withTiles(cube([5, 7, -3], [1.5, 1, 6], "rope"), "rope"), // over the beam
  withTiles(cube([5, 0, -3], [1.5, 1, 6], "rope"), "rope"), // under the beam
  withTiles(cube([5, 0, -4], [1.5, 8, 1], "rope"), "rope"), // sides
  withTiles(cube([5, 0, 3], [1.5, 8, 1], "rope"), "rope"),
];
for (const o of ["px", "nx", "pz", "nz"]) bone(`rope_${o}`, [...postRing, ...beamBand].map((e) => rotate(e, o)));

// ---- Joists: centered along the v axis (z for north/south builds, x for east/west), or shifted half a block toward +u
bone("joist_c_z", [cube([-2, 7, -8], [4, 5, 16], "joist")]);
bone("joist_c_x", [cube([-8, 7, -2], [16, 5, 4], "joist")]);
const joistOffset = withTiles(cube([6, 7, -8], [4, 5, 16], "joist"), "joist", "joist"); // along z, shifted +x
bone("joist_o_px", [rotate(joistOffset, "px")]);
bone("joist_o_nx", [rotate(joistOffset, "nx")]);
// shifted along z: joist runs along x
const joistOffsetZ = cube([-8, 7, 6], [16, 5, 4], "joist");
bone("joist_o_pz", [joistOffsetZ]);
bone("joist_o_nz", [cube([-8, 7, -10], [16, 5, 4], "joist")]);

// ---- Boards: run along u, each half a block wide on one side of the cell. Named by the side they occupy.
bone("board_pz", [cube([-8, 12, 0], [16, 4, 8], "board")]); // along x, z 0..8
bone("board_nz", [cube([-8, 12, -8], [16, 4, 8], "board")]);
bone("board_px", [cube([0, 12, -8], [8, 4, 16], "board")]); // along z, x 0..8
bone("board_nx", [cube([-8, 12, -8], [8, 4, 16], "board")]);

// ---- Nails on top of each board (two per cell)
bone("nails_pz", [cube([-6, 16, 3], [1, 1, 1], "nail"), cube([5, 16, 3], [1, 1, 1], "nail")]);
bone("nails_nz", [cube([-6, 16, -4], [1, 1, 1], "nail"), cube([5, 16, -4], [1, 1, 1], "nail")]);
bone("nails_px", [cube([3, 16, -6], [1, 1, 1], "nail"), cube([3, 16, 5], [1, 1, 1], "nail")]);
bone("nails_nx", [cube([-4, 16, -6], [1, 1, 1], "nail"), cube([-4, 16, 5], [1, 1, 1], "nail")]);

const geo = {
  format_version: "1.21.0",
  "minecraft:geometry": [
    {
      description: {
        identifier: "geometry.scoutcamp.deck",
        texture_width: 64,
        texture_height: 64,
        visible_bounds_width: 2,
        visible_bounds_height: 2,
        visible_bounds_offset: [0, 0.5, 0],
      },
      bones,
    },
  ],
};

writeFileSync(out, JSON.stringify(geo, null, 2) + "\n");
console.log(`${out}: ${bones.length} bones`);
