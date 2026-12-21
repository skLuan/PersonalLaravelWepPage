import { MUSIC_EVENT } from "../../fosa/progress.js";
import { createMusicInput } from "../../music/input.js";
import { connectMidi } from "../../music/midi.js";

/**
 * The lab's music mode (a developer tool, English only, like the ecosystem
 * panel): pick a song or a line in, connect MIDI, choose the key. Bottom left,
 * collapsible; hidden with "debug off" (the music keeps playing).
 *
 * `read(time)` gives the level one frame per tick (bass, mid, high, energy,
 * beat; music/beat.js), from the audio, or from the MIDI clock alone.
 * Tempo, beats and the key also go to the page as `fosa:music` events, so La
 * Fosa's sound (fosa/soundSwitch.js) plays along in time and in key.
 *
 * MIDI: the clock sets the tempo and the beat, CC 1 the intensity (0–2×),
 * CC 2 the sim's speed, notes drop food near the jelly.
 */

const KEYS = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
/** How fast a MIDI clock beat fades (s), like the audio one. */
const BEAT_FADE = 0.18;

/**
 * @param {object} options
 * @param {AbortSignal} options.signal
 * @param {(intensity: number) => void} [options.onIntensity]
 * @param {(scale: number) => void} [options.onTimeScale]
 * @param {(note: number, velocity: number) => void} [options.onNote]
 * @param {Document} [options.doc]
 * @param {ReturnType<typeof createMusicInput>} [options.input]
 * @param {typeof connectMidi} [options.connect]
 */
/**
 * Firefox enables Web MIDI per site through a "site permission add-on" it
 * offers when the page asks; refusing it (or no prompt) gives a SecurityError.
 * @param {Error} error
 */
function midiHint(error) {
    const message = error?.message ?? String(error);
    if (/add-on/i.test(message) || error?.name === "SecurityError") {
        return `${message}. Firefox: click MIDI again and accept the add-on it offers (or allow MIDI in the site's permissions); Chrome and Edge only ask.`;
    }
    return message;
}

