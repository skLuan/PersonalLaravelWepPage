import { MathUtils } from "three";
import { Ecosystem } from "../ecosystem/Ecosystem.js";
import { createPlanktonEmitter } from "../components/planktonEmitter.js";

/** Longest simulated step; bigger deltas (time scale) are split into substeps. */
const MAX_STEP = 1 / 20;
const MAX_SUBSTEPS = 24;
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
 * width, so they fit on phones), and draws the plankton each source holds.
 *
 * Used by the lab (with its debug UI) and by home and blog (config.ecosystem).
 */
class EcosystemDriver {
    /**
     * @param {import('../levels/Level.js').Level} level
     * @param {object} options
     * @param {number} [options.seed]
     * @param {object} [options.rules] overrides of ECOSYSTEM_CONFIG
     * @param {{ fx?: number, x?: number, z: number }[]} [options.plants]
     * @param {{ fx?: number, x?: number, z: number }[]} [options.predators]
     * @param {{ x: number, z: number } | null} [options.nest]
     * @param {boolean} [options.pellets] bridge the sub's pellets in
     */
    constructor(level, { seed = 1, rules = {}, plants = [], predators = [], nest = null, pellets = true } = {}) {
        this.level = level;
        this.world = level.world;
        this.layoutSpec = { plants, predators, nest };
        this.pellets = pellets;
        this.pelletSources = new Map();
        this.owed = new Map();

        this.clouds = {};
        for (const [kind, look] of Object.entries(CLOUDS)) {
            if (kind === "plant" && !plants.length) continue;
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
                for (const event of eco.step(dt)) events.push(event);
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
        this.#updateClouds(scaled);
        return events;
    }

    /** Show/hide squids to match the sim; a squid that (re)appears starts at the sim's position. */
    syncVehicles(force = false) {
        this.level.vehicles.forEach((vehicle, i) => {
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

    dispose() {
        for (const cloud of Object.values(this.clouds)) {
            cloud.points.removeFromParent();
            cloud.dispose();
        }
        this.clouds = {};
        this.pelletSources.clear();
        this.eco = null;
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
