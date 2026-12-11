import { MathUtils, Matrix4 } from "three";
import { Ecosystem } from "../ecosystem/Ecosystem.js";
import { createPlanktonEmitter } from "../components/planktonEmitter.js";
import { createGlowPlants } from "../components/glowPlant.js";

/** Longest simulated step; bigger deltas (time scale) are split into substeps. */
const MAX_STEP = 1 / 20;
const MAX_SUBSTEPS = 24;
/** A starved squid sinks into the dark this long (s), this far (units). */
const SINK = { duration: 2.6, depth: 14 };
/** Seconds between checks of the page length (plants along the page). */
const PAGE_CHECK_EVERY = 1;
/** Plankton particles shown per unit of food a source holds. */
const PARTICLES_PER_FOOD = 20;

/** The look of each source kind's plankton cloud. */
const CLOUDS = {
    plant: { count: 600, colors: { dark: "#7fffd8", light: "#11806f" }, size: 5, speed: [0.1, 0.5], spread: 1 },
    predator: { count: 64, colors: { dark: "#ff6b7a", light: "#c4122f" }, size: 4, speed: [0.05, 0.3], spread: 0.6 },
    drift: { count: 160, colors: { dark: "#cfe8ff", light: "#3a6f96" }, size: 3, speed: [0.05, 0.3], spread: 1 },
};

/**
 * Runs the ecosystem (ecosystem/Ecosystem.js) for a level: the sim decides,
 * Yuka moves. Every step it copies the squids' positions into the sim, steps
 * it, and points each live squid at its `target` at its `speed`. Dead squids
 * are hidden, never removed.
 *
 * Also bridges the submarine's pellets in as `pellet` sources, keeps plant and
 * predator positions inside the view's width (`fx` = fraction of the half
 * width, so they fit on phones), draws the plants (glowPlant.js) and the
 * plankton each source holds, lets starved squids sink away, and tells the
 * comb jelly how much of its plankton is left.
 *
 * `plants` is a list of `{ fx, z }` or a pattern `{ from, every, fx: [...] }`:
 * one plant every `every` units from `from` to the end of the page (re-checked
 * every second, so plants follow the page's real length).
 *
 * Used by the lab (with its debug UI) and by home and blog (config.ecosystem).
 */
class EcosystemDriver {
    /**
     * @param {import('../levels/Level.js').Level} level
     * @param {object} options
     * @param {number} [options.seed]
     * @param {object} [options.rules] overrides of ECOSYSTEM_CONFIG
     * @param {{ fx?: number, x?: number, z: number }[] | { from: number, every: number, fx: number[] }} [options.plants]
     * @param {{ fx?: number, x?: number, z: number }[]} [options.predators]
     * @param {{ x: number, z: number } | null} [options.nest]
     * @param {boolean} [options.pellets] bridge the sub's pellets in
     */
    constructor(level, { seed = 1, rules = {}, plants = [], predators = [], nest = null, pellets = true } = {}) {
        this.level = level;
        this.world = level.world;
        this.plantPattern = Array.isArray(plants) ? null : plants;
        this.layoutSpec = { plants: this.plantPattern ? [] : plants, predators, nest };
        this.pellets = pellets;
        this.pelletSources = new Map();
        this.owed = new Map();
        /** Starved squids on their way down: vehicle → { t, start: Matrix4 }. */
        this.sinking = new Map();
        this.sinkStarts = new Map(); // one Matrix4 per vehicle, made on its first death
        this.sinkMatrix = new Matrix4();
        this.sincePageCheck = 0;

        const hasPlants = Boolean(this.plantPattern) || plants.length > 0;
        this.plants = hasPlants ? createGlowPlants() : null;
        if (this.plants) level.root.add(this.plants.mesh);

        this.clouds = {};
        for (const [kind, look] of Object.entries(CLOUDS)) {
            if (kind === "plant" && !hasPlants) continue;
            if (kind === "predator" && !predators.length) continue;
            const cloud = createPlanktonEmitter({ rate: 0, seed: kind.length * 31, ...look });
            cloud.spread = look.spread;
            level.root.add(cloud.points);
            this.clouds[kind] = cloud;
        }
        this.start(seed, rules);
    }

