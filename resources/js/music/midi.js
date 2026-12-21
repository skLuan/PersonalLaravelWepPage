// Web MIDI for the lab's music mode: a DJ deck, a drum machine or a DAW
// sends its clock (tempo and beat), knobs (control changes) and notes.
// Chrome, Edge and Firefox (with a permission prompt); Safari has no Web MIDI.

const CLOCK = 0xf8;
const START = 0xfa;
const CONTINUE = 0xfb;
const STOP = 0xfc;
/** MIDI clock: 24 ticks per quarter note. */
const PPQ = 24;

/**
 * Reads raw MIDI messages into events: `{ type: "beat" }` every quarter note
 * of the clock, `{ type: "tempo", bpm }` when the clock's tempo changes by a
 * whole BPM, `{ type: "cc", number, value }` (value 0..1),
 * `{ type: "note", note, velocity }` (velocity 0..1), `{ type: "start" | "stop" }`.
 */
export function createMidiReader() {
    let ticks = 0;
    let lastTick = null;
    let bpm = null;
    const gaps = [];
    const state = { running: false, bpm: null, cc: new Map() };

    return {
        state,
        /**
         * @param {Uint8Array | number[]} data one MIDI message
         * @param {number} time milliseconds (MIDIMessageEvent.timeStamp)
         * @returns {object[]} events
         */
        read(data, time) {
            const [status, a = 0, b = 0] = data;
            const events = [];
            if (status === CLOCK) {
                if (lastTick !== null) {
                    gaps.push(time - lastTick);
                    if (gaps.length > PPQ * 2) gaps.shift();
                }
                lastTick = time;
                if (gaps.length >= PPQ) {
                    const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
                    const next = Math.round(60000 / (mean * PPQ));
                    if (Number.isFinite(next) && next !== bpm) {
                        bpm = next;
                        state.bpm = bpm;
                        events.push({ type: "tempo", bpm });
                    }
                }
                if (ticks % PPQ === 0) events.push({ type: "beat" });
                ticks++;
                state.running = true;
            } else if (status === START || status === CONTINUE) {
                if (status === START) ticks = 0;
                state.running = true;
                events.push({ type: "start" });
            } else if (status === STOP) {
                state.running = false;
                lastTick = null;
                gaps.length = 0;
                events.push({ type: "stop" });
            } else if ((status & 0xf0) === 0x90 && b > 0) {
                events.push({ type: "note", note: a, velocity: b / 127 });
            } else if ((status & 0xf0) === 0xb0) {
                state.cc.set(a, b / 127);
                events.push({ type: "cc", number: a, value: b / 127 });
            }
            return events;
        },
    };
}

/**
 * Connect to every MIDI input (and inputs plugged in later).
 * @param {object} options
 * @param {(event: object) => void} options.onEvent
 * @param {Navigator} [options.nav]
 * @returns {Promise<{ inputs: string[], dispose: () => void }>} rejects without Web MIDI or permission
 */
export async function connectMidi({ onEvent, nav = globalThis.navigator }) {
    if (!nav?.requestMIDIAccess) throw new Error("This browser has no Web MIDI");
    const access = await nav.requestMIDIAccess({ sysex: false });
    const reader = createMidiReader();
    const listen = (input) => {
        input.onmidimessage = (message) => {
            for (const event of reader.read(message.data, message.timeStamp)) onEvent(event);
        };
    };
    const inputs = () => [...access.inputs.values()];
    inputs().forEach(listen);
    access.onstatechange = (event) => {
        if (event.port?.type === "input" && event.port.state === "connected") listen(event.port);
    };
    return {
        reader,
        get inputs() {
            return inputs().map((input) => input.name ?? "MIDI input");
        },
        dispose() {
            access.onstatechange = null;
            for (const input of inputs()) input.onmidimessage = null;
        },
    };
}
