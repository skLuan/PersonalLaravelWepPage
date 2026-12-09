import { AdditiveBlending, Group, Mesh, NormalBlending, PlaneGeometry, ShaderMaterial, Color } from "three";

/**
 * Daylight seen from above (E2, docs/ecosystem.md → Light and time): a few
 * long, soft bands of light lying under the squids, slowly swaying. One shared
 * geometry and material; `setOpacity()` fades them (0 = night). They are always
 * drawn, even at opacity 0, so switching day/night never uploads new GPU
 * objects (the memory tests count them).
 */
const SHAFTS = [
    { x: -38, width: 10, phase: 0.0 },
    { x: -14, width: 16, phase: 1.7 },
    { x: 6, width: 7, phase: 3.1 },
    { x: 24, width: 13, phase: 4.4 },
    { x: 46, width: 9, phase: 5.6 },
];

const vertexShader = /* glsl */ `
varying vec2 vUv;
varying float vWorldX;
void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldX = world.x + world.z * 0.3;
    gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragmentShader = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uTime;
varying vec2 vUv;
varying float vWorldX;
void main() {
    float across = sin(3.14159 * vUv.x);
    float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.6, vUv.y);
    float shimmer = 0.75 + 0.25 * sin(uTime * 0.7 + vUv.y * 9.0 + vWorldX * 0.15);
    float alpha = across * across * along * shimmer * uOpacity;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(uColor, alpha);
}`;

function createLightShafts({ color = "#7fcfff", y = -1, length = 240, angle = -0.5 } = {}) {
    const geometry = new PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2); // lie on the y plane, facing the camera above
    const material = new ShaderMaterial({
        uniforms: {
            uColor: { value: new Color(color) },
            uOpacity: { value: 0 },
            uTime: { value: 0 },
        },
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: NormalBlending,
    });

    const group = new Group();
    group.name = "lightShafts";
    group.position.y = y;
    group.rotation.y = angle;
    const meshes = SHAFTS.map(({ x, width }) => {
        const mesh = new Mesh(geometry, material);
        mesh.scale.set(width, 1, length);
        mesh.position.x = x;
        mesh.frustumCulled = false;
        mesh.renderOrder = -1;
        group.add(mesh);
        return mesh;
    });

    return {
        group,
        material,
        /** Follow the camera over the y plane and sway. */
        update(time, centerX, centerZ) {
            material.uniforms.uTime.value = time;
            group.position.x = centerX;
            group.position.z = centerZ;
            meshes.forEach((mesh, i) => {
                const { x, phase } = SHAFTS[i];
                mesh.position.x = x + Math.sin(time * 0.05 + phase) * 8;
            });
        },
        setOpacity(value) {
            material.uniforms.uOpacity.value = value;
        },
        /** Additive glow on a dark page, normal tint on a light one. */
        setAdditive(additive) {
            const blending = additive ? AdditiveBlending : NormalBlending;
            if (material.blending !== blending) {
                material.blending = blending;
                material.needsUpdate = true;
            }
        },
        dispose() {
            geometry.dispose();
            material.dispose();
        },
    };
}

export { createLightShafts };
