import { describe, expect, it } from 'vitest';
import { Ecosystem, ECOSYSTEM_CONFIG } from '../../../resources/js/World/ecosystem/Ecosystem.js';
import { moveSquids, runHeadless } from '../../../resources/js/World/ecosystem/headless.js';
import { createRandom } from '../../../resources/js/World/ecosystem/random.js';

/** Step an ecosystem with the headless mover; returns every event. */
function run(eco, seconds, { dt = 1 / 30, avatarAt = null } = {}) {
    const events = [];
    for (let t = 0; t < seconds; t += dt) {
        if (avatarAt) {
            const { x, z } = avatarAt(t);
            eco.setAvatar(x, z);
        }
        moveSquids(eco, dt);
        events.push(...eco.step(dt));
    }
    return events;
}

describe('random', () => {
    it('is repeatable per seed', () => {
        const a = createRandom(42);
        const b = createRandom(42);
        const c = createRandom(43);
        const seq = (r) => Array.from({ length: 5 }, r);
        expect(seq(a)).toEqual(seq(b));
        expect(seq(createRandom(42))).not.toEqual(seq(c));
    });
});

describe('Ecosystem', () => {
    it('starts with 5 of 10 squids alive, full, around the avatar', () => {
        const eco = new Ecosystem({ avatar: { x: 10, z: -5 } });
        expect(eco.squids).toHaveLength(10);
        expect(eco.alive).toHaveLength(5);
        for (const squid of eco.alive) {
            expect(squid.hunger).toBe(1);
            expect(Math.hypot(squid.x - 10, squid.z + 5)).toBeLessThan(9);
        }
    });

    it('never mutates the defaults', () => {
        const eco = new Ecosystem({ config: { hunger: { drain: 1 } } });
        eco.setMaxAlive(9);
        expect(ECOSYSTEM_CONFIG.hunger.drain).toBe(1 / 60);
        expect(ECOSYSTEM_CONFIG.population.maxAlive).toBe(5);
        expect(eco.config.population.maxAlive).toBe(9);
        eco.setMaxAlive(50);
        expect(eco.config.population.maxAlive).toBe(10); // the slots are the cap
    });

    it('is deterministic for a seed', () => {
        const setup = (eco) => {
            eco.addSource({ kind: 'plant', x: 20, z: -10 });
            eco.addSource({ kind: 'predator', x: 30, z: 20 });
        };
        const options = { seconds: 300, setup, config: { population: { start: 10, maxAlive: 10 } } };
        const a = runHeadless({ seed: 7, ...options });
        const b = runHeadless({ seed: 7, ...options });
        expect(a.stats).toEqual(b.stats);
        expect(a.timeline).toEqual(b.timeline);
    });

    it('the avatar alone keeps the school alive, as a snack (never full)', () => {
        const { stats, events } = runHeadless({ seconds: 1200 });
        expect(stats.alive).toBe(5);
        expect(events.starved ?? 0).toBe(0);
        expect(stats.hunger).toBeLessThanOrEqual(ECOSYSTEM_CONFIG.sources.avatar.fillsTo + 0.01);
        expect(stats.hunger).toBeGreaterThan(0.3);
    });

    it('a hungry school goes to a plant near the avatar, eats, and the plant regrows', () => {
        const eco = new Ecosystem();
        const plant = eco.addSource({ kind: 'plant', x: 20, z: 0 });
        eco.addSource({ kind: 'plant', x: 200, z: 0 }); // outside the leash: never picked
        for (const squid of eco.alive) squid.hunger = 0.4;

        run(eco, 2);
        expect(eco.schoolSource).toBe(plant);
        run(eco, 20);
        expect(eco.alive.every((squid) => squid.hunger > 0.6)).toBe(true);
        const eaten = plant.amount;
        expect(eaten).toBeLessThan(plant.capacity);

        eco.config.hunger.drain = 0; // nobody gets hungry again
        run(eco, 30);
        expect(eco.schoolSource).toBe(eco.avatar);
        expect(plant.amount).toBeGreaterThan(eaten);
    });

    it('a starving squid leaves the school for the nearest food, and a lure can catch it', () => {
        // No avatar snack: with it, a hungry squid would just eat by the visitor.
        const eco = new Ecosystem({
            config: { sources: { predator: { catchChance: 1 }, avatar: { emit: 0, capacity: 0 } } },
        });
        const lure = eco.addSource({ kind: 'predator', x: 15, z: 0 });
        const [hungry, ...rest] = eco.alive;
        hungry.hunger = 0.1;
        for (const squid of rest) squid.hunger = 1;

        const events = run(eco, 15);
        expect(events.some((e) => e.type === 'caught' && e.squid === hungry && e.source === lure)).toBe(true);
        expect(hungry.alive).toBe(false);
        expect(lure.strikes).toBe(1);
        expect(eco.deaths.caught).toBe(1);
        expect(rest.every((squid) => squid.alive)).toBe(true);
    });

    it('a squid far from the avatar with no food is lost until the avatar comes back', () => {
        const eco = new Ecosystem({ config: { sources: { avatar: { emit: 0, capacity: 0 } }, hunger: { drain: 0 } } });
        const [squid] = eco.alive;
        squid.state = 'forage';
        squid.hunger = 0.2;
        squid.x = 100;

        let events = run(eco, 1);
        expect(squid.state).toBe('lost');
        expect(events.some((e) => e.type === 'lost')).toBe(true);

        events = run(eco, 1, { avatarAt: () => ({ x: squid.x + 5, z: squid.z }) });
        expect(squid.state).toBe('school');
        expect(events.some((e) => e.type === 'found')).toBe(true);
    });

    it('without food everyone starves, the cycle ends, and eggs hatch at the nest', () => {
        const eco = new Ecosystem({ config: { sources: { avatar: { emit: 0, capacity: 0 } } } });
        eco.setNest(-30, 40);
        // The slowest appetite empties in ~86 s, +6 s grace, +6 s to hatch.
        const events = [];
        for (let t = 0; t < 120 && !events.some((e) => e.type === 'hatch'); t += 1 / 30) {
            moveSquids(eco, 1 / 30);
            events.push(...eco.step(1 / 30));
        }
        const types = events.map((e) => e.type);
        expect(types.filter((t) => t === 'starved')).toHaveLength(5);
        expect(types).toContain('cycleEnd');
        expect(types).toContain('hatch');
        expect(eco.generation).toBe(2);
        expect(eco.alive).toHaveLength(5);
        for (const squid of eco.alive) expect(Math.hypot(squid.x + 30, squid.z - 40)).toBeLessThan(5);
    });

    it('a well-fed school grows up to maxAlive, never past it', () => {
        const eco = new Ecosystem({ config: { hunger: { drain: 0 }, population: { breedAfter: 5 } } });
        eco.setMaxAlive(7);
        const events = run(eco, 60);
        expect(events.filter((e) => e.type === 'born')).toHaveLength(2);
        expect(eco.alive).toHaveLength(7);
    });

    it('drifting plankton appears outside the view, drifts and fades', () => {
        const eco = new Ecosystem({ config: { hunger: { drain: 0 } } });
        const view = { minX: -40, maxX: 40, minZ: -30, maxZ: 30 };
        eco.setView(view);
        run(eco, 60);
        const drift = eco.sources.filter((s) => s.kind === 'drift');
        expect(drift.length).toBeGreaterThan(0);
        expect(drift.length).toBeLessThanOrEqual(ECOSYSTEM_CONFIG.sources.drift.max);
        for (const s of drift.filter((d) => d.life > ECOSYSTEM_CONFIG.sources.drift.life * 1.3 - 4)) {
            const inside = s.x > view.minX && s.x < view.maxX && s.z > view.minZ && s.z < view.maxZ;
            expect(inside).toBe(false); // freshly spawned ones are still out of sight
        }
        run(eco, 200);
        const ids = new Set(drift.map((s) => s.id));
        expect(eco.sources.some((s) => ids.has(s.id))).toBe(false); // the first ones are gone
    });

    it('refreshes sources from changed rules, but keeps what a source set itself', () => {
        const eco = new Ecosystem();
        const plain = eco.addSource({ kind: 'plant', x: 0, z: 0 });
        const special = eco.addSource({ kind: 'plant', x: 5, z: 0, regen: 0.5 });
        eco.config.sources.plant.regen = 0.2;
        eco.config.sources.plant.capacity = 2;
        eco.config.sources.avatar.emit = 0;
        eco.refreshSources();
        expect(plain.regen).toBe(0.2);
        expect(special.regen).toBe(0.5);
        expect(plain.amount).toBeLessThanOrEqual(2);
        expect(eco.avatar.emit).toBe(0);
    });

    it('sends off-screen squids back to the avatar, faster the farther out', () => {
        const eco = new Ecosystem({ avatar: { x: 0, z: 0 } });
        eco.setView({ minX: -60, maxX: 60, minZ: -40, maxZ: 40 });
        eco.config.speed.catchUpFrom = 1000; // only the off-screen rule here
        const [near, far] = eco.alive;
        near.x = 0; near.z = 50; // 10 below the view
        far.x = 0; far.z = 90; // 50 below
        far.state = 'lost';
        const events = eco.step(0.1);
        const { catchUp, catchUpPerUnit, catchUpMax } = eco.config.speed;
        expect(near.returning && far.returning).toBe(true);
        expect(near.target).toEqual({ x: 0, z: 0 });
        expect(near.speed).toBeCloseTo(catchUp + 10 * catchUpPerUnit);
        expect(far.speed).toBe(Math.min(catchUpMax, catchUp + 50 * catchUpPerUnit));
        expect(far.state).toBe('school');
        expect(events.filter((e) => e.type === 'return')).toHaveLength(2);
        expect(events.some((e) => e.type === 'found' && e.squid === far)).toBe(true);
    });

    it('only picks food inside the view', () => {
        const eco = new Ecosystem({ avatar: { x: 0, z: 0 } });
        eco.setView({ minX: -60, maxX: 60, minZ: -10, maxZ: 10 });
        eco.config.school.leash = 100;
        eco.addSource({ kind: 'plant', x: 0, z: 30 }); // inside the leash, outside the view
        for (const squid of eco.alive) squid.hunger = 0.4;
        eco.step(0.1);
        expect(eco.schoolSource).toBe(eco.avatar);
        eco.setView({ minX: -60, maxX: 60, minZ: 0, maxZ: 40 });
        eco.step(0.1);
        expect(eco.schoolSource.kind).toBe('plant');
    });

    it('rejects unknown source kinds and never removes the avatar', () => {
        const eco = new Ecosystem();
        expect(() => eco.addSource({ kind: 'whale', x: 0, z: 0 })).toThrow(/whale/);
        eco.removeSource(eco.avatar);
        expect(eco.sources).toContain(eco.avatar);
    });
});
