import { createRandom } from "../../ecosystem/random.js";

/**
 * Project Cow's rules (docs/games.md), with no three.js: a herd grazes on
 * grass patches and leaves poop; the visitor's UFO flies after the pointer,
 * makes noise as it moves (noise scares the cows), beams poop up for energy
 * and, while held still enough over a cow, abducts it.
 *
 * World units on the y = 0 plane, seconds, a seeded RNG: same seed + same
 * inputs = same game, so it can be tested without a browser.
 */
const COW_CONFIG = {
    herd: 7,
    cow: {
        /** World units per second. */
        walkSpeed: 2.6,
        runSpeed: 11,
        /** Radians per second. */
        turn: 3.5,
        /** Nose to tail, world units (the mesh is scaled to it). */
        length: 5,
        /** Cows push apart closer than this. */
        spacing: 4.6,
        /** Seconds at a patch before looking for another. */
        grazeTime: [6, 12],
        /** Grass per second a grazing cow eats. */
        eatRate: 0.07,
        /** Grass eaten per poop. */
        poopEvery: 0.3,
        /** Seconds before an abducted cow is replaced by a new one walking in. */
        respawn: 6,
    },
    fear: {
        /** Fear per second at full noise, right under the UFO (falls off with distance). */
        scare: 2.4,
        decay: 0.3,
        /** Over this a cow runs; under `calm` it goes back to grazing. */
        flee: 0.5,
        calm: 0.15,
        /** An abduction scares every cow within `pulseRadius`. */
        pulse: 0.7,
        pulseRadius: 26,
    },
    grass: {
        patches: 9,
        radius: 5,
        /** Grass per second a patch grows back (full = 1). */
        regrow: 0.012,
    },
    ufo: {
        /** 1/s: the spring toward the pointer (critically damped, as the jelly). */
        stiffness: 3.4,
        /** World units per second with energy, and gliding on empty. */
        maxSpeed: 30,
        glideSpeed: 9,
        /** Height of the saucer over the grass. */
        y: 12,
    },
    noise: {
        /** Radius the noise reaches at rest and at full speed. */
        quiet: 6,
        loud: 34,
        /** 1/s: how fast the noise follows the speed. */
        ease: 4,
        /** Noise of the beam alone. */
        hum: 0.1,
    },
    beam: {
        /** Reach on the ground, world units from under the UFO. */
        radius: 3.8,
        /** Above this speed the beam can't hold a cow. */
        holdSpeed: 7,
        /** Lift per second (1 = in the ship) and fall per second when dropped. */
        lift: 0.5,
        fall: 1.4,
        /** Poop sucked per second (1 = collected). */
        suck: 2.5,
    },
    energy: {
        start: 0.6,
        /** Per second: hovering, flying at full speed, lifting a cow. */
        hover: 0.004,
        fly: 0.03,
        lift: 0.05,
        perPoop: 0.14,
    },
    poop: {
        max: 24,
        /** Seconds before a pile dries up and is gone. */
        lifetime: 120,
        /** Piles on the field when the game starts. */
        start: 3,
    },
    /** Cows keep this far inside the bounds. */
    margin: 4,
};

/** Biggest step; longer deltas are split. */
const MAX_STEP = 0.05;

function merge(base, overrides = {}) {
    const out = { ...base };
    for (const [key, value] of Object.entries(overrides)) {
        out[key] = value && typeof value === "object" && !Array.isArray(value) ? merge(base[key] ?? {}, value) : value;
    }
    return out;
}

