import { createRandom } from "./random.js";

/**
 * Tuning for the ecosystem (docs/ecosystem.md), calibrated with the lab level
 * (`/lab`) and the headless runner (ecosystem/headless.js). Base set by Luan
 * in the lab on 2026-12-08 (eatRate, avatar emit, plant regen, catchChance,
 * leash); the rest are still first guesses. Units: world units (the squids' y = 0
 * plane), seconds, and "food", where 1 food fills one squid's hunger from
 * empty to full.
 */
const ECOSYSTEM_CONFIG = {
    population: {
        /** Squids the level creates (alive or not); the hard cap. */
        slots: 10,
        /** Squids at the start and after each hatch. */
        start: 5,
        /** Most squids alive right now (posts read will raise it, up to `slots`). */
        maxAlive: 5,
        /** A new squid is born when every squid is above this hunger for `breedAfter` s. */
        breedAbove: 0.75,
        breedAfter: 20,
        /**
         * Seconds from the last death to the hatch (end of a cycle). Long enough
         * for the sequence on the pages (systems/Hatchery.js): the jelly dims,
         * the star below shows, the camera sinks to the nest, the eggs hatch.
         */
        hatchDelay: 8,
    },
    hunger: {
        /** Hunger lost per second (1 / seconds from full to empty). */
        drain: 1 / 60,
        /** Each squid's drain is scaled by a random factor in 1 ± this, so some get hungry first. */
        drainSpread: 0.3,
        /** Food a squid eats per second while at a source. */
        eatRate: 0.13,
        /** The school goes for food when its average hunger drops below this. */
        seekBelow: 0.6,
        /** …and stays until every member is above this (or the source runs low). */
        fullAt: 0.95,
        /** Below this a squid leaves the school for the nearest food it can find. */
        hungryAt: 0.3,
        /** A foraging or lost squid goes back to the school above this. */
        rejoinAt: 0.6,
        /** Seconds at zero hunger before a squid dies. */
        starveGrace: 6,
    },
    school: {
        /** Sources farther than this from the avatar are never picked: the school stays with the visitor. */
        leash: 25,
        /** A source needs this much food to be worth moving the school to. */
        minAmount: 0.8,
        /** The school leaves a source below this fraction of its capacity. */
        leaveBelow: 0.15,
        /** Radius of the ring the school forms around a source / around the avatar. */
        ring: 3.5,
        avatarRing: 9,
        /** Radians per second the ring turns (the school circles). */
        spin: 0.25,
        /**
         * Food is only picked inside the view grown by this margin: the
         * candidates follow the viewport while scrolling.
         */
        viewMargin: 4,
        /** A squid this far outside the view swims back to the avatar (Luan, 2026-12-08). */
        offscreen: 2,
    },
    forage: {
        /** How far a hungry squid looks for food on its own. */
        radius: 30,
        /** Farther than this from the avatar a foraging squid is lost. */
        lostDistance: 60,
        /** A lost squid rejoins when the avatar comes this close (more than the leash, so the school's own plants never count as lost). */
        rejoinDistance: 40,
        /** Predator lures look this many times closer than they are. */
        lureWeight: 2,
        /** Seconds between a lost squid's new wander points. */
        wanderEvery: 4,
    },
    /** Speed multipliers (the level's squid maxSpeed is 1). */
    speed: {
        idle: 0.8,
        travel: 1,
        hungry: 1.5,
        lost: 0.7,
        /**
         * Keeping up with a fast scroll. A school or foraging squid farther than
         * `catchUpFrom` from the avatar speeds up by `catchUpPerUnit` per unit
         * beyond it; an off-screen one gets at least `catchUp` plus that per
         * unit outside the view. Never above `catchUpMax`.
         */
        catchUpFrom: 12,
        catchUp: 2,
        catchUpPerUnit: 0.3,
        catchUpMax: 8,
    },
    sources: {
        /**
         * The visitor's light: always emitting plankton, enough to keep a full
         * school (10) alive, but only a snack: it fills a squid up to `fillsTo`.
         * Real meals come from plants.
         */
        avatar: { capacity: 1, emit: 0.47, reach: 12, fillsTo: 0.45 },
        /** Bioluminescent plants: a good meal (~10 s for 5 squids), then they regrow. */
        plant: { capacity: 4, regen: 0.04, reach: 5 },
        /** Predator lights: a little plankton, and a chance to catch whoever comes. */
        predator: { capacity: 0.5, regen: 0.02, reach: 3, catchChance: 0.5 },
        /**
         * The submarine's pellets (World's FoodDropper), bridged in by the
         * level. A `snack`: a school squid below `hunger.seekBelow` may dart
         * off alone for one nearby, then rejoin.
         */
        pellet: { capacity: 0.35, reach: 2.5, snack: true },
        /** Drifting plankton ("star dust") that appears outside the view. */
        drift: { capacity: 0.4, reach: 3, max: 12, spawnEvery: 4, life: 40, speed: 0.6, band: 20 },
    },
};

