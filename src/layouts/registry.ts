import { BigTentLayout } from "@/layouts/big_tent";
import type { Layout } from "@/layouts/layout";
import { SmallTentLayout } from "@/layouts/small_tent";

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
