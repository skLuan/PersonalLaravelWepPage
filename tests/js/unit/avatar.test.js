import { AdditiveBlending, NormalBlending } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { World } from '../../../resources/js/World/World.js';
import { HomeLevel } from '../../../resources/js/World/levels/HomeLevel.js';
import { PortfolioLevel } from '../../../resources/js/World/levels/PortfolioLevel.js';
import { createFakeRenderer, loadFakeModel, stubReducedMotion } from './support.js';

let container;
beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    stubReducedMotion(false);
});
afterEach(() => {
    container.remove();
    document.documentElement.classList.remove('dark');
});

const makeWorld = () => new World(container, { createRenderer: createFakeRenderer, loadModel: loadFakeModel });
const run = (world, seconds, dt = 1 / 30) => {
    for (let t = 0; t < seconds; t += dt) world.avatar.tick(dt);
};

describe('Avatar (comb jelly)', () => {
    it('swims after the pointer smoothly and faces where it goes', async () => {
        const world = makeWorld();
        await world.loadLevel(HomeLevel);
        const { avatar } = world;
        world.pointer.target.set(0, 0, 0);
        avatar.snap();

        world.pointer.target.set(30, 0, 0);
        run(world, 0.3);
        expect(avatar.position.x).toBeGreaterThan(0.5);
        expect(avatar.position.x).toBeLessThan(25); // not a jump
        run(world, 3);
        expect(avatar.position.x).toBeCloseTo(30, 0);
        expect(avatar.heading).toBeCloseTo(Math.PI / 2, 1); // +x
        expect(avatar.jelly.group.position.x).toBeCloseTo(avatar.position.x);
        world.dispose();
    });

    it('always gives off plankton, from a fixed pool', async () => {
        const world = makeWorld();
        await world.loadLevel(HomeLevel);
        const { plankton } = world.avatar;
        const positions = plankton.points.geometry.attributes.position.array;
        run(world, 2);
        expect(plankton.alive).toBeGreaterThan(40);
        run(world, 20);
        expect(plankton.alive).toBeLessThanOrEqual(180);
        expect(plankton.alive).toBeGreaterThan(80);
        expect(plankton.points.geometry.attributes.position.array).toBe(positions); // updated in place
        world.dispose();
    });

    it('the school gathers around the jelly, not the raw pointer', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(HomeLevel);
        expect(level.focus).toBe(world.avatar.position);
        world.dispose();
    });

    it('stays out of the portfolio: invisible, no plankton, the school follows the pointer', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        run(world, 2);
        expect(world.avatar.enabled).toBe(false);
        expect(world.avatar.plankton.alive).toBe(0);
        expect(world.avatar.root.visible).toBe(false); // hidden (World drew it once on load: no GPU churn later)
        expect(level.focus).toBe(world.pointer.target);

        await world.loadLevel(HomeLevel);
        expect(world.avatar.enabled).toBe(true);
        world.dispose();
    });

    it('glows additively on a dark page and blends normally on a light one', async () => {
        const world = makeWorld();
        await world.loadLevel(HomeLevel);
        const material = world.avatar.plankton.points.material;
        expect(material.blending).toBe(NormalBlending);
        document.documentElement.classList.add('dark');
        document.dispatchEvent(new CustomEvent('themechange', { detail: { mode: 'dark', dark: true } }));
        world.avatar.tick(1 / 30);
        expect(material.blending).toBe(AdditiveBlending);
        world.dispose();
    });

    it('frees its geometry and materials with the world', async () => {
        const world = makeWorld();
        await world.loadLevel(HomeLevel);
        const disposed = vi.fn();
        world.avatar.root.traverse((o) => {
            o.geometry?.addEventListener('dispose', disposed);
            o.material?.addEventListener('dispose', disposed);
        });
        world.dispose();
        expect(disposed.mock.calls.length).toBeGreaterThanOrEqual(8); // 4 geometries + 4 materials
    });
});
