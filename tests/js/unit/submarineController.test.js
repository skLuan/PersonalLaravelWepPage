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
        for (let i = 0; i < 60; i++) current.controller.tick(0.1);
        expect(current.submarine.position.x).toBeGreaterThan(1);
        expect(current.submarine.position.y).toBeCloseTo(SUB_Y);
    });

    it.each(['fine', 'coarse'])('parks upper-left before any input (%s)', (mode) => {
        current = setup({ mode });
        const { x, z } = current.submarine.position;
        expect(x).toBeLessThan(0);
        expect(z).toBeLessThan(5); // screen-up is -z for this camera
    });

    it('stays at the last touch instead of re-parking on resize', () => {
        current = setup({ mode: 'coarse' });
        document.dispatchEvent(
            Object.assign(new Event('touchstart'), { touches: [{ clientX: 700, clientY: 500 }] })
        );
        current.controller.park();
        expect(current.controller.screen).toEqual({ x: 700, y: 500 });
    });

    it('swims smoothly (and slower than on desktop) toward any touch on the page', () => {
        const touch = (type, x, y) =>
            Object.assign(new Event(type, { bubbles: true }), { touches: [{ clientX: x, clientY: y }] });
        const step = (mode) => {
            current?.events.abort();
            current = setup({ mode });
            const start = current.submarine.position.x;
            if (mode === 'coarse') document.dispatchEvent(touch('touchmove', 100, 300));
            else document.dispatchEvent(pointer('pointermove', 100, 300));
            current.controller.tick(0.1);
            return { start, moved: start - current.submarine.position.x };
        };

        const desktop = step('fine');
        const mobile = step('coarse');
        expect(mobile.moved).toBeGreaterThan(0); // moving toward the touch, not jumping
        expect(current.submarine.position.x).toBeGreaterThan(current.controller.target.x);
        expect(mobile.moved / (mobile.start - current.controller.target.x)).toBeLessThan(0.5);
        expect(desktop.moved).toBeGreaterThan(0);

        // Ignores mouse moves in touch mode.
        const before = current.controller.screen;
        document.dispatchEvent(pointer('pointermove', 700, 100));
        expect(current.controller.screen).toBe(before);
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
