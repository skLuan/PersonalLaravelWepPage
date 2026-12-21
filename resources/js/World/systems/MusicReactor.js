/**
 * The lab's music mode on the 3D side: one music frame per tick
 * (resources/js/music/beat.js: bass, mid, high, energy, beat) moves the
 * level's visuals. Call `apply()` after the level's own update, so these
 * effects sit on top of the sim (they never change its rules or food).
 *
 *   beat    the squids flash, the comb jelly puffs plankton
 *   bass    the school swims faster
 *   energy  the tentacles beat faster
 *   high    a steady shimmer on the squids and more plankton
 *
 * `intensity` (0..2, a MIDI knob in the lab) scales all of it. MIDI notes
 * drop food near the jelly (`feed`). `clear()` puts every squid back as it was.
 */
class MusicReactor {
    /** @param {import('../levels/Level.js').Level} level */
    constructor(level) {
        this.level = level;
        this.intensity = 1;
        /** @type {{ bass: number, mid: number, high: number, energy: number, beat: number } | null} */
        this.frame = null;
        /** Each squid's own base speed, while the music changes it. */
        this.baseSpeeds = new Map();
        /** The glow written last tick: if nothing else rewrote it, it isn't the squid's own. */
        this.written = new Map();
    }

    /** This tick's music (null: silence; the squids go back to their speed). */
    setFrame(frame) {
        const was = this.frame;
        this.frame = frame;
        if (!frame && was) this.clear();
    }

    /** @param {number} delta seconds */
    apply(delta) {
        const frame = this.frame;
        if (!frame) return;
        const k = this.intensity;
        const { level } = this;
        for (const vehicle of level.vehicles) {
            const controller = vehicle.stateController;
            if (controller) {
                if (!this.baseSpeeds.has(vehicle)) this.baseSpeeds.set(vehicle, controller.baseSpeed);
                controller.baseSpeed = this.baseSpeeds.get(vehicle) * (1 + 0.9 * k * frame.bass);
                if (controller.feeding) vehicle.maxSpeed = controller.baseSpeed * controller.speedBoost;
            }
            const own = vehicle.glow === this.written.get(vehicle) ? 0 : vehicle.glow ?? 0;
            vehicle.glow = Math.min(1.5, Math.max(own, k * (0.9 * frame.beat + 0.25 * frame.high)));
            this.written.set(vehicle, vehicle.glow);
        }
        if (level.swim) level.swim.uTime.value += delta * 1.5 * k * frame.energy;

        const avatar = level.world.avatar;
        if (avatar?.plankton) {
            const base = (avatar.planktonRate ?? 0) * (1 - (avatar.dim ?? 0));
            avatar.plankton.setRate(base * (1 + k * (2 * frame.high + 4 * frame.beat)));
        }
    }

    /**
     * A note: one pellet near the jelly, left to right with the pitch.
     * @param {number} note MIDI note (0..127)
     */
    feed(note) {
        const food = this.level.world.food;
        const focus = this.level.focus;
        if (!food?.drop || !focus) return null;
        const pellet = food.drop();
        const across = ((note % 24) / 23 - 0.5) * 40; // two octaves span 40 units
        pellet.position.x = focus.x + across;
        pellet.position.z = focus.z - 6;
        return pellet;
    }

    /** Every squid back to its own speed and glow. */
    clear() {
        for (const [vehicle, speed] of this.baseSpeeds) {
            const controller = vehicle.stateController;
            if (!controller) continue;
            controller.baseSpeed = speed;
            if (controller.feeding) vehicle.maxSpeed = speed * controller.speedBoost;
        }
        this.baseSpeeds.clear();
        for (const [vehicle, glow] of this.written) if (vehicle.glow === glow) vehicle.glow = 0;
        this.written.clear();
        const avatar = this.level.world.avatar;
        avatar?.plankton?.setRate((avatar.planktonRate ?? 0) * (1 - (avatar.dim ?? 0)));
    }

    dispose() {
        this.clear();
        this.frame = null;
    }
}

export { MusicReactor };
