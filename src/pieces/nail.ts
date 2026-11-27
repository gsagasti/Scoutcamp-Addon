// The nails of one board: consumed with the hammer, never returned. For disassembly they count as the board.
import { Vec } from "../helpers/safe.js";
import { Items, Sounds } from "../ids.js";
import { DeckPx } from "../world/deck_cell.js";
import type { LocalBox } from "../world/dimensions.js";
import { BoardPiece, type BoardHalf } from "./board.js";
import { DeckPiece } from "./deck_piece.js";

export class NailPiece extends DeckPiece {
  readonly kind = "nail";
  override readonly consumes = Items.NAIL;
  override readonly sound = Sounds.NAIL;

  constructor(
    readonly v: number,
    readonly half: BoardHalf,
    uMin: number,
    uMax: number,
    deckY: number,
  ) {
    super(
      `nail_v${v}_${half}`,
      9,
      Vec.range(uMin, uMax).map((u) => ({ u, v, y: deckY })),
      { u: (uMin + uMax + 1) / 2, v: v + (half === "a" ? 0.25 : 0.75), y: deckY + 0.9 },
      { nailedBit: half === "a" ? 1 : 2 },
    );
  }

  get boardId(): string {
    return `board_v${this.v}_${this.half}`;
  }

  override get effectiveStep(): number {
    return 8;
  }

  override outline(): LocalBox | undefined {
    return BoardPiece.box(this.cells, this.half, DeckPx.NAIL_TOP);
  }
}
