import {
    AdditiveBlending,
    BoxGeometry,
    CanvasTexture,
    CapsuleGeometry,
    Color,
    CylinderGeometry,
    Group,
    Mesh,
    MeshStandardMaterial,
    SRGBColorSpace,
    Sprite,
    SpriteMaterial,
} from "three";

/**
 * Procedural submarine (no model file needed): a capsule hull along +Z, a
 * conning tower on top, tail fins and a propeller hub at the back.
 *
 * @param {object} [options]
 * @param {string|number} [options.color]
 * @param {number} [options.length] hull length (world units)
 * @returns {Group & { propeller: Group, dispose: () => void }}
 */
function createSubmarine({ color = "#f2c230", length = 6 } = {}) {
    const radius = length * 0.16;
    const body = new MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.3 });
    const dark = new MeshStandardMaterial({ color: "#333844", roughness: 0.6, metalness: 0.5 });

    const group = new Group();
    group.name = "submarine";

    const hull = new Mesh(new CapsuleGeometry(radius, length - radius * 2, 6, 16), body);
    hull.rotation.x = Math.PI / 2; // capsule axis is Y → lay it along Z
    group.add(hull);

    const tower = new Mesh(new CylinderGeometry(radius * 0.45, radius * 0.55, radius * 1.2, 12), body);
    tower.position.set(0, radius * 1.2, length * 0.1);
    group.add(tower);

    const finH = new Mesh(new BoxGeometry(radius * 2.6, radius * 0.12, radius * 0.7), dark);
    finH.position.z = -length * 0.42;
    const finV = new Mesh(new BoxGeometry(radius * 0.12, radius * 1.8, radius * 0.7), dark);
    finV.position.z = -length * 0.42;
    group.add(finH, finV);

    const propeller = new Group();
    propeller.position.z = -length / 2 - radius * 0.1;
    const blade = new BoxGeometry(radius * 1.4, radius * 0.25, radius * 0.08);
    for (let i = 0; i < 3; i++) {
        const mesh = new Mesh(blade, dark);
        mesh.rotation.z = (i * Math.PI * 2) / 3;
        propeller.add(mesh);
    }
    group.add(propeller);
    group.propeller = propeller;

    // Halo: a soft additive glow that always faces the camera.
    const haloTexture = createHaloTexture(color);
    const haloMaterial = new SpriteMaterial({
        map: haloTexture,
        blending: AdditiveBlending,
        depthWrite: false,
        transparent: true,
    });
    const halo = new Sprite(haloMaterial);
    halo.scale.setScalar(length * 2.4);
    halo.renderOrder = -1;
    group.add(halo);
    group.halo = halo;

    let disposed = false;
    group.dispose = () => {
        if (disposed) return;
        disposed = true;
        group.traverse((object) => object.geometry?.dispose?.());
        body.dispose();
        dark.dispose();
        haloMaterial.dispose();
        haloTexture?.dispose();
    };
    return group;
}

/**
 * Radial gradient on a canvas; null where 2D canvas isn't available (tests).
 * @returns {CanvasTexture|null}
 */
function createHaloTexture(color, size = 128) {
    const canvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
    const ctx = canvas?.getContext?.("2d");
    if (!ctx) return null;
    canvas.width = canvas.height = size;
    const c = new Color(color);
    const rgb = `${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}`;
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, `rgba(${rgb}, 0.55)`);
    gradient.addColorStop(0.4, `rgba(${rgb}, 0.2)`);
    gradient.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    return texture;
}

export { createSubmarine };
