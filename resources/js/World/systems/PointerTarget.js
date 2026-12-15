import { Plane, Raycaster, Vector2, Vector3 } from "three";

// Resting spot before any input, as fractions of the viewport: upper-left,
// in the open band above the page content.
const PARK = { x: 0.25, y: 0.2 };

/**
 * Where the pointer (desktop) or the last touch point (touch devices,
 * including touches that scroll the page) is, in the world: the point the
 * school of squids chases and circles. The canvas sits behind the page
 * content, so every listener goes on the document and is passive: the page
 * keeps scrolling normally.
 *
 * The target is stored in screen coordinates and re-projected each tick onto
 * the y = 0 plane (the squids' plane), so it follows the cursor while the
 * camera scrolls.
 */
class PointerTarget {
    /**
     * @param {object} options
     * @param {import('three').PerspectiveCamera} options.camera
     * @param {() => { left: number, top: number, width: number, height: number }} options.getRect
     *   canvas rect in client coordinates
     * @param {AbortSignal} options.signal
     * @param {"fine"|"coarse"} [options.mode]
     * @param {() => void} [options.onChange] called after an input event (render when the loop is idle)
     * @param {Document} [options.doc]
     */
    constructor({ camera, getRect, signal, mode = "fine", onChange = () => {}, doc = document }) {
        this.camera = camera;
        this.getRect = getRect;
        this.onChange = onChange;

        this.screen = null; // { x, y } client coordinates of the target
        /** Held: input is ignored and the target stays at its spot on screen (lab decoupler). */
        this.held = false;
        this.target = new Vector3(0, 0, 0); // world point; read by the level
        this.touched = false;
        /** Where it rests before any input; a level may move it (config.pointerPark). */
        this.parkSpot = { ...PARK };

        this._plane = new Plane(new Vector3(0, 1, 0), 0);
        this._ray = new Raycaster();
        this._ndc = new Vector2();

        doc.addEventListener(
            "pointermove",
            (event) => {
                if (this.mode !== "fine" || event.pointerType === "touch") return;
                this.setScreenTarget(event.clientX, event.clientY);
            },
            { passive: true, signal }
        );

        // Touch events keep firing while the browser scrolls (pointer events get
        // cancelled), so the school follows the finger even during a scroll.
        const onTouch = (event) => {
            const touch = event.touches?.[0];
            if (!touch) return;
            this.setScreenTarget(touch.clientX, touch.clientY);
        };
        doc.addEventListener("touchstart", onTouch, { passive: true, signal });
        doc.addEventListener("touchmove", onTouch, { passive: true, signal });

        this.setMode(mode);
    }

    /** @param {"fine"|"coarse"} mode */
    setMode(mode) {
        if (mode === this.mode) return;
        this.mode = mode;
        if (!this.touched) this.park();
    }

    /** Aim at a point on screen (client coordinates). */
    setScreenTarget(x, y) {
        if (this.held) return;
        this.touched = true;
        this.#aim(x, y);
    }

    /**
     * Move the target by (dx, dy) screen pixels, held or not (the lab's
     * W A S D while the jelly is held). Stays inside the canvas.
     */
    moveScreenBy(dx, dy) {
        if (!this.screen) return;
        const { left, top, width, height } = this.getRect();
        const x = Math.min(left + width, Math.max(left, this.screen.x + dx));
        const y = Math.min(top + height, Math.max(top, this.screen.y + dy));
        this.touched = true;
        this.#aim(x, y);
    }

    #aim(x, y) {
        this.screen = { x, y };
        this.tick(); // the loop may be stopped
        this.onChange();
    }

    /** Rest at the parking spot until the first pointer/touch; then stay at the last one. */
    park() {
        if (this.touched) return;
        const { left, top, width, height } = this.getRect();
        this.#aim(left + width * this.parkSpot.x, top + height * this.parkSpot.y);
    }

    /**
     * Screen point → world point on the y = 0 plane.
     * @returns {Vector3|null}
     */
    project(x, y, out = new Vector3()) {
        const { left, top, width, height } = this.getRect();
        if (!width || !height) return null;
        this._ndc.set(((x - left) / width) * 2 - 1, -((y - top) / height) * 2 + 1);
        this.camera.updateMatrixWorld();
        this._ray.setFromCamera(this._ndc, this.camera);
        return this._ray.ray.intersectPlane(this._plane, out);
    }

    /** Re-project (the camera may have scrolled). */
    tick() {
        if (this.screen) this.project(this.screen.x, this.screen.y, this.target);
    }

    dispose() {}
}

export { PointerTarget, PARK };
