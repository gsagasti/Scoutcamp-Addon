// Breaking rules (spec section 10): pieces come off in reverse order, and the script does the removal itself.
import { world, type Block, type Player } from "@minecraft/server";
import type { Build } from "../build.js";
import { Safe } from "../helpers/safe.js";
import { Vec } from "../helpers/vec.js";
import { Keys, Text } from "../helpers/text.js";
import { BoardPiece } from "../pieces/board.js";
import type { Piece } from "../pieces/piece.js";
import { store } from "../store.js";
import { hud } from "./hud.js";

export class Breaking {
  public start(): void {
    world.beforeEvents.playerBreakBlock.subscribe((ev) => {
      Safe.guarded("breaking.before", () => {
        if (this.onBreak(ev.block, ev.player)) ev.cancel = true;
      });
    });
  }

  // Returns true when the break was taken over by the script (and vanilla must be cancelled)
  private onBreak(block: Block, player: Player): boolean {
    const cell = Vec.floor(block.location);
    for (const build of store.buildsAt(block.dimension.id, cell)) {
      const here = build.piecesAt(cell).filter((p) => build.isPlaced(p.id) && p.kind !== "nail");
      if (here.length === 0) continue; // e.g. the ground block of a hole: vanilla breaks it

      const piece = this.pieceToRemove(build, here, player);
      if (!piece) continue;
      const highest = build.highestEffectiveStep();
      const playerId = player.id;
      if (piece.effectiveStep < highest.step) {
        Safe.defer("breaking.deny", () => {
          const p = Safe.player(playerId);
          if (!p) return;
          Text.send(p, Text.t(Keys.MSG_REMOVE_FIRST, Text.t(Keys.PIECE(highest.kind))));
          hud.denied(p);
        });
      } else {
        Safe.defer("breaking.remove", () => {
          const current = store.get(build.id);
          if (current && current.isPlaced(piece.id)) current.remove(piece, Safe.player(playerId));
        });
      }
      return true;
    }
    return false;
  }

  // The piece the player is taking off that cell: the highest step there; between two boards, the half under the aim
  private pieceToRemove(build: Build, here: Piece[], player: Player): Piece | undefined {
    const top = Math.max(...here.map((p) => p.effectiveStep));
    const candidates = here.filter((p) => p.effectiveStep === top);
    const boards = candidates.filter((p): p is BoardPiece => p instanceof BoardPiece);
    if (boards.length > 1) return this.boardUnderAim(build, boards, player);
    return candidates[0];
  }

  private boardUnderAim(build: Build, boards: BoardPiece[], player: Player): BoardPiece | undefined {
    try {
      const hit = player.getBlockFromViewDirection({ maxDistance: 8 });
      if (hit) {
        const local = build.frame.localOf({ x: hit.block.x + hit.faceLocation.x, y: hit.block.y + hit.faceLocation.y, z: hit.block.z + hit.faceLocation.z });
        const wanted = local.v - Math.floor(local.v) < 0.5 ? "a" : "b";
        const match = boards.find((b) => b.half === wanted);
        if (match) return match;
      }
    } catch {
      // fall through
    }
    return boards[boards.length - 1];
  }
}

export const breaking = new Breaking();
