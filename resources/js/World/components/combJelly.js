import {
    AdditiveBlending,
    BufferAttribute,
    BufferGeometry,
    Color,
    DoubleSide,
    Group,
    LatheGeometry,
    Mesh,
    NormalBlending,
    PlaneGeometry,
    ShaderMaterial,
    Vector2,
} from "three";

/**
 * The visitor's avatar (E3, docs/ecosystem.md → Actors): a low-poly,
 * procedural comb jelly (ctenophore). An egg-shaped transparent body, eight
 * comb rows running mouth to tip with the travelling rainbow shimmer that
 * gives ctenophores their name, and a soft halo of its own light.
 *
 * Built lying down along +z (the camera looks straight down), mouth at +z, so
 * the group's `rotation.y` is its heading. No textures, no lights: three small
 * meshes and three shader materials, created once.
 */

/** Half-profile of the body, tip (-z) to mouth (+z): [radius, position along the axis]. */
const PROFILE = [
    [0.0, -3.1],
    [0.9, -2.7],
    [1.5, -1.8],
    [1.8, -0.6],
    [1.75, 0.6],
    [1.45, 1.7],
    [0.85, 2.6],
    [0.35, 3.0],
];
/** Low-poly: few sides. Eight, one per comb row. */
const SIDES = 8;
const ROWS = 8;
/** Half-width of a comb row, in radians around the body. */
const ROW_WIDTH = 0.09;

const bodyVertex = /* glsl */ `
varying vec3 vView;
varying vec3 vPos;
void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec4 view = viewMatrix * world;
    vView = view.xyz;
    vPos = position;
    gl_Position = projectionMatrix * view;
}`;

// Faceted (flat) normals from screen-space derivatives: the low-poly look
// without duplicating vertices.
const bodyFragment = /* glsl */ `
uniform vec3 uInner;
uniform vec3 uRim;
uniform float uOpacity;
uniform float uTime;
varying vec3 vView;
varying vec3 vPos;
void main() {
    vec3 normal = normalize(cross(dFdx(vView), dFdy(vView)));
    float facing = abs(dot(normal, normalize(-vView)));
    float rim = pow(1.0 - facing, 1.6);
    float core = smoothstep(2.2, 0.0, length(vPos.xy)) * 0.25;
    float breath = 0.9 + 0.1 * sin(uTime * 1.7 + vPos.z * 0.8);
    vec3 color = mix(uInner, uRim, rim) + uRim * core;
    float alpha = (0.18 + 0.6 * rim + core) * breath * uOpacity;
    gl_FragColor = vec4(color, alpha);
}`;