function createMusicPanel({
    signal,
    onIntensity = () => {},
    onTimeScale = () => {},
    onNote = () => {},
    doc = document,
    input = createMusicInput({ doc }),
    connect = connectMidi,
}) {
    const root = doc.createElement("aside");
    root.className = "music-panel";
    root.setAttribute("aria-label", "Music mode");
    Object.assign(root.style, {
        position: "fixed",
        left: "12px",
        bottom: "12px",
        zIndex: "60",
        width: "min(260px, calc(100vw - 24px))",
        boxSizing: "border-box",
        padding: "10px 12px",
        borderRadius: "8px",
        background: "rgba(6,10,19,0.86)",
        color: "#d9d9d9",
        font: "12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace",
        boxShadow: "0 4px 24px rgba(0,0,0,0.4)",
    });
    root.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <strong style="color:#35e0c2">Music</strong>
            <span data-beat style="width:10px;height:10px;border-radius:50%;background:#35e0c2;opacity:0.1"></span>
            <button type="button" data-collapse aria-expanded="true" title="collapse">–</button>
        </div>
        <div data-body>
        <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">
            <label data-song-label style="cursor:pointer">song…<input data-song type="file" accept="audio/*" style="position:absolute;width:1px;height:1px;opacity:0"></label>
            <button type="button" data-line>line in</button>
            <button type="button" data-midi>MIDI</button>
            <button type="button" data-stop disabled>stop</button>
        </div>
        <div style="margin-top:6px;display:flex;gap:6px;align-items:center">
            key <select data-key style="background:#111;color:inherit;border:1px solid #333;font:inherit;padding:0 4px;margin:0;height:auto">
                <option value="">A (La Fosa)</option>
                ${KEYS.map((key, i) => `<option value="${i}">${key}</option>`).join("")}
            </select>
        </div>
        <label style="display:block;margin-top:6px">
            <span style="display:flex;justify-content:space-between"><span>intensity</span><output data-intensity-out>1</output></span>
            <input data-intensity type="range" min="0" max="2" step="0.05" value="1" style="width:100%">
        </label>
        <div data-meters style="margin-top:6px"></div>
        <pre data-status style="margin:6px 0 0;white-space:pre-wrap;font:inherit;color:#9aa"></pre>
        </div>`;
    for (const element of root.querySelectorAll("button, [data-song-label]")) {
        Object.assign(element.style, { background: "#1b2333", color: "#d9d9d9", border: "1px solid #333", borderRadius: "4px", padding: "0 6px", cursor: "pointer" });
    }
    // Input over the panel never moves the comb jelly (as on the ecosystem panel).
    for (const type of ["pointermove", "touchstart", "touchmove"]) {
        root.addEventListener(type, (event) => event.stopPropagation(), { passive: true, signal });
    }

    const $ = (selector) => root.querySelector(selector);
    const body = $("[data-body]");
    const collapse = $("[data-collapse]");
    const setCollapsed = (collapsed) => {
        body.hidden = collapsed;
        collapse.textContent = collapsed ? "+" : "–";
        collapse.setAttribute("aria-expanded", String(collapsed === false));
    };
    setCollapsed((doc.defaultView?.innerWidth ?? 1024) < 640);
    collapse.addEventListener("click", () => setCollapsed(!body.hidden), { signal });

    const meters = Object.fromEntries(
        ["bass", "mid", "high"].map((band) => {
            const row = doc.createElement("div");
            row.style.cssText = "display:flex;align-items:center;gap:6px;height:14px";
            row.innerHTML = `<span style="width:34px">${band}</span><span style="flex:1;height:6px;background:#222;border-radius:3px;overflow:hidden"><span style="display:block;height:100%;width:0;background:#35e0c2"></span></span>`;
            $("[data-meters]").append(row);
            return [band, row.lastChild.firstChild];
        })
    );
    const beatDot = $("[data-beat]");
    const status = $("[data-status]");
    const stopButton = $("[data-stop]");

    let midi = null;
    let midiBeat = 0;
    let midiBeatAt = -Infinity;
    let midiTempo = null;
    let audioTempo = null;
    let note = "";
    let disposed = false;
    /** The frame for a MIDI clock without audio (reused: no allocation per tick). */
    const clockOnly = { bass: 0, mid: 0, high: 0, energy: 0.3, beat: 0, onset: false, bpm: null };
    /** Meters redraw at most this often (s): DOM writes, not every frame. */
    const DRAW_EVERY = 0.05;
    let drawnAt = -Infinity;

    const send = (detail) => doc.dispatchEvent(new CustomEvent(MUSIC_EVENT, { detail }));
    const say = (text) => {
        note = text;
        showStatus();
    };
    const showStatus = () => {
        const source = input.kind ? `${input.kind === "file" ? "song" : "line in"}: ${input.name}` : "no audio";
        const tempo = midiTempo ?? audioTempo;
        const midiLine = midi ? `MIDI: ${midi.inputs.join(", ") || "no inputs yet"}` : "";
        status.textContent = [source, tempo ? `${tempo} BPM${midiTempo ? " (MIDI clock)" : ""}` : "", midiLine, note].filter(Boolean).join("\n");
        stopButton.disabled = !input.kind;
    };

    $("[data-song]").addEventListener(
        "change",
        (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            audioTempo = null;
            input
                .playFile(file)
                .then(() => say(""))
                .catch((error) => say(`can't play it: ${error.message}`));
            showStatus();
            event.target.value = ""; // the same file can be picked again
        },
        { signal }
    );
    $("[data-line]").addEventListener(
        "click",
        () => {
            audioTempo = null;
            input
                .listen()
                .then(() => say(""))
                .catch((error) => say(`no line in: ${error.message}`));
        },
        { signal }
    );
    stopButton.addEventListener(
        "click",
        () => {
            input.stop();
            audioTempo = null;
            say("");
        },
        { signal }
    );
    $("[data-midi]").addEventListener(
        "click",
        () => {
            if (midi) return;
            connect({ onEvent: onMidi })
                .then((connection) => {
                    if (disposed) return connection.dispose();
                    midi = connection;
                    say("");
                })
                .catch((error) => say(`no MIDI: ${midiHint(error)}`));
        },
        { signal }
    );
    $("[data-key]").addEventListener(
        "change",
        (event) => {
            const value = event.target.value;
            send({ type: "key", midi: value === "" ? 57 : 60 + Number(value) });
        },
        { signal }
    );
    const intensityOut = $("[data-intensity-out]");
    const intensity = $("[data-intensity]");
    const setIntensity = (value) => {
        intensity.value = String(value);
        intensityOut.textContent = String(Math.round(value * 100) / 100);
        onIntensity(value);
    };
    intensity.addEventListener("input", () => setIntensity(Number(intensity.value)), { signal });

    function onMidi(event) {
        if (event.type === "beat") {
            midiBeatAt = performance.now() / 1000;
            send({ type: "beat" });
        } else if (event.type === "tempo") {
            midiTempo = event.bpm;
            send({ type: "tempo", bpm: event.bpm });
            showStatus();
        } else if (event.type === "stop") {
            midiTempo = null;
            showStatus();
        } else if (event.type === "cc" && event.number === 1) {
            setIntensity(Math.round(event.value * 2 * 100) / 100);
        } else if (event.type === "cc" && event.number === 2) {
            onTimeScale(Math.round(event.value * 4 * 4) / 4);
        } else if (event.type === "note") {
            onNote(event.note, event.velocity);
        }
    }

    return {
        element: root,
        input,
        get midi() {
            return midi;
        },
        /**
         * This tick's music for the level, or null when nothing plays.
         * @param {number} time seconds (performance.now() / 1000)
         */
        read(time) {
            const audio = input.read(time);
            midiBeat = midiTempo || midiBeatAt > time - 1 ? Math.exp(-(time - midiBeatAt) / BEAT_FADE) : 0;
            if (audio) {
                if (audio.onset && !midiTempo) send({ type: "beat" });
                if (audio.bpm && audio.bpm !== audioTempo && !midiTempo) {
                    audioTempo = audio.bpm;
                    send({ type: "tempo", bpm: audio.bpm });
                    showStatus();
                }
                if (midiTempo) audio.beat = Math.max(audio.beat, midiBeat);
            }
            clockOnly.beat = midiBeat;
            const frame = audio ?? (midiTempo ? clockOnly : null);
            if (time - drawnAt >= DRAW_EVERY) {
                drawnAt = time;
                for (const band of ["bass", "mid", "high"]) meters[band].style.width = `${Math.round((frame?.[band] ?? 0) * 100)}%`;
                beatDot.style.opacity = String(0.1 + 0.9 * (frame?.beat ?? 0));
            }
            return frame;
        },
        setDebug(on) {
            root.hidden = !on;
        },
        dispose() {
            disposed = true;
            midi?.dispose();
            midi = null;
            input.dispose();
            root.remove();
        },
    };
}

export { createMusicPanel, midiHint, KEYS };
