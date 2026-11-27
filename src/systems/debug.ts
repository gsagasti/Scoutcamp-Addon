// /scriptevent test commands (operators only): scoutcamp:kit | plan | skip | reset | status
import { ItemStack, PlayerPermissionLevel, system, type Player } from "@minecraft/server";
import { Safe } from "../helpers/safe.js";
import { Keys, Text } from "../helpers/text.js";
import { Items, ScriptEvents } from "../ids.js";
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
          this.run(ev.id, player);
        });
      },
      { namespaces: ["scoutcamp"] },
    );
  }

  private run(command: string, player: Player): void {
    const build = store.nearest(player.dimension.id, player.location, 32, command === ScriptEvents.SKIP);
    switch (command) {
      case ScriptEvents.KIT:
        return this.kit(player);
      case ScriptEvents.PLAN:
        this.give(player, Items.PLAN, 1);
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

  // The plan and every material of one small tent; the six long logs lie on the ground around the player
  private kit(player: Player): void {
    const items: [string, number][] = [
      [Items.PLAN, 1],
      [Items.JOIST, 3],
      [Items.BOARD, 8],
      [Items.ROPE, 4],
      [Items.NAIL, 24],
      [Items.HAMMER, 1],
      [Items.LADDER, 3],
      [Items.ROLLED_TENT, 1],
      ["minecraft:iron_shovel", 1],
    ];
    for (const [id, n] of items) this.give(player, id, n);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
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
