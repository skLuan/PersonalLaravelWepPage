import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdditiveBlending, NormalBlending } from 'three';
import { World } from '../../../resources/js/World/World.js';
import { PortfolioLevel } from '../../../resources/js/World/levels/PortfolioLevel.js';
import { Sonar } from '../../../resources/js/World/components/sonar.js';
import { createAbyssField } from '../../../resources/js/World/components/abyssField.js';
import { createFakeRenderer, loadFakeModel, setScrollY, stubReducedMotion, trackListeners } from './support.js';

// Portfolio "Ping" (docs/DESIGN.md): sonar rings, the one-black field and the
// depth driver read from the page's [data-depth] bands.

describe('Sonar', () => {
    it('grows a ring from the ping point, fades it, then frees it', () => {
        const sonar = new Sonar({ pool: 2, maxRadius: 40, duration: 2 });
        const ping = sonar.emit(5, -3);
        expect(ping).toMatchObject({ x: 5, z: -3, strength: 1 });

        sonar.tick(1);
        expect(ping.radius).toBeGreaterThan(20);
        expect(ping.radius).toBeLessThan(40);
        expect(ping.strength).toBeGreaterThan(0);
        expect(sonar.rings[0].visible).toBe(true);

        sonar.tick(1.01);
        expect(ping.strength).toBe(0);
        expect(sonar.rings[0].visible).toBe(false);
        expect(sonar.active).toBe(false);
        sonar.dispose();
    });

    it('lights what the front is passing, not what it already passed', () => {
        const sonar = new Sonar({ maxRadius: 40, duration: 2 });
        sonar.emit(0, 0);
        sonar.tick(0.5);
        const r = sonar.pings[0].radius;

        expect(sonar.glowAt(r, 0)).toBeGreaterThan(0.3);
        expect(sonar.glowAt(r + 10, 0)).toBe(0);
        expect(sonar.glowAt(0, 0)).toBe(0);
        sonar.dispose();
    });

    it('reuses the oldest ring when the pool is full (no new objects)', () => {
        const sonar = new Sonar({ pool: 2 });
        const rings = [...sonar.rings];
        sonar.emit(1, 0);
        sonar.tick(0.1);
        sonar.emit(2, 0);
        sonar.emit(3, 0);

        expect(sonar.rings).toEqual(rings);
        expect(sonar.pings.map((p) => p.x).sort()).toEqual([2, 3]);
        sonar.dispose();
    });
});

describe('abyss field', () => {
    it('is one Points object with a seed per speck, and switches with the theme', () => {
        const field = createAbyssField({ count: 50 });
        expect(field.points.geometry.getAttribute('position').count).toBe(50);
        expect(field.points.geometry.getAttribute('aSeed').count).toBe(50);
        expect(field.points.material.blending).toBe(AdditiveBlending);

        field.setTheme('light');
        expect(field.points.material.blending).toBe(NormalBlending);

        let disposed = 0;
        field.points.geometry.addEventListener('dispose', () => disposed++);
        field.points.material.addEventListener('dispose', () => disposed++);
        field.dispose();
        expect(disposed).toBe(2);
    });
});

