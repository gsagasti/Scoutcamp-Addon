// All user-facing text goes through lang keys (RP texts/*.lang). Text only builds and sends RawMessages.
import type { Player, RawMessage } from "@minecraft/server";
import { Items } from "../ids.js";

export type Arg = string | number | RawMessage;

export const Keys = {
  // Action bar. Step texts belong to a construction: scoutcamp.<layout>.bar.step<N> (%s = count on counted steps)
  BAR_PREVIEW_OK: "scoutcamp.bar.preview_ok",
  BAR_PREVIEW_BAD: "scoutcamp.bar.preview_bad", // %s reason
  BAR_STEP: (layoutId: string, step: number): string => `scoutcamp.${layoutId}.bar.step${step}`,
  BAR_DONE: (layoutId: string): string => `scoutcamp.${layoutId}.bar.done`,

  // Step names: scoutcamp.<layout>.step.<N>
  STEP_NAME: (layoutId: string, step: number): string => `scoutcamp.${layoutId}.step.${step}`,

  // Titles
  TITLE_STEP_DONE: "scoutcamp.title.step_done", // %s step name
  TITLE_NEXT: "scoutcamp.title.next", // %s next step name
  TITLE_FINISHED: (layoutId: string): string => `scoutcamp.${layoutId}.title.finished`,
  TITLE_FINISHED_SUB: (layoutId: string): string => `scoutcamp.${layoutId}.title.finished_sub`,

  // Construction names (Golden Book, unlock message)
  LAYOUT_NAME: (layoutId: string): string => `scoutcamp.${layoutId}.name`,

  // Chat messages
  MSG_WELCOME: "scoutcamp.msg.welcome",
  MSG_STAKED: "scoutcamp.msg.staked",
  MSG_NO_BUILD_NEAR: "scoutcamp.msg.no_build_near",
  MSG_WRONG_STEP: "scoutcamp.msg.wrong_step", // %s current step name
  MSG_MISSING: "scoutcamp.msg.missing", // %1$s material, %2$s recipe
  MSG_TOO_FAR: "scoutcamp.msg.too_far",
  MSG_HAND_BUSY: "scoutcamp.msg.hand_busy",
  MSG_ALREADY_CARRYING: "scoutcamp.msg.already_carrying",
  MSG_NEED_NAILS: "scoutcamp.msg.need_nails",
  MSG_REMOVE_FIRST: "scoutcamp.msg.remove_first", // %s piece name
  MSG_BLOCKED: "scoutcamp.msg.blocked",
  MSG_HAS_BUILD: "scoutcamp.msg.has_build",
  MSG_PROGRESS: "scoutcamp.msg.progress", // %1$s step name, %2$s "x/y"
  MSG_STATUS: "scoutcamp.msg.status", // %1$s "step/steps", %2$s step name, %3$s "x/y"
  MSG_STATUS_NEED: "scoutcamp.msg.status_need", // %1$s material, %2$s recipe
  MSG_PLAN_RETURNED: "scoutcamp.msg.plan_returned",
  MSG_LOG_TAKEN: "scoutcamp.msg.log_taken",
  MSG_LOG_DROPPED: "scoutcamp.msg.log_dropped",
  MSG_TENT_REMOVED: "scoutcamp.msg.tent_removed",
  MSG_PIECE_REMOVED: "scoutcamp.msg.piece_removed", // %s piece name
  MSG_CANNOT_PLACE_HERE: "scoutcamp.msg.cannot_place_here",
  MSG_PIECE_LOST: "scoutcamp.msg.piece_lost", // %s piece name
  MSG_UNLOCKED: "scoutcamp.msg.unlocked", // %s construction name

  // Golden Book (forms)
  BOOK_TITLE: "scoutcamp.book.title",
  BOOK_INTRO: "scoutcamp.book.intro",
  BOOK_PROGRESS: "scoutcamp.book.progress", // %1$s construction name, %2$s times finished
  BOOK_LOCKED: "scoutcamp.book.locked", // %1$s construction name, %2$s the one to finish first
  BOOK_CURRENT: "scoutcamp.book.current", // %1$s construction name, %2$s "step/steps", %3$s step name
  BOOK_HOW_TO: "scoutcamp.book.how_to", // %s construction name (button)
  BOOK_STEP: "scoutcamp.book.step", // %1$s number, %2$s step name, %3$s item name
  BOOK_STEP_WORLD: "scoutcamp.book.step_world", // %1$s number, %2$s step name (no item)
  BOOK_MATERIALS: "scoutcamp.book.materials", // header
  BOOK_MATERIAL: "scoutcamp.book.material", // %1$s amount, %2$s item name, %3$s recipe
  BOOK_BACK: "scoutcamp.book.back",
  BOOK_CLOSE: "scoutcamp.book.close",

  // Preview reasons (%s of BAR_PREVIEW_BAD)
  REASON: (reason: string): string => `scoutcamp.reason.${reason}`,

  // Piece names for MSG_REMOVE_FIRST / MSG_PIECE_REMOVED
  PIECE: (kind: string): string => `scoutcamp.piece.${kind}`,

  // Recipes, for MSG_MISSING (%2$s)
  RECIPE: (itemShort: string): string => `scoutcamp.recipe.${itemShort}`,

  // Debug command feedback
  DEBUG_KIT: "scoutcamp.debug.kit",
  DEBUG_PLAN: "scoutcamp.debug.plan",
  DEBUG_NO_BUILD: "scoutcamp.debug.no_build",
  DEBUG_SKIPPED: "scoutcamp.debug.skipped",
  DEBUG_RESET: "scoutcamp.debug.reset",
  DEBUG_STATUS: "scoutcamp.debug.status", // %s json
  DEBUG_NO_PERMISSION: "scoutcamp.debug.no_permission",
  DEBUG_NO_PLAYER: "scoutcamp.debug.no_player",
} as const;

