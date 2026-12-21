// La Fosa's sound (plan E13b): the Tone.js engine (fosa/sound.js) against a
// fake Tone, and the switch (fosa/soundSwitch.js): off by default,
// started from a gesture, only where a school swims, silent when hidden.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOSA_KEY, MUSIC_EVENT, SIM_EVENT, STATS_EVENT, createProgress } from '../../../resources/js/fosa/progress.js';
import { HATCH_DELAY, LEVELS, ROOT, TEMPO, createAbyssSound, hz, patchListener } from '../../../resources/js/fosa/sound.js';
import { initSound } from '../../../resources/js/fosa/soundSwitch.js';
import { FakeAudioContext, createFakeTone, fakeStorage } from './support.js';

const fedSchool = { alive: 5, maxAlive: 5, hunger: 1, generation: 1, ending: false };

describe('La Fosa sound engine (Tone.js)', () => {
    let tone;
    let engine;
    let roll;
    const context = { fake: 'AudioContext' };
    const poly = (voice, volume) => tone.of('PolySynth').find((n) => n.voice === voice && n.options.volume === volume);
    const pad = () => poly('Synth', LEVELS.pad);
    const arp = () => poly('FMSynth', LEVELS.arp);
    const bell = () => poly('FMSynth', LEVELS.bell);
    const star = () => poly('AMSynth', LEVELS.star);
    const master = () => tone.of('Gain')[0];
    const padBus = () => tone.of('Gain')[1];
    const [melody, heartbeat] = [() => tone.of('Loop')[0], () => tone.of('Loop')[1]];
    const melodyTone = () => tone.of('Filter').find((n) => n.options.Q === 0.5);
    const notes = (node, method = 'triggerAttackRelease') => node.called(method).map((call) => call[1]);

    beforeEach(() => {
        tone = createFakeTone();
        roll = 0.5;
        engine = createAbyssSound(context, { Tone: tone, random: () => roll });
    });

    it('needs Tone, and plays on the page’s AudioContext', () => {
        expect(() => createAbyssSound(context, {})).toThrow();
        expect(tone.setContext).toHaveBeenCalledWith(context);
        createAbyssSound(null, { Tone: createFakeTone() }); // offline renders keep Tone's own context
    });

    it('gives Firefox’s listener the AudioParams Tone needs, before Tone sees the context', () => {
        // Firefox: an AudioListener with only setPosition(); Tone threw "param must be an AudioParam"
        const made = [];
        const firefox = {
            listener: { setPosition() {} },
            createConstantSource: () => {
                const source = { offset: { value: 0 }, start: vi.fn() };
                made.push(source);
                return source;
            },
        };
        const toneSeen = createFakeTone();
        toneSeen.setContext.mockImplementation((ctx) => expect(ctx.listener.positionX).toBeTruthy());
        createAbyssSound(firefox, { Tone: toneSeen });
        expect(toneSeen.setContext).toHaveBeenCalledWith(firefox);
        expect(made).toHaveLength(9);
        expect(made.every((source) => source.start.mock.calls.length === 0)).toBe(true); // never run
        expect(firefox.listener.forwardZ.value).toBe(-1);
        expect(firefox.listener.upY.value).toBe(1);
        expect(firefox.listener.positionX.value).toBe(0);
        // Chrome and the rest already have them: left alone
        const chrome = { listener: { positionX: {}, positionY: {}, positionZ: {}, forwardX: {}, forwardY: {}, forwardZ: {}, upX: {}, upY: {}, upZ: {} }, createConstantSource: vi.fn() };
        expect(patchListener(chrome)).toBe(false);
        expect(chrome.createConstantSource).not.toHaveBeenCalled();
        expect(patchListener({})).toBe(false);
    });

    it('builds everything silent: nothing sounds, nothing runs, until started', () => {
        expect(master().gain.value).toBe(0);
        expect(pad().calls).toHaveLength(0);
        expect(tone.of('Noise')[0].state).toBe('stopped');
        expect(tone.transport.state).toBe('stopped');
        expect(tone.transport.bpm.value).toBe(TEMPO.rest);
        expect(melody().calls).toEqual([['start', 0]]); // waits on the clock
    });

    it('fades in on start (the pad, the water, the clock) and out on stop', () => {
        engine.start();
        expect(engine.playing).toBe(true);
        expect(master().gain.goal).toBe(LEVELS.master);
        expect(tone.transport.state).toBe('started');
        expect(notes(pad(), 'triggerAttack')[0].map(Math.round)).toEqual([110, 165, 247, 277]); // A add9
        for (const kind of ['Oscillator', 'Noise', 'AutoFilter', 'LFO', 'Chorus']) expect(tone.of(kind)[0].state).toBe('started');
        engine.start(); // twice: no second pad
        expect(pad().called('triggerAttack')).toHaveLength(1);

        engine.stop();
        expect(engine.playing).toBe(false);
        expect(master().gain.goal).toBe(0);
    });

    it('plays nothing for events while silent', () => {
        for (const type of ['born', 'caught', 'starved', 'cycleEnd', 'hatch']) engine.sim(type);
        expect(bell().calls).toHaveLength(0);
        expect(tone.of('MembraneSynth')[0].calls).toHaveLength(0);
        expect(engine.ending).toBe(false);
    });

    it('turns each event into its instrument, the bells on the beat', () => {
        engine.start();
        engine.sim('born');
        const born = bell().called('triggerAttackRelease');
        expect(born).toHaveLength(2);
        expect(born[0][3]).toBe(tone.now() + 0.25); // the next eighth note of the clock
        expect(born[1][3]).toBeGreaterThan(born[0][3]);
        for (const [, hz] of born) expect(hz).toBeGreaterThan(400);

        engine.sim('caught');
        const [thump] = tone.of('MembraneSynth');
        expect(notes(thump)[0]).toBeCloseTo(110, 0);
        expect(tone.of('NoiseSynth')[0].calls).toHaveLength(1);

        engine.sim('starved');
        const sink = tone.of('MonoSynth')[0];
        expect(sink.called('triggerAttackRelease')[0][2]).toBe(2.6); // as long as the squid's fall
        expect(sink.frequency.events.at(-1)[0]).toBe('exponentialRampTo');
        expect(sink.frequency.goal).toBeLessThan(notes(sink)[0]); // sinking

        engine.sim('nonsense');
        expect(bell().calls).toHaveLength(2);
    });

    it('the school’s melody: one scale step per squid alive, none without squids', () => {
        engine.start();
        roll = 0; // every step sounds
        const pitches = (alive, steps = 40) => {
            engine.stats({ ...fedSchool, alive });
            arp().calls.length = 0;
            for (let i = 0; i < steps; i++) melody().callback(i);
            return new Set(notes(arp()).map(Math.round));
        };
        expect(pitches(0).size).toBe(0);
        expect(pitches(2).size).toBe(2);
        expect(pitches(10).size).toBe(10);
        expect(pitches(5).size).toBe(5);
        roll = 0.99; // a sparse school skips most steps
        expect(pitches(5).size).toBe(0);
    });

    it('the end of a cycle: the pad dims, the star swells, the heartbeat and the clock quicken; the hatch undoes it', () => {
        engine.start();
        engine.sim('cycleEnd');
        expect(engine.ending).toBe(true);
        expect(padBus().gain.goal).toBe(0.3);
        expect(notes(star(), 'triggerAttack')[0]).toHaveLength(4);
        expect(heartbeat().called('start')).toEqual([['start', '@4n']]);
        expect(tone.transport.bpm.events.at(-1)).toEqual(['rampTo', TEMPO.ending, HATCH_DELAY]);
        roll = 0;
        melody().callback(0); // the melody waits for the hatch
        expect(arp().calls).toHaveLength(0);
        engine.sim('cycleEnd'); // once
        expect(star().called('triggerAttack')).toHaveLength(1);

        engine.sim('hatch');
        expect(engine.ending).toBe(false);
        expect(bell().called('triggerAttackRelease')).toHaveLength(5); // the arpeggio
        expect(star().called('releaseAll')).toHaveLength(1);
        expect(heartbeat().called('stop')).toHaveLength(1);
        expect(padBus().gain.goal).toBe(1);
        expect(tone.transport.bpm.goal).toBe(TEMPO.rest);
    });

    it('a cycle end announced by the stats starts the ending too (a page opened mid-cycle)', () => {
        engine.start();
        engine.stats({ ...fedSchool, alive: 0, ending: true });
        expect(engine.ending).toBe(true);
    });

    it('hunger makes the pad queasy and the melody dull; night darkens it', () => {
        const queasy = tone.of('Vibrato')[0];
        engine.stats({ ...fedSchool, hunger: 0 });
        expect(queasy.depth.goal).toBeCloseTo(0.35);
        const hungry = melodyTone().frequency.goal;
        engine.stats({ ...fedSchool, hunger: 1 });
        expect(queasy.depth.goal).toBe(0);
        expect(melodyTone().frequency.goal).toBeGreaterThan(hungry);

        const day = melodyTone().frequency.goal;
        engine.setDark(true);
        expect(melodyTone().frequency.goal).toBeLessThan(day);
        expect(tone.of('LFO')[0].max).toBeLessThan(LEVELS.day.pad * 1.4);
    });

    it('follows a song: tempo (clamped), key and beat', () => {
        engine.start();
        engine.setTempo(128);
        expect(engine.tempo).toBe(128);
        expect(tone.transport.bpm.goal).toBe(128);
        engine.setTempo(400);
        expect(engine.tempo).toBe(TEMPO.max);
        engine.setTempo(Number.NaN);
        expect(engine.tempo).toBe(TEMPO.max);

        const sub = tone.of('Oscillator')[0];
        engine.setKey(62); // D
        expect(sub.frequency.goal).toBeCloseTo(hz(ROOT - 12 + 5), 3); // D1, the nearest D to A1
        expect(pad().called('releaseAll')).toHaveLength(1);
        expect(pad().called('triggerAttack')).toHaveLength(2);
        engine.setKey(74); // the same key an octave up: nothing changes
        expect(pad().called('triggerAttack')).toHaveLength(2);

        tone.transport.ticks = 192 * 3 + 40; // 40 ticks past beat 4
        engine.beat();
        expect(tone.transport.ticks).toBe(192 * 3);
        tone.transport.ticks = 192 * 3 + 5; // close enough: left alone
        engine.beat();
        expect(tone.transport.ticks).toBe(192 * 3 + 5);
    });

    it('dispose stops the clock and frees every node; later calls do nothing', () => {
        engine.start();
        const count = tone.nodes.length;
        engine.dispose();
        expect(tone.nodes.filter((n) => n.disposed)).toHaveLength(count);
        expect(tone.transport.state).toBe('stopped');
        expect(tone.transport.cancel).toHaveBeenCalled();
        engine.start();
        engine.sim('born');
        engine.stats(fedSchool);
        engine.dispose();
        expect(engine.playing).toBe(false);
        expect(bell().calls).toHaveLength(0);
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

    it('follows the lab’s music: tempo, key and beat', async () => {
        setup({ saved: { sound: true } });
        school();
        window.dispatchEvent(new Event('click'));
        await sound.loading;
        const engine = engines[0];
        Object.assign(engine, { setTempo: vi.fn(), setKey: vi.fn(), beat: vi.fn() });
        const music = (detail) => document.dispatchEvent(new CustomEvent(MUSIC_EVENT, { detail }));
        music({ type: 'tempo', bpm: 124 });
        music({ type: 'key', midi: 62 });
        music({ type: 'beat' });
        expect(engine.setTempo).toHaveBeenCalledWith(124);
        expect(engine.setKey).toHaveBeenCalledWith(62);
        expect(engine.beat).toHaveBeenCalledTimes(1);
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        music({ type: 'beat' }); // silent: no beat
        expect(engine.beat).toHaveBeenCalledTimes(1);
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
