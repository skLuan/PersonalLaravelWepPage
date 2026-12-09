import {
    AdditiveBlending,
    Color,
    Group,
    IcosahedronGeometry,
    InstancedMesh,
    Mesh,
    MeshBasicMaterial,
    Object3D,
} from "three";

/** Placeholder looks for the ecosystem's food sources (the real art comes in E3–E5). */
const LOOKS = {
    avatar: { color: "#fff2b0", size: 1.4, opacity: 0.95 },
    plant: { color: "#35e0c2", size: 2.2, opacity: 0.85 },
    predator: { color: "#ff2a3d", size: 1.6, opacity: 0.9 },
    drift: { color: "#cfe8ff", size: 0.9, opacity: 0.6 },
};

/**
 * Glowing dots for every food source of an Ecosystem: one InstancedMesh per
 * kind (fixed capacity, so nothing is created per frame), sized by how much
 * food is left. One shared geometry; all GPU objects freed by dispose().
 *
 * @param {object} [options]
 * @param {Record<string, number>} [options.capacity] instances per kind
 * @param {number} [options.y] height of the dots
 */
function createSourceMarkers({ capacity = { plant: 24, predator: 24, drift: 24 }, y = 0.5, showAvatar = true } = {}) {
    const group = new Group();
    group.name = "ecosystem-sources";
    const geometry = new IcosahedronGeometry(1, 1);
    const materials = [];
    const material = (kind) => {
        const { color, opacity } = LOOKS[kind];
        const m = new MeshBasicMaterial({
            color: new Color(color),
            transparent: true,
            opacity,
            blending: AdditiveBlending,
            depthWrite: false,
        });
        materials.push(m);
        return m;
    };

    const meshes = {};
    for (const [kind, count] of Object.entries(capacity)) {
        const mesh = new InstancedMesh(geometry, material(kind), count);
        mesh.name = `sources:${kind}`;
        mesh.count = 0;
        mesh.frustumCulled = false; // instances spread far beyond the base sphere
        meshes[kind] = mesh;
        group.add(mesh);
    }
    const avatar = new Mesh(geometry, material("avatar"));
    avatar.name = "sources:avatar";
    avatar.visible = showAvatar; // off when the world's comb jelly shows the avatar
    group.add(avatar);

    const dummy = new Object3D();
    const filled = {};

    return {
        group,
        /** Place every marker from the ecosystem's sources. */
        update(sources) {
            for (const kind of Object.keys(meshes)) filled[kind] = 0;
            for (const source of sources) {
                if (!LOOKS[source.kind]) continue; // pellets: the sub's own meshes show them
                const fullness = source.capacity > 0 ? source.amount / source.capacity : 0;
                const scale = LOOKS[source.kind].size * (0.35 + 0.65 * fullness);
                if (source.kind === "avatar") {
                    avatar.position.set(source.x, y, source.z);
                    avatar.scale.setScalar(LOOKS.avatar.size * (0.7 + 0.3 * fullness));
                    continue;
                }
                const mesh = meshes[source.kind];
                if (!mesh || filled[source.kind] >= mesh.instanceMatrix.count) continue;
                dummy.position.set(source.x, y, source.z);
                dummy.scale.setScalar(scale);
                dummy.updateMatrix();
                mesh.setMatrixAt(filled[source.kind]++, dummy.matrix);
            }
            for (const [kind, mesh] of Object.entries(meshes)) {
                mesh.count = filled[kind];
                mesh.instanceMatrix.needsUpdate = true;
            }
        },
        dispose() {
            group.removeFromParent();
            for (const mesh of Object.values(meshes)) mesh.dispose();
            geometry.dispose();
            for (const m of materials) m.dispose();
        },
    };
}

export { createSourceMarkers, LOOKS };
