import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { World } from '../../../resources/js/World/World.js';
import { HomeLevel } from '../../../resources/js/World/levels/HomeLevel.js';
import { gameFor, levelFor, resolveLevel } from '../../../resources/js/World/levels/index.js';
import { CowGame } from '../../../resources/js/World/games/cow/CowGame.js';
import { CowLevel } from '../../../resources/js/World/games/cow/CowLevel.js';
import { CowSound, MUTE_KEY } from '../../../resources/js/World/games/cow/audio.js';
import { createFakeRenderer, loadFakeModel, stubReducedMotion, trackListeners } from './support.js';

/**
 * A stand-in AudioContext (jsdom has none): every property is a callable stub,
 * numbers read as 0. Counts contexts, created nodes and close() calls.
 */
function fakeAudio() {
    const stats = { contexts: 0, created: 0, closed: 0 };
    const stub = () =>
        new Proxy(function () {}, {
            get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === 'then' ? undefined : stub()),
            set: () => true,
            apply: () => stub(),
        });
    stats.create = () => {
        stats.contexts++;
        let state = 'suspended';
        return new Proxy(
            {},
            {
                get: (_, key) => {
                    if (key === 'state') return state;
                    if (key === 'currentTime' || key === 'sampleRate') return 0;
                    if (key === 'resume') return () => (state = 'running');
                    if (key === 'suspend') return () => (state = 'suspended');
                    if (key === 'close') return () => stats.closed++;
                    if (typeof key === 'string' && key.startsWith('create')) {
                        return () => {
                            stats.created++;
                            return stub();
                        };
                    }
                    return stub();
                },
            }
        );
    };
    return stats;
}

/** Run the game for `seconds` in 1/30 s frames; returns every event. */
function run(game, seconds, input = {}) {
    const events = [];
    for (let t = 0; t < seconds; t += 1 / 30) events.push(...game.step(1 / 30, typeof input === 'function' ? input() : input));
    return events;
}

/** A game with only the cows we place (the rest far away, off duty). */
function soloGame(config = {}) {
    const game = new CowGame({ seed: 3, config: { herd: 1, ...config } });
    const [cow] = game.cows;
    cow.x = 10;
    cow.z = 0;
    game.ufo.x = 10;
    game.ufo.z = 0;
    return { game, cow };
}

describe('CowGame rules', () => {
    it('is deterministic for a seed', () => {
        const a = new CowGame({ seed: 5 });
        const b = new CowGame({ seed: 5 });
        run(a, 20);
        run(b, 20);
        expect(a.cows.map((c) => [c.x, c.z, c.state])).toEqual(b.cows.map((c) => [c.x, c.z, c.state]));
    });

    it('cows graze the patches and leave poop, which stays in the fixed pool', () => {
        const game = new CowGame({ seed: 2 });
        const grass = () => game.patches.reduce((sum, p) => sum + p.amount, 0);
        const before = grass();
        const events = run(game, 60, { target: { x: 0, z: 0 } });
        expect(events.some((e) => e.type === 'poop')).toBe(true);
        expect(grass()).toBeLessThan(before + 60 * game.config.grass.regrow * game.patches.length);
        expect(game.poops).toHaveLength(game.config.poop.max);
        expect(game.cows.every((c) => c.x >= game.bounds.minX && c.x <= game.bounds.maxX)).toBe(true);
    });

    it('a fast UFO is loud and scares the cows near it; a still one is quiet', () => {
        const { game, cow } = soloGame();
        run(game, 3, { target: { x: 10, z: 0 } });
        expect(game.ufo.noise).toBeLessThan(0.05);
        expect(cow.state).not.toBe('flee');

        // Back and forth across the cow at full speed.
        const events = run(game, 3, () => ({ target: { x: Math.floor(game.time / 0.8) % 2 ? -30 : 40, z: 0 } }));
        expect(game.ufo.noise).toBeGreaterThan(0.3);
        expect(game.noiseRadius).toBeGreaterThan(game.config.noise.quiet + 5);
        expect(events.some((e) => e.type === 'scared' && e.cow === cow)).toBe(true);
    });

    it('holding the beam still over a cow abducts it, and a new cow arrives later', () => {
        const { game, cow } = soloGame();
        const hold = () => ({ target: { x: cow.x, z: cow.z }, pressed: true });
        const events = run(game, 2.5, hold);
        expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['grab', 'abduct']));
        expect(game.score.abducted).toBe(1);
        expect(cow.state).toBe('gone');
        expect(run(game, game.config.cow.respawn + 0.2).some((e) => e.type === 'arrive')).toBe(true);
        expect(cow.state).not.toBe('gone');
    });

    it('moving fast drops the cow, which falls and runs', () => {
        const { game, cow } = soloGame();
        run(game, 1, { target: { x: 10, z: 0 }, pressed: true });
        expect(game.holding).toBe(cow);
        expect(cow.lift).toBeGreaterThan(0);
        const events = run(game, 2, { target: { x: -40, z: 20 }, pressed: true });
        expect(events.map((e) => e.type)).toEqual(expect.arrayContaining(['drop', 'land']));
        expect(game.holding).toBe(null);
        expect(cow.lift).toBe(0);
        expect(game.score.abducted).toBe(0);
    });

    it('beamed-up poop refills the energy; flying spends it; empty = slow and no lifting', () => {
        const { game } = soloGame({ poop: { start: 0 } });
        game.cows[0].x = -30; // out of the beam
        game.ufo.energy = 0.2;
        const [pile] = game.poops;
        Object.assign(pile, { active: true, x: 10, z: 0, age: 0, suck: 0 });
        const events = run(game, 1, { target: { x: 10, z: 0 }, pressed: true });
        expect(events.some((e) => e.type === 'collect')).toBe(true);
        expect(game.score.poops).toBe(1);
        expect(game.ufo.energy).toBeGreaterThan(0.3);

        const full = game.ufo.energy;
        run(game, 2, () => ({ target: { x: game.ufo.x > 0 ? -30 : 30, z: 0 } }));
        expect(game.ufo.energy).toBeLessThan(full);

        game.ufo.energy = 0;
        run(game, 2, { target: { x: -30, z: 20 } });
        expect(game.ufo.speed).toBeLessThanOrEqual(game.config.ufo.glideSpeed + 1e-9);
        expect(game.canLift).toBe(false);
    });
});

