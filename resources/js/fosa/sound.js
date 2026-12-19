// La Fosa's sound (plan E13b, docs/ecosystem.md → Sound): made live with the
// Web Audio API, no recordings. Loaded only when the visitor turns sound on
// (fosa/soundSwitch.js decides when it may play and hands it an AudioContext).
//
//   the abyss      a low drone (A, with a fifth above) under a slowly
//                  breathing filter, and filtered brown noise for the water;
//                  brighter by day, deeper by night; the fifth trembles
//                  (beats) when the school is hungry
//   plankton       rare high glints, more of them with more squids
//   born           a small bell          starved   a tone sinking away (2.6 s, like the squid)
//   caught         a muffled thump       cycle end the drone dims, a chord swells
//                                                  with the star, a heartbeat quickens
//   hatch          a rising arpeggio, the drone comes back, the chord fades
//
// Every note is quiet and goes through a compressor. Voices are capped, so a
// burst of events (or the lab's time scale) can't pile up.

/** A major pentatonic, two octaves up from A4 (Hz). */
const SCALE = [440, 493.88, 554.37, 659.25, 739.99, 880, 987.77, 1108.73, 1318.51, 1479.98];
/** The star: A major add9, voiced wide. */
const STAR_CHORD = [220, 277.18, 329.63, 493.88];
/** Seconds the sim takes from the last death to the hatch (Ecosystem population.hatchDelay). */
const HATCH_DELAY = 8;
const MAX_VOICES = 16;

const LEVELS = {
    master: 0.42,
    star: 0.07,
    glint: 0.018,
    /** Night vs day: the filter over the drone (Hz) and the water's level. */
    night: { cutoff: 340, water: 0.1, glint: 1.25 },
    day: { cutoff: 760, water: 0.16, glint: 0.8 },
};

/**
 * @param {AudioContext} context
 * @param {object} [options]
 * @param {boolean} [options.dark] night look (the page's dark theme)
 * @param {() => number} [options.random]
 */
