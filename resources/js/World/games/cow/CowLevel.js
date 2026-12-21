import { Level } from "../../levels/Level.js";
import { CowGame } from "./CowGame.js";
import { CowSound } from "./audio.js";
import { CowMenu } from "./menu.js";
import { createHerd, createPasture, createPoopPiles, createUfo } from "./meshes.js";

/** Keyboard flight, in screen pixels per second. */
const KEY_SPEED = 420;
const MOVE_KEYS = {
    KeyW: [0, -1],
    ArrowUp: [0, -1],
    KeyA: [-1, 0],
    ArrowLeft: [-1, 0],
    KeyS: [0, 1],
    ArrowDown: [0, 1],
    KeyD: [1, 0],
    ArrowRight: [1, 0],
};
/** Presses on these don't fire the beam (links, buttons, the HTML menu…). */
const UI = "a, button, input, select, textarea, label, summary, nav, header, footer, [data-cow-ui]";
/**
 * The camera keeps at least this much of the field in view (half sizes, world
 * units); portrait screens (phones) settle for a narrower field.
 */
const VIEW = { halfWidth: 38, portraitHalfWidth: 22, halfHeight: 30, tilt: 0.38, min: 60, max: 190 };
/** Share of the canvas height kept free at the far (top) edge of the field. */
const FAR_MARGIN = 0.04;
/** Energy at or below this blinks the UFO's lights pink. */
const LOW_ENERGY = 0.2;

/**
 * Project Cow (`/{locale}/project-cow`, docs/project-cow.md): a game on the
 * site's engine. Cows graze and poop; the visitor is a UFO that follows the
 * pointer, makes noise when it moves, beams poop up for energy and abducts
 * cows with a held click / held touch (or Space).
 *
 * The rules live in CowGame (no three.js, ADR 0002); this level draws them,
 * plays them (CowSound, ADR 0004), reads the input and drives the page's menu
 * (CowMenu, ADR 0008). It hides the World's submarine and comb jelly, and
 * tilts the camera (placeCamera).
 *
 * States: `intro` (start screen, loop held) → `playing` ⇄ `paused` (menu,
 * loop held). Without a menu on the page it plays at once, and the first
 * press starts the sound and, with reduced motion, the loop (ADR 0006).
 * Only the mute choice is saved.
 */
class CowLevel extends Level {
    static id = "cow";

    static config = {
        ...Level.config,
        avatar: false,
        submarine: false,
        lightShafts: false,
        food: null,
        squids: { ...Level.config.squids, count: 0 },
        pointerPark: { x: 0.5, y: 0.55 },
        camera: { height: 60, scrollFactor: 0 },
        /** CowGame options: `{ seed, config }` (config overrides COW_CONFIG). */
        game: { seed: 7, config: {} },
        /** CowSound options (tests pass `{ createContext }`). */
        sound: {},
    };

    async load() {
        this.rounds = 0;
        this.game = this.#newGame();
        const rules = this.game.config;

        this.pasture = createPasture(this.game.patches);
        this.herd = createHerd(this.game.cows.length, rules.cow.length);
        this.piles = createPoopPiles(this.game.poops.length);
        this.ufo = createUfo({ y: rules.ufo.y, beamRadius: rules.beam.radius, lowEnergy: LOW_ENERGY });
        this.root.add(this.pasture.group, this.herd.group, this.piles.mesh, this.ufo.group);
        this.disposables.push(this.pasture, this.herd, this.piles, this.ufo);

        this.sound = new CowSound(this.config.sound);
        this.disposables.push(this.sound);
        this.started = false;
        this.pressed = { pointer: false, touch: false, key: false };
        this.keys = new Set();
        this.boundsDirty = true;
        this.events = new AbortController();
        this.disposables.push({ dispose: () => this.events.abort() });

        this.state = "playing";
        this.menu = null;
        if (typeof document !== "undefined") {
            this.menu = CowMenu.find(document, {
                signal: this.events.signal,
                onPlay: () => this.play(),
                onPause: () => this.pause(),
                onRestart: () => this.restart(),
                onSound: () => this.toggleSound(),
            });
            this.#listen(document);
        }
        if (this.menu) {
            this.state = "intro";
            this.world.hold(true);
            this.menu.setSound(!this.sound.muted);
            this.menu.open("intro", { focus: false });
        }
        // For the console: window.__cow.game is the running game.
        if (typeof window !== "undefined") {
            window.__cow = this;
            this.disposables.push({ dispose: () => window.__cow === this && delete window.__cow });
        }
        this.#draw(0);
        this.world.scene.add(this.root);
    }

