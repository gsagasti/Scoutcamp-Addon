# Scoutcamp – technical design (prototype)

Source of truth for identifiers, block states, model conventions and text keys.
Everything here is shared by the scripts (`src/`), the packs (`Scoutcamp_BP`, `Scoutcamp_RP`)
and the texture generator (`tools/`). The functional spec is `scoutcamp.pdf`.

Target: Minecraft Bedrock 1.26.60+ (installed: 1.26.65), `@minecraft/server` 2.11.0 (stable).
Manifests: `min_engine_version [1,26,60]`, block/item/entity JSON `format_version "1.26.50"`.
Namespace: `scoutcamp:`. No experiments. No vanilla file is modified.

## Local axes

Fixed when the plan is staked, from the player's cardinal facing:
- `v` = forward, `u` = right, `y` = 0 is the first air block above ground (-1 = ground).
- Stake at local (u=1, v=-1, y=0). `origin` stored in the build = world position of the stake.
- World cell of (u,v,y) = origin + (u-1)*right + (v+1)*forward + (0,y,0).
- Facing vectors (world x,z): north fwd(0,-1) right(1,0); east fwd(1,0) right(0,1);
  south fwd(0,1) right(-1,0); west fwd(-1,0) right(0,-1).
- Footprint 4x4: u 0..3, v 0..3. Ladder cells (u=-1, v=0, y=0..2). Validation volume u -1..3, v -1..3, y -1..5.

## Pieces (ids used in `placed[]`)

| step | ids | cells | world block / entity |
|---|---|---|---|
| 1 | `stake` | (1,-1,0) | `scoutcamp:plan_stake` |
| 2 | `hole_0..3` | corners (0,0) (3,0) (0,3) (3,3) at y=-1 | air (player digs) – counted from the world |
| 3 | `post_0..3` | corner column y=-1,0,1 (`scoutcamp:post`) + y=2 (`scoutcamp:deck` post=true) | |
| 4 | `beam_v0`, `beam_v3` | (0..3, v, 2) | deck beam=true |
| 5 | `lash_0..3` | corner (cu,cv,2) | deck lashed=true |
| 6 | `joist_u0` (center), `joist_u1` (offset), `joist_u3` (center) | (u, 0..3, 2) | deck joist=center/offset |
| 7 | `ladder_0..2` | (-1,0,y) | vanilla `minecraft:ladder` – counted from the world |
| 8 | `board_v{0..3}_a`, `board_v{0..3}_b` | (0..3, v, 2) | deck planks bit a=1, b=2 |
| 9 | `nail_v{0..3}_a`, `nail_v{0..3}_b` | same as its board | deck nailed bit a=1, b=2 |
| 10 | `tent` | – | entity `scoutcamp:tent` |

Corner index i: 0=(u0,v0) 1=(u3,v0) 2=(u0,v3) 3=(u3,v3).

## Blocks

### `scoutcamp:plan_stake`
No states. Thin vertical stick (4x4 px, 12 high) with a red ribbon. Collision & selection box 4x12x4 centered.
Geometry `geometry.scoutcamp.plan_stake`, texture atlas `scoutcamp_stake` (textures/blocks/stake.png, 32x32).

### `scoutcamp:post`
State `scoutcamp:part`: `"buried"` | `"middle"` (visual only; buried shows a dirt-ish top).
Model: vertical 8x8 px prism, full 16 high, centered. Collision box FULL block (so vanilla ladders can attach).
Selection box = model (8x16x8). Geometry `geometry.scoutcamp.post`, atlas `scoutcamp_post` (textures/blocks/post.png 32x32: bark + end grain).

### `scoutcamp:deck` (everything at y=2)
States:
- `scoutcamp:post` bool – post tip
- `scoutcamp:beam` bool – beam (runs along u = model +x)
- `scoutcamp:lashed` bool – rope ring around the post/beam cross
- `scoutcamp:joist` `"none"` | `"center"` | `"offset"` – runs along v (model z). offset = shifted +8px toward +u (+x)
- `scoutcamp:planks` int 0..3 – bitmask: 1 = board A (low-v half = model z 0..8), 2 = board B (high-v half = model z -8..0)
- `scoutcamp:nailed` int 0..3 – same bitmask, nails on top of that board
- `scoutcamp:facing` `"north"|"east"|"south"|"west"` – orientation of the build

Single geometry `geometry.scoutcamp.deck` (model built for facing north: u=+x, v=-z). Bones, shown with `bone_visibility`:
- `post_tip` x -4..4, z -4..4, y 0..6
- `beam` x -8..8, z -3..3, y 0..6
- `rope` ring around x/z -5..5, y 1..5, 1 px thick
- `joist_center` x -2..2, z -8..8, y 6..10
- `joist_offset` x 6..10, z -8..8, y 6..10
- `board_a` x -8..8, z 0..8, y 10..13
- `board_b` x -8..8, z -8..0, y 10..13
- `nails_a` two 1x1x1 cubes on top of board_a (y 13..14) at x=-6 and x=5, z=4
- `nails_b` same at z=-4
Atlas `scoutcamp_deck` (textures/blocks/deck.png 64x64): bark, log end, joist wood, board wood, rope, nail.

