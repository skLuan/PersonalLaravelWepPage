import { Group, IcosahedronGeometry, Mesh, MeshStandardMaterial } from "three";

/**
 * Tuning. Override any of it with the World's `food` option, e.g.
 * `new World(container, { food: { interval: 5 } })`.
 */
const FOOD_CONFIG = {
    /** Seconds between drops. 0 (or less) stops dropping. */
    interval: 3,
    /** World units per second the pellet sinks, from under the sub to `floorY`. */
    sinkSpeed: 3,
    /** Height the pellets come to rest at: the plane the squids swim in. */
    floorY: 0,
    /** Seconds an uneaten pellet lasts before it dissolves. */
    lifetime: 30,
    /** Most pellets in the water at once; the oldest dissolves to make room. */
    max: 6,
    /** Seconds a pellet takes to shrink away (eaten or expired). */
    fade: 0.25,
    radius: 0.45,
    color: "#ffd27a",
};

/**
 * The submarine's food: every `interval` seconds a pellet drops from the sub
 * and sinks to the squids' plane. Levels read `available` to steer their
 * squids and call `eat(pellet)` when one gets there first.
 *
 * Pellets share one geometry and material and hang from `root`.
 */
class FoodDropper {
    /**
     * @param {object} options
     * @param {import('three').Object3D} options.source where pellets drop from (the submarine)
     * @param {Partial<typeof FOOD_CONFIG>} [options.config]
     */
    constructor({ source, config = {} }) {
        this.source = source;
        this.config = { ...FOOD_CONFIG, ...config };
        this.root = new Group();
        this.root.name = "food";
        /** @type {{ mesh: Mesh, position: import('three').Vector3, age: number, fading: number | null }[]} */
        this.pellets = [];
        /** Paused: no drops (a level without the submarine). */
        this.paused = false;
        // The first pellet drops on the first tick (then every `interval`), so
        // its geometry reaches the GPU right away, not mid-session.
        this.elapsed = this.config.interval;

        const { radius, color } = this.config;
        this.geometry = new IcosahedronGeometry(radius, 1);
        this.material = new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, roughness: 0.4 });
    }

    /** Pellets the squids can still go for (not eaten, not dissolving). */
    get available() {
        return this.pellets.filter((pellet) => pellet.fading === null);
    }

    /** Stop (and clear) or resume dropping. */
    setPaused(paused) {
        if (paused && !this.paused) this.clear();
        this.paused = paused;
    }

    tick(delta) {
        if (delta <= 0 || this.paused) return;
        const { interval, sinkSpeed, floorY, lifetime, fade } = this.config;

        if (interval > 0) {
            this.elapsed += delta;
            while (this.elapsed >= interval) {
                this.elapsed -= interval;
                this.drop();
            }
        }

        for (const pellet of [...this.pellets]) {
            pellet.age += delta;
            const { position } = pellet;
            position.y = Math.max(floorY, position.y - sinkSpeed * delta);
            pellet.mesh.rotation.y += delta * 1.5;

            if (pellet.fading === null && pellet.age >= lifetime) pellet.fading = 0;
            if (pellet.fading !== null) {
                pellet.fading += delta;
                const left = fade > 0 ? 1 - pellet.fading / fade : 0;
                if (left <= 0) this.#remove(pellet);
                else pellet.mesh.scale.setScalar(left);
            }
        }
    }

    /** Drop one pellet just under the source. */
    drop() {
        const { max, radius } = this.config;
        const live = this.available;
        if (max > 0 && live.length >= max) live[0].fading = 0;

        const mesh = new Mesh(this.geometry, this.material);
        mesh.name = "food";
        const { x, y, z } = this.source.position;
        mesh.position.set(x, y - radius * 2, z);
        this.root.add(mesh);
        const pellet = { mesh, position: mesh.position, age: 0, fading: null };
        this.pellets.push(pellet);
        return pellet;
    }

    /** A squid got there: the pellet shrinks away and nobody else can have it. */
    eat(pellet) {
        if (pellet.fading === null) pellet.fading = 0;
    }

    /** Remove every pellet and restart the drop timer (next tick drops one). */
    clear() {
        for (const pellet of [...this.pellets]) this.#remove(pellet);
        this.elapsed = this.config.interval;
    }

    #remove(pellet) {
        pellet.mesh.removeFromParent();
        this.pellets.splice(this.pellets.indexOf(pellet), 1);
    }

    dispose() {
        this.clear();
        this.root.removeFromParent();
        this.geometry.dispose();
        this.material.dispose();
    }
}

export { FoodDropper, FOOD_CONFIG };
