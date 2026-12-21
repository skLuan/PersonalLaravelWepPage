import { expect, test } from '@playwright/test';
import { measure, diff, exercise, glCounterPath } from './measure.js';

// Memory tests for the real 3D entry (resources/js/3dMain.js) in headless
// Chromium with software WebGL. They check, after a forced GC:
// - live WebGL objects (buffers, textures, programs, contexts) don't grow,
// - no window/document listeners are left behind,
// - JS heap growth stays under a small threshold.
//
// Baseline before the refactor (2026-11-27, tests/js/memory/baseline.spec.js):
// +30 WebGL buffers after 30 resizes (one per resize), heap and listeners flat.

const HEAP_MB = { steady: 1, switching: 2, recreate: 3 };

async function open(page, level) {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript({ path: glCounterPath });
    const cdp = await page.context().newCDPSession(page);
    await page.goto(`/world/?level=${level}`);
    await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 20_000 });
    await page.waitForTimeout(1500); // let shaders compile and the school settle
    // The squid model (and its texture) must really be loaded, not the cone fallback.
    const squid = await page.evaluate(() => {
        const mesh = window.__3d.world.level.vehicles[0]._renderComponent;
        return { geometry: mesh.geometry.type, textured: Boolean(mesh.material.map) };
    });
    expect(squid).toEqual({ geometry: 'BufferGeometry', textured: true });
    return { cdp, errors };
}

for (const level of ['portfolio', 'blog', 'home', 'lab', 'demo']) {
    test(`${level}: steady state with scroll and resize`, async ({ page }) => {
        const { cdp, errors } = await open(page, level);
        const before = await measure(page, cdp);

        await exercise(page, { resizes: 30, scrolls: 50 });
        await page.waitForTimeout(3000);
        const after = await measure(page, cdp);
        const delta = diff(before, after);
        console.log(level, JSON.stringify(delta));

        expect(delta.gl).toEqual({ buffers: 0, textures: 0, programs: 0, framebuffers: 0, contexts: 0 });
        expect(delta.listeners).toEqual({ window: 0, document: 0 });
        expect(delta.heapMB).toBeLessThan(HEAP_MB.steady);
        expect(errors).toEqual([]);
    });
}

test('an end of cycle (dim, star, dive, eggs, hatch, rise) creates no GPU objects', async ({ page }) => {
    const { cdp, errors } = await open(page, 'home');
    const before = await measure(page, cdp);

    // Starve the school: the sim ends the cycle, systems/Hatchery.js plays it out (~8 s + 2.8 s).
    await page.evaluate(() => {
        for (const squid of window.__3d.world.level.eco.alive) {
            squid.hunger = 0;
            squid.starving = 999;
        }
    });
    await page.waitForFunction(() => window.__3d.world.level.ecosystem.hatchery.phase === 'rising', null, { timeout: 20_000 });
    await page.waitForFunction(() => !window.__3d.world.level.ecosystem.hatchery.active, null, { timeout: 20_000 });
    expect(await page.evaluate(() => window.__3d.world.level.eco.generation)).toBe(2);

    const after = await measure(page, cdp);
    const delta = diff(before, after);
    console.log('cycle', JSON.stringify(delta));

    expect(delta.gl).toEqual({ buffers: 0, textures: 0, programs: 0, framebuffers: 0, contexts: 0 });
    expect(delta.listeners).toEqual({ window: 0, document: 0 });
    expect(delta.heapMB).toBeLessThan(HEAP_MB.steady);
    expect(errors).toEqual([]);
});

