import { Matrix4 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { World } from '../../../resources/js/World/World.js';
import { BlogLevel } from '../../../resources/js/World/levels/BlogLevel.js';
import { HomeLevel } from '../../../resources/js/World/levels/HomeLevel.js';
import { LabLevel } from '../../../resources/js/World/levels/LabLevel.js';
import { SEQUENCE } from '../../../resources/js/World/systems/Hatchery.js';
import { createPredatorLures, warningOf } from '../../../resources/js/World/components/predatorLures.js';
import { FOSA_KEY, SIM_EVENT, STATS_EVENT, createProgress } from '../../../resources/js/fosa/progress.js';
import {
    createFakeRenderer,
    fakeStorage,
    loadFakeModel,
    setScrollY,
    stubReducedMotion,
    trackListeners,
} from './support.js';

// La Fosa in the world: the lures (E5), the school kept between pages (E6)
// and the end of a cycle (star, nest, hatch).

const DAY = 24 * 60 * 60 * 1000;
let container;
let listeners;
let storage;
let clock;
let pageHeight;

const makeProgress = () => createProgress({ storage, events: document, now: () => clock });
const makeWorld = (options = {}) =>
    new World(container, { createRenderer: createFakeRenderer, loadModel: loadFakeModel, ...options });

/** What an earlier visit left on this device. */
function saved(state) {
    const base = { v: 1, since: clock, seen: clock, visits: 1, away: 0, generation: 1, school: null, points: 0 };
    storage.setItem(FOSA_KEY, JSON.stringify({ ...base, read: [], projects: [], subscribed: false, ...state }));
}

/** Every live squid starves on the next step. */
function starveAll(eco) {
    for (const squid of eco.alive) {
        squid.hunger = 0;
        squid.starving = 999;
    }
}

function run(level, seconds, step = 1 / 30) {
    for (let t = 0; t < seconds; t += step) level.tick(step);
}

beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    stubReducedMotion(false);
    setScrollY(0);
    storage = fakeStorage();
    clock = Date.UTC(2026, 11, 19, 12);
    delete globalThis.__fosaMemory;
    // A long page (an own getter on <html>; jsdom's is 0).
    pageHeight = 9000;
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, get: () => pageHeight });
    document.querySelector('[data-depth]'); // see world.test.js: jsdom's first query adds listeners
    listeners = trackListeners();
});

afterEach(() => {
    listeners.restore();
    container.remove();
    delete document.documentElement.scrollHeight;
    delete window.matchMedia;
});

describe('Predator lures (E5)', () => {
    it('warns as a squid closes in on the lure it goes for, never for one going elsewhere', () => {
        const lure = { kind: 'predator', x: 0, z: 0, reach: 3 };
        const squid = { alive: true, source: lure, x: 20, z: 0 };
        expect(warningOf(lure, [squid])).toBe(0);
        squid.x = 7.5; // 1.5 reaches out of the 3 that warn
        expect(warningOf(lure, [squid])).toBeCloseTo(0.5);
        squid.x = 2;
        expect(warningOf(lure, [squid])).toBe(1);
        squid.source = null;
        expect(warningOf(lure, [squid])).toBe(0);
        squid.source = lure;
        squid.alive = false;
        expect(warningOf(lure, [squid])).toBe(0);
    });

    it('draws one lure per predator, flashes on a catch and frees its GPU objects', () => {
        const lures = createPredatorLures({ capacity: 4 });
        const attr = (name) => lures.mesh.geometry.getAttribute(name).array;
        const predator = (x, z, extra = {}) => ({ kind: 'predator', x, z, reach: 3, capacity: 0.5, amount: 0.5, lastStrike: -Infinity, ...extra });
        const sources = [predator(1, 2, { amount: 0.25 }), { kind: 'plant', x: 0, z: 0 }, predator(-5, 9, { lastStrike: 10 })];
        lures.update(sources, [], 10.5, 1 / 30);
        expect(lures.mesh.count).toBe(2);
        expect(attr('aFull')[0]).toBeCloseTo(0.5);
        expect(attr('aStrike')[0]).toBe(99); // never struck
        expect(attr('aStrike')[1]).toBeCloseTo(0.5); // struck half a second ago
        const matrix = new Matrix4();
        lures.mesh.getMatrixAt(1, matrix);
        expect([matrix.elements[12], matrix.elements[14]]).toEqual([-5, 9]);

        lures.update(Array.from({ length: 9 }, (_, i) => predator(i, i)), [], 0, 0);
        expect(lures.mesh.count).toBe(4); // capped, never past the buffers

        const disposed = vi.fn();
        lures.mesh.geometry.addEventListener('dispose', disposed);
        lures.mesh.material.addEventListener('dispose', disposed);
        lures.dispose();
        expect(disposed).toHaveBeenCalledTimes(2);
    });

    it('home and blog lay lures down the page, below the hero, packed closer after a long absence', async () => {
        const lureZs = (level) => level.eco.sources.filter((s) => s.kind === 'predator').map((s) => s.z);
        let world = makeWorld({ progress: makeProgress() });
        let level = await world.loadLevel(HomeLevel);
        const usual = lureZs(level);
        expect(usual.length).toBeGreaterThanOrEqual(2);
        expect(Math.min(...usual)).toBeGreaterThan(30); // the first screen is safe
        level.tick(1 / 30);
        expect(level.ecosystem.lures.mesh.count).toBe(usual.length);
        world.dispose();

        saved({ away: 7 * DAY }); // a week away
        world = makeWorld({ progress: makeProgress() });
        level = await world.loadLevel(BlogLevel);
        expect(lureZs(level).length).toBeGreaterThanOrEqual(usual.length * 2);
        world.dispose();
    });
});

