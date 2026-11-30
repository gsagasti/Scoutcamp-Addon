# Reporte final del prototipo (26 de noviembre de 2026)

## 1. Versiones usadas

- Minecraft Bedrock 1.26.60+ (`min_engine_version [1,26,60]`); instalación local 1.26.65.
- `@minecraft/server` 2.11.0 y `@minecraft/server-ui` 2.3.0 (ambas estables, publicadas el mismo día; la UI solo para el Libro de Oro).
- Formatos: bloques/ítems/entidades `1.26.50`, recetas `1.20.10`, geometrías `1.21.0`, entidades cliente `1.10.0`, partículas `1.10.0`.
- Verificado sin abrir el juego: `npm run build` (TypeScript `strict` + `noUncheckedIndexedAccess`, sin `any` ni `!`) termina sin errores; `npm run check` confirma que todos los JSON parsean y que cada geometría, textura, partícula, ítem, entidad y clave de texto referenciada existe en los tres idiomas.

## 2. Dónde la implementación se apartó del documento

| Punto | Qué se hizo | Por qué |
|---|---|---|
| Carpetas `BP/` y `RP/` | Se llaman `Scoutcamp_BP` y `Scoutcamp_RP` | Al copiarlas a `development_*_packs` tienen que distinguirse de otros addons (misma convención que Little Helpers). |
| Estado `post` (bool) de `deck` | Es `joint`: `none` / `pos` / `neg` (punta de base presente y hacia qué lado sale el travesaño) | Hace falta saber el lado para dibujar el encastre a media madera y el amarre alrededor del travesaño junto a la base. Mismo número de permutaciones que agregar un booleano. |
| Alturas del nivel y=2 (travesaño 0-6, clavadera 6-10, tabla 10-13) | Travesaño 1-7, clavadera 7-12, tablas 12-16 (piso a 3,0 bloques) | Con las tablas a 13 px la cama vanilla quedaba flotando 3 px; a 16 apoya. Bajar de 3 bloques justos no hace daño. |
| La estaca queda mientras la carpa está armada | Al armar la carpa la estaca desaparece del suelo (sigue contando como colocada) y vuelve a aparecer al desarmar la carpa | Pedido del usuario: molestaba delante de la carpa terminada. Romper la estaca sin piezas sigue devolviendo el plano. |
| Carpa con la cumbrera a lo largo de v (frentes abiertos hacia adelante/atrás) | Cumbrera a lo largo de u: los frentes abiertos dan al lado de la escalera | Con la escalera en el lateral (u=-1) se entraba atravesando la lona. |
| Estados `planks` y `nailed` (0, 1, 2 = cuántas tablas) | Son máscaras de bits 0..3: 1 = tabla A (mitad de v baja), 2 = tabla B | Con un contador no se sabe cuál de las dos mitades dibujar si el jugador coloca primero la B. Mismo número de valores. |
| Colisión de `deck` "altura de la pieza más alta" | Igual, salvo en las 4 celdas de esquina (punta de base), que siempre tienen colisión de bloque completo (16 px) | Para que la escalera vanilla tenga una cara completa donde apoyarse también en su celda de arriba (y=2). El piso en las esquinas queda a 3,0 bloques en vez de 2,81; el resto sigue a 2,81. (La escalera se apoya; el plan B que había en el código se eliminó.) |
| Colisión del bloque `post` (8x8 visual) | Colisión de bloque completo, selección 8x16x8 | Mismo motivo (apoyo de la escalera, sección 11 lo permite). |
| Selección de pieza "más cercana al punto donde mira" | Se toma la pieza pendiente más cercana a cualquier punto de la línea de visión hasta 6 bloques (cortada en el primer bloque que la tapa), con tolerancia de 3 bloques | Muchas piezas van en celdas de aire: un solo punto de impacto cae detrás de la marca. |
| Tabla clavada se rompe junto con sus clavos | Al romper una tabla (clavada o no) sale la tabla y se pierden los clavos; para el orden de desarme los clavos cuentan como parte de la tabla | Es lo que dice la tabla de la sección 10; evita que una tabla suelta sea inrompible porque otras ya están clavadas. |
| Contorno de las marcas | Caja del tamaño real de cada pieza (travesaño 16x6x6 px, clavadera 4x4x16, tabla medio bloque de ancho), en vez de celdas enteras | Más fácil de leer dónde va cada cosa. |
| Barra "Carpa lista" | Se muestra 60 segundos después de terminar y después desaparece | Si no, cualquier jugador cerca de una carpa terminada tendría la barra ocupada para siempre. |
| Mensaje de acierto | "Nombre del paso x/y" por chat, sonido según pieza | El documento pide "mensaje breve" sin fijar el texto. |
| Entidad carpa | Se crea en la cumbrera (3 bloques sobre el piso) con el modelo dibujado hacia abajo | La caja de golpe de una entidad siempre está en sus pies; así queda arriba y no tapa la cama ni las tablas. |
| Ítems del addon en el inventario creativo | Los 8 ítems sí aparecen (categoría "items"); los 3 bloques no | El documento solo pedía ocultar los bloques. |
| Attachable del tronco al hombro | Hecho (30/11): hueso `log_tp` colgado del hueso `body` del jugador en tercera persona, `log_fp` en la mano en primera persona | Sin tocar las animaciones del jugador. Queda por ajustar en el juego (ver sección 4). |
| Comentarios y nombres internos en inglés, textos al jugador en español rioplatense (voseo) e inglés | `es_MX` se quitó hasta tener una traducción real | Decisión por defecto del documento. |
| "No incluye": carpa de tres arcos, Libro de Oro, zona sin mobs | Agregados (30/11) como segunda tanda: `BigTentLayout`, `Progress` + `Book`, `CampZone` | Pedido del usuario. El Libro de Oro es a la vez tutorial (capítulo por construcción) y progresión (terminar la carpa chica entrega el plano de la grande). Historia e insignias siguen afuera. |
| Marcas del paso de tablas y clavado | Solo la siguiente tabla (y solo esa se puede colocar); antes eran hasta 16 cajas por jugador por segundo | Pedido del usuario; también ordena el trabajo como en una obra real. |

