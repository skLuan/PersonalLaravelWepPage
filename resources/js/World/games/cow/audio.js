/**
 * Project Cow's sound (docs/adr/0004-procedural-sound.md): everything is
 * synthesised with the Web Audio API, no files.
 *
 * - Engine hum: follows `ufo.noise`, the same number that scares the cows
 *   (and sizes the ring on the grass), so you hear what they hear.
 * - Beam: filtered noise while the beam is on, wobbling while it holds a cow.
 * - One-shots from CowGame events: grab, drop, land, abduct, collect, scared.
 *
 * Browsers only allow audio after a user gesture: call start() from one.
 * Without an AudioContext (jsdom, old browsers) every method does nothing.
 */

const MUTE_KEY = "game.cow.muted";
/** Seconds between parameter updates of the continuous sounds. */
const UPDATE_EVERY = 1 / 30;
/** Seconds a one-shot can't repeat (a herd panicking shouldn't be a wall of moos). */
const COOLDOWN = { scared: 0.7, collect: 0.06, land: 0.25 };
const VOLUME = 0.55;

function storage() {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null; // blocked storage (privacy settings)
    }
}

class CowSound {
    /**
     * @param {object} [options]
     * @param {() => AudioContext} [options.createContext] for tests
     */
    constructor({ createContext } = {}) {
        const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        this.createContext = createContext ?? (Context ? () => new Context() : null);
        this.context = null;
        this.muted = storage()?.getItem(MUTE_KEY) === "1";
        this.since = UPDATE_EVERY;
        this.last = {};
    }

    get supported() {
        return Boolean(this.createContext);
    }

    get running() {
        return Boolean(this.context) && this.context.state === "running";
    }

    /** Build the graph (first call) and resume. Call from a user gesture. */
    start() {
        if (!this.supported) return false;
        if (!this.context) this.#build();
        this.context.resume?.();
        return true;
    }

    /** Pause the audio clock (tab hidden); start() resumes. */
    suspend() {
        this.context?.suspend?.();
    }

    toggleMute() {
        this.setMuted(!this.muted);
        return this.muted;
    }

    setMuted(muted) {
        this.muted = Boolean(muted);
        storage()?.setItem(MUTE_KEY, this.muted ? "1" : "0");
        if (this.context) this.#to(this.master.gain, this.muted ? 0 : VOLUME, 0.08);
    }

    /**
     * Follow the game: engine hum from the noise, beam from the beam.
     * @param {import("./CowGame.js").CowGame} game
     * @param {number} delta seconds
     */
    update(game, delta) {
        if (!this.context) return;
        this.since += delta;
        if (this.since < UPDATE_EVERY) return;
        this.since = 0;

        const { ufo } = game;
        const noise = Math.max(0, Math.min(1, ufo.noise));
        const power = ufo.energy > 0 ? 1 : 0.6; // on empty the engine sags
        this.#to(this.hum.a.frequency, (48 + 70 * noise) * power, 0.08);
        this.#to(this.hum.b.frequency, (96.7 + 150 * noise) * power, 0.08);
        this.#to(this.hum.filter.frequency, 220 + 2200 * noise, 0.08);
        this.#to(this.hum.gain.gain, 0.05 + 0.2 * noise, 0.1);

        const holding = Boolean(game.holding);
        const beam = ufo.beam ? (holding ? 0.16 : 0.09) : 0;
        this.#to(this.beam.gain.gain, beam, 0.06);
        const wobble = holding ? Math.sin(game.time * 22) * 300 : 0;
        this.#to(this.beam.filter.frequency, (holding ? 1400 : 900) + wobble, 0.03);
        this.#to(this.beam.toneGain.gain, ufo.beam ? 0.03 : 0, 0.06);
    }

    /** A one-shot for a CowGame event (`{ type }`). Unknown types are ignored. */
    play(event) {
        if (!this.context || this.muted) return;
        const type = event?.type;
        const now = this.context.currentTime;
        const wait = COOLDOWN[type] ?? 0;
        if (wait && now - (this.last[type] ?? -Infinity) < wait) return;
        this.last[type] = now;

        switch (type) {
            case "grab":
                this.#tone({ type: "sine", from: 260, to: 820, duration: 0.45, volume: 0.18 });
                break;
            case "drop":
                this.#tone({ type: "sine", from: 700, to: 180, duration: 0.5, volume: 0.16 });
                break;
            case "land":
                this.#tone({ type: "sine", from: 110, to: 45, duration: 0.22, volume: 0.3 });
                break;
            case "abduct":
                [660, 880, 1320].forEach((frequency, i) =>
                    this.#tone({ type: "triangle", from: frequency, to: frequency, duration: 0.7, volume: 0.12, delay: i * 0.08 })
                );
                break;
            case "collect":
                this.#tone({ type: "sine", from: 520, to: 140, duration: 0.12, volume: 0.2 });
                break;
            case "scared":
                this.#moo();
                break;
            default:
        }
    }