let container;

beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    stubReducedMotion(false);
});

afterEach(() => {
    container.remove();
    document.querySelectorAll('[data-cow-ui]').forEach((el) => el.remove());
    localStorage.removeItem(MUTE_KEY);
});

const makeWorld = () => new World(container, { createRenderer: createFakeRenderer, loadModel: loadFakeModel });

/** jsdom has no PointerEvent: a MouseEvent with a pointerType. */
function pointer(type, pointerType = 'mouse') {
    const event = new MouseEvent(type, { bubbles: true, button: 0 });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    return event;
}

/** The page's UI as in games/project-cow.blade.php (only what CowMenu reads). */
function addMenu() {
    const ui = document.createElement('div');
    ui.dataset.cowUi = '';
    ui.innerHTML = `
        <button type="button" data-cow-pause hidden>pause</button>
        <div data-cow-menu data-mode="loading">
            <dd data-cow-score="abducted">0</dd><dd data-cow-score="poops">0</dd>
            <button type="button" data-cow-action="play" disabled>play</button>
            <button type="button" data-cow-action="restart">restart</button>
            <button type="button" data-cow-action="sound" aria-pressed="true">
                <span data-cow-sound="on">on</span><span data-cow-sound="off" hidden>off</span>
            </button>
            <a href="/es">home</a>
        </div>`;
    document.body.append(ui);
    return {
        ui,
        menu: ui.querySelector('[data-cow-menu]'),
        pause: ui.querySelector('[data-cow-pause]'),
        button: (action) => ui.querySelector(`[data-cow-action="${action}"]`),
    };
}