describe('The school between pages (E6)', () => {
    it('starts with the school and generation the visitor left, and saves each loss', async () => {
        saved({ school: 3, generation: 4, read: ['a', 'b'] });
        const progress = makeProgress();
        const world = makeWorld({ progress });
        const level = await world.loadLevel(BlogLevel);
        expect(level.eco.alive).toHaveLength(3);
        expect(level.eco.generation).toBe(4);
        expect(level.eco.config.population.maxAlive).toBe(7); // 5 + two posts read
        expect(level.vehicles.filter((v) => v._renderComponent.visible)).toHaveLength(3);

        const [squid] = level.eco.alive;
        squid.hunger = 0;
        squid.starving = 999;
        level.tick(1 / 30);
        expect(progress.state.school).toBe(2);

        progress.markRead('c'); // read on this page or in another tab
        expect(level.eco.config.population.maxAlive).toBe(8);
        world.dispose();
    });

    it('never keeps more squids than the posts read allow', async () => {
        saved({ school: 9, read: ['a'] });
        const world = makeWorld({ progress: makeProgress() });
        const level = await world.loadLevel(HomeLevel);
        expect(level.eco.alive).toHaveLength(6);
        world.dispose();
    });

    it('hatches on load when the last page ended a cycle', async () => {
        saved({ school: 0, generation: 2 });
        const progress = makeProgress();
        const world = makeWorld({ progress });
        const level = await world.loadLevel(HomeLevel);
        expect(level.eco.alive).toHaveLength(5);
        expect(level.eco.generation).toBe(3);
        expect(progress.state).toMatchObject({ school: 5, generation: 3 });
        world.dispose();
    });

    it('a reset (here or in another tab) starts a fresh school at generation 1', async () => {
        saved({ school: 2, generation: 6 });
        const progress = makeProgress();
        const world = makeWorld({ progress });
        const level = await world.loadLevel(HomeLevel);
        expect(level.eco.generation).toBe(6);
        progress.reset();
        expect(level.eco.generation).toBe(1);
        expect(level.eco.alive).toHaveLength(5);
        expect(progress.state).toMatchObject({ school: 5, generation: 1 });

        progress.setGeneration(4);
        level.eco.squids[0].alive = false; // something to undo
        storage.removeItem(FOSA_KEY);
        window.dispatchEvent(new StorageEvent('storage', { key: FOSA_KEY, newValue: null }));
        expect(level.eco.generation).toBe(1);
        expect(level.eco.alive).toHaveLength(5);
        world.dispose();
    });

    it('the lab keeps nothing', async () => {
        const progress = makeProgress();
        const world = makeWorld({ progress });
        const level = await world.loadLevel(LabLevel);
        expect(level.ecosystem.progress).toBeNull();
        starveAll(level.eco);
        level.tick(1 / 30);
        expect(storage.map.has(FOSA_KEY)).toBe(false);
        world.dispose();
        document.querySelectorAll('.ecosystem-panel, .ecosystem-labels, .ecosystem-log, .ecosystem-reopen').forEach((el) => el.remove());
    });

    it('tells the page what happens to the school (for the sound); the lab too, without saving it', async () => {
        const seen = [];
        const stats = [];
        const events = new AbortController();
        document.addEventListener(SIM_EVENT, (event) => seen.push(event.detail.type), { signal: events.signal });
        document.addEventListener(STATS_EVENT, (event) => stats.push(event.detail), { signal: events.signal });
        const progress = makeProgress();
        const world = makeWorld({ progress });
        let level = await world.loadLevel(HomeLevel);
        level.tick(1 / 30);
        expect(seen).toEqual([]); // a quiet start
        expect(stats.at(-1).saved).toBe(true);
        starveAll(level.eco);
        run(level, 8.3);
        expect(seen.filter((type) => type === 'starved')).toHaveLength(5);
        expect(seen.slice(5)).toEqual(['cycleEnd', 'hatch']);
        const saved = { ...progress.state };

        seen.length = 0;
        level = await world.loadLevel(LabLevel);
        level.tick(1 / 30);
        expect(stats.at(-1)).toMatchObject({ saved: false }); // the HUD skips it, the sound plays it
        starveAll(level.eco);
        level.tick(1 / 30);
        expect(seen.filter((type) => type === 'starved')).toHaveLength(level.eco.squids.filter((squid) => squid.cause === 'starved').length);
        expect(seen.length).toBeGreaterThan(0);
        expect(progress.state.school).toBe(saved.school); // the visitor's school is untouched
        expect(progress.state.generation).toBe(saved.generation);
        world.dispose();
        events.abort();
        document.querySelectorAll('.ecosystem-panel, .ecosystem-labels, .ecosystem-log, .ecosystem-reopen, .music-panel').forEach((el) => el.remove());
    });

    it('publishes live numbers for the HUD twice a second, null when the level goes, and leaves no listeners', async () => {
        const seen = [];
        const stats = new AbortController();
        document.addEventListener(STATS_EVENT, (event) => seen.push(event.detail), { signal: stats.signal });
        const world = makeWorld({ progress: makeProgress() });
        const level = await world.loadLevel(HomeLevel);
        level.tick(1 / 30);
        expect(seen.at(-1)).toMatchObject({ alive: 5, maxAlive: 5, generation: 1, ending: false });
        const count = seen.length;
        run(level, 0.4);
        expect(seen.length).toBe(count); // not every frame
        run(level, 0.2);
        expect(seen.length).toBe(count + 1);
        world.unloadLevel();
        expect(seen.at(-1)).toBeNull();
        world.dispose();
        stats.abort();
        expect(listeners.types()).toEqual([]);
    });
});