    /** Is the beam button held (mouse, touch or Space)? */
    get beamHeld() {
        return this.pressed.pointer || this.pressed.touch || this.pressed.key;
    }

    get playing() {
        return this.state === "playing";
    }

    /** Start or resume: closes the menu, releases the loop, starts the sound (a user gesture). */
    play() {
        this.state = "playing";
        this.#begin();
        this.menu?.close();
        this.world.hold(false);
    }

    /** Hold the loop and open the menu with the score. */
    pause() {
        if (!this.playing || !this.menu) return;
        this.state = "paused";
        this.#release();
        this.sound.suspend();
        this.world.hold(true);
        this.menu.open("paused", { score: this.game.score });
    }

    /** A new round (next seed: another pasture), then play. */
    restart() {
        this.rounds++;
        this.game = this.#newGame();
        this.boundsDirty = true;
        this.#measure();
        this.#draw(0);
        this.play();
    }

    toggleSound() {
        const muted = this.sound.toggleMute();
        this.menu?.setSound(!muted);
        return !muted;
    }

    /** A tilted view that keeps the whole field on screen, phones included. */
    placeCamera(camera) {
        const aspect = camera.aspect || 1;
        const tan = Math.tan((camera.fov * Math.PI) / 360);
        const halfWidth = aspect < 1 ? VIEW.portraitHalfWidth : VIEW.halfWidth;
        const distance = Math.min(VIEW.max, Math.max(VIEW.min, VIEW.halfHeight / tan, halfWidth / (tan * aspect)));
        camera.position.set(0, distance * Math.cos(VIEW.tilt), distance * Math.sin(VIEW.tilt));
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
        this.boundsDirty = true;
    }

    onScroll() {}

    onResize() {
        this.placeCamera(this.world.camera);
    }

    tick(delta) {
        if (this.boundsDirty) this.#measure();
        this.#flyWithKeys(delta);
        const target = this.world.pointer?.target ?? null;
        const events = this.game.step(delta, { target, pressed: this.beamHeld });
        for (const event of events) this.sound.play(event);
        this.sound.update(this.game, delta);
        this.#draw(delta);
    }

