// Every construction the addon knows. A saved build names its layout; the plan item starts the default one.
import type { Layout } from "./layout.js";
import { SmallTentLayout } from "./small_tent.js";

export class Layouts {
  public static readonly default: Layout = new SmallTentLayout();
  private static readonly all: readonly Layout[] = [Layouts.default];

  public static byId(id: string): Layout | undefined {
    return Layouts.all.find((l) => l.id === id);
  }
}
