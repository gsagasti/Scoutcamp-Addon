// Generates Scoutcamp_RP/models/blocks/deck.geo.json: every piece of the platform layer as a bone, in all four
// orientations, so the block JSON picks what to show with bone_visibility and no minecraft:transformation is needed.
//
// Model space: x and z from -8 to 8, y from 0 to 16 (nails poke out to 17). Pixel stacking: post tip 0..7 (with the
// half-lap notch cut from y=1 up on the beam side), beam 1..7, joist 7..12, boards 12..16, nails 16..17.
// Axis naming: px/nx/pz/nz = the world direction a one-sided piece faces (the post notch); x / z = along that axis.
//
// Usage: node tools/gen-deck-geo.ts
import { writeFileSync } from "node:fs";
import { join } from "node:path";

type Vec3 = [number, number, number];
type Tile = "bark" | "end" | "joist" | "board" | "rope" | "nail";
type Axis = "x" | "y" | "z";
type Orientation = "px" | "nx" | "pz" | "nz";
type Side = "north" | "south" | "east" | "west" | "up" | "down";

interface Face {
  uv: [number, number];
  uv_size: [number, number];
}
interface Cube {
  origin: Vec3;
  size: Vec3;
  uv: Record<Side, Face>;
}
// A cube described for the "+x" orientation, rebuilt for any of the four
interface Oriented {
  origin: Vec3;
  size: Vec3;
  sideTile: Tile;
  endTile: Tile;
  axis: Axis;
}
interface Bone {
  name: string;
  pivot: Vec3;
  cubes: Cube[];
}

