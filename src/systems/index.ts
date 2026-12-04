import { book } from "@/systems/book";
import { breaking } from "@/systems/breaking";
import { builder } from "@/systems/builder";
import { campZone } from "@/systems/camp_zone";
import { carry } from "@/systems/carry";
import { debug } from "@/systems/debug";
import { hud } from "@/systems/hud";
import { preview } from "@/systems/preview";
import { takedown } from "@/systems/takedown";

export { book, breaking, builder, campZone, carry, debug, hud, preview, takedown };

export const systems = { carry, builder, preview, hud, breaking, takedown, campZone, book, debug };
