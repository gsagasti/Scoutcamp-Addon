// Breaking rules (spec section 10): pieces come off in reverse order, and the script does the removal itself.
import { world, type Block, type Player } from "@minecraft/server";
import { pieces } from "./build.js";
import { denied } from "./hud.js";
import { type Piece } from "./layout.js";
import { defer, floorVec, getValidPlayer, guarded } from "./safe.js";
import { store, type Build } from "./store.js";
import { Keys, sendMessage, t } from "./text.js";

// Nails come off with their board, so for ordering they count as the boards' step
function effectiveStep(piece: Piece): number {
  return piece.kind === "nail" ? 8 : piece.step;
}

function highestEffectiveStep(build: Build): { step: number; kind: string } {
  let step = 0;
  let kind = "stake";
  for (const p of build.placedPieces()) {
    const s = effectiveStep(p);
    if (s > step) {
      step = s;
      kind = p.kind === "nail" ? "board" : p.kind;
    }
  }
  return { step, kind };
}

// When two boards share the cell, take the one under the point the player is looking at
function pickBoard(build: Build, boards: Piece[], player: Player): Piece | undefined {
  if (boards.length === 1) return boards[0];
  try {
    const hit = player.getBlockFromViewDirection({ maxDistance: 8 });
    if (hit) {
      const local = build.frame.localOf({ x: hit.block.x + hit.faceLocation.x, y: hit.block.y + hit.faceLocation.y, z: hit.block.z + hit.faceLocation.z });
      const frac = local.v - Math.floor(local.v);
      const wanted = frac < 0.5 ? 1 : 2;
      const match = boards.find((b) => b.deck?.planksBit === wanted);
      if (match) return match;
    }
  } catch {
    // fall through
  }
  return boards[boards.length - 1];
}

export class Breaking {
  start(): void {
    world.beforeEvents.playerBreakBlock.subscribe((ev) => {
      guarded("breaking.before", () => this.onBreak(ev.block, ev.player, () => (ev.cancel = true)));
    });
  }

  private onBreak(block: Block, player: Player, cancel: () => void): void {
    const cell = floorVec(block.location);
    const builds = store.buildsAt(block.dimension.id, cell);
    for (const build of builds) {
      const here = build.piecesAt(cell).filter((p) => build.isPlaced(p.id) && p.kind !== "nail");
      if (here.length === 0) continue; // e.g. the ground block of a hole: vanilla breaks it

      // the piece the player is removing: the highest step at that cell
      const top = Math.max(...here.map(effectiveStep));
      const candidates = here.filter((p) => effectiveStep(p) === top);
      const piece = candidates[0]?.kind === "board" ? pickBoard(build, candidates, player) : candidates[0];
      if (!piece) continue;

      cancel();
      const highest = highestEffectiveStep(build);
      if (effectiveStep(piece) < highest.step) {
        const id = player.id;
        defer("breaking.deny", () => {
          const p = getValidPlayer(id);
          if (!p) return;
          sendMessage(p, t(Keys.MSG_REMOVE_FIRST, t(Keys.PIECE(highest.kind))));
          denied(p);
        });
        return;
      }
      const id = player.id;
      defer("breaking.remove", () => {
        const current = store.get(build.id);
        if (!current || !current.isPlaced(piece.id)) return;
        pieces.remove(current, piece, getValidPlayer(id));
      });
      return;
    }
  }
}

export const breaking = new Breaking();
