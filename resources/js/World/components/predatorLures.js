import {
    AdditiveBlending,
    Color,
    InstancedBufferAttribute,
    InstancedMesh,
    NormalBlending,
    Object3D,
    PlaneGeometry,
    ShaderMaterial,
} from "three";

/**
 * Predator lights (E5, docs/ecosystem.md → Actors): the faint red lure of
 * something that waits in the dark, seen from above. All lures of a level are
 * one InstancedMesh of flat quads (fixed capacity), drawn by one shader:
 *
 * - at rest: a small red bead with a soft halo, breathing slowly; a little
 *   brighter when it holds more plankton;
 * - `warn` (0..1, a hungry squid closing in): it brightens and flickers, and a
 *   ring of glints shows around it (teeth catching its light), so a loss is
 *   announced before it happens;
 * - a strike: a flash and a ring that runs outward, the glints snap shut on
 *   the bead, then the lure stays dark for a few seconds (it has eaten).
 *
 * Additive on a dark page; alpha-blended deep red (with dark teeth) on a light
 * one. No textures, no lights.
 */

const vertexShader = /* glsl */ `
    attribute float aWarn;
    attribute float aStrike;
    attribute float aPhase;
    attribute float aFull;
    uniform float uTime;
    varying vec2 vUv;
    varying float vWarn;
    varying float vStrike;
    varying float vPhase;
    varying float vFull;
    void main() {
        vUv = uv;
        vWarn = aWarn;
        vStrike = aStrike;
        vPhase = aPhase;
        vFull = aFull;
        vec3 p = position;
        // The bead hangs on a stalk: it sways a little, more when it lures.
        float sway = 0.04 + 0.05 * aWarn;
        p.x += sin(uTime * 0.7 + aPhase) * sway;
        p.z += cos(uTime * 0.53 + aPhase * 1.7) * sway; // the quad lies flat (geometry rotated)
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
    }
`;

const fragmentShader = /* glsl */ `
    uniform float uTime;
    uniform vec3 uColor;
    uniform vec3 uCore;
    uniform vec3 uTeeth;
    uniform float uDark;
    varying vec2 vUv;
    varying float vWarn;
    varying float vStrike;
    varying float vPhase;
    varying float vFull;
    void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(p);

        // Dark for a while after eating; back to full in ~5 s.
        float rest = smoothstep(0.4, 5.0, vStrike);
        float breathe = 0.85 + 0.15 * sin(uTime * 1.1 + vPhase);
        // Uneven fast flicker while something approaches.
        float f = sin(uTime * 31.0 + vPhase * 7.0) * sin(uTime * 17.0 + vPhase * 3.0);
        float flicker = mix(1.0, 0.3 + 0.7 * step(-0.2, f), vWarn);
        float lure = (0.45 + 0.3 * vFull + 0.6 * vWarn) * breathe * flicker * mix(0.1, 1.0, rest);

        float flash = exp(-vStrike * 4.0);
        float core = smoothstep(0.13, 0.03, d) * (lure * 1.8 + flash * 3.0);
        float halo = (exp(-d * 4.5) * 0.6 + exp(-d * 13.0) * 0.5) * (lure + flash * 1.5);

        float ring = 0.0;
        if (vStrike < 1.4) {
            float r = 0.1 + vStrike * 0.75;
            ring = smoothstep(0.05, 0.0, abs(d - r)) * (1.0 - vStrike / 1.4) * 1.2;
        }

        // Teeth: glints on a ring that tightens as the squid closes in and snaps shut on a strike.
        float bite = vStrike < 0.35 ? 1.0 - vStrike / 0.35 : 0.0;
        float jaw = mix(0.55 - 0.15 * vWarn, 0.08, bite);
        float angle = atan(p.y, p.x) / 6.2831853 * 18.0;
        float tooth = smoothstep(0.32, 0.0, abs(fract(angle) - 0.5));
        float gums = step(0.25, abs(sin(atan(p.y, p.x)))); // two arcs: upper and lower jaw
        float teeth = smoothstep(0.035, 0.0, abs(d - jaw)) * tooth * gums * max(vWarn * 0.8, bite);

        float total = halo + core + ring + teeth;
        if (total < 0.004) discard;
        vec3 color = (uColor * (halo + ring) + uCore * core + uTeeth * teeth) / max(total, 1e-4);
        float alpha = clamp(total * mix(1.5, 1.0, uDark), 0.0, 1.0); // deep red needs more cover on white
        gl_FragColor = vec4(color, alpha);
    }
`;

