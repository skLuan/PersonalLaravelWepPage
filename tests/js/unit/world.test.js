import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { World } from '../../../resources/js/World/World.js';
import { Level } from '../../../resources/js/World/levels/Level.js';
import { PortfolioLevel } from '../../../resources/js/World/levels/PortfolioLevel.js';
import { BlogLevel } from '../../../resources/js/World/levels/BlogLevel.js';
import { HomeLevel } from '../../../resources/js/World/levels/HomeLevel.js';
import {
    createFakeRenderer,
    fakeSquidGLTF,
    loadFakeModel,
    nextFrame,
    setScrollY,
    stubReducedMotion,
    trackListeners,
} from './support.js';

let container;
let listeners;
let motion;

function makeWorld(options = {}) {
    return new World(container, { createRenderer: createFakeRenderer, loadModel: loadFakeModel, ...options });
}

/** Every geometry/material under the level root, to check they get disposed. */
function disposablesOf(level) {
    const items = new Set();
    level.root.traverse((object) => {
        if (object.geometry) items.add(object.geometry);
        if (object.material) items.add(object.material);
    });
    const disposed = new Set();
    items.forEach((item) => item.addEventListener('dispose', () => disposed.add(item)));
    return { items, disposed };
}

beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    motion = stubReducedMotion(false);
    setScrollY(0);
    // jsdom's selector engine adds two document listeners the first time it
    // runs (PortfolioLevel queries the page); start it before counting.
    document.querySelector('[data-depth]');
    listeners = trackListeners();
});

afterEach(() => {
    listeners.restore();
    container.remove();
    delete window.matchMedia;
});

describe('World lifecycle', () => {
    it('removes every window/document listener on dispose', async () => {
        vi.spyOn(console, 'info').mockImplementation(() => {});
        const world = makeWorld({ debug: true });
        await world.loadLevel(PortfolioLevel);
        world.start();
        expect(listeners.count).toBeGreaterThan(0);

        world.dispose();

        expect(listeners.types()).toEqual([]);
        expect(motion.listenerCount).toBe(0);
    });

    it('frees the renderer and the canvas on dispose', async () => {
        const world = makeWorld();
        await world.loadLevel(BlogLevel);
        const renderer = world.renderer;

        world.dispose();

        expect(renderer.disposed).toBe(true);
        expect(renderer.contextLost).toBe(true);
        expect(container.querySelector('canvas')).toBeNull();
        expect(world.scene.children).toHaveLength(0);
    });

    it('is safe to dispose twice and to dispose while a level is loading', async () => {
        const world = makeWorld();
        const loading = world.loadLevel(PortfolioLevel);
        world.dispose();
        await expect(loading).resolves.toBeNull();
        expect(() => world.dispose()).not.toThrow();
    });

    it('starts a single animation loop however often start() is called', async () => {
        const world = makeWorld();
        await world.loadLevel(PortfolioLevel);
        world.start();
        const loop = world.renderer.animationLoop;
        world.start();
        expect(world.renderer.animationLoop).toBe(loop);
        world.stop();
        expect(world.renderer.animationLoop).toBeNull();
        world.dispose();
    });
});

describe('Level switching', () => {
    it('frees all of a level when switching, 50 times in a row', async () => {
        const world = makeWorld();
        await world.loadLevel(PortfolioLevel);
        const baseChildren = world.scene.children.length;

        for (let i = 0; i < 50; i++) {
            const previous = world.level;
            const { items, disposed } = disposablesOf(previous);

            await world.loadLevel([PortfolioLevel, BlogLevel, HomeLevel][i % 3]);

            expect(disposed.size).toBe(items.size);
            expect(previous.root.parent).toBeNull();
            expect(previous.entityManager.entities).toHaveLength(0);
            expect(world.scene.children).toHaveLength(baseChildren);
            expect(world.loop.updatables).toEqual([world.pointer, world.avatar, world.level, world.submarine, world.food, world.daylight]);
        }
        world.dispose();
    });

    it('squids of one level share geometry and material', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        const meshes = level.vehicles.map((v) => v._renderComponent);
        expect(new Set(meshes.map((m) => m.geometry)).size).toBe(1);
        expect(new Set(meshes.map((m) => m.material)).size).toBe(1);
        world.dispose();
    });
});

