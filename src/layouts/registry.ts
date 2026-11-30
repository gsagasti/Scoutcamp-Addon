// Every construction the addon knows, in the order they are unlocked. A saved build names its layout; a plan
// item starts the layout that declares it.
import { BigTentLayout } from "./big_tent.js";
import type { Layout } from "./layout.js";
import { SmallTentLayout } from "./small_tent.js";

export class Layouts {
  public static readonly first: Layout = new SmallTentLayout();
  public static readonly all: readonly Layout[] = [Layouts.first, new BigTentLayout()];

  public static byId(id: string): Layout | undefined {
    return Layouts.all.find((l) => l.id === id);
  }

  public static byPlan(itemId: string): Layout | undefined {
    return Layouts.all.find((l) => l.planItem === itemId);
  }

  // The construction unlocked by finishing this one
  public static after(layout: Layout): Layout | undefined {
    return Layouts.all[Layouts.all.indexOf(layout) + 1];
  }
}