const THEMES = {
    dark: { color: "#ff2a3d", core: "#ffd0d4", teeth: "#ff8f99", blending: AdditiveBlending, dark: 1 },
    light: { color: "#c4122f", core: "#7a0016", teeth: "#2b0509", blending: NormalBlending, dark: 0 },
};

/**
 * @param {object} [options]
 * @param {number} [options.capacity] most lures
 * @param {number} [options.size] quad side in world units (the halo's reach)
 */
function createPredatorLures({ capacity = 32, size = 10 } = {}) {
    const geometry = new PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2); // flat on the squids' plane, facing the camera above
    const warn = new InstancedBufferAttribute(new Float32Array(capacity), 1);
    const strike = new InstancedBufferAttribute(new Float32Array(capacity).fill(99), 1);
    const phase = new InstancedBufferAttribute(new Float32Array(capacity).map((_, i) => i * 1.93), 1);
    const full = new InstancedBufferAttribute(new Float32Array(capacity).fill(1), 1);
    geometry.setAttribute("aWarn", warn);
    geometry.setAttribute("aStrike", strike);
    geometry.setAttribute("aPhase", phase);
    geometry.setAttribute("aFull", full);

    const material = new ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uColor: { value: new Color(THEMES.dark.color) },
            uCore: { value: new Color(THEMES.dark.core) },
            uTeeth: { value: new Color(THEMES.dark.teeth) },
            uDark: { value: 1 },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
    });
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.name = "ecosystem:lures";
    mesh.count = 0;
    mesh.frustumCulled = false; // instances are spread far beyond the base sphere
    mesh.renderOrder = 2;

    const dummy = new Object3D();
    let dark = null;

    return {
        mesh,
        /**
         * One instance per predator source (call every frame; no allocation).
         * @param {object[]} sources the sim's sources
         * @param {object[]} squids the sim's squids
         * @param {number} time the sim's clock (for the strike flash)
         * @param {number} delta seconds since the last update
         */
        update(sources, squids, time, delta) {
            material.uniforms.uTime.value += delta;
            let n = 0;
            for (const source of sources) {
                if (source.kind !== "predator" || n >= capacity) continue;
                dummy.position.set(source.x, 0.15, source.z);
                dummy.scale.setScalar(size);
                dummy.updateMatrix();
                mesh.setMatrixAt(n, dummy.matrix);
                full.array[n] = source.capacity > 0 ? source.amount / source.capacity : 0;
                strike.array[n] = Math.min(99, time - source.lastStrike);
                warn.array[n] = warningOf(source, squids);
                n++;
            }
            mesh.count = n;
            mesh.instanceMatrix.needsUpdate = true;
            full.needsUpdate = true;
            strike.needsUpdate = true;
            warn.needsUpdate = true;
        },
        setDark(isDark) {
            if (isDark === dark) return;
            dark = isDark;
            const theme = isDark ? THEMES.dark : THEMES.light;
            material.uniforms.uColor.value.set(theme.color);
            material.uniforms.uCore.value.set(theme.core);
            material.uniforms.uTeeth.value.set(theme.teeth);
            material.uniforms.uDark.value = theme.dark;
            material.blending = theme.blending;
            material.needsUpdate = true;
        },
        dispose() {
            mesh.removeFromParent();
            mesh.dispose();
            geometry.dispose();
            material.dispose();
        },
    };
}

/**
 * How close a squid that is going for this lure is: 0 when none is within
 * four reaches, 1 at the strike distance. Visual only (the sim decides).
 */
function warningOf(source, squids) {
    let warn = 0;
    for (const squid of squids) {
        if (!squid.alive || squid.source !== source) continue;
        const d = Math.hypot(squid.x - source.x, squid.z - source.z);
        warn = Math.max(warn, Math.min(1, Math.max(0, 1 - (d - source.reach) / (source.reach * 3))));
    }
    return warn;
}

export { createPredatorLures, warningOf };
