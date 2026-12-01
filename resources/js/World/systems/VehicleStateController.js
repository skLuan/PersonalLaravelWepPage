import * as YUKA from "yuka";

/**
 * Steering for one vehicle. All behaviors are created once and switched on or
 * off by state, so behaviors never pile up however often the state changes.
 *
 * States:
 * - "follow": follow this vehicle's own copy of the level path, with wander,
 *   separation and cohesion (the school).
 * - "wander": only wander (the school scatters).
 */
class VehicleStateController {
    static STATES = ["follow", "wander"];

    /**
     * @param {YUKA.Vehicle} vehicle
     */
    constructor(vehicle, { pathRadius = 3 } = {}) {
        this.vehicle = vehicle;
        this.state = null;

        // Yuka paths keep their own "current waypoint" index, so every vehicle
        // needs its own Path instance even when the waypoints are shared.
        this.path = new YUKA.Path();
        this.path.loop = true;

        const wander = new YUKA.WanderBehavior();
        wander.weight = 1.2;
        const separation = new YUKA.SeparationBehavior();
        separation.weight = 5;
        const cohesion = new YUKA.CohesionBehavior();
        cohesion.weight = 0.2;
        const followPath = new YUKA.FollowPathBehavior(this.path, pathRadius);

        this.behaviors = { wander, separation, cohesion, followPath };
        for (const behavior of Object.values(this.behaviors)) {
            vehicle.steering.add(behavior);
        }

        this.setState("follow");
    }

    setState(name) {
        if (!VehicleStateController.STATES.includes(name)) {
            throw new Error(`Unknown vehicle state "${name}"`);
        }
        if (name === this.state) return;

        const follow = name === "follow";
        this.behaviors.followPath.active = follow;
        this.behaviors.separation.active = follow;
        this.behaviors.cohesion.active = follow;
        this.behaviors.wander.active = true;
        this.state = name;
    }

    /**
     * Replace the waypoints in place (no new Path or behavior objects).
     * @param {{x: number, y: number, z: number}[]} waypoints
     */
    setWaypoints(waypoints) {
        this.path.clear();
        for (const { x, y, z } of waypoints) {
            this.path.add(new YUKA.Vector3(x, y, z));
        }
    }
}

export { VehicleStateController };
