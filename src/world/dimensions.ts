// Local coordinates of a construction and the measurements each construction declares.
//
// Local axes (spec section 4), fixed when the plan is staked:
//   u = to the player's right, v = forward, y = 0 is the first air block above the ground (-1 = ground).

export interface LocalCell {
  readonly u: number;
  readonly v: number;
  readonly y: number;
}

export interface LocalBox {
  readonly uMin: number;
  readonly uMax: number;
  readonly vMin: number;
  readonly vMax: number;
  readonly yMin: number;
  readonly yMax: number;
}

export interface LocalRect {
  readonly uMin: number;
  readonly uMax: number;
  readonly vMin: number;
  readonly vMax: number;
}

// What a layout tells the rest of the addon about its size and shape
export interface Dimensions {
  readonly stake: LocalCell; // where the plan stake goes; the frame's origin is this cell in the world
  readonly footprint: LocalRect; // platform cells (inclusive)
  readonly volume: LocalRect & { readonly yMin: number; readonly yMax: number }; // cells checked before staking
  readonly corners: readonly { readonly u: number; readonly v: number }[]; // post positions
  readonly ladder: { readonly u: number; readonly v: number; readonly ys: readonly number[] };
  readonly deckY: number; // level of the platform layer
  readonly floorHeight: number; // top of the boards above the ground, in blocks
  readonly mobFreeRadius: number; // once finished, hostile mobs do not spawn this close to the platform center (0 = no effect)
}
