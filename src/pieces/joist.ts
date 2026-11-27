// A joist: a thinner pole across the beams, along v. "offset" ones sit half a block toward +u of their cell.
import { Vec } from "../helpers/vec.js";
import { Items } from "../ids.js";
import { DeckPx, type JoistState } from "../world/deck_cell.js";
import type { LocalBox } from "../world/dimensions.js";
import { DeckPiece } from "./deck_piece.js";

export class JoistPiece extends DeckPiece {
  public readonly kind = "joist";
  public override readonly consumes = Items.JOIST;
  public override readonly returns = Items.JOIST;

  constructor(u: number, state: JoistState, vMin: number, vMax: number, deckY: number) {
    super(
      `joist_u${u}`,
      6,
      Vec.range(vMin, vMax).map((v) => ({ u, v, y: deckY })),
      { u: u + (state === "offset" ? 1 : 0.5), v: (vMin + vMax + 1) / 2, y: deckY + 0.6 },
      { joist: state },
    );
  }

  public override outline(): LocalBox | undefined {
    const b = super.outline();
    const offset = this.deck.joist === "offset" ? 0.5 : 0;
    return b && { ...b, uMin: b.uMin + 6 / 16 + offset, uMax: b.uMax - 6 / 16 + offset, yMin: b.yMin + DeckPx.BEAM_TOP / 16, yMax: b.yMin + DeckPx.JOIST_TOP / 16 };
  }
}
