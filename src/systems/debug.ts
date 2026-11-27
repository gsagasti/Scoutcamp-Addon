// /scriptevent test commands (operators only): scoutcamp:kit | plan | skip | reset | status
import { ItemStack, PlayerPermissionLevel, system, type Player } from "@minecraft/server";
import type { Build } from "../build.js";
import { Safe } from "../helpers/safe.js";
import { Keys, Text } from "../helpers/text.js";
import { Items, ScriptEvents } from "../ids.js";
import { store } from "../store.js";
import { carry } from "./carry.js";

export class Debug {
  private static readonly NEAR = 32;
  public start(): void {
    system.afterEvents.scriptEventReceive.subscribe(
      (ev) => {
        Safe.guarded("debug.command", () => {
          const source = ev.sourceEntity;
          if (!source || source.typeId !== "minecraft:player") {
            console.warn("[scoutcamp] scriptevent needs a player source");
            return;
          }
          const player = source as Player;
          if (!player.isValid) return;
          if (player.playerPermissionLevel < PlayerPermissionLevel.Operator) {
            Text.send(player, Text.t(Keys.DEBUG_NO_PERMISSION));
            return;
          }
          this.run(ev.id, player);
        });
      },
      { namespaces: ["scoutcamp"] },
    );
  }

  private run(command: string, player: Player): void {
    switch (command) {
      case ScriptEvents.KIT:
        return this.kit(player);
      case ScriptEvents.PLAN:
        this.give(player, Items.PLAN, 1);
        return Text.send(player, Text.t(Keys.DEBUG_PLAN));
      case ScriptEvents.SKIP: {
        const build = store.nearest(player.dimension.id, player.location, Debug.NEAR, true);
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        build.forceStep(player);
        return Text.send(player, Text.t(Keys.DEBUG_SKIPPED));
      }
      case ScriptEvents.RESET: {
        const build = this.nearestBuild(player);
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        build.destroy();
        return Text.send(player, Text.t(Keys.DEBUG_RESET));
      }
      case ScriptEvents.STATUS: {
        const build = this.nearestBuild(player);
        if (!build) return Text.send(player, Text.t(Keys.DEBUG_NO_BUILD));
        const p = build.progress();
        return Text.send(player, Text.t(Keys.DEBUG_STATUS, `step ${p.step} (${p.done}/${p.total}) ${build.toJSON()}`));
      }
      default:
        return;
    }
  }

  private nearestBuild(player: Player): Build | undefined {
    return store.nearest(player.dimension.id, player.location, Debug.NEAR, false);
  }

  private give(player: Player, itemId: string, amount: number): void {
    const inv = Safe.inventory(player);
    if (!inv) return;
    let left = amount;
    while (left > 0) {
      const n = Math.min(left, 64);
      left -= n;
      try {
        const rest = inv.addItem(new ItemStack(itemId, n));
        if (rest) player.dimension.spawnItem(rest, player.location);
      } catch (e) {
        console.warn(`[scoutcamp] give ${itemId}: ${String(e)}`);
        return;
      }
    }
  }

  // The plan and every material of one small tent; the long logs lie on the ground around the player
  private kit(player: Player): void {
    this.give(player, Items.PLAN, 1);
    this.give(player, Items.JOIST, 3);
    this.give(player, Items.BOARD, 8);
    this.give(player, Items.ROPE, 4);
    this.give(player, Items.NAIL, 24);
    this.give(player, Items.HAMMER, 1);
    this.give(player, Items.LADDER, 3);
    this.give(player, Items.ROLLED_TENT, 1);
    this.give(player, "minecraft:iron_shovel", 1);
    const base = player.location;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      carry.spawnGroundLog(player.dimension, { x: base.x + Math.cos(a) * 2.5, y: base.y + 0.5, z: base.z + Math.sin(a) * 2.5 }, (a * 180) / Math.PI);
    }
    Text.send(player, Text.t(Keys.DEBUG_KIT));
  }
}

export const debug = new Debug();
