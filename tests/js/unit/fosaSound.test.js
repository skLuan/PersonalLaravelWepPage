// La Fosa's sound (plan E13b): the Web Audio engine (fosa/sound.js) against a
// fake AudioContext, and the switch (fosa/soundSwitch.js): off by default,
// started from a gesture, only where a school swims, silent when hidden.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOSA_KEY, SIM_EVENT, STATS_EVENT, createProgress } from '../../../resources/js/fosa/progress.js';
import { HATCH_DELAY, MAX_VOICES, SCALE, createAbyssSound } from '../../../resources/js/fosa/sound.js';
import { initSound } from '../../../resources/js/fosa/soundSwitch.js';
import { FakeAudioContext, fakeStorage } from './support.js';

const oscillators = (ctx) => ctx.nodes.filter((node) => node.kind === 'oscillator');
const byFrequency = (ctx, hz) => oscillators(ctx).filter((osc) => Math.abs(osc.frequency.value - hz) < 0.01);
const reaching = (ctx, kind, target) => ctx.nodes.filter((node) => node.connections.includes(target) && (!kind || node.kind === kind));

describe('La Fosa sound engine', () => {
    let ctx;
    let engine;
    beforeEach(() => {
        ctx = new FakeAudioContext();
        engine = createAbyssSound(ctx, { random: () => 0.5 });
    });

    it('builds the abyss once: a drone, its breathing and the water, all silent until started', () => {
        const master = reaching(ctx, 'gain', ctx.destination)[0];
        expect(master.gain.value).toBe(0);
        expect(byFrequency(ctx, 55)).toHaveLength(1); // the low A
        expect(byFrequency(ctx, 164.81)).toHaveLength(2); // its fifth, two voices that beat when hungry
        const water = ctx.nodes.find((node) => node.kind === 'buffer');
        expect(water.loop).toBe(true);
        expect(water.buffer.getChannelData(0).some((sample) => sample !== 0)).toBe(true); // brown noise
        expect(ctx.playing).toHaveLength(8); // 5 drone voices, 2 slow LFOs, the water
        expect(engine.playing).toBe(false);
    });

    it('fades in on start and out on stop', () => {
        const master = reaching(ctx, 'gain', ctx.destination)[0];
        engine.start();
        expect(engine.playing).toBe(true);
        expect(master.gain.goal).toBeCloseTo(0.42);
        engine.stop();
        expect(master.gain.goal).toBe(0);
    });

    it('plays nothing for events while silent', () => {
        engine.sim('born');
        engine.sim('caught');
        expect(engine.voices).toBe(0);
    });

    it('turns each event into a few short notes that free themselves', () => {
        engine.start();
        const before = ctx.nodes.length;
        engine.sim('born'); // a bell: a note + a faint partial
        expect(engine.voices).toBe(2);
        const bell = oscillators(ctx).filter((osc) => ctx.nodes.indexOf(osc) >= before);
        expect(SCALE).toContain(bell[0].frequency.events[0][1]);
        engine.sim('starved'); // a tone that sinks for as long as the squid does
        const sinking = oscillators(ctx).at(-1);
        expect(sinking.frequency.events.find((event) => event[0] === 'exp')[1]).toBe(110);
        expect(sinking.stopAt).toBeCloseTo(2.65);
        engine.sim('caught'); // a thump + a breath of noise
        expect(engine.voices).toBe(5);

        ctx.advance(3);
        expect(engine.voices).toBe(0);
        expect(ctx.nodes.slice(before).every((node) => node.disconnected)).toBe(true);
    });

    it('never plays more than MAX_VOICES at once', () => {
        engine.start();
        for (let i = 0; i < 40; i++) engine.sim('born');
        expect(engine.voices).toBe(MAX_VOICES);
    });

    it('the end of a cycle: the drone dims, the star chord swells, a heartbeat quickens; the hatch undoes it', () => {
        engine.start();
        engine.sim('cycleEnd');
        const bed = ctx.nodes.find((node) => node.kind === 'gain' && node.gain.events.some((e) => e[0] === 'target' && e[1] === 0.3));
        expect(bed).toBeDefined();
        const chord = [220, 277.18, 329.63, 493.88].map((hz) => byFrequency(ctx, hz).at(-1)); // the newest (the drone has a 220 too)
        expect(chord.every((osc) => osc.started === 0 && osc.stopAt === null)).toBe(true);
        const heart = byFrequency(ctx, 62)[0];
        const pulse = heart.connections[0];
        const beats = pulse.gain.events.filter((e) => e[0] === 'linear').map((e) => e[2]);
        expect(beats.length).toBeGreaterThanOrEqual(5);
        expect(beats[0]).toBeGreaterThan(HATCH_DELAY * 0.5);
        expect(beats.at(-1)).toBeLessThan(HATCH_DELAY + 0.1);
        const gaps = beats.slice(1).map((t, i) => t - beats[i]);
        expect(gaps.every((gap, i) => i === 0 || gap <= gaps[i - 1] + 1e-9)).toBe(true); // quickening

        ctx.advance(HATCH_DELAY);
        engine.sim('hatch');
        expect(bed.gain.events.at(-1)).toEqual(['linear', 1, HATCH_DELAY + 2.8]); // the drone comes back with the rise
        expect(chord.every((osc) => osc.stopAt > HATCH_DELAY && osc.stopAt < HATCH_DELAY + 4)).toBe(true);
        expect(engine.voices).toBe(10); // the arpeggio: five bells
        ctx.advance(5);
        expect(chord.every((osc) => osc.ended && osc.disconnected)).toBe(true);
        expect(engine.voices).toBe(0);
    });

    it('hunger makes the fifth beat; night darkens the water and the filter', () => {
        const [steady, fifth] = byFrequency(ctx, 164.81);
        const filter = fifth.connections[0].connections[0];
        expect(steady.detune.events).toEqual([]); // the one it beats against
        engine.stats({ alive: 5, maxAlive: 5, hunger: 1, generation: 1, ending: false });
        const dayCutoff = filter.frequency.goal;
        engine.stats({ alive: 5, maxAlive: 5, hunger: 0, generation: 1, ending: false });
        expect(fifth.detune.goal).toBe(24);
        expect(filter.frequency.goal).toBeLessThan(dayCutoff);
        engine.stats({ alive: 5, maxAlive: 5, hunger: 1, generation: 1, ending: false });
        engine.setDark(true);
        expect(filter.frequency.goal).toBeLessThan(dayCutoff);
    });

    it('glints more often with more squids, never while a cycle ends', () => {
        let roll = 0.1;
        engine = createAbyssSound(new FakeAudioContext(), { random: () => roll });
        engine.start();
        engine.stats({ alive: 2, hunger: 1, ending: false }); // 0.1 ≥ 0.03 + 0.017 × 2: no glint
        expect(engine.voices).toBe(0);
        engine.stats({ alive: 10, hunger: 1, ending: false }); // 0.1 < 0.2: a glint
        expect(engine.voices).toBe(1);
        engine.stats({ alive: 10, hunger: 1, ending: true });
        expect(engine.voices).toBe(1);
        roll = 0.9;
        engine.stats({ alive: 10, hunger: 1, ending: false });
        expect(engine.voices).toBe(1);
    });

    it('dispose stops every source and disconnects every node', () => {
        engine.start();
        engine.sim('cycleEnd');
        engine.dispose();
        ctx.advance(1);
        expect(ctx.playing).toHaveLength(0);
        const graph = ctx.nodes.filter((node) => node.kind !== 'destination');
        expect(graph.every((node) => node.disconnected)).toBe(true);
    });
});

