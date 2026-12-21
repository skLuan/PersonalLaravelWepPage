// The lab's music mode: beat and tempo from audio (music/beat.js), MIDI
// (music/midi.js), the song / line-in input (music/input.js), the panel
// (World/systems/musicPanel.js) and what the music does to the school
// (World/systems/MusicReactor.js).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bandLevels, createBeatTracker, estimateTempo } from '../../../resources/js/music/beat.js';
import { connectMidi, createMidiReader } from '../../../resources/js/music/midi.js';
import { createMusicInput } from '../../../resources/js/music/input.js';
import { createMusicPanel, midiHint } from '../../../resources/js/World/systems/musicPanel.js';
import { MusicReactor } from '../../../resources/js/World/systems/MusicReactor.js';
import { MUSIC_EVENT } from '../../../resources/js/fosa/progress.js';
import { World } from '../../../resources/js/World/World.js';
import { LabLevel } from '../../../resources/js/World/levels/LabLevel.js';
import { createFakeRenderer, loadFakeModel, stubReducedMotion } from './support.js';

/** Feed a tracker `seconds` of music at 60 fps: a kick every `beat` seconds (a short bass burst). */
function play(tracker, { bpm = 120, seconds = 8, start = 0, loud = 0.8, kickEvery = 1 } = {}) {
    const beat = 60 / bpm;
    const frames = [];
    for (let t = start; t < start + seconds; t += 1 / 60) {
        const sinceKick = (t - start) % (beat * kickEvery);
        const bass = sinceKick < 0.06 ? loud : loud * 0.15;
        frames.push({ ...tracker.update({ bass, mid: 0.3, high: 0.2 }, t), t });
    }
    return frames;
}

describe('music analysis (beat.js)', () => {
    it('averages each band of an analyser spectrum', () => {
        const bins = new Uint8Array(1024); // 48 kHz: ~23.4 Hz per bin
        bins.fill(255, 2, 6); // 47–140 Hz: the bass band only
        const levels = bandLevels(bins, 48000);
        expect(levels.bass).toBeGreaterThan(0.5);
        expect(levels.mid).toBe(0);
        expect(levels.high).toBe(0);
    });

    it('finds the kicks and the tempo of a song', () => {
        const tracker = createBeatTracker();
        const frames = play(tracker, { bpm: 124 });
        const onsets = frames.filter((frame) => frame.onset);
        expect(onsets.length).toBeGreaterThanOrEqual(15); // 8 s at 124 BPM: ~16 kicks
        expect(onsets.length).toBeLessThanOrEqual(17);
        expect(frames.at(-1).bpm).toBeGreaterThanOrEqual(122);
        expect(frames.at(-1).bpm).toBeLessThanOrEqual(126);
        // The beat flashes to 1 and fades.
        const at = frames.findIndex((frame) => frame.onset);
        expect(frames[at].beat).toBe(1);
        expect(frames[at + 12].beat).toBeLessThan(0.4);
    });

    it('reads a half-time kick as the song’s tempo, and quiet songs move things too', () => {
        const tracker = createBeatTracker();
        const frames = play(tracker, { bpm: 128, kickEvery: 2, seconds: 12, loud: 0.3 });
        expect(Math.abs(frames.at(-1).bpm - 128)).toBeLessThanOrEqual(2); // kicks land on 60 fps frames
        expect(Math.max(...frames.map((frame) => frame.bass))).toBeGreaterThan(0.9); // against its own peak
    });

    it('has no tempo until enough beats agree, and forgets on reset', () => {
        expect(estimateTempo([0, 0.5, 1])).toBeNull();
        expect(estimateTempo([0, 0.31, 1.2, 1.4, 2.9, 3.0, 4.7])).toBeNull(); // no agreement
        const tracker = createBeatTracker();
        play(tracker, { bpm: 100 });
        expect(tracker.frame.bpm).not.toBeNull();
        tracker.reset();
        expect(tracker.frame.bpm).toBeNull();
    });
});

