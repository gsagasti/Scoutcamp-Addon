# Scoutcamp

Addon de Minecraft Bedrock (prototipo): construir en survival, paso a paso, una carpa elevada chica sobre dos arcos y dormir en ella; terminarla gana el plano de la carpa grande de tres arcos. El Libro de Oro lleva el registro y explica cada construcción. La especificación completa está en `scoutcamp.pdf`; las decisiones técnicas en `docs/design.md`; lo que quedó por verificar en el juego, en `REPORTE.md`.

## Versiones

| Qué | Versión |
|---|---|
| Minecraft Bedrock | 1.26.60 o superior (probado contra la instalación 1.26.65) |
| `@minecraft/server` | 2.11.0 (estable, sin beta) |
| `@minecraft/server-ui` | 2.3.0 (estable; los formularios del Libro de Oro) |
| `min_engine_version` | 1.26.60 |
| Node | 22+ |

Sin experimentos: el addon tiene que funcionar en un mundo nuevo con todos los toggles apagados.

## Carpetas

- `Scoutcamp_BP`: behavior pack. Bloques, ítems, entidades, recetas y el script compilado `scripts/main.js` (generado, no se edita a mano).
- `Scoutcamp_RP`: resource pack. Modelos, texturas, partículas, el attachable del tronco al hombro, textos (`en_US`, `es_ES`).
- `src/`: código TypeScript, orientado a objetos. La guía completa, archivo por archivo, está en `docs/guia-codigo.md`.
  - `main.ts` (`ScoutcampAddon`, arranque), `build.ts` (`Build`, una obra), `store.ts` (`Store`, las obras guardadas), `progress.ts` (`Progress`, el Libro de Oro de cada jugador), `ids.ts` (identificadores compartidos con los packs).
  - `world/`: coordenadas locales, `Frame` (local ↔ mundo) y `DeckCell` (el bloque de plataforma).
  - `pieces/`: una clase por tipo de pieza (`StakePiece`, `HolePiece`, `PostPiece`, `BeamPiece`, `LashPiece`, `JoistPiece`, `LadderPiece`, `BoardPiece`, `NailPiece`, `TentPiece`), con las bases `Piece`, `DeckPiece`, `LogPiece`.
  - `layouts/`: las construcciones. `ArchedPlatformLayout` arma la plataforma sobre arcos; `SmallTentLayout` (dos arcos) y `BigTentLayout` (tres) le ponen la carpa encima. Una construcción sin carpa (mesa, parrilla) deja `tent` en `undefined`.
  - `systems/`: lo que escucha al juego, una clase por sistema con `start()`: `Builder`, `Preview`, `Carry`, `Breaking`, `Takedown`, `CampZone`, `Book`, `Hud`, `Debug`.
  - `helpers/`: `Safe`, `Vec`, `Text`, `Sound`, `Inventory`.
- `tools/`: `gen-textures.mjs` regenera todas las texturas provisorias (sin dependencias); `gen-deck-geo.mjs` y `gen-tent-geo.mjs` generan los modelos de la plataforma y de las dos carpas; `check-packs.mjs` chequea referencias cruzadas entre packs, modelos, texturas, attachables e idiomas.
- `docs/design.md`: identificadores, estados de bloque, convenciones de modelo y claves de texto.

## Compilar e instalar

Primera vez:

```powershell
npm install
```

Compilar (typecheck estricto + bundle), chequear packs y copiar a las carpetas de desarrollo de Minecraft:

```powershell
npm run build
```

```powershell
npm run check
```

```powershell
.\deploy.ps1
```

`deploy.ps1` copia `Scoutcamp_BP` y `Scoutcamp_RP` a `development_behavior_packs` y `development_resource_packs`. La carpeta `com.mojang` se toma de la variable de entorno `MCB_COM_MOJANG`; si no está, usa la ubicación estándar de Windows (`%APPDATA%\Minecraft Bedrock\Users\Shared\games\com.mojang`, o `%LOCALAPPDATA%\Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang` en instalaciones viejas). Para encontrarla: en Minecraft, Ajustes → Almacenamiento → "Abrir carpeta de datos", o buscar `com.mojang` dentro de `%APPDATA%\Minecraft Bedrock` o `%LOCALAPPDATA%\Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe`.

`npm run dev` deja un watcher que recompila y copia en cada guardado. En el juego: `/reload` si cambió el script; salir y volver a entrar al mundo si cambió JSON o el resource pack.

