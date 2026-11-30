// /scriptevent test commands (operators only): scoutcamp:kit [layout] | plan [layout] | skip | reset | status
// (layout = small_tent by default, or big_tent)
import { ItemStack, PlayerPermissionLevel, system, type Player } from "@minecraft/server";
import { Safe } from "../helpers/safe.js";
import { Keys, Text } from "../helpers/text.js";
import { Items, ScriptEvents } from "../ids.js";
import type { Layout } from "../layouts/layout.js";
import { Layouts } from "../layouts/registry.js";
import { store } from "../store.js";
import { carry } from "./carry.js";

export class Debug {
  public start(): void {
    system.afterEvents.scriptEventReceive.subscribe(
      (ev) => {
        Safe.guarded("debug.command", () => {
          const player = ev.sourceEntity?.typeId === "minecraft:player" ? (ev.sourceEntity as Player) : undefined;
          if (!player?.isValid) return console.warn("[scoutcamp] scriptevent needs a player source");
          if (player.playerPermissionLevel < PlayerPermissionLevel.Operator) return Text.send(player, Text.t(Keys.DEBUG_NO_PERMISSION));
          this.run(ev.id, ev.message.trim(), player);
        });
      },
      { namespaces: ["scoutcamp"] },
    );
  }

  private run(command: string, message: string, player: Player): void {
    const build = store.nearest(player.dimension.id, player.location, 32, command === ScriptEvents.SKIP);
    const layout = Layouts.byId(message) ?? Layouts.first;
    switch (command) {
      case ScriptEvents.KIT:
        return this.kit(player, layout);
      case ScriptEvents.PLAN:
        this.give(player, layout.planItem, 1);
        return Text.send(player, Text.t(Keys.DEBUG_PLAN));
      case ScriptEvents.SKIP:
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        build.forceStep(player);
        return Text.send(player, Text.t(Keys.DEBUG_SKIPPED));
      case ScriptEvents.RESET:
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        build.destroy();
        return Text.send(player, Text.t(Keys.DEBUG_RESET));
      case ScriptEvents.STATUS: {
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        const p = build.progress();
        return Text.send(player, Text.t(Keys.DEBUG_STATUS, `step ${p.step} (${p.done}/${p.total}) ${build.toJSON()}`));
      }
      default:
        return;
    }
  }

  private give(player: Player, itemId: string, amount: number): void {
    const inv = Safe.inventory(player);
    if (!inv) return;
    try {
      for (let left = amount; left > 0; left -= 64) {
        const rest = inv.addItem(new ItemStack(itemId, Math.min(left, 64)));
        if (rest) player.dimension.spawnItem(rest, player.location);
      }
    } catch (e) {
      console.warn(`[scoutcamp] give ${itemId}: ${String(e)}`);
    }
  }

  // The plan, the book and every material of one construction; the long logs lie on the ground around the player
  private kit(player: Player, layout: Layout): void {
    this.give(player, layout.planItem, 1);
    this.give(player, Items.GOLDEN_BOOK, 1);
    this.give(player, Items.HAMMER, 1);
    this.give(player, "minecraft:iron_shovel", 1);
    const logs = layout.materials().get(Items.LONG_LOG) ?? 0;
    for (const [id, n] of layout.materials()) if (id !== Items.LONG_LOG) this.give(player, id, n);
    for (let i = 0; i < logs; i++) {
      const a = (i / logs) * Math.PI * 2;
      carry.spawnGroundLog(
        player.dimension,
        { x: player.location.x + Math.cos(a) * 2.5, y: player.location.y + 0.5, z: player.location.z + Math.sin(a) * 2.5 },
        (a * 180) / Math.PI,
      );
    }
    Text.send(player, Text.t(Keys.DEBUG_KIT));
  }
}

export const debug = new Debug();