## 3. APIs o componentes reemplazados por no ser estables

| Nombre del documento | Qué hay en 2.11.0 estable | Qué se usó |
|---|---|---|
| `itemUseOn` (uso sobre un bloque) | No existe en estable (se quitó en 2.0) | `world.afterEvents.playerInteractWithBlock` para el uso sobre bloques y `world.afterEvents.itemUse` para el uso en el aire; si los dos disparan en el mismo tick para el mismo jugador se atiende uno solo. |
| `Block.isSolid` | No existe | "Suelo sólido" = no aire, no líquido y no destruible por agua (`canBeDestroyedByLiquidSpread`), que excluye pasto, flores, nieve en capa, antorchas. |
| `isValid()` como método | Es propiedad (`entity.isValid`, `block.isValid`) | Propiedad. |
| `getState('scoutcamp:...')` | Está tipado solo para estados vanilla | `permutation.getAllStates()` y validación de forma. |
| Permiso de operador en `/scriptevent` | `Player.playerPermissionLevel >= PlayerPermissionLevel.Operator` | Eso (además del propio permiso que exige `/scriptevent`). |
| Partículas "solo para ese jugador" | `Player.spawnParticle` | Eso, con tres partículas propias (`scoutcamp:mark_white/green/red`). |
| `lockMode`, `keepOnDeath` | Estables en `ItemStack` | Tronco cargado: `ItemLockMode.slot` + `keepOnDeath`. |
| `minecraft:pushable` (entidades) | No está en el esquema del formato 1.26.50 (vanilla lo usa solo hasta 1.26.0; ahora son `pushable_by_entity` / `pushable_by_block`) | Se quitó: sin esos componentes la entidad no es empujable ni por jugadores ni por pistones. |
| `ambient_occlusion: false` en `material_instances` | En 1.26.50 es numérico | `0.0`. |

Todo lo demás (dynamic properties, `playerBreakBlock` before, `playerInteractWithEntity` before, `entityHitEntity`, `entityDie`, `playerSpawn`, `worldLoad`, `getBlockFromViewDirection`, `setActionBar`/`setTitle` con `RawMessage`, `BlockPermutation.resolve`, `minecraft:transformation` y `bone_visibility` por permutación) existe en la 2.11.0 estable y se usó tal cual.

## 4. Lo que no se pudo verificar sin abrir el juego (por riesgo)