describe('La Fosa sound switch', () => {
    let storage;
    let progress;
    let sound;
    let engines;

    const hudMarkup = () => `
        <div data-fosa-sound-row hidden>
            <button type="button" data-fosa-sound aria-pressed="false">
                Sound <span data-fosa-sound-state data-on="on" data-off="off">off</span>
            </button>
        </div>`;

    const setup = ({ saved = null, audio = FakeAudioContext } = {}) => {
        document.body.innerHTML = `${hudMarkup()}${hudMarkup()}<p id="elsewhere">text</p>`;
        storage = fakeStorage();
        if (saved) storage.setItem(FOSA_KEY, JSON.stringify({ v: 1, ...saved }));
        progress = createProgress({ storage, events: document });
        engines = [];
        sound = initSound({
            progress,
            AudioContextClass: audio,
            loadEngine: async () => ({
                createAbyssSound: (context, options) => {
                    const engine = {
                        context,
                        options,
                        playing: false,
                        start: vi.fn(() => (engine.playing = true)),
                        stop: vi.fn(() => (engine.playing = false)),
                        sim: vi.fn(),
                        stats: vi.fn(),
                        setDark: vi.fn(),
                        dispose: vi.fn(),
                    };
                    engines.push(engine);
                    return engine;
                },
            }),
        });
        return sound;
    };
    const buttons = () => [...document.querySelectorAll('[data-fosa-sound]')];
    const school = (detail = { alive: 5, maxAlive: 5, hunger: 1, generation: 1, ending: false }) =>
        document.dispatchEvent(new CustomEvent(STATS_EVENT, { detail }));
    const saved = () => JSON.parse(storage.getItem(FOSA_KEY));

    beforeEach(() => {
        FakeAudioContext.created = [];
        vi.useFakeTimers();
    });
    afterEach(() => {
        sound?.stop();
        sound = null;
        vi.useRealTimers();
        delete document.visibilityState;
    });

    it('stays hidden where the browser has no Web Audio', () => {
        expect(setup({ audio: null })).toBeNull();
        expect(document.querySelector('[data-fosa-sound-row]').hidden).toBe(true);
    });

    it('is off by default: the switch shows "off" and nothing makes an AudioContext', () => {
        setup();
        expect([...document.querySelectorAll('[data-fosa-sound-row]')].every((row) => !row.hidden)).toBe(true);
        expect(buttons().every((button) => button.getAttribute('aria-pressed') === 'false')).toBe(true);
        school();
        window.dispatchEvent(new Event('pointerdown'));
        expect(FakeAudioContext.created).toHaveLength(0);
    });

    it('where a school swims, the click turns it on, makes the AudioContext and plays', async () => {
        setup();
        school();
        buttons()[0].click();
        expect(saved().sound).toBe(true);
        expect(FakeAudioContext.created).toHaveLength(1); // inside the click: allowed to start
        await sound.loading;
        expect(engines[0].start).toHaveBeenCalled();
        expect(buttons().every((button) => button.getAttribute('aria-pressed') === 'true')).toBe(true);
        expect(buttons()[1].querySelector('[data-fosa-sound-state]').textContent).toBe('on');
    });

    it('where no school swims (a post), the click only remembers the choice', () => {
        setup();
        buttons()[0].click();
        expect(saved().sound).toBe(true);
        expect(FakeAudioContext.created).toHaveLength(0);
    });

    it('on a later page it waits for the first gesture, then plays', async () => {
        setup({ saved: { sound: true } });
        expect(buttons()[0].getAttribute('aria-pressed')).toBe('true');
        window.dispatchEvent(new Event('keydown')); // before the world: nothing to play yet
        expect(FakeAudioContext.created).toHaveLength(0);
        school();
        expect(FakeAudioContext.created).toHaveLength(0); // no gesture yet: browsers would block it
        window.dispatchEvent(new Event('pointerdown'));
        expect(FakeAudioContext.created).toHaveLength(1);
        await sound.loading;
        expect(engines[0].start).toHaveBeenCalledTimes(1);
        window.dispatchEvent(new Event('pointerdown'));
        expect(FakeAudioContext.created).toHaveLength(1); // one context per page
    });

    it('passes the school’s events and numbers to the engine while it plays', async () => {
        setup({ saved: { sound: true } });
        school();
        window.dispatchEvent(new Event('click'));
        await sound.loading;
        const engine = engines[0];
        document.dispatchEvent(new CustomEvent(SIM_EVENT, { detail: { type: 'born' } }));
        expect(engine.sim).toHaveBeenCalledWith('born');
        school({ alive: 4, maxAlive: 6, hunger: 0.4, generation: 2, ending: false });
        expect(engine.stats).toHaveBeenLastCalledWith({ alive: 4, maxAlive: 6, hunger: 0.4, generation: 2, ending: false });
        document.documentElement.classList.add('dark');
        document.dispatchEvent(new Event('themechange'));
        expect(engine.setDark).toHaveBeenLastCalledWith(true);
        document.documentElement.classList.remove('dark');
    });

    it('falls silent when the tab is hidden or the school leaves, and suspends the context after the fade', async () => {
        setup({ saved: { sound: true } });
        school();
        window.dispatchEvent(new Event('touchend'));
        await sound.loading;
        const engine = engines[0];
        const context = FakeAudioContext.created[0];

        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        expect(engine.stop).toHaveBeenCalledTimes(1);
        document.dispatchEvent(new CustomEvent(SIM_EVENT, { detail: { type: 'born' } }));
        expect(engine.sim).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1000);
        expect(context.state).toBe('suspended');

        Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        expect(context.state).toBe('running');
        expect(engine.start).toHaveBeenCalledTimes(2);

        school(null); // the level unloaded
        expect(engine.stop).toHaveBeenCalledTimes(2);
    });

    it('turning it off, or starting over, silences it and forgets the choice', async () => {
        setup();
        school();
        buttons()[1].click();
        await sound.loading;
        const engine = engines[0];
        buttons()[0].click();
        expect(saved().sound).toBe(false);
        expect(engine.stop).toHaveBeenCalledTimes(1);
        expect(buttons().every((button) => button.getAttribute('aria-pressed') === 'false')).toBe(true);

        buttons()[0].click();
        expect(engine.start).toHaveBeenCalledTimes(2);
        progress.reset(); // "start over"
        expect(engine.stop).toHaveBeenCalledTimes(2);
        expect(buttons()[0].getAttribute('aria-pressed')).toBe('false');
    });

    it('never throws when the browser refuses an AudioContext', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        class Refusing {
            constructor() {
                throw new Error('not allowed');
            }
        }
        setup({ audio: Refusing });
        school();
        expect(() => buttons()[0].click()).not.toThrow();
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    it('removes every listener on stop', () => {
        setup({ saved: { sound: true } });
        school();
        sound.stop();
        sound = null;
        window.dispatchEvent(new Event('pointerdown'));
        expect(FakeAudioContext.created).toHaveLength(0);
    });
});
