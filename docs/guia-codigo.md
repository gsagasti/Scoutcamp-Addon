# Guía del código

Cómo está organizado `src/` y qué hace cada archivo. Para el "por qué" de cada decisión técnica ver `design.md`; para lo que falta verificar, `REPORTE.md`.

## El flujo en una página

1. Minecraft carga `Scoutcamp_BP/scripts/main.js` (el bundle de `src/`). Lo único que corre al cargar es `new ScoutcampAddon().start()`, que se suscribe al evento "mundo cargado".
2. Cuando el mundo cargó, `ScoutcampAddon` llama a `store.load()` (lee las obras guardadas) y a `start()` de cada **sistema**: `carry`, `builder`, `preview`, `hud`, `breaking`, `takedown`, `debug`. Cada sistema se suscribe a los eventos del juego que le interesan o arranca un intervalo.
3. El jugador tiene el plano en la mano → `Preview` dibuja la huella y valida el lugar cada 4 ticks. Usa el plano → `Builder` recibe el evento de uso y se lo pasa a `Preview.tryStake`, que crea una `Build` en el `Store` y coloca la estaca.
4. A partir de ahí, cada vez que el jugador usa un ítem del addon, `Builder` busca la `Build` más cercana, pregunta en qué paso está, elige la pieza pendiente que el jugador está mirando y llama a `build.place(pieza)`. La `Build` le pide a la **pieza** que se escriba en el mundo, la anota como colocada, guarda y avisa al `Hud`.
5. Romper un bloque → `Breaking` consulta al `Store` qué obra tiene una pieza en esa celda, decide si se puede sacar (orden inverso) y llama a `build.remove(pieza)`.
6. Cada 40 ticks `Builder` audita: `build.syncWithWorld()` compara lo guardado con el mundo (pozos y escaleras se cuentan ahí).
7. `Hud` cada 10 ticks pone la barra de acción y dibuja con partículas las piezas pendientes del paso actual.

Hay tres capas, de abajo hacia arriba:

| Capa | Carpeta | Qué sabe |
|---|---|---|
| Ayudas | `helpers/` | Nada del juego Scoutcamp. Envuelven la API de Minecraft para que nunca tire excepciones sin control. |
| Modelo | `world/`, `pieces/`, `layouts/`, `build.ts`, `store.ts` | Qué es una construcción: medidas, piezas, cómo se escriben y borran, cómo se guarda. No escuchan eventos. |
| Sistemas | `systems/` | Escuchan eventos del juego y llaman al modelo. Son los únicos que saben de jugadores, clics e intervalos. |

Regla práctica: para agregar una construcción nueva se toca `layouts/` (y `pieces/` si necesita piezas nuevas) y los textos del idioma. Los sistemas no cambian.

## Archivo por archivo

### Raíz de `src/`

- **main.ts**: `ScoutcampAddon`. Arranca el `Store` y los sistemas cuando el mundo cargó, y da el plano y el mensaje de bienvenida a cada jugador la primera vez que entra.
- **config.ts**: números ajustables (distancias de puntería, frecuencias de los intervalos, clavos por tabla, plan B de la escalera). Solo datos.
- **ids.ts**: todos los identificadores que comparten el script y los packs JSON: bloques, estados, ítems, entidades, partículas, sonidos, claves de dynamic properties y de `/scriptevent`. Solo datos. Si un nombre cambia acá, tiene que cambiar en el JSON del pack.
- **build.ts**: `Build`, una obra concreta. Tiene los datos que se guardan (`BuildData`: id, layout, dimensión, origen, orientación, dueño, piezas colocadas, terminada) y las operaciones: `progress()` (paso actual y contador), `place(pieza)`, `remove(pieza)`, `syncWithWorld()`, `forceStep()` para el comando skip y `destroy()` para reset. Es el centro del modelo.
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

