import { describe, expect, it } from 'vitest';
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { modelFromScene } from '../../../resources/js/World/components/squidModel.js';
import { fakeSquidGLTF } from './support.js';

const boxOf = (geometry) => new Box3().setFromBufferAttribute(geometry.getAttribute('position'));
const sizeOf = (geometry) => boxOf(geometry).getSize(new Vector3());

describe('modelFromScene', () => {
    it('bakes every part, with its transform, into one geometry', () => {
        const { scene } = fakeSquidGLTF();
        const { geometry } = modelFromScene(scene, { length: 7 });

        expect(geometry.getAttribute('position').count).toBe(3 * 24);
        // Same proportions as the source (1 × 1 × 7), so the parts kept their offsets.
        const size = sizeOf(geometry);
        expect(size.x).toBeCloseTo(1);
        expect(size.z).toBeCloseTo(7);
    });

    it('centres the model and scales its length (z) to `length`', () => {
        const { scene } = fakeSquidGLTF();
        const { geometry } = modelFromScene(scene, { length: 3.5 });

        expect(sizeOf(geometry).z).toBeCloseTo(3.5);
        expect(sizeOf(geometry).x).toBeCloseTo(0.5);
        expect(boxOf(geometry).getCenter(new Vector3()).length()).toBeCloseTo(0);
    });

    it('can turn the model before measuring it', () => {
        const { scene } = fakeSquidGLTF();
        const { geometry } = modelFromScene(scene, { length: 7, rotateY: Math.PI / 2 });

        // After a quarter turn the long side lies along x, and z (1) is scaled to 7.
        expect(sizeOf(geometry).z).toBeCloseTo(7);
        expect(sizeOf(geometry).x).toBeCloseTo(49);
    });

    it('frees the source geometries and returns the shared material and its textures', () => {
        const { scene, material, map } = fakeSquidGLTF();
        const sources = [];
        scene.traverse((object) => object.isMesh && sources.push(object.geometry));
        let freed = 0;
        sources.forEach((geometry) => geometry.addEventListener('dispose', () => freed++));

        const model = modelFromScene(scene);

        expect(freed).toBe(sources.length);
        expect(model.material).toBe(material);
        expect(model.textures).toEqual([map]);
    });

    it('keeps the first material and frees any others', () => {
        const scene = new Group();
        const first = new MeshStandardMaterial();
        const second = new MeshStandardMaterial();
        let secondFreed = false;
        second.addEventListener('dispose', () => (secondFreed = true));
        scene.add(new Mesh(new BoxGeometry(), first), new Mesh(new BoxGeometry(), second));

        expect(modelFromScene(scene).material).toBe(first);
        expect(secondFreed).toBe(true);
    });

    it('adds tentacle weights only when asked: 0 on the front, > 0 behind the anchor', () => {
        expect(modelFromScene(fakeSquidGLTF().scene, { length: 7 }).geometry.getAttribute('aTentacle')).toBeUndefined();

        // The fake is 7 long, centred: boxes at z -3.5..-2.5, -1.5..-0.5 and 2.5..3.5.
        const { geometry } = modelFromScene(fakeSquidGLTF().scene, {
            length: 7,
            tentacles: { anchor: { x: 0, y: 0, z: -0.1 }, reach: 0.4 },
        });
        const position = geometry.getAttribute('position');
        const tentacle = geometry.getAttribute('aTentacle');
        expect(tentacle.count).toBe(position.count);

        const weights = (test) =>
            [...Array(position.count).keys()].filter((i) => test(position.getZ(i))).map((i) => tentacle.getX(i));
        expect(Math.max(...weights((z) => z > 0))).toBe(0);
        expect(Math.max(...weights((z) => z < -3))).toBeGreaterThan(0.5);
        for (let i = 0; i < tentacle.count; i++) {
            expect(tentacle.getX(i)).toBeGreaterThanOrEqual(0);
            expect(tentacle.getX(i)).toBeLessThanOrEqual(1);
        }
    });

    it('rejects a scene without meshes', () => {
        expect(() => modelFromScene(new Group())).toThrow(/no meshes/);
    });
});