    #newGame() {
        const { seed, config } = this.config.game;
        return new CowGame({ seed: seed + this.rounds, config });
    }

    /** The playable rect: the part of the ground the canvas shows, minus a thin band at the far edge. */
    #measure() {
        const pointer = this.world.pointer;
        const rect = pointer?.getRect();
        if (!rect?.width || !rect?.height) return;
        const { left, top, width, height } = rect;
        const far = pointer.project(left + width / 2, top + height * FAR_MARGIN);
        const near = pointer.project(left + width / 2, top + height);
        // The near edge is the narrowest (perspective): its corners bound x.
        const nearLeft = pointer.project(left, top + height);
        if (!far || !near || !nearLeft) return;
        const halfWidth = Math.abs(nearLeft.x - near.x);
        this.game.setBounds({ minX: -halfWidth, maxX: halfWidth, minZ: far.z, maxZ: near.z });
        this.boundsDirty = false;
    }

    #draw(delta) {
        const game = this.game;
        const { ufo } = game;
        const time = game.time;
        const lifting = Boolean(game.holding);

        game.cows.forEach((cow, i) => {
            const gone = cow.state === "gone";
            const walking = cow.state === "walk" || cow.state === "flee" ? 1 : 0;
            const step = Math.sin(time * (cow.state === "flee" ? 16 : 7) + i * 1.7);
            const height = cow.lift * (ufo.y - 3.5);
            const struggle = cow.lift > 0 ? Math.sin(time * 14 + i) * 0.35 : 0;
            this.herd.set(i, {
                x: cow.x,
                y: height + walking * Math.abs(step) * 0.15,
                z: cow.z,
                heading: cow.heading + (cow.lift > 0 ? cow.lift * 2.5 : 0),
                roll: walking * step * 0.06 + struggle,
                pitch: struggle * 0.5,
                visible: !gone,
                tint: cow.tint,
                mark: cow.state === "flee" || cow.lift > 0 ? 1 : Math.min(1, Math.max(0, (cow.fear - 0.25) * 3)),
            });
        });
        this.herd.update();
        this.pasture.update(game.patches);
        this.piles.update(game.poops, { ufoY: ufo.y, lifetime: game.config.poop.lifetime });
        this.ufo.update(
            {
                x: ufo.x,
                z: ufo.z,
                vx: ufo.vx,
                vz: ufo.vz,
                beam: ufo.beam,
                lifting,
                noiseRadius: game.noiseRadius,
                noise: ufo.noise,
                time,
                energy: ufo.energy,
            },
            delta
        );
    }

    /** A user gesture: unlocks sound (again, for Safari); with reduced motion it starts the loop. */
    #begin() {
        if (!this.started) {
            this.started = true;
            if (this.world.reducedMotion) this.world.allowMotion?.();
        }
        if (!this.sound.running) this.sound.start();
    }

    /** Let go of every held input (pause, blur). */
    #release() {
        this.pressed = { pointer: false, touch: false, key: false };
        this.keys.clear();
    }

    /** Held mouse button / touch / Space = beam. W A S D or arrows fly. M mutes. Esc / P pause. */
    #listen(doc) {
        const signal = this.events.signal;
        const onUi = (event) => Boolean(event.target?.closest?.(UI));
        const typing = (event) => event.target?.closest?.("input, textarea, select, [contenteditable]");

        doc.addEventListener(
            "pointerdown",
            (event) => {
                if (!this.playing || event.pointerType === "touch" || event.button !== 0 || onUi(event)) return;
                this.#begin();
                this.pressed.pointer = true;
            },
            { signal }
        );
        const release = () => (this.pressed.pointer = false);
        doc.addEventListener("pointerup", release, { signal });
        doc.addEventListener("pointercancel", release, { signal });

        doc.addEventListener(
            "touchstart",
            (event) => {
                if (!this.playing || onUi(event)) return;
                this.#begin();
                this.pressed.touch = true;
            },
            { passive: true, signal }
        );
        const lift = (event) => (this.pressed.touch = event.touches.length > 0);
        doc.addEventListener("touchend", lift, { passive: true, signal });
        doc.addEventListener("touchcancel", lift, { passive: true, signal });

        doc.addEventListener(
            "keydown",
            (event) => {
                if (typing(event) || event.ctrlKey || event.metaKey || event.altKey) return;
                if ((event.code === "Escape" || event.code === "KeyP") && !event.repeat && this.menu) {
                    if (this.playing) this.pause();
                    else if (this.state === "paused") this.play();
                    else return;
                    event.preventDefault();
                } else if (event.code === "KeyM" && !event.repeat) {
                    if (this.playing) this.#begin();
                    this.toggleSound();
                } else if (!this.playing) {
                    // The menu is open: Space and arrows work its buttons and scroll it.
                } else if (event.code === "Space") {
                    event.preventDefault(); // no page scroll, no click on a focused button
                    this.#begin();
                    this.pressed.key = true;
                } else if (MOVE_KEYS[event.code]) {
                    event.preventDefault();
                    this.#begin();
                    this.keys.add(event.code);
                }
            },
            { signal }
        );
        doc.addEventListener(
            "keyup",
            (event) => {
                if (event.code === "Space") {
                    if (this.playing && !typing(event)) event.preventDefault();
                    this.pressed.key = false;
                }
                this.keys.delete(event.code);
            },
            { signal }
        );
        // Leaving the tab or the window pauses (with a menu) and stops the hum.
        doc.addEventListener(
            "visibilitychange",
            () => {
                if (doc.visibilityState === "hidden") {
                    this.pause();
                    this.sound.suspend();
                } else if (this.started && this.playing) {
                    this.sound.start();
                }
            },
            { signal }
        );
        doc.defaultView?.addEventListener(
            "blur",
            () => {
                this.#release();
                this.pause();
            },
            { signal }
        );
    }

    #flyWithKeys(delta) {
        if (!this.keys.size || !this.world.pointer) return;
        let dx = 0;
        let dy = 0;
        for (const code of this.keys) {
            dx += MOVE_KEYS[code][0];
            dy += MOVE_KEYS[code][1];
        }
        const length = Math.hypot(dx, dy);
        if (!length) return;
        const step = (KEY_SPEED * delta) / length;
        this.world.pointer.moveScreenBy(dx * step, dy * step);
    }

    dispose() {
        super.dispose();
        this.menu = null;
        this.game = null;
        this.sound = null;
    }
}

export { CowLevel };
