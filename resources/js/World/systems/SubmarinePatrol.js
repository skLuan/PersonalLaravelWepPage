import { MathUtils } from "three";
import * as YUKA from "yuka";

const SUB_Y = 8;
const TURN_RATE = 4;

/**
 * The submarine drives the level's path in a loop (the squids chase the
 * pointer instead). A Yuka vehicle with one follow-path behavior; its
 * position and heading are copied onto the mesh every tick, so the mesh keeps
 * its own propeller and banking.
 */
class SubmarinePatrol {
    /**
     * @param {import('three').Object3D & { propeller?: import('three').Object3D }} submarine
     * @param {object} [options]
     * @param {number} [options.maxSpeed] world units per second
     * @param {number} [options.pathRadius] distance at which a waypoint counts as reached
     */
    constructor(submarine, { maxSpeed = 2.5, pathRadius = 4 } = {}) {
        this.submarine = submarine;
        this.y = SUB_Y;
        this.placed = false;

        this.path = new YUKA.Path();
        this.path.loop = true;
        this.vehicle = new YUKA.Vehicle();
        this.vehicle.maxSpeed = maxSpeed;
        this.vehicle.maxForce = 4; // wide, smooth turns
        this.follow = new YUKA.FollowPathBehavior(this.path, pathRadius);
        this.follow.active = false;
        this.vehicle.steering.add(this.follow);
    }

    /**
     * Replace the loop in place. The first time, the sub appears on it; on a
     * level change it swims from where it is to the new path.
     * @param {{x: number, y: number, z: number}[]} waypoints
     */
    setWaypoints(waypoints) {
        this.path.clear();
        for (const { x, y, z } of waypoints) this.path.add(new YUKA.Vector3(x, y, z));
        this.follow.active = waypoints.length > 0;
        if (!this.placed && waypoints.length) {
            this.vehicle.position.set(waypoints[0].x, 0, waypoints[0].z);
            this.placed = true;
            this.#sync(0);
        }
    }

    tick(delta) {
        if (!this.follow.active || delta <= 0) return;
        this.vehicle.update(delta);
        this.#sync(delta);
    }

    #sync(delta) {
        const sub = this.submarine;
        const { position, velocity } = this.vehicle;
        sub.position.set(position.x, this.y, position.z);

        const speed = this.vehicle.getSpeed();
        if (delta > 0 && speed > 0.05) {
            const yaw = Math.atan2(velocity.x, velocity.z);
            let diff = Math.atan2(Math.sin(yaw - sub.rotation.y), Math.cos(yaw - sub.rotation.y));
            const t = 1 - Math.exp(-delta * TURN_RATE);
            sub.rotation.y += diff * t;
            // Bank into turns.
            sub.rotation.z = MathUtils.clamp(-diff * 0.5, -0.4, 0.4);
        }
        if (sub.propeller) sub.propeller.rotation.z += delta * (2 + speed * 2);
    }

    dispose() {}
}

export { SubmarinePatrol, SUB_Y };
