// A board: half a block wide, running along u on top of the joists. Two per row (halves "a" and "b").
import type { Build } from "../build.js";
import { Vec } from "../helpers/vec.js";
import { Items, Sounds } from "../ids.js";
import { DeckPx } from "../world/deck_cell.js";
import type { LocalBox, LocalCell } from "../world/dimensions.js";
import { DeckPiece } from "./deck_piece.js";
import type { Piece } from "./piece.js";

export type BoardHalf = "a" | "b";

export class BoardPiece extends DeckPiece {
  // Outline of a board or of its nails: the half of the row it occupies, between the joists and its top
  public static box(cells: readonly LocalCell[], half: BoardHalf, topPx: number): LocalBox | undefined {
    const first = cells[0];
    const last = cells[cells.length - 1];
    if (!first || !last) return undefined;
    const vMin = first.v + (half === "a" ? 0 : 0.5);
    return { uMin: first.u, uMax: last.u + 1, vMin, vMax: vMin + 0.5, yMin: first.y + DeckPx.JOIST_TOP / 16, yMax: first.y + topPx / 16 };
  }

  public readonly kind = "board";
  public override readonly consumes = Items.BOARD;
  public override readonly returns = Items.BOARD;
  public override readonly sound = Sounds.PLACE_BOARD;

  constructor(
    public readonly v: number,
    public readonly half: BoardHalf,
    uMin: number,
    uMax: number,
    deckY: number,
  ) {
    super(
      `board_v${v}_${half}`,
      8,
      Vec.range(uMin, uMax).map((u) => ({ u, v, y: deckY })),
      { u: (uMin + uMax + 1) / 2, v: v + (half === "a" ? 0.25 : 0.75), y: deckY + 0.8 },
      { planksBit: half === "a" ? 1 : 2 },
    );
  }

  public get nailId(): string {
    return `nail_v${this.v}_${this.half}`;
  }

  // Its nails come off with it (and are lost)
  public override removedWith(build: Build): Piece[] {
    const nail = build.layout.byId(this.nailId);
    return nail && build.isPlaced(nail.id) ? [nail, this] : [this];
  }

  public override outline(): LocalBox | undefined {
    return BoardPiece.box(this.cells, this.half, DeckPx.BOARD_TOP);
  }
}
