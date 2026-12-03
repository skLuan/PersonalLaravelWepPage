import { afterEach, describe, expect, it } from 'vitest';
import { Group, PerspectiveCamera } from 'three';
import { SubmarineController, SUB_Y } from '../../../resources/js/World/systems/SubmarineController.js';
import { createSubmarine } from '../../../resources/js/World/components/submarine.js';

const RECT = { left: 0, top: 0, width: 800, height: 600 };

function setup({ mode = 'fine', camZ = 5 } = {}) {
    const camera = new PerspectiveCamera(40, RECT.width / RECT.height, 0.1, 1000);
    camera.position.set(0, 120, camZ);
    camera.lookAt(0, 0, camZ);
    camera.updateMatrixWorld();
    const events = new AbortController();
    const submarine = new Group();
    const controller = new SubmarineController({
        camera,
        submarine,
        getRect: () => RECT,
        signal: events.signal,
        mode,
    });
    return { camera, submarine, controller, events };
}

const pointer = (type, x, y, extra = {}) =>
    Object.assign(new Event(type, { bubbles: true }), { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', ...extra });

let current;
afterEach(() => {
    current?.events.abort();
    current?.controller.dispose();
    current = null;
});

describe('SubmarineController', () => {
    it('projects the screen centre onto the sub plane under the camera', () => {
        current = setup({ camZ: 5 });
        const point = current.controller.project(400, 300);
        expect(point.x).toBeCloseTo(0);
        expect(point.y).toBeCloseTo(SUB_Y);
        expect(point.z).toBeCloseTo(5, 1);
    });

    it('follows the mouse on desktop', () => {
        current = setup();
        document.dispatchEvent(pointer('pointermove', 600, 300));
        current.controller.tick(0);
        expect(current.submarine.position.x).toBeGreaterThan(1);
        expect(current.submarine.position.y).toBeCloseTo(SUB_Y);
    });

    it('parks in the bottom-right corner in touch mode', () => {
        current = setup({ mode: 'coarse' });
        const { x, z } = current.submarine.position;
        expect(x).toBeGreaterThan(0);
        expect(z).toBeGreaterThan(5); // screen-down is +z for this camera
        expect(document.querySelector('.submarine-handle')).not.toBeNull();
    });

    it('drags the sub with the handle and ignores mouse moves in touch mode', () => {
        current = setup({ mode: 'coarse' });
        const handle = current.controller.handle;
        document.dispatchEvent(pointer('pointermove', 100, 100));
        const parkedX = current.submarine.position.x;
        expect(parkedX).toBeGreaterThan(0);

        handle.dispatchEvent(pointer('pointerdown', 680, 510, { pointerType: 'touch' }));
        handle.dispatchEvent(pointer('pointermove', 200, 300, { pointerType: 'touch' }));
        expect(current.submarine.position.x).toBeLessThan(0);
        handle.dispatchEvent(pointer('pointerup', 200, 300, { pointerType: 'touch' }));
        expect(current.controller.dragging).toBe(false);
    });

    it('removes the handle on dispose', () => {
        current = setup({ mode: 'coarse' });
        current.controller.dispose();
        expect(document.querySelector('.submarine-handle')).toBeNull();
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
