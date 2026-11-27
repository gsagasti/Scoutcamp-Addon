// Entry point. Nothing touches the world at module level: everything starts once the world has loaded.
import { ItemStack, system, world } from "@minecraft/server";
import { Safe } from "./helpers/safe.js";
import { Keys, Text } from "./helpers/text.js";
import { Items, Props } from "./ids.js";
import { store } from "./store.js";
import { breaking } from "./systems/breaking.js";
import { builder } from "./systems/builder.js";
import { carry } from "./systems/carry.js";
import { debug } from "./systems/debug.js";
import { hud } from "./systems/hud.js";
import { preview } from "./systems/preview.js";
import { takedown } from "./systems/takedown.js";

export class ScoutcampAddon {
  private started = false;

  // Wires every system to the world once it is loaded, and hands the plan to first-time players
  public start(): void {
    world.afterEvents.worldLoad.subscribe(() => this.startSystems());
    world.afterEvents.playerSpawn.subscribe((ev) => {
      if (ev.initialSpawn) this.welcome(ev.player.id);
    });
  }

  private startSystems(): void {
    if (this.started) return;
    this.started = true;
    Safe.guarded("store.load", () => store.load());
    for (const [name, sys] of Object.entries({ carry, builder, preview, hud, breaking, takedown, debug })) {
      Safe.guarded(`${name}.start`, () => sys.start());
    }
    console.log("[scoutcamp] started");
  }

  // First visit: one plan and the welcome message (spec section 12)
  private welcome(playerId: string): void {
    system.runTimeout(() => {
      Safe.guarded("welcome", () => {
        const player = Safe.player(playerId);
        if (!player || player.getDynamicProperty(Props.PLAYER_GOT_PLAN) === true) return;
        const inv = Safe.inventory(player);
        if (!inv) return;
        const rest = inv.addItem(new ItemStack(Items.PLAN, 1));
        if (rest) player.dimension.spawnItem(rest, player.location);
        player.setDynamicProperty(Props.PLAYER_GOT_PLAN, true);
        Text.send(player, Text.t(Keys.MSG_WELCOME));
      });
    }, 40);
  }
}

new ScoutcampAddon().start();
