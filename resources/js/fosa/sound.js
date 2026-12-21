// La Fosa's sound (plan E13b, docs/ecosystem.md → Sound): made live with
// Tone.js on the Web Audio API, no recordings. Loaded only when the visitor
// turns sound on (fosa/soundSwitch.js decides when it may play, hands it an
// AudioContext and the Tone module).
//
// Everything runs on Tone's Transport, a musical clock (72 BPM at rest), so
// what the school does lands on the beat and in key (A major pentatonic):
//
//   the abyss      a slow pad (A add9, widened by a chorus) under a
//                  breathing filter, a sub, brown-noise water; brighter by
//                  day, deeper by night; a vibrato makes it queasy when the
//                  school is hungry
//   the school     a generative arpeggio, one scale step per squid alive:
//                  more squids, a wider and busier melody
//   born           an FM bell, on the next eighth note
//   caught         a muffled thump      starved   a tone sinking away (2.6 s)
//   cycle end      the pad dims, a chord swells with the star, a heartbeat,
//                  and the whole clock speeds up until the hatch
//   hatch          a rising arpeggio, the clock settles, the pad comes back
//
// For music (the lab's music mode): setTempo() follows a song's BPM,
// setKey() moves everything to its key, beat() pulls the clock onto its beat.

/** Major pentatonic steps (semitones from the root). */
const PENTATONIC = [0, 2, 4, 7, 9];
/** The pad: root, fifth, ninth, major third above (A add9 in A). */
const PAD_CHORD = [0, 7, 14, 16];
/** The star: the add9 chord an octave up, voiced wide. */
const STAR_CHORD = [12, 16, 19, 26];
/** A2: the pad's root (MIDI). */
const ROOT = 45;
/** Seconds the sim takes from the last death to the hatch (Ecosystem population.hatchDelay). */
const HATCH_DELAY = 8;
const TEMPO = { rest: 72, ending: 116, min: 50, max: 180 };

const LEVELS = {
    master: 0.85,
    /** dB per instrument. */
    pad: -26,
    sub: -36,
    water: -27,
    arp: -8,
    bell: -11,
    thump: -3,
    hiss: -20,
    sink: -13,
    star: -19,
    heart: -14,
    /** Night vs day: the pad's filter (Hz) and the melody's brightness (Hz). */
    night: { pad: 420, melody: 2200 },
    day: { pad: 900, melody: 4600 },
};

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** AudioListener fields Tone wraps as Params, with their defaults. */
const LISTENER_PARAMS = {
    positionX: 0, positionY: 0, positionZ: 0,
    forwardX: 0, forwardY: 0, forwardZ: -1,
    upX: 0, upY: 1, upZ: 0,
};

/**
 * Firefox's AudioListener has no positionX… AudioParams (only the old
 * setPosition()), and Tone refuses a native context without them ("param must
 * be an AudioParam"). Give the listener real, unused AudioParams: the offsets
 * of ConstantSourceNodes that never start. Nothing here is 3D, so they do
 * nothing. Browsers that have them are left alone.
 * @param {BaseAudioContext} context
 * @returns {boolean} whether the listener was patched
 */
export function patchListener(context) {
    const listener = context?.listener;
    if (!listener || typeof context.createConstantSource !== "function") return false;
    let patched = false;
    for (const [name, value] of Object.entries(LISTENER_PARAMS)) {
        if (listener[name]) continue;
        const param = context.createConstantSource().offset;
        param.value = value;
        Object.defineProperty(listener, name, { value: param, configurable: true });
        patched = true;
    }
    return patched;
}

/**
 * @param {AudioContext | null} context the page's AudioContext (null: Tone's current one, e.g. offline renders)
 * @param {object} options
 * @param {typeof import('tone')} options.Tone
 * @param {boolean} [options.dark] night look (the page's dark theme)
 * @param {() => number} [options.random]
 */