const root = join(new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"), "..");
const out = join(root, "Scoutcamp_RP", "models", "blocks", "deck.geo.json");

// Atlas deck.png 64x64: bark (0,0) | log end (16,0) | joist (32,0) | board (48,0) | rope (0,16) | nail (16,16)
const TEX: Record<Tile, [number, number]> = {
  bark: [0, 0],
  end: [16, 0],
  joist: [32, 0],
  board: [48, 0],
  rope: [0, 16],
  nail: [16, 16],
};

// A face uv sampling a w x h region of a 16x16 tile (clamped to the tile)
function face(tile: Tile, w: number, h: number): Face {
  const [tx, ty] = TEX[tile];
  return { uv: [tx, ty], uv_size: [Math.min(16, w), Math.min(16, h)] };
}

// Cube whose faces perpendicular to `axis` (the grain direction) show `endTile`; every other face shows `sideTile`.
// axis "y" is a vertical log (end grain up/down), "x"/"z" a horizontal one. Plain materials use the same tile twice.
function cube(origin: Vec3, size: Vec3, sideTile: Tile, endTile: Tile = sideTile, axis: Axis = "y"): Cube {
  const [sx, sy, sz] = size;
  const tileFor = (faceAxis: Axis): Tile => (faceAxis === axis ? endTile : sideTile);
  return {
    origin,
    size,
    uv: {
      north: face(tileFor("z"), sx, sy),
      south: face(tileFor("z"), sx, sy),
      east: face(tileFor("x"), sz, sy),
      west: face(tileFor("x"), sz, sy),
      up: face(tileFor("y"), sx, sz),
      down: face(tileFor("y"), sx, sz),
    },
  };
}

function oriented(origin: Vec3, size: Vec3, sideTile: Tile, endTile: Tile = sideTile, axis: Axis = "y"): Oriented {
  return { origin, size, sideTile, endTile, axis };
}

function rotate(c: Oriented, orientation: Orientation): Cube {
  const [x, y, z] = c.origin;
  const [sx, sy, sz] = c.size;
  const turned: Axis = c.axis === "y" ? "y" : orientation === "px" || orientation === "nx" ? "x" : "z";
  switch (orientation) {
    case "px":
      return cube([x, y, z], [sx, sy, sz], c.sideTile, c.endTile, turned);
    case "nx": // mirror x
      return cube([-x - sx, y, z], [sx, sy, sz], c.sideTile, c.endTile, turned);
    case "pz": // +x -> +z
      return cube([z, y, x], [sz, sy, sx], c.sideTile, c.endTile, turned);
    case "nz": // +x -> -z
      return cube([z, y, -x - sx], [sz, sy, sx], c.sideTile, c.endTile, turned);
  }
}

const ORIENTATIONS: Orientation[] = ["px", "nx", "pz", "nz"];
const bones: Bone[] = [];
function bone(name: string, cubes: Cube[]): void {
  bones.push({ name, pivot: [0, 0, 0], cubes });
}

// ---- Post tip with a half-lap notch on the OUTER side of the platform (built for the notch facing +x):
// the inner half keeps its full height, the outer half is cut down to a 1 px ledge the beam rests on.
const tip = [oriented([-4, 0, -4], [4, 7, 8], "bark", "end", "y"), oriented([0, 0, -4], [4, 1, 8], "bark", "end", "y")];
for (const o of ORIENTATIONS) bone(`tip_${o}`, tip.map((c) => rotate(c, o)));

// ---- Beam: full length through every cell of its row; at the corners it lies in the notch and overhangs the post by 4 px
bone("beam_x", [cube([-8, 1, -3], [16, 6, 6], "bark", "end", "x")]);
bone("beam_z", [cube([-3, 1, -8], [6, 6, 16], "bark", "end", "z")]);

// ---- Square lashing: a ring around the post tip plus a band around the beam on each side of the post
const ring = [
  oriented([-5, 3, -5], [10, 3, 1], "rope"),
  oriented([-5, 3, 4], [10, 3, 1], "rope"),
  oriented([-5, 3, -4], [1, 3, 8], "rope"),
  oriented([4, 3, -4], [1, 3, 8], "rope"),
];
const band = [
  oriented([5, 7, -3], [1.5, 1, 6], "rope"), // over the beam
  oriented([5, 0, -3], [1.5, 1, 6], "rope"), // under the beam
  oriented([5, 0, -4], [1.5, 8, 1], "rope"), // beside the beam
  oriented([5, 0, 3], [1.5, 8, 1], "rope"),
];
bone("rope_x", [...ring.map((c) => rotate(c, "px")), ...band.map((c) => rotate(c, "px")), ...band.map((c) => rotate(c, "nx"))]);
bone("rope_z", [...ring.map((c) => rotate(c, "pz")), ...band.map((c) => rotate(c, "pz")), ...band.map((c) => rotate(c, "nz"))]);

// ---- Joists: centered along the v axis (z for north/south builds, x for east/west), or shifted half a block toward +u
bone("joist_c_z", [cube([-2, 7, -8], [4, 5, 16], "joist")]);
bone("joist_c_x", [cube([-8, 7, -2], [16, 5, 4], "joist")]);
bone("joist_o_px", [cube([6, 7, -8], [4, 5, 16], "joist")]);
bone("joist_o_nx", [cube([-10, 7, -8], [4, 5, 16], "joist")]);
bone("joist_o_pz", [cube([-8, 7, 6], [16, 5, 4], "joist")]);
bone("joist_o_nz", [cube([-8, 7, -10], [16, 5, 4], "joist")]);

// ---- Boards: run along u, each half a block wide on one side of the cell. Named by the side they occupy.
bone("board_pz", [cube([-8, 12, 0], [16, 4, 8], "board")]);
bone("board_nz", [cube([-8, 12, -8], [16, 4, 8], "board")]);
bone("board_px", [cube([0, 12, -8], [8, 4, 16], "board")]);
bone("board_nx", [cube([-8, 12, -8], [8, 4, 16], "board")]);

// ---- Nails on top of each board (two per cell)
bone("nails_pz", [cube([-6, 16, 3], [1, 1, 1], "nail"), cube([5, 16, 3], [1, 1, 1], "nail")]);
bone("nails_nz", [cube([-6, 16, -4], [1, 1, 1], "nail"), cube([5, 16, -4], [1, 1, 1], "nail")]);
bone("nails_px", [cube([3, 16, -6], [1, 1, 1], "nail"), cube([3, 16, 5], [1, 1, 1], "nail")]);
bone("nails_nx", [cube([-4, 16, -6], [1, 1, 1], "nail"), cube([-4, 16, 5], [1, 1, 1], "nail")]);

// Bedrock renders block geometry with the X axis mirrored (verified in game on a south-facing build: a cube at
// model x -10..-6 showed up on the world +x side). Every cube is flipped here so that bone names keep meaning
// world directions: a "px" bone really appears toward world +x (east).
for (const b of bones) {
  for (const c of b.cubes) {
    const [x, y, z] = c.origin;
    c.origin = [-(x + c.size[0]), y, z];
    const { east, west } = c.uv;
    c.uv.east = west;
    c.uv.west = east;
  }
}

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
