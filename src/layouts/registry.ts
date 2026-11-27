// Every construction the addon knows, by id. A saved build names its layout; the plan item starts the default one.
import type { Layout } from "./layout.js";
import { SmallTentLayout } from "./small_tent.js";

export class Layouts {
  private static readonly all: readonly Layout[] = [new SmallTentLayout()];

  public static get default(): Layout {
    const first = Layouts.all[0];
    if (!first) throw new Error("no layouts registered");
    return first;
  }

  public static byId(id: string): Layout | undefined {
    return Layouts.all.find((l) => l.id === id);
  }
}