describe('MIDI (midi.js)', () => {
    it('explains Firefox’s add-on rule instead of only its raw error', () => {
        const firefox = Object.assign(new Error('WebMIDI requires a site permission add-on to activate'), { name: 'SecurityError' });
        expect(midiHint(firefox)).toMatch(/add-on it offers/);
        expect(midiHint(new Error('This browser has no Web MIDI'))).toBe('This browser has no Web MIDI');
    });

    /** 24 clock ticks per beat at `bpm`, as [data, ms] messages. */
    const clock = (bpm, beats, from = 0) =>
        Array.from({ length: beats * 24 }, (_, i) => [[0xf8], from + (i * 60000) / (bpm * 24)]);

    it('turns the clock into beats and a tempo', () => {
        const reader = createMidiReader();
        const events = [];
        events.push(...reader.read([0xfa], 0));
        for (const [data, time] of clock(126, 4)) events.push(...reader.read(data, time));
        expect(events[0]).toEqual({ type: 'start' });
        expect(events.filter((e) => e.type === 'beat')).toHaveLength(4);
        expect(events.find((e) => e.type === 'tempo')).toEqual({ type: 'tempo', bpm: 126 });
        expect(reader.state.bpm).toBe(126);
        expect(reader.read([0xfc], 3000)).toEqual([{ type: 'stop' }]);
        expect(reader.state.running).toBe(false);
    });

    it('reads knobs (0..1) and notes; a note-on with velocity 0 is a note-off', () => {
        const reader = createMidiReader();
        expect(reader.read([0xb0, 1, 127], 0)).toEqual([{ type: 'cc', number: 1, value: 1 }]);
        expect(reader.state.cc.get(1)).toBe(1);
        expect(reader.read([0x93, 60, 64], 0)).toEqual([{ type: 'note', note: 60, velocity: 64 / 127 }]);
        expect(reader.read([0x90, 60, 0], 0)).toEqual([]);
        expect(reader.read([0x80, 60, 0], 0)).toEqual([]);
    });

    it('connects every input, later ones too, and lets go on dispose', async () => {
        await expect(connectMidi({ onEvent: () => {}, nav: {} })).rejects.toThrow(/Web MIDI/);
        const first = { name: 'Deck', type: 'input', state: 'connected' };
        const inputs = new Map([['a', first]]);
        const access = { inputs };
        const nav = { requestMIDIAccess: vi.fn(async () => access) };
        const seen = [];
        const midi = await connectMidi({ onEvent: (event) => seen.push(event), nav });
        expect(nav.requestMIDIAccess).toHaveBeenCalledWith({ sysex: false });
        expect(midi.inputs).toEqual(['Deck']);
        first.onmidimessage({ data: [0xb0, 2, 0], timeStamp: 0 });
        const second = { name: 'Pads', type: 'input', state: 'connected' };
        inputs.set('b', second);
        access.onstatechange({ port: second });
        second.onmidimessage({ data: [0x90, 36, 127], timeStamp: 1 });
        expect(seen.map((event) => event.type)).toEqual(['cc', 'note']);
        midi.dispose();
        expect(first.onmidimessage).toBeNull();
        expect(access.onstatechange).toBeNull();
    });
});

