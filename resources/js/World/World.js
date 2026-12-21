import { Vector3 } from "three";
import { createCamera } from "./components/camera.js";
import { createScene } from "./components/scene.js";
import { createSubmarine } from "./components/submarine.js";
import { PARK, PointerTarget } from "./systems/PointerTarget.js";
import { SubmarinePatrol } from "./systems/SubmarinePatrol.js";
import { FoodDropper } from "./systems/FoodDropper.js";
import { Daylight } from "./systems/Daylight.js";
import { Avatar } from "./systems/Avatar.js";
import { createDirectionalLight, createHemisphereLight } from "./components/lights.js";
import { helpers } from "./systems/helpers.js";
import { Loop } from "./systems/Loop.js";
import { Resizer } from "./systems/Resizer.js";
import { createRenderer } from "./systems/renderer.js";

/**
 * The "meta game": created once per page. It owns everything that outlives a
 * level (renderer, camera, lights, loop, input, resize) and runs one level at
 * a time (see levels/Level.js).
 *
 *   const world = new World(container);
 *   await world.loadLevel(PortfolioLevel);
 *   world.start();
 *   …
 *   world.dispose(); // frees GPU memory and every listener
 */
class World {
    /**
     * @param {HTMLElement} container
     * @param {object} [options]
     * @param {boolean} [options.debug] grid/axes helpers + click logger (?debug3d)
     * @param {number} [options.maxPixelRatio]
     * @param {() => import('three').WebGLRenderer} [options.createRenderer] injectable for tests
     * @param {(url: string) => Promise<{ scene: import('three').Object3D }>} [options.loadModel]
     *   glTF loader for level models; injectable for tests (default: GLTFLoader)
     * @param {Partial<typeof import('./systems/FoodDropper.js').FOOD_CONFIG>} [options.food]
     *   submarine food, e.g. `{ interval: 5 }` (seconds between drops; default 3)
     */
    constructor(
        container,
        { debug = false, maxPixelRatio = 1.5, createRenderer: makeRenderer = createRenderer, loadModel, food = {} } = {}
    ) {
        this.container = container;
        this.loadModel = loadModel;
        this.debug = debug;
        this.level = null;
        this.running = false;
        this.disposed = false;

        // One controller for every DOM listener this world (and its levels)
        // registers: dispose() → abort() removes them all.
        this.events = new AbortController();
        const { signal } = this.events;

        this.camera = createCamera();
        this.scene = createScene();
        this.renderer = makeRenderer();
        this.renderer.domElement.setAttribute("aria-hidden", "true");
        container.append(this.renderer.domElement);

        const light = createDirectionalLight(8);
        light.position.set(-10, 16, 0);
        this.camera.add(light);
        const hemisphere = createHemisphereLight();
        this.scene.add(this.camera, hemisphere);

        this.loop = new Loop(this.camera, this.scene, this.renderer);
        this.resizer = new Resizer(container, this.camera, this.renderer, {
            maxPixelRatio,
            signal,
            onResize: (width, height) => {
                this.level?.onResize?.(width, height);
                this.pointer?.park();
                if (!this.loop.running) this.loop.render();
            },
        });

        // Day/night from the page theme: lights, light shafts, squid glow (systems/Daylight.js).
        this.daylight = new Daylight({
            lights: { directional: light, hemisphere },
            camera: this.camera,
            signal,
            onChange: () => {
                if (this.loop.running) return;
                this.daylight.settle();
                if (this.running && !this.disposed) this.loop.render();
            },
        });
        this.scene.add(this.daylight.root);

        this.#createSubmarine(signal);
        // The visitor: a comb jelly after the pointer, always giving off plankton (systems/Avatar.js).
        this.avatar = new Avatar({ pointer: this.pointer, daylight: this.daylight });
        this.scene.add(this.avatar.root);
        // Food drops from the patrolling sub; it only runs while a level (with squids) is loaded.
        this.food = new FoodDropper({ source: this.submarineMesh, config: food });
        this.scene.add(this.food.root);

        window.addEventListener("scroll", () => this.#onScroll(), { passive: true, signal });
        document.addEventListener("visibilitychange", () => this.#syncLoop(), { signal });

        this.motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null;
        /** The visitor chose to animate anyway (a game's "play" button). */
        this.motionAllowed = false;
        /** A level holds the loop (a game's start or pause menu): still frame, no ticks. */
        this.held = false;
        this.motionQuery?.addEventListener?.("change", () => this.#syncLoop(), { signal });

        if (debug) this.#enableDebug(signal);
    }

    get viewport() {
        return { width: this.resizer.width, height: this.resizer.height };
    }

    get reducedMotion() {
        return Boolean(this.motionQuery?.matches);
    }

    /** Animate even with reduced motion: only on the visitor's explicit request (a game). */
    allowMotion() {
        this.motionAllowed = true;
        this.#syncLoop();
    }

    /**
     * Hold (or release) the loop for the current level: a game's pause.
     * The canvas keeps a still frame; unloading the level releases it.
     */
    hold(held = true) {
        this.held = Boolean(held);
        this.#syncLoop();
    }

    /**
     * Unload the current level (if any) and load a new one.
     * @param {typeof import('./levels/Level.js').Level} LevelClass
     */
    async loadLevel(LevelClass) {
        this.unloadLevel();
        const level = new LevelClass(this);
        await level.load();
        if (this.disposed) {
            level.dispose();
            return null;
        }
        this.level = level;
        this.loop.updatables = [this.pointer, this.avatar, level, this.submarine, this.food, this.daylight];
        this.daylight.setEnabled(level.config.dayNight !== false, { shafts: level.config.lightShafts !== false });
        this.avatar.setEnabled(level.config.avatar !== false);
        const submarine = level.config.submarine !== false;
        this.submarineMesh.visible = submarine;
        this.food.setPaused(!submarine);

        const { height } = level.config.camera;
        this.camera.position.set(0, height, 0);
        this.camera.lookAt(0, 0, 0);
        this.#onScroll();
        level.tick(0); // place the agents before the first frame
        this.pointer.parkSpot = level.config.pointerPark ?? PARK;
        this.pointer.park();
        this.avatar.snap();
        // Warm-up: draw the world's optional parts once even where they are hidden
        // (avatar off, night, no submarine), so their GPU objects exist from the first frame.
        const optional = [this.avatar.root, this.daylight.root, this.submarineMesh];
        const shown = optional.map((object) => object.visible);
        optional.forEach((object) => (object.visible = true));
        this.loop.render();
        optional.forEach((object, i) => (object.visible = shown[i]));
        return level;
    }

    unloadLevel() {
        if (!this.level) return;
        this.loop.updatables = [this.pointer, this.avatar, this.submarine, this.daylight];
        this.food.clear();
        this.level.dispose();
        this.level = null;
        if (this.held) {
            this.held = false;
            this.#syncLoop();
        }
    }

    start() {
        this.running = true;
        this.#syncLoop();
    }

    stop() {
        this.running = false;
        this.#syncLoop();
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        this.stop();
        this.unloadLevel();
        this.events.abort();
        this.submarine.dispose();
        this.pointer.dispose();
        this.food.dispose();
        this.daylight.dispose();
        this.avatar.dispose();
        this.loop.updatables = [];

        this.scene.traverse((object) => {
            object.geometry?.dispose?.();
            object.material?.dispose?.();
            object.dispose?.(); // lights, helpers
        });
        this.scene.clear();
        this.renderer.dispose();
        this.renderer.forceContextLoss?.();
        this.renderer.domElement.remove();
    }

    /** Animate only while started, visible, and motion is allowed. */
    #syncLoop() {
        const animate =
            this.running &&
            !this.disposed &&
            !this.held &&
            document.visibilityState !== "hidden" &&
            (!this.reducedMotion || this.motionAllowed);
        if (animate) {
            this.loop.start();
        } else {
            this.loop.stop();
            if (this.running && !this.disposed) this.loop.render(); // still frame
        }
    }

    #onScroll() {
        const scrollY = window.scrollY || 0;
        const level = this.level;
        if (!level) return;
        level.placeCamera(this.camera, scrollY);
        level.onScroll?.(scrollY);
        // Camera moved: keep the pointer target under the cursor when the loop is idle.
        if (!this.loop.running) this.pointer.tick();
        if (!this.loop.running && this.running) this.loop.render();
    }

    #createSubmarine(signal) {
        this.submarineMesh = createSubmarine();
        this.scene.add(this.submarineMesh);
        this.submarine = new SubmarinePatrol(this.submarineMesh);

        const coarseQuery = window.matchMedia?.("(pointer: coarse)") ?? null;
        const modeOf = () => (coarseQuery?.matches ? "coarse" : "fine");

        this.pointer = new PointerTarget({
            camera: this.camera,
            getRect: () => {
                const rect = this.renderer.domElement.getBoundingClientRect?.();
                if (rect?.width && rect?.height) return rect;
                return { left: 0, top: 0, width: this.resizer?.width || 0, height: this.resizer?.height || 0 };
            },
            signal,
            mode: modeOf(),
            onChange: () => {
                if (this.loop.running) return;
                this.avatar?.snap(); // nothing animates: put the jelly under the pointer
                if (this.running) this.loop.render();
            },
        });
        this.loop.updatables = [this.pointer, this.submarine];

        coarseQuery?.addEventListener?.("change", () => this.pointer.setMode(modeOf()), { signal });
    }

    #enableDebug(signal) {
        this.scene.add(helpers());
        // On document: the canvas sits behind <main> and never gets the click.
        document.addEventListener(
            "click",
            (event) => {
                const rect = this.renderer.domElement.getBoundingClientRect();
                const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
                const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
                console.info("[3d] world position", new Vector3(x, 0, y).unproject(this.camera));
            },
            { signal }
        );
        console.info("[3d] debug on", this);
    }
}

export { World };
