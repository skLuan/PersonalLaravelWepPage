import {
    AdditiveBlending,
    BufferAttribute,
    BufferGeometry,
    Color,
    NormalBlending,
    Points,
    ShaderMaterial,
    Vector4,
} from "three";

/**
 * "One black": a field of specks that is marine snow, stars or pixels
 * depending on `depth` (0 sea → 0.5 space → 1 screen). One Points object, one
 * draw call; everything moves in the shader, so a frame only writes uniforms.
 *
 * Sonar pings (components/sonar.js) are passed in `uPings` (x, z, radius,
 * strength): specks flare as a ring's front passes them.
 */

const MAX_PINGS = 4;

const VERTEX = /* glsl */ `
attribute vec3 aSeed;
uniform float uTime;
uniform float uDepth;
uniform float uSize;
uniform float uPixelRatio;
uniform float uGrid;
uniform vec2 uZRange;
uniform vec4 uPings[${MAX_PINGS}];
uniform vec3 uColorSea;
uniform vec3 uColorStar;
uniform vec3 uColorPixel;
uniform vec3 uColorPixel2;
varying vec3 vColor;
varying vec3 vMix;
varying float vFlare;
varying float vLight;

float hash(float n) { return fract(sin(n) * 43758.5453); }

void main() {
    float sea = 1.0 - smoothstep(0.0, 0.5, uDepth);
    float pix = smoothstep(0.5, 1.0, uDepth);
    float star = clamp(1.0 - sea - pix, 0.0, 1.0);

    vec3 base = position;

    // Sea: a slow current carries the snow along z and sways it sideways.
    vec3 pSea = base;
    pSea.z = uZRange.x + mod(base.z - uZRange.x + uTime * (0.25 + 0.5 * aSeed.y), uZRange.y);
    pSea.x += sin(uTime * 0.3 + aSeed.x * 6.2831) * 1.2;

    // Screen: snap to a grid, like pixels.
    vec3 pPix = base;
    pPix.xz = floor(base.xz / uGrid + 0.5) * uGrid;

    vec3 p = pSea * sea + base * star + pPix * pix;

    // Stars twinkle; pixels blink like bits.
    float twinkle = 0.45 + 0.55 * sin(uTime * (0.8 + 2.2 * aSeed.x) + aSeed.z * 6.2831);
    float bit = step(0.3, hash(floor(uTime * (0.4 + aSeed.y) + aSeed.z * 17.0) + aSeed.x * 91.0));
    vLight = sea * 0.6 + star * twinkle + pix * bit * 0.9;

    // Sonar: a bright band at each ring's front, a soft afterglow inside it.
    float flare = 0.0;
    for (int i = 0; i < ${MAX_PINGS}; i++) {
        vec4 ping = uPings[i];
        if (ping.w <= 0.0) continue;
        float d = distance(p.xz, ping.xy);
        float front = 1.0 - smoothstep(0.0, 3.0, abs(d - ping.z));
        float inside = d < ping.z ? exp(-(ping.z - d) * 0.12) * 0.35 : 0.0;
        flare += (front + inside) * ping.w;
    }
    vFlare = min(flare, 1.5);

    vec3 pixColor = mix(uColorPixel, uColorPixel2, step(0.7, aSeed.y));
    vColor = uColorSea * sea + uColorStar * star + pixColor * pix;
    vMix = vec3(sea, star, pix);

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float size = uSize * (0.6 + aSeed.x * 0.8) * (sea * 0.9 + star * (0.7 + 0.5 * twinkle) + pix * 1.5);
    gl_PointSize = size * (1.0 + vFlare * 1.2) * uPixelRatio * (300.0 / -mv.z);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uPingColor;
uniform float uOpacity;
varying vec3 vColor;
varying vec3 vMix;
varying float vFlare;
varying float vLight;

void main() {
    vec2 c = gl_PointCoord - 0.5;
    float r = length(c);
    float dotShape = smoothstep(0.5, 0.05, r);
    float spikes = max(
        smoothstep(0.07, 0.0, abs(c.x)) * smoothstep(0.5, 0.0, abs(c.y)),
        smoothstep(0.07, 0.0, abs(c.y)) * smoothstep(0.5, 0.0, abs(c.x))
    );
    float starShape = max(smoothstep(0.2, 0.0, r), spikes * 0.7);
    float square = step(max(abs(c.x), abs(c.y)), 0.36);
    float shape = vMix.x * dotShape + vMix.y * starShape + vMix.z * square;

    float alpha = shape * (vLight + vFlare) * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(mix(vColor, uPingColor, min(vFlare, 1.0)), min(alpha, 1.0));
}
`;

