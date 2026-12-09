import { MathUtils } from "three";
import { Level } from "./Level.js";
import { Ecosystem } from "../ecosystem/Ecosystem.js";
import { createSourceMarkers } from "../components/sourceMarkers.js";
import { createEcosystemPanel } from "../systems/ecosystemPanel.js";
import { createLabLabels } from "../systems/labLabels.js";

/** Longest simulated step; bigger deltas (time scale) are split into substeps. */
const MAX_STEP = 1 / 20;
const MAX_SUBSTEPS = 24;
/** Seconds between panel refreshes. */
const PANEL_EVERY = 0.25;
/** Label colours per source kind (same as the markers) and for squids. */
const LABEL_COLORS = { plant: "#35e0c2", predator: "#ff2a3d", drift: "#cfe8ff", avatar: "#fff2b0", squid: "#ffc030" };

/**
 * The ecosystem lab (`/{locale}/lab`, local only): the E0 simulation
 * (ecosystem/Ecosystem.js) driving the real squids, with placeholder dots for
 * the food sources and a calibration panel. Other pages keep their own levels
 * until the rules are calibrated here.
 *
 * The sim decides; Yuka moves. Each step the level copies the vehicles'
 * positions into the sim, steps it, then points every live squid at its
 * `target` at its `speed` (setFood). Dead squids are hidden, never removed:
 * the level creates all 10 slots once.
 */
class LabLevel extends Level {
    static id = "lab";

    static config = {
        ...Level.config,
        pathColor: "#301770",
        showPath: false,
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
        /** The sub's pellets are not part of the sim yet. */
        food: null,
        ecosystem: { seed: 1, config: {} },
        /** Sources along the page; z grows as the visitor scrolls (camera z = scrollY × 0.03). */
        plants: [
            { x: 24, z: -12 },
            { x: -26, z: 14 },
            { x: 22, z: 48 },
            { x: -20, z: 80 },
            { x: 26, z: 112 },
        ],
        predators: [
            { x: -36, z: -26 },
            { x: 38, z: 30 },
            { x: -38, z: 62 },
            { x: 36, z: 96 },
        ],
        /** Nests (end-of-cycle hatching); E6 will add one per page third. */
        nest: { x: 0, z: 0 },
    };

    async load() {
        await super.load();
        this.path.lines.visible = this.config.showPath;
        this.timeScale = 1;
        this.sincePanel = PANEL_EVERY;

        // The comb jelly (World's Avatar) is the avatar source; no extra dot for it.
        this.markers = createSourceMarkers({ showAvatar: this.config.avatar === false });
        this.root.add(this.markers.group);
        this.disposables.push(this.markers);

        this.#startEcosystem(this.config.ecosystem.seed, this.config.ecosystem.config);

        // The sub's pellets aren't part of the sim yet: stop them here, restore on dispose.
        const food = this.world.food;
        if (food) {
            const interval = food.config.interval;
            food.config.interval = 0;
            food.clear();
            this.disposables.push({ dispose: () => (food.config.interval = interval) });
        }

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
                    this.#startEcosystem(seed, this.eco.config);
                    this.panel.syncSliders();
                },
                onMaxAlive: (count) => this.eco.setMaxAlive(count),
            });
            document.body.append(this.panel.element);
            this.disposables.push(this.panel);

            this.labels = createLabLabels({ camera: this.world.camera });
            document.body.append(this.labels.element);
            this.disposables.push(this.labels);
        }
        // For the console: window.__lab.eco is the running simulation.
        if (typeof window !== "undefined") {
            window.__lab = this;
            this.disposables.push({ dispose: () => window.__lab === this && delete window.__lab });
        }
    }

    /** A fresh simulation (same rules object kept, so slider changes survive a restart). */
    #startEcosystem(seed, config) {
        const pointer = this.focus ?? { x: 0, z: 0 };
        this.eco = new Ecosystem({ seed, config, avatar: { x: pointer.x, z: pointer.z } });
        for (const plant of this.config.plants) this.eco.addSource({ kind: "plant", ...plant });
        for (const predator of this.config.predators) this.eco.addSource({ kind: "predator", ...predator });
        this.eco.setNest(this.config.nest.x, this.config.nest.z);
        this.#syncVehicles(true);
        this.markers.update(this.eco.sources);
    }

    /** Show/hide squids to match the sim; a squid that (re)appears starts at the sim's position. */
    #syncVehicles(force = false) {
        this.vehicles.forEach((vehicle, i) => {
            const squid = this.eco.squids[i];
            const mesh = vehicle._renderComponent;
            const alive = Boolean(squid?.alive);
            if (alive && (force || !vehicle.active)) {
                vehicle.position.set(squid.x, 0, squid.z);
                vehicle.velocity.set(0, 0, 0);
                vehicle.rotation.fromEuler(0, MathUtils.randFloat(0, Math.PI * 2), 0);
            }
            vehicle.active = alive;
            mesh.visible = alive;
            if (!alive) mesh.matrix.identity(); // no stale pose if shown again before the next sync
        });
    }

    /** The part of the y = 0 plane the camera sees (it looks straight down). */
    #viewRect() {
        const camera = this.world.camera;
        const halfH = camera.position.y * Math.tan(MathUtils.degToRad(camera.fov / 2));
        const halfW = halfH * (camera.aspect || 1);
        return {
            minX: camera.position.x - halfW,
            maxX: camera.position.x + halfW,
            minZ: camera.position.z - halfH,
            maxZ: camera.position.z + halfH,
        };
    }

    tick(delta) {
        const scaled = delta * this.timeScale;
        const substeps = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(scaled / MAX_STEP)));
        const dt = scaled / substeps;
        const focus = this.focus; // the comb jelly
        if (focus) this.eco.setAvatar(focus.x, focus.z);
        this.eco.setView(this.#viewRect());

        if (dt > 0) {
            for (let n = 0; n < substeps; n++) {
                this.vehicles.forEach((vehicle, i) => {
                    const squid = this.eco.squids[i];
                    if (squid?.alive && vehicle.active) {
                        squid.x = vehicle.position.x;
                        squid.z = vehicle.position.z;
                    }
                });
                for (const event of this.eco.step(dt)) this.#log(event);
                this.#syncVehicles();
                this.vehicles.forEach((vehicle, i) => {
                    const squid = this.eco.squids[i];
                    if (squid?.alive) vehicle.stateController.setFood(squid.target, { speedBoost: squid.speed });
                });
                this.entityManager.update(dt);
            }
        } else {
            this.#syncVehicles();
            this.entityManager.update(0);
        }
        this.updateSwim(scaled);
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

    /** No scatter on scroll here: the sim decides everything. */
    onScroll() {}

    dispose() {
        super.dispose();
        this.eco = null;
        this.panel = null;
        this.labels = null;
    }
}

export { LabLevel };