    dispose() {
        const context = this.context;
        this.context = null;
        if (!context) return;
        for (const node of [this.hum.a, this.hum.b, this.hum.lfo, this.beam.source, this.beam.tone]) {
            try {
                node.stop();
            } catch {
                // already stopped
            }
        }
        context.close?.();
    }

    #build() {
        const context = this.createContext();
        this.context = context;

        const master = context.createGain();
        master.gain.value = this.muted ? 0 : VOLUME;
        const limiter = context.createDynamicsCompressor();
        master.connect(limiter);
        limiter.connect(context.destination);
        this.master = master;

        // Engine hum: two detuned oscillators, a slow vibrato, a low-pass that opens with the noise.
        const a = context.createOscillator();
        a.type = "sawtooth";
        a.frequency.value = 48;
        const b = context.createOscillator();
        b.type = "triangle";
        b.frequency.value = 96.7;
        const lfo = context.createOscillator();
        lfo.frequency.value = 5.5;
        const lfoDepth = context.createGain();
        lfoDepth.gain.value = 3;
        lfo.connect(lfoDepth);
        lfoDepth.connect(a.frequency);
        const filter = context.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 220;
        const gain = context.createGain();
        gain.gain.value = 0;
        a.connect(filter);
        b.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        a.start();
        b.start();
        lfo.start();
        this.hum = { a, b, lfo, filter, gain };

        // Beam: looping white noise through a band-pass, plus a faint high tone.
        const length = Math.max(1, Math.floor(context.sampleRate || 44100));
        const buffer = context.createBuffer(1, length, context.sampleRate || 44100);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const beamFilter = context.createBiquadFilter();
        beamFilter.type = "bandpass";
        beamFilter.frequency.value = 900;
        beamFilter.Q.value = 0.9;
        const beamGain = context.createGain();
        beamGain.gain.value = 0;
        source.connect(beamFilter);
        beamFilter.connect(beamGain);
        beamGain.connect(master);
        const tone = context.createOscillator();
        tone.type = "sine";
        tone.frequency.value = 1760;
        const toneGain = context.createGain();
        toneGain.gain.value = 0;
        tone.connect(toneGain);
        toneGain.connect(master);
        source.start();
        tone.start();
        this.beam = { source, filter: beamFilter, gain: beamGain, tone, toneGain };
    }

    /** Glide an AudioParam to a value (no clicks). */
    #to(param, value, smoothing) {
        param.setTargetAtTime(value, this.context.currentTime, smoothing);
    }

    /** A short tone that slides from one pitch to another and fades out. */
    #tone({ type, from, to, duration, volume, delay = 0 }) {
        const context = this.context;
        const start = context.currentTime + delay;
        const oscillator = context.createOscillator();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(from, start);
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + duration);
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        oscillator.connect(gain);
        gain.connect(this.master);
        oscillator.start(start);
        oscillator.stop(start + duration + 0.05);
    }

    /** A synthetic moo: a low sawtooth sliding down through a vowel-ish filter. */
    #moo() {
        const context = this.context;
        const start = context.currentTime;
        const pitch = 120 + Math.random() * 40;
        const oscillator = context.createOscillator();
        oscillator.type = "sawtooth";
        oscillator.frequency.setValueAtTime(pitch * 0.9, start);
        oscillator.frequency.linearRampToValueAtTime(pitch, start + 0.15);
        oscillator.frequency.linearRampToValueAtTime(pitch * 0.72, start + 0.8);
        const filter = context.createBiquadFilter();
        filter.type = "lowpass";
        filter.Q.value = 6;
        filter.frequency.setValueAtTime(350, start);
        filter.frequency.linearRampToValueAtTime(900, start + 0.25);
        filter.frequency.linearRampToValueAtTime(420, start + 0.8);
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.22, start + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.85);
        oscillator.connect(filter);
        filter.connect(gain);
        gain.connect(this.master);
        oscillator.start(start);
        oscillator.stop(start + 0.9);
    }
}

export { CowSound, MUTE_KEY };
