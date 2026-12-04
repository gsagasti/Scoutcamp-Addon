import { ItemStack, system, world } from "@minecraft/server";
import { Safe } from "@/helpers/safe";
import { Keys, Text } from "@/helpers/text";
import { Items, Props } from "@/ids";
import { Layouts } from "@/layouts/registry";
import { store } from "@/store";
import { systems } from "@/systems";

export class ScoutcampAddon {
  private started = false;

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
    for (const [name, sys] of Object.entries(systems)) Safe.guarded(`${name}.start`, () => sys.start());
    console.log("[scoutcamp] started");
  }

  // first time: player recieves the golden book and first tent 
  private welcome(playerId: string): void {
    system.runTimeout(() => {
      Safe.guarded("welcome", () => {
        const player = Safe.player(playerId);
        if (!player || player.getDynamicProperty(Props.PLAYER_GOT_PLAN) === true) return;
        
        const inv = Safe.inventory(player);
        if (!inv) return;
        
        for (const id of [Items.GOLDEN_BOOK, Layouts.first.planItem]) {
          const rest = inv.addItem(new ItemStack(id, 1));
          if (rest) player.dimension.spawnItem(rest, player.location);
        }
        player.setDynamicProperty(Props.PLAYER_GOT_PLAN, true);
        Text.send(player, Text.t(Keys.MSG_WELCOME));
      });
    }, 40);
  }
}

new ScoutcampAddon().start();
