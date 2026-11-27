import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineLoop } from "three";

/**
 * The line that shows a level's path. Waypoints are plain {x, y, z} objects;
 * every vehicle copies them into its own Yuka path (VehicleStateController).
 *
 * setWaypoints() writes into the existing GPU buffer when the number of points
 * is unchanged. The old version made a new BufferAttribute on every resize
 * event, leaking one WebGL buffer per event.
 */
class PathCreator {
    /**
     * @param {string|number} color line color
     * @param {{x: number, y: number, z: number}[]} waypoints
     */
    constructor(color, waypoints) {
        this.waypoints = [];
        this.geometry = new BufferGeometry();
        this.material = new LineBasicMaterial({ color });
        this.lines = new LineLoop(this.geometry, this.material);
        this.lines.name = "path";
        this.setWaypoints(waypoints);
    }

    setWaypoints(waypoints) {
        this.waypoints = waypoints.map(({ x, y, z }) => ({ x, y, z }));
        const values = this.waypoints.flatMap(({ x, y, z }) => [x, y, z]);

        const current = this.geometry.getAttribute("position");
        if (current && current.array.length === values.length) {
            current.array.set(values);
            current.needsUpdate = true;
        } else {
            // Different size: free the old GPU buffer before replacing it.
            if (current) this.geometry.dispose();
            this.geometry.setAttribute("position", new Float32BufferAttribute(values, 3));
        }
        this.geometry.computeBoundingSphere();
    }

    dispose() {
        this.geometry.dispose();
        this.material.dispose();
    }
}

export { PathCreator };
