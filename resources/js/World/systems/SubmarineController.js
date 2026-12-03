import { Plane, Raycaster, Vector2, Vector3 } from "three";

const SUB_Y = 8;
const FOLLOW_RATE = { fine: 6, coarse: 2 }; // 1/s, exponential smoothing; slower on touch
const TURN_RATE = 8;
// Resting spot before any input, as fractions of the viewport: upper-left,
// in the open band above the page content.
const PARK = { x: 0.25, y: 0.2 };

/**
 * Moves the submarine toward the pointer (desktop) or the last touch point
 * (touch devices, including touches that scroll the page). The canvas sits
 * behind the page content, so every listener goes on the document and is
 * passive: the page keeps scrolling normally.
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
     * @param {() => void} [options.onChange] called after an input event (render when the loop is idle)
     * @param {Document} [options.doc]
     */
    constructor({ camera, submarine, getRect, signal, mode = "fine", reducedMotion = () => false, onChange = () => {}, doc = document }) {
        this.camera = camera;
        this.submarine = submarine;
        this.getRect = getRect;
        this.reducedMotion = reducedMotion;
        this.onChange = onChange;
        this.y = SUB_Y;

        this.screen = null; // { x, y } client coordinates of the target
        this.target = new Vector3(0, SUB_Y, 0);
        this.placed = false;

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

        // Touch events keep firing while the browser scrolls (pointer events get
        // cancelled), so the sub follows the finger even during a scroll.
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
        this.touched = true;
        this.#aim(x, y);
    }

    #aim(x, y) {
        this.screen = { x, y };
        if (this.reducedMotion() || !this.placed) this.tick(0); // the loop may be stopped
        this.onChange();
    }

    /** Rest at the parking spot until the first pointer/touch; then stay at the last one. */
    park() {
        if (this.touched) return;
        const { left, top, width, height } = this.getRect();
        this.#aim(left + width * PARK.x, top + height * PARK.y);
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
        const dx = this.target.x - sub.position.x;
        const dz = this.target.z - sub.position.z;

        if (!this.placed || this.reducedMotion()) {
            sub.position.copy(this.target);
            this.placed = true;
            return;
        }
        if (delta <= 0) return;

        const rate = FOLLOW_RATE[this.mode] ?? FOLLOW_RATE.fine;
        const t = 1 - Math.exp(-delta * rate);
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

    dispose() {}
}

export { SubmarineController, SUB_Y };
