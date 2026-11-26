// Entry point. Nothing touches the world at module level: everything starts once the world has loaded.
import { ItemStack, system, world } from "@minecraft/server";
import { breaking } from "./breaking.js";
import { builder } from "./build.js";
import { carry } from "./carry.js";
import { debug } from "./debug.js";
import { hud } from "./hud.js";
import { Items, Props } from "./ids.js";
import { preview } from "./preview.js";
import { getValidPlayer, guarded, safeGetInventory } from "./safe.js";
import { store } from "./store.js";
import { tent } from "./tent.js";
import { Keys, sendMessage, t } from "./text.js";

let started = false;

function startAll(): void {
  if (started) return;
  started = true;
  guarded("store.load", () => store.load());
  guarded("carry.start", () => carry.start());
  guarded("builder.start", () => builder.start());
  guarded("preview.start", () => preview.start());
  guarded("hud.start", () => hud.start());
  guarded("breaking.start", () => breaking.start());
  guarded("tent.start", () => tent.start());
  guarded("debug.start", () => debug.start());
  console.log("[scoutcamp] started");
}

world.afterEvents.worldLoad.subscribe(() => startAll());

// First visit: one plan and the welcome message (spec section 12)
world.afterEvents.playerSpawn.subscribe((ev) => {
  if (!ev.initialSpawn) return;
  const id = ev.player.id;
  system.runTimeout(() => {
    guarded("welcome", () => {
      const player = getValidPlayer(id);
      if (!player) return;
      if (player.getDynamicProperty(Props.PLAYER_GOT_PLAN) === true) return;
      const inv = safeGetInventory(player);
      if (!inv) return;
      const rest = inv.addItem(new ItemStack(Items.PLAN, 1));
      if (rest) player.dimension.spawnItem(rest, player.location);
      player.setDynamicProperty(Props.PLAYER_GOT_PLAN, true);
      sendMessage(player, t(Keys.MSG_WELCOME));
    });
  }, 40);
});
