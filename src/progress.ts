// Each player's Golden Book: how many times they finished each construction and which plans they have earned.
// Finishing a construction unlocks the next one in the registry and hands over its plan.
import { ItemStack, type Player } from "@minecraft/server";
import { Safe } from "./helpers/safe.js";
import { Keys, Text } from "./helpers/text.js";
import { Props } from "./ids.js";
import type { Layout } from "./layouts/layout.js";
import { Layouts } from "./layouts/registry.js";
import { store } from "./store.js";

export interface BookData {
  finished: Record<string, number>; // layout id → times finished
  unlocked: string[]; // layout ids whose plan the player has earned
}

export class Progress {
  public of(playerId: string): BookData {
    const player = Safe.player(playerId);
    const raw = player ? Safe.playerProperty(player, Props.PLAYER_BOOK) : undefined;
    const data = typeof raw === "string" ? Safe.json(raw) : undefined;
    const book: BookData = { finished: {}, unlocked: [Layouts.first.id] };
    if (!Safe.isRecord(data)) return book;
    if (Safe.isRecord(data.finished)) for (const [id, n] of Object.entries(data.finished)) if (Layouts.byId(id) && Safe.isInt(n)) book.finished[id] = n;
    if (Safe.isStringArray(data.unlocked)) for (const id of data.unlocked) if (Layouts.byId(id) && !book.unlocked.includes(id)) book.unlocked.push(id);
    return book;
  }

  public isUnlocked(playerId: string, layout: Layout): boolean {
    return this.of(playerId).unlocked.includes(layout.id);
  }

  // Finished builds of this player that were not written down yet (they were offline when it happened)
  public catchUp(player: Player): void {
    for (const b of store.all()) if (b.data.owner === player.id && b.data.complete && !b.data.recorded && this.recordFinished(player.id, b.layout)) b.markRecorded();
  }

  // One more finished construction in the book; the first time, the next plan is unlocked and handed over.
  // False when the owner is offline: the build stays unrecorded and catchUp writes it when they return.
  public recordFinished(playerId: string, layout: Layout): boolean {
    const player = Safe.player(playerId);
    if (!player) return false;
    const book = this.of(playerId);
    book.finished[layout.id] = (book.finished[layout.id] ?? 0) + 1;
    const next = Layouts.after(layout);
    const unlocking = next !== undefined && !book.unlocked.includes(next.id);
    if (next && unlocking) book.unlocked.push(next.id);
    Safe.setPlayerProperty(player, Props.PLAYER_BOOK, JSON.stringify(book));
    if (!next || !unlocking) return true;
    const inv = Safe.inventory(player);
    try {
      const rest = inv?.addItem(new ItemStack(next.planItem, 1));
      if (rest) player.dimension.spawnItem(rest, player.location);
    } catch (e) {
      console.warn(`[scoutcamp] unlock ${next.id}: ${String(e)}`);
    }
    Text.send(player, Text.t(Keys.MSG_UNLOCKED, Text.t(Keys.LAYOUT_NAME(next.id))));
    return true;
  }
}

export const progress = new Progress();
