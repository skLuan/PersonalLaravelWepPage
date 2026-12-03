# Submarino controlado por puntero/dedo sobre los squids

## Rama
`git switch -c feature/submarine` desde la rama actual de los squids (el usuario la crea; bash git mutante requiere confirmación).

## Contexto (verificado en el código)
- `resources/js/World/World.js`: es dueño de la cámara, de los listeners (`this.events` AbortController) y del loop. El canvas está **detrás de `<main>`**, así que nunca recibe eventos → los listeners van en `document`/`window` (igual que el modo debug).
- Cámara cenital: `position (0, height=120, z=scrollY*0.03)`, mira hacia abajo. Los squids nadan en el plano y=0.
- Proyección pantalla→mundo: raycast desde la cámara contra el plano `y = SUB_Y` (THREE.Plane + Raycaster).
- No hay modelo de submarino en `public/3d_meshes` → se usa un **submarino procedural** (cápsula + torre + hélice, primitivas de three) con opción de `model.url` futura.

## Decisiones
- El submarino vive en `World` (meta‑juego, persiste entre niveles), módulo nuevo `components/submarine.js` + `systems/SubmarineController.js`.
- Altura `SUB_Y = 8` (encima de los squids, y=0; sale visualmente más grande por perspectiva).
- Movimiento suavizado: lerp exponencial hacia el objetivo (`1 - exp(-delta*6)`), y gira (yaw) hacia la dirección del movimiento; leve balanceo.
- Modo según `matchMedia("(pointer: coarse)")` (re-evaluado con listener `change`):
  - **Desktop (fine)**: `pointermove` en `document` fija el objetivo XY de pantalla. Sin clic, no bloquea la página. Al salir el mouse de la ventana se queda donde estaba.
  - **Mobile (coarse)**: el sub está "estacionado" en la esquina inferior derecha (margen ~15% del viewport, recalculado en resize/scroll porque la cámara se mueve con el scroll). Como el canvas no recibe toques, se añade un **handle DOM** transparente (`<button aria-label="Submarino">`, `position:fixed`, ~64px, `z-index` alto, `touch-action:none`) que sigue la posición proyectada del sub. `pointerdown` sobre el handle → `setPointerCapture`, arrastre mueve sub y handle; `pointerup/cancel` → se queda donde se soltó (no vuelve a la esquina, salvo en resize). El resto de la página hace scroll normal.
- La posición objetivo se guarda en **coordenadas de pantalla** y se reproyecta cada frame, así el sub queda fijo bajo el cursor/dedo aunque se haga scroll.
- `prefers-reduced-motion`: el sub se coloca directo sin lerp (el loop ya está parado; renderizar en cada evento).
- Opcional (fuera de alcance inicial): los squids huyen del sub (FleeBehavior de Yuka).

## Tareas
1. `components/submarine.js`: `createSubmarine({ color })` → Group (CapsuleGeometry casco rotado a +Z, Cylinder torre, aleta) + `dispose()`.
2. `systems/SubmarineController.js`: recibe `{ camera, submarine, container, signal, mode }`; métodos `setScreenTarget(x,y)`, `park(viewport)`, `tick(delta)` (reproyección + lerp + yaw), `syncHandle()` (mobile: `handle.style.transform` con la posición proyectada vía `Vector3.project`).
3. `World.js`: crear sub y controller en el constructor, añadirlo a la escena, agregar el controller a `loop.updatables` junto al nivel (`[level, this.submarine]` en `loadLevel`; también tick cuando no hay nivel), park en `onResize`, eliminar handle en `dispose()` (el abort ya quita listeners).
4. CSS del handle en `resources/sass/app.scss` (`.submarine-handle`, oculto con `@media (pointer: fine)`).
5. Tests vitest en `tests/js/unit/submarineController.test.js` (patrón de `squidModel.test.js`): proyección pantalla→plano en el centro da (0,SUB_Y,camZ); park en esquina; drag con pointer events simulados mueve el objetivo; dispose quita el handle.

## Riesgos
- Handle encima de contenido clicable en la esquina en mobile → tamaño pequeño, esquina inferior derecha, comprobar que no tape botones (p. ej. back-to-top).
- `pointermove` en cada frame: solo guarda coordenadas, el trabajo va en `tick`.

## Validación
- `npm run test` (vitest) y `npm run build`.
- Manual: desktop el sub sigue al mouse y se mantiene bajo el cursor al hacer scroll; DevTools modo móvil: sub en esquina, se arrastra con el dedo, scroll de página intacto fuera del handle; cambiar de nivel (portfolio/blog) no duplica el sub.
