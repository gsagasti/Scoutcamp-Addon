# Guía del código

Cómo está organizado `src/` y qué hace cada archivo. Para el "por qué" de cada decisión técnica ver `design.md`; para lo que falta verificar, `REPORTE.md`.

## El flujo en una página

1. Minecraft carga `Scoutcamp_BP/scripts/main.js` (el bundle de `src/`). Lo único que corre al cargar es `new ScoutcampAddon().start()`, que se suscribe al evento "mundo cargado".
2. Cuando el mundo cargó, `ScoutcampAddon` llama a `store.load()` (lee las obras guardadas) y a `start()` de cada **sistema**: `carry`, `builder`, `preview`, `hud`, `breaking`, `takedown`, `campZone`, `book`, `debug`. Cada sistema se suscribe a los eventos del juego que le interesan o arranca un intervalo.
3. El jugador tiene un plano en la mano → `Preview` busca en `Layouts` qué construcción le corresponde, dibuja la huella y valida el lugar cada 4 ticks. Usa el plano → `Builder` recibe el evento de uso y se lo pasa a `Preview.tryStake`, que crea una `Build` en el `Store` y coloca la estaca.
4. A partir de ahí, cada vez que el jugador usa un ítem del addon, `Builder` busca la `Build` más cercana, pregunta en qué paso está, elige la pieza pendiente que el jugador está mirando y llama a `build.place(pieza)`. La `Build` le pide a la **pieza** que se escriba en el mundo, la anota como colocada, guarda y avisa al `Hud`.
5. Romper un bloque → `Breaking` consulta al `Store` qué obra tiene una pieza en esa celda, decide si se puede sacar (orden inverso) y llama a `build.remove(pieza)`.
6. Cada 40 ticks `Builder` audita: `build.syncWithWorld()` compara lo guardado con el mundo (pozos y escaleras se cuentan ahí; una pieza que desapareció sin pasar por el jugador se da por perdida, se avisa y el paso vuelve atrás). Las obras terminadas se revisan cada 400 ticks. Las explosiones no tocan bloques del addon y los pistones disparan la revisión al instante.
7. `Hud` cada 10 ticks pone la barra de acción y cada 20 dibuja con partículas las piezas pendientes del paso actual (en pasos secuenciales, solo la siguiente).
8. Al terminar una obra, `Build` se lo cuenta a `Progress`: el Libro de Oro del dueño suma una construcción y, la primera vez, le entrega el plano de la siguiente. Usar el libro → `Book` abre el formulario (`@minecraft/server-ui`). `CampZone` quita los mobs hostiles que nacen cerca de una obra terminada.

Hay tres capas, de abajo hacia arriba:

| Capa | Carpeta | Qué sabe |
|---|---|---|
| Ayudas | `helpers/` | Nada del juego Scoutcamp. Envuelven la API de Minecraft para que nunca tire excepciones sin control. |
| Modelo | `world/`, `pieces/`, `layouts/`, `build.ts`, `store.ts`, `progress.ts` | Qué es una construcción: medidas, piezas, cómo se escriben y borran, cómo se guarda; qué lleva anotado cada jugador. No escuchan eventos. |
| Sistemas | `systems/` | Escuchan eventos del juego y llaman al modelo. Son los únicos que saben de jugadores, clics e intervalos. |

Regla práctica: para agregar una construcción nueva se toca `layouts/` (y `pieces/` si necesita piezas nuevas) y los textos del idioma. Los sistemas no cambian.

## Archivo por archivo

### Raíz de `src/`