bone_visibility (Molang):
- post_tip: `q.block_state('scoutcamp:post')`
- beam: `q.block_state('scoutcamp:beam')`
- rope: `q.block_state('scoutcamp:lashed')`
- joist_center: `q.block_state('scoutcamp:joist') == 'center'`
- joist_offset: `q.block_state('scoutcamp:joist') == 'offset'`
- board_a: `q.block_state('scoutcamp:planks') == 1 || q.block_state('scoutcamp:planks') == 3` (Molang has no bitwise and)
- board_b: `q.block_state('scoutcamp:planks') >= 2`
- nails_a: `q.block_state('scoutcamp:nailed') == 1 || q.block_state('scoutcamp:nailed') == 3`
- nails_b: `q.block_state('scoutcamp:nailed') >= 2`

Permutations:
- facing → `minecraft:transformation` rotation: north [0,0,0], west [0,90,0], south [0,180,0], east [0,270,0]
- collision/selection box height: planks>0 → 13; else joist != none → 10; else post → 16 (ladder support); else → 6. Box origin [-8,0,-8], size [16,h,16].

All 3 blocks: `minecraft:destructible_by_mining` seconds_to_destroy 1.5 (breaking is intercepted by the script),
`minecraft:destructible_by_explosion` explosion_resistance 1200, no `minecraft:flammable`, tag
`minecraft:is_axe_item_destructible`, `menu_category` category `"none"` (hidden from creative), no loot
(the script decides drops; use `"minecraft:loot": "loot_tables/empty.json"` with an empty loot table file).
`minecraft:map_color` brownish. Sound in RP `blocks.json`: "wood".
Material instances: render_method `opaque` for post/deck (`ambient_occlusion` false), `alpha_test` for stake.

## Entities (BP)

### `scoutcamp:ground_log`
`is_spawnable: false`, `is_summonable: true`. Components: type_family ["scoutcamp_log","inanimate"],
collision_box width 1.0 height 0.5, health 1/1, physics has_collision true has_gravity true,
pushable is_pushable false is_pushable_by_piston false, knockback_resistance 1, damage_sensor deals_damage "no",
persistent, fire_immune. No despawn component. No `minecraft:interact` (pick-up is scripted via
`playerInteractWithEntity` before event). Client: geometry `geometry.scoutcamp.ground_log` = horizontal prism 8x8 px,
64 px long along x, lying on y 0..8; texture textures/entity/ground_log.png (bark + ends). Render controller: our own
`controller.render.scoutcamp.simple` in RP (Geometry.default, Material.default, Texture.default).

### `scoutcamp:tent`
Same inanimate components but physics has_collision false, has_gravity false, collision_box width 0.6 height 0.6.
Spawned at the RIDGE: y = deck floor + 3. Geometry `geometry.scoutcamp.tent`: two inclined planes forming a
triangle, ridge at model y=0, feet at y=-48 px, spanning x -32..32 (4 blocks wide) and z -32..32 (4 blocks long,
ridge runs along z = local v). Front/back (±z) open. Texture textures/entity/tent.png (olive canvas).

## Items (BP) – all `format_version "1.26.50"`, `menu_category` `"items"`

| id | max stack | notes |
|---|---|---|
| `scoutcamp:tent_plan` | 1 | |
| `scoutcamp:long_log` | 1 | hand_equipped true |
| `scoutcamp:joist` | 16 | |
| `scoutcamp:board` | 2 | |
| `scoutcamp:rope` | 16 | |
| `scoutcamp:nail` | 64 | |
| `scoutcamp:hammer` | 1 | `minecraft:durability` max_durability 64, hand_equipped |
| `scoutcamp:rolled_tent` | 1 | |

Icons: `minecraft:icon` = `scoutcamp_<name>` → RP item_texture.json → textures/items/<name>.png (16x16).

## Recipes (crafting_table)
- long_log: shapeless 3x tag `minecraft:logs` → 1 long_log
- nail: shapeless 1 iron_nugget → 1 nail
- joist: shapeless 1x tag `minecraft:logs` → 1 joist
- board: shapeless 2x tag `minecraft:planks` → 1 board
- rope: shapeless 2 string → 1 rope ; rope_vines: shapeless 3 vine → 1 rope
- hammer: shaped ["I","S","S"] I=iron_ingot S=stick
- rolled_tent: shaped ["WWW","WWW","SRS"] W=tag `minecraft:wool`, S=stick, R=scoutcamp:rope

## Particles (RP)
`scoutcamp:mark_white`, `scoutcamp:mark_green`, `scoutcamp:mark_red`: single billboard particle, size 0.08,
lifetime 0.6 s, no gravity, no motion, texture `textures/particle/scoutcamp_dot` (8x8 white dot, generated),
material `particles_alpha`, tint via `minecraft:particle_appearance_tinting` color.

## Sounds (vanilla ids, verified in bedrock-samples 1.26.60)
place wood `dig.wood`; log drop/pickup `hit.wood` (pitch 0.6); lash `leashknot.place`; board `dig.wood` (pitch 1.3);
nail `random.anvil_use`; step done `random.orb`; tent done `random.levelup`; denied `random.click` (pitch 0.5).

## Text keys (RP texts/en_US.lang, es_ES.lang, es_MX.lang) – canonical list in `src/text.ts`
Scripts never contain user-facing strings: every message is `{ translate: key, with: { rawtext: [...] } }`.
Params are `%s` (single) or `%1$s`, `%2$s` (several).

## Script modules (`src/`)
config, ids, safe, text, layout, store, preview, build, carry, breaking, tent, hud, debug, main.
Geometry lives only in `layout.ts`.