    /**
     * A fresh simulation. `rules` is either partial overrides of
     * ECOSYSTEM_CONFIG or a whole config (the old `eco.config`, so rules
     * changed in the lab survive a restart: the same object is kept).
     */
    start(seed, rules = {}) {
        const focus = this.level.focus ?? { x: 0, z: 0 };
        const slots = this.level.vehicles.length; // never more squids than the level made
        const whole = Boolean(rules.sources && rules.hunger);
        let config = rules;
        if (whole) rules.population.slots = Math.min(rules.population.slots, slots);
        else config = { ...rules, population: { ...rules.population, slots: Math.min(rules.population?.slots ?? slots, slots) } };
        this.eco = new Ecosystem({ seed, config, avatar: { x: focus.x, z: focus.z } });
        if (whole) this.eco.config = rules;
        this.placed = [];
        this.sinking.clear();
        if (this.plantPattern) this.layoutSpec.plants = this.#patternPlants();
        for (const spec of this.layoutSpec.plants) this.placed.push([this.eco.addSource({ kind: "plant", x: 0, z: spec.z }), spec]);
        for (const spec of this.layoutSpec.predators) this.placed.push([this.eco.addSource({ kind: "predator", x: 0, z: spec.z }), spec]);
        if (this.layoutSpec.nest) this.eco.setNest(this.layoutSpec.nest.x, this.layoutSpec.nest.z);
        this.pelletSources.clear();
        this.owed.clear();
        for (const cloud of Object.values(this.clouds)) cloud.clear();
        this.layout();
        this.syncVehicles(true);
        return this.eco;
    }

    /** Put `fx` sources at that fraction of the view's half width (call on resize). */
    layout() {
        const { halfW } = this.#halfSize();
        this.laidOutFor = halfW;
        for (const [source, spec] of this.placed) {
            source.x = spec.fx !== undefined ? spec.fx * halfW : spec.x ?? 0;
        }
    }

    /** The part of the y = 0 plane the camera sees (it looks straight down). */
    viewRect(out = {}) {
        const camera = this.world.camera;
        const { halfW, halfH } = this.#halfSize();
        out.minX = camera.position.x - halfW;
        out.maxX = camera.position.x + halfW;
        out.minZ = camera.position.z - halfH;
        out.maxZ = camera.position.z + halfH;
        return out;
    }

    /**
     * Advance by `delta` real seconds × `timeScale`.
     * @returns {object[]} the sim's events
     */
    tick(delta, timeScale = 1) {
        const eco = this.eco;
        const scaled = delta * timeScale;
        const substeps = Math.min(MAX_SUBSTEPS, Math.max(1, Math.ceil(scaled / MAX_STEP)));
        const dt = scaled / substeps;
        const focus = this.level.focus;
        if (focus) eco.setAvatar(focus.x, focus.z);
        if (this.#halfSize().halfW !== this.laidOutFor) this.layout(); // camera height/aspect changed
        this.sincePageCheck += delta;
        if (this.plantPattern && this.sincePageCheck >= PAGE_CHECK_EVERY) {
            this.sincePageCheck = 0;
            this.#fitPlantsToPage();
        }
        this.view = this.viewRect(this.view);
        eco.setView(this.view);
        if (this.pellets) this.#bridgePellets();

        const events = [];
        const vehicles = this.level.vehicles;
        if (dt > 0) {
            for (let n = 0; n < substeps; n++) {
                for (let i = 0; i < vehicles.length; i++) {
                    const squid = eco.squids[i];
                    if (squid?.alive && vehicles[i].active) {
                        squid.x = vehicles[i].position.x;
                        squid.z = vehicles[i].position.z;
                    }
                }
                for (const event of eco.step(dt)) {
                    events.push(event);
                    if (event.type === "starved") this.#startSinking(event.squid);
                }
                this.syncVehicles();
                for (let i = 0; i < vehicles.length; i++) {
                    const squid = eco.squids[i];
                    if (squid?.alive) vehicles[i].stateController.setFood(squid.target, { speedBoost: squid.speed });
                }
                this.level.entityManager.update(dt);
            }
            if (this.pellets) this.#bridgePellets();
        } else {
            this.syncVehicles();
            this.level.entityManager.update(0);
        }
        this.#updateSinking(scaled);
        this.#updateClouds(scaled);
        if (this.plants) {
            this.plants.setDark(Boolean(this.world.daylight?.dark));
            this.plants.update(eco.sources, scaled);
        }
        const avatar = eco.avatar;
        this.world.avatar?.setPlanktonLevel?.(avatar.capacity > 0 ? avatar.amount / avatar.capacity : 1);
        return events;
    }

    /** Show/hide squids to match the sim; a squid that (re)appears starts at the sim's position. */
    syncVehicles(force = false) {
        this.level.vehicles.forEach((vehicle, i) => {
            const squid = this.eco.squids[i];
            const mesh = vehicle._renderComponent;
            const alive = Boolean(squid?.alive);
            if (alive) this.sinking.delete(vehicle); // born again mid-fall
            else if (this.sinking.has(vehicle)) return; // #updateSinking hides it at the bottom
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

    dispose() {
        this.world.avatar?.setPlanktonLevel?.(1);
        this.plants?.dispose();
        this.plants = null;
        this.sinking.clear();
        for (const cloud of Object.values(this.clouds)) {
            cloud.points.removeFromParent();
            cloud.dispose();
        }
        this.clouds = {};
        this.pelletSources.clear();
        this.eco = null;
    }

    /** Plant specs from the pattern, from `from` to the bottom of the page. */
    #patternPlants() {
        const { from, every, fx } = this.plantPattern;
        const end = this.#pageEndZ();
        const specs = [];
        for (let z = from, i = 0; z <= end || specs.length < 2; z += every, i++) {
            specs.push({ fx: fx[i % fx.length], z });
            if (specs.length >= 32) break;
        }
        return specs;
    }

    /** The farthest z the camera shows at the bottom of the page. */
    #pageEndZ() {
        const doc = typeof document !== "undefined" ? document.documentElement : null;
        const view = typeof window !== "undefined" ? window.innerHeight : 0;
        const maxScroll = Math.max(0, (doc?.scrollHeight ?? 0) - view);
        const factor = this.level.config.camera?.scrollFactor ?? 0.03;
        return maxScroll * factor + this.#halfSize().halfH - 4;
    }

    /** Add or remove plants at the end when the page got longer or shorter. */
    #fitPlantsToPage() {
        const wanted = this.#patternPlants();
        const current = this.placed.filter(([source]) => source.kind === "plant");
        if (wanted.length === current.length) return;
        if (wanted.length > current.length) {
            for (const spec of wanted.slice(current.length)) {
                this.placed.push([this.eco.addSource({ kind: "plant", x: 0, z: spec.z }), spec]);
            }
        } else {
            for (const [source] of current.slice(wanted.length)) {
                this.eco.removeSource(source);
                this.placed.splice(this.placed.findIndex(([s]) => s === source), 1);
            }
        }
        this.layoutSpec.plants = wanted;
        this.layout();
    }

    /** A starved squid stops steering and sinks from where it died. */
    #startSinking(squid) {
        const vehicle = this.level.vehicles[squid.id];
        if (!vehicle) return;
        let start = this.sinkStarts.get(vehicle);
        if (!start) this.sinkStarts.set(vehicle, (start = new Matrix4()));
        start.copy(vehicle._renderComponent.matrix);
        vehicle.active = false;
        this.sinking.set(vehicle, { t: 0, start });
    }

