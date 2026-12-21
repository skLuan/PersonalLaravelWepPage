import { createLightShafts } from "../components/lightShafts.js";

/**
 * Day and night for the whole world (E2, docs/ecosystem.md → Light and time).
 * Night = the page is in dark mode (auto picks it from the visitor's hour at
 * entry; an explicit light/dark choice wins). Read from <html class="dark">
 * and kept current by the "themechange" event (resources/js/darkMode_button.js).
 *
 * - Day: the scene lights at full strength and soft light shafts under the school.
 * - Night: dim lights, no shafts; levels let their squids glow (`glow`), so
 *   only bioluminescence stands out.
 *
 * A level opts out with `config.dayNight: false` (the portfolio keeps its own
 * look); then the world stays in its day lighting with no shafts or glow.
 * Hidden shafts are still drawn once per level load by World (warm-up), so a
 * day/night switch never creates GPU objects.
 * Changes ease over ~1 s; with reduced motion they apply at once.
 */
const LIGHTING = {
    day: { directional: 8, hemisphere: 1, shafts: 0.14, glow: 0 },
    night: { directional: 2.5, hemisphere: 0.35, shafts: 0, glow: 0.45 },
};

class Daylight {
    /**
     * @param {object} options
     * @param {{ directional: import('three').Light, hemisphere: import('three').Light }} options.lights
     * @param {import('three').Camera} options.camera
     * @param {AbortSignal} options.signal
     * @param {() => void} [options.onChange] called after a change (e.g. render a still frame)
     * @param {Document} [options.doc]
     */
    constructor({ lights, camera, signal, onChange = () => {}, doc = document }) {
        this.lights = lights;
        this.camera = camera;
        this.doc = doc;
        this.onChange = onChange;
        this.enabled = true;
        this.shaftsEnabled = true;
        this.time = 0;
        this.shafts = createLightShafts();
        this.root = this.shafts.group;
        this.read();
        this.current = { ...this.#goal() };
        this.#apply();
        doc.addEventListener("themechange", () => this.refresh(), { signal });
    }

    /** Re-read the theme from the page. */
    read() {
        const html = this.doc.documentElement;
        this.dark = html.classList.contains("dark");
        this.daytime = html.dataset.daytime ?? null;
        this.mode = html.dataset.themeMode ?? null;
    }

    get night() {
        return this.enabled && this.dark;
    }

    /** How much a level's squids should glow right now (0 by day). */
    get glow() {
        return this.current.glow;
    }

    /**
     * A level opted in or out (config.dayNight), with or without the
     * underwater shafts (config.lightShafts). Applies at once.
     */
    setEnabled(enabled, { shafts = true } = {}) {
        this.enabled = enabled;
        this.shaftsEnabled = shafts;
        this.current = { ...this.#goal() };
        this.#apply();
    }

    /** The theme changed: ease toward it (or jump, when nothing animates). */
    refresh({ instant = false } = {}) {
        this.read();
        if (instant) this.current = { ...this.#goal() };
        this.#apply();
        this.onChange();
    }

    /** Jump to the goal (used when the loop isn't running, e.g. reduced motion). */
    settle() {
        this.current = { ...this.#goal() };
        this.#apply();
    }

    tick(delta) {
        this.time += delta;
        const goal = this.#goal();
        const ease = 1 - Math.exp(-delta * 3);
        for (const key of Object.keys(goal)) this.current[key] += (goal[key] - this.current[key]) * ease;
        this.#apply();
    }

    dispose() {
        this.shafts.dispose();
    }

    #goal() {
        if (!this.enabled) return { ...LIGHTING.day, shafts: 0 };
        const goal = this.dark ? LIGHTING.night : LIGHTING.day;
        return this.shaftsEnabled ? goal : { ...goal, shafts: 0 };
    }

    #apply() {
        const { directional, hemisphere } = this.lights;
        directional.intensity = this.current.directional;
        hemisphere.intensity = this.current.hemisphere;
        this.shafts.setAdditive(this.dark);
        this.shafts.setOpacity(this.current.shafts);
        this.root.visible = this.current.shafts > 0.001; // nothing to draw at night / opted out
        this.shafts.update(this.time, this.camera.position.x, this.camera.position.z);
    }
}

export { Daylight, LIGHTING };
