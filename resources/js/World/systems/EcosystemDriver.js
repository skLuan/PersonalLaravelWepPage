import { MathUtils, Matrix4 } from "three";
import { Ecosystem } from "../ecosystem/Ecosystem.js";
import { createPlanktonEmitter } from "../components/planktonEmitter.js";
import { createGlowPlants } from "../components/glowPlant.js";
import { createPredatorLures } from "../components/predatorLures.js";
import { Hatchery } from "./Hatchery.js";
import { SCHOOL, SIM_EVENT, STATS_EVENT, daysAway, maxSquids } from "../../fosa/progress.js";

/** Longest simulated step; bigger deltas (time scale) are split into substeps. */
const MAX_STEP = 1 / 20;
const MAX_SUBSTEPS = 24;
/** A starved squid sinks into the dark this long (s), this far (units). */
const SINK = { duration: 2.6, depth: 14 };
/** A caught squid is pulled into the lure this fast (s). */
const SNAP = { duration: 0.4 };
/** Seconds between checks of the page length (plants and lures along the page). */
const PAGE_CHECK_EVERY = 1;
/** Seconds between "fosa:stats" events for the HUD. */
const STATS_EVERY = 0.5;
/** Plankton particles shown per unit of food a source holds. */
const PARTICLES_PER_FOOD = 20;
/** Most plants / lures a pattern lays down a page (= the instanced meshes' capacity). */
const PATTERN_MAX = 32;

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
 * width, so they fit on phones), draws the plants (glowPlant.js), the lures
 * (predatorLures.js) and the plankton each source holds, lets starved squids
 * sink away and caught ones vanish into the lure, plays the end of a cycle
 * (Hatchery.js), and tells the comb jelly how much of its plankton is left.
 *
 * `plants` and `predators` are lists of `{ fx, z }` or patterns
 * `{ from, every, fx: [...] }`: one source every `every` units from `from` to
 * the end of the page (re-checked every second, so they follow the page's
 * real length). A predator pattern may add `absence: { perDays, maxExtra }`:
 * every `perDays` days the visitor was away (resources/js/fosa/progress.js)
 * packs the lures closer, up to `maxExtra` times as many.
 *
 * `persist` (home, blog) keeps the school between pages and visits: it starts
 * with the squids and the generation the visitor left, may grow to 5 + one per
 * post read (10 at most), and saves both as they change. It also tells the
 * page how the school is doing (`fosa:stats`, twice a second) and what happens
 * to it (`fosa:sim`), for the HUD and the sound. `publish` does only that
 * last part, for a school that isn't saved (lab, demo: the sound plays it,
 * the HUD ignores it).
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
     * @param {{ fx?: number, x?: number, z: number }[] | { from: number, every: number, fx: number[], absence?: { perDays: number, maxExtra: number } }} [options.predators]
     * @param {{ x: number, z: number } | null} [options.nest]
     * @param {boolean} [options.pellets] bridge the sub's pellets in
     * @param {boolean} [options.persist] keep the school and generation in the visitor's progress
     * @param {boolean} [options.publish] send fosa:stats / fosa:sim (default: = persist)
     * @param {boolean} [options.cycle] play the end of a cycle (star, nest, hatch)
     */
    constructor(
        level,
        { seed = 1, rules = {}, plants = [], predators = [], nest = null, pellets = true, persist = false, publish = persist, cycle = true } = {}
    ) {
        this.level = level;
        this.world = level.world;
        this.patterns = {
            plant: Array.isArray(plants) ? null : plants,
            predator: Array.isArray(predators) ? null : predators,
        };
        this.layoutSpec = {
            plants: this.patterns.plant ? [] : plants,
            predators: this.patterns.predator ? [] : predators,
            nest,
        };
        this.pellets = pellets;
        this.progress = persist ? this.world.progress ?? null : null;
        /** Tell the page (fosa:stats, fosa:sim): a saved school, or a demo one that asks to. */
        this.publish = Boolean(this.progress) || (publish && !persist);
        this.pelletSources = new Map();
        this.owed = new Map();
        /** Squids on their way out: vehicle → { t, start: Matrix4, duration, to?: {x, z} }. */
        this.sinking = new Map();
        this.sinkStarts = new Map(); // one Matrix4 per vehicle, made on its first death
        this.sinkMatrix = new Matrix4();
        this.sincePageCheck = 0;
        this.sinceStats = STATS_EVERY;
        /** Where the page ends (z), measured on start and once a second (not per frame: it reads layout). */
        this.pageEnd = 0;

        const hasPlants = Boolean(this.patterns.plant) || plants.length > 0;
        const hasPredators = Boolean(this.patterns.predator) || predators.length > 0;
        this.plants = hasPlants ? createGlowPlants({ capacity: PATTERN_MAX }) : null;
        if (this.plants) level.root.add(this.plants.mesh);
        this.lures = hasPredators ? createPredatorLures({ capacity: PATTERN_MAX }) : null;
        if (this.lures) level.root.add(this.lures.mesh);

        this.clouds = {};
        for (const [kind, look] of Object.entries(CLOUDS)) {
            if (kind === "plant" && !hasPlants) continue;
            if (kind === "predator" && !hasPredators) continue;
            const cloud = createPlanktonEmitter({ rate: 0, seed: kind.length * 31, ...look });
            cloud.spread = look.spread;
            level.root.add(cloud.points);
            this.clouds[kind] = cloud;
        }

        this.hatchery = cycle ? new Hatchery({ level, pageEndZ: () => this.pageEnd }) : null;

        if (this.progress) {
            this.events = new AbortController();
            const { signal } = this.events;
            // Posts read here or in another tab make room for more squids.
            this.progress.onChange((state) => this.eco?.setMaxAlive(maxSquids(state)), { signal });
            // The HUD's "start over" (here or in another tab): a fresh school, generation 1.
            this.progress.onReset(() => this.eco && this.start(this.seed, this.rules), { signal });
        }
        this.start(seed, rules);
    }

    /** Hidden objects the World draws once on load (GPU warm-up). */
    get warmUp() {
        return this.hatchery?.warmUp ?? [];
    }

    /**
     * A fresh simulation. `rules` is either partial overrides of
     * ECOSYSTEM_CONFIG or a whole config (the old `eco.config`, so rules
     * changed in the lab survive a restart: the same object is kept).
     */
    start(seed, rules = {}) {
        this.seed = seed;
        this.rules = rules;
        const focus = this.level.focus ?? { x: 0, z: 0 };
        const slots = this.level.vehicles.length; // never more squids than the level made
        const whole = Boolean(rules.sources && rules.hunger);
        let config = rules;
        if (whole) rules.population.slots = Math.min(rules.population.slots, slots);
        else config = { ...rules, population: { ...rules.population, slots: Math.min(rules.population?.slots ?? slots, slots) } };

        const saved = this.#savedSchool();
        this.eco = new Ecosystem({ seed, config, avatar: { x: focus.x, z: focus.z }, ...saved });
        if (whole) this.eco.config = rules;
        if (this.progress) {
            this.eco.setMaxAlive(maxSquids(this.progress.state));
            this.#save();
        }

        this.placed = [];
        this.sinking.clear();
        this.hatchery?.reset();
        this.pageEnd = this.#pageEndZ();
        if (this.patterns.plant) this.layoutSpec.plants = this.#patternSpecs(this.patterns.plant);
        if (this.patterns.predator) this.layoutSpec.predators = this.#patternSpecs(this.patterns.predator, this.#predatorDensity());
        for (const spec of this.layoutSpec.plants) this.placed.push([this.eco.addSource({ kind: "plant", x: 0, z: spec.z }), spec]);
        for (const spec of this.layoutSpec.predators) this.placed.push([this.eco.addSource({ kind: "predator", x: 0, z: spec.z }), spec]);
        if (this.layoutSpec.nest) this.eco.setNest(this.layoutSpec.nest.x, this.layoutSpec.nest.z);
        this.pelletSources.clear();
        this.owed.clear();
        for (const cloud of Object.values(this.clouds)) cloud.clear();
        this.layout();
        this.syncVehicles(true);
        this.sinceStats = STATS_EVERY;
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

    /** The part of the y = 0 plane the camera sees right now (it looks straight down). */
    viewRect(out = {}) {
        const camera = this.world.camera;
        const { halfW, halfH } = this.#halfSize(camera.position.y);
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
        if (this.#halfSize().halfW !== this.laidOutFor) this.layout(); // the view's aspect changed
        this.sincePageCheck += delta;
        if (this.sincePageCheck >= PAGE_CHECK_EVERY) {
            this.sincePageCheck = 0;
            this.pageEnd = this.#pageEndZ();
            this.#fitToPage("plant");
            this.#fitToPage("predator");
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
                    else if (event.type === "caught") this.#startSinking(event.squid, event.source);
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
        if (this.publish && events.some((event) => SCHOOL_EVENTS.has(event.type))) {
            this.#save();
            this.#publishEvents(events);
        }
        this.#updateSinking(scaled);
        this.#updateClouds(scaled);
        const dark = Boolean(this.world.daylight?.dark);
        if (this.plants) {
            this.plants.setDark(dark);
            this.plants.update(eco.sources, scaled);
        }
        if (this.lures) {
            this.lures.setDark(dark);
            this.lures.update(eco.sources, eco.squids, eco.time, scaled);
        }
        this.hatchery?.update(scaled, eco, events);
        const avatar = eco.avatar;
        this.world.avatar?.setPlanktonLevel?.(avatar.capacity > 0 ? avatar.amount / avatar.capacity : 1);
        this.sinceStats += delta;
        if (this.publish && this.sinceStats >= STATS_EVERY) {
            this.sinceStats = 0;
            this.#publishStats();
        }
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
        this.events?.abort();
        this.#save();
        if (this.publish) this.#publishStats(null);
        this.world.avatar?.setPlanktonLevel?.(1);
        this.hatchery?.dispose();
        this.hatchery = null;
        this.plants?.dispose();
        this.plants = null;
        this.lures?.dispose();
        this.lures = null;
        this.sinking.clear();
        for (const cloud of Object.values(this.clouds)) {
            cloud.points.removeFromParent();
            cloud.dispose();
        }
        this.clouds = {};
        this.pelletSources.clear();
        this.eco = null;
    }

    // ── The visitor's school (resources/js/fosa/progress.js) ──────────────

    /** The school and generation to start with: what the visitor left (or a hatch if none was left). */
    #savedSchool() {
        if (!this.progress) return {};
        const state = this.progress.state;
        const max = maxSquids(state);
        if (state.school === 0) {
            // The last page ended a cycle: the eggs hatched while the visitor was elsewhere.
            return { alive: Math.min(SCHOOL.start, max), generation: state.generation + 1 };
        }
        return { alive: Math.min(state.school ?? SCHOOL.start, max), generation: state.generation };
    }

    #save() {
        if (!this.progress || !this.eco) return;
        this.progress.setSchool(this.eco.alive.length);
        this.progress.setGeneration(this.eco.generation);
    }

    /** What happened to the school this step, for the page (fosa:sim; the sound plays it). */
    #publishEvents(events) {
        if (typeof document === "undefined") return;
        for (const { type } of events) {
            if (SCHOOL_EVENTS.has(type)) document.dispatchEvent(new CustomEvent(SIM_EVENT, { detail: { type } }));
        }
    }

    #publishStats(stats = this.#stats()) {
        if (typeof document === "undefined") return;
        document.dispatchEvent(new CustomEvent(STATS_EVENT, { detail: stats }));
    }

    #stats() {
        const { alive, maxAlive, hunger, generation } = this.eco.stats;
        const ending = Boolean(this.hatchery?.active) || alive === 0;
        return { alive, maxAlive, hunger, generation, ending, saved: Boolean(this.progress) };
    }

    // ── Sources along the page ────────────────────────────────────────────

    /** How many times denser the lures are after the visitor's absence (1 = as configured). */
    #predatorDensity() {
        const absence = this.patterns.predator?.absence;
        if (!absence || !this.progress) return 1;
        const extra = Math.min(absence.maxExtra, Math.floor(daysAway(this.progress.state) / absence.perDays));
        return 1 + Math.max(0, extra);
    }

    /** Specs from a pattern, from `from` to the bottom of the page (`density` packs them closer). */
    #patternSpecs({ from, every, fx }, density = 1) {
        const end = this.pageEnd;
        const step = every / density;
        const specs = [];
        for (let z = from, i = 0; z <= end || specs.length < 2; z += step, i++) {
            specs.push({ fx: fx[i % fx.length], z });
            if (specs.length >= PATTERN_MAX) break;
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

    /** Add or remove sources at the end when the page got longer or shorter. */
    #fitToPage(kind) {
        const pattern = this.patterns[kind];
        if (!pattern) return;
        const wanted = this.#patternSpecs(pattern, kind === "predator" ? this.#predatorDensity() : 1);
        const current = this.placed.filter(([source]) => source.kind === kind);
        if (wanted.length === current.length) return;
        if (wanted.length > current.length) {
            for (const spec of wanted.slice(current.length)) {
                this.placed.push([this.eco.addSource({ kind, x: 0, z: spec.z }), spec]);
            }
        } else {
            for (const [source] of current.slice(wanted.length)) {
                this.eco.removeSource(source);
                this.placed.splice(this.placed.findIndex(([s]) => s === source), 1);
            }
        }
        if (kind === "plant") this.layoutSpec.plants = wanted;
        else this.layoutSpec.predators = wanted;
        this.layout();
    }

    // ── Deaths ────────────────────────────────────────────────────────────

    /** A starved squid stops steering and sinks; a caught one is pulled into the lure. */
    #startSinking(squid, lure = null) {
        const vehicle = this.level.vehicles[squid.id];
        if (!vehicle) return;
        let start = this.sinkStarts.get(vehicle);
        if (!start) this.sinkStarts.set(vehicle, (start = new Matrix4()));
        start.copy(vehicle._renderComponent.matrix);
        vehicle.active = false;
        this.sinking.set(vehicle, {
            t: 0,
            start,
            duration: lure ? SNAP.duration : SINK.duration,
            to: lure ? { x: lure.x, z: lure.z } : null,
        });
    }

    /** Down, smaller and away (or into the lure); hidden at the end. */
    #updateSinking(delta) {
        for (const [vehicle, fall] of this.sinking) {
            fall.t += delta;
            const k = Math.min(1, fall.t / fall.duration);
            const mesh = vehicle._renderComponent;
            if (k >= 1) {
                this.sinking.delete(vehicle);
                mesh.visible = false;
                mesh.matrix.identity();
                continue;
            }
            const e = mesh.matrix.elements;
            if (fall.to) {
                // Caught: swallowed whole, fast, toward the lure.
                const scale = 1 - 0.95 * k;
                this.sinkMatrix.makeScale(scale, scale, scale);
                mesh.matrix.copy(fall.start).multiply(this.sinkMatrix);
                const pull = k * k;
                e[12] += (fall.to.x - fall.start.elements[12]) * pull;
                e[14] += (fall.to.z - fall.start.elements[14]) * pull;
            } else {
                const scale = 1 - 0.6 * k;
                this.sinkMatrix.makeScale(scale, scale, scale);
                mesh.matrix.copy(fall.start).multiply(this.sinkMatrix);
                e[13] -= SINK.depth * k * k; // accelerating fall
            }
            mesh.matrixWorldNeedsUpdate = true;
        }
    }

    /** Half the view on the y = 0 plane, from `height` (default: the level's camera height, not a dive). */
    #halfSize(height = this.level.config.camera?.height ?? this.world.camera.position.y ?? 120) {
        const camera = this.world.camera;
        const halfH = (height || 120) * Math.tan(MathUtils.degToRad(camera.fov / 2));
        return { halfH, halfW: halfH * (camera.aspect || 1) };
    }

    // ── Food the world brings in ──────────────────────────────────────────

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

/** Events that change the school's size or generation (saved as they happen). */
const SCHOOL_EVENTS = new Set(["starved", "caught", "born", "cycleEnd", "hatch"]);

export { EcosystemDriver };