1. ~~Sentido de giro de `minecraft:transformation`~~ **Resuelto sin depender del signo**: la plataforma ya no usa `transformation`; la geometría tiene cada pieza en las cuatro orientaciones del mundo (generada por `tools/gen-deck-geo.mjs`) y el JSON del bloque elige huesos con `bone_visibility` según `facing`. Queda por confirmar en el juego que la clavadera del medio ahora cae centrada en obras que miran al este/oeste.
2. **Que `itemUse` dispare al usar un ítem custom en el aire** (el documento ya lo lista como riesgo, sobre todo en táctil/consola). Si no dispara, la pieza igual se coloca usando el ítem sobre cualquier bloque cercano a la marca, porque `playerInteractWithBlock` sí dispara; si tampoco alcanza, la alternativa es darle a los ítems un componente de uso (`minecraft:use_modifiers`).
3. ~~Escalera vanilla contra la base~~ Verificado: se apoya. El plan B se eliminó del código.
4. **Cama vanilla sobre las tablas** (colisión de 13 px). Si el juego la rechaza, cambiar a 16 la permutación `planks > 0` en `deck.json` (el piso pasaría a 3,0 bloques, todavía sin daño al bajar).
5. **Cantidad de permutaciones de `deck`**: 2·2·2·3·4·4·4 = 1536. Está lejos de lo que suele fallar, pero si el registro de contenido se queja, dividir en dos bloques como indica la sección 6.
6. **Entidades inanimadas**: que `playerInteractWithEntity` (before) dispare al hacer clic en el tronco del suelo sin `minecraft:interact`, y que `entityHitEntity` dispare al pegarle a la carpa aunque `damage_sensor` anule el daño. Si no, agregar `minecraft:interact` a `ground_log` y leer el golpe desde `entityHurt`.
7. **`worldLoad` después de `/reload`**: el arranque de todos los módulos cuelga de ese evento. Si tras `/reload` el addon no responde, hay que arrancar también desde `system.run` protegido.
8. **Signo de la rotación de los paneles de la carpa** (±56,31° sobre Z). Elegido según geometrías vanilla; si los paneles apuntan hacia arriba, intercambiar los signos en `models/entity/tent.geo.json`.
9. **Que la escalera de arriba (celda y=2) y las esquinas con colisión de 16 px no molesten para pisar las tablas** (desnivel de 3 px, el juego lo sube solo).
10. **Rendimiento de las marcas**: hasta 80 partículas por caja, redibujadas cada 20 ticks solo para jugadores que miran hacia la obra; en tablas y clavado se marca una sola pieza.
11. **Sonidos**: todos los ids están en `sound_definitions.json` vanilla 1.26.60; el tono (`pitch`) es a gusto.
12. **`slowness` como id de efecto por string** y el uso de `random.break` al gastarse el martillo.
13. **Rotación inicial de la carpa**: se pasa `initialRotation` al crear la entidad además de `setRotation`, para que no aparezca torcida un instante.
14. **Attachable (30/11)**: `c.is_first_person` no existe en el contexto de los render controllers (error de Molang en la primera prueba); la visibilidad por vista se hace ahora escalando huesos a 0 en las animaciones. Que un hueso llamado `body` en la geometría del attachable siga al torso del jugador (es lo que hacen las armaduras vanilla; si no sigue, agregar `"binding": "'body'"` al hueso `log_tp` en `models/entity/long_log_held.geo.json`). Los valores de primera persona (`animations/long_log.animation.json`: posición [-6, 2, -8]) son un punto de partida para ajustar mirando.
15. **`@minecraft/server-ui` 2.3.0 en el manifest**: si el juego 1.26.65 no la ofrece, el registro de contenido lo dice al cargar; bajar a 2.2.0 o 2.1.0 en `manifest.json` y `package.json`.
16. **Zona sin mobs**: `entitySpawn` con causa `Spawned` cubre la generación natural; falta ver si también cubre los spawners (en ese caso se eliminan igual) y confirmar que los huevos no vengan como `Spawned`.
17. **Carpa grande**: la clavadera de 7 celdas y la entidad de 7 bloques (textura 128x256) no se vieron en el juego; la geometría la genera `tools/gen-tent-geo.mjs` y reproduce byte a byte la chica.
18. **Explosiones**: `setImpactedBlocks` en el evento before quita los bloques del addon de la lista; con `explosion_resistance 1200` tampoco deberían romperse. Pistones: no hay evento before, así que una pieza empujada se pierde y se avisa (no se evita).

## Verificado en el juego (26/11, primera prueba del usuario)

- Cuarta prueba (30/11): con la mano ocupada, craftear un tronco largo hacía que `spillStack` pusiera `amount = 0` en la pila (la API lo rechaza), el ítem quedaba en el casillero y cada ciclo volvía a soltar troncos sin fin. Corregido. Los troncos del suelo ahora buscan un lugar libre (anillo de 1,5 y 3 bloques) para no apilarse. El paso 9 pedía los clavos en la mano: ahora la pieza declara herramienta (`tool`), el martillo va en la mano y los 3 clavos salen del inventario. La carpa quedó con la cumbrera a lo largo de v (frentes abiertos hacia la estaca) y la escalera pasó al frente, en (u=0, v=-1), apoyada en la cara delantera de la base.