describe('CowLevel', () => {
    it('is a game: its own chunk, found by id or by /{locale}/project-cow', async () => {
        expect(gameFor({ id: 'cow' })).not.toBe(null);
        expect(gameFor({ pathname: '/es/project-cow' })).toBe(gameFor({ id: 'cow' }));
        expect(gameFor({ pathname: '/en/lab' })).toBe(null);
        expect(levelFor({ id: 'cow' })).not.toBe(CowLevel); // the site registry doesn't import it
        expect(await resolveLevel({ pathname: '/en/project-cow' })).toBe(CowLevel);
        expect(await resolveLevel({ pathname: '/en' })).toBe(HomeLevel);
    });

    it('hides the sea (sub, food, jelly, shafts) and brings it back on another level', async () => {
        const world = makeWorld();
        await world.loadLevel(CowLevel);
        expect(world.submarineMesh.visible).toBe(false);
        expect(world.food.paused).toBe(true);
        expect(world.avatar.root.visible).toBe(false);
        expect(world.daylight.root.visible).toBe(false);
        expect(world.camera.position.z).toBeGreaterThan(0); // tilted view
        world.loop.tick(0.5);
        expect(world.food.pellets).toHaveLength(0);

        await world.loadLevel(HomeLevel);
        expect(world.submarineMesh.visible).toBe(true);
        expect(world.food.paused).toBe(false);
        expect(world.camera.position.z).toBe(0);
        world.dispose();
    });

    it('fits the field to the view and creates nothing per frame', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(CowLevel);
        level.tick(1 / 30);
        const { minX, maxX, minZ, maxZ } = level.game.bounds;
        expect(maxX).toBeGreaterThan(minX);
        expect(maxZ).toBeGreaterThan(minZ);

        const count = () => {
            let n = 0;
            world.scene.traverse(() => n++);
            return n;
        };
        const before = count();
        for (let i = 0; i < 90; i++) level.tick(1 / 30);
        expect(count()).toBe(before);
        world.dispose();
    });

    it('a held click fires the beam (not on links or the UI); Space too', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(CowLevel);
        const hud = document.createElement('div');
        hud.dataset.cowUi = '';
        document.body.append(hud);
        const link = document.createElement('a');
        document.body.append(link);

        link.dispatchEvent(pointer('pointerdown'));
        expect(level.beamHeld).toBe(false);
        hud.dispatchEvent(pointer('pointerdown'));
        expect(level.beamHeld).toBe(false);

        document.body.dispatchEvent(pointer('pointerdown'));
        expect(level.beamHeld).toBe(true);
        level.tick(1 / 30);
        expect(level.game.ufo.beam).toBe(true);
        document.dispatchEvent(pointer('pointerup'));
        expect(level.beamHeld).toBe(false);

        document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code: 'Space' }));
        expect(level.beamHeld).toBe(true);
        document.body.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, code: 'Space' }));
        expect(level.beamHeld).toBe(false);
        link.remove();
        world.dispose();
    });

    it('starts on the menu with the loop held; Play starts it and shows the pause button', async () => {
        const { menu, pause, button } = addMenu();
        const world = makeWorld();
        const level = await world.loadLevel(CowLevel);
        world.start();
        expect(level.state).toBe('intro');
        expect(menu.dataset.mode).toBe('intro');
        expect(button('play').disabled).toBe(false);
        expect(world.loop.running).toBe(false); // held: still frame
        document.body.dispatchEvent(pointer('pointerdown'));
        expect(level.beamHeld).toBe(false); // no game input behind the menu

        button('play').click();
        expect(level.state).toBe('playing');
        expect(world.loop.running).toBe(true);
        expect(menu.hidden).toBe(true);
        expect(pause.hidden).toBe(false);
        world.dispose();
    });

    it('pauses with the button, Esc, P or leaving the window, and shows the score', async () => {
        const { menu, pause, button } = addMenu();
        const world = makeWorld();
        const level = await world.loadLevel(CowLevel);
        world.start();
        button('play').click();
        level.game.score.abducted = 3;

        pause.click();
        expect(level.state).toBe('paused');
        expect(world.loop.running).toBe(false);
        expect(menu.hidden).toBe(false);
        expect(menu.dataset.mode).toBe('paused');
        expect(menu.querySelector('[data-cow-score="abducted"]').textContent).toBe('3');

        const key = (code) => document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code }));
        key('Escape');
        expect(level.state).toBe('playing');
        expect(world.loop.running).toBe(true);
        key('KeyP');
        expect(level.state).toBe('paused');
        key('Space'); // the menu is open: Space is for its buttons, not the beam
        expect(level.beamHeld).toBe(false);
        key('KeyP');
        expect(level.state).toBe('playing');

        document.body.dispatchEvent(pointer('pointerdown'));
        expect(level.beamHeld).toBe(true);
        window.dispatchEvent(new Event('blur'));
        expect(level.state).toBe('paused');
        expect(level.beamHeld).toBe(false);
        world.dispose();
    });

    it('a new round starts a fresh game on another pasture', async () => {
        const { button } = addMenu();
        const world = makeWorld();
        const level = await world.loadLevel(CowLevel);
        world.start();
        button('play').click();
        const first = level.game;
        first.score.abducted = 2;
        level.pause();
        button('restart').click();
        expect(level.game).not.toBe(first);
        expect(level.game.score.abducted).toBe(0);
        expect(level.game.patches[0].x).not.toBe(first.patches[0].x); // next seed
        expect(level.state).toBe('playing');
        const count = () => {
            let n = 0;
            world.scene.traverse(() => n++);
            return n;
        };
        const before = count();
        for (let i = 0; i < 30; i++) level.tick(1 / 30);
        expect(count()).toBe(before); // same meshes, new numbers
        world.dispose();
    });

    it('the sound button mutes and shows it; unloading releases the held loop', async () => {
        const { menu, button } = addMenu();
        const world = makeWorld();
        const level = await world.loadLevel(CowLevel);
        world.start();
        button('sound').click();
        expect(level.sound.muted).toBe(true);
        expect(button('sound').getAttribute('aria-pressed')).toBe('false');
        expect(menu.querySelector('[data-cow-sound="off"]').hidden).toBe(false);
        expect(world.held).toBe(true);
        await world.loadLevel(HomeLevel);
        expect(world.held).toBe(false);
        expect(world.loop.running).toBe(true);
        world.dispose();
    });

    it('with reduced motion, waits for the first press inside the frame', async () => {
        const query = stubReducedMotion(true);
        const world = makeWorld();
        await world.loadLevel(CowLevel);
        world.start();
        expect(world.loop.running).toBe(false);
        const link = document.createElement('a');
        document.body.append(link);
        link.dispatchEvent(pointer('pointerdown'));
        expect(world.loop.running).toBe(false); // a press on a link isn't "play"
        document.body.dispatchEvent(pointer('pointerdown'));
        expect(world.loop.running).toBe(true);
        link.remove();
        world.dispose();
        expect(query.listenerCount).toBe(0);
    });

    it('starts the sound on the first press, plays events, M mutes and is remembered', async () => {
        localStorage.removeItem(MUTE_KEY);
        const audio = fakeAudio();
        const world = makeWorld();
        const level = await world.loadLevel(class extends CowLevel {
            static config = { ...CowLevel.config, sound: { createContext: audio.create } };
        });
        level.tick(1 / 30);
        expect(audio.contexts).toBe(0); // no audio before a gesture
        document.body.dispatchEvent(pointer('pointerdown'));
        expect(audio.contexts).toBe(1);
        expect(level.sound.running).toBe(true);
        for (let i = 0; i < 10; i++) level.tick(1 / 30);
        const before = audio.created;
        level.sound.play({ type: 'abduct' });
        expect(audio.created).toBeGreaterThan(before);

        document.body.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, code: 'KeyM' }));
        expect(level.sound.muted).toBe(true);
        expect(localStorage.getItem(MUTE_KEY)).toBe('1');
        const muted = audio.created;
        level.sound.play({ type: 'grab' });
        expect(audio.created).toBe(muted); // muted: no one-shots
        expect(new CowSound({ createContext: audio.create }).muted).toBe(true);

        world.unloadLevel();
        expect(audio.closed).toBe(1);
        world.dispose();
        localStorage.removeItem(MUTE_KEY);
    });

    it('is silent without Web Audio (jsdom)', () => {
        const sound = new CowSound();
        expect(sound.supported).toBe(Boolean(globalThis.AudioContext));
        if (!sound.supported) {
            expect(sound.start()).toBe(false);
            sound.update(new CowGame({ seed: 1 }), 1);
            sound.play({ type: 'abduct' });
            sound.dispose();
        }
    });

    it('shows the energy on the UFO lights, blinking when low', async () => {
        const world = makeWorld();
        const level = await world.loadLevel(CowLevel);
        level.game.ufo.energy = 1;
        level.tick(1 / 30);
        expect(level.ufo.gauge).toBe('10');
        level.game.ufo.energy = 0.55;
        level.tick(1 / 30);
        expect(level.ufo.gauge.startsWith('6') || level.ufo.gauge.startsWith('5')).toBe(true);
        level.game.ufo.energy = 0.1;
        level.tick(1 / 30);
        expect(level.ufo.gauge).toMatch(/^1[bl]$/);
        world.dispose();
    });

    it('removes every listener when unloaded', async () => {
        const listeners = trackListeners();
        try {
            const world = makeWorld();
            const base = listeners.count;
            await world.loadLevel(CowLevel);
            expect(listeners.count).toBeGreaterThan(base);
            world.unloadLevel();
            expect(listeners.count).toBe(base);
            world.dispose();
            expect(listeners.count).toBe(0);
        } finally {
            listeners.restore();
        }
    });
});