class CowGame {
    /**
     * @param {object} [options]
     * @param {number} [options.seed]
     * @param {object} [options.config] overrides COW_CONFIG (deep)
     * @param {{ minX: number, maxX: number, minZ: number, maxZ: number }} [options.bounds]
     */
    constructor({ seed = 1, config = {}, bounds = { minX: -40, maxX: 40, minZ: -24, maxZ: 24 } } = {}) {
        this.config = merge(COW_CONFIG, config);
        this.random = createRandom(seed);
        this.time = 0;
        this.score = { abducted: 0, poops: 0 };
        this.bounds = { ...bounds };

        const { ufo, energy, grass, poop, herd } = this.config;
        this.ufo = { x: 0, z: 0, vx: 0, vz: 0, speed: 0, noise: 0, energy: energy.start, beam: false, y: ufo.y };
        /** The cow in the beam, or null. */
        this.holding = null;

        // Patches sit at fixed fractions of the field, so they follow its size.
        this.patches = [];
        for (let i = 0; i < grass.patches; i++) {
            const column = i % 3;
            const row = Math.floor(i / 3) % 3;
            this.patches.push({
                fx: (column + 0.2 + 0.6 * this.random()) / 3,
                fz: (row + 0.2 + 0.6 * this.random()) / 3,
                x: 0,
                z: 0,
                radius: grass.radius,
                amount: 0.6 + 0.4 * this.random(),
            });
        }

        this.poops = Array.from({ length: poop.max }, () => ({ active: false, x: 0, z: 0, age: 0, suck: 0 }));

        this.cows = Array.from({ length: herd }, (_, id) => ({
            id,
            x: 0,
            z: 0,
            heading: 0,
            speed: 0,
            state: "walk",
            fear: 0,
            timer: 0,
            patch: null,
            goal: { x: 0, z: 0 },
            digest: 0,
            lift: 0,
            respawn: 0,
            /** 0..1, for the renderer (a few brown cows). */
            tint: this.random(),
        }));

        this.setBounds(this.bounds);
        for (const cow of this.cows) {
            cow.x = this.#between(this.bounds.minX, this.bounds.maxX);
            cow.z = this.#between(this.bounds.minZ, this.bounds.maxZ);
            cow.heading = this.random() * Math.PI * 2;
            this.#choosePatch(cow);
        }
        for (let i = 0; i < poop.start; i++) {
            const patch = this.patches[i % this.patches.length];
            this.#dropPoop(patch.x + patch.radius, patch.z);
        }
    }

    /**
     * The playable rect of the y = 0 plane (what the camera sees). Patches
     * follow it; cows outside are pulled back in on the next steps.
     */
    setBounds({ minX, maxX, minZ, maxZ }) {
        const m = this.config.margin;
        // Never collapse (a tiny or zero-size view): keep at least 2 margins of room.
        const cx = (minX + maxX) / 2;
        const cz = (minZ + maxZ) / 2;
        const hx = Math.max((maxX - minX) / 2 - m, m);
        const hz = Math.max((maxZ - minZ) / 2 - m, m);
        this.bounds = { minX: cx - hx, maxX: cx + hx, minZ: cz - hz, maxZ: cz + hz };
        for (const patch of this.patches) {
            patch.x = this.bounds.minX + patch.fx * (this.bounds.maxX - this.bounds.minX);
            patch.z = this.bounds.minZ + patch.fz * (this.bounds.maxZ - this.bounds.minZ);
        }
    }

    /** How far the UFO's noise reaches right now. */
    get noiseRadius() {
        const { quiet, loud } = this.config.noise;
        return quiet + (loud - quiet) * this.ufo.noise;
    }

    /** Can the beam hold a cow right now? (energy left and slow enough) */
    get canLift() {
        return this.ufo.energy > 0 && this.ufo.speed < this.config.beam.holdSpeed;
    }

    /**
     * Advance the game.
     * @param {number} delta seconds
     * @param {{ target?: { x: number, z: number } | null, pressed?: boolean }} [input]
     *   where the pointer is on the ground, and whether the beam button is held
     * @returns {{ type: string, cow?: object, poop?: object }[]} what happened
     */
    step(delta, input = {}) {
        const events = [];
        let left = Math.max(0, delta);
        while (left > 1e-6) {
            const dt = Math.min(left, MAX_STEP);
            left -= dt;
            this.#substep(dt, input, events);
        }
        return events;
    }