Regenerar texturas provisorias: `npm run textures`.

## Probar

1. Crear un mundo nuevo (creativo o survival), sin experimentos, y activar **Scoutcamp** (behavior) y **Scoutcamp Resources** (resource). Habilitar trampas para los comandos de prueba.
2. Al entrar por primera vez se recibe el Libro de Oro, el plano de la carpa chica y un mensaje de bienvenida. Usar el libro abre el registro (construcciones terminadas, obra en curso) y un capítulo por construcción con sus pasos y materiales.
3. Comandos de prueba (solo operadores):

| Comando | Efecto |
|---|---|
| `/scriptevent scoutcamp:kit` | Da el plano, el libro y todos los materiales de una carpa chica; los troncos largos aparecen en el suelo alrededor. `/scriptevent scoutcamp:kit big_tent` da los de la grande |
| `/scriptevent scoutcamp:plan` | Da solo un plano (`big_tent` como mensaje para el de la carpa grande) |
| `/scriptevent scoutcamp:skip` | Completa el paso actual de la obra más cercana |
| `/scriptevent scoutcamp:reset` | Borra la obra más cercana y limpia sus bloques |
| `/scriptevent scoutcamp:status` | Muestra por chat el estado guardado de la obra más cercana |

### Flujo de construcción (10 pasos)

1. **Plano**: con el plano en la mano, mirar terreno plano. Contorno verde = sirve; rojo = no (dice por qué). Usarlo para clavar la estaca.
2. **Pozos** 0/4: cavar las 4 celdas marcadas.
3. **Bases** 0/4: craftear un tronco largo (3 troncos) o levantar uno del suelo con la mano libre; usarlo mirando un pozo.
4. **Travesaños** 0/2: con un tronco largo, usarlo mirando la marca sobre cada par de bases.
5. **Amarres** 0/4: usar la soga sobre la punta de cada base.
6. **Clavaderas** 0/3: usar una clavadera mirando cada marca cruzada a los travesaños.
7. **Escaleras** 0/3: poner 3 escaleras de mano vanilla en las celdas marcadas, contra el frente de la base, al lado de la estaca.
8. **Tablas** 0/8: usar una tabla mirando la marca; van una tras otra (se marca solo la siguiente).
9. **Clavado** 0/8: con el martillo en la mano y 3 clavos en el inventario, usarlo sobre la tabla marcada.
10. **Carpa**: usar la carpa enrollada cerca de la plataforma. Después, poner una cama vanilla adentro y dormir.

Se desarma en orden inverso rompiendo las piezas (todo se recupera menos los clavos). Pegarle a la cumbrera de la carpa la devuelve enrollada. Romper la estaca sin piezas devuelve el plano.

Al terminar la carpa chica por primera vez, el Libro de Oro la anota y entrega el **plano de la carpa grande**: la misma plataforma pero de 7 celdas de largo sobre tres arcos (6 pozos, 6 bases, 3 travesaños, 6 amarres, 3 clavaderas largas, 3 escaleras, 14 tablas, 14 clavados, la carpa grande enrollada). Mismos 10 pasos.

Alrededor de una carpa terminada (24 bloques la chica, 32 la grande) no aparecen mobs hostiles por generación natural; los que caminan hasta ahí, los huevos y los comandos no se tocan.

Si algo que no es el jugador rompe una pieza (agua, `/fill`, un pistón), la obra lo detecta en la siguiente revisión, avisa qué se perdió y vuelve a ese paso. Las explosiones no rompen piezas del addon.

### Recetas (mesa de trabajo)

| Resultado | Ingredientes |
|---|---|
| Tronco largo | 3 troncos de cualquier madera |
| Clavadera | 1 tronco sobre 1 palo (en columna) |
| Tabla | 2 tablones |
| Soga | 2 hilos, o 3 enredaderas |
| Clavo | 1 pepita de hierro |
| Martillo | 1 lingote de hierro arriba a la izquierda y 2 palos en la fila de abajo (en L) |
| Carpa enrollada | 6 lanas (dos filas) + palo, soga, palo (fila de abajo) |
| Carpa grande enrollada | 7 lanas, con la soga en el centro y palo, lana, palo en la fila de abajo |
| Libro de Oro | 1 libro + 1 pepita de oro (también se recibe al entrar por primera vez) |
| Plano de carpa grande | no se craftea: lo entrega el Libro de Oro al terminar una carpa chica |

