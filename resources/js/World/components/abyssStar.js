import { AdditiveBlending, Color, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial } from "three";

/**
 * The star at the bottom (docs/ecosystem.md → Concept, End of a cycle): "it's
 * dark, but there is always some light". A large flat quad far below the
 * squids' plane, facing the camera above, with a hot core, a wide corona and
 * slow rays. `reveal` (0..1) sets how much of it shows: a faint glimpse near
 * the bottom of a page, all of it when the last squid of a cycle is gone.
 *
 * Additive on a dark page; a warm alpha-blended glow on a light one. Drawn
 * before everything else (it is the deepest thing in the world).
 */

const vertexShader = /* glsl */ `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

const fragmentShader = /* glsl */ `
    uniform float uTime;
    uniform float uReveal;
    uniform vec3 uCore;
    uniform vec3 uGlow;
    uniform float uDark;
    varying vec2 vUv;
    void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float d = length(p);
        float a = atan(p.y, p.x);
        // Corona: soft; core: small and hot. Both breathe a little.
        float breathe = 0.92 + 0.08 * sin(uTime * 0.8);
        float corona = exp(-d * 5.0) * 0.5 + exp(-d * 13.0) * 0.45;
        float core = smoothstep(0.06, 0.0, d);
        // Rays: two slow sets of thin spikes, fading with distance and twinkling.
        float rays = pow(abs(cos(a * 3.0 + uTime * 0.03)), 70.0) * 0.4
            + pow(abs(cos(a * 5.0 - uTime * 0.05 + 0.6)), 110.0) * 0.28;
        rays *= exp(-d * 4.0) * (0.75 + 0.25 * sin(uTime * 2.1 + a * 4.0));
        // Nothing reaches the quad's edges (no square outline).
        float edge = 1.0 - smoothstep(0.45, 0.95, d);
        float light = ((corona + rays) * breathe + core * 1.6) * uReveal * edge;
        if (light < 0.003) discard;
        vec3 color = mix(uGlow, uCore, clamp(core + exp(-d * 18.0), 0.0, 1.0));
        // Over a light page it stays a warm tint behind the text, not a flood.
        float alpha = clamp(light * mix(0.55, 1.0, uDark), 0.0, 1.0);
        gl_FragColor = vec4(color, alpha);
    }
`;

const THEMES = {
    dark: { core: "#fff8e6", glow: "#ffb347", blending: AdditiveBlending, dark: 1 },
    light: { core: "#fff6d8", glow: "#f3b04d", blending: NormalBlending, dark: 0 },
};

/**
 * @param {object} [options]
 * @param {number} [options.size] quad side in world units
 * @param {number} [options.depth] how far below the squids' plane
 */
function createAbyssStar({ size = 120, depth = 60 } = {}) {
    const geometry = new PlaneGeometry(size, size);
    geometry.rotateX(-Math.PI / 2);
    const material = new ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uReveal: { value: 0 },
            uCore: { value: new Color(THEMES.dark.core) },
            uGlow: { value: new Color(THEMES.dark.glow) },
            uDark: { value: 1 },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
    });
    const mesh = new Mesh(geometry, material);
    mesh.name = "ecosystem:star";
    mesh.position.y = -depth;
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    mesh.visible = false;

    let dark = null;
    return {
        mesh,
        get reveal() {
            return material.uniforms.uReveal.value;
        },
        /** 0 = gone (not drawn), 1 = fully shown. */
        setReveal(value) {
            const reveal = Math.min(1, Math.max(0, value));
            material.uniforms.uReveal.value = reveal;
            mesh.visible = reveal > 0.002;
        },
        moveTo(x, z) {
            mesh.position.x = x;
            mesh.position.z = z;
        },
        tick(delta) {
            material.uniforms.uTime.value += delta;
        },
        setDark(isDark) {
            if (isDark === dark) return;
            dark = isDark;
            const theme = isDark ? THEMES.dark : THEMES.light;
            material.uniforms.uCore.value.set(theme.core);
            material.uniforms.uGlow.value.set(theme.glow);
            material.uniforms.uDark.value = theme.dark;
            material.blending = theme.blending;
            material.needsUpdate = true;
        },
        dispose() {
            mesh.removeFromParent();
            geometry.dispose();
            material.dispose();
        },
    };
}

export { createAbyssStar };
