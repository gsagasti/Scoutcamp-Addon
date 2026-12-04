// Cross-checks the packs: JSON validity, referenced geometries/textures/particles/items exist, lang keys complete.
// Usage: npm run check   (exit code 1 when something is missing)
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, extname } from "node:path";

const root: string = join(new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"), "..");
const BP = join(root, "Scoutcamp_BP");
const RP = join(root, "Scoutcamp_RP");
// Parsed JSON documents are of free shape: each check reads only the fields it names, so they are typed loosely.
type Doc = any;

const problems: string[] = [];
const warn = (m: string): number => problems.push(m);

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

function readJson(p: string): Doc | undefined {
  try {
    return JSON.parse(readFileSync(p, "utf8").replace(/^﻿/, ""));
  } catch (e) {
    warn(`invalid JSON: ${relative(root, p)}: ${e instanceof Error ? e.message : String(e)}`);
    return undefined;
  }
}

const jsonFiles = [...walk(BP), ...walk(RP)].filter((p) => extname(p) === ".json");
const json = new Map<string, Doc | undefined>(jsonFiles.map((p) => [p, readJson(p)]));

// ---- geometries defined in the RP (id -> bone names)
const geometries = new Set<string>();
const geometryBones = new Map<string, Set<string>>();
for (const [p, doc] of json) {
  if (!doc || !p.includes("models")) continue;
  for (const g of doc["minecraft:geometry"] ?? []) {
    if (!g?.description?.identifier) continue;
    geometries.add(g.description.identifier);
    geometryBones.set(g.description.identifier, new Set((g.bones ?? []).map((b: Doc) => b.name)));
  }
}

// ---- textures
const terrain = json.get(join(RP, "textures", "terrain_texture.json"))?.texture_data ?? {};
const items = json.get(join(RP, "textures", "item_texture.json"))?.texture_data ?? {};
for (const [name, def] of [...Object.entries<Doc>(terrain), ...Object.entries<Doc>(items)]) {
  const tex = typeof def.textures === "string" ? def.textures : def.textures?.[0];
  if (!tex || !existsSync(join(RP, tex + ".png"))) warn(`texture ${name} -> ${tex}.png missing`);
}

// ---- blocks
const blockIds = new Set<string>();
for (const p of walk(join(BP, "blocks"))) {
  const b = json.get(p)?.["minecraft:block"];
  if (!b) continue;
  blockIds.add(b.description.identifier);
  const geo = b.components?.["minecraft:geometry"];
  const geoId = typeof geo === "string" ? geo : geo?.identifier;
  if (geoId && !geometries.has(geoId)) warn(`${b.description.identifier}: geometry ${geoId} not found`);
  const visibility = typeof geo === "object" ? geo?.bone_visibility ?? {} : {};
  const bones = geometryBones.get(geoId) ?? new Set();
  for (const bone of Object.keys(visibility)) if (!bones.has(bone)) warn(`${b.description.identifier}: bone_visibility names bone ${bone} that geometry ${geoId} lacks`);
  for (const bone of bones) if (Object.keys(visibility).length && !(bone in visibility)) warn(`${b.description.identifier}: geometry bone ${bone} has no bone_visibility entry (always visible)`);
  const states = b.description?.states ?? {};
  const molang = JSON.stringify([b.components, b.permutations]);
  for (const m of molang.matchAll(/block_state\('([^']+)'\)/g)) {
    const state = m[1] ?? "";
    if (!(state in states)) warn(`${b.description.identifier}: Molang references unknown state ${state}`);
  }
  const mats = b.components?.["minecraft:material_instances"] ?? {};
  for (const [k, m] of Object.entries<Doc>(mats)) if (m.texture && !terrain[m.texture]) warn(`${b.description.identifier}: material ${k} texture ${m.texture} not in terrain_texture.json`);
  const loot = b.components?.["minecraft:loot"];
  if (loot && !existsSync(join(BP, loot))) warn(`${b.description.identifier}: loot table ${loot} missing`);
}

// ---- items
const itemIds = new Set<string>(["minecraft:ladder"]);
for (const p of walk(join(BP, "items"))) {
  const it = json.get(p)?.["minecraft:item"];
  if (!it) continue;
  itemIds.add(it.description.identifier);
  const icon = it.components?.["minecraft:icon"];
  const iconName = typeof icon === "string" ? icon : icon?.textures?.default;
  if (!iconName || !items[iconName]) warn(`${it.description.identifier}: icon ${iconName} not in item_texture.json`);
}

// ---- render controllers defined in the RP (id -> part_visibility bone names)
const renderControllers = new Map<string, Set<string>>();
for (const p of walk(join(RP, "render_controllers"))) {
  for (const [id, rc] of Object.entries<Doc>(json.get(p)?.render_controllers ?? {})) renderControllers.set(id, new Set((rc.part_visibility ?? []).flatMap((v: Doc) => Object.keys(v))));
}

// ---- animations defined in the RP (id -> bone names)
const animationBones = new Map<string, Set<string>>();
for (const p of walk(join(RP, "animations"))) {
  for (const [id, a] of Object.entries<Doc>(json.get(p)?.animations ?? {})) animationBones.set(id, new Set(Object.keys(a.bones ?? {})));
}

// ---- entities: BP <-> RP client entity, geometry, texture
const bpEntities = new Set<string>();
for (const p of walk(join(BP, "entities"))) {
  const e = json.get(p)?.["minecraft:entity"];
  if (e) bpEntities.add(e.description.identifier);
}
const rpEntities = new Set<string>();
for (const p of walk(join(RP, "entity"))) {
  const e = json.get(p)?.["minecraft:client_entity"]?.description;
  if (!e) continue;
  rpEntities.add(e.identifier);
  for (const g of Object.values<Doc>(e.geometry ?? {})) if (!geometries.has(g)) warn(`${e.identifier}: geometry ${g} not found`);
  for (const t of Object.values<Doc>(e.textures ?? {})) if (!existsSync(join(RP, t + ".png"))) warn(`${e.identifier}: texture ${t}.png missing`);
  for (const rc of e.render_controllers ?? []) if (!renderControllers.has(rc) && !rc.startsWith("controller.render.default")) warn(`${e.identifier}: render controller ${rc} not found`);
}
for (const id of bpEntities) if (!rpEntities.has(id)) warn(`entity ${id} has no client entity`);

// ---- attachables: item exists, geometry, textures, render controllers (+ their part_visibility bones), animations (+ their bones)
let attachableCount = 0;
for (const p of walk(join(RP, "attachables"))) {
  const a = json.get(p)?.["minecraft:attachable"]?.description;
  if (!a) continue;
  attachableCount++;
  if (!itemIds.has(a.identifier)) warn(`attachable ${a.identifier}: no BP item with that id`);
  const bones = new Set<string>();
  for (const g of Object.values<Doc>(a.geometry ?? {})) {
    if (!geometries.has(g)) warn(`attachable ${a.identifier}: geometry ${g} not found`);
    for (const b of geometryBones.get(g) ?? []) bones.add(b);
  }
  for (const [k, t] of Object.entries<Doc>(a.textures ?? {})) if (k !== "enchanted" && !existsSync(join(RP, t + ".png"))) warn(`attachable ${a.identifier}: texture ${t}.png missing`);
  for (const rc of a.render_controllers ?? []) {
    if (!renderControllers.has(rc)) warn(`attachable ${a.identifier}: render controller ${rc} not found`);
    for (const b of renderControllers.get(rc) ?? []) if (!bones.has(b)) warn(`attachable ${a.identifier}: ${rc} part_visibility names bone ${b} that its geometry lacks`);
  }
  for (const [name, id] of Object.entries<Doc>(a.animations ?? {})) {
    if (!animationBones.has(id)) warn(`attachable ${a.identifier}: animation ${id} (${name}) not defined in RP animations`);
    for (const b of animationBones.get(id) ?? []) if (!bones.has(b)) warn(`attachable ${a.identifier}: animation ${id} animates bone ${b} that its geometry lacks`);
  }
  for (const entry of a.scripts?.animate ?? []) for (const name of typeof entry === "string" ? [entry] : Object.keys(entry)) if (!(name in (a.animations ?? {}))) warn(`attachable ${a.identifier}: scripts.animate names unknown animation ${name}`);
}

// ---- recipes
for (const p of walk(join(BP, "recipes"))) {
  const doc = json.get(p);
  const r = doc?.["minecraft:recipe_shaped"] ?? doc?.["minecraft:recipe_shapeless"];
  if (!r) continue;
  const result = Array.isArray(r.result) ? r.result : [r.result];
  for (const res of result) if (res.item.startsWith("scoutcamp:") && !itemIds.has(res.item) && !blockIds.has(res.item)) warn(`${relative(root, p)}: result ${res.item} unknown`);
  const ingredients = r.ingredients ?? Object.values<Doc>(r.key ?? {});
  for (const ing of ingredients) if (ing.item?.startsWith("scoutcamp:") && !itemIds.has(ing.item)) warn(`${relative(root, p)}: ingredient ${ing.item} unknown`);
}

// ---- particles referenced by the scripts
const particleIds = new Set<string>();
for (const p of walk(join(RP, "particles"))) {
  const d = json.get(p)?.particle_effect?.description;
  if (!d) continue;
  particleIds.add(d.identifier);
  const tex = d.basic_render_parameters?.texture;
  if (tex && !tex.startsWith("textures/particle/particles") && !existsSync(join(RP, tex + ".png"))) warn(`particle ${d.identifier}: texture ${tex}.png missing`);
}

// ---- identifiers used in src/ids.ts
const ids = readFileSync(join(root, "src", "ids.ts"), "utf8");
for (const m of ids.matchAll(/"(scoutcamp:[a-z_]+)"/g)) {
  const id = m[1] ?? "";
  const known = blockIds.has(id) || itemIds.has(id) || bpEntities.has(id) || particleIds.has(id);
  const isState = /^scoutcamp:(part|joint|beam|lashed|joist|planks|nailed|facing|builds|build:|next_id|got_plan|carry_slot|book|kit|plan|skip|reset|status)$/.test(id);
  if (!known && !isState) warn(`src/ids.ts references ${id} but no block/item/entity/particle defines it`);
}

// ---- lang keys
const langDir = join(RP, "texts");
const languages = json.get(join(langDir, "languages.json")) ?? [];
const langKeys = new Map<string, Set<string>>();
for (const lang of languages) {
  const file = join(langDir, lang + ".lang");
  if (!existsSync(file)) {
    warn(`lang file ${lang}.lang missing`);
    continue;
  }
  const keys = new Set<string>();
  for (const line of readFileSync(file, "utf8").replace(/^﻿/, "").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq > 0) keys.add(t.slice(0, eq).trim());
  }
  langKeys.set(lang, keys);
}
const textTs = readFileSync(join(root, "src", "helpers", "text.ts"), "utf8");
const needed = new Set<string>([...textTs.matchAll(/"(scoutcamp\.[a-z_.]+)"/g)].map((m) => m[1] ?? ""));
for (let s = 1; s <= 10; s++) needed.add(`scoutcamp.small_tent.step.${s}`), needed.add(`scoutcamp.small_tent.bar.step${s}`);
for (const r of ["unreadable", "uneven", "undiggable", "blocked", "overlap", "height", "quota", "no_target"]) needed.add(`scoutcamp.reason.${r}`);
for (const k of ["stake", "hole", "post", "beam", "lash", "joist", "ladder", "board", "nail", "tent"]) needed.add(`scoutcamp.piece.${k}`);
for (const i of ["long_log", "joist", "board", "rope", "nail", "hammer", "rolled_tent", "ladder", "tent_plan"]) needed.add(`scoutcamp.recipe.${i}`);
for (const id of itemIds) if (id.startsWith("scoutcamp:")) needed.add(`item.${id}`);
for (const id of blockIds) needed.add(`tile.${id}.name`);
for (const id of bpEntities) needed.add(`entity.${id}.name`);
for (const [lang, keys] of langKeys) for (const k of needed) if (!keys.has(k)) warn(`${lang}.lang: missing key ${k}`);
if (langKeys.size >= 2) {
  const [first, ...rest] = [...langKeys.entries()] as [[string, Set<string>], ...[string, Set<string>][]];
  for (const [lang, keys] of rest) {
    for (const k of first[1]) if (!keys.has(k)) warn(`${lang}.lang lacks ${k} present in ${first[0]}.lang`);
    for (const k of keys) if (!first[1].has(k)) warn(`${first[0]}.lang lacks ${k} present in ${lang}.lang`);
  }
}

// ---- manifests
const bpMan = json.get(join(BP, "manifest.json"));
const rpMan = json.get(join(RP, "manifest.json"));
if (bpMan && rpMan) {
  const dep = (bpMan.dependencies ?? []).find((d: Doc) => d.uuid);
  if (!dep || dep.uuid !== rpMan.header.uuid) warn("BP manifest does not depend on the RP header uuid");
  const script = (bpMan.modules ?? []).find((m: Doc) => m.type === "script");
  if (script && !existsSync(join(BP, script.entry))) warn(`script entry ${script.entry} missing (run npm run build)`);
  const srv = (bpMan.dependencies ?? []).find((d: Doc) => d.module_name === "@minecraft/server");
  if (!srv || /beta|rc|preview/.test(srv.version)) warn("@minecraft/server dependency is missing or not stable");
}

if (problems.length) {
  console.log(`${problems.length} problem(s):`);
  for (const p of problems) console.log(" - " + p);
  process.exit(1);
}
console.log(`packs OK: ${jsonFiles.length} JSON files, ${geometries.size} geometries, ${itemIds.size - 1} items, ${blockIds.size} blocks, ${bpEntities.size} entities, ${attachableCount} attachables, ${particleIds.size} particles, ${langKeys.size} languages`);