- Los 10 pasos se completan y la carpa se arma; la escalera vanilla se apoya en la base; la cama se puede poner y se duerme (quedaba 3 px flotando: corregido subiendo las tablas a 16 px).
- `itemUse` en el aire sí dispara con ítems custom en Windows.
- Con `format_version 1.26.50`: `ambient_occlusion` debe ser numérico y `minecraft:pushable` no existe (se quitó).
- Tercera prueba (27/11): **la geometría de bloques se dibuja con el eje X espejado** (un cubo en x -10..-6 del modelo aparece del lado +x del mundo; confirmado con una obra mirando al sur). El generador `tools/gen-deck-geo.mjs` espeja todos los cubos para que los nombres de hueso sigan significando direcciones del mundo. Los modelos de entidad (tronco, carpa) y los otros bloques son simétricos en X, así que no les afecta.
- Segunda prueba (27/11): si los bloques de la plataforma dejan de coincidir con lo guardado (pasó al cambiar los valores de un estado sin borrar la obra), la revisión periódica da las piezas por perdidas, el juego las rompe como bloques comunes y la obra queda fantasma sin estaca, bloqueando el plano nuevo. Ahora la revisión repone la estaca si falta, desarma la carpa si su entidad desapareció, y una obra sin ninguna pieza en el mundo se borra sola devolviendo el plano; `scoutcamp:reset` barre además cualquier bloque del addon que haya quedado en las celdas de la obra.

## 5. Valores provisorios para ajustar jugando (escritos donde se usan)

| Valor | Hoy | Nota |
|---|---|---|
| Alcance y tolerancia de puntería (`Builder.pickByAim`) | 6 / 3 bloques | Qué tan lejos y con cuánta tolerancia se elige la pieza apuntada |
| Alcance de la vista previa (`Preview.candidateFrame`) | 8 | |
| `Hud.NEAR_RANGE` / `Hud.MARKS_RANGE` | 16 / 24 | Distancia para ver la barra y las marcas |
| Intervalos de barra, marcas y vista previa (`Hud.start`, `Preview.start`) | 10 / 10 / 4 ticks | |
| `Carry.TICK` | 4 | Qué tan rápido se suelta el tronco al cambiar de casillero |
| Auditoría (`Builder.start`) | 40 ticks, obras con jugadores a 48 bloques | |
| `NailPiece.PER_BOARD` | 3 | |
| `mobFreeRadius` (en cada layout) | 24 chica / 32 grande | Radio sin generación de mobs hostiles alrededor de una obra terminada |
| Auditoría de obras terminadas | cada 10 auditorías (400 ticks) | |
| Durabilidad del martillo | 64 usos (`items/hammer.json`) | |
| Distancia a la obra al usar un ítem (`Builder.nearestBuild`) | 14 | |
| Barra "Carpa lista" (`Hud.updateBars`) | 1200 ticks | |
| Recetas provisorias | clavadera 1 tronco sobre 1 palo (1 tronco solo es la receta vanilla de tablones y la tapaba), tabla 2 tablones, soga 2 hilos o 3 enredaderas, martillo lingote + 2 palos en L (la columna lingote/palo/palo es la pala de hierro), carpa 6 lanas + 2 palos + 1 soga | `Scoutcamp_BP/recipes` |
| Apilado | tabla 2, clavadera 16, soga 16, clavo 64 | `Scoutcamp_BP/items` |
| Alturas en píxeles del nivel y=2 | travesaño 0-6, clavadera 6-10, tabla 10-13 | `deck.json` (colisión) y `models/blocks/deck.geo.json` (modelo) |

## Pendiente conocido

- Historia e insignias del Libro de Oro (sección "no incluye" del documento): el libro ya lleva el registro de construcciones; falta lo narrativo.
- Mesa, parrilla, cerco, portada, alacena: el `Layout` ya admite construcciones sin carpa (`tent` opcional), pero no hay ninguna todavía.
- El estado `scoutcamp:part` de la base sí se usa: el bloque enterrado muestra la tierra removida.
- Jugadores que ya habían entrado antes del 30/11 no reciben el Libro de Oro solo: se craftea (libro + pepita de oro) o `/scriptevent scoutcamp:kit`.