describe('Squid model', () => {
    it('uses the loaded model, all of its parts in one geometry', async () => {
        const gltf = fakeSquidGLTF();
        const world = makeWorld({ loadModel: async () => gltf });
        const level = await world.loadLevel(PortfolioLevel);
        const mesh = level.vehicles[0]._renderComponent;

        // 3 boxes × 24 vertices (the 2025 attempt only showed children[0]).
        expect(mesh.geometry.getAttribute('position').count).toBe(3 * 24);
        expect(mesh.material).toBe(gltf.material);
        expect(mesh.matrixAutoUpdate).toBe(false);
        world.dispose();
    });

    it('loads the model once per level, not once per squid', async () => {
        const loadModel = vi.fn(loadFakeModel);
        const world = makeWorld({ loadModel });
        const level = await world.loadLevel(PortfolioLevel);

        expect(level.vehicles.length).toBeGreaterThan(1);
        expect(loadModel).toHaveBeenCalledTimes(1);
        expect(loadModel).toHaveBeenCalledWith(PortfolioLevel.config.squids.model.url);
        world.dispose();
    });

    it('frees the model geometry, material and texture when the level goes', async () => {
        const gltf = fakeSquidGLTF();
        const world = makeWorld({ loadModel: async () => gltf });
        const level = await world.loadLevel(PortfolioLevel);
        const { items, disposed } = disposablesOf(level);
        let textureDisposed = false;
        gltf.map.addEventListener('dispose', () => (textureDisposed = true));

        await world.loadLevel(BlogLevel);

        expect(items.size).toBeGreaterThan(0);
        expect([...items].every((item) => disposed.has(item))).toBe(true);
        expect(textureDisposed).toBe(true);
        world.dispose();
    });

    it('falls back to cones when the model fails to load', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const world = makeWorld({ loadModel: () => Promise.reject(new Error('404')) });
        const level = await world.loadLevel(PortfolioLevel);

        expect(level.vehicles[0]._renderComponent.geometry.type).toBe('ConeGeometry');
        expect(level.vehicles).toHaveLength(PortfolioLevel.config.squids.count);
        expect(warn).toHaveBeenCalledOnce();
        world.dispose();
    });

    it('moves the tentacles: time advances, each squid draws with its own phase and swim', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        const [first, second] = level.vehicles;
        const meshes = [first, second].map((v) => v._renderComponent);
        expect(meshes[0].geometry.getAttribute('aTentacle')).toBeDefined();

        // Freeze steering so the speeds stay what the test sets.
        level.entityManager.update = () => {};
        first.velocity.set(0, 0, first.maxSpeed);
        second.velocity.set(0, 0, 0);
        for (let i = 0; i < 60; i++) level.tick(1 / 60);
        expect(level.swim.uTime.value).toBeCloseTo(1);
        expect(first.swim).toBeGreaterThan(second.swim);

        const drawn = [];
        for (const mesh of meshes) {
            mesh.material.uniformsNeedUpdate = false;
            mesh.onBeforeRender(null, null, null, mesh.geometry, mesh.material);
            expect(mesh.material.uniformsNeedUpdate).toBe(true);
            drawn.push([level.swim.uPhase.value, level.swim.uSwim.value]);
        }
        expect(drawn[0][1]).toBe(first.swim);
        expect(drawn[1][1]).toBe(second.swim);
        expect(drawn[0][0]).not.toBe(drawn[1][0]);
        world.dispose();
    });

    it('leaves cones rigid', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const world = makeWorld({ loadModel: () => Promise.reject(new Error('404')) });
        const level = await world.loadLevel(PortfolioLevel);

        expect(level.swim).toBeNull();
        expect(() => level.tick(1 / 60)).not.toThrow();
        expect(level.vehicles[0]._renderComponent.material.onBeforeCompile.toString()).not.toContain('aTentacle');
        world.dispose();
    });

    it('uses cones without loading anything when a level has no model', async () => {
        class ConeLevel extends PortfolioLevel {
            static id = 'cones';
            static config = { ...PortfolioLevel.config, squids: { ...PortfolioLevel.config.squids, model: null } };
        }
        const loadModel = vi.fn(loadFakeModel);
        const world = makeWorld({ loadModel });
        const level = await world.loadLevel(ConeLevel);

        expect(loadModel).not.toHaveBeenCalled();
        expect(level.vehicles[0]._renderComponent.geometry.type).toBe('ConeGeometry');
        world.dispose();
    });
});

