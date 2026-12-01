/**
 * Keeps camera aspect and canvas size in sync with the container.
 * Resize events are coalesced to one update per animation frame.
 */
class Resizer {
    /**
     * @param {object} options
     * @param {number} options.maxPixelRatio caps GPU memory on 2x/3x screens
     * @param {AbortSignal} options.signal removes the listener on abort
     * @param {(width: number, height: number) => void} [options.onResize]
     */
    constructor(container, camera, renderer, { maxPixelRatio = 1.5, signal, onResize } = {}) {
        this.container = container;
        this.camera = camera;
        this.renderer = renderer;
        this.maxPixelRatio = maxPixelRatio;
        this.onResize = onResize;

        this.apply();

        let frame = 0;
        window.addEventListener(
            "resize",
            () => {
                if (frame) return;
                frame = requestAnimationFrame(() => {
                    frame = 0;
                    this.apply();
                    this.onResize?.(this.width, this.height);
                });
            },
            { signal, passive: true }
        );
        signal?.addEventListener("abort", () => cancelAnimationFrame(frame), { once: true });
    }

    apply() {
        const width = this.container.clientWidth || window.innerWidth;
        const height = this.container.clientHeight || window.innerHeight;
        this.width = width;
        this.height = height;

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();

        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPixelRatio));
        this.renderer.setSize(width, height);
    }
}

export { Resizer };
