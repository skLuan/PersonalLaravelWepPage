import { HomeLevel } from "./HomeLevel.js";

/** Seconds without input before the light swims on its own (at load: sooner). */
const IDLE_AFTER = 6;
const FIRST_IDLE = 2;
/** The autopilot's loop: a slow figure of eight, as shares of the view. */
const AUTOPILOT = { period: 46, width: 0.32, height: 0.24 };

/**
 * The demo (`/{locale}/demo`): home's sea on its own, one screen, no page
 * around it and no debug. For showing the ecosystem (a screen, a projector):
 * the school, the plants and lures, the sub, the end of a cycle and the hatch.
 *
 * Nothing is saved (the visitor's school stays as it was). Without input for
 * a few seconds the comb jelly swims a slow figure of eight by itself; any
 * pointer or touch takes it back.
 */
class DemoLevel extends HomeLevel {
    static id = "demo";

    static config = {
        ...HomeLevel.config,
        showPath: false,
        // The sub patrols the middle of the screen.
        waypoints: [
            { x: -34, y: 0, z: -24 },
            { x: 34, y: 0, z: -26 },
            { x: 30, y: 0, z: 22 },
            { x: -30, y: 0, z: 20 },
        ],
        narrowWaypoints: [
            { x: -12, y: 0, z: -30 },
            { x: 12, y: 0, z: -30 },
            { x: 12, y: 0, z: 24 },
            { x: -12, y: 0, z: 24 },
        ],
        spawn: { x: [-20, 20], z: [-20, 10] },
        pointerPark: { x: 0.5, y: 0.5 },
        /** One screen: everything within the view (fx = share of the half width). */
        ecosystem: {
            ...HomeLevel.config.ecosystem,
            seed: 7,
            plants: [
                { fx: 0.5, z: -18 },
                { fx: -0.45, z: 10 },
                { fx: 0.15, z: 28 },
                { fx: -0.2, z: -30 },
            ],
            predators: [
                { fx: -0.82, z: -26 },
                { fx: 0.82, z: 22 },
            ],
            persist: false,
            publish: true, // La Fosa's sound, if the visitor turned it on elsewhere and the page gets a gesture
        },
    };

    async load() {
        await super.load();
        this.idle = IDLE_AFTER - FIRST_IDLE;
        this.autopilotTime = 0;
        if (typeof document === "undefined") return;
        // Its own signal, not the world's: these go with the level, not with the page.
        const events = new AbortController();
        this.disposables.push({ dispose: () => events.abort() });
        const wake = () => (this.idle = 0);
        const options = { passive: true, signal: events.signal };
        for (const type of ["pointermove", "pointerdown", "touchstart", "keydown"]) document.addEventListener(type, wake, options);
    }

    tick(delta) {
        super.tick(delta);
        this.idle += delta;
        if (this.idle >= IDLE_AFTER) this.#autopilot(delta);
    }

    /** The comb jelly's own swim while nobody steers. */
    #autopilot(delta) {
        const pointer = this.world.pointer;
        if (!pointer?.getRect || pointer.held) return;
        this.autopilotTime += delta;
        const { left, top, width, height } = pointer.getRect();
        if (!width || !height) return;
        const angle = (this.autopilotTime / AUTOPILOT.period) * Math.PI * 2;
        const x = left + width * (0.5 + AUTOPILOT.width * Math.sin(angle));
        const y = top + height * (0.5 + AUTOPILOT.height * Math.sin(angle * 2));
        pointer.setScreenTarget(x, y);
        this.idle = IDLE_AFTER; // setScreenTarget is not input
    }
}

export { DemoLevel };
