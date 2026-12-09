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
    document.querySelectorAll('.ecosystem-panel, .ecosystem-labels').forEach((el) => el.remove());
});

const makeWorld = () => new World(container, { createRenderer: createFakeRenderer, loadModel: loadFakeModel });

describe('LabLevel', () => {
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

    it('pauses the sub pellets while loaded and restores them after', async () => {
        const world = makeWorld();
        const interval = world.food.config.interval;
        const level = await world.loadLevel(LabLevel);
        expect(world.food.config.interval).toBe(0);
        expect(window.__lab).toBe(level);
        world.unloadLevel();
        expect(world.food.config.interval).toBe(interval);
        expect(window.__lab).toBeUndefined();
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