describe('Submarine food', () => {
    it('drops food every interval (configurable) and clears it when the level goes', async () => {
        const world = makeWorld({ food: { interval: 2 } });
        await world.loadLevel(PortfolioLevel);
        world.level.tick = () => {}; // squids out of the way

        world.loop.tick(0.25); // first tick: one pellet right away
        expect(world.food.pellets).toHaveLength(1);
        expect(world.food.pellets[0].position.x).toBeCloseTo(world.submarineMesh.position.x);
        for (let i = 0; i < 7; i++) world.loop.tick(0.25); // 2 s
        expect(world.food.pellets).toHaveLength(2);

        await world.loadLevel(BlogLevel);
        expect(world.food.pellets).toHaveLength(0);
        expect(world.food.root.children).toHaveLength(0);
        world.dispose();
    });

    it('squids leave the pointer for the nearest pellet, faster, and eat it (portfolio, no ecosystem)', async () => {
        const world = makeWorld({ food: { interval: 0 } });
        const level = await world.loadLevel(PortfolioLevel);
        const [squid, ...others] = level.vehicles;
        others.forEach((v) => v.position.set(500, 0, 500)); // out of reach
        squid.position.set(0, 0, 0);
        const base = squid.stateController.baseSpeed;

        world.submarineMesh.position.set(20, 8, 0);
        const pellet = world.food.drop();
        level.tick(0);
        expect(squid.stateController.feeding).toBe(true);
        expect(squid.stateController.behaviors.cohesion.active).toBe(false);
        expect(squid.maxSpeed).toBeGreaterThan(base);

        for (let i = 0; i < 600 && pellet.fading === null; i++) level.tick(1 / 30);
        expect(pellet.fading).not.toBeNull(); // eaten
        expect(squid.position.x).toBeGreaterThan(15);
        expect(world.food.available).toHaveLength(0);

        level.tick(1 / 30);
        expect(squid.stateController.feeding).toBe(false);
        expect(squid.stateController.behaviors.cohesion.active).toBe(true); // back to orbiting the pointer
        world.dispose();
    });
});

