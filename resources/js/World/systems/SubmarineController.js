import { Plane, Raycaster, Vector2, Vector3 } from "three";

const SUB_Y = 8;
const FOLLOW_RATE = 2.5; // 1/s, exponential smoothing (was 6: it chased the cursor too fast)
const TURN_RATE = 4;
const PARK_MARGIN = 0.15; // fraction of the viewport from the bottom-right corner

/**
 * Moves the submarine under the pointer (desktop) or lets the user drag it
 * from a parked corner through a DOM handle (touch). The canvas sits behind
 * the page content, so every listener goes on document/window or the handle.
 *
 * The target is stored in screen coordinates and re-projected each tick, so
 * the sub stays under the cursor/finger while the camera scrolls.
 */
class SubmarineController {
    /**
     * @param {object} options
     * @param {import('three').PerspectiveCamera} options.camera
     * @param {import('three').Object3D} options.submarine
     * @param {() => { left: number, top: number, width: number, height: number }} options.getRect
     *   canvas rect in client coordinates
     * @param {AbortSignal} options.signal
     * @param {"fine"|"coarse"} [options.mode]
     * @param {() => boolean} [options.reducedMotion]
     * @param {() => void} [options.onChange] called after a pointer event (render when the loop is idle)
     * @param {Document} [options.doc]
     */
    constructor({ camera, submarine, getRect, signal, mode = "fine", reducedMotion = () => false, onChange = () => {}, doc = document }) {
        this.camera = camera;
        this.submarine = submarine;
        this.getRect = getRect;
        this.signal = signal;
        this.reducedMotion = reducedMotion;
        this.onChange = onChange;
        this.doc = doc;
        this.y = SUB_Y;

        this.screen = null; // { x, y } client coordinates of the target
        this.target = new Vector3(0, SUB_Y, 0);
        this.placed = false;
        this.dragging = false;
        this.handle = null;

        this._plane = new Plane(new Vector3(0, 1, 0), -SUB_Y);
        this._ray = new Raycaster();
        this._ndc = new Vector2();
        this._point = new Vector3();

        doc.addEventListener(
            "pointermove",
            (event) => {
                if (this.mode !== "fine" || event.pointerType === "touch") return;
                this.setScreenTarget(event.clientX, event.clientY);
            },
            { passive: true, signal }
        );

        this.setMode(mode);
    }

    /** @param {"fine"|"coarse"} mode */
    setMode(mode) {
        if (mode === this.mode) return;
        this.mode = mode;
        if (mode === "coarse") {
            this.#createHandle();
            this.park();
        } else {
            this.#removeHandle();
        }
    }

    /** Aim at a point on screen (client coordinates). */
    setScreenTarget(x, y) {
        this.screen = { x, y };
        this.#refresh();
    }

    /** Touch mode: rest in the bottom-right corner of the canvas. */
    park() {
        if (this.mode !== "coarse") return;
        const { left, top, width, height } = this.getRect();
        this.setScreenTarget(left + width * (1 - PARK_MARGIN), top + height * (1 - PARK_MARGIN));
    }

    /**
     * Screen point → world point on the y = SUB_Y plane.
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

    tick(delta) {
        if (this.screen && this.project(this.screen.x, this.screen.y, this._point)) {
            this.target.copy(this._point);
        }
        const sub = this.submarine;
        const instant = !this.placed || this.reducedMotion() || delta <= 0;
        const dx = this.target.x - sub.position.x;
        const dz = this.target.z - sub.position.z;

        if (instant) {
            sub.position.copy(this.target);
            this.placed = true;
        } else {
            const t = 1 - Math.exp(-delta * FOLLOW_RATE);
            sub.position.x += dx * t;
            sub.position.z += dz * t;
            sub.position.y = this.y;

            const speed = Math.hypot(dx, dz);
            if (speed > 0.05) {
                const yaw = Math.atan2(dx, dz);
                let diff = yaw - sub.rotation.y;
                diff = Math.atan2(Math.sin(diff), Math.cos(diff));
                sub.rotation.y += diff * (1 - Math.exp(-delta * TURN_RATE));
            }
            // Bank into turns and spin the propeller with speed.
            sub.rotation.z = Math.max(-0.4, Math.min(0.4, -dx * 0.05));
            if (sub.propeller) sub.propeller.rotation.z += delta * (2 + speed * 2);
        }
        this.syncHandle();
    }

    /** Touch mode: keep the DOM handle over the projected sub. */
    syncHandle() {
        if (!this.handle) return;
        const { left, top, width, height } = this.getRect();
        const p = this._point.copy(this.submarine.position).project(this.camera);
        const x = left + ((p.x + 1) / 2) * width;
        const y = top + ((1 - p.y) / 2) * height;
        this.handle.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    }

    dispose() {
        this.#removeHandle();
    }

    #refresh() {
        if (this.reducedMotion() || this.dragging || !this.placed) {
            // The loop may be stopped: apply immediately.
            this.tick(0);
        }
        this.onChange();
    }

    #createHandle() {
        if (this.handle) return;
        const handle = this.doc.createElement("button");
        handle.type = "button";
        handle.className = "submarine-handle";
        handle.setAttribute("aria-label", "Submarino");
        const signal = this.signal;

        handle.addEventListener(
            "pointerdown",
            (event) => {
                event.preventDefault();
                this.dragging = true;
                handle.setPointerCapture?.(event.pointerId);
                this.setScreenTarget(event.clientX, event.clientY);
            },
            { signal }
        );
        handle.addEventListener(
            "pointermove",
            (event) => {
                if (!this.dragging) return;
                this.setScreenTarget(event.clientX, event.clientY);
            },
            { signal }
        );
        const release = (event) => {
            if (!this.dragging) return;
            this.dragging = false;
            handle.releasePointerCapture?.(event.pointerId);
        };
        handle.addEventListener("pointerup", release, { signal });
        handle.addEventListener("pointercancel", release, { signal });

        this.doc.body.append(handle);
        this.handle = handle;
    }

    #removeHandle() {
        this.handle?.remove();
        this.handle = null;
        this.dragging = false;
    }
}

export { SubmarineController, SUB_Y };