- **main.ts**: `ScoutcampAddon`. Arranca el `Store` y los sistemas cuando el mundo cargó, y da el plano y el mensaje de bienvenida a cada jugador la primera vez que entra.
- **ids.ts**: todos los identificadores que comparten el script y los packs JSON: bloques, estados, ítems, entidades, partículas, sonidos, claves de dynamic properties y de `/scriptevent`. Solo datos. Si un nombre cambia acá, tiene que cambiar en el JSON del pack.
- **build.ts**: `Build`, una obra concreta. Tiene los datos que se guardan (`BuildData`: id, layout, dimensión, origen, orientación, dueño, piezas colocadas, terminada) y las operaciones: `progress()` (paso actual y contador), `place(pieza)`, `remove(pieza)`, `syncWithWorld()`, `forceStep()` para el comando skip y `destroy()` para reset. Es el centro del modelo.
- **progress.ts**: `Progress`, el Libro de Oro de cada jugador guardado en una dynamic property del jugador (cuántas veces terminó cada construcción, qué planos ganó). `recordFinished` anota y desbloquea; `catchUp` anota las obras que terminaron mientras el dueño no estaba.
- **store.ts**: `Store`, la lista de obras del mundo. Las guarda y carga de las dynamic properties del mundo (JSON por obra, validado campo por campo), y mantiene un índice de celda del mundo a obras, que `Breaking` usa para saber si un bloque es parte de una obra. `nearest()` y `unfinishedOf()` son las búsquedas que usan los sistemas.

### `helpers/` (ayudas sin estado, clases con métodos estáticos)

- **safe.ts**: `Safe`, la única forma de tocar la API del juego: leer un bloque, un jugador, un inventario, la mano, dynamic properties; `guarded` envuelve un handler en try/catch y `defer` difiere un cambio fuera de un evento "before".
- **vec.ts**: `Vec`, operaciones chicas con coordenadas (piso, clave de celda, distancia, rango, solapamiento de cajas).
- **text.ts**: `Keys`, las claves de los archivos de idioma, y `Text`, que arma los mensajes traducibles (`Text.t(clave, args)`) y los manda al chat, la barra de acción o como título. Ningún texto al jugador está escrito en código.
- **sound.ts**: `Sound.to(jugador)` y `Sound.at(dimensión, posición)`.
- **inventory.ts**: `Inventory`: contar, quitar, consumir el ítem de la mano, gastar el martillo.

### `world/` (coordenadas y el bloque de plataforma)

- **dimensions.ts**: tipos de coordenadas locales (`LocalCell`, `LocalBox`) y `Dimensions`, lo que cada construcción declara sobre su tamaño: dónde va la estaca, la huella, el volumen a validar, las esquinas, la escalera, la altura del piso.
- **frame.ts**: `Frame`, dónde está parada una obra (origen + orientación) y la conversión entre coordenadas locales (u, v, y) y del mundo (x, y, z), en los dos sentidos. También la conversión de yaw del jugador a orientación.
- **deck_cell.ts**: `DeckCell`, los estados de un bloque `scoutcamp:deck` (punta de base, travesaño, amarre, clavadera, tablas, clavos, orientación). Sabe leerse de un bloque del mundo, sumar o quitar la contribución de una pieza y escribirse de vuelta. `DeckPx` son las alturas en píxeles de cada capa.

### `pieces/` (una clase por tipo de pieza)

- **piece.ts**: `Piece`, la clase base. Una pieza tiene id, paso, celdas, centro, qué consume (y cuántas unidades) y qué devuelve; `sequential` (tablas y clavos: dentro del paso van en orden, se marca y se coloca solo la siguiente) y `needsAim` (la carpa no: alcanza con usar el ítem cerca). Sabe si puede colocarse (`canPlace`), escribirse (`write`), borrarse (`erase`), si sigue en el mundo (`isIntact`), y su contorno para las marcas. Las subclases implementan tres métodos por celda: `writeCell`, `eraseCell`, `cellIsIntact`.
- **deck_piece.ts**: `DeckPiece`, base de las piezas que viven en la capa de plataforma. Implementa los tres métodos por celda a través de `DeckCell`.
- **log_piece.ts**: `LogPiece`, base de base y travesaño: consumen el tronco cargado y lo devuelven como entidad en el suelo.
- **stake.ts** `StakePiece` (paso 1), **hole.ts** `HolePiece` (2, se cuenta mirando el mundo), **post.ts** `PostPiece` (3, tres bloques de tronco más la punta con muesca), **beam.ts** `BeamPiece` (4), **lash.ts** `LashPiece` (5), **joist.ts** `JoistPiece` (6, centrada o corrida medio bloque), **ladder.ts** `LadderPiece` (7, vanilla, se cuenta mirando el mundo), **board.ts** `BoardPiece` (8, media fila; al sacarse se lleva sus clavos), **nail.ts** `NailPiece` (9, no se devuelve), **tent.ts** `TentPiece` (10, es una entidad: cada layout le dice cuál y qué ítem enrollado la consume; al armarse saca la estaca y al desarmarse la repone).

