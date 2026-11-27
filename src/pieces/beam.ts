// A beam: a long log lying along u on top of two posts
import { Vec } from "../helpers/vec.js";
import { DeckPx } from "../world/deck_cell.js";
import type { LocalBox } from "../world/dimensions.js";
import { LogPiece } from "./log_piece.js";

export class BeamPiece extends LogPiece {
  public readonly kind = "beam";

  constructor(v: number, uMin: number, uMax: number, deckY: number) {
    super(
      `beam_v${v}`,
      4,
      Vec.range(uMin, uMax).map((u) => ({ u, v, y: deckY })),
      { u: (uMin + uMax + 1) / 2, v: v + 0.5, y: deckY + 0.25 },
      { beam: true },
    );
  }

  protected get dropYawOffset(): number {
    return 90;
  }

  public override outline(): LocalBox | undefined {
    const b = super.outline();
    if (!b) return undefined;
    return { ...b, vMin: b.vMin + 5 / 16, vMax: b.vMax - 5 / 16, yMin: b.yMin + DeckPx.BEAM_BOTTOM / 16, yMax: b.yMin + DeckPx.BEAM_TOP / 16 };
  }
}