describe('music input (input.js)', () => {
    class FakeContext {
        constructor() {
            this.state = 'running';
            this.sampleRate = 48000;
            this.destination = { name: 'speakers' };
            this.closed = false;
            this.connections = [];
        }
        node(name) {
            return { name, connect: (to) => this.connections.push([name, to.name ?? to]), disconnect: vi.fn() };
        }
        createAnalyser() {
            const analyser = this.node('analyser');
            analyser.frequencyBinCount = 1024;
            analyser.getByteFrequencyData = (bins) => bins.fill(200, 2, 6);
            return analyser;
        }
        createMediaElementSource() {
            return this.node('song');
        }
        createMediaStreamSource() {
            return this.node('line');
        }
        close() {
            this.closed = true;
            return Promise.resolve();
        }
    }
    let audio;
    const doc = { createElement: () => audio };
    beforeEach(() => {
        audio = { play: vi.fn(async () => {}), pause: vi.fn(), removeAttribute: vi.fn() };
        URL.createObjectURL = vi.fn(() => 'blob:song');
        URL.revokeObjectURL = vi.fn();
    });

    it('plays a picked song through the analyser to the speakers, on a loop', async () => {
        const input = createMusicInput({ AudioContextClass: FakeContext, doc });
        expect(input.read(0)).toBeNull(); // nothing yet
        await input.playFile({ name: 'set.mp3' });
        expect(audio.loop).toBe(true);
        expect(audio.src).toBe('blob:song');
        expect(input.kind).toBe('file');
        expect(input.name).toBe('set.mp3');
        expect(input.context.connections).toEqual([['song', 'analyser'], ['analyser', 'speakers']]);
        expect(input.read(1).bass).toBeGreaterThan(0);
        input.dispose();
        expect(audio.pause).toHaveBeenCalled();
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:song');
    });

    it('listens to a line in without playing it back (no feedback), and stops its tracks', async () => {
        const track = { stop: vi.fn(), label: 'Mixer' };
        const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
        const mediaDevices = { getUserMedia: vi.fn(async () => stream) };
        const input = createMusicInput({ AudioContextClass: FakeContext, mediaDevices, doc });
        await input.listen();
        expect(mediaDevices.getUserMedia.mock.calls[0][0].audio.echoCancellation).toBe(false);
        expect(input.context.connections).toEqual([['line', 'analyser']]);
        expect(input.name).toBe('Mixer');
        input.stop();
        expect(track.stop).toHaveBeenCalled();
        expect(input.kind).toBeNull();
    });

    it('says why when the browser can’t', async () => {
        const input = createMusicInput({ AudioContextClass: undefined, doc });
        await expect(input.playFile({})).rejects.toThrow(/Web Audio/);
        const noMic = createMusicInput({ AudioContextClass: FakeContext, mediaDevices: undefined, doc });
        await expect(noMic.listen()).rejects.toThrow(/line in/);
    });
});