test('switching levels 20 times frees each level', async ({ page }) => {
    const { cdp, errors } = await open(page, 'portfolio');
    const before = await measure(page, cdp);

    // Levels differ in size (the portfolio has its field and sonar), so end on
    // the level we started with and compare like with like.
    const order = ['blog', 'home', 'portfolio'];
    for (let i = 0; i < 21; i++) {
        await page.evaluate(async (id) => {
            const { world, levels } = window.__3d;
            await world.loadLevel(levels[id]);
        }, order[i % 3]);
        await page.waitForTimeout(100);
    }
    await page.waitForTimeout(1500); // same settle time as open(): the first sonar ping has drawn

    const after = await measure(page, cdp);
    const delta = diff(before, after);
    console.log('switching', JSON.stringify(delta));

    expect(delta.gl).toEqual({ buffers: 0, textures: 0, programs: 0, framebuffers: 0, contexts: 0 });
    expect(delta.listeners).toEqual({ window: 0, document: 0 });
    expect(delta.heapMB).toBeLessThan(HEAP_MB.switching);
    expect(errors).toEqual([]);
});

test('the lab (panels, music mode) and the demo (autopilot) free everything when left', async ({ page }) => {
    const { cdp, errors } = await open(page, 'home');
    const before = await measure(page, cdp);
    const order = ['lab', 'demo', 'home'];
    for (let i = 0; i < 12; i++) {
        await page.evaluate(async (id) => {
            const { world, levels } = window.__3d;
            await world.loadLevel(levels[id]);
        }, order[i % 3]);
        await page.waitForTimeout(150);
    }
    await page.waitForTimeout(1500);
    const after = await measure(page, cdp);
    const delta = diff(before, after);
    console.log('lab/demo', JSON.stringify(delta));
    expect(await page.locator('.music-panel, .ecosystem-panel, .ecosystem-labels').count()).toBe(0);
    expect(delta.gl).toEqual({ buffers: 0, textures: 0, programs: 0, framebuffers: 0, contexts: 0 });
    expect(delta.listeners).toEqual({ window: 0, document: 0 });
    expect(delta.heapMB).toBeLessThan(HEAP_MB.switching);
    expect(errors).toEqual([]);
});

test('creating and disposing the world 15 times leaves nothing behind', async ({ page }) => {
    const warnings = [];
    page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
    const { cdp, errors } = await open(page, 'blog');

    // Dispose the page's own world first, so the baseline is "no world".
    await page.evaluate(() => window.__3d.world.dispose());
    await page.waitForTimeout(200);
    const before = await measure(page, cdp);

    for (let i = 0; i < 15; i++) {
        await page.evaluate(async (id) => {
            const { World, levels } = window.__3d;
            const world = new World(document.querySelector('#scene-container'));
            await world.loadLevel(levels[id]);
            world.start();
            await new Promise((r) => setTimeout(r, 100));
            world.dispose();
        }, i % 2 ? 'portfolio' : 'blog');
    }
    await page.waitForTimeout(200);

    const after = await measure(page, cdp);
    const delta = diff(before, after);
    console.log('recreate', JSON.stringify(delta));

    expect(delta.gl.contexts).toBe(0);
    expect(delta.gl.buffers).toBe(0);
    expect(delta.gl.textures).toBe(0);
    expect(delta.listeners).toEqual({ window: 0, document: 0 });
    expect(delta.heapMB).toBeLessThan(HEAP_MB.recreate);
    expect(warnings.filter((w) => /too many active webgl contexts/i.test(w))).toEqual([]);
    expect(await page.locator('#scene-container canvas').count()).toBe(0);
    expect(errors).toEqual([]);
});

test('prefers-reduced-motion renders a still frame and no animation', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, 'portfolio');

    const frames = () => page.evaluate(() => window.__3d.world.renderer.info.render.frame);
    const first = await frames();
    await page.waitForTimeout(1000);

    expect(first).toBeGreaterThan(0);
    expect(await frames()).toBe(first);
});

test('animates normally without reduced motion', async ({ page }) => {
    await open(page, 'portfolio');
    const frames = () => page.evaluate(() => window.__3d.world.renderer.info.render.frame);
    const first = await frames();
    await page.waitForTimeout(1000);
    expect(await frames()).toBeGreaterThan(first + 10);
});
