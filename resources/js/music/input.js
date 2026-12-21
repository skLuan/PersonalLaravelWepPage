// What the lab's music mode listens to: a song file the visitor picks (it
// plays through the page) or a line in / microphone (a DJ mixer through an
// audio interface; analysed only, never played back, so it can't feed back).
// Nothing is uploaded: the file stays in the browser.

import { bandLevels, createBeatTracker } from "./beat.js";

const quietly = (promise) => promise?.catch?.(() => {});

/**
 * @param {object} [options]
 * @param {typeof AudioContext} [options.AudioContextClass]
 * @param {MediaDevices} [options.mediaDevices]
 * @param {Document} [options.doc]
 */
export function createMusicInput({
    AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext,
    mediaDevices = globalThis.navigator?.mediaDevices,
    doc = globalThis.document,
} = {}) {
    let context = null;
    let analyser = null;
    let bins = null;
    let source = null;
    let audio = null;
    let url = null;
    let stream = null;
    let kind = null;
    let name = "";
    const levels = { bass: 0, mid: 0, high: 0 };
    const tracker = createBeatTracker();

    /** Call inside the click: browsers start audio only from a gesture. */
    function wake() {
        if (!AudioContextClass) throw new Error("This browser has no Web Audio");
        if (!context) {
            context = new AudioContextClass();
            analyser = context.createAnalyser();
            analyser.fftSize = 2048;
            analyser.smoothingTimeConstant = 0.55;
            bins = new Uint8Array(analyser.frequencyBinCount);
        }
        if (context.state !== "running") quietly(context.resume?.());
    }

    function stop() {
        source?.disconnect();
        source = null;
        if (audio) {
            audio.pause();
            audio.removeAttribute("src");
            audio = null;
        }
        if (url) URL.revokeObjectURL(url);
        url = null;
        for (const track of stream?.getTracks?.() ?? []) track.stop();
        stream = null;
        analyser?.disconnect();
        kind = null;
        name = "";
        tracker.reset();
    }

    return {
        get kind() {
            return kind;
        },
        get name() {
            return name;
        },
        get context() {
            return context;
        },
        /** The visitor's song, on a loop. Starts at once (call from the file input's change). */
        async playFile(file) {
            wake();
            stop();
            url = URL.createObjectURL(file);
            audio = doc.createElement("audio");
            audio.loop = true;
            audio.src = url;
            source = context.createMediaElementSource(audio);
            source.connect(analyser);
            analyser.connect(context.destination);
            kind = "file";
            name = file.name ?? "song";
            await audio.play();
        },
        /** A line in or microphone, analysed only. Asks for permission. */
        async listen() {
            wake();
            stop();
            if (!mediaDevices?.getUserMedia) throw new Error("This browser can't listen to a line in");
            // Raw signal: no echo cancelling or levelling, they flatten the kick.
            stream = await mediaDevices.getUserMedia({
                audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
            });
            source = context.createMediaStreamSource(stream);
            source.connect(analyser);
            kind = "line";
            name = stream.getAudioTracks?.()[0]?.label || "line in";
        },
        stop,
        /** This frame's music (see beat.js), or null when nothing plays. */
        read(time) {
            if (!kind || !analyser) return null;
            analyser.getByteFrequencyData(bins);
            return tracker.update(bandLevels(bins, context.sampleRate, levels), time);
        },
        dispose() {
            stop();
            quietly(context?.close?.());
            context = null;
        },
    };
}
