// Music analysis without Web Audio (so it can be tested): band levels from an
// analyser's spectrum, a beat detector and a tempo estimate. Used by
// music/input.js (a song or line in) for the lab's music mode.

/** Band edges in Hz: the kick and bass, the body, the hats and air. */
export const BANDS = { bass: [30, 150], mid: [150, 2000], high: [2000, 10000] };
/** A beat can't come sooner than this after the last one (s): 214 BPM. */
const MIN_INTERVAL = 0.28;
/** Tempo range the estimate folds into (BPM). */
const TEMPO_RANGE = [75, 170];

/**
 * Average level (0..1) of each band of a byte spectrum (AnalyserNode.getByteFrequencyData).
 * @param {Uint8Array} bins
 * @param {number} sampleRate
 * @param {{ bass: number, mid: number, high: number }} [out]
 */
export function bandLevels(bins, sampleRate, out = { bass: 0, mid: 0, high: 0 }) {
    const hzPerBin = sampleRate / 2 / bins.length;
    for (const [name, [low, high]] of Object.entries(BANDS)) {
        const from = Math.max(1, Math.floor(low / hzPerBin));
        const to = Math.min(bins.length - 1, Math.ceil(high / hzPerBin));
        let sum = 0;
        for (let i = from; i <= to; i++) sum += bins[i];
        out[name] = to >= from ? sum / ((to - from + 1) * 255) : 0;
    }
    return out;
}

/**
 * Turns band levels, frame by frame, into what the visuals use:
 * `{ bass, mid, high, energy }` normalised to the song's own loudness (0..1),
 * `beat` (1 on a kick, fading in ~0.2 s), `onset` (true on that frame) and
 * `bpm` (null until a few beats agree).
 */
export function createBeatTracker({ minInterval = MIN_INTERVAL } = {}) {
    const peak = { bass: 0.05, mid: 0.05, high: 0.05 };
    let average = 0;
    let last = null;
    let lastOnset = -Infinity;
    let previous = 0;
    let beat = 0;
    const onsets = [];
    const frame = { bass: 0, mid: 0, high: 0, energy: 0, beat: 0, onset: false, bpm: null };

    return {
        frame,
        /**
         * @param {{ bass: number, mid: number, high: number }} levels raw band levels (0..1)
         * @param {number} time seconds
         */
        update(levels, time) {
            const dt = last === null ? 1 / 60 : Math.max(0, Math.min(0.25, time - last));
            last = time;
            // Each band against its own recent peak (falls ~25 %/s), so quiet songs move things too.
            for (const name of ["bass", "mid", "high"]) {
                peak[name] = Math.max(levels[name], peak[name] * Math.exp(-dt * 0.3), 0.05);
                frame[name] = Math.min(1, levels[name] / peak[name]);
            }
            frame.energy = (frame.bass * 2 + frame.mid + frame.high) / 4;

            // A kick: the bass jumps well above its last second, rising.
            const bass = levels.bass;
            const rising = bass > previous;
            frame.onset = rising && bass > 0.12 && bass > average * 1.3 && time - lastOnset >= minInterval;
            average += (bass - average) * (1 - Math.exp(-dt / 0.8));
            previous = bass;
            if (frame.onset) {
                lastOnset = time;
                beat = 1;
                onsets.push(time);
                if (onsets.length > 24) onsets.shift();
                frame.bpm = estimateTempo(onsets) ?? frame.bpm;
            } else {
                beat *= Math.exp(-dt / 0.18);
            }
            frame.beat = beat;
            return frame;
        },
        reset() {
            onsets.length = 0;
            frame.bpm = null;
            beat = 0;
            average = 0;
            last = null;
            lastOnset = -Infinity;
        },
    };
}

/**
 * The tempo most of the gaps between beats agree on, folded into
 * TEMPO_RANGE (a half-time kick still reads as the song's tempo). Null with
 * fewer than 6 beats or no agreement.
 * @param {number[]} times onset times (s), oldest first
 */
export function estimateTempo(times) {
    if (times.length < 6) return null;
    const votes = new Map();
    const vote = (seconds, weight) => {
        if (seconds <= 0) return;
        let bpm = 60 / seconds;
        while (bpm < TEMPO_RANGE[0]) bpm *= 2;
        while (bpm > TEMPO_RANGE[1]) bpm /= 2;
        const key = Math.round(bpm);
        for (let d = -2; d <= 2; d++) votes.set(key + d, (votes.get(key + d) ?? 0) + weight * (d === 0 ? 1 : 0.5));
    };
    for (let i = 1; i < times.length; i++) {
        vote(times[i] - times[i - 1], 1);
        if (i > 1) vote((times[i] - times[i - 2]) / 2, 0.5);
    }
    let best = null;
    let bestVotes = 0;
    for (const [bpm, count] of votes) {
        if (count > bestVotes) {
            best = bpm;
            bestVotes = count;
        }
    }
    // At least half of the gaps must agree.
    return bestVotes >= (times.length - 1) * 0.5 ? best : null;
}
