import { Group, Vector3 } from "three";
import { createCombJelly } from "../components/combJelly.js";
import { createPlanktonEmitter } from "../components/planktonEmitter.js";

/**
 * The visitor in the world (E3, docs/ecosystem.md → Actors): a comb jelly
 * that swims after the pointer / last touch and always gives off plankton.
 * Levels read `position` (where the school gathers and, in the lab, where the
 * simulation's avatar source is) instead of the raw pointer.
 *
 * World-owned. A level without it (`config.avatar: false`, the portfolio)
 * hides it; World still draws it once on every level load (warm-up), so its
 * GPU objects exist from the start and switching levels never creates any
 * (the memory tests count them).
 */
const FOLLOW = {
    /** 1/s: how fast it closes the gap to the pointer (critically damped spring). */
    stiffness: 3.2,
    /** World units/s it never exceeds. */
    maxSpeed: 40,
    /** Radians/s it turns toward its heading. */
    turn: 3,
    /** Radians/s of the slow roll around its long axis. */
    roll: 0.5,
    /** Height over the squids' plane. */
    y: 1.5,
};

/** Plankton births per second with a full avatar source. */
const PLANKTON_RATE = 32;

class Avatar {
    /**
     * @param {object} options
     * @param {{ target: Vector3 }} options.pointer
     * @param {{ dark: boolean }} [options.daylight]
     */
    constructor({ pointer, daylight = null }) {
        this.pointer = pointer;
        this.daylight = daylight;
        this.enabled = true;
        this.opacity = 1;
        /** 0..1: how much its light is dimmed (the end of a cycle, systems/Hatchery.js). */
        this.dim = 0;
        this.planktonRate = PLANKTON_RATE;
        this.time = 0;
        this.position = new Vector3(pointer.target.x, 0, pointer.target.z);
        this.velocity = new Vector3();
        this.heading = 0;

        this.jelly = createCombJelly({ scale: 1.5 });
        this.plankton = createPlanktonEmitter({ rate: PLANKTON_RATE });
        this.root = new Group();
        this.root.name = "avatar";
        this.root.add(this.jelly.group, this.plankton.points);
        this.#place();
        this.#syncTheme();
    }

    /** A level with or without the avatar. Applies at once. */
    setEnabled(enabled) {
        this.enabled = enabled;
        this.root.visible = enabled;
        this.opacity = enabled ? 1 : 0;
        this.setDim(0);
        if (!enabled) this.plankton.clear();
    }

    /** Dim the light (0 = full, 1 = out): when the last squid of a cycle is gone. */
    setDim(dim) {
        this.dim = Math.min(1, Math.max(0, dim));
        const shown = this.opacity * (1 - this.dim);
        this.jelly.setOpacity(shown);
        this.plankton.setOpacity(shown);
        this.plankton.setRate(this.planktonRate * (1 - this.dim));
    }

    /**
     * How full the simulation's avatar source is (0..1, from EcosystemDriver):
     * the jelly gives off fewer particles when the school has eaten its
     * plankton. Never below a quarter: the light never goes dark.
     */
    setPlanktonLevel(level) {
        const full = Math.min(1, Math.max(0, level));
        this.planktonRate = PLANKTON_RATE * (0.25 + 0.75 * full);
        this.plankton.setRate(this.planktonRate * (1 - this.dim));
    }

    /** Jump to the pointer (level loaded, or the loop is idle). */
    snap() {
        this.position.set(this.pointer.target.x, 0, this.pointer.target.z);
        this.velocity.set(0, 0, 0);
        this.#place();
    }

    tick(delta) {
        this.time += delta;
        const target = this.pointer.target;
        // Critically damped spring toward the pointer: smooth start and stop.
        const k = FOLLOW.stiffness;
        const ax = k * k * (target.x - this.position.x) - 2 * k * this.velocity.x;
        const az = k * k * (target.z - this.position.z) - 2 * k * this.velocity.z;
        this.velocity.x += ax * delta;
        this.velocity.z += az * delta;
        const speed = Math.hypot(this.velocity.x, this.velocity.z);
        if (speed > FOLLOW.maxSpeed) this.velocity.multiplyScalar(FOLLOW.maxSpeed / speed);
        this.position.x += this.velocity.x * delta;
        this.position.z += this.velocity.z * delta;

        // Face where it swims (mouth first), only when it really moves.
        if (speed > 0.5) {
            const goal = Math.atan2(this.velocity.x, this.velocity.z);
            let turn = goal - this.heading;
            turn = Math.atan2(Math.sin(turn), Math.cos(turn));
            this.heading += turn * Math.min(1, FOLLOW.turn * delta);
        }

        this.#syncTheme();
        this.jelly.setTime(this.time);
        this.jelly.spin.rotation.z += FOLLOW.roll * delta * (1 + Math.min(speed, 20) / 10);
        this.#place();
        this.plankton.update(delta, this.jelly.group.position, this.enabled);
    }

    dispose() {
        this.jelly.dispose();
        this.plankton.dispose();
    }

    #place() {
        const group = this.jelly.group;
        group.position.set(this.position.x, FOLLOW.y, this.position.z);
        group.rotation.y = this.heading;
    }

    #syncTheme() {
        const dark = Boolean(this.daylight?.dark);
        this.jelly.setDark(dark);
        this.plankton.setDark(dark);
    }
}

export { Avatar, FOLLOW };
