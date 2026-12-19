import {
    AdditiveBlending,
    Color,
    IcosahedronGeometry,
    InstancedBufferAttribute,
    InstancedMesh,
    NormalBlending,
    Object3D,
    ShaderMaterial,
} from "three";

/**
 * The clutch at the nest (docs/ecosystem.md → End of a cycle): a few
 * low-poly translucent eggs with a glowing embryo in each. One InstancedMesh,
 * shown only while a cycle ends:
 *
 * - `show` (0..1): the eggs swell in;
 * - `hatch` (0..1): they get ready, the embryos beat faster and the eggs rock;
 * - `burst` (0..1): they pop (grow and fade) as the squids come out.
 */

const EGGS = 7;

const vertexShader = /* glsl */ `
    attribute float aSeed;
    uniform float uTime;
    uniform float uShow;
    uniform float uHatch;
    uniform float uBurst;
    varying vec3 vNormal;
    varying vec3 vView;
    varying float vSeed;
    void main() {
        vec3 p = position;
        p.z *= 1.3; // egg-shaped
        // Rocking before the hatch: lean side to side, more and faster near the end.
        float h = uHatch * uHatch;
        float rock = sin(uTime * (5.0 + 9.0 * h) + aSeed * 6.2831) * 0.35 * h;
        p.x += rock * (p.y + 1.0) * 0.5;
        float grow = uShow * (1.0 + 0.9 * uBurst);
        vec4 world = modelMatrix * instanceMatrix * vec4(p * grow, 1.0);
        vec4 view = viewMatrix * world;
        vNormal = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vView = view.xyz;
        vSeed = aSeed;
        gl_Position = projectionMatrix * view;
    }
`;

const fragmentShader = /* glsl */ `
    uniform float uTime;
    uniform float uShow;
    uniform float uHatch;
    uniform float uBurst;
    uniform vec3 uShell;
    uniform vec3 uEmbryo;
    uniform float uDark;
    varying vec3 vNormal;
    varying vec3 vView;
    varying float vSeed;
    void main() {
        float facing = abs(dot(normalize(vNormal), normalize(-vView)));
        float rim = pow(1.0 - facing, 2.2);
        float beat = 0.5 + 0.5 * sin(uTime * (2.2 + 7.0 * uHatch) + vSeed * 5.0);
        float embryo = pow(facing, 5.0) * (0.3 + 0.7 * uHatch) * (0.55 + 0.45 * beat);
        float fade = uShow * (1.0 - uBurst);
        float light = (rim * 0.9 + embryo * 1.3 + 0.08) * fade;
        if (light < 0.004) discard;
        vec3 color = (uShell * rim + uEmbryo * embryo * 1.3 + uShell * 0.08) / max(rim + embryo * 1.3 + 0.08, 1e-4);
        gl_FragColor = vec4(color, clamp(light, 0.0, 1.0) * mix(0.9, 1.0, uDark));
    }
`;

const THEMES = {
    dark: { shell: "#bdf3ff", embryo: "#ff5c8a", blending: AdditiveBlending, dark: 1 },
    light: { shell: "#1f6f86", embryo: "#dc105f", blending: NormalBlending, dark: 0 },
};

/** @param {{ size?: number }} [options] egg radius in world units */
function createNestEggs({ size = 1.1 } = {}) {
    const geometry = new IcosahedronGeometry(1, 1);
    const seeds = new InstancedBufferAttribute(new Float32Array(EGGS).map((_, i) => (i * 0.618) % 1), 1);
    geometry.setAttribute("aSeed", seeds);
    const material = new ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uShow: { value: 0 },
            uHatch: { value: 0 },
            uBurst: { value: 0 },
            uShell: { value: new Color(THEMES.dark.shell) },
            uEmbryo: { value: new Color(THEMES.dark.embryo) },
            uDark: { value: 1 },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
    });
    const mesh = new InstancedMesh(geometry, material, EGGS);
    mesh.name = "ecosystem:nest";
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.visible = false;

    // A loose clutch: one in the middle, the rest around it.
    const dummy = new Object3D();
    for (let i = 0; i < EGGS; i++) {
        const angle = (i / (EGGS - 1)) * Math.PI * 2 + 0.4;
        const r = i === 0 ? 0 : size * (1.9 + 0.35 * Math.sin(i * 2.3));
        dummy.position.set(Math.cos(angle) * r, size * 0.6, Math.sin(angle) * r);
        dummy.rotation.set(Math.PI / 2 - 0.3 + 0.2 * Math.sin(i), angle, 0);
        dummy.scale.setScalar(size * (i === 0 ? 1.1 : 0.85 + 0.15 * Math.cos(i * 1.7)));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;

    const uniforms = material.uniforms;
    let dark = null;
    return {
        mesh,
        moveTo(x, z) {
            mesh.position.set(x, 0, z);
        },
        /** @param {{ show?: number, hatch?: number, burst?: number }} state */
        set({ show = uniforms.uShow.value, hatch = uniforms.uHatch.value, burst = uniforms.uBurst.value }) {
            uniforms.uShow.value = show;
            uniforms.uHatch.value = hatch;
            uniforms.uBurst.value = burst;
            mesh.visible = show > 0.002 && burst < 0.999;
        },
        get state() {
            return { show: uniforms.uShow.value, hatch: uniforms.uHatch.value, burst: uniforms.uBurst.value };
        },
        tick(delta) {
            uniforms.uTime.value += delta;
        },
        setDark(isDark) {
            if (isDark === dark) return;
            dark = isDark;
            const theme = isDark ? THEMES.dark : THEMES.light;
            uniforms.uShell.value.set(theme.shell);
            uniforms.uEmbryo.value.set(theme.embryo);
            uniforms.uDark.value = theme.dark;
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

export { createNestEggs };