export function createAbyssSound(context, { Tone, dark = false, random = Math.random } = {}) {
    if (!Tone) throw new Error("createAbyssSound needs Tone");
    if (context) {
        patchListener(context);
        Tone.setContext(context);
    }

    let night = dark;
    let fed = 1;
    let alive = 5;
    let playing = false;
    let disposed = false;
    let root = ROOT;
    let tempo = TEMPO.rest;
    /** The chord and heartbeat of the current cycle end, if one is playing. */
    let ending = false;
    let step = 0;
    let direction = 1;
    const nodes = [];
    const keep = (node) => (nodes.push(node), node);
    const transport = Tone.getTransport();

    // ── The bus: instruments → compressor → limiter → master → speakers ─────
    const master = keep(new Tone.Gain(0));
    const limiter = keep(new Tone.Limiter(-3));
    const compressor = keep(new Tone.Compressor({ threshold: -20, ratio: 3, knee: 12, attack: 0.01, release: 0.3 }));
    compressor.chain(limiter, master, Tone.getDestination());
    // The trench: a long reverb for everything, a dotted-eighth echo for the melody.
    const reverb = keep(new Tone.Reverb({ decay: 7, preDelay: 0.03, wet: 0.38 }));
    reverb.connect(compressor);
    const echo = keep(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.32, wet: 0.28 }));
    const melodyTone = keep(new Tone.Filter({ type: "lowpass", frequency: look().melody, Q: 0.5 }));
    echo.chain(melodyTone, reverb);

    // ── The abyss: pad + sub + water ───────────────────────────────────────
    const padFilter = keep(new Tone.Filter({ type: "lowpass", frequency: look().pad, Q: 0.8, rolloff: -24 }));
    const queasy = keep(new Tone.Vibrato({ frequency: 2.4, depth: 0, wet: 1 }));
    // Width without beating: "fat" detuned voices pulse audibly this low.
    const width = keep(new Tone.Chorus({ frequency: 0.2, delayTime: 4, depth: 0.5, spread: 180, wet: 0.45 }));
    const padBus = keep(new Tone.Gain(1));
    queasy.chain(width, padFilter, padBus, reverb);
    const pad = keep(
        new Tone.PolySynth(Tone.Synth, {
            oscillator: { type: "triangle" },
            envelope: { attack: 4, decay: 2, sustain: 0.85, release: 6 },
            volume: LEVELS.pad,
        })
    );
    pad.connect(queasy);
    // The filter breathes, once every ~17 s.
    const breath = keep(new Tone.LFO({ frequency: 0.06, min: look().pad * 0.7, max: look().pad * 1.3 }));
    breath.connect(padFilter.frequency);
    const sub = keep(new Tone.Oscillator({ frequency: hz(root - 12), type: "sine", volume: LEVELS.sub }));
    sub.connect(padBus);
    const water = keep(new Tone.Noise({ type: "brown", volume: LEVELS.water }));
    const swell = keep(
        new Tone.AutoFilter({ frequency: 0.08, baseFrequency: 160, octaves: 2.6, filter: { type: "bandpass", Q: 0.6, rolloff: -12 } })
    );
    water.chain(swell, padBus);

    // ── The school: a generative arpeggio on the beat ──────────────────────
    const arp = keep(
        new Tone.PolySynth(Tone.FMSynth, {
            harmonicity: 2,
            modulationIndex: 3,
            envelope: { attack: 0.005, decay: 0.6, sustain: 0, release: 0.8 },
            modulationEnvelope: { attack: 0.005, decay: 0.3, sustain: 0, release: 0.3 },
            volume: LEVELS.arp,
        })
    );
    arp.maxPolyphony = 8;
    arp.connect(echo);
    const melody = keep(
        new Tone.Loop((time) => {
            if (ending || alive <= 0) return;
            // One scale step per squid; the walk turns at the ends.
            const span = Math.max(2, Math.min(10, alive));
            step += direction;
            if (step >= span - 1 || step <= 0) direction = -direction;
            step = Math.max(0, Math.min(span - 1, step));
            if (random() > 0.15 + 0.035 * alive) return;
            const velocity = (0.25 + 0.35 * random()) * (0.5 + 0.5 * fed);
            arp.triggerAttackRelease(hz(scaleNote(step, 69 - 12 + (root - ROOT))), "16n", time, velocity);
        }, "8n")
    );

    // ── Events ─────────────────────────────────────────────────────────────
    const bell = keep(
        new Tone.PolySynth(Tone.FMSynth, {
            harmonicity: 3.01,
            modulationIndex: 12,
            envelope: { attack: 0.002, decay: 1.4, sustain: 0, release: 1.6 },
            modulationEnvelope: { attack: 0.002, decay: 0.5, sustain: 0, release: 0.5 },
            volume: LEVELS.bell,
        })
    );
    bell.maxPolyphony = 8;
    bell.connect(echo);

    const thump = keep(
        new Tone.MembraneSynth({
            pitchDecay: 0.09,
            octaves: 3,
            envelope: { attack: 0.001, decay: 0.45, sustain: 0, release: 0.2 },
            volume: LEVELS.thump,
        })
    );
    thump.connect(compressor);
    const hissFilter = keep(new Tone.Filter({ type: "lowpass", frequency: 700 }));
    const hiss = keep(
        new Tone.NoiseSynth({ noise: { type: "pink" }, envelope: { attack: 0.002, decay: 0.25, sustain: 0 }, volume: LEVELS.hiss })
    );
    hiss.chain(hissFilter, compressor);

    const sink = keep(
        new Tone.MonoSynth({
            oscillator: { type: "triangle" },
            envelope: { attack: 0.08, decay: 2.6, sustain: 0, release: 0.4 },
            filterEnvelope: { attack: 0.01, decay: 2.2, sustain: 0.1, baseFrequency: 180, octaves: 2.4 },
            volume: LEVELS.sink,
        })
    );
    sink.connect(reverb);

    const star = keep(
        new Tone.PolySynth(Tone.AMSynth, {
            harmonicity: 1.5,
            envelope: { attack: 3.6, decay: 1, sustain: 1, release: 3.5 },
            volume: LEVELS.star,
        })
    );
    star.connect(reverb);
    const heart = keep(
        new Tone.MembraneSynth({
            pitchDecay: 0.05,
            octaves: 2,
            envelope: { attack: 0.001, decay: 0.3, sustain: 0, release: 0.1 },
            volume: LEVELS.heart,
        })
    );
    heart.connect(compressor);
    // Lub-dub every half note; the clock itself quickens during a cycle end.
    const heartbeat = keep(
        new Tone.Loop((time) => {
            heart.triggerAttackRelease(hz(root - 21), "16n", time, 0.9);
            heart.triggerAttackRelease(hz(root - 21), "16n", time + 0.2, 0.55);
        }, "2n")
    );

    transport.bpm.value = tempo;
    melody.start(0);
    let padHeld = false;
    /** The pad's sources run from the first start on (the switch suspends the context when silent). */
    let running = false;

    function look() {
        return night ? LEVELS.night : LEVELS.day;
    }

    /** The `index`-th note of the pentatonic scale above `base` (MIDI). */
    function scaleNote(index, base) {
        return base + PENTATONIC[index % 5] + 12 * Math.floor(index / 5);
    }

    const chord = (intervals, offset = 0) => intervals.map((interval) => hz(root + offset + interval));
    const sixteenth = () => 60 / (transport.bpm.value * 4);
    /** The next eighth note of the clock (now, if it isn't running). */
    const onBeat = (subdivision = "8n") => (transport.state === "started" ? transport.nextSubdivision(subdivision) : Tone.now());

    /** Filters for day or night, the vibrato for hunger. */
    function colour(glide = 2) {
        const { pad: cutoff, melody: bright } = look();
        breath.min = cutoff * (0.55 + 0.15 * fed);
        breath.max = cutoff * (1.05 + 0.3 * fed);
        melodyTone.frequency.rampTo(bright * (0.6 + 0.4 * fed), glide);
        queasy.depth.rampTo((1 - fed) * 0.35, glide * 2);
    }

    function holdPad(time = Tone.now()) {
        if (padHeld) return;
        padHeld = true;
        pad.triggerAttack(chord(PAD_CHORD), time, 0.8);
    }

    function startEnding() {
        if (ending) return;
        ending = true;
        const now = Tone.now();
        padBus.gain.rampTo(0.3, 2);
        star.triggerAttack(chord(STAR_CHORD), now, 0.7);
        transport.bpm.rampTo(TEMPO.ending, HATCH_DELAY);
        heartbeat.start("@4n"); // the next quarter note
    }

    function endEnding(release = 3.5) {
        if (!ending) return;
        ending = false;
        const now = Tone.now();
        star.releaseAll(now + release * 0.3);
        heartbeat.stop();
        padBus.gain.rampTo(1, 2.8);
        transport.bpm.rampTo(tempo, 3);
    }

    const sounds = {
        born() {
            const t = onBeat();
            const top = 5 + Math.floor(random() * 5);
            const base = 57 + (root - ROOT);
            bell.triggerAttackRelease(hz(scaleNote(top, base)), "8n", t, 0.7);
            bell.triggerAttackRelease(hz(scaleNote(top + 2, base)), "8n", t + sixteenth(), 0.45);
        },
        caught() {
            const t = Tone.now();
            thump.triggerAttackRelease(hz(root), "8n", t, 1);
            hiss.triggerAttackRelease(0.2, t);
        },
        starved() {
            const t = Tone.now();
            sink.triggerAttackRelease(hz(root + 19), 2.6, t, 0.8);
            sink.frequency.exponentialRampTo(hz(root + 7), 2.6, t + 0.02);
        },
        cycleEnd() {
            startEnding();
        },
        hatch() {
            const t = onBeat("16n");
            for (let i = 0; i < 5; i++) {
                bell.triggerAttackRelease(hz(scaleNote(i * 2, 69 + (root - ROOT))), "8n", t + i * sixteenth(), 0.6 - i * 0.06);
            }
            endEnding(3.5);
        },
    };

    colour(0.01);

    return {
        get playing() {
            return playing;
        },
        get ending() {
            return ending;
        },
        get tempo() {
            return tempo;
        },
        /** Fade in (2.4 s) and run the clock. */
        start() {
            if (disposed || playing) return;
            playing = true;
            if (!running) {
                running = true;
                for (const source of [sub, water, swell, breath, width]) source.start();
            }
            if (transport.state !== "started") transport.start();
            holdPad();
            master.gain.rampTo(LEVELS.master, 2.4);
        },
        /** Quick fade out; the switch suspends the context after it. */
        stop() {
            if (disposed || !playing) return;
            playing = false;
            master.gain.rampTo(0, 0.12);
            endEnding(0.3);
        },
        /** Something happened to the school (fosa:sim). Ignored while silent. */
        sim(type) {
            if (!playing || disposed) return;
            sounds[type]?.();
        },
        /** The world's numbers (fosa:stats): hunger colours the pad, the school's size shapes the melody. */
        stats(detail) {
            if (!detail || disposed) return;
            alive = Math.max(0, Math.min(10, Number(detail.alive) || 0));
            const next = Number.isFinite(detail.hunger) ? Math.min(1, Math.max(0, detail.hunger)) : 1;
            if (Math.abs(next - fed) > 0.02) {
                fed = next;
                colour();
            }
            if (detail.ending && playing) startEnding();
        },
        setDark(isDark) {
            if (isDark === night || disposed) return;
            night = isDark;
            colour(3);
        },
        /** Follow a song's tempo (BPM). */
        setTempo(bpm) {
            if (!Number.isFinite(bpm) || disposed) return;
            tempo = Math.min(TEMPO.max, Math.max(TEMPO.min, bpm));
            if (!ending) transport.bpm.rampTo(tempo, 0.5);
        },
        /** Move to a song's key: `midi` is the new root (any octave). */
        setKey(midi) {
            if (!Number.isFinite(midi) || disposed) return;
            const next = ROOT + ((((Math.round(midi) - ROOT) % 12) + 12) % 12);
            const shifted = next > ROOT + 6 ? next - 12 : next; // stay near A2
            if (shifted === root) return;
            root = shifted;
            sub.frequency.rampTo(hz(root - 12), 0.5);
            if (padHeld) {
                pad.releaseAll(Tone.now());
                padHeld = false;
                holdPad(Tone.now() + 0.1);
            }
        },
        /** An external beat (a song's kick, MIDI clock): pull the clock onto it. */
        beat() {
            if (disposed || transport.state !== "started") return;
            const ppq = transport.PPQ;
            const ticks = transport.ticks;
            const nearest = Math.round(ticks / ppq) * ppq;
            if (Math.abs(ticks - nearest) > ppq * 0.06) transport.ticks = nearest;
        },
        dispose() {
            if (disposed) return;
            disposed = true;
            playing = false;
            transport.stop();
            transport.cancel();
            transport.bpm.value = TEMPO.rest;
            for (const node of nodes.reverse()) node.dispose();
            nodes.length = 0;
        },
    };
}

export { PENTATONIC, ROOT, TEMPO, HATCH_DELAY, LEVELS, hz };
