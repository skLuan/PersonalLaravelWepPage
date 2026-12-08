import { afterEach, describe, expect, it } from 'vitest';
import { Group, PerspectiveCamera } from 'three';
import { PointerTarget } from '../../../resources/js/World/systems/PointerTarget.js';
import { SubmarinePatrol, SUB_Y } from '../../../resources/js/World/systems/SubmarinePatrol.js';
import { createSubmarine } from '../../../resources/js/World/components/submarine.js';

const RECT = { left: 0, top: 0, width: 800, height: 600 };

function setup({ mode = 'fine', camZ = 5 } = {}) {
    const camera = new PerspectiveCamera(40, RECT.width / RECT.height, 0.1, 1000);
    camera.position.set(0, 120, camZ);
    camera.lookAt(0, 0, camZ);
    camera.updateMatrixWorld();
    const events = new AbortController();
    const pointer = new PointerTarget({ camera, getRect: () => RECT, signal: events.signal, mode });
    return { camera, pointer, events };
}

const mouse = (type, x, y, extra = {}) =>
    Object.assign(new Event(type, { bubbles: true }), { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', ...extra });

let current;
afterEach(() => {
    current?.events.abort();
    current = null;
});

describe('PointerTarget', () => {
    it('projects the screen centre onto the squids plane under the camera', () => {
        current = setup({ camZ: 5 });
        const point = current.pointer.project(400, 300);
        expect(point.x).toBeCloseTo(0);
        expect(point.y).toBeCloseTo(0);
        expect(point.z).toBeCloseTo(5, 1);
    });

    it('tracks the mouse on desktop, right away', () => {
        current = setup();
        document.dispatchEvent(mouse('pointermove', 600, 300));
        expect(current.pointer.target.x).toBeGreaterThan(1);
        expect(current.pointer.target.y).toBeCloseTo(0);
    });

    it('keeps the target under the cursor when the camera scrolls', () => {
        current = setup({ camZ: 0 });
        document.dispatchEvent(mouse('pointermove', 400, 300));
        const before = current.pointer.target.z;
        current.camera.position.z += 10;
        current.pointer.tick();
        expect(current.pointer.target.z - before).toBeCloseTo(10, 1);
    });

    it.each(['fine', 'coarse'])('parks upper-left before any input (%s)', (mode) => {
        current = setup({ mode });
        const { x, z } = current.pointer.target;
        expect(x).toBeLessThan(0);
        expect(z).toBeLessThan(5); // screen-up is -z for this camera
    });

    it('stays at the last touch instead of re-parking on resize', () => {
        current = setup({ mode: 'coarse' });
        document.dispatchEvent(Object.assign(new Event('touchstart'), { touches: [{ clientX: 700, clientY: 500 }] }));
        current.pointer.park();
        expect(current.pointer.screen).toEqual({ x: 700, y: 500 });
    });

    it('follows touches (also while scrolling) and ignores the mouse in touch mode', () => {
        current = setup({ mode: 'coarse' });
        document.dispatchEvent(
            Object.assign(new Event('touchmove', { bubbles: true }), { touches: [{ clientX: 100, clientY: 300 }] })
        );
        expect(current.pointer.target.x).toBeLessThan(0);

        const before = current.pointer.screen;
        document.dispatchEvent(mouse('pointermove', 700, 100));
        expect(current.pointer.screen).toBe(before);
    });
});

describe('SubmarinePatrol', () => {
    const square = [
        { x: 0, y: 0, z: 0 },
        { x: 30, y: 0, z: 0 },
        { x: 30, y: 0, z: 30 },
        { x: 0, y: 0, z: 30 },
    ];

    it('appears on the path and loops it forever at its own height', () => {
        const mesh = new Group();
        const patrol = new SubmarinePatrol(mesh);
        patrol.setWaypoints(square);
        expect(mesh.position.y).toBe(SUB_Y);

        let laps = 0;
        let lastIndex = 0;
        let moved = 0;
        for (let i = 0; i < 60 * 120; i++) {
            const before = mesh.position.clone();
            patrol.tick(1 / 60);
            moved += before.distanceTo(mesh.position);
            const index = patrol.path._index;
            if (index < lastIndex) laps++;
            lastIndex = index;
            expect(mesh.position.y).toBe(SUB_Y);
            expect(mesh.position.x).toBeGreaterThan(-10);
            expect(mesh.position.x).toBeLessThan(40);
        }
        expect(laps).toBeGreaterThanOrEqual(1);
        expect(moved).toBeGreaterThan(100);
    });

    it('stays put with no waypoints and takes a new loop in place', () => {
        const mesh = new Group();
        const patrol = new SubmarinePatrol(mesh);
        patrol.tick(0.1);
        expect(mesh.position.length()).toBe(0);

        patrol.setWaypoints(square);
        patrol.setWaypoints(square.slice(0, 3));
        expect(patrol.path._waypoints).toHaveLength(3);
    });
});

describe('createSubmarine', () => {
    it('builds a group and disposes idempotently', () => {
        const sub = createSubmarine();
        expect(sub.children.length).toBeGreaterThan(0);
        sub.dispose();
        expect(() => sub.dispose()).not.toThrow();
    });
});