describe('music panel and reactor (lab)', () => {
    let container;
    let world;
    let level;
    const frame = (overrides = {}) => ({ bass: 0, mid: 0, high: 0, energy: 0, beat: 0, onset: false, bpm: null, ...overrides });

    beforeEach(async () => {
        container = document.createElement('div');
        document.body.append(container);
        stubReducedMotion(false);
        world = new World(container, { createRenderer: createFakeRenderer, loadModel: loadFakeModel });
        level = await world.loadLevel(LabLevel);
    });
    afterEach(() => {
        world.dispose();
        container.remove();
        document.querySelectorAll('.ecosystem-panel, .ecosystem-labels, .ecosystem-log, .ecosystem-reopen, .music-panel').forEach((el) => el.remove());
    });

    it('the lab shows the music panel and takes it away with the level', () => {
        expect(document.querySelector('.music-panel')).not.toBeNull();
        level.setDebug(false);
        expect(document.querySelector('.music-panel').hidden).toBe(true);
        world.unloadLevel();
        expect(document.querySelector('.music-panel')).toBeNull();
    });

    it('bass speeds the school up, beats make it flash, and silence puts it back', () => {
        const reactor = level.reactor;
        const vehicle = level.vehicles.find((v) => v.active);
        const speed = vehicle.stateController.baseSpeed;
        reactor.setFrame(frame({ bass: 1, beat: 1, energy: 1 }));
        reactor.apply(1 / 60);
        expect(vehicle.stateController.baseSpeed).toBeCloseTo(speed * 1.9);
        expect(vehicle.glow).toBeGreaterThan(0.8);
        reactor.apply(1 / 60); // no compounding
        expect(vehicle.stateController.baseSpeed).toBeCloseTo(speed * 1.9);
        reactor.intensity = 0;
        reactor.apply(1 / 60);
        expect(vehicle.stateController.baseSpeed).toBeCloseTo(speed);

        reactor.intensity = 1;
        reactor.apply(1 / 60);
        reactor.setFrame(null);
        expect(vehicle.stateController.baseSpeed).toBeCloseTo(speed);
        expect(vehicle.glow).toBe(0);
    });

    it('a note drops food near the jelly, left to right with the pitch', () => {
        const low = level.reactor.feed(48);
        const high = level.reactor.feed(71);
        expect(world.food.available).toContain(low);
        expect(high.position.x).toBeGreaterThan(low.position.x);
        expect(Math.abs(low.position.z - level.focus.z)).toBeLessThan(10);
    });

    it('MIDI: the clock sets the tempo for the sound, CC 1 the intensity, CC 2 the speed, notes feed', async () => {
        let onEvent;
        const connect = vi.fn(async (options) => {
            onEvent = options.onEvent;
            return { inputs: ['Deck'], dispose: vi.fn() };
        });
        const seen = [];
        const events = new AbortController();
        document.addEventListener(MUSIC_EVENT, (event) => seen.push(event.detail), { signal: events.signal });
        const calls = { intensity: [], scale: [], notes: [] };
        const input = { kind: null, name: '', read: () => null, stop: vi.fn(), dispose: vi.fn() };
        const panel = createMusicPanel({
            signal: events.signal,
            input,
            connect,
            onIntensity: (v) => calls.intensity.push(v),
            onTimeScale: (v) => calls.scale.push(v),
            onNote: (n) => calls.notes.push(n),
        });
        document.body.append(panel.element);
        expect(panel.read(1)).toBeNull(); // nothing plays

        panel.element.querySelector('[data-midi]').click();
        await vi.waitFor(() => expect(panel.midi).not.toBeNull());
        onEvent({ type: 'tempo', bpm: 128 });
        onEvent({ type: 'beat' });
        onEvent({ type: 'cc', number: 1, value: 0.5 });
        onEvent({ type: 'cc', number: 2, value: 1 });
        onEvent({ type: 'note', note: 60, velocity: 1 });
        expect(seen).toEqual([{ type: 'tempo', bpm: 128 }, { type: 'beat' }]);
        expect(calls).toEqual({ intensity: [1], scale: [4], notes: [60] });
        expect(panel.element.textContent).toContain('128 BPM (MIDI clock)');
        const clockOnly = panel.read(performance.now() / 1000);
        expect(clockOnly.beat).toBeGreaterThan(0.5); // the clock alone moves the school

        const key = panel.element.querySelector('[data-key]');
        key.value = '2'; // D
        key.dispatchEvent(new Event('change'));
        expect(seen.at(-1)).toEqual({ type: 'key', midi: 62 });
        panel.dispose();
        expect(input.dispose).toHaveBeenCalled();
        events.abort();
    });

    it('a song’s kicks and tempo go to the sound as they are found', () => {
        const seen = [];
        const events = new AbortController();
        document.addEventListener(MUSIC_EVENT, (event) => seen.push(event.detail), { signal: events.signal });
        const frames = [frame({ onset: true, beat: 1 }), frame({ onset: true, beat: 1, bpm: 122 }), frame({ bpm: 122 })];
        const input = { kind: 'file', name: 'set.mp3', read: () => frames.shift() ?? null, stop: vi.fn(), dispose: vi.fn() };
        const panel = createMusicPanel({ signal: events.signal, input, connect: vi.fn() });
        panel.read(0);
        panel.read(0.5);
        panel.read(1);
        expect(seen).toEqual([{ type: 'beat' }, { type: 'beat' }, { type: 'tempo', bpm: 122 }]);
        panel.dispose();
        events.abort();
    });
});
