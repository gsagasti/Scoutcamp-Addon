// The nails of one board: consumed with the hammer, never returned. For disassembly they count as the board.
import { Vec } from "@/helpers/vec";
import { Items, Sounds } from "@/ids";
import { DeckPx } from "@/world/deck_cell";
import type { LocalBox } from "@/world/dimensions";
import { BoardPiece, type BoardHalf } from "@/pieces/board";
import { DeckPiece } from "@/pieces/deck_piece";

export class NailPiece extends DeckPiece {
  public static readonly PER_BOARD = 3;
  public readonly kind = "nail";
  public override readonly consumes = Items.NAIL;
  public override readonly unitsConsumed = NailPiece.PER_BOARD;
  public override readonly tool = Items.HAMMER;
  public override readonly sequential = true;
  public override readonly sound = Sounds.NAIL;
  public readonly boardId: string;

  constructor(
    v: number,
    private readonly half: BoardHalf,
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
    this.boardId = `board_v${v}_${half}`;
  }

  public override get effectiveStep(): number {
    return 8;
  }

  public override outline(): LocalBox | undefined {
    return BoardPiece.box(this.cells, this.half, DeckPx.NAIL_TOP);
  }
}