- **piece.ts**: `Piece`, la clase base. Una pieza tiene id, paso, celdas, centro, qué consume y qué devuelve. Sabe si puede colocarse (`canPlace`), escribirse (`write`), borrarse (`erase`), si sigue en el mundo (`isIntact`), y su contorno para las marcas. Las subclases implementan tres métodos por celda: `writeCell`, `eraseCell`, `cellIsIntact`.
- **deck_piece.ts**: `DeckPiece`, base de las piezas que viven en la capa de plataforma. Implementa los tres métodos por celda a través de `DeckCell`.
- **log_piece.ts**: `LogPiece`, base de base y travesaño: consumen el tronco cargado y lo devuelven como entidad en el suelo.
- **stake.ts** `StakePiece` (paso 1), **hole.ts** `HolePiece` (2, se cuenta mirando el mundo), **post.ts** `PostPiece` (3, tres bloques de tronco más la punta con muesca), **beam.ts** `BeamPiece` (4), **lash.ts** `LashPiece` (5), **joist.ts** `JoistPiece` (6, centrada o corrida medio bloque), **ladder.ts** `LadderPiece` (7, vanilla, se cuenta mirando el mundo), **board.ts** `BoardPiece` (8, media fila; al sacarse se lleva sus clavos), **nail.ts** `NailPiece` (9, no se devuelve), **tent.ts** `TentPiece` (10, es una entidad; al armarse saca la estaca y al desarmarse la repone).

### `layouts/` (las construcciones)

- **layout.ts**: `Layout`, clase base: id, medidas, lista de piezas en orden de construcción, y consultas (`ofStep`, `byId`, `stepItem`, `stepCount`). Los textos de los pasos se buscan con el id: `scoutcamp.<id>.step.<n>`.
- **small_tent.ts**: `SmallTentLayout`, la carpa chica: declara sus `Dimensions` y arma las 36 piezas. Es el único lugar donde está la geometría de la carpa chica.
- **registry.ts**: `Layouts`, la lista de construcciones conocidas. Una obra guardada dice qué layout sigue; el plano arranca la construcción por defecto.

### `systems/` (una clase por sistema, cada una con `start()`)

- **builder.ts**: `Builder`. Uso de ítems: evento de uso en el aire y sobre bloque, elección de la pieza apuntada (la pendiente más cercana a la línea de visión), consumo de materiales, mensaje de "todavía no" o "acercate". Clic con la mano vacía en la estaca muestra el estado. Auditoría periódica y resincronización inmediata al romper o colocar bloques vanilla en celdas de una obra.
- **site_validator.ts**: `SiteValidator` decide si un lugar sirve (suelo plano, cavable, espacio libre, sin otra obra, cupo) y qué celdas molestan.
- **preview.ts**: `Preview` dibuja la huella mientras el jugador sostiene el plano y clava la estaca.
- **carry.ts**: `Carry`, el sistema del tronco largo: levantarlo del suelo, trabarlo en el casillero, soltarlo al cambiar de casillero o morir, lentitud, revalidación al reconectar.
- **breaking.ts**: `Breaking`. Intercepta la rotura de bloques: si el bloque es parte de una obra, cancela la rotura vanilla y deja que la `Build` saque la pieza entera, o avisa qué hay que sacar antes.
- **takedown.ts**: `Takedown`. Pegarle a la carpa la desarma.
- **hud.ts**: `Hud`. Barra de acción, títulos al completar un paso, festejo al terminar, dibujo de contornos con partículas.
- **debug.ts**: `Debug`. Los comandos `/scriptevent scoutcamp:kit|plan|skip|reset|status`, solo para operadores.

## Sobre `export` y `public`

`export` y `public` son dos cosas distintas que conviven:

- `public`, `private` y `protected` son visibilidad **dentro de una clase**: quién puede llamar a un método. En TypeScript todo miembro es `public` si no se dice otra cosa, por eso no se escribe.
- `export` es visibilidad **entre archivos**: sin `export`, el nombre existe solo en su archivo. Como cada clase vive en su propio archivo y otros la usan, cada clase lleva `export`. No se puede reemplazar uno por el otro.

Hoy cada archivo exporta una sola clase (y a veces un tipo o una constante de datos). No hay funciones ni constantes sueltas: todo comportamiento es un método y toda constante es un miembro estático de su clase. Los miembros públicos llevan `public` escrito, por estilo. Los imports van en una línea.
