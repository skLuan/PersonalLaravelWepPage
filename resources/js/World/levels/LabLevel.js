import { Level } from "./Level.js";
import { LURES } from "./HomeLevel.js";
import { createSourceMarkers } from "../components/sourceMarkers.js";
import { createEcosystemPanel } from "../systems/ecosystemPanel.js";
import { createLabLabels } from "../systems/labLabels.js";
import { createMusicPanel } from "../systems/musicPanel.js";
import { MusicReactor } from "../systems/MusicReactor.js";

/** Seconds between panel refreshes. */
const PANEL_EVERY = 0.25;
/** W A S D speed of the held jelly, in screen pixels per second. */
const MOVE_SPEED = 380;
/** Key → screen direction while the jelly is held. */
const MOVE_KEYS = { KeyW: [0, -1], KeyA: [-1, 0], KeyS: [0, 1], KeyD: [1, 0] };
/** Label colours per source kind (same as the markers) and for squids. */
const LABEL_COLORS = {
    plant: "#35e0c2",
    predator: "#ff2a3d",
    pellet: "#ffd27a",
    drift: "#cfe8ff",
    avatar: "#fff2b0",
    squid: "#ffc030",
};

/**
 * The ecosystem lab (`/{locale}/lab`, public, noindex): the same sea as home
 * and blog (EcosystemDriver; plants and lures all the way down the page, the
 * sub's path, La Fosa's sound) with a debug layer on top: source dots, food
 * and squid labels, the calibration panel and an event log. "debug off"
 * hides all of it to watch the plain scene.
 *
 * Music mode (bottom left, systems/musicPanel.js): a song, a line in or MIDI
 * moves the school (systems/MusicReactor.js) and sets the sound's tempo and
 * key. The sim's rules don't change.
 *
 * Space (outside text fields) holds the jelly: the pointer no longer moves it,
 * and W A S D do instead, so the panel can be used without dragging the
 * school along.
 *
 * A demo to play with rules: nothing is saved (a reload starts from the
 * defaults in ecosystem/Ecosystem.js; "copy rules" puts them on the clipboard).
 */
class LabLevel extends Level {
    static id = "lab";

    static config = {
        ...Level.config,
        pathColor: "#DC105F",
        showPath: true,
        // The submarine's patrol: a wide loop through the middle of the page.
        waypoints: [
            { x: -45, y: 0, z: -20 },
            { x: 45, y: 0, z: 10 },
            { x: 40, y: 0, z: 90 },
            { x: -40, y: 0, z: 70 },
        ],
        narrowWaypoints: null,
        pointerPark: { x: 0.5, y: 0.45 },
        squids: { ...Level.config.squids, count: 10 },
        food: null,
        /**
         * As on home: plants every 36 units and lures every 90 down the whole
         * page (z grows as the visitor scrolls: camera z = scrollY × 0.03; fx =
         * share of the half width). No absence: nothing is saved here.
         */
        ecosystem: {
            seed: 1,
            rules: {},
            plants: { from: -12, every: 36, fx: [0.45, -0.5] },
            predators: { from: -26, every: LURES.every, fx: LURES.fx },
            /** Where eggs hatch until a cycle ends (then: under the middle of the view, systems/Hatchery.js). */
            nest: { x: 0, z: 0 },
            pellets: true,
            persist: false, // a demo: the visitor's school stays as it was
            publish: true, // …but La Fosa's sound plays this one
        },
    };

    async load() {
        await super.load();
        this.path.lines.visible = this.config.showPath;
        this.timeScale = 1;
        this.sincePanel = PANEL_EVERY;
        this.debug = true;

        // The comb jelly (World's Avatar) is the avatar source; no extra dot for it.
        this.markers = createSourceMarkers({ capacity: { plant: 32, predator: 32, drift: 24 }, showAvatar: this.config.avatar === false });
        this.root.add(this.markers.group);
        this.disposables.push(this.markers);
        this.markers.update(this.eco.sources);

        const pointer = this.world.pointer;
        this.held = false;
        this.keys = new Set();
        this.disposables.push({ dispose: () => pointer && (pointer.held = false) });

        this.events = new AbortController();
        this.disposables.push({ dispose: () => this.events.abort() });
        if (typeof document !== "undefined") {
            this.panel = createEcosystemPanel({
                getEco: () => this.eco,
                signal: this.events.signal,
                onTimeScale: (scale) => {
                    this.timeScale = scale;
                },
                onRestart: (seed) => {
                    this.ecosystem.start(seed, this.eco.config);
                    this.panel.syncSliders();
                },
                onMaxAlive: (count) => this.eco.setMaxAlive(count),
                onHold: (held) => this.setHeld(held),
                onDebug: (on) => this.setDebug(on),
            });
            document.body.append(this.panel.element, this.panel.logElement, this.panel.reopen);
            this.disposables.push(this.panel);

            this.#listenToKeys(document);

            this.labels = createLabLabels({ camera: this.world.camera });
            document.body.append(this.labels.element);
            this.disposables.push(this.labels);

            this.reactor = new MusicReactor(this);
            this.disposables.push(this.reactor);
            this.music = createMusicPanel({
                signal: this.events.signal,
                onIntensity: (value) => (this.reactor.intensity = value),
                onTimeScale: (scale) => (this.timeScale = scale),
                onNote: (note) => this.reactor.feed(note),
            });
            document.body.append(this.music.element);
            this.disposables.push(this.music);
        }
        // For the console: window.__lab.eco is the running simulation.
        if (typeof window !== "undefined") {
            window.__lab = this;
            this.disposables.push({ dispose: () => window.__lab === this && delete window.__lab });
        }
    }