const combVertex = /* glsl */ `
attribute float aRow;
attribute float aAlong;
varying float vRow;
varying float vAlong;
void main() {
    vRow = aRow;
    vAlong = aAlong;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// The comb rows: plates beating in a wave from the tip to the mouth, each
// catching the light as a band of rainbow.
const combFragment = /* glsl */ `
uniform float uTime;
uniform float uOpacity;
uniform float uBeat;
varying float vRow;
varying float vAlong;
vec3 rainbow(float t) {
    return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
}
void main() {
    float wave = sin(vAlong * 22.0 - uTime * uBeat + vRow * 0.8);
    float plate = smoothstep(0.2, 1.0, wave);
    vec3 color = rainbow(vAlong * 1.3 - uTime * 0.35 + vRow * 0.125);
    float ends = smoothstep(0.0, 0.12, vAlong) * smoothstep(1.0, 0.85, vAlong);
    float alpha = (0.25 + 0.75 * plate) * ends * uOpacity;
    gl_FragColor = vec4(color * (0.6 + 0.8 * plate), alpha);
}`;

const haloVertex = /* glsl */ `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const haloFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
void main() {
    float d = length(vUv - 0.5) * 2.0;
    float glow = pow(max(1.0 - d, 0.0), 2.2) * (0.85 + 0.15 * sin(uTime * 1.3));
    if (glow < 0.003) discard;
    gl_FragColor = vec4(uColor, glow * uOpacity);
}`;

/** Thin ribbons along the body's meridians, just above its surface. */
function createCombGeometry() {
    const positions = [];
    const rows = [];
    const along = [];
    const indices = [];
    const inner = PROFILE.slice(1, -1); // no ribbon over the very tip and mouth
    for (let row = 0; row < ROWS; row++) {
        const angle = (row / ROWS) * Math.PI * 2 + Math.PI / ROWS; // between body edges
        const base = positions.length / 3;
        inner.forEach(([radius, z], i) => {
            for (const side of [-1, 1]) {
                const a = angle + side * ROW_WIDTH;
                const r = radius * 1.04 + 0.03;
                positions.push(Math.cos(a) * r, Math.sin(a) * r, z);
                rows.push(row);
                along.push(i / (inner.length - 1));
            }
            if (i > 0) {
                const v = base + i * 2;
                indices.push(v - 2, v - 1, v, v - 1, v + 1, v);
            }
        });
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute("aRow", new BufferAttribute(new Float32Array(rows), 1));
    geometry.setAttribute("aAlong", new BufferAttribute(new Float32Array(along), 1));
    geometry.setIndex(indices);
    return geometry;
}

/**
 * @param {object} [options]
 * @param {number} [options.scale] overall size (1 ≈ a squid's length)
 */
function createCombJelly({ scale = 1 } = {}) {
    // Lathe turns around y; lay it along z afterwards.
    const body = new LatheGeometry(
        PROFILE.map(([r, z]) => new Vector2(r, z)),
        SIDES
    );
    body.rotateX(Math.PI / 2); // the lathe's y (tip -3.1 … mouth 3.0) becomes z
    const combs = createCombGeometry();
    const halo = new PlaneGeometry(1, 1);
    halo.rotateX(-Math.PI / 2);

    const time = { value: 0 };
    const opacity = { value: 1 };
    const bodyMaterial = new ShaderMaterial({
        uniforms: {
            uInner: { value: new Color("#9fe8ff") },
            uRim: { value: new Color("#e9fbff") },
            uOpacity: opacity,
            uTime: time,
        },
        vertexShader: bodyVertex,
        fragmentShader: bodyFragment,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
    });
    const combMaterial = new ShaderMaterial({
        uniforms: { uTime: time, uOpacity: opacity, uBeat: { value: 7 } },
        vertexShader: combVertex,
        fragmentShader: combFragment,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
    });
    const haloMaterial = new ShaderMaterial({
        uniforms: { uColor: { value: new Color("#fff2b0") }, uOpacity: { value: 0.5 }, uTime: time },
        vertexShader: haloVertex,
        fragmentShader: haloFragment,
        transparent: true,
        depthWrite: false,
    });

    const group = new Group();
    group.name = "avatar:combJelly";
    const spin = new Group(); // rolls around the long axis while swimming
    const bodyMesh = new Mesh(body, bodyMaterial);
    const combMesh = new Mesh(combs, combMaterial);
    bodyMesh.renderOrder = 2;
    combMesh.renderOrder = 3;
    spin.add(bodyMesh, combMesh);
    spin.scale.setScalar(scale);
    const haloMesh = new Mesh(halo, haloMaterial);
    haloMesh.scale.set(16 * scale, 1, 16 * scale);
    haloMesh.position.y = -0.8;
    haloMesh.renderOrder = 1;
    group.add(haloMesh, spin);
    for (const mesh of [bodyMesh, combMesh, haloMesh]) mesh.frustumCulled = false;

    let dark = null;
    return {
        group,
        spin,
        /** Seconds; drives the shimmer and the breathing. */
        setTime(seconds) {
            time.value = seconds;
        },
        /** 0..1, for fading in/out (e.g. a level without the avatar). */
        setOpacity(value) {
            opacity.value = value;
            haloMaterial.uniforms.uOpacity.value = value * (dark ? 0.55 : 0.35);
        },
        /** Glow on a dark page; on a light one the colours are deeper and alpha-blended. */
        setDark(isDark) {
            if (dark === isDark) return;
            dark = isDark;
            const blending = isDark ? AdditiveBlending : NormalBlending;
            for (const material of [combMaterial, haloMaterial]) {
                material.blending = blending;
                material.needsUpdate = true;
            }
            bodyMaterial.uniforms.uInner.value.set(isDark ? "#9fe8ff" : "#2a8fb0");
            bodyMaterial.uniforms.uRim.value.set(isDark ? "#e9fbff" : "#0f5f7a");
            haloMaterial.uniforms.uColor.value.set(isDark ? "#fff2b0" : "#ffc030");
            this.setOpacity(opacity.value);
        },
        dispose() {
            body.dispose();
            combs.dispose();
            halo.dispose();
            bodyMaterial.dispose();
            combMaterial.dispose();
            haloMaterial.dispose();
        },
    };
}

export { createCombJelly };