export function createAbyssSound(context, { dark = false, random = Math.random } = {}) {
    const ctx = context;
    let night = dark;
    let hunger = 1;
    let playing = false;
    let disposed = false;
    let voices = 0;
    /** The chord and the heartbeat of the current cycle end, if one is playing. */
    let ending = null;

    // ── The bus: voices → (space) → compressor → master → speakers ──────────
    const master = ctx.createGain();
    master.gain.value = 0;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.knee.value = 12;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.3;
    compressor.connect(master);
    master.connect(ctx.destination);

    // A short, dark echo for bells and glints (the trench's walls).
    const space = ctx.createDelay(1);
    space.delayTime.value = 0.33;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.32;
    const damp = ctx.createBiquadFilter();
    damp.type = "lowpass";
    damp.frequency.value = 2200;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    space.connect(damp);
    damp.connect(feedback);
    feedback.connect(space);
    damp.connect(wet);
    wet.connect(compressor);

    // ── The abyss: drone + water ────────────────────────────────────────────
    const bed = ctx.createGain();
    bed.gain.value = 1;
    bed.connect(compressor);
    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = "lowpass";
    bedFilter.Q.value = 0.9;
    bedFilter.connect(bed);
    // Balanced for small speakers too: the low A is felt more than heard. The
    // fifth is two voices in unison; hunger detunes one, so they beat (≈ 2 Hz
    // when starving).
    const drone = [
        tone(55, "sine", 0.1),
        tone(110, "triangle", 0.09),
        tone(164.81, "sine", 0.045),
        tone(164.81, "sine", 0.045),
        tone(220, "sine", 0.03),
    ];
    const fifth = drone[3].osc;
    // The filter breathes, once every ~17 s.
    const breath = ctx.createOscillator();
    breath.frequency.value = 0.06;
    const breathDepth = ctx.createGain();
    breath.connect(breathDepth);
    breathDepth.connect(bedFilter.frequency);

    const noise = brownNoise(ctx, 4);
    const water = ctx.createBufferSource();
    water.buffer = noise;
    water.loop = true;
    const waterBand = ctx.createBiquadFilter();
    waterBand.type = "bandpass";
    waterBand.frequency.value = 420;
    waterBand.Q.value = 0.5;
    const waterGain = ctx.createGain();
    water.connect(waterBand);
    waterBand.connect(waterGain);
    waterGain.connect(bed);
    // Slow swells in the water.
    const swell = ctx.createOscillator();
    swell.frequency.value = 0.09;
    const swellDepth = ctx.createGain();
    swellDepth.gain.value = 150;
    swell.connect(swellDepth);
    swellDepth.connect(waterBand.frequency);

    const sources = [...drone.map((part) => part.osc), breath, water, swell];
    sources.forEach((source) => source.start());
    applyLight(0);

    function tone(frequency, type, level) {
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.value = frequency;
        const gain = ctx.createGain();
        gain.gain.value = level;
        osc.connect(gain);
        gain.connect(bedFilter);
        return { osc, gain };
    }

    /** The filter and the water for day or night, and the hunger. */
    function applyLight(glide = 0.6) {
        const look = night ? LEVELS.night : LEVELS.day;
        const cutoff = look.cutoff * (0.75 + 0.25 * hunger);
        const now = ctx.currentTime;
        ramp(bedFilter.frequency, cutoff, now, glide);
        ramp(breathDepth.gain, cutoff * 0.22, now, glide);
        ramp(waterGain.gain, look.water, now, glide);
        ramp(fifth.detune, (1 - hunger) * 24, now, glide * 3);
    }

    // ── Notes ───────────────────────────────────────────────────────────────

    /**
     * One short note: an oscillator through a gain envelope (and an optional
     * lowpass), freed when it ends. Returns null when the voices are full.
     */
    function note({ frequency, to = null, type = "sine", at = ctx.currentTime, attack = 0.01, length = 1, hold = 0, level = 0.05, lowpass = null, echo = false }) {
        if (voices >= MAX_VOICES) return null;
        voices++;
        const osc = ctx.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, at);
        if (to) osc.frequency.exponentialRampToValueAtTime(to, at + length);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(level, at + attack);
        // `hold`: still at 70 % this far through (a share of `length`), then the tail.
        if (hold > 0) gain.gain.linearRampToValueAtTime(level * 0.7, at + length * hold);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
        let last = osc;
        let filter = null;
        if (lowpass) {
            filter = ctx.createBiquadFilter();
            filter.type = "lowpass";
            filter.frequency.value = lowpass;
            osc.connect(filter);
            last = filter;
        }
        last.connect(gain);
        gain.connect(compressor);
        if (echo) gain.connect(space);
        osc.onended = () => {
            voices--;
            osc.disconnect();
            filter?.disconnect();
            gain.disconnect();
        };
        osc.start(at);
        osc.stop(at + length + 0.05);
        return osc;
    }

    /** A bell: a sine and a faint inharmonic partial, with the echo. */
    function bell(frequency, at = ctx.currentTime, level = 0.06) {
        note({ frequency, at, length: 2.4, level, echo: true });
        note({ frequency: frequency * 2.76, at, length: 0.9, level: level * 0.25, echo: true });
    }

    /** A low thump and a breath of noise: a lure closing on a squid. */
    function thump() {
        const at = ctx.currentTime;
        note({ frequency: 120, to: 38, at, attack: 0.005, length: 0.5, level: 0.4 });
        if (voices >= MAX_VOICES) return;
        voices++;
        const burst = ctx.createBufferSource();
        burst.buffer = noise;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 700;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.25, at);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
        burst.connect(filter);
        filter.connect(gain);
        gain.connect(compressor);
        burst.onended = () => {
            voices--;
            burst.disconnect();
            filter.disconnect();
            gain.disconnect();
        };
        burst.start(at, random() * 3);
        burst.stop(at + 0.35);
    }

    /** The last squid is gone: dim the drone, raise the star's chord, quicken a heartbeat. */
    function beginEnding() {
        endEnding(0.2);
        const at = ctx.currentTime;
        ramp(bed.gain, 0.3, at, 0.6);
        const chord = ctx.createGain();
        chord.gain.setValueAtTime(0, at);
        chord.gain.setValueAtTime(0, at + 0.3);
        chord.gain.linearRampToValueAtTime(LEVELS.star, at + 3.6);
        const shine = ctx.createBiquadFilter();
        shine.type = "lowpass";
        shine.frequency.setValueAtTime(400, at);
        shine.frequency.exponentialRampToValueAtTime(2600, at + 6);
        chord.connect(shine);
        shine.connect(compressor);
        shine.connect(space);
        const partials = STAR_CHORD.map((frequency, i) => {
            const osc = ctx.createOscillator();
            osc.type = i === 0 ? "triangle" : "sine";
            osc.frequency.value = frequency;
            osc.detune.value = (random() - 0.5) * 8;
            osc.connect(chord);
            osc.start(at);
            return osc;
        });
        // The embryos' heartbeat, from when the eggs get ready (55 % of the wait) to the hatch.
        const heart = ctx.createOscillator();
        heart.frequency.value = 62;
        const pulse = ctx.createGain();
        pulse.gain.setValueAtTime(0, at);
        let t = at + HATCH_DELAY * 0.55;
        let gap = 0.9;
        while (t < at + HATCH_DELAY) {
            pulse.gain.setValueAtTime(0, t);
            pulse.gain.linearRampToValueAtTime(0.16, t + 0.03);
            pulse.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
            t += gap;
            gap = Math.max(0.32, gap * 0.82);
        }
        heart.connect(pulse);
        pulse.connect(compressor);
        heart.start(at);
        heart.stop(at + HATCH_DELAY + 0.3);
        ending = { chord, shine, partials, heart, pulse };
    }

    /** Fade the cycle end's chord out over `fade` seconds and free it. */
    function endEnding(fade) {
        if (!ending) return;
        const { chord, shine, partials, heart, pulse } = ending;
        ending = null;
        const at = ctx.currentTime;
        ramp(chord.gain, 0, at, fade);
        ramp(pulse.gain, 0, at, 0.06);
        heart.stop(at + 0.1);
        partials.forEach((osc) => osc.stop(at + fade + 0.1));
        partials[0].onended = () => {
            partials.forEach((osc) => osc.disconnect());
            heart.disconnect();
            pulse.disconnect();
            chord.disconnect();
            shine.disconnect();
        };
    }

    function hatch() {
        const at = ctx.currentTime;
        [0, 2, 3, 4, 5].forEach((step, i) => bell(SCALE[step], at + i * 0.11, 0.05));
        bed.gain.cancelScheduledValues(at);
        bed.gain.setValueAtTime(bed.gain.value, at);
        bed.gain.linearRampToValueAtTime(1, at + 2.8);
        endEnding(3.5);
    }

    return {
        /** Fade in (from silence; the context must be running). */
        start() {
            if (disposed || playing) return;
            playing = true;
            ramp(master.gain, LEVELS.master, ctx.currentTime, 2.4);
        },

        /** Fade out (the caller may suspend the context ~1 s later). */
        stop() {
            if (disposed || !playing) return;
            playing = false;
            ramp(master.gain, 0, ctx.currentTime, 0.12);
            endEnding(0.3);
            ramp(bed.gain, 1, ctx.currentTime, 0.1);
        },

        get playing() {
            return playing;
        },

        /** Notes playing now (for tests). */
        get voices() {
            return voices;
        },

        /** A sim event (fosa:sim): starved, caught, born, cycleEnd, hatch. */
        sim(type) {
            if (!playing) return;
            if (type === "born") bell(SCALE[5 + Math.floor(random() * 5)]);
            else if (type === "starved") note({ frequency: 330, to: 110, attack: 0.3, length: 2.6, hold: 0.75, level: 0.06, lowpass: 900 });
            else if (type === "caught") thump();
            else if (type === "cycleEnd") beginEnding();
            else if (type === "hatch") hatch();
        },

        /** The world's numbers (fosa:stats): hunger colours the drone, the school's size sets the glints. */
        stats(detail) {
            if (!detail) return;
            const fed = Number.isFinite(detail.hunger) ? Math.min(1, Math.max(0, detail.hunger)) : 1;
            if (Math.abs(fed - hunger) > 0.02) {
                hunger = fed;
                applyLight(1.5);
            }
            if (!playing || detail.ending) return;
            const look = night ? LEVELS.night : LEVELS.day;
            // One glint every ~4 s with 5 squids, every ~2.5 s with 10.
            if (random() < 0.03 + 0.017 * (detail.alive ?? 0)) {
                const at = ctx.currentTime + random() * 0.4;
                note({ frequency: SCALE[5 + Math.floor(random() * 5)] * 2, at, length: 1.6, level: LEVELS.glint * look.glint, echo: true });
            }
        },

        setDark(value) {
            if (night === Boolean(value)) return;
            night = Boolean(value);
            applyLight();
        },

        dispose() {
            if (disposed) return;
            disposed = true;
            playing = false;
            endEnding(0.05);
            sources.forEach((source) => {
                source.stop();
                source.disconnect();
            });
            [...drone.map((part) => part.gain), breathDepth, swellDepth, waterBand, waterGain, bedFilter, bed, space, feedback, damp, wet, compressor, master].forEach((node) =>
                node.disconnect()
            );
        },
    };
}

/** Glide an AudioParam toward `value` (`glide` ≈ seconds to get there; 0 = at once). */
function ramp(param, value, now, glide) {
    param.cancelScheduledValues(now);
    if (glide <= 0) {
        param.setValueAtTime(value, now);
        return;
    }
    param.setValueAtTime(param.value, now);
    param.setTargetAtTime(value, now, glide / 3);
}

/** `seconds` of brown noise (deep, like water), one channel. */
function brownNoise(ctx, seconds) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.5;
    }
    return buffer;
}

export { SCALE, MAX_VOICES, HATCH_DELAY };