describe('Day and night', () => {
    const html = document.documentElement;
    const setTheme = (dark) => {
        html.classList.toggle('dark', dark);
        document.dispatchEvent(new CustomEvent('themechange', { detail: { mode: dark ? 'dark' : 'light', dark } }));
    };
    afterEach(() => html.classList.remove('dark'));

    it('day: full lights and visible shafts; night: dim lights, no shafts, glowing squids', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(HomeLevel);
        const { daylight } = world;
        expect(daylight.night).toBe(false);
        expect(daylight.lights.directional.intensity).toBe(8);
        expect(daylight.shafts.material.uniforms.uOpacity.value).toBeGreaterThan(0);

        setTheme(true);
        for (let i = 0; i < 120; i++) world.loop.updatables.forEach((u) => u.tick(1 / 30));
        expect(daylight.night).toBe(true);
        expect(daylight.lights.directional.intensity).toBeLessThan(3);
        expect(daylight.shafts.material.uniforms.uOpacity.value).toBeLessThan(0.01);
        expect(Math.max(...level.vehicles.map((v) => v.glow))).toBeGreaterThan(0.2);

        setTheme(false);
        for (let i = 0; i < 120; i++) world.loop.updatables.forEach((u) => u.tick(1 / 30));
        expect(level.vehicles.every((v) => v.glow < 0.02)).toBe(true);
        world.dispose();
    });

    it('applies at once when nothing animates (reduced motion / stopped loop)', async () => {
        const world = makeWorld();
        await world.loadLevel(HomeLevel);
        setTheme(true);
        expect(world.daylight.lights.hemisphere.intensity).toBeCloseTo(0.35);
        world.dispose();
    });

    it('leaves the portfolio as it was: day lighting, no shafts, no glow', async () => {
        html.classList.add('dark');
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        expect(world.daylight.night).toBe(false);
        expect(world.daylight.lights.directional.intensity).toBe(8);
        expect(world.daylight.lights.hemisphere.intensity).toBe(1);
        expect(world.daylight.shafts.material.uniforms.uOpacity.value).toBe(0);
        for (let i = 0; i < 30; i++) level.tick(1 / 30);
        world.dispose();
    });

    it('frees the shafts with the world', async () => {
        const world = makeWorld();
        const { material } = world.daylight.shafts;
        const disposed = vi.fn();
        material.addEventListener('dispose', disposed);
        world.dispose();
        expect(disposed).toHaveBeenCalled();
    });
});

describe('Ecosystem on home and blog', () => {
    it('home and blog run the sim with plants, lures and pellets; the portfolio does not', async () => {
        const world = makeWorld();
        for (const Level of [HomeLevel, BlogLevel]) {
            const level = await world.loadLevel(Level);
            expect(level.eco).not.toBeNull();
            expect(level.eco.sources.filter((s) => s.kind === 'plant').length).toBeGreaterThan(0);
            expect(level.eco.sources.some((s) => s.kind === 'predator')).toBe(true);
            expect(level.ecosystem.progress).toBeNull(); // no progress given to the World: nothing kept
            const pellet = world.food.drop();
            level.tick(1 / 30);
            expect(level.eco.sources.some((s) => s.kind === 'pellet')).toBe(true);
            const children = level.root.children.length;
            for (let i = 0; i < 60; i++) level.tick(1 / 30);
            expect(level.root.children.length).toBe(children);
            world.food.eat(pellet);
        }
        const portfolio = await world.loadLevel(PortfolioLevel);
        expect(portfolio.eco).toBeNull();
        world.dispose();
    });

    it('spreads plants along the whole page and adds more when it grows', async () => {
        const world = makeWorld();
        // An own getter on <html> (vi.spyOn's restore of a prototype getter recursed in later tests).
        let pageHeight = 2000;
        Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, get: () => pageHeight });
        const height = { mockReturnValue: (value) => (pageHeight = value) };
        const level = await world.loadLevel(HomeLevel);
        const count = () => level.eco.sources.filter((s) => s.kind === 'plant').length;
        const short = count();
        height.mockReturnValue(8000);
        level.tick(1.1); // page checked every second
        expect(count()).toBeGreaterThan(short);
        const zs = level.eco.sources.filter((s) => s.kind === 'plant').map((s) => s.z);
        expect(Math.max(...zs)).toBeGreaterThan((8000 - window.innerHeight) * 0.03 - 40);
        height.mockReturnValue(2000);
        level.tick(1.1);
        expect(count()).toBe(short);
        delete document.documentElement.scrollHeight;
        world.dispose();
    });
});

