// Layout of textures/entity/<tent>.png, shared by gen-textures.mjs (paints it) and gen-tent-geo.mjs (maps the faces).
// Pixels, origin top-left. canvas = panel length along the ridge (2 * half), ridge = pole length (canvas + 4).
//   outer A (0,0) 58 x canvas (right panel up face) | outer B (58,0) (left panel up face) | inner (0,canvas) (down faces)
//   ridge pole up/down: 2 px columns at 116 / 118, rows 0..ridge-1 | wood end 2x2 at (58, ridge)
//   hem: 4 rows of canvas hem (panel north/south 58 wide, east/west canvas wide)
//   strips: 16 rows of pole wood (ridge east 0, west 2, pole up 4, north 6, south 8, down 10; braces read at x+32)
// hem and strips sit in the free right column when the two canvas rows fill the image (128x128), across the full
// width below them when there are rows to spare (128x256).
export function tentAtlas(half, height) {
  const canvas = 2 * half;
  const ridge = canvas + 4;
  const wide = height - 2 * canvas >= 32;
  return {
    half,
    canvas,
    ridge,
    width: 128,
    height,
    end: [58, ridge],
    hem: wide ? { x: 0, y: 2 * canvas, w: 128 } : { x: 64, y: ridge, w: 64 },
    strips: wide ? { x: 0, y: height - 16, w: 128 } : { x: 58, y: height - 16, w: 70 },
  };
}

// One entry per tent entity: textures/entity/<name>.png and geometry.scoutcamp.<name>
export const TENTS = { tent: tentAtlas(32, 128), big_tent: tentAtlas(56, 256) };
