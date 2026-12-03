import { Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import LoaderManager from "../systems/LoaderManager.js";
import { addTentacleAttribute } from "./squidSwim.js";

/**
 * The squid model as one geometry + one material, shared by the whole school.
 *
 * squid_mini2.glb is 50 separate box meshes (one per "voxel" part) that share
 * one material. The 2025 attempt used `gltf.scene.children[0]`, which is a
 * single box, and let Yuka overwrite that box's own transform. Here every part
 * is baked into one geometry (its node transform applied), so each squid is a
 * single Mesh: one draw call, and Yuka can drive its matrix directly.
 *
 * The geometry is centred and scaled so its length along z (Yuka's forward
 * axis) is `length`. `rotateY` turns it if the head points the wrong way.
 * With `tentacles` ({ anchor, reach }, see squidSwim.js) every vertex also
 * gets the weight the swim shader uses to move the arms.
 */

/** @returns {Promise<{ scene: import('three').Object3D }>} */
function loadGLTF(url) {
    return new GLTFLoader(LoaderManager.getManager()).loadAsync(url);
}

/**
 * @param {string} url
 * @param {{ length?: number, rotateY?: number, tentacles?: object | null, load?: (url: string) => Promise<{ scene: import('three').Object3D }> }} [options]
 */
async function loadSquidModel(url, { load = loadGLTF, ...options } = {}) {
    const gltf = await load(url);
    return modelFromScene(gltf.scene, options);
}

/**
 * @param {import('three').Object3D} scene
 * @returns {{ geometry: import('three').BufferGeometry, material: import('three').Material, textures: import('three').Texture[] }}
 */
function modelFromScene(scene, { length = 5, rotateY = 0, tentacles = null } = {}) {
    scene.updateMatrixWorld(true);

    const meshes = [];
    scene.traverse((object) => object.isMesh && meshes.push(object));
    if (!meshes.length) throw new Error("squid model has no meshes");

    const parts = meshes.map((mesh) => mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
    const geometry = mergeGeometries(parts);
    for (const geometryToFree of [...parts, ...meshes.map((mesh) => mesh.geometry)]) geometryToFree.dispose();
    if (!geometry) throw new Error("squid model parts can't be merged (different attributes)");

    // All parts share one material in the file; if not, keep the first and
    // free the rest so nothing leaks.
    const [material, ...others] = [...new Set(meshes.map((mesh) => mesh.material))];
    for (const extra of others) disposeMaterial(extra);

    if (rotateY) geometry.rotateY(rotateY);
    geometry.computeBoundingBox();
    const center = geometry.boundingBox.getCenter(new Vector3());
    const size = geometry.boundingBox.getSize(new Vector3());
    geometry.translate(-center.x, -center.y, -center.z);
    const scale = length / size.z;
    geometry.scale(scale, scale, scale);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    if (tentacles) addTentacleAttribute(geometry, { ...tentacles, length });

    return { geometry, material, textures: texturesOf(material) };
}

function texturesOf(material) {
    return Object.values(material).filter((value) => value?.isTexture);
}

function disposeMaterial(material) {
    for (const texture of texturesOf(material)) disposeTexture(texture);
    material.dispose();
}

/** Frees the GPU texture and, in browsers that decode to ImageBitmap, the bitmap. */
function disposeTexture(texture) {
    texture.dispose();
    texture.source?.data?.close?.();
}

export { loadSquidModel, modelFromScene, disposeTexture };
