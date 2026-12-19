import { createAbyssStar } from "../components/abyssStar.js";
import { createNestEggs } from "../components/nestEggs.js";

/**
 * The end of a cycle on the page (E6, docs/ecosystem.md → End of a cycle):
 * not a "game over" screen. Driven by the sim's hatch timer
 * (Ecosystem.hatchProgress, 0 → 1 over `population.hatchDelay` seconds):
 *
 *   last squid gone → the jelly's light dims → the star below shows for the
 *   first time → the camera sinks toward the nest → eggs swell, beat and rock
 *   → they hatch (the sim revives the school at the nest) → the camera rises,
 *   the star fades, the light comes back, and the hatchlings swim up to it.
 *
 * Outside a cycle end the star only glimmers when the view nears the bottom
 * of the page ("there is a star nearby").
 *
 * Owned by EcosystemDriver; everything it makes hangs from the level's root.
 */
const SEQUENCE = {
    /** Camera height at the bottom of the dive, as a share of the level's height. */
    dive: 0.58,
    /** Seconds the rise takes after the hatch. */
    rise: 2.8,
    /** How much the jelly dims (0..1). */
    dim: 0.7,
    /** Star reveal for the glimpse at the bottom of a page. */
    glimpse: 0.16,
};

const smooth = (edge0, edge1, x) => {
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
};

class Hatchery {
    /**
     * @param {object} options
     * @param {import('../levels/Level.js').Level} options.level
     * @param {() => number} options.pageEndZ where the page ends (for the glimpse)
     */
    constructor({ level, pageEndZ }) {
        this.level = level;
        this.world = level.world;
        this.pageEndZ = pageEndZ;
        this.baseHeight = level.config.camera?.height ?? 120;
        this.star = createAbyssStar();
        this.eggs = createNestEggs();
        level.root.add(this.star.mesh, this.eggs.mesh);
        /** "idle" (a cycle runs) | "ending" (waiting for the hatch) | "rising" (after it) */
        this.phase = "idle";
        this.riseTime = 0;
        this.nest = { x: 0, z: 0 };
        this.dive = 0;
    }

    /** Hidden objects the World draws once on load, so their GPU programs exist from the start. */
    get warmUp() {
        return [this.star.mesh, this.eggs.mesh];
    }

    get active() {
        return this.phase !== "idle";
    }

    /**
     * @param {number} delta seconds
     * @param {import('../ecosystem/Ecosystem.js').Ecosystem} eco
     * @param {{ type: string }[]} events this frame's sim events
     */
    update(delta, eco, events) {
        for (const event of events) {
            if (event.type === "cycleEnd") this.#begin(eco);
            else if (event.type === "hatch") this.#hatched();
        }

        const dark = Boolean(this.world.daylight?.dark);
        this.star.setDark(dark);
        this.eggs.setDark(dark);
        this.star.tick(delta);
        this.eggs.tick(delta);

        if (this.phase === "ending") this.#ending(eco.hatchProgress ?? 1);
        else if (this.phase === "rising") this.#rising(delta);
        else this.#glimpse();
    }

    /** Back to a running cycle at once (a restart, or the level unloading). */
    reset() {
        this.phase = "idle";
        this.dive = 0;
        this.eggs.set({ show: 0, hatch: 0, burst: 0 });
        this.star.setReveal(0);
        this.#applyDive(0);
        this.world.avatar?.setDim?.(0);
    }

    dispose() {
        this.reset();
        this.star.dispose();
        this.eggs.dispose();
    }

    /** The last squid is gone: the eggs will hatch under the middle of the view. */
    #begin(eco) {
        const camera = this.world.camera;
        this.nest = { x: camera.position.x, z: camera.position.z };
        eco.setNest(this.nest.x, this.nest.z);
        this.star.moveTo(this.nest.x, this.nest.z);
        this.eggs.moveTo(this.nest.x, this.nest.z);
        this.phase = "ending";
    }

    #hatched() {
        this.phase = "rising";
        this.riseTime = 0;
    }

    #ending(h) {
        this.world.avatar?.setDim?.(SEQUENCE.dim * smooth(0, 0.15, h));
        this.star.setReveal(Math.max(this.star.reveal * 0.98, smooth(0.04, 0.45, h)));
        this.dive = smooth(0.18, 0.66, h);
        this.#applyDive(this.dive);
        this.eggs.set({ show: smooth(0.32, 0.55, h), hatch: smooth(0.55, 1, h), burst: 0 });
    }

    #rising(delta) {
        this.riseTime += delta;
        const t = Math.min(1, this.riseTime / SEQUENCE.rise);
        this.eggs.set({ show: 1, hatch: 1, burst: smooth(0, 0.18, t) });
        this.star.setReveal(1 - smooth(0.1, 1, t));
        this.dive = 1 - smooth(0.05, 0.9, t);
        this.#applyDive(this.dive);
        this.world.avatar?.setDim?.(SEQUENCE.dim * (1 - smooth(0.2, 0.75, t)));
        if (t >= 1) this.reset();
    }

    /** Near the bottom of the page, the star glimmers below. */
    #glimpse() {
        const camera = this.world.camera;
        const end = this.pageEndZ();
        const reach = this.baseHeight * 0.5;
        const near = smooth(reach * 2.2, reach * 0.5, Math.abs(end - camera.position.z));
        this.star.moveTo(camera.position.x, end);
        this.star.setReveal(SEQUENCE.glimpse * near);
    }

    #applyDive(dive) {
        this.world.camera.position.y = this.baseHeight * (1 - (1 - SEQUENCE.dive) * dive);
    }
}

export { Hatchery, SEQUENCE };