### `layouts/` (las construcciones)

- **layout.ts**: `Layout`, clase base: id, ítem de plano, medidas, lista de piezas en orden de construcción, `tent` (opcional: una mesa o una parrilla no tienen), y consultas (`ofStep`, `byId`, `stepItem`, `stepCount`, `materials`). Los textos de los pasos se buscan con el id: `scoutcamp.<id>.step.<n>`.
- **arched_platform.ts**: `ArchedPlatformLayout`, base de las construcciones sobre arcos: arma estaca, pozos, bases, travesaños (uno por fila de arco), amarres, clavaderas, escaleras, tablas y clavos a partir de las `Dimensions` del hijo.
- **small_tent.ts**: `SmallTentLayout`, la carpa chica: 4x4, arcos en v=0 y v=3, 36 piezas. **big_tent.ts**: `BigTentLayout`, la carpa grande: 4x7, arcos en v=0, 3 y 6, 60 piezas. Cada una declara sus `Dimensions` y su `TentPiece`.
- **registry.ts**: `Layouts`, la lista de construcciones conocidas en orden de desbloqueo (`first`, `all`, `byId`, `byPlan`, `after`). Una obra guardada dice qué layout sigue; cada plano arranca el suyo.

### `systems/` (una clase por sistema, cada una con `start()`)

- **builder.ts**: `Builder`. Uso de ítems: evento de uso en el aire y sobre bloque, elección de la pieza apuntada (la pendiente más cercana a la línea de visión), consumo de materiales, mensaje de "todavía no" o "acercate". Clic con la mano vacía en la estaca muestra el estado. Auditoría periódica y resincronización inmediata al romper o colocar bloques vanilla en celdas de una obra.
- **site_validator.ts**: `SiteValidator` decide si un lugar sirve (suelo plano, cavable, espacio libre, sin otra obra, cupo) y qué celdas molestan.
- **preview.ts**: `Preview` dibuja la huella mientras el jugador sostiene el plano y clava la estaca.
- **carry.ts**: `Carry`, el sistema del tronco largo: levantarlo del suelo, trabarlo en el casillero, soltarlo al cambiar de casillero o morir, lentitud, revalidación al reconectar.
- **breaking.ts**: `Breaking`. Intercepta la rotura de bloques: si el bloque es parte de una obra, cancela la rotura vanilla y deja que la `Build` saque la pieza entera, o avisa qué hay que sacar antes.
- **takedown.ts**: `Takedown`. Pegarle a la carpa (chica o grande) la desarma.
- **camp_zone.ts**: `CampZone`. Zona sin mobs: un mob hostil que nace por generación natural a menos de `mobFreeRadius` de una obra terminada se elimina al instante.
- **book.ts**: `Book`. El formulario del Libro de Oro: registro del jugador y un capítulo por construcción (pasos y materiales con receta).
- **hud.ts**: `Hud`. Barra de acción, títulos al completar un paso, festejo al terminar, dibujo de contornos con partículas.
- **debug.ts**: `Debug`. Los comandos `/scriptevent scoutcamp:kit|plan|skip|reset|status`, solo para operadores; `kit` y `plan` aceptan el id de un layout como mensaje (`big_tent`).

## Sobre `export` y `public`

`export` y `public` son dos cosas distintas que conviven:

- `public`, `private` y `protected` son visibilidad **dentro de una clase**: quién puede llamar a un método. En TypeScript todo miembro es `public` si no se dice otra cosa, por eso no se escribe.
- `export` es visibilidad **entre archivos**: sin `export`, el nombre existe solo en su archivo. Como cada clase vive en su propio archivo y otros la usan, cada clase lleva `export`. No se puede reemplazar uno por el otro.

Hoy cada archivo exporta una sola clase (y a veces un tipo o una constante de datos). No hay funciones ni constantes sueltas: todo comportamiento es un método, y los números (distancias, frecuencias, clavos por tabla) están escritos donde se usan, con un comentario corto cuando no es obvio. Los miembros públicos llevan `public` escrito, por estilo. Los imports van en una línea.
