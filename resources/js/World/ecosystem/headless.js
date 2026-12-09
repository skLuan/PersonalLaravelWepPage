import { Ecosystem } from "./Ecosystem.js";

/**
 * Move every live squid straight toward its target. A stand-in for the Yuka
 * steering the levels use, good enough to calibrate the rules without WebGL.
 *
 * @param {Ecosystem} eco
 * @param {number} dt seconds
 * @param {number} baseSpeed world units per second at speed multiplier 1
 */
function moveSquids(eco, dt, baseSpeed = 3) {
    for (const squid of eco.squids) {
        if (!squid.alive) continue;
        const dx = squid.target.x - squid.x;
        const dz = squid.target.z - squid.z;
        const d = Math.hypot(dx, dz);
        if (d < 1e-6) continue;
        const step = Math.min(d, baseSpeed * squid.speed * dt);
        squid.x += (dx / d) * step;
        squid.z += (dz / d) * step;
    }
}

/**
 * Run an ecosystem with no rendering, for tests and calibration.
 *
 * @param {object} [options]
 * @param {number} [options.seed]
 * @param {number} [options.seconds] simulated time
 * @param {number} [options.dt] step
 * @param {object} [options.config] overrides of ECOSYSTEM_CONFIG
 * @param {number} [options.baseSpeed]
 * @param {(t: number) => {x: number, z: number}} [options.avatarAt] the visitor's pointer over time
 * @param {object|((avatar: {x: number, z: number}) => object)} [options.view] the visible
 *   rect {minX, maxX, minZ, maxZ}, or a function of the avatar; by default it
 *   follows the avatar's z like the camera follows the scroll
 * @param {(eco: Ecosystem) => void} [options.setup] add plants, predators…
 * @param {number} [options.sampleEvery] seconds between timeline samples
 */
function runHeadless({
    seed = 1,
    seconds = 600,
    dt = 1 / 30,
    config = {},
    baseSpeed = 3,
    avatarAt = () => ({ x: 0, z: 0 }),
    view = (avatar) => ({ minX: -60, maxX: 60, minZ: avatar.z - 44, maxZ: avatar.z + 44 }),
    setup = () => {},
    sampleEvery = 10,
} = {}) {
    const start = avatarAt(0);
    const eco = new Ecosystem({ seed, config, avatar: start });
    const viewFor = typeof view === "function" ? view : () => view;
    const rect = { ...viewFor(start) };
    eco.setView(rect);
    setup(eco);

    const counts = {};
    const timeline = [];
    let nextSample = 0;
    for (let t = 0; t < seconds; t += dt) {
        const avatar = avatarAt(t);
        eco.setAvatar(avatar.x, avatar.z);
        Object.assign(rect, viewFor(avatar));
        moveSquids(eco, dt, baseSpeed);
        for (const event of eco.step(dt)) counts[event.type] = (counts[event.type] ?? 0) + 1;
        if (t >= nextSample) {
            nextSample += sampleEvery;
            const { alive, hunger, school } = eco.stats;
            timeline.push({ t: Math.round(t), alive, hunger: Math.round(hunger * 100) / 100, school });
        }
    }
    return { eco, stats: eco.stats, events: counts, timeline };
}

export { moveSquids, runHeadless };
