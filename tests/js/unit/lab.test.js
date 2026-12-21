import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../../resources/js/World/World.js';
import { LabLevel } from '../../../resources/js/World/levels/LabLevel.js';
import { levelFor } from '../../../resources/js/World/levels/index.js';
import { createFakeRenderer, loadFakeModel, stubReducedMotion } from './support.js';

let container;

beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    stubReducedMotion(false);
});

afterEach(() => {
    container.remove();
    document.querySelectorAll('.ecosystem-panel, .ecosystem-labels, .ecosystem-log, .ecosystem-reopen, .music-panel').forEach((el) => el.remove());
});

const makeWorld = () => new World(container, { createRenderer: createFakeRenderer, loadModel: loadFakeModel });

describe('LabLevel', () => {
    it('shows home’s sea: the path, and plants and lures all the way down the page', async () => {
        Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, get: () => 9000 });
        const world = makeWorld();
        const level = await world.loadLevel(LabLevel);
        expect(level.path.lines.visible).toBe(true);
        const plants = level.eco.sources.filter((s) => s.kind === 'plant');
        const lures = level.eco.sources.filter((s) => s.kind === 'predator');
        expect(plants.length).toBeGreaterThan(5); // the old fixed list had 5
        expect(Math.max(...plants.map((s) => s.z))).toBeGreaterThan(200);
        expect(lures.length).toBeGreaterThan(2);
        world.dispose();
        delete document.documentElement.scrollHeight;
    });

    it('is reachable by id only', () => {
        expect(levelFor({ id: 'lab' })).toBe(LabLevel);
        expect(levelFor({ pathname: '/en/lab' })).not.toBe(LabLevel);
    });

    it('creates all 10 squid slots once and shows only the live ones', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(LabLevel);
        expect(level.vehicles).toHaveLength(10);
        const visible = level.vehicles.filter((v) => v._renderComponent.visible);
        expect(visible).toHaveLength(5);
        expect(level.eco.alive).toHaveLength(5);
        world.dispose();
    });

    it('steers the squids from the sim and hides the dead', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(LabLevel);
        const children = level.root.children.length;
        for (let i = 0; i < 60; i++) level.tick(1 / 30);
        expect(level.root.children.length).toBe(children); // nothing created per frame

        const [squid] = level.eco.alive;
        const vehicle = level.vehicles[squid.id];
        expect(vehicle.stateController.feeding).toBe(true);
        expect(vehicle.stateController.seekTarget.x).toBeCloseTo(squid.target.x);

        level.eco.config.sources.avatar.emit = 0;
        level.eco.config.sources.avatar.capacity = 0;
        level.eco.config.sources.drift.max = 0; // no star dust either
        level.eco.refreshSources();
        level.eco.sources.splice(1); // only the (now empty) avatar is left
        level.timeScale = 16;
        for (let i = 0; i < 400 && level.eco.alive.length; i++) level.tick(1 / 30);
        expect(level.eco.alive).toHaveLength(0);
        expect(level.vehicles.some((v) => v._renderComponent.visible)).toBe(true); // the last ones still sinking
        for (let i = 0; i < 6; i++) level.tick(1 / 30); // 16×: ~3.2 s, past the 2.6 s fall, before the 8 s hatch
        expect(level.vehicles.every((v) => !v._renderComponent.visible && !v.active)).toBe(true);
        world.dispose();
    });

    it('labels the food on every source and numbers the live squids', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(LabLevel);
        level.tick(1 / 30);
        const shown = () => [...document.querySelectorAll('.ecosystem-labels span')].filter((s) => s.style.display !== 'none');
        const sources = level.eco.sources.filter((s) => s.kind !== 'drift').length;
        expect(shown()).toHaveLength(sources + 5);
        expect(shown().map((s) => s.textContent)).toEqual(expect.arrayContaining(['1', '5', '4.0']));
        const spans = document.querySelectorAll('.ecosystem-labels span').length;
        for (let i = 0; i < 30; i++) level.tick(1 / 30);
        expect(document.querySelectorAll('.ecosystem-labels span').length).toBe(spans); // pooled
        world.dispose();
    });

    it('feeds the sub pellets into the sim: a squid eats one, the pellet goes', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(LabLevel);
        expect(window.__lab).toBe(level);
        const [squid] = level.eco.alive;
        squid.hunger = 0.4; // below seekBelow: a snack is welcome
        const pellet = world.food.drop();
        pellet.position.set(squid.x + 3, 0, squid.z);
        level.tick(1 / 30);
        const source = level.eco.sources.find((s) => s.kind === 'pellet');
        expect(source).toBeDefined();
        for (let i = 0; i < 300 && pellet.fading === null; i++) level.tick(1 / 30);
        expect(pellet.fading).not.toBeNull(); // eaten in the world too
        level.tick(1 / 30);
        expect(level.eco.sources.some((s) => s.kind === 'pellet')).toBe(false);
        world.unloadLevel();
        expect(window.__lab).toBeUndefined();
        world.dispose();
    });

    it('draws plankton on the plants, as much as they hold, from fixed pools', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(LabLevel);
        const cloud = level.ecosystem.clouds.plant;
        const children = level.root.children.length;
        for (let i = 0; i < 90; i++) level.tick(1 / 30);
        expect(cloud.alive).toBeGreaterThan(20);
        expect(level.root.children.length).toBe(children);
        for (const plant of level.eco.sources.filter((s) => s.kind === 'plant')) plant.amount = 0;
        level.eco.config.sources.plant.regen = 0;
        level.eco.refreshSources();
        for (let i = 0; i < 300; i++) level.tick(1 / 30);
        expect(cloud.alive).toBe(0); // empty plants: their plankton fades out
        world.dispose();
    });

    it('a starved squid sinks away (down, smaller), then is hidden', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(LabLevel);
        level.tick(1 / 30);
        const [squid] = level.eco.alive;
        const mesh = level.vehicles[squid.id]._renderComponent;
        const y0 = mesh.matrix.elements[13];
        squid.hunger = 0;
        squid.starving = 999; // past the grace: starves on the next step
        level.tick(1 / 30);
        expect(squid.alive).toBe(false);
        for (let i = 0; i < 30; i++) level.tick(1 / 30);
        expect(mesh.visible).toBe(true);
        expect(mesh.matrix.elements[13]).toBeLessThan(y0 - 1);
        for (let i = 0; i < 90; i++) level.tick(1 / 30);
        expect(mesh.visible).toBe(false);
        world.dispose();
    });

    it('draws one glowing plant per plant source, dimmer when eaten, and ties the jelly plankton to the sim', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(LabLevel);
        level.tick(1 / 30);
        const plants = level.ecosystem.plants;
        const sources = level.eco.sources.filter((s) => s.kind === 'plant');
        expect(plants.mesh.count).toBe(sources.length);
        sources[0].amount = 0;
        level.tick(1 / 30);
        expect(plants.mesh.geometry.getAttribute('aFull').array[0]).toBeLessThan(0.05);

        const full = world.avatar.plankton.rate;
        level.eco.avatar.amount = 0;
        level.eco.config.sources.avatar.emit = 0;
        level.eco.refreshSources();
        level.tick(1 / 30);
        expect(world.avatar.plankton.rate).toBeLessThan(full * 0.5);
        world.unloadLevel();
        expect(world.avatar.plankton.rate).toBe(full); // back to full without the sim
        world.dispose();
    });

    it('Space holds the jelly, W A S D move it, text fields keep their keys', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(LabLevel);
        const key = (type, code, target = document.body) => {
            const event = new KeyboardEvent(type, { code, bubbles: true, cancelable: true });
            target.dispatchEvent(event);
            return event;
        };
        world.pointer.setScreenTarget(400, 300);
        const space = key('keydown', 'Space');
        expect(space.defaultPrevented).toBe(true); // no page scroll
        key('keyup', 'Space');
        expect(level.held).toBe(true);
        expect(world.pointer.held).toBe(true);
        expect(document.querySelector('[data-hold]').getAttribute('aria-pressed')).toBe('true');

        const start = { ...world.pointer.screen };
        key('keydown', 'KeyD');
        key('keydown', 'KeyS');
        level.tick(0.5);
        expect(world.pointer.screen.x).toBeGreaterThan(start.x + 50);
        expect(world.pointer.screen.y).toBeGreaterThan(start.y + 50);
        key('keyup', 'KeyD');
        key('keyup', 'KeyS');
        const stopped = { ...world.pointer.screen };
        level.tick(0.5);
        expect(world.pointer.screen).toEqual(stopped);

        const input = document.querySelector('.ecosystem-panel [data-seed]');
        key('keydown', 'Space', input); // typing in the seed field
        expect(level.held).toBe(true);

        key('keydown', 'Space');
        expect(level.held).toBe(false);
        expect(world.pointer.held).toBe(false);
        key('keydown', 'KeyW');
        level.tick(0.5);
        expect(world.pointer.screen).toEqual(stopped); // W A S D only while held
        world.dispose();
    });

    it('keeps plants and predators inside a phone-wide view', async () => {
        const world = makeWorld();
        world.camera.aspect = 390 / 844;
        const level = await world.loadLevel(LabLevel);
        const { minX, maxX } = level.ecosystem.viewRect();
        for (const source of level.eco.sources.filter((s) => s.kind === 'plant' || s.kind === 'predator')) {
            expect(source.x).toBeGreaterThan(minX);
            expect(source.x).toBeLessThan(maxX);
        }
        world.dispose();
    });

    it('holds the jelly (decoupler) and hides the debug layer on demand', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(LabLevel);
        const panel = document.querySelector('.ecosystem-panel');
        panel.querySelector('[data-hold]').click();
        expect(world.pointer.held).toBe(true);
        const before = { ...world.pointer.screen };
        world.pointer.setScreenTarget(10, 10);
        expect(world.pointer.screen).toEqual(before);

        const move = new Event('pointermove', { bubbles: true });
        let reached = false;
        document.addEventListener('pointermove', () => (reached = true), { once: true });
        panel.dispatchEvent(move);
        expect(reached).toBe(false); // input over the panel never reaches the jelly

        panel.querySelector('[data-debug-off]').click();
        expect(panel.hidden).toBe(true);
        expect(level.markers.group.visible).toBe(false);
        const reopen = document.querySelector('.ecosystem-reopen');
        expect(reopen.hidden).toBe(false);
        reopen.click();
        expect(panel.hidden).toBe(false);

        world.unloadLevel();
        expect(world.pointer.held).toBe(false);
        expect(document.querySelector('.ecosystem-log')).toBeNull();
        world.dispose();
    });

    it('shows the calibration panel and removes it with the level', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(LabLevel);
        const panel = document.querySelector('.ecosystem-panel');
        expect(panel).not.toBeNull();

        panel.querySelector('[data-speed="4"]').click();
        expect(level.timeScale).toBe(4);
        level.tick(0.3);
        expect(panel.querySelector('[data-stats]').textContent).toMatch(/alive 5\/5/);

        expect(JSON.parse(level.panel.rulesJson())['hunger.eatRate']).toBe(level.eco.config.hunger.eatRate);

        const seed = panel.querySelector('[data-seed]');
        seed.value = '9';
        panel.querySelector('[data-restart]').click();
        expect(level.eco.seed).toBe(9);

        world.dispose();
        expect(document.querySelector('.ecosystem-panel')).toBeNull();
        expect(document.querySelector('.ecosystem-labels')).toBeNull();
    });
});