export class Text {
  // { translate: key, with: { rawtext: [...] } } — params are %s / %1$s %2$s in the lang file
  public static t(key: string, ...args: Arg[]): RawMessage {
    if (args.length === 0) return { translate: key };
    return { translate: key, with: { rawtext: args.map(Text.raw) } };
  }

  private static raw(a: Arg): RawMessage {
    return typeof a === "object" ? a : { text: String(a) };
  }

  // Localized item name (vanilla key format for addon items: item.<id>)
  public static itemName(itemId: string): RawMessage {
    if (itemId === Items.LADDER) return { translate: "tile.ladder.name" };
    return { translate: `item.${itemId}` };
  }

  // Several messages one under the other
  public static lines(...parts: RawMessage[]): RawMessage {
    return { rawtext: parts.flatMap((p, i) => (i === 0 ? [p] : [{ text: "\n" }, p])) };
  }

  public static recipeOf(itemId: string): RawMessage {
    const short = itemId.includes(":") ? itemId.slice(itemId.indexOf(":") + 1) : itemId;
    return Text.t(Keys.RECIPE(short));
  }

  // "x/y"
  public static counter(done: number, total: number): string {
    return `${done}/${total}`;
  }

  public static send(player: Player, msg: RawMessage): void {
    try {
      player.sendMessage(msg);
    } catch {
      // player gone
    }
  }

  public static actionBar(player: Player, msg: RawMessage): void {
    try {
      player.onScreenDisplay.setActionBar(msg);
    } catch {
      // player gone
    }
  }

  public static title(player: Player, title: RawMessage, subtitle?: RawMessage): void {
    try {
      player.onScreenDisplay.setTitle(title, {
        fadeInDuration: 5,
        stayDuration: 40,
        fadeOutDuration: 10,
        ...(subtitle ? { subtitle } : {}),
      });
    } catch {
      // player gone
    }
  }
}
