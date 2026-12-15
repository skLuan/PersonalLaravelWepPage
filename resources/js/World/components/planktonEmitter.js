import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, NormalBlending, Points, ShaderMaterial } from "three";
import { createRandom } from "../ecosystem/random.js";

/**
 * The plankton the avatar always gives off (E3): a fixed pool of points born
 * around the comb jelly that drift, swirl a little and fade. They stay where
 * they were born (world space), so the jelly leaves a trail as it moves.
 * One geometry, updated in place every frame; nothing allocated per frame.
 */
const vertexShader = /* glsl */ `
attribute float aLife;
attribute float aSeed;
uniform float uSize;
uniform float uTime;
varying float vAlpha;
void main() {
    float life = clamp(aLife, 0.0, 1.0);
    // Fade in fast, out slowly; twinkle on its own beat.
    vAlpha = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.55, 1.0, life)) * step(aLife, 1.0);
    vAlpha *= 0.65 + 0.35 * sin(uTime * 3.0 + aSeed * 40.0);
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = uSize * (0.6 + aSeed * 0.8);
}`;

const fragmentShader = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;
void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = (1.0 - smoothstep(0.3, 1.0, d)) * vAlpha * uOpacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor, a);
}`;

/**
 * @param {object} [options]
 * @param {number} [options.count] pool size
 * @param {number} [options.rate] particles born per second
 * @param {[number, number]} [options.life] seconds, min and max
 * @param {number} [options.spread] birth radius around the emitter
 * @param {number} [options.seed]
 * @param {{ dark: string, light: string }} [options.colors]
 * @param {number} [options.size] point size in CSS pixels
 * @param {[number, number]} [options.speed] birth speed range (units/s)
 */
function createPlanktonEmitter({
    count = 180,
    rate = 32,
    life = [3, 6],
    spread = 2.2,
    seed = 7,
    colors = { dark: "#bff6ff", light: "#1a8fa8" },
    size = 4,
    speed: speedRange = [0.3, 1],
} = {}) {
    const random = createRandom(seed);
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const ages = new Float32Array(count);
    const lifetimes = new Float32Array(count).fill(1);
    const lifeAttr = new Float32Array(count).fill(2); // > 1 = dead
    const seeds = new Float32Array(count).map(() => random());

    const geometry = new BufferGeometry();
    const positionAttribute = new BufferAttribute(positions, 3);
    const lifeAttribute = new BufferAttribute(lifeAttr, 1);
    geometry.setAttribute("position", positionAttribute);
    geometry.setAttribute("aLife", lifeAttribute);
    geometry.setAttribute("aSeed", new BufferAttribute(seeds, 1));

    const material = new ShaderMaterial({
        uniforms: {
            uColor: { value: new Color(colors.dark) },
            uOpacity: { value: 1 },
            uSize: { value: size },
            uTime: { value: 0 },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
    });
    const points = new Points(geometry, material);
    points.name = "avatar:plankton";
    points.frustumCulled = false; // the bounding sphere would be stale
    points.renderOrder = 4;

    let next = 0;
    let owed = 0;
    let birthRate = rate;
    let time = 0;
    let dark = null;

    function spawn(x, y, z, radiusOut = spread) {
        const i = next;
        next = (next + 1) % count;
        const angle = random() * Math.PI * 2;
        const radius = Math.sqrt(random()) * radiusOut;
        positions[i * 3] = x + Math.cos(angle) * radius;
        positions[i * 3 + 1] = y + (random() - 0.5) * 0.6;
        positions[i * 3 + 2] = z + Math.sin(angle) * radius;
        const speed = speedRange[0] + random() * (speedRange[1] - speedRange[0]);
        velocities[i * 3] = Math.cos(angle) * speed;
        velocities[i * 3 + 1] = 0;
        velocities[i * 3 + 2] = Math.sin(angle) * speed;
        ages[i] = 0;
        lifeAttr[i] = 0;
        lifetimes[i] = life[0] + random() * (life[1] - life[0]);
    }

    return {
        points,
        /** Births are spread over time: `rate` per second while emitting. */
        update(delta, emitter, emitting = true) {
            time += delta;
            material.uniforms.uTime.value = time;
            if (emitting && emitter) {
                owed += birthRate * delta;
                while (owed >= 1) {
                    owed -= 1;
                    spawn(emitter.x, emitter.y, emitter.z);
                }
            }
            const drag = Math.exp(-delta * 0.9);
            for (let i = 0; i < count; i++) {
                if (lifeAttr[i] > 1) continue;
                ages[i] += delta;
                const t = ages[i] / lifetimes[i];
                lifeAttr[i] = t >= 1 ? 2 : t;
                const s = seeds[i];
                // A slow swirl so the cloud doesn't look like a radial burst.
                const swirl = Math.sin(time * 0.6 + s * 12) * 0.25;
                velocities[i * 3] = velocities[i * 3] * drag + swirl * delta;
                velocities[i * 3 + 2] = velocities[i * 3 + 2] * drag - swirl * delta;
                positions[i * 3] += velocities[i * 3] * delta;
                positions[i * 3 + 2] += velocities[i * 3 + 2] * delta;
            }
            positionAttribute.needsUpdate = true;
            lifeAttribute.needsUpdate = true;
        },
        /**
         * Births from any point (e.g. a plant), `rate` per second, the fraction
         * carried in `owed` ({ value }) so low rates still emit over time.
         */
        emitAt(x, y, z, rate, delta, owed, radius = spread) {
            owed.value += rate * delta;
            while (owed.value >= 1) {
                owed.value -= 1;
                spawn(x, y, z, radius);
            }
        },
        /** Change the `rate` of update()'s births (e.g. with how much plankton is left). */
        setRate(perSecond) {
            birthRate = perSecond;
        },
        get rate() {
            return birthRate;
        },
        /** Mean particle life in seconds (to turn a stock into a birth rate). */
        meanLife: (life[0] + life[1]) / 2,
        /** Live particles (for tests). */
        get alive() {
            let n = 0;
            for (let i = 0; i < count; i++) if (lifeAttr[i] <= 1) n++;
            return n;
        },
        setOpacity(value) {
            material.uniforms.uOpacity.value = value;
        },
        setPixelRatio(ratio) {
            material.uniforms.uSize.value = size * ratio;
        },
        setDark(isDark) {
            if (dark === isDark) return;
            dark = isDark;
            material.blending = isDark ? AdditiveBlending : NormalBlending;
            material.needsUpdate = true;
            material.uniforms.uColor.value.set(isDark ? colors.dark : colors.light);
        },
        clear() {
            lifeAttr.fill(2);
            lifeAttribute.needsUpdate = true;
            owed = 0;
        },
        dispose() {
            geometry.dispose();
            material.dispose();
        },
    };
}

export { createPlanktonEmitter };