describe('The end of a cycle (E6)', () => {
    it('dims the jelly, shows the star, sinks to the nest, hatches there and rises back', async () => {
        const progress = makeProgress();
        const world = makeWorld({ progress });
        const level = await world.loadLevel(HomeLevel);
        setScrollY(300); // the camera at z = 9, far from the page's end
        level.tick(1 / 30);
        const base = level.config.camera.height;
        const { hatchery } = level.ecosystem;
        const { star, eggs } = hatchery;
        expect(star.mesh.visible).toBe(false); // no glimpse this far from the bottom
        expect(eggs.mesh.visible).toBe(false);

        starveAll(level.eco);
        level.tick(1 / 30);
        expect(hatchery.phase).toBe('ending');
        expect(level.eco.nest).toEqual({ x: world.camera.position.x, z: world.camera.position.z });
        expect(progress.state.school).toBe(0); // leaving now hatches on the next page

        run(level, 4); // halfway to the hatch
        expect(world.avatar.dim).toBeGreaterThan(0.5);
        expect(star.reveal).toBeGreaterThan(0.5);
        expect(star.mesh.visible).toBe(true);
        expect(world.camera.position.y).toBeLessThan(base * 0.9);
        expect(eggs.mesh.visible).toBe(true);

        run(level, 4.2);
        expect(level.eco.alive).toHaveLength(5);
        expect(level.eco.generation).toBe(2);
        expect(progress.state).toMatchObject({ school: 5, generation: 2 });
        expect(hatchery.phase).toBe('rising');
        const hatchlings = level.eco.alive.map((squid) => Math.hypot(squid.x - 0, squid.z - 9));
        expect(Math.max(...hatchlings)).toBeLessThan(10); // at the nest

        run(level, SEQUENCE.rise + 0.2);
        expect(hatchery.active).toBe(false);
        expect(world.camera.position.y).toBeCloseTo(base);
        expect(world.avatar.dim).toBe(0);
        expect(eggs.mesh.visible).toBe(false);
        expect(star.mesh.visible).toBe(false);
        world.dispose();
    });

    it('glimmers the star when the view nears the bottom of the page', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(BlogLevel);
        const { star } = level.ecosystem.hatchery;
        level.tick(1 / 30);
        expect(star.mesh.visible).toBe(false);
        setScrollY(pageHeight - window.innerHeight); // the bottom
        level.tick(1 / 30);
        expect(star.mesh.visible).toBe(true);
        expect(star.reveal).toBeLessThanOrEqual(SEQUENCE.glimpse);
        world.dispose();
    });

    it('the World draws the star and the eggs once on load (GPU warm-up), then hides them again', async () => {
        const drawn = [];
        const createRenderer = () => {
            const renderer = createFakeRenderer();
            renderer.render = function (scene) {
                this.renders++;
                const star = scene.getObjectByName('ecosystem:star');
                const eggs = scene.getObjectByName('ecosystem:nest');
                drawn.push([star?.visible, eggs?.visible]);
            };
            return renderer;
        };
        const world = makeWorld({ createRenderer });
        const level = await world.loadLevel(HomeLevel);
        expect(drawn).toContainEqual([true, true]);
        expect(level.ecosystem.hatchery.eggs.mesh.visible).toBe(false);
        expect(level.ecosystem.hatchery.star.mesh.visible).toBe(false);
        world.dispose();
    });

    it('a level switch mid-dive puts the camera back', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(HomeLevel);
        starveAll(level.eco);
        run(level, 5);
        expect(world.camera.position.y).toBeLessThan(level.config.camera.height);
        expect(world.avatar.dim).toBeGreaterThan(0);
        const blog = await world.loadLevel(BlogLevel);
        expect(world.camera.position.y).toBe(blog.config.camera.height);
        expect(world.avatar.dim).toBe(0);
        world.dispose();
    });
});
