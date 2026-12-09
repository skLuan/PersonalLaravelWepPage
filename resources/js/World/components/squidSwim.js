import { BufferAttribute, Color } from "three";

/**
 * Tentacles that move like they're in water, without a rig.
 *
 * squid_mini2.glb has no bones or animations, so the arms are bent in the
 * vertex shader instead:
 * - addTentacleAttribute() gives every vertex, once, a weight (0 on the
 *   mantle and head, 1 at the arm tips) and its angle around the body axis.
 * - addSwimToMaterial() patches the shared material so each vertex moves by a
 *   smooth function of that weight and angle. Neighbouring boxes get almost
 *   the same offset, so the voxel parts stay joined.
 *
 * Normals aren't recomputed: the offsets are small and the boxes flat-shaded,
 * so the lighting barely changes.
 */

const smooth = (edge0, edge1, x) => {
    const t = Math.min(Math.max((x - edge0) / (edge1 - edge0), 0), 1);
    return t * t * (3 - 2 * t);
};

/**
 * Adds `aTentacle` (vec2: weight, angle) to a geometry that is already centred
 * and scaled (see squidModel.js). `anchor` (where the arms start, on the body
 * axis) and `reach` (anchor → longest tip) are fractions of `length`.
 *
 * @param {import('three').BufferGeometry} geometry
 * @param {{ anchor: {x: number, y: number, z: number}, reach: number, length: number }} options
 */
function addTentacleAttribute(geometry, { anchor, reach, length }) {
    const position = geometry.getAttribute("position");
    const ax = anchor.x * length;
    const ay = anchor.y * length;
    const az = anchor.z * length;
    const r = reach * length;
    // Arms trail behind the head (−z); the mantle in front stays rigid.
    const fade = 0.05 * length;
    const data = new Float32Array(position.count * 2);

    for (let i = 0; i < position.count; i++) {
        const dx = position.getX(i) - ax;
        const dy = position.getY(i) - ay;
        const dz = position.getZ(i) - az;
        const distance = Math.hypot(dx, dy, dz);
        data[i * 2] = smooth(0.15 * r, r, distance) * smooth(fade, -fade, dz);
        data[i * 2 + 1] = Math.atan2(dy, dx);
    }

    geometry.setAttribute("aTentacle", new BufferAttribute(data, 2));
    return geometry;
}

// Only whole multiples of the angle (and its cos/sin) are used, so the jump
// from +π to −π in atan2 leaves no seam.
const DECLARATIONS = /* glsl */ `
attribute vec2 aTentacle;
uniform float uTime;
uniform float uPhase;
uniform float uSwim;
uniform float uAmp;
uniform float uTrail;
`;

// Sonar contact glow (PortfolioLevel): each squid writes its own uGlow (0..1)
// before it is drawn, like uPhase. 0 on every other level, so no change there.
const GLOW_DECLARATIONS = /* glsl */ `
uniform float uGlow;
uniform vec3 uGlowColor;
`;

const GLOW = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += uGlowColor * uGlow;
`;

const DEFORM = /* glsl */ `
#include <begin_vertex>
{
    float w = aTentacle.x;
    float ang = aTentacle.y;
    float w2 = w * w;
    vec2 radial = vec2(cos(ang), sin(ang));
    vec2 side = vec2(-radial.y, radial.x);
    // Faster swimming beats faster; the wave runs from the base to the tip.
    float t = uTime * mix(1.6, 3.2, uSwim) + uPhase;
    float pulse = sin(t - w * 4.0 + ang * 2.0);
    float sway = sin(t * 1.3 - w * 5.0 + ang * 3.0);
    float amp = uAmp * (1.0 - 0.4 * uSwim);
    // Arms open and close (a jet stroke) and sway sideways.
    transformed.xy += radial * pulse * w2 * amp + side * sway * w2 * amp * 0.6;
    transformed.z += pulse * w2 * amp * 0.5;
    // At speed they stream back and close in toward the body.
    transformed.z -= uSwim * w * uTrail;
    transformed.xy -= radial * uSwim * w2 * uTrail * 0.6;
}
`;

/**
 * Patches `material` (shared by the school) and returns its uniforms. The
 * level advances `uTime`; each squid writes its own `uPhase`/`uSwim` just
 * before it is drawn (see squid.js).
 *
 * @param {import('three').Material} material
 * @param {{ amplitude?: number, trail?: number }} [options] world units
 */
function addSwimToMaterial(material, { amplitude = 0.25, trail = 0.7 } = {}) {
    const uniforms = {
        uTime: { value: 0 },
        uPhase: { value: 0 },
        uSwim: { value: 0 },
        uAmp: { value: amplitude },
        uTrail: { value: trail },
        uGlow: { value: 0 },
        uGlowColor: { value: new Color("#FFC030") },
    };

    material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
            .replace("#include <common>", `#include <common>\n${DECLARATIONS}`)
            .replace("#include <begin_vertex>", DEFORM);
        shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", `#include <common>
${GLOW_DECLARATIONS}`)
            .replace("#include <emissivemap_fragment>", GLOW);
    };
    material.customProgramCacheKey = () => "squid-swim";
    material.needsUpdate = true;

    return uniforms;
}

export { addTentacleAttribute, addSwimToMaterial };