    #substep(dt, input, events) {
        this.time += dt;
        this.#moveUfo(dt, input);
        this.#grow(dt);
        for (const cow of this.cows) this.#updateCow(cow, dt, events);
        this.#separate();
        this.#beam(dt, Boolean(input.pressed), events);
        this.#agePoops(dt);
    }

    #moveUfo(dt, input) {
        const { ufo: rules, energy, noise } = this.config;
        const ufo = this.ufo;
        const max = ufo.energy > 0 ? rules.maxSpeed : rules.glideSpeed;
        const goal = input.target ?? { x: ufo.x, z: ufo.z };
        const b = this.bounds;
        const gx = Math.min(b.maxX, Math.max(b.minX, goal.x));
        const gz = Math.min(b.maxZ, Math.max(b.minZ, goal.z));

        const k = rules.stiffness;
        ufo.vx += (k * k * (gx - ufo.x) - 2 * k * ufo.vx) * dt;
        ufo.vz += (k * k * (gz - ufo.z) - 2 * k * ufo.vz) * dt;
        let speed = Math.hypot(ufo.vx, ufo.vz);
        if (speed > max) {
            ufo.vx *= max / speed;
            ufo.vz *= max / speed;
            speed = max;
        }
        ufo.x += ufo.vx * dt;
        ufo.z += ufo.vz * dt;
        ufo.speed = speed;

        const effort = speed / rules.maxSpeed;
        ufo.energy = Math.max(0, ufo.energy - (energy.hover + energy.fly * effort * effort) * dt);

        // Noise grows with the square of the speed: creeping is almost silent.
        const goalNoise = Math.min(1, effort * effort + (ufo.beam ? noise.hum : 0));
        ufo.noise += (goalNoise - ufo.noise) * (1 - Math.exp(-noise.ease * dt));
    }

    #grow(dt) {
        const regrow = this.config.grass.regrow;
        for (const patch of this.patches) patch.amount = Math.min(1, patch.amount + regrow * dt);
    }

    #updateCow(cow, dt, events) {
        const { cow: rules, fear } = this.config;
        if (cow.state === "gone") {
            cow.respawn -= dt;
            if (cow.respawn <= 0) this.#respawn(cow, events);
            return;
        }

        // Noise: louder and closer = more fear.
        const ufo = this.ufo;
        const away = Math.hypot(cow.x - ufo.x, cow.z - ufo.z);
        const reach = this.noiseRadius;
        if (away < reach) cow.fear += fear.scare * ufo.noise * (1 - away / reach) * dt;
        cow.fear = Math.max(0, Math.min(1.5, cow.fear - fear.decay * dt));

        if (cow.state === "lifted") return; // the beam moves it
        if (cow.state === "falling") {
            cow.lift -= this.config.beam.fall * dt;
            if (cow.lift <= 0) {
                cow.lift = 0;
                cow.fear = 1;
                cow.state = "flee";
                events.push({ type: "land", cow });
            }
            return;
        }

        if (cow.fear > fear.flee && cow.state !== "flee") {
            cow.state = "flee";
            cow.patch = null;
            events.push({ type: "scared", cow });
        } else if (cow.state === "flee" && cow.fear < fear.calm) {
            this.#choosePatch(cow);
        }

        let goalHeading = cow.heading;
        let speed = rules.walkSpeed;
        if (cow.state === "flee") {
            // Straight away from the UFO, bent back in near the edges.
            let dx = cow.x - ufo.x;
            let dz = cow.z - ufo.z;
            const length = Math.hypot(dx, dz) || 1;
            dx /= length;
            dz /= length;
            const b = this.bounds;
            const edge = 6;
            if (cow.x - b.minX < edge) dx += 1.5;
            if (b.maxX - cow.x < edge) dx -= 1.5;
            if (cow.z - b.minZ < edge) dz += 1.5;
            if (b.maxZ - cow.z < edge) dz -= 1.5;
            goalHeading = Math.atan2(dx, dz);
            speed = rules.runSpeed * (0.5 + 0.5 * Math.min(1, cow.fear));
        } else if (cow.state === "walk") {
            const dx = cow.goal.x - cow.x;
            const dz = cow.goal.z - cow.z;
            const distance = Math.hypot(dx, dz);
            goalHeading = Math.atan2(dx, dz);
            if (distance < (cow.patch ? cow.patch.radius * 0.6 : 1.5)) {
                if (cow.patch) {
                    cow.state = "graze";
                    cow.timer = this.#between(rules.grazeTime[0], rules.grazeTime[1]);
                } else {
                    this.#choosePatch(cow);
                }
            }
        } else if (cow.state === "graze") {
            speed = 0.25;
            goalHeading = cow.heading + (this.random() - 0.5) * 2.5 * dt * 10;
            const patch = cow.patch;
            const eaten = Math.min(patch.amount, rules.eatRate * dt);
            patch.amount -= eaten;
            cow.digest += eaten;
            if (cow.digest >= rules.poopEvery) {
                cow.digest -= rules.poopEvery;
                const half = rules.length / 2;
                const poop = this.#dropPoop(cow.x - Math.sin(cow.heading) * half, cow.z - Math.cos(cow.heading) * half);
                events.push({ type: "poop", cow, poop });
            }
            cow.timer -= dt;
            // Stay near the patch while grazing.
            if (Math.hypot(patch.x - cow.x, patch.z - cow.z) > patch.radius) {
                goalHeading = Math.atan2(patch.x - cow.x, patch.z - cow.z);
            }
            if (cow.timer <= 0 || patch.amount < 0.05) this.#choosePatch(cow);
        }

        let turn = goalHeading - cow.heading;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        const turnRate = rules.turn * (cow.state === "flee" ? 2 : 1);
        cow.heading += Math.max(-turnRate * dt, Math.min(turnRate * dt, turn));
        cow.speed = speed;
        cow.x += Math.sin(cow.heading) * speed * dt;
        cow.z += Math.cos(cow.heading) * speed * dt;
        this.#clamp(cow);
    }

    /** Push overlapping cows apart (the herd is small: pairs are fine). */
    #separate() {
        const spacing = this.config.cow.spacing;
        const cows = this.cows.filter((cow) => cow.state !== "gone" && cow.state !== "lifted" && cow.lift === 0);
        for (let i = 0; i < cows.length; i++) {
            for (let j = i + 1; j < cows.length; j++) {
                const a = cows[i];
                const b = cows[j];
                let dx = b.x - a.x;
                let dz = b.z - a.z;
                const distance = Math.hypot(dx, dz);
                if (distance >= spacing) continue;
                if (distance < 1e-6) {
                    dx = 1;
                    dz = 0;
                } else {
                    dx /= distance;
                    dz /= distance;
                }
                const push = (spacing - distance) / 2;
                a.x -= dx * push;
                a.z -= dz * push;
                b.x += dx * push;
                b.z += dz * push;
                this.#clamp(a);
                this.#clamp(b);
            }
        }
    }

    #beam(dt, pressed, events) {
        const { beam, energy } = this.config;
        const ufo = this.ufo;
        ufo.beam = pressed;
        const reach = beam.radius;

        for (const poop of this.poops) {
            if (!poop.active) continue;
            const under = pressed && Math.hypot(poop.x - ufo.x, poop.z - ufo.z) < reach + 0.5;
            poop.suck = under ? poop.suck + beam.suck * dt : Math.max(0, poop.suck - dt);
            if (poop.suck >= 1) {
                poop.active = false;
                poop.suck = 0;
                ufo.energy = Math.min(1, ufo.energy + energy.perPoop);
                this.score.poops++;
                events.push({ type: "collect", poop });
            }
        }

        const held = this.holding;
        if (!pressed || !this.canLift) {
            if (held) this.#drop(held, events);
            return;
        }

        if (!held) {
            let nearest = null;
            let best = reach;
            for (const cow of this.cows) {
                if (cow.state === "gone") continue;
                const distance = Math.hypot(cow.x - ufo.x, cow.z - ufo.z);
                if (distance < best) {
                    nearest = cow;
                    best = distance;
                }
            }
            if (!nearest) return;
            this.holding = nearest;
            nearest.state = "lifted";
            nearest.patch = null;
            events.push({ type: "grab", cow: nearest });
        }

        const cow = this.holding;
        cow.lift = Math.min(1, cow.lift + beam.lift * dt);
        ufo.energy = Math.max(0, ufo.energy - energy.lift * dt);
        const pull = 1 - Math.exp(-4 * dt);
        cow.x += (ufo.x - cow.x) * pull;
        cow.z += (ufo.z - cow.z) * pull;
        if (cow.lift >= 1) this.#abduct(cow, events);
    }

    #drop(cow, events) {
        this.holding = null;
        cow.state = "falling";
        events.push({ type: "drop", cow });
    }

    #abduct(cow, events) {
        const { cow: rules, fear } = this.config;
        this.holding = null;
        cow.state = "gone";
        cow.lift = 0;
        cow.fear = 0;
        cow.respawn = rules.respawn;
        this.score.abducted++;
        events.push({ type: "abduct", cow });
        for (const other of this.cows) {
            if (other === cow || other.state === "gone") continue;
            if (Math.hypot(other.x - cow.x, other.z - cow.z) < fear.pulseRadius) other.fear += fear.pulse;
        }
    }

    /** A new cow walks in from a random edge. */
    #respawn(cow, events) {
        const b = this.bounds;
        const side = Math.floor(this.random() * 4);
        cow.x = side === 0 ? b.minX : side === 1 ? b.maxX : this.#between(b.minX, b.maxX);
        cow.z = side === 2 ? b.minZ : side === 3 ? b.maxZ : this.#between(b.minZ, b.maxZ);
        cow.fear = 0;
        cow.lift = 0;
        cow.digest = 0;
        cow.tint = this.random();
        this.#choosePatch(cow);
        cow.heading = Math.atan2(cow.goal.x - cow.x, cow.goal.z - cow.z);
        events.push({ type: "arrive", cow });
    }

    /** The best patch: grass left, close, not crowded, a little luck. Else a stroll. */
    #choosePatch(cow) {
        let best = null;
        let bestScore = -Infinity;
        for (const patch of this.patches) {
            if (patch.amount < 0.2) continue;
            const crowd = this.cows.filter((other) => other !== cow && other.patch === patch).length;
            const score =
                patch.amount - Math.hypot(patch.x - cow.x, patch.z - cow.z) / 60 - crowd * 0.35 + this.random() * 0.2;
            if (score > bestScore) {
                best = patch;
                bestScore = score;
            }
        }
        cow.state = "walk";
        cow.patch = best;
        if (best) {
            const angle = this.random() * Math.PI * 2;
            const r = best.radius * 0.4 * this.random();
            cow.goal = { x: best.x + Math.sin(angle) * r, z: best.z + Math.cos(angle) * r };
        } else {
            cow.goal = {
                x: this.#between(this.bounds.minX, this.bounds.maxX),
                z: this.#between(this.bounds.minZ, this.bounds.maxZ),
            };
        }
    }

    /** Use a free pile (or the oldest one) from the fixed pool. */
    #dropPoop(x, z) {
        let slot = this.poops.find((poop) => !poop.active);
        if (!slot) slot = this.poops.reduce((oldest, poop) => (poop.age > oldest.age ? poop : oldest));
        const b = this.bounds;
        slot.active = true;
        slot.x = Math.min(b.maxX, Math.max(b.minX, x));
        slot.z = Math.min(b.maxZ, Math.max(b.minZ, z));
        slot.age = 0;
        slot.suck = 0;
        return slot;
    }

    #agePoops(dt) {
        const lifetime = this.config.poop.lifetime;
        for (const poop of this.poops) {
            if (!poop.active) continue;
            poop.age += dt;
            if (poop.age >= lifetime) poop.active = false;
        }
    }

    #clamp(cow) {
        const b = this.bounds;
        cow.x = Math.min(b.maxX, Math.max(b.minX, cow.x));
        cow.z = Math.min(b.maxZ, Math.max(b.minZ, cow.z));
    }

    #between(min, max) {
        return min + (max - min) * this.random();
    }
}

export { CowGame, COW_CONFIG };
