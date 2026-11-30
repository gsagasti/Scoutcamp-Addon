// The Golden Book: a form with the player's record (constructions finished, plans earned, the build in
// progress) and one chapter per construction with its steps and materials. Opened by using the book item.
import { world, type Player, type RawMessage } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { Safe } from "../helpers/safe.js";
import { Keys, Text } from "../helpers/text.js";
import type { Layout } from "../layouts/layout.js";
import { Layouts } from "../layouts/registry.js";
import { progress } from "../progress.js";
import { store } from "../store.js";

export class Book {
  // The Builder hands over the use of the book item; here only the owners who missed their entry are caught up
  public start(): void {
    world.afterEvents.playerSpawn.subscribe((ev) => ev.initialSpawn && Safe.guarded("book.catchUp", () => progress.catchUp(ev.player)));
  }

  public open(player: Player): void {
    const book = progress.of(player.id);
    const lines: RawMessage[] = [Text.t(Keys.BOOK_INTRO)];
    for (const layout of Layouts.all) {
      const unlockedBy = Layouts.all[Layouts.all.indexOf(layout) - 1];
      lines.push(
        book.unlocked.includes(layout.id) || !unlockedBy
          ? Text.t(Keys.BOOK_PROGRESS, Text.t(Keys.LAYOUT_NAME(layout.id)), String(book.finished[layout.id] ?? 0))
          : Text.t(Keys.BOOK_LOCKED, Text.t(Keys.LAYOUT_NAME(layout.id)), Text.t(Keys.LAYOUT_NAME(unlockedBy.id))),
      );
    }
    const current = store.unfinishedOf(player.id);
    if (current) {
      const p = current.progress();
      lines.push(
        Text.t(Keys.BOOK_CURRENT, Text.t(Keys.LAYOUT_NAME(current.layout.id)), `${p.step}/${current.layout.stepCount}`, Text.t(Keys.STEP_NAME(current.layout.id, p.step))),
      );
    }
    const form = new ActionFormData().title(Text.t(Keys.BOOK_TITLE)).body(Text.lines(...lines));
    for (const layout of Layouts.all) form.button(Text.t(Keys.BOOK_HOW_TO, Text.t(Keys.LAYOUT_NAME(layout.id))));
    form.button(Text.t(Keys.BOOK_CLOSE));
    const playerId = player.id;
    form
      .show(player)
      .then((r) => {
        const layout = r.selection === undefined ? undefined : Layouts.all[r.selection];
        const p = Safe.player(playerId);
        if (layout && p) this.chapter(p, layout);
      })
      .catch((e: unknown) => console.warn(`[scoutcamp] book: ${String(e)}`));
  }

  // One construction: its steps in order, then the full bill of materials with recipes
  private chapter(player: Player, layout: Layout): void {
    const lines: RawMessage[] = [];
    for (let step = 1; step <= layout.stepCount; step++) {
      const item = layout.stepItem(step);
      const name = Text.t(Keys.STEP_NAME(layout.id, step));
      lines.push(item ? Text.t(Keys.BOOK_STEP, String(step), name, Text.itemName(item)) : Text.t(Keys.BOOK_STEP_WORLD, String(step), name));
    }
    lines.push({ text: "" }, Text.t(Keys.BOOK_MATERIALS));
    for (const [item, amount] of layout.materials()) lines.push(Text.t(Keys.BOOK_MATERIAL, String(amount), Text.itemName(item), Text.recipeOf(item)));
    const playerId = player.id;
    new ActionFormData()
      .title(Text.t(Keys.LAYOUT_NAME(layout.id)))
      .body(Text.lines(...lines))
      .button(Text.t(Keys.BOOK_BACK))
      .show(player)
      .then((r) => {
        const p = Safe.player(playerId);
        if (r.selection === 0 && p) this.open(p);
      })
      .catch((e: unknown) => console.warn(`[scoutcamp] book chapter: ${String(e)}`));
  }
}

export const book = new Book();
