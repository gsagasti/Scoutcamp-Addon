// /scriptevent test commands (operators only): scoutcamp:kit | plan | skip | reset | status
import { ItemStack, PlayerPermissionLevel, system, type Player } from "@minecraft/server";
import { forceCompleteStep } from "./build.js";
import { carry } from "./carry.js";
import { Items, ScriptEvents } from "./ids.js";
import { erasePiece } from "./pieces.js";
import { guarded, safeGetInventory } from "./safe.js";
import { store, type Build } from "./store.js";
import { removeTent } from "./tent.js";
import { Keys, sendMessage, t } from "./text.js";

const NEAR = 32;

function give(player: Player, itemId: string, amount: number): void {
  const inv = safeGetInventory(player);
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

function nearestBuild(player: Player): Build | undefined {
  return store.nearest(player.dimension.id, player.location, NEAR, false);
}

function kit(player: Player): void {
  give(player, Items.PLAN, 1);
  give(player, Items.JOIST, 3);
  give(player, Items.BOARD, 8);
  give(player, Items.ROPE, 4);
  give(player, Items.NAIL, 24);
  give(player, Items.HAMMER, 1);
  give(player, Items.LADDER, 3);
  give(player, Items.ROLLED_TENT, 1);
  give(player, "minecraft:iron_shovel", 1);
  const base = player.location;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    carry.spawnGroundLog(player.dimension, { x: base.x + Math.cos(a) * 2.5, y: base.y + 0.5, z: base.z + Math.sin(a) * 2.5 }, (a * 180) / Math.PI);
  }
  sendMessage(player, t(Keys.DEBUG_KIT));
}

function reset(player: Player): void {
  const build = nearestBuild(player);
  if (!build) {
    sendMessage(player, t(Keys.DEBUG_NO_BUILD));
    return;
  }
  if (build.data.tentEntity) removeTent(build, false);
  for (const piece of build.placedPieces()) erasePiece(build, piece);
  store.remove(build.id);
  sendMessage(player, t(Keys.DEBUG_RESET));
}

export class Debug {
  start(): void {
    system.afterEvents.scriptEventReceive.subscribe(
      (ev) => {
        guarded("debug.command", () => {
          const source = ev.sourceEntity;
          if (!source || source.typeId !== "minecraft:player") {
            console.warn("[scoutcamp] scriptevent needs a player source");
            return;
          }
          const player = source as Player;
          if (!player.isValid) return;
          if (player.playerPermissionLevel < PlayerPermissionLevel.Operator) {
            sendMessage(player, t(Keys.DEBUG_NO_PERMISSION));
            return;
          }
          switch (ev.id) {
            case ScriptEvents.KIT:
              kit(player);
              break;
            case ScriptEvents.PLAN:
              give(player, Items.PLAN, 1);
              sendMessage(player, t(Keys.DEBUG_PLAN));
              break;
            case ScriptEvents.SKIP: {
              const build = store.nearest(player.dimension.id, player.location, NEAR, true);
              if (!build) {
                sendMessage(player, t(Keys.DEBUG_NO_BUILD));
                return;
              }
              forceCompleteStep(build, player);
              sendMessage(player, t(Keys.DEBUG_SKIPPED));
              break;
            }
            case ScriptEvents.RESET:
              reset(player);
              break;
            case ScriptEvents.STATUS: {
              const build = nearestBuild(player);
              if (!build) {
                sendMessage(player, t(Keys.DEBUG_NO_BUILD));
                return;
              }
              const p = build.progress();
              sendMessage(player, t(Keys.DEBUG_STATUS, `step ${p.step} (${p.done}/${p.total}) ${build.toJSON()}`));
              break;
            }
            default:
              break;
          }
        });
      },
      { namespaces: ["scoutcamp"] },
    );
  }
}

export const debug = new Debug();
