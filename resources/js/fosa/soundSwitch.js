// La Fosa's sound switch (plan E13b): the HUD's `[data-fosa-sound]` buttons,
// the visitor's choice (`sound` in the progress store) and when the sound
// (fosa/sound.js, on Tone.js) may actually play.
//
// Off by default. The engine is only downloaded once the visitor wants it.
// Browsers let a page start audio only from a user gesture, so the
// AudioContext is created inside one: the switch's own click or, on a later
// page, the first tap, click or key press. It plays only while a school swims
// on the page (`fosa:stats`: home, blog, lab, demo), the tab is visible and the choice
// is "on"; otherwise it fades out and the context is suspended. Pages without
// a school never create a context.

import { MUSIC_EVENT, SIM_EVENT, STATS_EVENT } from "./progress.js";

/** Events that let a page start audio (HTML "activation-triggering" input). */
const GESTURES = ["pointerdown", "pointerup", "touchend", "keydown", "click"];
/** The fade-out takes ~0.2 s; suspend the context (no CPU) after this. */
const SUSPEND_AFTER_MS = 900;

const quietly = (promise) => promise?.catch?.(() => {});

/**
 * Tone.js and the engine, downloaded together the first time sound is wanted.
 * Not `import("tone")`: its index makes an AudioContext of its own on import
 * (outside any gesture, and one more to run). The classes and the context
 * registry alone make none; the engine hands Tone the page's context.
 */
async function loadToneEngine() {
    globalThis.TONE_SILENCE_LOGGING = true; // no version banner in the console
    const [classes, global, engine] = await Promise.all([
        import("tone/build/esm/classes.js"),
        import("tone/build/esm/core/Global.js"),
        import("./sound.js"),
    ]);
    const Tone = {
        ...classes,
        setContext: global.setContext,
        getTransport: () => global.getContext().transport,
        getDestination: () => global.getContext().destination,
        now: () => global.getContext().now(),
    };
    return { createAbyssSound: (context, options) => engine.createAbyssSound(context, { ...options, Tone }) };
}

/**
 * @param {object} options
 * @param {ReturnType<import('./progress.js').createProgress>} options.progress
 * @param {Document} [options.doc]
 * @param {typeof AudioContext | undefined} [options.AudioContextClass]
 * @param {() => Promise<{ createAbyssSound: (context: AudioContext, options: object) => object }>} [options.loadEngine]
 *   the engine, ready for a context (default: Tone.js + fosa/sound.js, one lazy chunk each)
 * @param {{ setTimeout: typeof setTimeout, clearTimeout: typeof clearTimeout }} [options.timers]
 */
export function initSound({
    progress,
    doc = document,
    AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext,
    loadEngine = loadToneEngine,
    timers = globalThis,
} = {}) {
    const rows = [...doc.querySelectorAll("[data-fosa-sound-row]")];
    const buttons = [...doc.querySelectorAll("[data-fosa-sound]")];
    if (!progress || !buttons.length) return null;
    rows.forEach((row) => (row.hidden = !AudioContextClass));
    if (!AudioContextClass) return null;

    const controller = new AbortController();
    const { signal } = controller;
    const win = doc.defaultView ?? globalThis;
    const html = doc.documentElement;

    let wanted = progress.state.sound;
    /** A school swims on this page (its stats arrive). */
    let world = false;
    let context = null;
    let engine = null;
    let loading = null;
    let suspendTimer = null;
    let gestures = null;

    const audible = () => Boolean(wanted && world && engine && doc.visibilityState !== "hidden");

    const render = () => {
        for (const button of buttons) {
            button.setAttribute("aria-pressed", String(wanted));
            const state = button.querySelector("[data-fosa-sound-state]");
            if (state) state.textContent = (wanted ? state.dataset.on : state.dataset.off) ?? "";
        }
    };

    /** Play or fall silent to match the choice, the page and the tab. */
    const apply = () => {
        if (!engine) return;
        if (audible()) {
            timers.clearTimeout(suspendTimer);
            suspendTimer = null;
            if (context.state !== "running") quietly(context.resume?.());
            if (!engine.playing) engine.start();
        } else if (engine.playing) {
            engine.stop();
            timers.clearTimeout(suspendTimer);
            suspendTimer = timers.setTimeout(() => {
                suspendTimer = null;
                if (!audible()) quietly(context.suspend?.());
            }, SUSPEND_AFTER_MS);
        }
    };

    /** Inside a user gesture: create or wake the AudioContext, then load the engine. */
    const unlock = () => {
        if (!wanted || !world) return;
        if (!context) {
            try {
                context = new AudioContextClass();
            } catch (error) {
                console.warn("[fosa] no audio", error);
                disarm();
                return;
            }
            context.addEventListener?.("statechange", () => {
                if (context.state === "running") disarm();
            }, { signal });
        }
        if (context.state !== "running") quietly(context.resume?.());
        if (context.state === "running") disarm();
        if (engine) {
            apply();
            return;
        }
        loading ??= loadEngine()
            .then(({ createAbyssSound }) => {
                if (signal.aborted) return;
                engine = createAbyssSound(context, { dark: html.classList.contains("dark") });
                apply();
            })
            .catch((error) => console.warn("[fosa] sound", error));
    };

    /** Wait for the next gesture (a later page: the choice is "on", but audio needs one). */
    const arm = () => {
        if (gestures || !wanted || !world || context?.state === "running") return;
        gestures = new AbortController();
        const options = { capture: true, passive: true, signal: AbortSignal.any?.([signal, gestures.signal]) ?? gestures.signal };
        for (const type of GESTURES) win.addEventListener(type, unlock, options);
    };

    const disarm = () => {
        gestures?.abort();
        gestures = null;
    };

    for (const button of buttons) {
        button.addEventListener("click", () => {
            progress.setSound(!wanted); // the change event below updates `wanted`
            unlock(); // still inside the click: audio may start now
        }, { signal });
    }

    progress.onChange((state) => {
        if (state.sound === wanted) return;
        wanted = state.sound;
        render();
        if (wanted) arm();
        else disarm();
        apply();
    }, { signal });

    doc.addEventListener(STATS_EVENT, (event) => {
        world = Boolean(event.detail);
        engine?.stats(event.detail);
        if (world && wanted && context?.state !== "running") arm();
        apply();
    }, { signal });

    doc.addEventListener(SIM_EVENT, (event) => {
        if (audible()) engine.sim(event.detail?.type);
    }, { signal });

    // The lab's music mode: play in the song's tempo, key and beat.
    doc.addEventListener(MUSIC_EVENT, (event) => {
        const detail = event.detail ?? {};
        if (detail.type === "tempo") engine?.setTempo?.(detail.bpm);
        else if (detail.type === "key") engine?.setKey?.(detail.midi);
        else if (detail.type === "beat" && audible()) engine.beat?.();
    }, { signal });

    doc.addEventListener("themechange", () => engine?.setDark(html.classList.contains("dark")), { signal });
    doc.addEventListener("visibilitychange", apply, { signal });

    render();

    return {
        get engine() {
            return engine;
        },
        get context() {
            return context;
        },
        /** Resolves once the engine has loaded (tests). */
        get loading() {
            return loading;
        },
        stop() {
            controller.abort();
            disarm();
            timers.clearTimeout(suspendTimer);
            engine?.dispose();
            quietly(context?.close?.());
        },
    };
}
