// Small inventory operations on a player, all defensive
import type { Container, Player } from "@minecraft/server";
import { Items, Sounds } from "../ids.js";
import { Safe } from "./safe.js";
import { Sound } from "./sound.js";

export class Inventory {
  public static count(player: Player, itemId: string): number {
    const container = Safe.inventory(player);
    return container ? Inventory.countIn(container, itemId) : 0;
  }

  public static countIn(container: Container, itemId: string): number {
    let n = 0;
    for (let i = 0; i < container.size; i++) {
      try {
        const it = container.getItem(i);
        if (it && it.typeId === itemId) n += it.amount;
      } catch {
        // skip
      }
    }
    return n;
  }

  // Takes `amount` of an item from anywhere in the inventory; false (and nothing taken) when there is not enough
  public static remove(player: Player, itemId: string, amount: number): boolean {
    const container = Safe.inventory(player);
    if (!container || Inventory.countIn(container, itemId) < amount) return false;
    let left = amount;
    for (let i = 0; i < container.size && left > 0; i++) {
      try {
        const it = container.getItem(i);
        if (!it || it.typeId !== itemId) continue;
        const take = Math.min(left, it.amount);
        left -= take;
        if (it.amount - take <= 0) container.setItem(i, undefined);
        else {
          it.amount -= take;
          container.setItem(i, it);
        }
      } catch {
        // skip
      }
    }
    return left === 0;
  }

  // Decrements the held stack by one if it is the expected item
  public static consumeHeld(player: Player, itemId: string): boolean {
    const held = Safe.mainhand(player);
    if (!held || held.typeId !== itemId) return false;
    if (held.amount > 1) {
      held.amount -= 1;
      return Safe.setMainhand(player, held);
    }
    return Safe.setMainhand(player, undefined);
  }

  // One use of the hammer in hand; it breaks when its durability runs out
  public static wearHammer(player: Player): void {
    const held = Safe.mainhand(player);
    if (!held || held.typeId !== Items.HAMMER) return;
    try {
      const dur = held.getComponent("minecraft:durability");
      if (!dur) return;
      if (dur.damage + 1 >= dur.maxDurability) {
        Safe.setMainhand(player, undefined);
        Sound.to(player, Sounds.TOOL_BREAK);
      } else {
        dur.damage += 1;
        Safe.setMainhand(player, held);
      }
    } catch {
      // keep the hammer
    }
  }
}