describe('PortfolioLevel', () => {
    let container;
    let motion;
    let bands;

    function makeWorld() {
        return new World(container, { createRenderer: createFakeRenderer, loadModel: loadFakeModel });
    }

    /** Two bands, centred at y = 1500 (space) and 3500 (screen) in an 800 px viewport. */
    function addBands() {
        bands = [0.5, 1].map((depth, i) => {
            const band = document.createElement('section');
            band.dataset.depth = String(depth);
            const top = 1400 + i * 2000;
            band.getBoundingClientRect = () => ({ top: top - (window.scrollY || 0), height: 200, left: 0, width: 100 });
            document.body.append(band);
            return band;
        });
    }

    beforeEach(() => {
        container = document.createElement('div');
        document.body.append(container);
        motion = stubReducedMotion(false);
        Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
        setScrollY(0);
        addBands();
    });

    afterEach(() => {
        container.remove();
        bands.forEach((band) => band.remove());
        document.documentElement.classList.remove('dark');
        delete window.matchMedia;
    });

    it('maps scroll to depth through the bands: sea, space, screen', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);

        expect(level.depthFor(0)).toBe(0);
        expect(level.depthFor(1500 - 400)).toBeCloseTo(0.5);
        expect(level.depthFor(2500 - 400)).toBeCloseTo(0.75);
        expect(level.depthFor(9000)).toBe(1);
        world.dispose();
    });

    it('eases the field toward the target depth while animating', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        world.start();
        setScrollY(3500 - 400);

        level.tick(0.1);
        const partway = level.field.uniforms.uDepth.value;
        expect(partway).toBeGreaterThan(0);
        expect(partway).toBeLessThan(1);
        for (let i = 0; i < 60; i++) level.tick(0.1);
        expect(level.field.uniforms.uDepth.value).toBeCloseTo(1, 2);
        world.dispose();
    });

    it('jumps straight to the depth when the loop is stopped (reduced motion)', async () => {
        motion.matches = true;
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        world.start();

        setScrollY(1500 - 400);
        expect(level.field.uniforms.uDepth.value).toBeCloseTo(0.5);
        world.dispose();
    });

    it('keeps the school orbiting and moves the sub patrol down with the camera', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        const firstZ = level.path.waypoints[0].z;

        setScrollY(3000);
        const states = new Set(level.vehicles.map((v) => v.stateController.state));
        expect([...states]).toEqual(['orbit']);
        const shift = level.path.waypoints[0].z - firstZ;
        expect(world.submarine.path._waypoints[0].z).toBe(level.path.waypoints[0].z);
        expect(shift).toBeGreaterThan(0);
        expect(shift % level.config.followStep).toBe(0);
        expect(level.path.lines.visible).toBe(false);
        world.dispose();
    });

    it('pings on a click on the water, not on links, and from [data-ping] on hover', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        const emit = vi.spyOn(level.sonar, 'emit');

        document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 300, clientY: 200 }));
        expect(emit).toHaveBeenCalledTimes(1);

        const link = document.createElement('a');
        link.href = '#';
        document.body.append(link);
        link.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 300, clientY: 200 }));
        expect(emit).toHaveBeenCalledTimes(1);

        const row = document.createElement('li');
        row.dataset.ping = '';
        row.getBoundingClientRect = () => ({ left: 0, top: 100, width: 400, height: 80 });
        document.body.append(row);
        row.dispatchEvent(new Event('pointerover', { bubbles: true }));
        row.dispatchEvent(new Event('pointerover', { bubbles: true })); // cooldown
        expect(emit).toHaveBeenCalledTimes(2);

        link.remove();
        row.remove();
        world.dispose();
    });

    it('sends the first ping from the sub shortly after load, then idles', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        const emit = vi.spyOn(level.sonar, 'emit');

        level.tick(level.config.firstPing - 0.1);
        expect(emit).not.toHaveBeenCalled();
        level.tick(0.2);
        expect(emit).toHaveBeenCalledTimes(1);
        world.dispose();
    });

    it('never pings with reduced motion', async () => {
        motion.matches = true;
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        const emit = vi.spyOn(level.sonar, 'emit');

        level.tick(30);
        document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 300, clientY: 200 }));
        expect(emit).not.toHaveBeenCalled();
        world.dispose();
    });

    it('lights a squid as the front passes it and lets it fade', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        const squid = level.vehicles[0];
        // Freeze steering so the squid stays where the front is.
        level.entityManager.update = () => {};
        const ping = level.sonar.emit(0, 0);
        level.sonar.tick(0.3);
        ping.x = squid.position.x - ping.radius;
        ping.z = squid.position.z;

        level.tick(0);
        expect(squid.glow).toBeGreaterThan(0.5);
        const lit = squid.glow;
        level.sonar.pings[0].strength = 0;
        level.sonar.pings[0].age = Infinity;
        level.tick(0.5);
        expect(squid.glow).toBeLessThan(lit);
        world.dispose();
    });

    it('follows the theme and stops watching it when disposed', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(PortfolioLevel);
        const field = level.field;
        expect(field.points.material.blending).toBe(NormalBlending); // light

        document.documentElement.classList.add('dark');
        await Promise.resolve(); // MutationObserver callbacks are microtasks
        expect(field.points.material.blending).toBe(AdditiveBlending);

        world.loadLevel(PortfolioLevel); // switch: the old level is disposed
        document.documentElement.classList.remove('dark');
        await Promise.resolve();
        expect(field.points.material.blending).toBe(AdditiveBlending);
        world.dispose();
    });

    it('removes its own listeners when the World switches level', async () => {
        document.querySelector('[data-depth]'); // see world.test.js
        const listeners = trackListeners();
        const world = makeWorld();
        await world.loadLevel(PortfolioLevel);
        const withWorld = listeners.types().filter((t) => !/click|pointerover|focusin|load/.test(t)).length;

        world.unloadLevel();
        expect(listeners.types().length).toBe(withWorld);
        world.dispose();
        expect(listeners.types()).toEqual([]);
        listeners.restore();
    });
});
