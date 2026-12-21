// The demo (/{locale}/demo): home's sea alone, no debug, nothing saved, and a
// comb jelly that swims by itself when nobody steers it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../../resources/js/World/World.js';
import { DemoLevel } from '../../../resources/js/World/levels/DemoLevel.js';
import { HomeLevel } from '../../../resources/js/World/levels/HomeLevel.js';
import { levelFor } from '../../../resources/js/World/levels/index.js';
import { SIM_EVENT, createProgress } from '../../../resources/js/fosa/progress.js';
import { createFakeRenderer, fakeStorage, loadFakeModel, stubReducedMotion, trackListeners } from './support.js';

let container;
let listeners;

beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    stubReducedMotion(false);
    document.querySelector('[data-depth]'); // see world.test.js: jsdom's first query adds listeners
    listeners = trackListeners();
});
afterEach(() => {
    container.remove();
    listeners.restore();
});

const makeWorld = (progress = null) =>
    new World(container, { createRenderer: createFakeRenderer, loadModel: loadFakeModel, progress });
const run = (level, seconds, step = 1 / 30) => {
    for (let t = 0; t < seconds; t += step) level.tick(step);
};

describe('DemoLevel', () => {
    it('is home’s sea, reachable by id only, with no debug and no path line', async () => {
        expect(levelFor({ id: 'demo' })).toBe(DemoLevel);
        expect(levelFor({ pathname: '/en/demo' })).not.toBe(DemoLevel);
        expect(DemoLevel.config.squids).toEqual(HomeLevel.config.squids);
        const world = makeWorld();
        const level = await world.loadLevel(DemoLevel);
        expect(level.path.lines.visible).toBe(false);
        expect(level.eco.sources.filter((s) => s.kind === 'plant')).toHaveLength(4);
        expect(level.eco.sources.filter((s) => s.kind === 'predator')).toHaveLength(2);
        expect(document.querySelector('.ecosystem-panel, .music-panel, .ecosystem-labels')).toBeNull();
        const withDemo = listeners.types().length;
        world.unloadLevel();
        expect(listeners.types().length).toBe(withDemo - 4); // its input listeners go with the level
        world.dispose();
        expect(listeners.types()).toEqual([]);
    });

    it('plays its school to the page (sound) but never saves it', async () => {
        const progress = createProgress({ storage: fakeStorage(), events: document });
        const before = { ...progress.state };
        const seen = [];
        const events = new AbortController();
        document.addEventListener(SIM_EVENT, (event) => seen.push(event.detail.type), { signal: events.signal });
        const world = makeWorld(progress);
        const level = await world.loadLevel(DemoLevel);
        for (const squid of level.eco.alive) {
            squid.hunger = 0;
            squid.starving = 999;
        }
        run(level, 0.2);
        expect(seen).toContain('starved');
        expect(progress.state.school).toBe(before.school);
        expect(progress.state.generation).toBe(before.generation);
        world.dispose();
        events.abort();
    });

    it('the jelly swims by itself after a few idle seconds; any input takes it back', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(DemoLevel);
        const pointer = world.pointer;
        run(level, 3); // idle from the start: the autopilot begins after ~2 s
        const first = { ...pointer.screen };
        run(level, 2);
        expect(pointer.screen.x).not.toBeCloseTo(first.x, 0);

        document.dispatchEvent(new Event('pointermove'));
        const held = { ...pointer.screen };
        run(level, 3); // under 6 s since the input: the visitor steers
        expect(pointer.screen).toEqual(held);
        run(level, 4); // idle again
        expect(pointer.screen).not.toEqual(held);
        world.dispose();
    });
});