Materiales de una carpa chica: 6 troncos largos, 3 clavaderas, 8 tablas, 4 sogas, 24 clavos, 1 martillo, 3 escaleras, 1 carpa enrollada y una pala. De la grande: 9 troncos largos, 3 clavaderas, 14 tablas, 6 sogas, 42 clavos, 3 escaleras, 1 carpa grande enrollada.

## Lista de pruebas en el juego (sección 14 de la especificación)

Carga
- [ ] El mundo abre sin errores en el registro de contenido, con los experimentos apagados.
- [ ] Al entrar por primera vez se recibe el libro, el plano y el mensaje. Usar el libro abre el formulario.

Vista previa
- [ ] Con el plano en la mano se ve el contorno, verde en terreno plano y despejado.
- [ ] Se pone rojo en pendiente, con pasto alto o con un árbol encima, y marca qué molesta.
- [ ] En rojo no se puede clavar y dice por qué.

Construcción
- [ ] Los 10 pasos se completan en orden, con el contador correcto en cada uno.
- [ ] Las marcas muestran solo las piezas del paso actual (en tablas y clavado, solo la siguiente).
- [ ] Cada texto de la barra de acción se entiende sin ayuda.
- [ ] Usar un ítem fuera de su paso avisa y no lo consume.

Tronco
- [ ] Craftear 3 troncos da un tronco largo cargado; craftear varios deja el resto en el suelo.
- [ ] Cambiar de casillero lo suelta; no se puede tirar ni guardar en un cofre.
- [ ] Un tronco en el suelo sigue ahí después de 10 minutos y de volver a entrar al mundo.
- [ ] Morir cargando deja el tronco en el lugar de la muerte.
- [ ] El jugador camina más lento mientras carga.
- [ ] Los troncos del suelo no caen uno sobre otro (se separan 1,5 bloques).
- [ ] Con el martillo en la mano y clavos en el inventario se clava; con clavos en la mano no.
- [ ] En tercera persona el tronco se ve sobre el hombro derecho y no se mueve con el brazo; en primera persona queda a un costado (los valores están en `Scoutcamp_RP/animations/long_log.animation.json`).

Estructura
- [ ] Se puede caminar sobre travesaños, clavaderas y tablas.
- [ ] Se pasa caminando por debajo de la plataforma.
- [ ] Bajar de un salto no hace daño.
- [ ] El amarre y los clavos se ven al aplicarlos.

Escalera
- [ ] La escalera vanilla se puede apoyar contra la base y no se cae.
- [ ] Se sube hasta la plataforma por ella.

Carpa y dormir
- [ ] La carpa aparece bien ubicada y se puede entrar.
- [ ] Se puede poner una cama vanilla sobre las tablas, dentro de la carpa, y dormir en ella.
- [ ] Después de morir se reaparece sobre la plataforma.
- [ ] La carpa no impide hacer clic en la cama ni en las tablas.

Carpa grande y Libro de Oro
- [ ] Al terminar la carpa chica llega el mensaje de la página nueva y el plano de la carpa grande.
- [ ] El plano grande muestra la huella de 4x7 y la obra se arma con los mismos 10 pasos; la clavadera cruza los tres travesaños.
- [ ] La carpa grande entra en la plataforma y tiene los frentes abiertos hacia la estaca y la escalera.
- [ ] En el libro figura la carpa chica terminada 1 vez y la grande desbloqueada.
- [ ] De noche no aparecen mobs hostiles cerca de una carpa terminada.

Daños sin jugador
- [ ] Agua o `/fill` sobre una pieza: en pocos segundos avisa "Algo se llevó..." y el paso vuelve atrás; se puede reponer.
- [ ] TNT al lado de la obra no rompe piezas.
- [ ] Un pistón contra una pieza: si la mueve, se detecta al instante.

Romper
- [ ] No se puede romper una pieza con otra apoyada, y avisa cuál sacar.
- [ ] Desarmar en orden inverso devuelve todo menos los clavos.
- [ ] Romper la estaca vacía devuelve el plano.

Persistencia y multijugador
- [ ] Salir y volver a entrar a mitad de obra conserva el paso y las piezas.
- [ ] Dos jugadores pueden colocar piezas en la misma obra.
- [ ] Dos obras cercanas no se mezclan.
