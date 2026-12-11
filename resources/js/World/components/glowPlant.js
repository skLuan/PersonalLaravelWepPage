import {
    AdditiveBlending,
    BufferGeometry,
    Color,
    DoubleSide,
    Float32BufferAttribute,
    InstancedBufferAttribute,
    InstancedMesh,
    NormalBlending,
    Object3D,
    ShaderMaterial,
} from "three";

/**
 * Bioluminescent plants: a low-poly rosette of fronds (a sea pen seen from
 * above, since the camera looks straight down) with glowing tips. All plants
 * of a level are one InstancedMesh (fixed capacity); each instance has its
 * own fullness: full plants glow and open wide, eaten ones go dim and curl in.
 * The fronds sway in the vertex shader. No textures, no lights.
 */

const FRONDS = 7;

/** One rosette, radius 1, as triangles; aAlong = 0 at the centre, 1 at a tip. */
function createRosetteGeometry() {
    const positions = [];
    const along = [];
    const side = [];
    const push = (x, y, z, a, s) => {
        positions.push(x, y, z);
        along.push(a);
        side.push(s);
    };
    for (let i = 0; i < FRONDS; i++) {
        const angle = (i / FRONDS) * Math.PI * 2 + (i % 2) * 0.2;
        const length = i % 2 ? 0.78 : 1;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const width = 0.16 * length;
        // Diamond frond: base, two shoulders at 45 %, tip; rises a little toward the tip.
        const base = [0, 0.05, 0];
        const mid = 0.45 * length;
        const left = [cos * mid - sin * width, 0.25, sin * mid + cos * width];
        const right = [cos * mid + sin * width, 0.25, sin * mid - cos * width];
        const tip = [cos * length, 0.45, sin * length];
        push(...base, 0, 0);
        push(...left, 0.45, -1);
        push(...tip, 1, 0);
        push(...base, 0, 0);
        push(...tip, 1, 0);
        push(...right, 0.45, 1);
    }
    // Centre: a small hexagonal bud.
    for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const b = ((i + 1) / 6) * Math.PI * 2;
        push(0, 0.3, 0, 0.15, 0);
        push(Math.cos(a) * 0.14, 0.18, Math.sin(a) * 0.14, 0.2, 0);
        push(Math.cos(b) * 0.14, 0.18, Math.sin(b) * 0.14, 0.2, 0);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("aAlong", new Float32BufferAttribute(along, 1));
    geometry.setAttribute("aSide", new Float32BufferAttribute(side, 1));
    return geometry;
}

const vertexShader = /* glsl */ `
    attribute float aAlong;
    attribute float aSide;
    attribute float aFull;
    attribute float aPhase;
    uniform float uTime;
    varying float vAlong;
    varying float vFull;
    varying float vSide;
    void main() {
        vec3 p = position;
        // Eaten plants curl in; every frond sways on its own beat.
        float open = 0.55 + 0.45 * aFull;
        p.xz *= mix(1.0, open, aAlong);
        float sway = sin(uTime * 0.9 + aPhase + atan(p.z, p.x) * 2.0) * 0.08 * aAlong;
        p.xz += vec2(-p.z, p.x) * sway;
        p.y += sin(uTime * 1.3 + aPhase) * 0.05 * aAlong;
        vAlong = aAlong;
        vFull = aFull;
        vSide = aSide;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
    }
`;

const fragmentShader = /* glsl */ `
    uniform vec3 uStem;
    uniform vec3 uGlow;
    uniform float uDark;
    uniform float uTime;
    varying float vAlong;
    varying float vFull;
    varying float vSide;
    void main() {
        // Glow gathers at the tips and pulses slowly; empty plants keep a faint ember.
        float pulse = 0.8 + 0.2 * sin(uTime * 2.0 + vAlong * 6.0);
        float glow = pow(vAlong, 1.6) * (0.15 + 0.85 * vFull) * pulse;
        float rib = 1.0 - abs(vSide) * 0.35;
        vec3 color = mix(uStem * rib, uGlow, glow);
        float alpha = mix(0.75, 0.55 + 0.45 * glow, uDark);
        gl_FragColor = vec4(color * mix(1.0, 0.7 + 1.3 * glow, uDark), alpha);
    }
`;

const THEMES = {
    dark: { stem: "#0d3b44", glow: "#7fffd8", blending: AdditiveBlending, dark: 1 },
    light: { stem: "#2f6f6a", glow: "#11806f", blending: NormalBlending, dark: 0 },
};

/**
 * @param {object} [options]
 * @param {number} [options.capacity] most plants
 * @param {number} [options.size] rosette radius in world units (≈ the plant's reach)
 */
function createGlowPlants({ capacity = 32, size = 4.5 } = {}) {
    const geometry = createRosetteGeometry();
    const full = new InstancedBufferAttribute(new Float32Array(capacity).fill(1), 1);
    const phase = new InstancedBufferAttribute(new Float32Array(capacity).map((_, i) => i * 2.39), 1);
    geometry.setAttribute("aFull", full);
    geometry.setAttribute("aPhase", phase);

    const material = new ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uStem: { value: new Color(THEMES.dark.stem) },
            uGlow: { value: new Color(THEMES.dark.glow) },
            uDark: { value: 1 },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
    });
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.name = "ecosystem:plants";
    mesh.count = 0;
    mesh.frustumCulled = false; // instances are spread far beyond the base sphere
    mesh.renderOrder = 2;

    const dummy = new Object3D();
    let dark = null;

    return {
        mesh,
        /** Place one instance per plant source (call every frame; no allocation). */
        update(sources, delta) {
            material.uniforms.uTime.value += delta;
            let n = 0;
            for (const source of sources) {
                if (source.kind !== "plant" || n >= capacity) continue;
                dummy.position.set(source.x, 0.1, source.z);
                dummy.rotation.set(0, phase.array[n], 0);
                dummy.scale.setScalar(size);
                dummy.updateMatrix();
                mesh.setMatrixAt(n, dummy.matrix);
                full.array[n] = source.capacity > 0 ? source.amount / source.capacity : 0;
                n++;
            }
            mesh.count = n;
            mesh.instanceMatrix.needsUpdate = true;
            full.needsUpdate = true;
        },
        setDark(isDark) {
            if (isDark === dark) return;
            dark = isDark;
            const theme = isDark ? THEMES.dark : THEMES.light;
            material.uniforms.uStem.value.set(theme.stem);
            material.uniforms.uGlow.value.set(theme.glow);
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

export { createGlowPlants };