/** Colours per theme. Dark: light specks, added. Light: ink specks on paper. */
const THEMES = {
    dark: {
        sea: "#9CC9D6",
        star: "#FFFFFF",
        pixel: "#DC105F",
        pixel2: "#FFC030",
        ping: "#FFC030",
        opacity: 0.85,
        blending: AdditiveBlending,
    },
    light: {
        sea: "#301770",
        star: "#0A090B",
        pixel: "#DC105F",
        pixel2: "#301770",
        ping: "#DC105F",
        opacity: 0.55,
        blending: NormalBlending,
    },
};

/**
 * @param {object} [options]
 * @param {number} [options.count]
 * @param {[number, number]} [options.x] range
 * @param {[number, number]} [options.y] range (below the squids at y = 0)
 * @param {[number, number]} [options.z] range; the sea current wraps inside it
 * @param {number} [options.grid] pixel grid step (world units)
 * @param {() => number} [options.random] injectable for tests
 */
function createAbyssField({
    count = 2200,
    x = [-90, 90],
    y = [-30, -2],
    z = [-70, 260],
    grid = 4,
    size = 1.6,
    random = Math.random,
} = {}) {
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
        positions[i * 3] = x[0] + random() * (x[1] - x[0]);
        positions[i * 3 + 1] = y[0] + random() * (y[1] - y[0]);
        positions[i * 3 + 2] = z[0] + random() * (z[1] - z[0]);
        seeds[i * 3] = random();
        seeds[i * 3 + 1] = random();
        seeds[i * 3 + 2] = random();
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("aSeed", new BufferAttribute(seeds, 3));
    geometry.computeBoundingSphere();
    // The sea current moves specks along z inside the range; grow the sphere so culling never drops the field.
    geometry.boundingSphere.radius += grid * 2;

    const uniforms = {
        uTime: { value: 0 },
        uDepth: { value: 0 },
        uSize: { value: size },
        uPixelRatio: { value: 1 },
        uGrid: { value: grid },
        uZRange: { value: [z[0], z[1] - z[0]] },
        uPings: { value: Array.from({ length: MAX_PINGS }, () => new Vector4(0, 0, 0, 0)) },
        uColorSea: { value: new Color() },
        uColorStar: { value: new Color() },
        uColorPixel: { value: new Color() },
        uColorPixel2: { value: new Color() },
        uPingColor: { value: new Color() },
        uOpacity: { value: 1 },
    };

    const material = new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms,
        transparent: true,
        depthWrite: false,
    });

    const points = new Points(geometry, material);
    points.name = "abyss-field";
    points.renderOrder = -2;

    function setTheme(name) {
        const theme = THEMES[name] ?? THEMES.dark;
        uniforms.uColorSea.value.set(theme.sea);
        uniforms.uColorStar.value.set(theme.star);
        uniforms.uColorPixel.value.set(theme.pixel);
        uniforms.uColorPixel2.value.set(theme.pixel2);
        uniforms.uPingColor.value.set(theme.ping);
        uniforms.uOpacity.value = theme.opacity;
        material.blending = theme.blending;
    }
    setTheme("dark");

    return {
        points,
        uniforms,
        setTheme,
        dispose() {
            geometry.dispose();
            material.dispose();
        },
    };
}

export { createAbyssField, MAX_PINGS, THEMES };
