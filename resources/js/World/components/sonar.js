import { AdditiveBlending, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, NormalBlending, RingGeometry } from "three";

const easeOut = (t) => 1 - Math.pow(1 - t, 3);

/**
 * Sonar pings: rings that grow from a point on the ground plane and fade.
 * A fixed pool (no objects created per ping or per frame); the oldest ring is
 * reused when all are busy.
 *
 * `pings[i]` is `{ x, z, radius, strength }` for the shaders
 * (abyssField.js) and for `glowAt()` (squids light up as contacts).
 */
class Sonar {
    /**
     * @param {object} [options]
     * @param {number} [options.pool] rings alive at once
     * @param {number} [options.maxRadius] world units
     * @param {number} [options.duration] seconds
     * @param {number} [options.y] height of the rings
     */
    constructor({ pool = 4, maxRadius = 46, duration = 2.6, y = 0.5, color = "#FFC030" } = {}) {
        this.maxRadius = maxRadius;
        this.duration = duration;
        this.group = new Group();
        this.group.name = "sonar";
        this.geometry = new RingGeometry(0.965, 1, 128, 1);
        this.geometry.rotateX(-Math.PI / 2);
        this.color = new Color(color);

        this.rings = [];
        this.pings = [];
        for (let i = 0; i < pool; i++) {
            const material = new MeshBasicMaterial({
                color: this.color,
                transparent: true,
                opacity: 0,
                blending: AdditiveBlending,
                depthWrite: false,
                side: DoubleSide,
            });
            const ring = new Mesh(this.geometry, material);
            ring.position.y = y;
            ring.visible = false;
            ring.renderOrder = -1;
            this.group.add(ring);
            this.rings.push(ring);
            this.pings.push({ x: 0, z: 0, radius: 0, strength: 0, age: Infinity });
        }
    }

    /** Send a ping from (x, z). */
    emit(x, z) {
        let index = this.pings.findIndex((ping) => ping.age >= this.duration);
        if (index === -1) {
            index = this.pings.reduce((oldest, ping, i) => (ping.age > this.pings[oldest].age ? i : oldest), 0);
        }
        const ping = this.pings[index];
        Object.assign(ping, { x, z, radius: 0, strength: 1, age: 0 });
        const ring = this.rings[index];
        ring.position.x = x;
        ring.position.z = z;
        ring.scale.setScalar(0.001);
        ring.visible = true;
        return ping;
    }

    tick(delta) {
        for (let i = 0; i < this.pings.length; i++) {
            const ping = this.pings[i];
            if (ping.age >= this.duration) continue;
            ping.age += delta;
            const t = Math.min(ping.age / this.duration, 1);
            ping.radius = this.maxRadius * easeOut(t);
            ping.strength = Math.pow(1 - t, 1.5);
            const ring = this.rings[i];
            ring.scale.setScalar(Math.max(ping.radius, 0.001));
            ring.material.opacity = ping.strength * 0.9;
            if (t >= 1) {
                ping.strength = 0;
                ring.visible = false;
            }
        }
    }

    /** 0..1: how strongly a ring's front is passing over (x, z) right now. */
    glowAt(x, z, width = 4) {
        let glow = 0;
        for (const ping of this.pings) {
            if (ping.strength <= 0) continue;
            const d = Math.hypot(x - ping.x, z - ping.z);
            const front = 1 - Math.min(Math.abs(d - ping.radius) / width, 1);
            glow = Math.max(glow, front * ping.strength);
        }
        return glow;
    }

    get active() {
        return this.pings.some((ping) => ping.strength > 0);
    }

    /** Ring colour and blending: added light on the dark sea, plain ink on paper. */
    setTheme({ color, additive }) {
        this.color.set(color);
        for (const ring of this.rings) {
            ring.material.color.copy(this.color);
            ring.material.blending = additive ? AdditiveBlending : NormalBlending;
        }
    }

    dispose() {
        this.geometry.dispose();
        for (const ring of this.rings) ring.material.dispose();
        this.group.removeFromParent();
    }
}

export { Sonar };
