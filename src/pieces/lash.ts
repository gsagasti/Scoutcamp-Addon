// A square lashing: rope around a post tip and its beam
import { Items, Sounds } from "../ids.js";
import type { LocalBox } from "../world/dimensions.js";
import { DeckPiece } from "./deck_piece.js";

export class LashPiece extends DeckPiece {
  public readonly kind = "lash";
  public override readonly consumes = Items.ROPE;
  public override readonly returns = Items.ROPE;
  public override readonly sound = Sounds.LASH;

  constructor(index: number, corner: { u: number; v: number }, deckY: number) {
    super(`lash_${index}`, 5, [{ u: corner.u, v: corner.v, y: deckY }], { u: corner.u + 0.5, v: corner.v + 0.5, y: deckY + 0.25 }, { lashed: true });
  }

  public override outline(): LocalBox | undefined {
    const b = super.outline();
    return b && { uMin: b.uMin + 3 / 16, uMax: b.uMax - 3 / 16, vMin: b.vMin + 3 / 16, vMax: b.vMax - 3 / 16, yMin: b.yMin, yMax: b.yMin + 0.5 };
  }
}