    /** Hold (decouple) the jelly: pointer input ignored, W A S D move it. */
    setHeld(held) {
        this.held = held;
        if (this.world.pointer) this.world.pointer.held = held;
        if (!held) this.keys.clear();
        this.panel?.setHeld(held);
    }

    /** Space toggles the hold, W A S D steer while held. Text fields keep their keys. */
    #listenToKeys(doc) {
        const signal = this.events.signal;
        const typing = (event) => event.target?.closest?.("input, textarea, select, [contenteditable]");
        doc.addEventListener(
            "keydown",
            (event) => {
                if (typing(event) || event.ctrlKey || event.metaKey || event.altKey) return;
                if (event.code === "Space") {
                    event.preventDefault(); // no page scroll, no click on a focused button
                    if (!event.repeat) this.setHeld(!this.held);
                } else if (this.held && MOVE_KEYS[event.code]) {
                    event.preventDefault();
                    this.keys.add(event.code);
                }
            },
            { signal }
        );
        doc.addEventListener(
            "keyup",
            (event) => {
                if (event.code === "Space" && !typing(event)) event.preventDefault(); // a focused button clicks on keyup
                this.keys.delete(event.code);
            },
            { signal }
        );
        doc.defaultView?.addEventListener("blur", () => this.keys.clear(), { signal });
    }

    /** Move the held jelly with the keys down (real time, not the sim's time scale). */
    #moveHeld(delta) {
        if (!this.held || !this.keys.size || !this.world.pointer) return;
        let dx = 0;
        let dy = 0;
        for (const code of this.keys) {
            dx += MOVE_KEYS[code][0];
            dy += MOVE_KEYS[code][1];
        }
        const length = Math.hypot(dx, dy);
        if (!length) return;
        const step = (MOVE_SPEED * delta) / length;
        this.world.pointer.moveScreenBy(dx * step, dy * step);
    }

    /** Debug layer on/off: dots, labels, panel and log. The sim keeps running. */
    setDebug(on) {
        this.debug = on;
        this.markers.group.visible = on;
        this.labels?.element.style.setProperty("display", on ? "" : "none");
        this.panel?.setDebug(on);
        this.music?.setDebug(on);
    }

    tick(delta) {
        this.#moveHeld(delta);
        for (const event of this.ecosystem.tick(delta, this.timeScale)) this.#log(event);
        this.updateSwim(delta * this.timeScale);
        if (this.music) {
            this.reactor.setFrame(this.music.read(performance.now() / 1000));
            this.reactor.apply(delta);
        }
        if (!this.debug) return;
        this.markers.update(this.eco.sources);
        this.#updateLabels();

        this.sincePanel += delta;
        if (this.panel && this.sincePanel >= PANEL_EVERY) {
            this.sincePanel = 0;
            this.panel.update(this.timeScale);
        }
    }

    /** Food left on every source, a number on every squid (1-based, as in the panel). */
    #updateLabels() {
        const labels = this.labels;
        if (!labels) return;
        labels.begin();
        for (const source of this.eco.sources) {
            if (source.kind === "drift") continue;
            const below = source.kind === "avatar" ? 26 : 0; // under the jelly, not on it
            labels.add(source.x, source.z, source.amount.toFixed(1), LABEL_COLORS[source.kind], below);
        }
        this.vehicles.forEach((vehicle, i) => {
            if (!vehicle.active) return;
            labels.add(vehicle.position.x, vehicle.position.z, String(i + 1), LABEL_COLORS.squid, -16);
        });
        labels.end();
    }

    #log(event) {
        if (!this.panel) return;
        const who = event.squid ? ` #${event.squid.id + 1}` : "";
        const gen = event.generation ? ` gen ${event.generation}` : "";
        this.panel.log(`${Math.round(this.eco.time)}s ${event.type}${who}${gen}`);
    }

    dispose() {
        super.dispose();
        this.panel = null;
        this.labels = null;
        this.music = null;
        this.reactor = null;
    }
}

export { LabLevel };
