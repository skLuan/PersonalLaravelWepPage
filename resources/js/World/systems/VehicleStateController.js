import * as YUKA from "yuka";

/** Radians ahead on the circle that a circling squid aims at (bigger = looser spiral in). */
const LOOKAHEAD = 0.9;
/** Beyond this many radii from the pointer a squid is "chasing" and swims faster. */
const CHASE_DISTANCE = 2;

/**
 * Steering for one vehicle. All behaviors are created once and switched on or
 * off by state, so behaviors never pile up however often the state changes.
 *
 * States:
 * - "orbit": chase the pointer and, once there, circle around it (the
 *   school), with wander, separation and cohesion.
 * - "wander": only wander (the school scatters).
 *
 * Food (setFood) overrides either state: the squid seeks the pellet, faster,
 * keeping separation so the school doesn't pile up on it.
 */
class VehicleStateController {
    static STATES = ["orbit", "wander"];

    /**
     * @param {YUKA.Vehicle} vehicle
     * @param {object} [options]
     * @param {number} [options.orbitRadius] distance kept from the pointer while circling
     * @param {1|-1} [options.orbitDirection] 1 = clockwise on screen, -1 = counter-clockwise
     * @param {number} [options.chaseBoost] speed multiplier while far from the pointer
     */
    constructor(vehicle, { orbitRadius = 10, orbitDirection = 1, chaseBoost = 1.7 } = {}) {
        this.vehicle = vehicle;
        this.state = null;
        this.orbitRadius = orbitRadius;
        this.orbitDirection = orbitDirection;
        this.chaseBoost = chaseBoost;
        this.baseSpeed = vehicle.maxSpeed;
        this.feeding = false;
        this.speedBoost = 1;

        // Mutated in place every frame (never reallocated).
        this.seekTarget = new YUKA.Vector3();

        const wander = new YUKA.WanderBehavior();
        wander.weight = 1.2;
        const separation = new YUKA.SeparationBehavior();
        separation.weight = 5;
        const cohesion = new YUKA.CohesionBehavior();
        cohesion.weight = 0.2;
        const seek = new YUKA.SeekBehavior(this.seekTarget);

        this.behaviors = { wander, separation, cohesion, seek };
        for (const behavior of Object.values(this.behaviors)) {
            vehicle.steering.add(behavior);
        }

        this.setState("orbit");
    }

    setState(name) {
        if (!VehicleStateController.STATES.includes(name)) {
            throw new Error(`Unknown vehicle state "${name}"`);
        }
        if (name === this.state) return;
        this.state = name;
        this.#apply();
    }

    /**
     * Go for a pellet (its x/z, on this vehicle's plane), or `null` to go back
     * to the current state. Call once per frame before `aim()`.
     * @param {{x: number, z: number} | null} target
     * @param {{ speedBoost?: number }} [options] maxSpeed multiplier while feeding
     */
    setFood(target, { speedBoost = 1 } = {}) {
        if (target) this.seekTarget.set(target.x, this.vehicle.position.y, target.z);
        const feeding = Boolean(target);
        if (feeding === this.feeding && speedBoost === this.speedBoost) return;
        this.feeding = feeding;
        this.speedBoost = speedBoost;
        if (feeding) this.vehicle.maxSpeed = this.baseSpeed * speedBoost;
        this.#apply();
    }

    #apply() {
        const { seek, separation, cohesion, wander } = this.behaviors;
        const orbit = this.state === "orbit";
        seek.active = orbit || this.feeding;
        separation.active = orbit || this.feeding;
        cohesion.active = orbit && !this.feeding;
        wander.active = true;
    }

    /**
     * Point the seek at the circle around `point`, a bit ahead of where this
     * vehicle is on it: far away that is the near side of the circle (the
     * squid heads in), up close it keeps sliding along it (the squid circles).
     * Call once per frame before the entity manager updates.
     *
     * @param {{x: number, z: number}} point pointer position in the world
     * @param {number} delta seconds
     */
    aim(point, delta = 0) {
        const { vehicle, orbitRadius } = this;
        if (this.feeding) return; // setFood() owns the target and the speed
        const dx = vehicle.position.x - point.x;
        const dz = vehicle.position.z - point.z;
        const angle = Math.atan2(dz, dx) + this.orbitDirection * LOOKAHEAD;
        this.seekTarget.set(point.x + Math.cos(angle) * orbitRadius, 0, point.z + Math.sin(angle) * orbitRadius);

        const far = Math.hypot(dx, dz) > orbitRadius * CHASE_DISTANCE;
        const goal = this.baseSpeed * (far && this.state === "orbit" ? this.chaseBoost : 1);
        vehicle.maxSpeed += (goal - vehicle.maxSpeed) * (1 - Math.exp(-delta * 2));
    }
}

export { VehicleStateController };