    /** Down, smaller and away; hidden at the bottom. */
    #updateSinking(delta) {
        for (const [vehicle, fall] of this.sinking) {
            fall.t += delta;
            const k = Math.min(1, fall.t / SINK.duration);
            const mesh = vehicle._renderComponent;
            if (k >= 1) {
                this.sinking.delete(vehicle);
                mesh.visible = false;
                mesh.matrix.identity();
                continue;
            }
            const scale = 1 - 0.6 * k;
            this.sinkMatrix.makeScale(scale, scale, scale);
            mesh.matrix.copy(fall.start).multiply(this.sinkMatrix);
            mesh.matrix.elements[13] -= SINK.depth * k * k; // accelerating fall
            mesh.matrixWorldNeedsUpdate = true;
        }
    }

    #halfSize() {
        const camera = this.world.camera;
        const height = camera.position.y || this.level.config.camera?.height || 120; // not placed yet on load
        const halfH = height * Math.tan(MathUtils.degToRad(camera.fov / 2));
        return { halfH, halfW: halfH * (camera.aspect || 1) };
    }

    /** The sub's pellets as sim sources; eaten in the sim → eaten in the world. */
    #bridgePellets() {
        const food = this.world.food;
        if (!food) return;
        for (const pellet of food.pellets) {
            if (pellet.fading !== null) continue;
            let source = this.pelletSources.get(pellet);
            if (!source) {
                source = this.eco.addSource({ kind: "pellet", x: pellet.position.x, z: pellet.position.z });
                this.pelletSources.set(pellet, source);
            }
            source.x = pellet.position.x;
            source.z = pellet.position.z;
        }
        for (const [pellet, source] of this.pelletSources) {
            const gone = pellet.fading !== null || !food.pellets.includes(pellet);
            if (!gone && source.amount > 0.02) continue;
            if (!gone) food.eat(pellet);
            this.eco.removeSource(source);
            this.pelletSources.delete(pellet);
        }
    }

    /** Each plant, lure and drift holds a cloud of plankton as big as its food. */
    #updateClouds(delta) {
        if (delta > 0) {
            for (const source of this.eco.sources) {
                const cloud = this.clouds[source.kind];
                if (!cloud) continue;
                let owed = this.owed.get(source);
                if (!owed) this.owed.set(source, (owed = { value: 0 }));
                const rate = (source.amount * PARTICLES_PER_FOOD) / cloud.meanLife;
                cloud.emitAt(source.x, 0.3, source.z, rate, delta, owed, source.reach * cloud.spread);
            }
            if (this.owed.size > this.eco.sources.length) {
                for (const source of this.owed.keys()) if (!this.eco.sources.includes(source)) this.owed.delete(source);
            }
        }
        const dark = Boolean(this.world.daylight?.dark);
        for (const cloud of Object.values(this.clouds)) {
            cloud.setDark(dark);
            cloud.update(delta, null, false);
        }
    }
}

export { EcosystemDriver };
