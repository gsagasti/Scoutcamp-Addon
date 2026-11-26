// Entry point. Nothing touches the world at module level: everything starts once the world has loaded.
import { ItemStack, system, world } from "@minecraft/server";
import { breaking } from "./breaking.js";
import { builder } from "./builder.js";
import { carry } from "./carry.js";
import { debug } from "./debug.js";
import { hud } from "./hud.js";
import { Items, Props } from "./ids.js";
import { preview } from "./preview.js";
import { getValidPlayer, guarded, safeGetInventory } from "./safe.js";
import { store } from "./store.js";
import { tent } from "./tent.js";
import { Keys, sendMessage, t } from "./text.js";

export class ScoutcampAddon {
  private started = false;

  // Wires every module to the world once it is loaded, and hands the plan to first-time players
  start(): void {
    world.afterEvents.worldLoad.subscribe(() => this.startModules());
    world.afterEvents.playerSpawn.subscribe((ev) => {
      if (ev.initialSpawn) this.welcome(ev.player.id);
    });
  }

  private startModules(): void {
    if (this.started) return;
    this.started = true;
    guarded("store.load", () => store.load());
    for (const [name, module] of Object.entries({ carry, builder, preview, hud, breaking, tent, debug })) {
      guarded(`${name}.start`, () => module.start());
    }
    console.log("[scoutcamp] started");
  }

  // First visit: one plan and the welcome message (spec section 12)
  private welcome(playerId: string): void {
    system.runTimeout(() => {
      guarded("welcome", () => {
        const player = getValidPlayer(playerId);
        if (!player || player.getDynamicProperty(Props.PLAYER_GOT_PLAN) === true) return;
        const inv = safeGetInventory(player);
        if (!inv) return;
        const rest = inv.addItem(new ItemStack(Items.PLAN, 1));
        if (rest) player.dimension.spawnItem(rest, player.location);
        player.setDynamicProperty(Props.PLAYER_GOT_PLAN, true);
        sendMessage(player, t(Keys.MSG_WELCOME));
      });
    }, 40);
  }
}

new ScoutcampAddon().start();