describe('Scroll', () => {
    it('moves the camera with the scroll position and scatters past the threshold (no ecosystem)', async () => {
        // The orbit/scatter rules of a level without the sim (blog's look, ecosystem off).
        class OrbitLevel extends BlogLevel {
            static id = 'orbit-test';
            static config = { ...BlogLevel.config, ecosystem: null };
        }
        const world = makeWorld();
        const level = await world.loadLevel(OrbitLevel);
        const { scrollFactor } = level.config.camera;
        const states = () => [...new Set(level.vehicles.map((v) => v.stateController.state))];

        setScrollY(200);
        expect(world.camera.position.z).toBeCloseTo(200 * scrollFactor);
        expect(states()).toEqual(['orbit']);

        setScrollY(level.config.scatterScrollY + 1);
        expect(states()).toEqual(['wander']);

        setScrollY(0);
        expect(world.camera.position.z).toBe(0);
        expect(states()).toEqual(['orbit']);
        world.dispose();
    });

    it('keeps the number of steering behaviors constant', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(BlogLevel);
        const counts = () => level.vehicles.map((v) => v.steering.behaviors.length);
        const before = counts();

        for (let i = 0; i < 500; i++) {
            setScrollY(i % 2 ? 0 : 2000);
            level.tick(1 / 60);
        }

        expect(counts()).toEqual(before);
        world.dispose();
    });
});

describe('Resize', () => {
    class ResponsiveLevel extends Level {
        static id = 'responsive';
        static config = {
            ...Level.config,
            waypoints: [
                { x: 0, y: 0, z: 0 },
                { x: 10, y: 0, z: 0 },
                { x: 10, y: 0, z: 10 },
            ],
            narrowWaypoints: [
                { x: 0, y: 0, z: 0 },
                { x: 2, y: 0, z: 0 },
                { x: 2, y: 0, z: 2 },
            ],
        };
    }

    async function resizeTo(width) {
        Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
        window.dispatchEvent(new Event('resize'));
        await nextFrame();
    }

    it('switches the path line and the submarine loop together, reusing the GPU buffer', async () => {
        await resizeTo(1280);
        const world = makeWorld();
        const level = await world.loadLevel(ResponsiveLevel);
        const attribute = level.path.geometry.getAttribute('position');
        let geometryDisposed = false;
        level.path.geometry.addEventListener('dispose', () => (geometryDisposed = true));

        await resizeTo(400);

        expect(level.path.waypoints).toEqual(ResponsiveLevel.config.narrowWaypoints);
        expect(world.submarine.path._waypoints.map(({ x, y, z }) => ({ x, y, z }))).toEqual(
            ResponsiveLevel.config.narrowWaypoints
        );
        expect(level.path.geometry.getAttribute('position')).toBe(attribute);
        expect(Array.from(attribute.array)).toEqual([0, 0, 0, 2, 0, 0, 2, 0, 2]);
        expect(geometryDisposed).toBe(false);
        world.dispose();
    });

    it('coalesces a burst of resize events into one update per frame', async () => {
        const world = makeWorld();
        await world.loadLevel(PortfolioLevel);
        let applied = 0;
        const apply = world.resizer.apply.bind(world.resizer);
        world.resizer.apply = () => {
            applied++;
            apply();
        };

        for (let i = 0; i < 20; i++) window.dispatchEvent(new Event('resize'));
        await nextFrame();

        expect(applied).toBe(1);
        world.dispose();
    });
});

describe('Motion and visibility', () => {
    it('renders a still frame instead of animating with prefers-reduced-motion', async () => {
        motion.matches = true;
        const world = makeWorld();
        await world.loadLevel(PortfolioLevel);
        const renders = world.renderer.renders;

        world.start();

        expect(world.renderer.animationLoop).toBeNull();
        expect(world.renderer.renders).toBe(renders + 1);

        motion.change(false);
        expect(world.renderer.animationLoop).toBeTypeOf('function');
        world.dispose();
    });

    it('pauses while the tab is hidden', async () => {
        const world = makeWorld();
        await world.loadLevel(PortfolioLevel);
        world.start();

        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        expect(world.renderer.animationLoop).toBeNull();

        Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        expect(world.renderer.animationLoop).toBeTypeOf('function');
        world.dispose();
    });

    it('caps the frame step after a stall', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        const deltas = [];
        level.tick = (delta) => deltas.push(delta);
        world.loop.clock.getDelta = () => 5; // e.g. 5 s in the debugger

        world.loop.tick();

        expect(deltas).toEqual([world.loop.maxDelta]);
        world.dispose();
    });
});
