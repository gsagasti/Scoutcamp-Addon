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
    if (!b) return undefined;
    const in3 = 3 / 16;
    return { uMin: b.uMin + in3, uMax: b.uMax - in3, vMin: b.vMin + in3, vMax: b.vMax - in3, yMin: b.yMin, yMax: b.yMin + 0.5 };
  }
}