/** Deep merge into a fresh copy, so an instance never mutates the defaults. */
function mergeConfig(base, overrides = {}) {
    const out = structuredClone(base);
    for (const [key, value] of Object.entries(overrides)) {
        out[key] =
            value && typeof value === "object" && !Array.isArray(value) && base[key] && typeof base[key] === "object"
                ? mergeConfig(base[key], value)
                : value;
    }
    return out;
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * The ecosystem's rules, with no rendering: food sources, squids with hunger,
 * the school's choices, predators, deaths and hatching. A level feeds it the
 * avatar position, the visible area and the squids' real positions, calls
 * `step(dt)`, and steers each squid to `squid.target` at `squid.speed`.
 *
 * Deterministic for a given seed and inputs, so it can be unit-tested and
 * calibrated headless (ecosystem/headless.js).
 */
class Ecosystem {
    /**
     * @param {object} [options]
     * @param {number} [options.seed]
     * @param {object} [options.config] partial overrides of ECOSYSTEM_CONFIG
     * @param {{x: number, z: number}} [options.avatar] starting avatar position
     * @param {number} [options.alive] squids alive at the start (default population.start;
     *   the pages pass the school the visitor left on the last page)
     * @param {number} [options.generation] the cycle this school belongs to
     */
    constructor({ seed = 1, config = {}, avatar = { x: 0, z: 0 }, alive = null, generation = 1 } = {}) {
        this.seed = seed;
        this.random = createRandom(seed);
        this.config = mergeConfig(ECOSYSTEM_CONFIG, config);
        this.time = 0;
        this.generation = Math.max(1, Math.floor(generation) || 1);
        this.deaths = { starved: 0, caught: 0 };
        this.view = null;
        this.nest = null;
        this.schoolSource = null;
        this.hatchTimer = null;
        this.breedTimer = 0;
        this.driftTimer = 0;
        this.nextId = 1;

        this.sources = [];
        this.avatar = this.addSource({ kind: "avatar", x: avatar.x, z: avatar.z });
        this.avatar.amount = this.avatar.capacity;

        const { slots, start } = this.config.population;
        const startAlive = alive === null || alive === undefined ? start : Math.max(0, Math.floor(alive) || 0);
        this.squids = Array.from({ length: slots }, (_, index) => ({
            id: index,
            alive: false,
            state: "dead",
            x: avatar.x,
            z: avatar.z,
            hunger: 1,
            starving: 0,
            source: null,
            eating: false,
            rolledOn: null,
            wanderIn: 0,
            wander: { x: 0, z: 0 },
            appetite: 1,
            cause: null,
            target: { x: avatar.x, z: avatar.z },
            speed: 1,
            /** Off screen and swimming back to the avatar. */
            returning: false,
            /** Darting off for a pellet (a snack), not foraging out of hunger. */
            snacking: false,
        }));
        for (let i = 0; i < Math.min(startAlive, slots); i++) this.#revive(this.squids[i], avatar, 6);
    }

    // ── Inputs ────────────────────────────────────────────────────────────

    /** Where the visitor's avatar is (the pointer, in the world). */
    setAvatar(x, z) {
        this.avatar.x = x;
        this.avatar.z = z;
    }

    /** The visible part of the y = 0 plane; drifting plankton appears just outside it. */
    setView(view) {
        this.view = view;
    }

    /** Where eggs hatch at the end of a cycle (defaults to the avatar). */
    setNest(x, z) {
        this.nest = { x, z };
    }

    /** Raise or lower how many squids may live at once (never above the slots). */
    setMaxAlive(count) {
        this.config.population.maxAlive = Math.max(1, Math.min(count, this.config.population.slots));
    }

    /**
     * Add a food source. `kind` is "plant", "predator", "drift" or "avatar";
     * anything else in the object overrides that kind's config.
     */
    addSource({ kind, x, z, ...overrides }) {
        const base = this.config.sources[kind];
        if (!base) throw new Error(`Unknown source kind "${kind}"`);
        const source = {
            id: this.nextId++,
            kind,
            x,
            z,
            capacity: base.capacity,
            regen: base.regen ?? 0,
            emit: base.emit ?? 0,
            reach: base.reach,
            catchChance: base.catchChance ?? 0,
            fillsTo: base.fillsTo ?? 1,
            snack: base.snack ?? false,
            vx: 0,
            vz: 0,
            life: Infinity,
            strikes: 0,
            /** Sim time of a lure's last catch (for its flash). */
            lastStrike: -Infinity,
            ...overrides,
            /** Keys set for this source only; refreshSources() leaves them alone. */
            own: Object.keys(overrides),
        };
        source.amount = overrides.amount ?? source.capacity;
        this.sources.push(source);
        return source;
    }

    /**
     * Re-read every source's numbers from the config (after the rules changed,
     * e.g. from the lab panel), except the ones a source set for itself.
     */
    refreshSources() {
        const keys = ["capacity", "regen", "emit", "reach", "catchChance", "fillsTo"];
        for (const source of this.sources) {
            const base = this.config.sources[source.kind];
            for (const key of keys) {
                if (source.own.includes(key) || base[key] === undefined) continue;
                source[key] = base[key];
            }
            source.amount = Math.min(source.amount, source.capacity);
        }
    }

    removeSource(source) {
        const index = this.sources.indexOf(source);
        if (index === -1 || source === this.avatar) return;
        this.sources.splice(index, 1);
        if (this.schoolSource === source) this.schoolSource = null;
        for (const squid of this.squids) if (squid.source === source) squid.source = null;
    }

    // ── Queries ───────────────────────────────────────────────────────────

    get alive() {
        return this.squids.filter((squid) => squid.alive);
    }

    get stats() {
        const alive = this.alive;
        const hunger = alive.length ? alive.reduce((sum, squid) => sum + squid.hunger, 0) / alive.length : 0;
        return {
            time: this.time,
            generation: this.generation,
            alive: alive.length,
            maxAlive: this.config.population.maxAlive,
            hunger,
            deaths: { ...this.deaths },
            school: this.schoolSource?.kind ?? null,
            states: alive.reduce((counts, squid) => ({ ...counts, [squid.state]: (counts[squid.state] ?? 0) + 1 }), {}),
        };
    }

    /** 0 → 1 while the eggs wait to hatch after the last death; null during a cycle. */
    get hatchProgress() {
        if (this.hatchTimer === null) return null;
        const delay = this.config.population.hatchDelay;
        return delay > 0 ? Math.min(1, Math.max(0, 1 - this.hatchTimer / delay)) : 1;
    }

    // ── The step ──────────────────────────────────────────────────────────

    /**
     * Advance the rules by `dt` seconds. Squid positions (`x`, `z`) must be
     * up to date (the level copies them from its vehicles first).
     * @returns {{type: string, squid?: object, source?: object}[]} what happened
     */
    step(dt) {
        const events = [];
        if (!(dt > 0)) return events;
        this.time += dt;

        this.#updateSources(dt);
        this.#updateHunger(dt, events);
        this.#chooseSchoolSource();
        for (const squid of this.squids) if (squid.alive) this.#updateSquid(squid, dt, events);
        this.#eat(dt);
        this.#steer(events);
        this.#updatePopulation(dt, events);
        return events;
    }

    #updateSources(dt) {
        const { drift } = this.config.sources;
        for (const source of [...this.sources]) {
            const growth = source.kind === "avatar" ? source.emit : source.regen;
            source.amount = Math.min(source.capacity, source.amount + growth * dt);
            if (source.kind !== "drift") continue;
            source.x += source.vx * dt;
            source.z += source.vz * dt;
            source.life -= dt;
            if (source.life <= 0 || source.amount <= 0.02 || this.#tooFarOut(source)) this.removeSource(source);
        }

        if (!this.view) return;
        this.driftTimer += dt;
        while (this.driftTimer >= drift.spawnEvery) {
            this.driftTimer -= drift.spawnEvery;
            if (this.sources.filter((s) => s.kind === "drift").length < drift.max) this.#spawnDrift();
        }
    }

    /** How far a point is outside the view (0 inside, or with no view). */
    outsideView(point) {
        if (!this.view) return 0;
        const { minX, maxX, minZ, maxZ } = this.view;
        const dx = Math.max(minX - point.x, 0, point.x - maxX);
        const dz = Math.max(minZ - point.z, 0, point.z - maxZ);
        return Math.hypot(dx, dz);
    }

    #inView(point) {
        return this.outsideView(point) <= this.config.school.viewMargin;
    }

    #tooFarOut(source) {
        if (!this.view) return false;
        const margin = this.config.sources.drift.band * 3;
        const { minX, maxX, minZ, maxZ } = this.view;
        return source.x < minX - margin || source.x > maxX + margin || source.z < minZ - margin || source.z > maxZ + margin;
    }

    /** Plankton appears in the shadows: a band just outside one edge of the view, drifting slowly. */
    #spawnDrift() {
        const { band, life, speed } = this.config.sources.drift;
        const { minX, maxX, minZ, maxZ } = this.view;
        const r = this.random;
        const out = 2 + r() * band;
        const side = Math.floor(r() * 4);
        const along = (min, max) => min + r() * (max - min);
        const position = [
            { x: minX - out, z: along(minZ, maxZ) },
            { x: maxX + out, z: along(minZ, maxZ) },
            { x: along(minX, maxX), z: minZ - out },
            { x: along(minX, maxX), z: maxZ + out },
        ][side];
        const angle = r() * Math.PI * 2;
        this.addSource({
            kind: "drift",
            ...position,
            vx: Math.cos(angle) * speed,
            vz: Math.sin(angle) * speed,
            life: life * (0.6 + r() * 0.8),
        });
    }

    #updateHunger(dt, events) {
        const { drain, starveGrace } = this.config.hunger;
        for (const squid of this.squids) {
            if (!squid.alive) continue;
            squid.hunger = Math.max(0, squid.hunger - drain * squid.appetite * dt);
            squid.starving = squid.hunger > 0 ? 0 : squid.starving + dt;
            if (squid.starving > starveGrace) this.#kill(squid, "starved", events);
        }
    }

    /** The school's meal: stay while it lasts, otherwise the best source near the avatar, otherwise the avatar. */
    #chooseSchoolSource() {
        const { seekBelow, fullAt } = this.config.hunger;
        const { leash, minAmount, leaveBelow } = this.config.school;
        const members = this.squids.filter((squid) => squid.alive && squid.state === "school");
        if (!members.length) return;

        const average = members.reduce((sum, squid) => sum + squid.hunger, 0) / members.length;
        const allFull = members.every((squid) => squid.hunger >= fullAt);
        const current = this.schoolSource;

        if (current && current !== this.avatar) {
            const stay =
                this.sources.includes(current) &&
                !allFull &&
                current.amount >= current.capacity * leaveBelow &&
                distance(current, this.avatar) <= leash;
            if (stay && this.#inView(current)) return;
        }
        if (average >= seekBelow || allFull) {
            this.schoolSource = this.avatar;
            return;
        }

        let best = this.avatar;
        let bestScore = 0;
        for (const source of this.sources) {
            if (source.kind !== "plant" || source.amount < minAmount || !this.#inView(source)) continue;
            const away = distance(source, this.avatar);
            if (away > leash) continue;
            const score = source.amount / (1 + away / 20);
            if (score > bestScore) {
                best = source;
                bestScore = score;
            }
        }
        this.schoolSource = best;
    }

    #updateSquid(squid, dt, events) {
        const { hungryAt, rejoinAt } = this.config.hunger;
        const { lostDistance, rejoinDistance, wanderEvery } = this.config.forage;
        const fromAvatar = distance(squid, this.avatar);
        if (squid.state !== "forage") squid.snacking = false;

        if (squid.state === "school") {
            squid.source = this.schoolSource;
            const snack = !squid.eating && squid.hunger < this.config.hunger.seekBelow ? this.#nearestSnack(squid) : null;
            if (snack) {
                squid.state = "forage";
                squid.source = snack;
                squid.snacking = true;
            } else if (squid.hunger < hungryAt && !squid.eating) {
                // Starving and getting nothing here: go for the nearest food, unless the
                // school is already heading to a meal that is closer.
                const own = this.#nearestFood(squid);
                const meal = this.schoolSource && this.schoolSource !== this.avatar ? this.schoolSource : null;
                if (own && (!meal || distance(squid, own) < distance(squid, meal))) {
                    squid.state = "forage";
                    squid.source = own;
                }
            }
        } else if (squid.state === "forage") {
            const gone = !squid.source || !this.sources.includes(squid.source) || squid.source.amount <= 0.02;
            if (squid.snacking && (gone || squid.hunger >= 0.98)) {
                // A snack run ends with the snack (eaten up): back to the school, never on to a lure.
                squid.state = "school";
                squid.snacking = false;
                squid.source = this.schoolSource;
                return;
            }
            if (squid.snacking) return; // finish the pellet first
            if (gone) squid.source = this.#nearestFood(squid);
            if (squid.hunger >= rejoinAt || (!squid.source && fromAvatar <= rejoinDistance)) {
                squid.state = "school";
            } else if (!squid.source || fromAvatar > lostDistance) {
                squid.state = "lost";
                squid.wanderIn = 0;
                events.push({ type: "lost", squid });
            }
        } else if (squid.state === "lost") {
            if (fromAvatar <= rejoinDistance) {
                squid.state = "school";
                events.push({ type: "found", squid });
            } else {
                squid.source = squid.hunger < rejoinAt ? this.#nearestFood(squid) : null;
                squid.wanderIn -= dt;
                if (squid.wanderIn <= 0) {
                    const r = this.random;
                    squid.wanderIn = wanderEvery;
                    squid.wander = { x: squid.x + (r() - 0.5) * 30, z: squid.z + (r() - 0.5) * 30 };
                }
            }
        }

        // A lure gets one try per visit.
        const source = squid.source;
        if (source?.kind === "predator" && distance(squid, source) <= source.reach) {
            if (squid.rolledOn !== source.id) {
                squid.rolledOn = source.id;
                if (this.random() < source.catchChance) {
                    source.strikes++;
                    source.lastStrike = this.time;
                    this.#kill(squid, "caught", events, source);
                }
            }
        } else if (squid.rolledOn !== null && (!source || source.id !== squid.rolledOn)) {
            squid.rolledOn = null;
        }
    }

    /** The food a hungry squid alone would go for: any non-avatar source, lures look closer. */
    #nearestFood(squid) {
        const { radius, lureWeight } = this.config.forage;
        let best = null;
        let bestDistance = radius;
        for (const source of this.sources) {
            if (source === this.avatar || source.amount < 0.1 || !this.#inView(source)) continue;
            const d = distance(squid, source) / (source.kind === "predator" ? lureWeight : 1);
            if (d < bestDistance) {
                best = source;
                bestDistance = d;
            }
        }
        return best;
    }

    /** The nearest snack source (a pellet) in reach of a school squid, inside the view. */
    #nearestSnack(squid) {
        let best = null;
        let bestDistance = this.config.forage.radius;
        for (const source of this.sources) {
            if (!source.snack || source.amount < 0.05 || !this.#inView(source)) continue;
            const d = distance(squid, source);
            if (d < bestDistance) {
                best = source;
                bestDistance = d;
            }
        }
        return best;
    }

    #eat(dt) {
        const { eatRate } = this.config.hunger;
        for (const squid of this.squids) {
            squid.eating = false;
            const source = squid.alive ? squid.source : null;
            if (!source || distance(squid, source) > source.reach) continue;
            if (source.snack) {
                // A snack (pellet) is one bite: whoever touches it eats it whole.
                squid.hunger = Math.min(1, squid.hunger + source.amount);
                source.amount = 0;
                squid.eating = true;
                continue;
            }
            const bite = Math.min(eatRate * dt, source.amount, source.fillsTo - squid.hunger);
            if (bite <= 0) continue;
            source.amount -= bite;
            squid.hunger += bite;
            squid.eating = true;
        }
    }

    /** Each squid's target point and speed for the level to steer to. */
    #steer(events) {
        const { ring, avatarRing, spin } = this.config.school;
        const { speed } = this.config;
        const members = this.squids.filter((squid) => squid.alive && squid.state === "school");
        members.forEach((squid, index) => {
            const source = this.schoolSource ?? this.avatar;
            const radius = source === this.avatar ? avatarRing : ring;
            const angle = (index / members.length) * Math.PI * 2 + this.time * spin;
            squid.target.x = source.x + Math.cos(angle) * radius;
            squid.target.z = source.z + Math.sin(angle) * radius;
            const going = distance(squid, source) > radius + 2;
            squid.speed = source === this.avatar && !going ? speed.idle : going && squid.hunger < 0.5 ? speed.hungry : speed.travel;
        });

        for (const squid of this.squids) {
            if (!squid.alive || squid.state === "school") continue;
            const goal = squid.source ?? squid.wander;
            squid.target.x = goal.x;
            squid.target.z = goal.z;
            squid.speed = squid.state === "lost" && !squid.source ? speed.lost : speed.hungry;
        }

        // Off screen (e.g. after a fast scroll): back to the avatar, faster the farther out.
        // School and foraging squids lagging behind the avatar speed up too, so they stay on screen.
        const { offscreen } = this.config.school;
        for (const squid of this.squids) {
            if (squid.alive && (squid.state === "school" || squid.state === "forage")) {
                const lag = distance(squid, this.avatar) - speed.catchUpFrom;
                if (lag > 0) squid.speed = Math.max(squid.speed, Math.min(speed.catchUpMax, 1 + lag * speed.catchUpPerUnit));
            }
            const outside = squid.alive ? this.outsideView(squid) : 0;
            const returning = outside > offscreen;
            if (returning) {
                if (!squid.returning) events.push({ type: "return", squid });
                if (squid.state === "lost") events.push({ type: "found", squid });
                if (squid.state !== "school") {
                    squid.state = "school";
                    squid.source = this.schoolSource;
                }
                squid.target.x = this.avatar.x;
                squid.target.z = this.avatar.z;
                squid.speed = Math.min(speed.catchUpMax, Math.max(squid.speed, speed.catchUp + outside * speed.catchUpPerUnit));
            }
            squid.returning = returning;
        }
    }

    #updatePopulation(dt, events) {
        const { start, maxAlive, breedAbove, breedAfter, hatchDelay } = this.config.population;
        const alive = this.alive;

        if (!alive.length) {
            if (this.hatchTimer === null) {
                this.hatchTimer = hatchDelay;
                events.push({ type: "cycleEnd", generation: this.generation });
            }
            this.hatchTimer -= dt;
            if (this.hatchTimer <= 0) {
                this.hatchTimer = null;
                this.generation++;
                const nest = this.nest ?? this.avatar;
                for (let i = 0; i < Math.min(start, maxAlive); i++) this.#revive(this.squids[i], nest, 3);
                this.schoolSource = null;
                events.push({ type: "hatch", generation: this.generation });
            }
            return;
        }

        const thriving = alive.length < maxAlive && alive.every((squid) => squid.hunger >= breedAbove);
        this.breedTimer = thriving ? this.breedTimer + dt : 0;
        if (this.breedTimer >= breedAfter) {
            this.breedTimer = 0;
            const slot = this.squids.find((squid) => !squid.alive);
            const near = alive[Math.floor(this.random() * alive.length)];
            if (slot) {
                this.#revive(slot, near, 2);
                events.push({ type: "born", squid: slot });
            }
        }
    }

    #revive(squid, around, spread) {
        const r = this.random;
        squid.alive = true;
        squid.state = "school";
        squid.x = around.x + (r() - 0.5) * 2 * spread;
        squid.z = around.z + (r() - 0.5) * 2 * spread;
        squid.hunger = 1;
        squid.appetite = 1 + (r() * 2 - 1) * this.config.hunger.drainSpread;
        squid.starving = 0;
        squid.source = null;
        squid.eating = false;
        squid.rolledOn = null;
        squid.cause = null;
        squid.returning = false;
        squid.snacking = false;
        squid.target.x = squid.x;
        squid.target.z = squid.z;
    }

    #kill(squid, cause, events, source = null) {
        if (!squid.alive) return;
        squid.alive = false;
        squid.state = "dead";
        squid.cause = cause;
        squid.source = null;
        squid.eating = false;
        this.deaths[cause] = (this.deaths[cause] ?? 0) + 1;
        events.push({ type: cause, squid, source });
    }
}

export { Ecosystem, ECOSYSTEM_CONFIG, mergeConfig };
